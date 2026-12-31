import json
from datetime import datetime, timezone
from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash
from extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    register_number = db.Column(db.String(40), unique=True, nullable=True, index=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), nullable=True)
    phone = db.Column(db.String(30), nullable=True)
    department = db.Column(db.String(80), nullable=True)
    semester = db.Column(db.String(40), nullable=True, default="Semester VI")
    photo_url = db.Column(db.String(512), nullable=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), default="student", nullable=False)
    reset_token_hash = db.Column(db.String(128), nullable=True)
    reset_token_expires = db.Column(db.String(40), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    allotments = db.relationship(
        "ExamAllotment",
        backref="student",
        lazy=True,
        cascade="all, delete-orphan",
    )
    notifications = db.relationship(
        "Notification",
        backref="user",
        lazy=True,
        cascade="all, delete-orphan",
    )

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_safe_dict(self) -> dict:
        return {
            "id": self.id,
            "register_number": self.register_number,
            "username": self.username,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "department": self.department,
            "semester": self.semester or "Semester VI",
            "photo_url": self.photo_url,
            "role": self.role,
        }


class ExamHallConfig(db.Model):
    """Configurable exam halls per tower and floor so no room numbers are hardcoded."""

    __tablename__ = "exam_hall_configs"

    id = db.Column(db.Integer, primary_key=True)
    tower = db.Column(db.String(60), nullable=False, default="Main Academic Block")
    floor_index = db.Column(db.Integer, nullable=False, default=0)  # 0=Ground .. 5=Fifth
    floor_label = db.Column(db.String(40), nullable=False, default="Ground Floor")
    hall_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    wing = db.Column(db.String(40), nullable=False, default="Center")
    rows = db.Column(db.Integer, nullable=False, default=5)
    cols = db.Column(db.Integer, nullable=False, default=6)
    bay_index = db.Column(db.Integer, nullable=False, default=10)
    corridor_side = db.Column(db.String(20), nullable=False, default="front")
    is_active = db.Column(db.Boolean, default=True)

    @property
    def capacity(self) -> int:
        return self.rows * self.cols

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "tower": self.tower,
            "floor_index": self.floor_index,
            "floor_label": self.floor_label,
            "hall_number": self.hall_number,
            "wing": self.wing,
            "rows": self.rows,
            "cols": self.cols,
            "capacity": self.capacity,
            "bay_index": self.bay_index,
            "corridor_side": self.corridor_side,
            "is_active": self.is_active,
        }


class Examination(db.Model):
    """Published/Draft Examination Timetable Schedule."""

    __tablename__ = "examinations"

    id = db.Column(db.Integer, primary_key=True)
    exam_title = db.Column(db.String(160), nullable=False, default="End Semester Examination")
    subject_code = db.Column(db.String(40), nullable=False, index=True)
    subject_name = db.Column(db.String(160), nullable=False)
    exam_date = db.Column(db.String(40), nullable=False)
    session = db.Column(db.String(10), nullable=False, default="FN")  # FN | AN
    exam_time = db.Column(db.String(60), nullable=False)
    tower = db.Column(db.String(80), nullable=False, default="Main Academic Block")
    block = db.Column(db.String(60), nullable=False, default="Block A")
    department = db.Column(db.String(80), nullable=True, default="All")
    is_published = db.Column(db.Boolean, default=False)
    is_active = db.Column(db.Boolean, default=True)
    superseded_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "exam_title": self.exam_title,
            "subject_code": self.subject_code,
            "subject_name": self.subject_name,
            "exam_date": self.exam_date,
            "session": self.session,
            "exam_time": self.exam_time,
            "tower": self.tower,
            "block": self.block,
            "department": self.department,
            "is_published": self.is_published,
            "is_active": True if self.is_active is None else self.is_active,
            "superseded_at": self.superseded_at.isoformat() if self.superseded_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ExamAllotment(db.Model):
    __tablename__ = "exam_allotments"

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    exam_title = db.Column(db.String(150), nullable=False)
    subject_code = db.Column(db.String(40), nullable=True)
    subject_name = db.Column(db.String(160), nullable=True)
    exam_date = db.Column(db.String(40), nullable=False)
    session = db.Column(db.String(10), nullable=True, default="FN")
    exam_time = db.Column(db.String(60), nullable=False)
    tower = db.Column(db.String(60), nullable=False, default="Main Academic Block")
    block = db.Column(db.String(60), nullable=True, default="Block A")
    floor_index = db.Column(db.Integer, nullable=False, default=0)
    floor_label = db.Column(db.String(40), nullable=False, default="Ground Floor")
    hall_number = db.Column(db.String(40), nullable=False, index=True)
    seat_number = db.Column(db.String(20), nullable=False)
    seat_row = db.Column(db.Integer, nullable=False, default=1)
    seat_col = db.Column(db.Integer, nullable=False, default=1)
    notified = db.Column(db.Boolean, default=False)
    is_published = db.Column(db.Boolean, default=True)
    is_active = db.Column(db.Boolean, default=True)
    superseded_at = db.Column(db.DateTime, nullable=True)
    email_status = db.Column(db.String(30), default="pending")
    whatsapp_status = db.Column(db.String(30), default="pending")
    whatsapp_message_id = db.Column(db.String(120), nullable=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    def to_student_dict(self) -> dict:
        """Only exposes authorized fields for the logged-in student."""
        return {
            "id": self.id,
            "student_name": self.student.full_name,
            "register_number": self.student.register_number,
            "department": self.student.department,
            "exam_title": self.exam_title,
            "subject_code": self.subject_code,
            "subject_name": self.subject_name or self.exam_title,
            "exam_date": self.exam_date,
            "session": self.session or ("AN" if "PM" in (self.exam_time or "").upper() and "09:" not in (self.exam_time or "") else "FN"),
            "exam_time": self.exam_time,
            "tower": self.tower,
            "block": self.block or "Block A",
            "floor_index": self.floor_index,
            "floor_label": self.floor_label,
            "hall_number": self.hall_number,
            "seat_number": self.seat_number,
            "seat_row": self.seat_row,
            "seat_col": self.seat_col,
            "notified": self.notified,
            "is_published": True if self.is_published is None else self.is_published,
            "is_active": True if self.is_active is None else self.is_active,
            "email_status": self.email_status or "pending",
            "whatsapp_status": self.whatsapp_status,
        }

    def to_admin_dict(self) -> dict:
        data = self.to_student_dict()
        data["student_id"] = self.student_id
        data["email"] = self.student.email
        data["phone"] = self.student.phone
        data["department"] = self.student.department
        data["updated_at"] = self.updated_at.isoformat() if self.updated_at else None
        return data


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.Text, nullable=False)
    channel = db.Column(db.String(30), default="web")
    status = db.Column(db.String(30), default="delivered")
    is_read = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "message": self.message,
            "channel": self.channel,
            "status": self.status,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class EmailLog(db.Model):
    __tablename__ = "email_logs"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    allotment_id = db.Column(db.Integer, db.ForeignKey("exam_allotments.id"), nullable=True, index=True)
    recipient_email = db.Column(db.String(160), nullable=False)
    subject = db.Column(db.String(220), nullable=False)
    body = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(30), default="pending", nullable=False)  # pending | sent | failed
    error_message = db.Column(db.Text, nullable=True)
    sent_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    user = db.relationship("User", lazy=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "student_name": self.user.full_name if self.user else None,
            "register_number": self.user.register_number if self.user else None,
            "allotment_id": self.allotment_id,
            "recipient_email": self.recipient_email,
            "subject": self.subject,
            "status": self.status,
            "error_message": self.error_message,
            "sent_at": self.sent_at.isoformat() if self.sent_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class WhatsAppConfig(db.Model):
    __tablename__ = "whatsapp_config"

    id = db.Column(db.Integer, primary_key=True)
    verify_token = db.Column(db.String(120), default="rathinam_verify_2026")
    phone_number_id = db.Column(db.String(120), default="")
    access_token = db.Column(db.String(512), default="")
    auto_notify_on_allotment = db.Column(db.Boolean, default=True)
    simulation_mode = db.Column(db.Boolean, default=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    def to_dict(self, mask_token: bool = True) -> dict:
        token = self.access_token or ""
        masked = (
            f"{token[:6]}...{token[-4:]}" if mask_token and len(token) > 12 else ("••••" if mask_token and token else token)
        )
        return {
            "verify_token": self.verify_token,
            "phone_number_id": self.phone_number_id,
            "access_token_masked": masked,
            "has_access_token": bool(token),
            "auto_notify_on_allotment": self.auto_notify_on_allotment,
            "simulation_mode": self.simulation_mode,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class WhatsAppLog(db.Model):
    __tablename__ = "whatsapp_logs"

    id = db.Column(db.Integer, primary_key=True)
    direction = db.Column(db.String(20), nullable=False)  # outbound | inbound | status
    recipient = db.Column(db.String(40), nullable=True)
    message_id = db.Column(db.String(120), nullable=True)
    status = db.Column(db.String(40), nullable=False)
    payload_json = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self) -> dict:
        parsed = None
        if self.payload_json:
            try:
                parsed = json.loads(self.payload_json)
            except ValueError:
                parsed = self.payload_json
        return {
            "id": self.id,
            "direction": self.direction,
            "recipient": self.recipient,
            "message_id": self.message_id,
            "status": self.status,
            "payload": parsed,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class PublishedDocument(db.Model):
    """Stores admin-uploaded Timetable & Hall Allocation PDFs; students can only view published ones."""

    __tablename__ = "published_documents"

    id = db.Column(db.Integer, primary_key=True)
    doc_type = db.Column(db.String(40), nullable=False)  # timetable | hall_allocation
    title = db.Column(db.String(200), nullable=False)
    original_filename = db.Column(db.String(200), nullable=False)
    stored_filename = db.Column(db.String(240), nullable=False)
    is_published = db.Column(db.Boolean, default=False, nullable=False)
    is_active = db.Column(db.Boolean, default=True)
    superseded_at = db.Column(db.DateTime, nullable=True)
    uploaded_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "doc_type": self.doc_type,
            "title": self.title,
            "original_filename": self.original_filename,
            "is_published": self.is_published,
            "is_active": True if self.is_active is None else self.is_active,
            "superseded_at": self.superseded_at.isoformat() if self.superseded_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
