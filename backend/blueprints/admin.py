import os
import re
import uuid
from datetime import datetime, timezone
from functools import wraps
from flask import Blueprint, current_app, jsonify, request, send_file
from flask_login import current_user, login_required
from werkzeug.utils import secure_filename
from extensions import db
from models import (
    EmailLog,
    ExamAllotment,
    ExamHallConfig,
    Examination,
    Notification,
    PublishedDocument,
    User,
)
from services.allotment_parser import (
    normalize_floor,
    normalize_session,
    normalize_tower,
    parse_csv_allotments,
    parse_pdf_allotments,
    parse_student_roster_text,
    parse_timetable_pdf,
)
from services.campus_layout import coords_from_seat_code, get_floor_meta, seat_code_from_coords
from services.email_service import (
    audit_students_for_email,
    is_smtp_configured,
    is_valid_email,
    requeue_student_email_logs,
    retry_all_pending_or_failed_emails,
    retry_email_log,
    send_allotment_email,
    send_bulk_custom_emails,
    send_single_student_email,
    verify_smtp_connection,
)
from services.whatsapp_service import get_or_create_whatsapp_config, send_allotment_notification

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def admin_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if current_user.role != "admin":
            return jsonify({"error": "Administrator access required."}), 403
        return fn(*args, **kwargs)

    return wrapper


@admin_bp.get("/overview")
@admin_required
def overview():
    students = User.query.filter_by(role="student").order_by(User.register_number.asc()).all()
    admins = User.query.filter_by(role="admin").all()
    allotments = (
        ExamAllotment.query.filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .order_by(ExamAllotment.updated_at.desc())
        .all()
    )
    halls = ExamHallConfig.query.order_by(ExamHallConfig.floor_index.asc(), ExamHallConfig.hall_number.asc()).all()
    examinations = (
        Examination.query.filter((Examination.is_active == True) | (Examination.is_active.is_(None)))
        .order_by(Examination.exam_date.asc(), Examination.session.asc())
        .all()
    )
    email_logs = EmailLog.query.order_by(EmailLog.created_at.desc()).limit(100).all()
    documents = PublishedDocument.query.order_by(PublishedDocument.created_at.desc()).all()
    wa_cfg = get_or_create_whatsapp_config()
    email_audit = audit_students_for_email(students, admins)

    return jsonify(
        {
            "stats": {
                "total_students": len(students),
                "valid_emails": email_audit["valid_emails"],
                "email_warnings": email_audit["warning_count"],
                "total_allotments": len(allotments),
                "total_halls": len(halls),
                "total_examinations": len(examinations),
                "published_examinations": sum(1 for e in examinations if e.is_published),
                "notified_count": sum(1 for a in allotments if a.notified),
                "emails_sent": EmailLog.query.filter_by(status="sent").count(),
                "emails_failed": EmailLog.query.filter_by(status="failed").count(),
                "emails_pending": EmailLog.query.filter_by(status="pending").count(),
                "smtp_configured": is_smtp_configured(),
                "published_pdfs": sum(1 for d in documents if d.is_published),
            },
            "students": [
                {**s.to_safe_dict(), "has_valid_email": is_valid_email(s.email)}
                for s in students
            ],
            "allotments": [a.to_admin_dict() for a in allotments],
            "examinations": [e.to_dict() for e in examinations],
            "halls": [h.to_dict() for h in halls],
            "documents": [d.to_dict() for d in documents],
            "email_logs": [l.to_dict() for l in email_logs],
            "email_audit": email_audit,
            "whatsapp_config": wa_cfg.to_dict(),
        }
    )


# ---------------------------------------------------------------------------
# Student Management (Full CRUD, register_number & email editable + Phone validation)
# ---------------------------------------------------------------------------
def _normalize_indian_phone(raw_phone: str | None) -> tuple[str | None, str | None]:
    """
    Validates optional Indian 10-digit mobile numbers (digits starting with 6-9).
    Accepts optional +91 / 91 / leading 0, hyphens, and spaces; returns clean 10 digits.
    """
    raw = (raw_phone or "").strip()
    if not raw:
        return "", None
    digits = re.sub(r"[\s\-().+]", "", raw)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if not re.match(r"^[6-9]\d{9}$", digits):
        return None, "Invalid Indian mobile number. Enter a 10-digit number starting with 6-9."
    return digits, None


@admin_bp.post("/students")
@admin_required
def create_student():
    data = request.get_json(silent=True) or {}
    reg = (data.get("register_number") or "").strip().upper()
    full_name = (data.get("full_name") or "").strip()
    if not reg or not full_name:
        return jsonify({"error": "register_number and full_name are required."}), 400

    if User.query.filter(
        (db.func.lower(User.register_number) == reg.lower()) | (db.func.lower(User.username) == reg.lower())
    ).first():
        return jsonify({"error": "Student with this register number already exists."}), 409

    phone, phone_err = _normalize_indian_phone(data.get("phone"))
    if phone_err:
        return jsonify({"error": phone_err}), 400

    email = (data.get("email") or f"{reg.lower()}@rathinam.in").strip()
    student = User(
        register_number=reg,
        username=reg.lower(),
        full_name=full_name,
        email=email,
        phone=phone,
        department=(data.get("department") or "CSE").strip(),
        semester=(data.get("semester") or "Semester VI").strip(),
        role="student",
    )
    student.set_password(data.get("password") or reg)
    db.session.add(student)
    db.session.commit()
    return jsonify({"student": student.to_safe_dict()}), 201


@admin_bp.put("/students/<int:student_id>")
@admin_required
def update_student(student_id: int):
    student = User.query.filter_by(id=student_id, role="student").first_or_404()
    data = request.get_json(silent=True) or {}
    if "register_number" in data and (data["register_number"] or "").strip():
        new_reg = data["register_number"].strip().upper()
        conflict = User.query.filter(
            (db.func.lower(User.register_number) == new_reg.lower())
            | (db.func.lower(User.username) == new_reg.lower()),
            User.id != student.id,
        ).first()
        if conflict:
            return jsonify({"error": f"Register number {new_reg} is already assigned to another student."}), 409
        student.register_number = new_reg
        student.username = new_reg.lower()

    if "phone" in data:
        phone, phone_err = _normalize_indian_phone(data.get("phone"))
        if phone_err:
            return jsonify({"error": phone_err}), 400
        student.phone = phone

    old_email = (student.email or "").strip()
    for field in ("full_name", "email", "department", "semester"):
        if field in data:
            setattr(student, field, (data[field] or "").strip())
    if data.get("password"):
        student.set_password(data["password"])
    db.session.commit()

    requeued_emails = 0
    if student.email != old_email or data.get("requeue_emails"):
        requeued_emails = requeue_student_email_logs(student.id, student.email)

    return jsonify({"student": student.to_safe_dict(), "requeued_emails": requeued_emails})


@admin_bp.delete("/students/<int:student_id>")
@admin_required
def delete_student(student_id: int):
    student = User.query.filter_by(id=student_id, role="student").first_or_404()
    db.session.delete(student)
    db.session.commit()
    return jsonify({"message": "Student deleted."})


@admin_bp.post("/students/import")
@admin_required
def import_students_roster():
    """
    Imports an explicit student list (pasted text or uploaded CSV) into the active student database.
    Preserves raw field formatting when requested so pre-send audit warnings can flag typos/extra spaces,
    or cleans whitespace cleanly. Never falls back to demo/mock records.
    """
    replace_existing = False
    raw_text = ""

    if "file" in request.files:
        f = request.files["file"]
        raw_text = f.read().decode("utf-8-sig", errors="replace")
        replace_existing = request.form.get("replace_existing", "false").lower() == "true"
    else:
        data = request.get_json(silent=True) or {}
        raw_text = data.get("raw_text") or ""
        replace_existing = bool(data.get("replace_existing", False))

    parsed = parse_student_roster_text(raw_text)
    if not parsed:
        return jsonify({"error": "No valid student rows found in input. Provide Register Number, Name, and Email."}), 400

    if replace_existing:
        ExamAllotment.query.delete()
        Notification.query.filter(
            Notification.user_id.in_(db.session.query(User.id).filter_by(role="student"))
        ).delete(synchronize_session=False)
        EmailLog.query.filter(
            EmailLog.user_id.in_(db.session.query(User.id).filter_by(role="student"))
        ).delete(synchronize_session=False)
        User.query.filter_by(role="student").delete()
        db.session.flush()

    created = 0
    updated = 0
    for idx, row in enumerate(parsed):
        raw_reg = row.get("register_number") or ""
        clean_reg = raw_reg.strip().upper() or f"STU{idx + 1:03d}"
        raw_name = row.get("full_name") or ""
        raw_email = row.get("email") or ""

        clean_phone, phone_err = _normalize_indian_phone(row.get("phone", ""))
        if phone_err:
            clean_phone = (row.get("phone") or "").strip()

        student = User.query.filter(db.func.lower(User.register_number) == clean_reg.lower()).first()
        if not student:
            student = User(
                register_number=raw_reg.upper() if raw_reg else clean_reg,
                username=clean_reg.lower(),
                full_name=raw_name,
                email=raw_email,
                phone=clean_phone,
                department=row.get("department") or "MCA",
                semester=row.get("semester") or "Semester I",
                role="student",
            )
            student.set_password(clean_reg)
            db.session.add(student)
            db.session.flush()
            created += 1
        else:
            student.full_name = raw_name or student.full_name
            student.email = raw_email
            if clean_phone:
                student.phone = clean_phone
            student.department = row.get("department") or student.department
            student.semester = row.get("semester") or student.semester
            updated += 1

        # Optional tower/hall/seat columns if supplied directly in the roster
        if (row.get("hall_number") or "").strip():
            tower_name = normalize_tower(row.get("tower"))
            hall_no = row["hall_number"].strip().upper()
            seat_no = (row.get("seat_number") or "").strip().upper() or "1"
            hall_cfg = ExamHallConfig.query.filter_by(hall_number=hall_no).first()
            if not hall_cfg:
                hall_cfg = ExamHallConfig(
                    tower=tower_name,
                    floor_index=1,
                    floor_label="First Floor",
                    hall_number=hall_no,
                    wing="Center",
                    rows=4,
                    cols=6,
                    bay_index=(created + updated) % 18 + 1,
                    corridor_side="front",
                )
                db.session.add(hall_cfg)
                db.session.flush()
            s_row, s_col = coords_from_seat_code(seat_no, hall_cfg.rows, hall_cfg.cols)
            allot = ExamAllotment.query.filter_by(student_id=student.id, hall_number=hall_no).first()
            if not allot:
                allot = ExamAllotment(student_id=student.id)
                db.session.add(allot)
            allot.exam_title = "MCA CIA-I Examination"
            allot.subject_code = "25CA101"
            allot.subject_name = "Web Design and Development"
            allot.exam_date = "25.11.2026"
            allot.session = "FN"
            allot.exam_time = "11:00 AM - 12:30 PM"
            allot.tower = tower_name
            allot.block = tower_name
            allot.floor_index = hall_cfg.floor_index
            allot.floor_label = hall_cfg.floor_label
            allot.hall_number = hall_no
            allot.seat_number = seat_no
            allot.seat_row = s_row
            allot.seat_col = s_col
            allot.is_published = True

    db.session.commit()
    students = User.query.filter_by(role="student").order_by(User.register_number.asc()).all()
    admins = User.query.filter_by(role="admin").all()
    audit = audit_students_for_email(students, admins)
    return jsonify(
        {
            "message": f"Imported {created + updated} student(s) ({created} new, {updated} updated).",
            "created": created,
            "updated": updated,
            "email_audit": audit,
        }
    )


@admin_bp.get("/emails/validate")
@admin_required
def validate_student_emails():
    """Returns pre-send review/warnings for typo emails, extra spaces, mismatched links, and duplicate names."""
    students = User.query.filter_by(role="student").order_by(User.register_number.asc()).all()
    admins = User.query.filter_by(role="admin").all()
    return jsonify(audit_students_for_email(students, admins))


# ---------------------------------------------------------------------------
# Examination Timetable Extraction (Preview Only) + CRUD + Publish
# ---------------------------------------------------------------------------
def _save_pdf_document(file_bytes: bytes, original_name: str, doc_type: str, title: str, publish: bool = False) -> PublishedDocument:
    pdf_dir = os.path.join(current_app.config["UPLOAD_FOLDER"], "pdfs")
    os.makedirs(pdf_dir, exist_ok=True)
    safe_name = secure_filename(original_name) or f"{doc_type}.pdf"
    stored_name = f"{uuid.uuid4().hex[:12]}_{safe_name}"
    with open(os.path.join(pdf_dir, stored_name), "wb") as fh:
        fh.write(file_bytes)
    doc = PublishedDocument(
        doc_type=doc_type,
        title=title,
        original_filename=safe_name,
        stored_filename=stored_name,
        is_published=publish,
        uploaded_by=current_user.id,
    )
    db.session.add(doc)
    db.session.commit()
    return doc


@admin_bp.post("/timetable/extract")
@admin_required
def extract_timetable_pdf():
    if "file" not in request.files:
        return jsonify({"error": "No timetable PDF uploaded."}), 400
    f = request.files["file"]
    filename = (f.filename or "").lower()
    content = f.read()

    if not filename.endswith(".pdf"):
        return jsonify({"error": "Please upload a PDF file for timetable extraction."}), 400

    draft_doc = _save_pdf_document(
        content,
        f.filename or "timetable.pdf",
        "timetable",
        f"Examination Timetable — {f.filename or 'Timetable.pdf'}",
        publish=False,
    )
    rows, meta = parse_timetable_pdf(content)
    return jsonify(
        {
            "records": rows,
            "document_id": draft_doc.id,
            "meta": meta,
            "message": f"Extracted {len(rows)} timetable entries across {meta.get('page_count', 1)} page(s). Review and edit before publishing.",
        }
    )


@admin_bp.post("/timetable/publish")
@admin_required
def publish_timetable():
    data = request.get_json(silent=True) or {}
    records = data.get("records") or []
    publish_flag = bool(data.get("publish", True))
    doc_id = data.get("document_id")
    if not records:
        return jsonify({"error": "No timetable records provided."}), 400

    now = datetime.now(timezone.utc)
    superseded_exams = 0
    superseded_allotments = 0

    if publish_flag:
        # Supersede previous active timetable PDFs so only the latest active PDF appears
        prev_docs = PublishedDocument.query.filter(
            PublishedDocument.doc_type == "timetable",
            PublishedDocument.id != doc_id,
            (PublishedDocument.is_active == True) | (PublishedDocument.is_active.is_(None)),
        ).all()
        for pd in prev_docs:
            pd.is_active = False
            pd.is_published = False
            pd.superseded_at = now

    if doc_id:
        doc = PublishedDocument.query.get(doc_id)
        if doc:
            doc.is_published = publish_flag
            if publish_flag:
                doc.is_active = True
                doc.superseded_at = None

    scope_depts = {
        (r.get("department") or "All").strip().lower()
        for r in records
        if (r.get("subject_code") or "").strip() and (r.get("exam_date") or "").strip()
    }
    full_replace = "all" in scope_depts or not scope_depts

    if publish_flag:
        active_exams = Examination.query.filter(
            (Examination.is_active == True) | (Examination.is_active.is_(None))
        ).all()
        for ex in active_exams:
            ex_dept = (ex.department or "all").strip().lower()
            if full_replace or ex_dept in scope_depts or ex_dept in ("all", ""):
                ex.is_active = False
                ex.superseded_at = now
                superseded_exams += 1

    saved = []
    new_by_code: dict[str, Examination] = {}
    for r in records:
        code = (r.get("subject_code") or "").strip().upper()
        name = (r.get("subject_name") or "").strip()
        exam_date = (r.get("exam_date") or "").strip()
        if not code or not name or not exam_date:
            continue
        session = normalize_session(r.get("session"), r.get("exam_time"))
        exam_time = (r.get("exam_time") or ("09:30 AM - 12:30 PM" if session == "FN" else "02:00 PM - 05:00 PM")).strip()
        tower = (r.get("tower") or "Main Academic Block").strip()
        block = (r.get("block") or "Block A").strip()
        dept = (r.get("department") or "All").strip()
        title = (r.get("exam_title") or f"{code} — {name}").strip()

        existing = Examination.query.filter_by(subject_code=code, exam_date=exam_date).first()
        if not existing:
            existing = Examination(subject_code=code, exam_date=exam_date)
            db.session.add(existing)

        existing.exam_title = title
        existing.subject_name = name
        existing.session = session
        existing.exam_time = exam_time
        existing.tower = tower
        existing.block = block
        existing.department = dept
        existing.is_published = publish_flag
        existing.is_active = True
        existing.superseded_at = None
        saved.append(existing)
        new_by_code[code] = existing

    if publish_flag and saved:
        # Update matching active allotments to new schedule dates/times, or mark superseded allotments inactive
        active_allots = ExamAllotment.query.filter(
            (ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None))
        ).all()
        for al in active_allots:
            stu_dept = ((al.student.department if al.student else "") or "").strip().lower()
            in_scope = full_replace or (stu_dept in scope_depts)
            if not in_scope:
                continue
            code = (al.subject_code or "").strip().upper()
            if code and code in new_by_code:
                matched_ex = new_by_code[code]
                al.exam_date = matched_ex.exam_date
                al.session = matched_ex.session
                al.exam_time = matched_ex.exam_time
                al.subject_name = matched_ex.subject_name
            else:
                al.is_active = False
                al.superseded_at = now
                superseded_allotments += 1

        students = User.query.filter_by(role="student").all()
        for stu in students:
            db.session.add(
                Notification(
                    user_id=stu.id,
                    title="Examination Timetable Updated & Published",
                    message=f"{len(saved)} active examination schedule(s) have been published. Old timetable entries were superseded. Open My Timetable or download your Personal PDF.",
                    channel="web",
                    status="delivered",
                    is_read=False,
                )
            )

    db.session.commit()
    return jsonify(
        {
            "saved_count": len(saved),
            "superseded_examinations": superseded_exams,
            "superseded_allotments": superseded_allotments,
            "examinations": [e.to_dict() for e in saved],
        }
    )


@admin_bp.post("/examinations")
@admin_required
def upsert_examination():
    data = request.get_json(silent=True) or {}
    exam_id = data.get("id")
    exam = Examination.query.get(exam_id) if exam_id else None
    if not exam:
        exam = Examination()
        db.session.add(exam)

    exam.subject_code = (data.get("subject_code") or "").strip().upper()
    exam.subject_name = (data.get("subject_name") or "").strip()
    exam.exam_title = (data.get("exam_title") or f"{exam.subject_code} — {exam.subject_name}").strip(" —")
    exam.exam_date = (data.get("exam_date") or "").strip()
    exam.session = normalize_session(data.get("session"), data.get("exam_time"))
    exam.exam_time = (data.get("exam_time") or "09:30 AM - 12:30 PM").strip()
    exam.tower = (data.get("tower") or "Main Academic Block").strip()
    exam.block = (data.get("block") or "Block A").strip()
    exam.department = (data.get("department") or "All").strip()
    exam.is_published = bool(data.get("is_published", True))

    if not exam.subject_code or not exam.subject_name or not exam.exam_date:
        return jsonify({"error": "subject_code, subject_name, and exam_date are required."}), 400

    db.session.commit()
    return jsonify({"examination": exam.to_dict()})


@admin_bp.delete("/examinations/<int:exam_id>")
@admin_required
def delete_examination(exam_id: int):
    exam = Examination.query.get_or_404(exam_id)
    db.session.delete(exam)
    db.session.commit()
    return jsonify({"message": "Examination removed."})


# ---------------------------------------------------------------------------
# Hall Allocation Extraction (Validation + Matching Preview) & Publication
# ---------------------------------------------------------------------------
@admin_bp.post("/allotments/extract")
@admin_required
def extract_allotments_preview():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded."}), 400
    f = request.files["file"]
    filename = (f.filename or "").lower()
    content = f.read()

    meta = {"page_count": 1, "ocr_used": False, "warning": None}
    draft_doc = None
    if filename.endswith(".csv"):
        parsed = parse_csv_allotments(content)
    elif filename.endswith(".pdf"):
        draft_doc = _save_pdf_document(
            content,
            f.filename or "hall_allocation.pdf",
            "hall_allocation",
            f"Hall Allocation — {f.filename or 'Hall_Allocation.pdf'}",
            publish=False,
        )
        parsed, meta = parse_pdf_allotments(content)
    else:
        return jsonify({"error": "Unsupported file type. Upload a .pdf or .csv file."}), 400

    seen_regs = {}
    preview_rows = []
    for idx, row in enumerate(parsed):
        reg = row["register_number"].upper()
        seen_regs[reg] = seen_regs.get(reg, 0) + 1
        student = User.query.filter(db.func.lower(User.register_number) == reg.lower()).first()
        hall_cfg = ExamHallConfig.query.filter_by(hall_number=row["hall_number"]).first()

        issues = []
        if not student:
            issues.append("Unmatched student (Register Number not found)")
        if seen_regs[reg] > 1:
            issues.append("Duplicate register number in file")
        if not row.get("hall_number"):
            issues.append("Missing hall number")
        if not row.get("exam_date"):
            issues.append("Missing exam date")
        if row.get("hall_number") and not hall_cfg:
            issues.append("Hall not yet configured (will auto-register on publish)")

        preview_rows.append(
            {
                **row,
                "row_index": idx,
                "matched_student_id": student.id if student else None,
                "matched_student_name": student.full_name if student else None,
                "matched_email": student.email if student else None,
                "matched": bool(student),
                "is_duplicate": seen_regs[reg] > 1,
                "issues": issues,
            }
        )

    return jsonify(
        {
            "records": preview_rows,
            "document_id": draft_doc.id if draft_doc else None,
            "meta": meta,
            "summary": {
                "total": len(preview_rows),
                "matched": sum(1 for r in preview_rows if r["matched"]),
                "unmatched": sum(1 for r in preview_rows if not r["matched"]),
                "duplicates": sum(1 for r in preview_rows if r["is_duplicate"]),
            },
        }
    )


@admin_bp.post("/allotments/publish")
@admin_required
def publish_allotments():
    """Saves verified & edited hall allocations, publishes them, and sends SMTP/Web/WA notifications."""
    data = request.get_json(silent=True) or {}
    records = data.get("records") or []
    send_emails = bool(data.get("send_emails", True))
    create_missing_students = bool(data.get("create_missing_students", False))
    doc_id = data.get("document_id")

    if not records:
        return jsonify({"error": "No allocation records to publish."}), 400

    now = datetime.now(timezone.utc)
    if doc_id:
        prev_hall_docs = PublishedDocument.query.filter(
            PublishedDocument.doc_type == "hall_allocation",
            PublishedDocument.id != doc_id,
            (PublishedDocument.is_active == True) | (PublishedDocument.is_active.is_(None)),
        ).all()
        for pd in prev_hall_docs:
            pd.is_active = False
            pd.superseded_at = now
        doc = PublishedDocument.query.get(doc_id)
        if doc:
            doc.is_published = True
            doc.is_active = True
            doc.superseded_at = None

    published = []
    skipped = []
    email_results = []

    for row in records:
        reg = (row.get("register_number") or "").strip().upper()
        if not reg:
            skipped.append({"register_number": "", "reason": "Missing register number"})
            continue

        student = User.query.filter(db.func.lower(User.register_number) == reg.lower()).first()
        if not student:
            if not create_missing_students:
                skipped.append({"register_number": reg, "reason": "Student record not found"})
                continue
            student = User(
                register_number=reg,
                username=reg.lower(),
                full_name=(row.get("student_name") or f"Student {reg}").strip(),
                email=(row.get("email") or "").strip(),
                phone=(row.get("phone") or "").strip(),
                department=(row.get("department") or "MCA").strip(),
                role="student",
            )
            student.set_password(reg)
            db.session.add(student)
            db.session.flush()

        hall_number = (row.get("hall_number") or "").strip()
        if not hall_number:
            skipped.append({"register_number": reg, "reason": "Missing hall number"})
            continue

        floor_idx, floor_label = normalize_floor(row.get("floor_index", row.get("floor_label", 0)))
        tower = (row.get("tower") or "Main Academic Block").strip()
        block = (row.get("block") or "Block A").strip()

        hall_cfg = ExamHallConfig.query.filter_by(hall_number=hall_number).first()
        if not hall_cfg:
            hall_cfg = ExamHallConfig(
                tower=tower,
                floor_index=floor_idx,
                floor_label=floor_label,
                hall_number=hall_number,
                wing="Center",
                rows=5,
                cols=6,
                bay_index=(len(published) * 2) % 18 + 1,
                corridor_side="front",
            )
            db.session.add(hall_cfg)
            db.session.flush()

        seat_number = (row.get("seat_number") or "A1").strip().upper()
        s_row, s_col = coords_from_seat_code(seat_number, hall_cfg.rows, hall_cfg.cols)

        exam_title = (row.get("exam_title") or row.get("subject_name") or "End Semester Examination").strip()
        subject_code = (row.get("subject_code") or "").strip().upper()
        subject_name = (row.get("subject_name") or exam_title).strip()
        exam_date = (row.get("exam_date") or "").strip()
        session = normalize_session(row.get("session"), row.get("exam_time"))
        exam_time = (row.get("exam_time") or ("09:30 AM - 12:30 PM" if session == "FN" else "02:00 PM - 05:00 PM")).strip()

        # Supersede older active allotments for the same student + subject with a different date
        if subject_code:
            stale_same_subj = ExamAllotment.query.filter(
                ExamAllotment.student_id == student.id,
                ExamAllotment.subject_code == subject_code,
                ExamAllotment.exam_date != exam_date,
                (ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)),
            ).all()
            for stale in stale_same_subj:
                stale.is_active = False
                stale.superseded_at = now

        allotment = ExamAllotment.query.filter_by(
            student_id=student.id, exam_date=exam_date, subject_code=subject_code or None
        ).first()
        if not allotment:
            allotment = ExamAllotment(student_id=student.id)
            db.session.add(allotment)

        allotment.exam_title = exam_title
        allotment.subject_code = subject_code
        allotment.subject_name = subject_name
        allotment.exam_date = exam_date
        allotment.session = session
        allotment.exam_time = exam_time
        allotment.tower = tower
        allotment.block = block
        allotment.floor_index = floor_idx
        allotment.floor_label = floor_label
        allotment.hall_number = hall_number
        allotment.seat_number = seat_number
        allotment.seat_row = s_row
        allotment.seat_col = s_col
        allotment.is_published = True
        allotment.is_active = True
        allotment.superseded_at = None
        allotment.notified = True
        db.session.flush()

        db.session.add(
            Notification(
                user_id=student.id,
                title=f"Exam Hall Published: {hall_number} ({floor_label})",
                message=(
                    f"{subject_name} ({subject_code or 'Exam'}) on {exam_date} [{session} • {exam_time}] — "
                    f"{tower}, {block}, {floor_label}, Hall {hall_number}, Seat {seat_number}."
                ),
                channel="web",
                status="delivered",
                is_read=False,
            )
        )
        published.append(allotment)

    db.session.commit()

    if send_emails:
        seen_student_ids: set[int] = set()
        for allot in published:
            if allot.student_id in seen_student_ids:
                continue
            seen_student_ids.add(allot.student_id)
            log = send_allotment_email(allot, valid_emails_only=False)
            if log:
                email_results.append(log.to_dict())

    return jsonify(
        {
            "published_count": len(published),
            "skipped": skipped,
            "email_results": email_results,
            "message": f"Published {len(published)} hall allocation(s).",
        }
    )


@admin_bp.post("/allotments")
@admin_required
def upsert_allotment():
    data = request.get_json(silent=True) or {}
    student_id = data.get("student_id")
    reg = (data.get("register_number") or "").strip().upper()

    student = None
    if student_id:
        student = User.query.filter_by(id=student_id, role="student").first()
    elif reg:
        student = User.query.filter(db.func.lower(User.register_number) == reg.lower()).first()

    if not student:
        return jsonify({"error": "Student not found."}), 404

    hall_number = (data.get("hall_number") or "").strip()
    if not hall_number:
        return jsonify({"error": "hall_number is required."}), 400

    hall_cfg = ExamHallConfig.query.filter_by(hall_number=hall_number).first()
    floor_idx = int(data.get("floor_index", hall_cfg.floor_index if hall_cfg else 0))
    floor_meta = get_floor_meta(floor_idx)
    floor_label = data.get("floor_label") or (hall_cfg.floor_label if hall_cfg else floor_meta["label"])
    tower = data.get("tower") or (hall_cfg.tower if hall_cfg else "Main Academic Block")
    block = (data.get("block") or "Block A").strip()

    max_rows = hall_cfg.rows if hall_cfg else 5
    max_cols = hall_cfg.cols if hall_cfg else 6
    seat_number = (data.get("seat_number") or "A1").strip().upper()
    seat_row, seat_col = coords_from_seat_code(seat_number, max_rows, max_cols)

    allotment_id = data.get("id")
    allotment = ExamAllotment.query.get(allotment_id) if allotment_id else None
    if not allotment:
        allotment = ExamAllotment(student_id=student.id)
        db.session.add(allotment)

    allotment.exam_title = (data.get("exam_title") or data.get("subject_name") or "End Semester Examination").strip()
    allotment.subject_code = (data.get("subject_code") or "CS301").strip().upper()
    allotment.subject_name = (data.get("subject_name") or allotment.exam_title).strip()
    allotment.exam_date = (data.get("exam_date") or "2026-05-15").strip()
    allotment.session = normalize_session(data.get("session"), data.get("exam_time"))
    allotment.exam_time = (data.get("exam_time") or "09:30 AM - 12:30 PM").strip()
    allotment.tower = tower
    allotment.block = block
    allotment.floor_index = floor_idx
    allotment.floor_label = floor_label
    allotment.hall_number = hall_number
    allotment.seat_number = seat_number
    allotment.seat_row = seat_row
    allotment.seat_col = seat_col
    allotment.is_published = bool(data.get("is_published", True))
    db.session.commit()

    if data.get("send_notification"):
        send_allotment_notification(allotment)
    if data.get("send_email"):
        send_allotment_email(allotment)

    return jsonify({"allotment": allotment.to_admin_dict()})


@admin_bp.delete("/allotments/<int:allotment_id>")
@admin_required
def delete_allotment(allotment_id: int):
    allotment = ExamAllotment.query.get_or_404(allotment_id)
    db.session.delete(allotment)
    db.session.commit()
    return jsonify({"message": "Allotment removed."})


@admin_bp.post("/allotments/upload")
@admin_required
def upload_allotments():
    """Preserved direct import endpoint (CSV/PDF)."""
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded."}), 400
    f = request.files["file"]
    filename = (f.filename or "").lower()
    content = f.read()

    if filename.endswith(".csv"):
        parsed = parse_csv_allotments(content)
    elif filename.endswith(".pdf"):
        parsed, _ = parse_pdf_allotments(content)
    else:
        return jsonify({"error": "Unsupported file type. Upload a .csv or .pdf file."}), 400

    if not parsed:
        return jsonify({"error": "No valid allotment records found in file."}), 400

    created_students = 0
    upserted_allotments = 0
    notify_now = request.form.get("notify", "false").lower() == "true"

    for row in parsed:
        reg = row["register_number"].upper()
        student = User.query.filter(db.func.lower(User.register_number) == reg.lower()).first()
        if not student:
            student = User(
                register_number=reg,
                username=reg.lower(),
                full_name=row["student_name"] or f"Student {reg}",
                email="",
                phone=row.get("phone", ""),
                department=row.get("department", "MCA"),
                role="student",
            )
            student.set_password(reg)
            db.session.add(student)
            db.session.flush()
            created_students += 1

        hall_cfg = ExamHallConfig.query.filter_by(hall_number=row["hall_number"]).first()
        if not hall_cfg:
            hall_cfg = ExamHallConfig(
                tower=row["tower"],
                floor_index=row["floor_index"],
                floor_label=row["floor_label"],
                hall_number=row["hall_number"],
                wing="Center",
                rows=5,
                cols=6,
                bay_index=(upserted_allotments * 2) % 18 + 1,
                corridor_side="front",
            )
            db.session.add(hall_cfg)
            db.session.flush()

        s_row, s_col = coords_from_seat_code(row["seat_number"], hall_cfg.rows, hall_cfg.cols)
        allotment = ExamAllotment.query.filter_by(
            student_id=student.id, exam_title=row["exam_title"]
        ).first()
        if not allotment:
            allotment = ExamAllotment(student_id=student.id)
            db.session.add(allotment)

        allotment.exam_title = row["exam_title"]
        allotment.subject_code = row["subject_code"]
        allotment.subject_name = row.get("subject_name") or row["exam_title"]
        allotment.exam_date = row["exam_date"] or "2026-05-18"
        allotment.session = row.get("session", "FN")
        allotment.exam_time = row["exam_time"]
        allotment.tower = row["tower"]
        allotment.block = row.get("block", "Block A")
        allotment.floor_index = row["floor_index"]
        allotment.floor_label = row["floor_label"]
        allotment.hall_number = row["hall_number"]
        allotment.seat_number = row["seat_number"]
        allotment.seat_row = s_row
        allotment.seat_col = s_col
        allotment.is_published = True
        db.session.flush()
        upserted_allotments += 1

        if notify_now:
            send_allotment_notification(allotment)

    db.session.commit()
    return jsonify(
        {
            "message": f"Imported {upserted_allotments} allotments ({created_students} new student accounts).",
            "imported": upserted_allotments,
            "created_students": created_students,
        }
    )


# ---------------------------------------------------------------------------
# Email Notification Dispatch, Status Tracking & Retry
# ---------------------------------------------------------------------------
@admin_bp.get("/emails")
@admin_required
def list_email_logs():
    logs = EmailLog.query.order_by(EmailLog.created_at.desc()).limit(150).all()
    return jsonify({"logs": [l.to_dict() for l in logs]})


@admin_bp.post("/emails/send")
@admin_required
def send_emails_bulk():
    data = request.get_json(silent=True) or {}
    allotment_ids = data.get("allotment_ids")
    valid_emails_only = bool(data.get("valid_emails_only", True))
    query = ExamAllotment.query.filter_by(is_published=True)
    if allotment_ids:
        query = query.filter(ExamAllotment.id.in_(allotment_ids))
    targets = query.all()
    logs = []
    results = []
    skipped_invalid_count = 0
    for a in targets:
        log = send_allotment_email(a, valid_emails_only=valid_emails_only)
        if log is None:
            skipped_invalid_count += 1
            results.append(
                {
                    "student_id": a.student_id,
                    "register_number": a.student.register_number,
                    "student_name": a.student.full_name,
                    "email": (a.student.email or "").strip(),
                    "status": "skipped_invalid_email",
                    "reason": f"Invalid, empty, or typo-domain email: {(a.student.email or '').strip() or 'missing'}",
                }
            )
        else:
            logs.append(log)
            results.append(
                {
                    "student_id": a.student_id,
                    "register_number": a.student.register_number,
                    "student_name": a.student.full_name,
                    "email": log.recipient_email,
                    "status": log.status,
                    "reason": log.error_message,
                }
            )
    return jsonify(
        {
            "total": len(targets),
            "sent": sum(1 for l in logs if l.status == "sent"),
            "failed": sum(1 for l in logs if l.status == "failed"),
            "pending": sum(1 for l in logs if l.status == "pending"),
            "skipped_invalid_email": skipped_invalid_count,
            "results": results,
            "logs": [l.to_dict() for l in logs],
        }
    )


@admin_bp.post("/emails/send-bulk-custom")
@admin_required
def send_bulk_custom():
    """Admin One-Click Send Email to All (or Selected) Students."""
    data = request.get_json(silent=True) or {}
    subject = (data.get("subject") or "").strip()
    message = (data.get("message") or "").strip()
    student_ids = data.get("student_ids")
    select_all = bool(data.get("select_all", True))
    valid_emails_only = bool(data.get("valid_emails_only", True))
    skip_flagged = bool(data.get("skip_flagged", True))

    if not subject or not message:
        return jsonify({"error": "Email subject and message are required."}), 400

    query = User.query.filter_by(role="student").order_by(User.register_number.asc())
    if student_ids:
        query = query.filter(User.id.in_(student_ids))
    elif not select_all:
        return jsonify({"error": "Please select at least one student."}), 400

    students = query.all()
    if not students:
        return jsonify({"error": "No registered students found for email delivery."}), 404

    portal_url = current_app.config.get("PORTAL_URL", "http://localhost:5173/")
    result = send_bulk_custom_emails(
        students,
        subject,
        message,
        portal_url,
        valid_emails_only=valid_emails_only,
        skip_flagged=skip_flagged,
    )
    return jsonify(result)


@admin_bp.post("/emails/send-single")
@admin_required
def send_single_custom():
    """Validates and sends an email notification to a single selected student."""
    data = request.get_json(silent=True) or {}
    student_id = data.get("student_id")
    subject = (data.get("subject") or "").strip()
    message = (data.get("message") or "").strip()
    allow_flagged = bool(data.get("allow_flagged", False))

    if not student_id:
        return jsonify({"error": "Please select a student."}), 400
    if not subject or not message:
        return jsonify({"error": "Email subject and message are required."}), 400

    student = User.query.filter_by(id=student_id, role="student").first()
    if not student:
        return jsonify({"error": "Selected student not found."}), 404

    portal_url = current_app.config.get("PORTAL_URL", "http://localhost:5173/")
    result = send_single_student_email(
        student,
        subject,
        message,
        portal_url,
        allow_flagged=allow_flagged,
    )
    status_code = result.pop("http_status", 200)
    return jsonify(result), status_code
@admin_required
def retry_failed_email(log_id: int):
    log = retry_email_log(log_id)
    return jsonify({"log": log.to_dict()})


@admin_bp.post("/emails/retry-all")
@admin_required
def retry_all_failed_or_pending_emails():
    data = request.get_json(silent=True) or {}
    valid_emails_only = bool(data.get("valid_emails_only", True))
    skip_flagged = bool(data.get("skip_flagged", False))
    log_ids = data.get("log_ids")
    result = retry_all_pending_or_failed_emails(
        valid_emails_only=valid_emails_only,
        skip_flagged=skip_flagged,
        log_ids=log_ids,
    )
    return jsonify(result)


@admin_bp.get("/emails/smtp-status")
@admin_required
def smtp_status():
    """Returns non-secret SMTP config status; live handshake only allowed in dev/debug."""
    is_dev = current_app.debug or os.environ.get("FLASK_ENV", "development").lower() != "production"
    verify = request.args.get("verify", "false").lower() == "true" and is_dev
    result = verify_smtp_connection(verify_handshake=verify)
    return jsonify(result)


@admin_bp.post("/emails/test-smtp")
@admin_required
def test_smtp_dev():
    """Dev-only route to verify SMTP TLS login and optionally send a single test email without exposing secrets."""
    if not current_app.debug and os.environ.get("FLASK_ENV", "development").lower() == "production":
        return jsonify({"error": "Test SMTP endpoint is disabled in production."}), 403
    data = request.get_json(silent=True) or {}
    to_email = (data.get("to") or "").strip() or None
    result = verify_smtp_connection(verify_handshake=True, test_recipient=to_email)
    status_code = 200 if result["ok"] else 400
    return jsonify(result), status_code


# ---------------------------------------------------------------------------
# Admin PDF Management (Upload / Publish / Toggle / Delete Published PDFs)
# ---------------------------------------------------------------------------
@admin_bp.get("/pdfs")
@admin_required
def list_admin_pdfs():
    docs = PublishedDocument.query.order_by(PublishedDocument.created_at.desc()).all()
    return jsonify({"documents": [d.to_dict() for d in docs]})


@admin_bp.post("/pdfs")
@admin_required
def upload_admin_pdf():
    if "file" not in request.files:
        return jsonify({"error": "No PDF file uploaded."}), 400
    f = request.files["file"]
    if not (f.filename or "").lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF files are permitted."}), 400
    doc_type = (request.form.get("doc_type") or "timetable").strip()
    title = (request.form.get("title") or f.filename or "Examination Document").strip()
    publish = request.form.get("is_published", "true").lower() == "true"
    doc = _save_pdf_document(f.read(), f.filename or "document.pdf", doc_type, title, publish=publish)
    return jsonify({"document": doc.to_dict()}), 201


@admin_bp.put("/pdfs/<int:doc_id>/publish")
@admin_required
def toggle_pdf_publish(doc_id: int):
    doc = PublishedDocument.query.get_or_404(doc_id)
    data = request.get_json(silent=True) or {}
    doc.is_published = bool(data.get("is_published", not doc.is_published))
    db.session.commit()
    return jsonify({"document": doc.to_dict()})


@admin_bp.delete("/pdfs/<int:doc_id>")
@admin_required
def delete_admin_pdf(doc_id: int):
    doc = PublishedDocument.query.get_or_404(doc_id)
    pdf_path = os.path.join(current_app.config["UPLOAD_FOLDER"], "pdfs", doc.stored_filename)
    if os.path.exists(pdf_path):
        try:
            os.remove(pdf_path)
        except OSError:
            pass
    db.session.delete(doc)
    db.session.commit()
    return jsonify({"message": "PDF deleted."})


@admin_bp.post("/notify")
@admin_required
def send_notifications():
    data = request.get_json(silent=True) or {}
    allotment_ids = data.get("allotment_ids")
    query = ExamAllotment.query
    if allotment_ids:
        query = query.filter(ExamAllotment.id.in_(allotment_ids))
    targets = query.all()
    results = [send_allotment_notification(a) for a in targets]
    return jsonify({"sent_count": len(results), "results": results})


@admin_bp.post("/halls")
@admin_required
def save_hall_config():
    data = request.get_json(silent=True) or {}
    hall_number = (data.get("hall_number") or "").strip()
    if not hall_number:
        return jsonify({"error": "hall_number is required."}), 400

    floor_idx, floor_label = normalize_floor(data.get("floor_index", data.get("floor_label", 0)))
    hall = ExamHallConfig.query.filter_by(hall_number=hall_number).first()
    if not hall:
        hall = ExamHallConfig(hall_number=hall_number)
        db.session.add(hall)

    hall.tower = (data.get("tower") or "Main Academic Block").strip()
    hall.floor_index = floor_idx
    hall.floor_label = floor_label
    hall.wing = (data.get("wing") or "Center").strip()
    hall.rows = max(2, min(10, int(data.get("rows", 5))))
    hall.cols = max(2, min(10, int(data.get("cols", 6))))
    hall.bay_index = max(0, min(19, int(data.get("bay_index", 10))))
    hall.corridor_side = (data.get("corridor_side") or "front").strip()
    hall.is_active = bool(data.get("is_active", True))
    db.session.commit()
    return jsonify({"hall": hall.to_dict()})


@admin_bp.delete("/halls/<int:hall_id>")
@admin_required
def delete_hall_config(hall_id: int):
    hall = ExamHallConfig.query.get_or_404(hall_id)
    db.session.delete(hall)
    db.session.commit()
    return jsonify({"message": "Hall configuration removed."})


@admin_bp.get("/halls/<string:hall_number>/preview")
@admin_required
def preview_hall_allocation(hall_number: str):
    hall = ExamHallConfig.query.filter_by(hall_number=hall_number).first_or_404()
    allotments = ExamAllotment.query.filter_by(hall_number=hall_number).all()
    by_seat = {a.seat_number.upper(): a for a in allotments}
    seats = []
    for r in range(1, hall.rows + 1):
        for c in range(1, hall.cols + 1):
            code = seat_code_from_coords(r, c)
            match = by_seat.get(code)
            seats.append(
                {
                    "seat_number": code,
                    "row": r,
                    "col": c,
                    "occupied": bool(match),
                    "is_my_seat": False,
                    "admin_occupant": match.to_admin_dict() if match else None,
                }
            )
    return jsonify({"hall": hall.to_dict(), "seats": seats})
