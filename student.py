import os
from functools import wraps
from flask import Blueprint, current_app, jsonify, make_response, request, send_file
from flask_login import current_user, login_required
from extensions import db
from models import ExamAllotment, ExamHallConfig, Examination, Notification, PublishedDocument
from services.campus_layout import build_navigation_route, seat_code_from_coords
from services.email_service import build_student_personal_pdf_attachment, get_student_active_exam_data

student_bp = Blueprint("student", __name__, url_prefix="/api/student")


def student_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if current_user.role != "student":
            return jsonify({"error": "Student account required."}), 403
        return fn(*args, **kwargs)

    return wrapper


@student_bp.get("/dashboard")
@student_required
def dashboard():
    """Returns strictly the authenticated student's own profile, published allotments, timetable, PDFs & notifications."""
    allotments = (
        ExamAllotment.query.filter_by(student_id=current_user.id)
        .filter((ExamAllotment.is_published == True) | (ExamAllotment.is_published.is_(None)))
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .order_by(ExamAllotment.exam_date.asc())
        .all()
    )
    notifications = (
        Notification.query.filter_by(user_id=current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(20)
        .all()
    )

    published_exams, _ = get_student_active_exam_data(current_user)
    timetable = [ex.to_dict() for ex in published_exams]

    # Only expose active shared timetable PDFs (never expose multi-student hall allocation PDFs to students)
    published_pdfs = (
        PublishedDocument.query.filter_by(is_published=True)
        .filter((PublishedDocument.is_active == True) | (PublishedDocument.is_active.is_(None)))
        .filter(PublishedDocument.doc_type != "hall_allocation")
        .order_by(PublishedDocument.created_at.desc())
        .all()
    )

    enriched = []
    for a in allotments:
        item = a.to_student_dict()
        hall_cfg = ExamHallConfig.query.filter_by(hall_number=a.hall_number).first()
        if hall_cfg:
            item["route"] = build_navigation_route(hall_cfg)
            item["hall_config"] = hall_cfg.to_dict()
        enriched.append(item)

    unread_count = sum(1 for n in notifications if not n.is_read)
    return jsonify(
        {
            "student": current_user.to_safe_dict(),
            "allotments": enriched,
            "timetable": timetable,
            "published_pdfs": [d.to_dict() for d in published_pdfs],
            "notifications": [n.to_dict() for n in notifications],
            "unread_count": unread_count,
        }
    )


@student_bp.get("/pdfs")
@student_required
def list_published_pdfs():
    docs = (
        PublishedDocument.query.filter_by(is_published=True)
        .filter((PublishedDocument.is_active == True) | (PublishedDocument.is_active.is_(None)))
        .filter(PublishedDocument.doc_type != "hall_allocation")
        .order_by(PublishedDocument.created_at.desc())
        .all()
    )
    return jsonify({"documents": [d.to_dict() for d in docs]})


@student_bp.get("/personal-pdf")
@student_required
def view_or_download_personal_pdf():
    """Generates and streams a strictly personalized Timetable & Hall Allotment PDF for the logged-in student only."""
    pdf_bytes, filename = build_student_personal_pdf_attachment(current_user)
    as_attachment = request.args.get("download", "0") == "1"
    resp = make_response(pdf_bytes)
    resp.headers["Content-Type"] = "application/pdf"
    disposition = "attachment" if as_attachment else "inline"
    resp.headers["Content-Disposition"] = f'{disposition}; filename="{filename}"'
    return resp


@student_bp.get("/pdfs/<int:doc_id>/file")
@student_required
def view_or_download_published_pdf(doc_id: int):
    """Read-only endpoint: students can ONLY access active published shared timetable PDFs (never class hall PDFs)."""
    doc = (
        PublishedDocument.query.filter_by(id=doc_id, is_published=True)
        .filter((PublishedDocument.is_active == True) | (PublishedDocument.is_active.is_(None)))
        .first_or_404()
    )
    if doc.doc_type == "hall_allocation":
        return jsonify({"error": "Access denied. Use your Personal Timetable & Hall PDF instead."}), 403
    pdf_path = os.path.join(current_app.config["UPLOAD_FOLDER"], "pdfs", doc.stored_filename)
    if not os.path.exists(pdf_path):
        return jsonify({"error": "Published PDF file not found on server."}), 404
    as_attachment = request.args.get("download", "0") == "1"
    return send_file(
        pdf_path,
        mimetype="application/pdf",
        as_attachment=as_attachment,
        download_name=doc.original_filename,
    )


@student_bp.post("/notifications/<int:notif_id>/read")
@student_required
def mark_notification_read(notif_id: int):
    notif = Notification.query.filter_by(id=notif_id, user_id=current_user.id).first_or_404()
    notif.is_read = True
    db.session.commit()
    return jsonify({"notification": notif.to_dict()})


@student_bp.get("/hall-layout/<string:hall_number>")
@student_required
def hall_layout(hall_number: str):
    """Returns classroom layout ONLY for a hall assigned to the authenticated student."""
    my_allotment = (
        ExamAllotment.query.filter_by(student_id=current_user.id, hall_number=hall_number)
        .filter((ExamAllotment.is_published == True) | (ExamAllotment.is_published.is_(None)))
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .first()
    )
    if not my_allotment:
        return jsonify({"error": "You are not assigned to this examination hall."}), 403

    hall_cfg = ExamHallConfig.query.filter_by(hall_number=hall_number).first_or_404()
    hall_allotments = (
        ExamAllotment.query.filter_by(hall_number=hall_number)
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .all()
    )
    occupied_seats = {a.seat_number.upper() for a in hall_allotments}

    seats = []
    for r in range(1, hall_cfg.rows + 1):
        for c in range(1, hall_cfg.cols + 1):
            code = seat_code_from_coords(r, c)
            is_mine = my_allotment.seat_number.upper() == code
            seat_obj = {
                "seat_number": code,
                "row": r,
                "col": c,
                "occupied": code in occupied_seats,
                "is_my_seat": is_mine,
            }
            if is_mine:
                seat_obj["authorized_details"] = {
                    "student_name": current_user.full_name,
                    "register_number": current_user.register_number,
                    "exam_hall_number": hall_cfg.hall_number,
                    "seat_number": my_allotment.seat_number,
                    "exam_title": my_allotment.exam_title,
                    "exam_date": my_allotment.exam_date,
                    "exam_time": my_allotment.exam_time,
                }
            seats.append(seat_obj)

    return jsonify(
        {
            "hall": hall_cfg.to_dict(),
            "route": build_navigation_route(hall_cfg),
            "my_allotment": my_allotment.to_student_dict(),
            "seats": seats,
        }
    )
