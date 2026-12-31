import React, { useState } from "react";
import { Eye, EyeOff, GraduationCap, KeyRound, Loader2, LogIn, ShieldCheck, X } from "lucide-react";
import { api } from "../api/client";
import { signInWithGooglePopup } from "../firebase";
import RathinamLogo from "./RathinamLogo";

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.5 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.8 9.2-7.3 0-.5-.1-.9-.1-1.3H12z" />
      <path fill="#34A853" d="M3.5 7.4l3.2 2.3C7.6 7.8 9.6 6.5 12 6.5c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.5 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4z" />
      <path fill="#FBBC05" d="M12 21.6c2.5 0 4.6-.8 6.1-2.2l-2.9-2.4c-.8.5-1.8.9-3.2.9-2.4 0-4.5-1.6-5.2-3.8l-3.2 2.5c1.6 3 4.8 5 8.4 5z" />
      <path fill="#4285F4" d="M21.2 14.3c.1-.4.2-.9.2-1.4 0-.5-.1-.9-.2-1.4H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.8-1.6 3-4 3-6.4z" />
    </svg>
  );
}

export default function LoginModal({ initialRole = "student", onClose, onAuthenticated }) {
  const [portalRole, setPortalRole] = useState(initialRole); // "student" | "admin"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStage, setResetStage] = useState("request"); // request | confirm
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetMsg, setResetMsg] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setResetMsg("");
    setLoading(true);
    try {
      if (forgotMode && portalRole === "student") {
        if (resetStage === "request") {
          const res = await api.forgotPassword(email.trim());
          setResetMsg(res.message);
          setResetStage("confirm");
        } else {
          const res = await api.resetPassword(email.trim(), resetCode.trim(), newPassword);
          setResetMsg(res.message);
          setForgotMode(false);
          setResetStage("request");
          setResetCode("");
          setNewPassword("");
        }
      } else {
        const res = await api.login(email.trim(), password, portalRole);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError("");
    setResetMsg("");
    setGoogleLoading(true);
    try {
      const gRes = await signInWithGooglePopup();
      const signedEmail = (gRes.email || "").trim().toLowerCase();

      // Optional frontend allowlist/domain pre-check (authoritative check remains in Flask backend)
      const adminEnv = (import.meta.env.VITE_ADMIN_ALLOWED_EMAILS || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (portalRole === "admin" && adminEnv.length > 0 && !adminEnv.includes(signedEmail)) {
        throw new Error(`Google account (${signedEmail}) is not in the allowed Admin emails list.`);
      }

      const studentDomains = (import.meta.env.VITE_STUDENT_ALLOWED_DOMAINS || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (portalRole === "student" && studentDomains.length > 0) {
        const domain = signedEmail.split("@")[1] || "";
        if (!studentDomains.includes(domain)) {
          throw new Error(`Student login requires a college email (${studentDomains.join(", ")}).`);
        }
      }

      const res = await api.googleLogin(gRes.idToken, portalRole);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message || "Google Sign-In failed.");
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = loading || googleLoading;

  return (
    <div className="modal-backdrop">
      <div
        className="glass-panel-strong modal-card"
        style={{
          background: "rgba(6, 14, 34, 0.82)",
          border: "1px solid rgba(56, 189, 248, 0.34)",
          boxShadow: "0 28px 80px rgba(2, 6, 23, 0.8), 0 0 42px rgba(37, 99, 235, 0.22)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <RathinamLogo size="sm" showSubtitle={false} />
            <div style={{ borderLeft: "1px solid rgba(56, 189, 248, 0.25)", paddingLeft: 12 }}>
              <div style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                {portalRole === "admin" ? "ADMIN LOGIN" : "STUDENT LOGIN"}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#38bdf8" }}>
                Rathinam Technical Campus
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={busy}>
            <X size={15} />
          </button>
        </div>

        {/* Two Login Types Only: Student Login & Admin Login */}
        <div className="login-tabs" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`login-tab ${portalRole === "student" ? "active" : ""}`}
            onClick={() => {
              setPortalRole("student");
              setForgotMode(false);
              setError("");
              setResetMsg("");
            }}
            disabled={busy}
          >
            <GraduationCap size={14} /> Student Login
          </button>
          <button
            type="button"
            className={`login-tab ${portalRole === "admin" ? "active" : ""}`}
            onClick={() => {
              setPortalRole("admin");
              setForgotMode(false);
              setError("");
              setResetMsg("");
            }}
            disabled={busy}
          >
            <ShieldCheck size={14} /> Admin Login
          </button>
        </div>

        {/* Continue with Google (Firebase Auth + Backend Role Verification) */}
        {!forgotMode && (
          <>
            <button
              type="button"
              className="btn"
              onClick={handleGoogleLogin}
              disabled={busy}
              style={{
                width: "100%",
                padding: "10px 14px",
                background: "rgba(255, 255, 255, 0.94)",
                color: "#0f172a",
                borderColor: "rgba(226, 232, 240, 0.9)",
                fontWeight: 700,
              }}
            >
              {googleLoading ? <Loader2 size={16} className="spin" /> : <GoogleIcon />}
              {googleLoading
                ? "Verifying Google Account..."
                : `Continue with Google (${portalRole === "admin" ? "Admin" : "Student"})`}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                margin: "14px 0",
                fontSize: "0.7rem",
                color: "#64748b",
              }}
            >
              <span style={{ flex: 1, height: 1, background: "rgba(148,163,184,0.2)" }} />
              <span>OR USE COLLEGE EMAIL</span>
              <span style={{ flex: 1, height: 1, background: "rgba(148,163,184,0.2)" }} />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Official College Email Address</label>
            <input
              className="input"
              type="email"
              placeholder={portalRole === "admin" ? "coe@rathinam.in" : "student@rathinam.in"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          {!forgotMode ? (
            <div className="field">
              <label>Password</label>
              <div style={{ position: "relative" }}>
                <input
                  className="input"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: 40 }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  style={{
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "#94a3b8",
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          ) : resetStage === "confirm" ? (
            <>
              <div className="field">
                <label>6-Digit Verification Code (Sent to Email)</label>
                <input
                  className="input"
                  type="text"
                  placeholder="Enter 6-digit code"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>New Password (min 6 characters)</label>
                <input
                  className="input"
                  type="password"
                  placeholder="Create new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>
            </>
          ) : null}

          {error && <div className="login-error">{error}</div>}
          {resetMsg && (
            <div className="badge badge-green" style={{ padding: "9px 12px", borderRadius: 10, marginBottom: 12, width: "100%" }}>
              {resetMsg}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", padding: "11px 14px", marginTop: 4 }}
            disabled={busy}
          >
            {loading ? (
              <Loader2 size={16} className="spin" />
            ) : forgotMode ? (
              <KeyRound size={16} />
            ) : (
              <LogIn size={16} />
            )}
            {loading
              ? portalRole === "admin"
                ? "Verifying Administrator..."
                : "Signing In..."
              : forgotMode
              ? resetStage === "confirm"
                ? "Verify Code & Update Password"
                : "Send Reset Code"
              : portalRole === "admin"
              ? "Login as Admin"
              : "Login as Student"}
          </button>

          {portalRole === "student" && (
            <div style={{ marginTop: 12, textAlign: "right" }}>
              <button
                type="button"
                onClick={() => {
                  setForgotMode((v) => !v);
                  setResetStage("request");
                  setError("");
                  setResetMsg("");
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "#7dd3fc",
                  fontSize: "0.76rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {forgotMode ? "← Back to Student Login" : "Forgot Password?"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
