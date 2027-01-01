import os
import click
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import inspect, text

BACKEND_DIR = os.path.abspath(os.path.dirname(__file__))
ENV_PATH = os.path.join(BACKEND_DIR, ".env")
load_dotenv(ENV_PATH, override=True)

from config import Config
from extensions import db, login_manager
from models import (
    EmailLog,
    ExamAllotment,
    ExamHallConfig,
    Examination,
    Notification,
    PublishedDocument,
    User,
    WhatsAppConfig,
)


def create_app() -> Flask:
    load_dotenv(ENV_PATH, override=True)
    app = Flask(__name__)
    app.config.from_object(Config)
    app.config["SMTP_HOST"] = os.environ.get("SMTP_HOST", app.config.get("SMTP_HOST", "")).strip()
    app.config["SMTP_PORT"] = int(os.environ.get("SMTP_PORT", app.config.get("SMTP_PORT", 587)) or 587)
    app.config["SMTP_USERNAME"] = os.environ.get("SMTP_USERNAME", app.config.get("SMTP_USERNAME", "")).strip()
    app.config["SMTP_PASSWORD"] = os.environ.get("SMTP_PASSWORD", app.config.get("SMTP_PASSWORD", "")).strip()
    app.config["SMTP_USE_TLS"] = (
        os.environ.get("SMTP_USE_TLS", str(app.config.get("SMTP_USE_TLS", True)))
        .strip()
        .lower()
        in ("1", "true", "yes", "on")
    )
    mail_from = (
        os.environ.get("MAIL_FROM")
        or os.environ.get("SMTP_FROM_EMAIL")
        or os.environ.get("SMTP_USERNAME")
        or app.config.get("MAIL_FROM", "")
    ).strip()
    app.config["MAIL_FROM"] = mail_from
    app.config["SMTP_FROM_EMAIL"] = mail_from
    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": [
                    "http://localhost:5173",
                    "http://127.0.0.1:5173",
                    "http://localhost:5175",
                    "http://127.0.0.1:5175",
                    "https://exam-nav-3d.onrender.com",
                ]
            }
        },
        supports_credentials=True,
    )

    db.init_app(app)
    login_manager.init_app(app)

    @login_manager.user_loader
    def load_user(user_id: str):
        return db.session.get(User, int(user_id))

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify({"error": "Authentication required."}), 401

    from blueprints.admin import admin_bp
    from blueprints.auth import auth_bp
    from blueprints.campus import campus_bp
    from blueprints.student import student_bp
    from blueprints.whatsapp import whatsapp_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(student_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(campus_bp)
    app.register_blueprint(whatsapp_bp)

    @app.get("/")
    def index():
        return jsonify({"status": "ok", "service": "Rathinam Exam Nav 3D API"})

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "Rathinam Exam Nav 3D API"})

    @app.cli.command("test-smtp")
    @click.option("--to", "recipient", default="", help="Optional recipient email to send a test message.")
    @click.option("--no-handshake", is_flag=True, help="Only check backend/.env fields without connecting.")
    def test_smtp_cli(recipient: str, no_handshake: bool):
        """Verify backend/.env SMTP configuration and TLS handshake without exposing secrets."""
        from services.email_service import verify_smtp_connection

        res = verify_smtp_connection(
            verify_handshake=not no_handshake,
            test_recipient=recipient.strip() or None,
        )
        click.echo(
            f"smtp_configured={res['smtp_configured']} connection_ok={res['connection_ok']} "
            f"host={res['host']} port={res['port']} tls={res['use_tls']} mail_from_set={res['mail_from_set']}"
        )
        if res["missing_fields"]:
            click.echo(f"missing_fields={','.join(res['missing_fields'])}")
        click.echo(res["message"])
        if not res["ok"]:
            raise SystemExit(1)

    @app.cli.command("retry-emails")
    def retry_emails_cli():
        """Retry all failed and pending EmailLog notifications using current backend/.env SMTP settings."""
        from services.email_service import retry_all_pending_or_failed_emails

        res = retry_all_pending_or_failed_emails()
        click.echo(
            f"total={res['total']} sent={res['sent']} pending={res['pending']} "
            f"failed={res['failed']} smtp_configured={res['smtp_configured']}"
        )

    with app.app_context():
        db.create_all()
        ensure_schema_columns()
        seed_initial_data()

    return app


def ensure_schema_columns() -> None:
    """Safely adds new columns to existing SQLite tables without deleting existing records."""
    inspector = inspect(db.engine)
    tables = inspector.get_table_names()

    if "users" in tables:
        existing_u = {col["name"] for col in inspector.get_columns("users")}
        with db.engine.begin() as conn:
            if "phone" not in existing_u:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(30)"))
            if "semester" not in existing_u:
                conn.execute(text("ALTER TABLE users ADD COLUMN semester VARCHAR(40) DEFAULT 'Semester I'"))
            if "photo_url" not in existing_u:
                conn.execute(text("ALTER TABLE users ADD COLUMN photo_url VARCHAR(512)"))
            if "reset_token_hash" not in existing_u:
                conn.execute(text("ALTER TABLE users ADD COLUMN reset_token_hash VARCHAR(128)"))
            if "reset_token_expires" not in existing_u:
                conn.execute(text("ALTER TABLE users ADD COLUMN reset_token_expires VARCHAR(40)"))

    if "examinations" in tables:
        existing_e = {col["name"] for col in inspector.get_columns("examinations")}
        with db.engine.begin() as conn:
            if "is_active" not in existing_e:
                conn.execute(text("ALTER TABLE examinations ADD COLUMN is_active BOOLEAN DEFAULT 1"))
            if "superseded_at" not in existing_e:
                conn.execute(text("ALTER TABLE examinations ADD COLUMN superseded_at DATETIME"))
            conn.execute(text("UPDATE examinations SET is_active = 1 WHERE is_active IS NULL"))

    if "exam_allotments" in tables:
        existing = {col["name"] for col in inspector.get_columns("exam_allotments")}
        additions = {
            "subject_name": "VARCHAR(160)",
            "session": "VARCHAR(10) DEFAULT 'FN'",
            "block": "VARCHAR(60) DEFAULT 'Block A'",
            "is_published": "BOOLEAN DEFAULT 1",
            "is_active": "BOOLEAN DEFAULT 1",
            "superseded_at": "DATETIME",
            "email_status": "VARCHAR(30) DEFAULT 'pending'",
        }
        with db.engine.begin() as conn:
            for col_name, col_def in additions.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE exam_allotments ADD COLUMN {col_name} {col_def}"))
            conn.execute(text("UPDATE exam_allotments SET is_active = 1 WHERE is_active IS NULL"))

    if "published_documents" in tables:
        existing_d = {col["name"] for col in inspector.get_columns("published_documents")}
        with db.engine.begin() as conn:
            if "is_active" not in existing_d:
                conn.execute(text("ALTER TABLE published_documents ADD COLUMN is_active BOOLEAN DEFAULT 1"))
            if "superseded_at" not in existing_d:
                conn.execute(text("ALTER TABLE published_documents ADD COLUMN superseded_at DATETIME"))
            conn.execute(text("UPDATE published_documents SET is_active = 1 WHERE is_active IS NULL"))


def seed_initial_data() -> None:
    """
    Initializes only structural campus hall geometry, WhatsApp config, and admin account.
    NEVER seeds demo/sample/mock students, demo examinations, or demo allotments.
    """
    if not WhatsAppConfig.query.first():
        db.session.add(
            WhatsAppConfig(
                verify_token=Config.WHATSAPP_VERIFY_TOKEN,
                simulation_mode=True,
                auto_notify_on_allotment=True,
            )
        )

    if not ExamHallConfig.query.first():
        configurable_halls = [
            ExamHallConfig(
                tower="Tower A",
                floor_index=1,
                floor_label="First Floor",
                hall_number="A101",
                wing="West",
                rows=4,
                cols=6,
                bay_index=3,
                corridor_side="front",
            ),
            ExamHallConfig(
                tower="Tower B",
                floor_index=1,
                floor_label="First Floor",
                hall_number="B101",
                wing="Center",
                rows=4,
                cols=5,
                bay_index=10,
                corridor_side="front",
            ),
            ExamHallConfig(
                tower="Tower C",
                floor_index=1,
                floor_label="First Floor",
                hall_number="C101",
                wing="East",
                rows=4,
                cols=5,
                bay_index=16,
                corridor_side="front",
            ),
        ]
        db.session.add_all(configurable_halls)

    # Ensure at least one administrator account exists (never seed demo students)
    if not User.query.filter_by(role="admin").first():
        admin = User(
            register_number=None,
            username="admin",
            full_name="Controller of Examinations",
            email="coe@rathinam.in",
            phone="",
            department="Examination Cell",
            role="admin",
        )
        admin.set_password(os.environ.get("ADMIN_INITIAL_PASSWORD", "admin123"))
        db.session.add(admin)

    db.session.commit()


app = create_app()

if __name__ == "__main__":
    extra_watch = [ENV_PATH] if os.path.exists(ENV_PATH) else None
    app.run(host="127.0.0.1", port=5000, debug=True, extra_files=extra_watch)