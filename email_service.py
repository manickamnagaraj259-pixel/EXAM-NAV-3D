import re
import smtplib
import ssl
from datetime import datetime, timezone
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import parseaddr
from flask import current_app
from extensions import db
from models import EmailLog, ExamAllotment, Examination, Notification, User
from services.pdf_generator import generate_student_exam_pdf

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")

COMMON_DOMAIN_TYPOS = {
    "gmai.com": "gmail.com",
    "gmial.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gnail.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.con": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "outlok.com": "outlook.com",
    "hotmai.com": "hotmail.com",
}


def is_valid_email(email: str | None) -> bool:
    if not email:
        return False
    clean = email.strip()
    if " " in clean or not EMAIL_REGEX.match(clean):
        return False
    domain = clean.split("@")[-1].lower()
    if domain in COMMON_DOMAIN_TYPOS:
        return False
    return True


def audit_students_for_email(students: list, admin_users: list | None = None) -> dict:
    """
    Pre-send review & warning detector:
    Flags invalid/typo emails (e.g., @gmai.com), extra spaces, mismatched links
    (e.g. Manickam N or admin-linked email / unrelated name-email), and duplicate names/emails.
    """
    admin_emails = {(a.email or "").strip().lower() for a in (admin_users or []) if a.email}
    admin_names = {
        re.sub(r"\s+", " ", (a.full_name or "").strip().lower())
        for a in (admin_users or [])
        if a.full_name
    }

    name_counts: dict[str, int] = {}
    email_counts: dict[str, int] = {}
    for s in students:
        norm_name = re.sub(r"\s+", " ", (s.full_name or "").strip().lower())
        if norm_name:
            name_counts[norm_name] = name_counts.get(norm_name, 0) + 1
        norm_email = (s.email or "").strip().lower()
        if norm_email:
            email_counts[norm_email] = email_counts.get(norm_email, 0) + 1

    warnings = []
    valid_count = 0

    for s in students:
        raw_name = s.full_name or ""
        raw_email = s.email or ""
        raw_reg = s.register_number or ""

        norm_name = re.sub(r"\s+", " ", raw_name.strip().lower())
        clean_email = raw_email.strip()
        email_lower = clean_email.lower()
        issues = []
        suggested_email = None

        # 1. Extra spaces check
        if raw_name != raw_name.strip() or "  " in raw_name.strip():
            issues.append(
                {"type": "extra_spaces", "message": "Extra leading/trailing/double spaces in student name"}
            )
        if raw_email != raw_email.strip() or " " in raw_email.strip():
            issues.append(
                {"type": "extra_spaces", "message": "Extra spaces in email address"}
            )
            suggested_email = clean_email.replace(" ", "")
        if raw_reg != raw_reg.strip() or " " in raw_reg.strip():
            issues.append(
                {"type": "extra_spaces", "message": "Extra spaces in register number"}
            )

        # 2. Invalid or typo email check
        if not clean_email:
            issues.append({"type": "missing_email", "message": "Missing email address"})
        elif not EMAIL_REGEX.match(clean_email):
            issues.append({"type": "invalid_email", "message": f"Invalid email format: {raw_email}"})
        else:
            local, domain = email_lower.split("@", 1)
            if domain in COMMON_DOMAIN_TYPOS:
                fixed_domain = COMMON_DOMAIN_TYPOS[domain]
                suggested_email = f"{local}@{fixed_domain}"
                issues.append(
                    {
                        "type": "typo_email",
                        "message": f"Possible domain typo '@{domain}' (did you mean '@{fixed_domain}'?)",
                    }
                )

        # 3. Mismatched links (admin email/name collision or suspicious name/email link)
        if email_lower and email_lower in admin_emails:
            issues.append(
                {
                    "type": "mismatched_link",
                    "message": f"Email matches an Administrator account ({email_lower})",
                }
            )
        if norm_name and any(
            norm_name == adm or (len(norm_name) >= 5 and norm_name.split()[0] == adm.split()[0] and "manickam" in norm_name)
            for adm in admin_names
        ):
            issues.append(
                {
                    "type": "mismatched_link",
                    "message": f"Name '{raw_name.strip()}' matches an Admin account — verify student email link before sending",
                }
            )

        # 4. Duplicate names or duplicate emails
        if norm_name and name_counts.get(norm_name, 0) > 1:
            issues.append(
                {
                    "type": "duplicate_name",
                    "message": f"Duplicate student name appears {name_counts[norm_name]} times — confirm register number & email",
                }
            )
        if email_lower and email_counts.get(email_lower, 0) > 1:
            issues.append(
                {
                    "type": "duplicate_email",
                    "message": f"Duplicate email shared by {email_counts[email_lower]} student records",
                }
            )

        if is_valid_email(clean_email):
            valid_count += 1

        if issues:
            warnings.append(
                {
                    "student_id": s.id,
                    "register_number": raw_reg,
                    "full_name": raw_name,
                    "email": raw_email,
                    "suggested_email": suggested_email,
                    "issues": issues,
                }
            )

    return {
        "total_students": len(students),
        "valid_emails": valid_count,
        "warning_count": len(warnings),
        "warnings": warnings,
    }


def build_allotment_email_content(allotment) -> tuple[str, str]:
    student = allotment.student
    subject = "Rathinam Technical Campus – Examination Hall Allocation Published"
    portal_url = current_app.config.get("PORTAL_URL", "http://localhost:5173/")
    body = (
        f"Dear {student.full_name},\n\n"
        "Your examination hall allocation has been published.\n\n"
        f"Student Name: {student.full_name}\n"
        f"Register Number: {student.register_number or student.username}\n"
        f"Subject: {allotment.subject_name or allotment.exam_title}\n"
        f"Subject Code: {allotment.subject_code or 'N/A'}\n"
        f"Examination Date: {allotment.exam_date}\n"
        f"Session: {allotment.session or 'FN'}\n"
        f"Examination Time: {allotment.exam_time}\n"
        f"Tower: {allotment.tower}\n"
        f"Block: {allotment.block or allotment.tower}\n"
        f"Floor: {allotment.floor_label}\n"
        f"Exam Hall: {allotment.hall_number}\n"
        f"Seat Number: {allotment.seat_number}\n\n"
        f"Please log in to the Rathinam 3D Exam Hall Navigation System ({portal_url}) to view your examination details.\n\n"
        "Regards,\n"
        "Examination Cell\n"
        "Rathinam Technical Campus."
    )
    return subject, body


PLACEHOLDER_SMTP_VALUES = {
    "your-college-email@gmail.com",
    "your-smtp-app-password",
    "rathinam examination cell <your-college-email@gmail.com>",
    "changeme",
    "placeholder",
}


def _is_placeholder(val: str) -> bool:
    return (val or "").strip().lower() in PLACEHOLDER_SMTP_VALUES


def _get_smtp_settings() -> dict:
    smtp_host = (current_app.config.get("SMTP_HOST") or "").strip()
    try:
        smtp_port = int(current_app.config.get("SMTP_PORT", 587) or 587)
    except (TypeError, ValueError):
        smtp_port = 587
    smtp_user = (current_app.config.get("SMTP_USERNAME") or "").strip()
    smtp_pass = (current_app.config.get("SMTP_PASSWORD") or "").strip()
    raw_mail_from = (
        current_app.config.get("MAIL_FROM")
        or current_app.config.get("SMTP_FROM_EMAIL")
        or smtp_user
        or ""
    ).strip()
    mail_from = raw_mail_from or smtp_user or "coe@rathinam.in"
    envelope_from = parseaddr(mail_from)[1] or smtp_user or "coe@rathinam.in"

    raw_tls = current_app.config.get("SMTP_USE_TLS", True)
    use_tls = (
        raw_tls.strip().lower() in ("1", "true", "yes", "on")
        if isinstance(raw_tls, str)
        else bool(raw_tls)
    )

    is_local_relay = smtp_host.lower() in ("localhost", "127.0.0.1")
    missing_fields = []
    if not smtp_host or _is_placeholder(smtp_host):
        missing_fields.append("SMTP_HOST")
    if not is_local_relay:
        if not smtp_user or _is_placeholder(smtp_user):
            missing_fields.append("SMTP_USERNAME")
        if not smtp_pass or _is_placeholder(smtp_pass):
            missing_fields.append("SMTP_PASSWORD")
        if not raw_mail_from or _is_placeholder(raw_mail_from):
            missing_fields.append("MAIL_FROM")

    smtp_ready = len(missing_fields) == 0
    config_error = (
        f"SMTP credentials not configured (missing: {', '.join(missing_fields)} in backend/.env)."
        if missing_fields
        else None
    )
    return {
        "host": smtp_host,
        "port": smtp_port,
        "username": smtp_user,
        "password": smtp_pass,
        "mail_from": mail_from,
        "mail_from_set": bool(raw_mail_from and not _is_placeholder(raw_mail_from) and "@" in (parseaddr(raw_mail_from)[1] or raw_mail_from)),
        "envelope_from": envelope_from,
        "use_tls": use_tls,
        "ready": smtp_ready,
        "missing_fields": missing_fields,
        "config_error": config_error,
    }


def is_smtp_configured() -> bool:
    return _get_smtp_settings()["ready"]


def _format_smtp_error(exc: Exception) -> str:
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return (
            "SMTP authentication failed (535). For Gmail on port 587 with TLS, "
            "verify SMTP_USERNAME and use a 16-character Google App Password in backend/.env."
        )
    if isinstance(exc, smtplib.SMTPConnectError):
        return f"Unable to reach SMTP server: {exc}"
    if isinstance(exc, TimeoutError):
        return "SMTP connection timed out. Check SMTP_HOST, SMTP_PORT (587), and network/firewall access."
    return str(exc)


def _open_smtp_server(cfg: dict):
    tls_context = ssl.create_default_context()
    if not cfg["use_tls"] and cfg["port"] == 465:
        server = smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15, context=tls_context)
        server.ehlo()
    else:
        server = smtplib.SMTP(cfg["host"], cfg["port"], timeout=15)
        server.ehlo()
        if cfg["use_tls"]:
            server.starttls(context=tls_context)
            server.ehlo()
    if cfg["username"] and cfg["password"]:
        server.login(cfg["username"], cfg["password"])
    return server


def _send_mime_message(
    server,
    cfg: dict,
    recipient: str,
    subject: str,
    body: str,
    attachment_bytes: bytes | None = None,
    attachment_filename: str | None = None,
) -> None:
    if attachment_bytes and attachment_filename:
        msg = MIMEMultipart("mixed")
        msg.attach(MIMEText(body, "plain", "utf-8"))
        pdf_part = MIMEApplication(attachment_bytes, _subtype="pdf")
        pdf_part.add_header("Content-Disposition", "attachment", filename=attachment_filename)
        msg.attach(pdf_part)
    else:
        msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = cfg["mail_from"]
    msg["To"] = recipient
    server.sendmail(cfg["envelope_from"], [recipient], msg.as_string())


def get_student_active_exam_data(student: User) -> tuple[list, list]:
    """Returns strictly the authenticated student's active published allotments & active timetable."""
    allotments = (
        ExamAllotment.query.filter_by(student_id=student.id)
        .filter((ExamAllotment.is_published == True) | (ExamAllotment.is_published.is_(None)))
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .order_by(ExamAllotment.exam_date.asc(), ExamAllotment.id.desc())
        .all()
    )
    dept = (student.department or "").strip().lower()
    allotted_codes = {(a.subject_code or "").upper() for a in allotments if a.subject_code}
    published_exams = (
        Examination.query.filter_by(is_published=True)
        .filter((Examination.is_active == True) | (Examination.is_active.is_(None)))
        .order_by(Examination.exam_date.asc(), Examination.session.asc())
        .all()
    )
    timetable = [
        ex
        for ex in published_exams
        if (ex.department or "all").strip().lower() in ("all", "")
        or (dept and (ex.department or "").strip().lower() in dept)
        or (dept and dept in (ex.department or "").strip().lower())
        or ex.subject_code.upper() in allotted_codes
    ]
    return timetable, allotments


def build_student_personal_pdf_attachment(student: User) -> tuple[bytes, str]:
    timetable, allotments = get_student_active_exam_data(student)
    pdf_bytes = generate_student_exam_pdf(student, timetable, allotments)
    reg_clean = re.sub(r"[^A-Za-z0-9_-]", "", (student.register_number or student.username or "STUDENT"))
    filename = f"{reg_clean}_Exam_Timetable_Hall.pdf"
    return pdf_bytes, filename


def send_password_reset_code_email(student: User, code: str) -> tuple[bool, str | None]:
    recipient = (student.email or "").strip()
    if not is_valid_email(recipient):
        return False, "No valid email address registered for this student."
    cfg = _get_smtp_settings()
    if not cfg["ready"]:
        return False, cfg["config_error"]

    subject = "Rathinam 3D Exam Nav – Student Password Setup / Reset Code"
    body = (
        f"Dear {student.full_name},\n\n"
        f"Your verification code to set or reset your Rathinam Exam Hall Navigation password is: {code}\n\n"
        "This code expires in 15 minutes. Never share this code with anyone.\n\n"
        "Regards,\n"
        "Examination Cell\n"
        "Rathinam Technical Campus."
    )
    server = None
    try:
        server = _open_smtp_server(cfg)
        _send_mime_message(server, cfg, recipient, subject, body)
        return True, None
    except Exception as exc:
        return False, _format_smtp_error(exc)
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass


def verify_smtp_connection(verify_handshake: bool = True, test_recipient: str | None = None) -> dict:
    """Checks backend/.env SMTP settings and optionally verifies TLS handshake/login without exposing secrets."""
    cfg = _get_smtp_settings()
    result = {
        "ok": False,
        "smtp_configured": cfg["ready"],
        "connection_ok": False,
        "host": cfg["host"] or None,
        "port": cfg["port"],
        "use_tls": cfg["use_tls"],
        "mail_from_set": cfg["mail_from_set"],
        "missing_fields": cfg["missing_fields"],
        "message": cfg["config_error"] or "SMTP settings loaded from backend/.env.",
    }
    if not cfg["ready"]:
        return result

    if not verify_handshake:
        result["ok"] = True
        return result

    server = None
    try:
        server = _open_smtp_server(cfg)
        result["connection_ok"] = True
        if test_recipient:
            clean_to = test_recipient.strip()
            if not is_valid_email(clean_to):
                result["message"] = f"SMTP login succeeded, but invalid test recipient: {test_recipient}"
                return result
            _send_mime_message(
                server,
                cfg,
                clean_to,
                "Rathinam 3D Exam Nav – SMTP Verification Test",
                (
                    "This is a verification email from the Rathinam 3D Exam Hall Navigation System.\n\n"
                    f"SMTP Host: {cfg['host']}:{cfg['port']} (TLS={cfg['use_tls']})\n"
                    "Live email delivery is working."
                ),
            )
            result["message"] = f"SMTP TLS login succeeded and test email sent to {clean_to}."
        else:
            result["message"] = f"SMTP TLS handshake and login verified against {cfg['host']}:{cfg['port']}."
        result["ok"] = True
    except Exception as exc:
        result["connection_ok"] = False
        result["message"] = _format_smtp_error(exc)
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass
    return result


def _latest_allotment_for_student(student_id: int) -> ExamAllotment | None:
    return (
        ExamAllotment.query.filter_by(student_id=student_id)
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .order_by(ExamAllotment.is_published.desc(), ExamAllotment.id.desc())
        .first()
    )


def _build_bulk_personalized_body(stu, message_body: str, portal_url: str, allotment: ExamAllotment | None) -> str:
    full_name = (stu.full_name or "Student").strip()
    reg_no = (stu.register_number or "").strip()
    tower = (allotment.tower if allotment and allotment.tower else "Not Assigned Yet").strip()
    hall_no = (allotment.hall_number if allotment and allotment.hall_number else "Not Assigned Yet").strip()
    seat_no = (allotment.seat_number if allotment and allotment.seat_number else "Not Assigned Yet").strip()

    body = (
        message_body.replace("{{student_name}}", full_name)
        .replace("{{register_number}}", reg_no)
        .replace("{{tower}}", tower)
        .replace("{{hallNo}}", hall_no)
        .replace("{{hall_number}}", hall_no)
        .replace("{{seatNumber}}", seat_no)
        .replace("{{seat_number}}", seat_no)
    )

    has_allotment_details = (
        "Tower:" in body and ("Hall No:" in body or "Exam Hall:" in body) and "Seat Number:" in body
    )
    if not has_allotment_details:
        details_block = (
            f"Allotment Details ({reg_no}):\n"
            f"Tower: {tower}\n"
            f"Hall No: {hall_no}\n"
            f"Seat Number: {seat_no}"
        )
        body = f"{body.rstrip()}\n\n{details_block}"

    if portal_url and portal_url not in body:
        body = f"{body.rstrip()}\n\nStudent Portal: {portal_url}"
    return body


FLAGGED_LINK_OR_DUP_TYPES = {"mismatched_link", "duplicate_name", "duplicate_email"}


def _flagged_student_reasons(students: list) -> dict[int, str]:
    """Reuses audit_students_for_email to detect duplicate or admin-matched student records."""
    if not students:
        return {}
    admins = User.query.filter_by(role="admin").all()
    audit = audit_students_for_email(students, admins)
    flagged: dict[int, str] = {}
    for w in audit.get("warnings", []):
        reasons = [
            iss["message"]
            for iss in w.get("issues", [])
            if iss.get("type") in FLAGGED_LINK_OR_DUP_TYPES
        ]
        if reasons:
            flagged[w["student_id"]] = "; ".join(reasons)
    return flagged


def send_allotment_email(allotment, force_retry: bool = False, valid_emails_only: bool = False) -> EmailLog | None:
    student = allotment.student
    recipient = (student.email or "").strip()

    if not force_retry:
        already_sent = EmailLog.query.filter_by(
            user_id=student.id, allotment_id=allotment.id, status="sent"
        ).first()
        if already_sent:
            return already_sent

    subject, body = build_allotment_email_content(allotment)

    if not is_valid_email(recipient):
        if valid_emails_only:
            allotment.email_status = "skipped_invalid_email"
            db.session.commit()
            return None
        log = EmailLog(
            user_id=student.id,
            allotment_id=allotment.id,
            recipient_email=recipient or "N/A",
            subject=subject,
            body=body,
            status="failed",
            error_message=f"Invalid or typo email address: {recipient or 'missing'}",
        )
        allotment.email_status = "failed"
        db.session.add(log)
        db.session.commit()
        return log

    cfg = _get_smtp_settings()
    if not cfg["ready"]:
        log = EmailLog(
            user_id=student.id,
            allotment_id=allotment.id,
            recipient_email=recipient,
            subject=subject,
            body=body,
            status="pending",
            error_message=cfg["config_error"],
        )
        allotment.email_status = "pending"
        db.session.add(log)
        db.session.commit()
        return log

    server = None
    try:
        server = _open_smtp_server(cfg)
        pdf_bytes, pdf_name = build_student_personal_pdf_attachment(student)
        _send_mime_message(server, cfg, recipient, subject, body, pdf_bytes, pdf_name)

        log = EmailLog(
            user_id=student.id,
            allotment_id=allotment.id,
            recipient_email=recipient,
            subject=subject,
            body=body,
            status="sent",
            sent_at=datetime.now(timezone.utc),
        )
        allotment.email_status = "sent"
    except Exception as exc:
        log = EmailLog(
            user_id=student.id,
            allotment_id=allotment.id,
            recipient_email=recipient,
            subject=subject,
            body=body,
            status="failed",
            error_message=_format_smtp_error(exc),
        )
        allotment.email_status = "failed"
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass

    db.session.add(log)
    db.session.commit()
    return log


def send_bulk_custom_emails(
    students: list,
    subject: str,
    message_body: str,
    portal_url: str,
    valid_emails_only: bool = True,
    skip_flagged: bool = True,
) -> dict:
    cfg = _get_smtp_settings()
    smtp_ready = cfg["ready"]
    flagged_reasons = _flagged_student_reasons(students) if skip_flagged else {}

    logs = []
    results = []
    sent_count = 0
    failed_count = 0
    pending_count = 0
    skipped_invalid_count = 0
    skipped_flagged_count = 0

    eligible_exists = any(
        (is_valid_email((s.email or "").strip()) or not valid_emails_only)
        and (s.id not in flagged_reasons)
        for s in students
    )

    server = None
    smtp_connect_error = None
    if smtp_ready and eligible_exists:
        try:
            server = _open_smtp_server(cfg)
        except Exception as exc:
            smtp_connect_error = _format_smtp_error(exc)
            server = None

    try:
        for stu in students:
            recipient = (stu.email or "").strip()
            valid_email = is_valid_email(recipient)

            if not valid_email and valid_emails_only:
                skipped_invalid_count += 1
                results.append(
                    {
                        "student_id": stu.id,
                        "register_number": stu.register_number,
                        "student_name": stu.full_name,
                        "email": recipient or "",
                        "status": "skipped_invalid_email",
                        "reason": f"Invalid, empty, or typo-domain email: {recipient or 'missing'}",
                    }
                )
                continue

            if skip_flagged and stu.id in flagged_reasons:
                skipped_flagged_count += 1
                results.append(
                    {
                        "student_id": stu.id,
                        "register_number": stu.register_number,
                        "student_name": stu.full_name,
                        "email": recipient,
                        "status": "skipped_flagged",
                        "reason": flagged_reasons[stu.id],
                    }
                )
                continue

            allotment = _latest_allotment_for_student(stu.id)
            personalized_body = _build_bulk_personalized_body(stu, message_body, portal_url, allotment)

            if not valid_email:
                log = EmailLog(
                    user_id=stu.id,
                    allotment_id=allotment.id if allotment else None,
                    recipient_email=recipient or "N/A",
                    subject=subject,
                    body=personalized_body,
                    status="failed",
                    error_message=f"Invalid or typo student email address: {recipient or 'missing'}",
                )
                failed_count += 1
            elif not smtp_ready:
                log = EmailLog(
                    user_id=stu.id,
                    allotment_id=allotment.id if allotment else None,
                    recipient_email=recipient,
                    subject=subject,
                    body=personalized_body,
                    status="pending",
                    error_message=cfg["config_error"],
                )
                pending_count += 1
            elif smtp_connect_error or server is None:
                log = EmailLog(
                    user_id=stu.id,
                    allotment_id=allotment.id if allotment else None,
                    recipient_email=recipient,
                    subject=subject,
                    body=personalized_body,
                    status="failed",
                    error_message=smtp_connect_error or "SMTP connection failed.",
                )
                failed_count += 1
            else:
                try:
                    pdf_bytes, pdf_name = build_student_personal_pdf_attachment(stu)
                    _send_mime_message(server, cfg, recipient, subject, personalized_body, pdf_bytes, pdf_name)
                    log = EmailLog(
                        user_id=stu.id,
                        allotment_id=allotment.id if allotment else None,
                        recipient_email=recipient,
                        subject=subject,
                        body=personalized_body,
                        status="sent",
                        sent_at=datetime.now(timezone.utc),
                    )
                    sent_count += 1
                except Exception as exc:
                    log = EmailLog(
                        user_id=stu.id,
                        allotment_id=allotment.id if allotment else None,
                        recipient_email=recipient,
                        subject=subject,
                        body=personalized_body,
                        status="failed",
                        error_message=_format_smtp_error(exc),
                    )
                    failed_count += 1

            db.session.add(log)
            db.session.add(
                Notification(
                    user_id=stu.id,
                    title=subject,
                    message=personalized_body,
                    channel="email",
                    status=log.status,
                    is_read=False,
                )
            )
            logs.append(log)
            results.append(
                {
                    "student_id": stu.id,
                    "register_number": stu.register_number,
                    "student_name": stu.full_name,
                    "email": recipient,
                    "status": log.status,
                    "reason": log.error_message,
                }
            )
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass

    db.session.commit()
    return {
        "total": len(students),
        "sent": sent_count,
        "failed": failed_count,
        "pending": pending_count,
        "skipped_invalid_email": skipped_invalid_count,
        "skipped_flagged": skipped_flagged_count,
        "smtp_configured": smtp_ready,
        "results": results,
        "logs": [l.to_dict() for l in logs],
    }


def send_single_student_email(
    student: User,
    subject: str,
    message_body: str,
    portal_url: str,
    allow_flagged: bool = False,
) -> dict:
    """Validates and sends an email notification to one specific student only."""
    recipient = (student.email or "").strip()
    if not is_valid_email(recipient):
        return {
            "ok": False,
            "http_status": 400,
            "status": "skipped_invalid_email",
            "error": (
                f"Cannot send to {student.register_number}: invalid, empty, or typo email "
                f"'{recipient or 'missing'}'. Fix the email address first."
            ),
        }

    all_students = User.query.filter_by(role="student").all()
    admins = User.query.filter_by(role="admin").all()
    audit = audit_students_for_email(all_students, admins)
    warning_entry = next((w for w in audit.get("warnings", []) if w["student_id"] == student.id), None)
    flag_messages = [
        iss["message"]
        for iss in (warning_entry.get("issues", []) if warning_entry else [])
        if iss.get("type") in FLAGGED_LINK_OR_DUP_TYPES
    ]
    if flag_messages and not allow_flagged:
        return {
            "ok": False,
            "http_status": 409,
            "requires_confirmation": True,
            "status": "requires_confirmation",
            "warnings": flag_messages,
            "error": f"Student {student.register_number} has warning flags: {'; '.join(flag_messages)}",
        }

    cfg = _get_smtp_settings()
    allotment = _latest_allotment_for_student(student.id)
    personalized_body = _build_bulk_personalized_body(student, message_body, portal_url, allotment)

    if not cfg["ready"]:
        log = EmailLog(
            user_id=student.id,
            allotment_id=allotment.id if allotment else None,
            recipient_email=recipient,
            subject=subject,
            body=personalized_body,
            status="pending",
            error_message=cfg["config_error"],
        )
    else:
        server = None
        try:
            server = _open_smtp_server(cfg)
            pdf_bytes, pdf_name = build_student_personal_pdf_attachment(student)
            _send_mime_message(server, cfg, recipient, subject, personalized_body, pdf_bytes, pdf_name)
            log = EmailLog(
                user_id=student.id,
                allotment_id=allotment.id if allotment else None,
                recipient_email=recipient,
                subject=subject,
                body=personalized_body,
                status="sent",
                sent_at=datetime.now(timezone.utc),
            )
        except Exception as exc:
            log = EmailLog(
                user_id=student.id,
                allotment_id=allotment.id if allotment else None,
                recipient_email=recipient,
                subject=subject,
                body=personalized_body,
                status="failed",
                error_message=_format_smtp_error(exc),
            )
        finally:
            if server is not None:
                try:
                    server.quit()
                except Exception:
                    pass

    db.session.add(log)
    db.session.add(
        Notification(
            user_id=student.id,
            title=subject,
            message=personalized_body,
            channel="email",
            status=log.status,
            is_read=False,
        )
    )
    db.session.commit()

    return {
        "ok": log.status == "sent",
        "http_status": 200,
        "status": log.status,
        "smtp_configured": cfg["ready"],
        "log": log.to_dict(),
        "result": {
            "student_id": student.id,
            "register_number": student.register_number,
            "student_name": student.full_name,
            "email": recipient,
            "status": log.status,
            "reason": log.error_message,
        },
        "message": (
            f"Email sent to {student.register_number} ({recipient})."
            if log.status == "sent"
            else f"Notification status for {student.register_number} ({recipient}): {log.status} — {log.error_message}"
        ),
    }


def _dispatch_existing_log(log: EmailLog, cfg: dict, server=None, connect_error: str | None = None) -> None:
    """Dispatches an existing failed/pending EmailLog using the student's latest valid email address."""
    stu = log.user
    recipient = ((stu.email if stu else log.recipient_email) or "").strip()
    log.recipient_email = recipient or "N/A"

    if not is_valid_email(recipient):
        log.status = "failed"
        log.error_message = f"Invalid or typo student email address: {recipient or 'missing'}"
        return
    if not cfg["ready"]:
        log.status = "pending"
        log.error_message = cfg["config_error"]
        return
    if connect_error or server is None:
        log.status = "failed"
        log.error_message = connect_error or "SMTP connection failed."
        return

    try:
        if stu:
            pdf_bytes, pdf_name = build_student_personal_pdf_attachment(stu)
            _send_mime_message(server, cfg, recipient, log.subject, log.body, pdf_bytes, pdf_name)
        else:
            _send_mime_message(server, cfg, recipient, log.subject, log.body)
        log.status = "sent"
        log.error_message = None
        log.sent_at = datetime.now(timezone.utc)
        if log.allotment_id:
            allotment = ExamAllotment.query.get(log.allotment_id)
            if allotment:
                allotment.email_status = "sent"
    except Exception as exc:
        log.status = "failed"
        log.error_message = _format_smtp_error(exc)


def retry_email_log(log_id: int) -> EmailLog:
    log = EmailLog.query.get_or_404(log_id)
    cfg = _get_smtp_settings()
    server = None
    connect_error = None
    if cfg["ready"] and is_valid_email((log.user.email if log.user else log.recipient_email) or ""):
        try:
            server = _open_smtp_server(cfg)
        except Exception as exc:
            connect_error = _format_smtp_error(exc)

    try:
        _dispatch_existing_log(log, cfg, server, connect_error)
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass
    db.session.commit()
    return log


def requeue_student_email_logs(student_id: int, new_email: str | None = None) -> int:
    """Updates failed/pending email logs when a student's email is fixed and queues them for retry."""
    pending_or_failed = EmailLog.query.filter(
        EmailLog.user_id == student_id, EmailLog.status.in_(["failed", "pending"])
    ).all()
    if not pending_or_failed:
        return 0

    clean_email = (new_email or "").strip()
    valid = is_valid_email(clean_email) if clean_email else False
    for log in pending_or_failed:
        if clean_email:
            log.recipient_email = clean_email
        if valid:
            log.status = "pending"
            log.error_message = "Email updated; queued for retry."
            if log.allotment_id:
                allotment = ExamAllotment.query.get(log.allotment_id)
                if allotment and allotment.email_status == "failed":
                    allotment.email_status = "pending"
    db.session.commit()
    return len(pending_or_failed)


def retry_all_pending_or_failed_emails(
    valid_emails_only: bool = True,
    skip_flagged: bool = False,
    log_ids: list[int] | None = None,
) -> dict:
    query = EmailLog.query.filter(EmailLog.status.in_(["failed", "pending"]))
    if log_ids:
        query = query.filter(EmailLog.id.in_(log_ids))
    logs = query.order_by(EmailLog.created_at.desc()).all()
    if not logs:
        return {
            "total": 0,
            "sent": 0,
            "failed": 0,
            "pending": 0,
            "skipped_invalid_email": 0,
            "skipped_flagged": 0,
            "smtp_configured": is_smtp_configured(),
            "results": [],
            "logs": [],
        }

    cfg = _get_smtp_settings()
    students_in_logs = [l.user for l in logs if l.user is not None]
    flagged_reasons = _flagged_student_reasons(students_in_logs) if skip_flagged else {}

    results = []
    processed_logs = []
    skipped_invalid_count = 0
    skipped_flagged_count = 0

    eligible_logs = []
    for log in logs:
        stu = log.user
        recipient = ((stu.email if stu else log.recipient_email) or "").strip()
        if valid_emails_only and not is_valid_email(recipient):
            if stu and recipient:
                log.recipient_email = recipient
            skipped_invalid_count += 1
            results.append(
                {
                    "log_id": log.id,
                    "student_id": stu.id if stu else log.user_id,
                    "register_number": stu.register_number if stu else None,
                    "student_name": stu.full_name if stu else None,
                    "email": recipient,
                    "status": "skipped_invalid_email",
                    "reason": f"Invalid, empty, or typo-domain email: {recipient or 'missing'}",
                }
            )
            continue
        if skip_flagged and stu and stu.id in flagged_reasons:
            skipped_flagged_count += 1
            results.append(
                {
                    "log_id": log.id,
                    "student_id": stu.id,
                    "register_number": stu.register_number,
                    "student_name": stu.full_name,
                    "email": recipient,
                    "status": "skipped_flagged",
                    "reason": flagged_reasons[stu.id],
                }
            )
            continue
        eligible_logs.append(log)

    server = None
    connect_error = None
    if cfg["ready"] and eligible_logs:
        try:
            server = _open_smtp_server(cfg)
        except Exception as exc:
            connect_error = _format_smtp_error(exc)

    try:
        for log in eligible_logs:
            _dispatch_existing_log(log, cfg, server, connect_error)
            processed_logs.append(log)
            stu = log.user
            results.append(
                {
                    "log_id": log.id,
                    "student_id": stu.id if stu else log.user_id,
                    "register_number": stu.register_number if stu else None,
                    "student_name": stu.full_name if stu else None,
                    "email": log.recipient_email,
                    "status": log.status,
                    "reason": log.error_message,
                }
            )
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass

    db.session.commit()
    return {
        "total": len(logs),
        "sent": sum(1 for l in processed_logs if l.status == "sent"),
        "failed": sum(1 for l in processed_logs if l.status == "failed"),
        "pending": sum(1 for l in processed_logs if l.status == "pending"),
        "skipped_invalid_email": skipped_invalid_count,
        "skipped_flagged": skipped_flagged_count,
        "smtp_configured": cfg["ready"],
        "results": results,
        "logs": [l.to_dict() for l in processed_logs],
    }
