import json
from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required
from extensions import db
from models import ExamAllotment, WhatsAppLog
from services.whatsapp_service import get_or_create_whatsapp_config, send_allotment_notification

whatsapp_bp = Blueprint("whatsapp", __name__, url_prefix="/api/whatsapp")


@whatsapp_bp.get("/webhook")
def verify_webhook():
    """Meta WhatsApp Cloud API webhook verification endpoint."""
    cfg = get_or_create_whatsapp_config()
    mode = request.args.get("hub.mode")
    token = request.args.get("hub.verify_token")
    challenge = request.args.get("hub.challenge")

    if mode == "subscribe" and token == cfg.verify_token:
        return challenge or "", 200
    return jsonify({"error": "Webhook verification failed."}), 403


@whatsapp_bp.post("/webhook")
def receive_webhook():
    """Handles incoming WhatsApp status updates and student query messages."""
    payload = request.get_json(silent=True) or {}
    entries = payload.get("entry", [])

    for entry in entries:
        for change in entry.get("changes", []):
            value = change.get("value", {})
            for status_obj in value.get("statuses", []):
                wamid = status_obj.get("id")
                status_val = status_obj.get("status", "unknown")
                recipient = status_obj.get("recipient_id")
                if wamid:
                    allotment = ExamAllotment.query.filter_by(whatsapp_message_id=wamid).first()
                    if allotment:
                        allotment.whatsapp_status = status_val
                db.session.add(
                    WhatsAppLog(
                        direction="status",
                        recipient=recipient,
                        message_id=wamid,
                        status=status_val,
                        payload_json=json.dumps(status_obj),
                    )
                )

            for msg in value.get("messages", []):
                sender = msg.get("from")
                db.session.add(
                    WhatsAppLog(
                        direction="inbound",
                        recipient=sender,
                        message_id=msg.get("id"),
                        status="received",
                        payload_json=json.dumps(msg),
                    )
                )

    if not entries:
        db.session.add(
            WhatsAppLog(
                direction="inbound",
                recipient=payload.get("from", "webhook"),
                status="received",
                payload_json=json.dumps(payload),
            )
        )

    db.session.commit()
    return jsonify({"status": "EVENT_RECEIVED"}), 200


@whatsapp_bp.get("/config")
@login_required
def get_config():
    if current_user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    cfg = get_or_create_whatsapp_config()
    logs = WhatsAppLog.query.order_by(WhatsAppLog.created_at.desc()).limit(25).all()
    return jsonify({"config": cfg.to_dict(), "logs": [l.to_dict() for l in logs]})


@whatsapp_bp.put("/config")
@login_required
def update_config():
    if current_user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    cfg = get_or_create_whatsapp_config()
    data = request.get_json(silent=True) or {}
    if "verify_token" in data:
        cfg.verify_token = (data["verify_token"] or "").strip()
    if "phone_number_id" in data:
        cfg.phone_number_id = (data["phone_number_id"] or "").strip()
    if data.get("access_token"):
        cfg.access_token = data["access_token"].strip()
    if "auto_notify_on_allotment" in data:
        cfg.auto_notify_on_allotment = bool(data["auto_notify_on_allotment"])
    if "simulation_mode" in data:
        cfg.simulation_mode = bool(data["simulation_mode"])
    db.session.commit()
    return jsonify({"config": cfg.to_dict()})


@whatsapp_bp.post("/test-send/<int:allotment_id>")
@login_required
def test_send(allotment_id: int):
    if current_user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    allotment = ExamAllotment.query.get_or_404(allotment_id)
    result = send_allotment_notification(allotment)
    return jsonify(result)
