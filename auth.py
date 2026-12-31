import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required, login_user, logout_user
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from extensions import db
from models import Notification, User
from services.email_service import send_password_reset_code_email

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    identifier = (
        data.get("email") or data.get("identifier") or data.get("username") or ""
    ).strip()
    password = data.get("password") or ""
    portal_role = (data.get("portal_role") or "").strip().lower()

    if not identifier or not password:
        return jsonify({"error": "Email address and password are required."}), 400

    # Authenticate by email (or username/register number), never trusting frontend-supplied role
    user = User.query.filter(
        (db.func.lower(User.email) == identifier.lower())
        | (db.func.lower(User.username) == identifier.lower())
        | (db.func.lower(User.register_number) == identifier.lower())
    ).first()

    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email address or password."}), 401

    if portal_role == "admin" and user.role != "admin":
        return jsonify({"error": "Access denied. Administrator account required."}), 403

    if portal_role == "student" and user.role != "student":
        return jsonify({"error": "Please use Admin Login for administrator accounts."}), 403

    login_user(user, remember=True)
    return jsonify({"user": user.to_safe_dict()})


@auth_bp.post("/google")
def google_login():
    """
    Verifies Firebase/Google ID token cryptographically on the server,
    matches the verified email against registered accounts in the database,
    and enforces strict role-based access (never trusting frontend role claims).
    """
    data = request.get_json(silent=True) or {}
    token = (data.get("id_token") or "").strip()
    portal_role = (data.get("portal_role") or "").strip().lower()

    if not token:
        return jsonify({"error": "Google ID token is required."}), 400

    project_id = current_app.config.get("FIREBASE_PROJECT_ID", "exam-nav-3d")
    google_client_id = current_app.config.get("GOOGLE_CLIENT_ID", "")
    claims = None

    try:
        req_adapter = google_requests.Request()
        try:
            claims = google_id_token.verify_firebase_token(
                token, req_adapter, audience=project_id
            )
        except Exception:
            if google_client_id:
                claims = google_id_token.verify_oauth2_token(
                    token, req_adapter, audience=google_client_id
                )
            else:
                raise
    except Exception as exc:
        return jsonify({"error": f"Invalid or expired Google token: {exc}"}), 401

    email = (claims.get("email") or "").strip().lower()
    email_verified = bool(claims.get("email_verified", False))
    if not email or not email_verified:
        return jsonify({"error": "Verified Google email address is required."}), 401

    admin_allowlist = [e.lower() for e in current_app.config.get("ADMIN_ALLOWED_EMAILS", [])]
    student_domains = [d.lower() for d in current_app.config.get("STUDENT_ALLOWED_DOMAINS", [])]

    user = User.query.filter(db.func.lower(User.email) == email).first()

    if portal_role == "admin":
        if user and user.role == "admin":
            pass
        elif user and user.role != "admin":
            return jsonify({"error": "Access denied. Only authorized admin accounts can use Admin Login."}), 403
        elif email in admin_allowlist:
            # Provision authorized admin account from server-side allowlist on first Google sign-in
            display_name = (claims.get("name") or email.split("@")[0]).strip()
            base_username = email.split("@")[0].lower()
            if User.query.filter_by(username=base_username).first():
                base_username = f"admin_{base_username}"
            user = User(
                register_number=None,
                username=base_username,
                full_name=display_name,
                email=email,
                department="Examination Cell",
                role="admin",
            )
            user.set_password(claims.get("sub") or "google-oauth-admin")
            db.session.add(user)
            db.session.commit()
        else:
            return jsonify(
                {
                    "error": f"Google account ({email}) is not authorized for Administrator access."
                }
            ), 403
    else:
        # Student Google Sign-In: optional college domain enforcement + registered student DB check
        if student_domains:
            domain = email.split("@")[-1] if "@" in email else ""
            if domain not in student_domains:
                return jsonify(
                    {
                        "error": f"Student Google Sign-In requires an official college email domain ({', '.join(student_domains)})."
                    }
                ), 403

        if not user:
            return jsonify(
                {
                    "error": f"Google account ({email}) is not registered in Rathinam Examination Cell records."
                }
            ), 403

        if user.role != "student":
            return jsonify({"error": "This Google account is an Administrator account. Please use Admin Login."}), 403

    picture = claims.get("picture")
    if picture and picture != user.photo_url:
        user.photo_url = picture
        db.session.commit()

    login_user(user, remember=True)
    return jsonify({"user": user.to_safe_dict()})


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip()
    if not email:
        return jsonify({"error": "Please enter your registered email address."}), 400

    user = User.query.filter(
        db.func.lower(User.email) == email.lower(), User.role == "student"
    ).first()
    if user:
        raw_code = f"{secrets.randbelow(900000) + 100000}"
        code_hash = hashlib.sha256(raw_code.encode("utf-8")).hexdigest()
        expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        user.reset_token_hash = code_hash
        user.reset_token_expires = expires_at
        sent_ok, _ = send_password_reset_code_email(user, raw_code)
        db.session.add(
            Notification(
                user_id=user.id,
                title="Password Reset Requested",
                message=(
                    "A 6-digit password reset verification code was sent to your registered email."
                    if sent_ok
                    else "Your password reset request has been logged with the Examination Cell."
                ),
                channel="email" if sent_ok else "web",
                status="sent" if sent_ok else "recorded",
                is_read=False,
            )
        )
        db.session.commit()

    return jsonify(
        {"message": "If this student email is registered, a 6-digit reset code has been sent to it."}
    )


@auth_bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip()
    code = (data.get("reset_code") or "").strip()
    new_password = data.get("new_password") or ""

    if not email or not code or len(new_password) < 6:
        return jsonify({"error": "Email, 6-digit reset code, and a password of at least 6 characters are required."}), 400

    user = User.query.filter(
        db.func.lower(User.email) == email.lower(), User.role == "student"
    ).first()
    if not user or not user.reset_token_hash or not user.reset_token_expires:
        return jsonify({"error": "Invalid or expired reset code."}), 400

    try:
        expires_dt = datetime.fromisoformat(user.reset_token_expires)
        if expires_dt.tzinfo is None:
            expires_dt = expires_dt.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_dt:
            return jsonify({"error": "Reset code has expired. Please request a new code."}), 400
    except ValueError:
        return jsonify({"error": "Invalid reset token state."}), 400

    submitted_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()
    if not secrets.compare_digest(submitted_hash, user.reset_token_hash):
        return jsonify({"error": "Invalid reset code."}), 400

    user.set_password(new_password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    db.session.commit()
    return jsonify({"message": "Password updated securely. You may now sign in with your new password."})


@auth_bp.post("/logout")
@login_required
def logout():
    logout_user()
    return jsonify({"message": "Logged out successfully."})


@auth_bp.get("/me")
def me():
    if not current_user.is_authenticated:
        return jsonify({"authenticated": False, "user": None})
    return jsonify({"authenticated": True, "user": current_user.to_safe_dict()})
