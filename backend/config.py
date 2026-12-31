import os
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)


def _split_csv_env(val: str) -> list[str]:
    return [item.strip().lower() for item in (val or "").split(",") if item.strip()]


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "rathinam-exam-nav-3d-secret-key-2026")
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'exam_nav.db')}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_HTTPONLY = True

    # WhatsApp Cloud API (preserved)
    WHATSAPP_VERIFY_TOKEN = os.environ.get("WHATSAPP_VERIFY_TOKEN", "rathinam_verify_2026")
    WHATSAPP_ACCESS_TOKEN = os.environ.get("WHATSAPP_ACCESS_TOKEN", "")
    WHATSAPP_PHONE_NUMBER_ID = os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "")

    # Firebase / Google Sign-In verification & role allowlists
    FIREBASE_PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "exam-nav-3d")
    GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
    ADMIN_ALLOWED_EMAILS = _split_csv_env(
        os.environ.get(
            "ADMIN_ALLOWED_EMAILS",
            os.environ.get("VITE_ADMIN_ALLOWED_EMAILS", "coe@rathinam.in,manickamnagaraj259@gmail.com"),
        )
    )
    STUDENT_ALLOWED_DOMAINS = _split_csv_env(
        os.environ.get("STUDENT_ALLOWED_DOMAINS", "")
    )
    PORTAL_URL = os.environ.get("PORTAL_URL", "http://localhost:5173/")

    # SMTP Email Configuration (loaded strictly from environment variables)
    SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587") or 587)
    SMTP_USERNAME = os.environ.get("SMTP_USERNAME", "").strip()
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "").strip()
    SMTP_USE_TLS = os.environ.get("SMTP_USE_TLS", "true").strip().lower() in ("1", "true", "yes", "on")
    MAIL_FROM = (
        os.environ.get("MAIL_FROM")
        or os.environ.get("SMTP_FROM_EMAIL")
        or os.environ.get("SMTP_USERNAME")
        or ""
    ).strip()
    SMTP_FROM_EMAIL = MAIL_FROM
