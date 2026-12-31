import json
import uuid
import requests
from extensions import db
from models import Notification, WhatsAppConfig, WhatsAppLog


def get_or_create_whatsapp_config() -> WhatsAppConfig:
    cfg = WhatsAppConfig.query.first()
    if not cfg:
        cfg = WhatsAppConfig(
            verify_token="rathinam_verify_2026",
            simulation_mode=True,
            auto_notify_on_allotment=True,
        )
        db.session.add(cfg)
        db.session.commit()
    return cfg


def send_allotment_notification(allotment, create_web_notification: bool = True) -> dict:
    """Create web notification and dispatch WhatsApp message (live Meta API or simulation)."""
    student = allotment.student
    title = f"Exam Hall Allotted: {allotment.hall_number} ({allotment.floor_label})"
    body = (
        f"Hello {student.full_name} ({student.register_number or student.username}), "
        f"your hall allotment for {allotment.exam_title} on {allotment.exam_date} "
        f"({allotment.exam_time}) is ready: {allotment.tower}, {allotment.floor_label}, "
        f"Hall {allotment.hall_number}, Seat {allotment.seat_number}."
    )

    if create_web_notification:
        web_notif = Notification(
            user_id=student.id,
            title=title,
            message=body,
            channel="web",
            status="delivered",
            is_read=False,
        )
        db.session.add(web_notif)

    cfg = get_or_create_whatsapp_config()
    phone = (student.phone or "").strip()
    wa_status = "pending"
    msg_id = None
    mode = "simulation"

    if not phone:
        wa_status = "no_phone"
        log = WhatsAppLog(
            direction="outbound",
            recipient="N/A",
            status="skipped_no_phone",
            payload_json=json.dumps({"student_id": student.id, "message": body}),
        )
        db.session.add(log)
    elif not cfg.simulation_mode and cfg.access_token and cfg.phone_number_id:
        mode = "live"
        url = f"https://graph.facebook.com/v20.0/{cfg.phone_number_id}/messages"
        headers = {
            "Authorization": f"Bearer {cfg.access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "to": phone.lstrip("+"),
            "type": "text",
            "text": {"body": body},
        }
        try:
            resp = requests.post(url, headers=headers, json=payload, timeout=10)
            data = resp.json() if resp.content else {}
            if resp.ok:
                wa_status = "sent"
                messages = data.get("messages") or []
                msg_id = messages[0].get("id") if messages else f"wa_{uuid.uuid4().hex[:12]}"
            else:
                wa_status = "failed"
            db.session.add(
                WhatsAppLog(
                    direction="outbound",
                    recipient=phone,
                    message_id=msg_id,
                    status=wa_status,
                    payload_json=json.dumps(data),
                )
            )
        except Exception as exc:
            wa_status = "failed"
            db.session.add(
                WhatsAppLog(
                    direction="outbound",
                    recipient=phone,
                    status="error",
                    payload_json=json.dumps({"error": str(exc)}),
                )
            )
    else:
        wa_status = "delivered"
        msg_id = f"sim_wamid_{uuid.uuid4().hex[:12]}"
        db.session.add(
            WhatsAppLog(
                direction="outbound",
                recipient=phone,
                message_id=msg_id,
                status="simulated_delivered",
                payload_json=json.dumps({"to": phone, "body": body, "mode": "simulation"}),
            )
        )

    allotment.notified = True
    allotment.whatsapp_status = wa_status
    if msg_id:
        allotment.whatsapp_message_id = msg_id

    db.session.commit()
    return {
        "student_id": student.id,
        "whatsapp_status": wa_status,
        "message_id": msg_id,
        "mode": mode,
    }
