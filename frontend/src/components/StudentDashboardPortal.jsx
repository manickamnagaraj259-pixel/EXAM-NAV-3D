import React, { useState } from "react";
import {
  Bell,
  Calendar,
  Clock,
  Compass,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  User,
  X,
} from "lucide-react";
import { api } from "../api/client";
import RathinamLogo from "./RathinamLogo";
import StudentPdfViewer from "./StudentPdfViewer";

function StudentAvatar({ user, size = 44 }) {
  if (user?.photo_url) {
    return (
      <img
        src={user.photo_url}
        alt={user.full_name}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          objectFit: "cover",
          border: "2px solid rgba(56, 189, 248, 0.65)",
        }}
      />
    );
  }
  const initials = (user?.full_name || "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        background: "linear-gradient(135deg, #2563eb, #0ea5e9)",
        color: "#fff",
        fontWeight: 800,
        fontSize: size * 0.36,
        border: "2px solid rgba(186, 230, 253, 0.55)",
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  );
}

export default function StudentDashboardPortal({
  user,
  dashboard,
  onNavigate3D,
  onMarkNotificationRead,
  onLogout,
}) {
  const [section, setSection] = useState("dashboard"); // dashboard | timetable | allocation | pdfs | notifications | profile
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user || user.role !== "student") return null;

  const allotments = dashboard?.allotments || [];
  const timetable = dashboard?.timetable || [];
  const publishedPdfs = dashboard?.published_pdfs || [];
  const notifications = dashboard?.notifications || [];
  const unreadCount = dashboard?.unread_count || 0;
  const primary = allotments[0] || null;

  // Exact Requested Student Menu
  const navItems = [
    { id: "dashboard", label: "My Dashboard", icon: LayoutDashboard },
    { id: "timetable", label: "My Timetable", icon: Calendar },
    { id: "allocation", label: "My Hall Allocation", icon: MapPin },
    { id: "pdfs", label: "View Examination PDF", icon: FileText, badge: publishedPdfs.length + 1 },
    { id: "nav3d", label: "3D Hall Navigation", icon: Compass },
    { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
    { id: "profile", label: "My Profile", icon: User },
  ];

  function handleSelectNav(id) {
    setMobileMenuOpen(false);
    if (id === "nav3d") {
      onNavigate3D();
      return;
    }
    setSection(id);
  }

  return (
    <div className="portal-backdrop">
      <div className="glass-panel-strong portal-shell">
        {/* Mobile Header */}
        <div className="portal-mobile-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <RathinamLogo size="sm" showSubtitle={false} />
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#38bdf8" }}>Student Portal</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setMobileMenuOpen((v) => !v)}>
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>

        {/* Left Sidebar Menu */}
        <aside className={`portal-sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <div style={{ paddingBottom: 14, borderBottom: "1px solid rgba(56, 189, 248, 0.18)" }}>
            <RathinamLogo size="sm" showSubtitle={false} />
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
              <StudentAvatar user={user} size={40} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {user.full_name}
                </div>
                <div style={{ fontSize: "0.7rem", color: "#38bdf8", fontWeight: 600 }}>
                  {user.register_number}
                </div>
              </div>
            </div>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1, marginTop: 12 }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-nav-btn ${isActive ? "active" : ""}`}
                  onClick={() => handleSelectNav(item.id)}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                    <Icon size={16} />
                    {item.label}
                  </span>
                  {item.badge > 0 && <span className="badge badge-blue">{item.badge}</span>}
                </button>
              );
            })}
          </nav>

          <button type="button" className="btn btn-danger" style={{ width: "100%" }} onClick={onLogout}>
            <LogOut size={15} /> Logout
          </button>
        </aside>

        {/* Main Content Panel */}
        <main className="portal-main">
          {section === "dashboard" && (
            <div style={{ display: "grid", gap: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <StudentAvatar user={user} size={56} />
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "#38bdf8", fontWeight: 700, letterSpacing: "0.08em" }}>
                      INDIVIDUAL STUDENT PORTAL
                    </div>
                    <h2 style={{ fontSize: "1.42rem", fontWeight: 800, marginTop: 2 }}>
                      Welcome, {user.full_name}
                    </h2>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Reg No: <strong style={{ color: "#e2e8f0" }}>{user.register_number}</strong> •{" "}
                      {user.department} • <strong style={{ color: "#7dd3fc" }}>{user.semester || "Semester VI"}</strong>
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "#64748b" }}>
                      {user.email} • Mobile: <strong style={{ color: "#cbd5e1" }}>{user.phone || "—"}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a
                    href={api.getPersonalPdfUrl(true)}
                    download={`${user.register_number || "Student"}_Exam_Timetable_Hall.pdf`}
                    className="btn"
                    style={{ textDecoration: "none" }}
                  >
                    <Download size={15} color="#4ade80" /> Download Personal PDF
                  </a>
                  <button type="button" className="btn" onClick={() => setSection("pdfs")}>
                    <FileText size={15} color="#38bdf8" /> View Examination PDF
                  </button>
                  <button type="button" className="btn btn-primary" onClick={onNavigate3D}>
                    <Compass size={16} /> 3D Hall Navigation
                  </button>
                </div>
              </div>

              {/* Upcoming Examination & Hall Allocation Card */}
              {primary ? (
                <div className="glass-panel" style={{ padding: 18, borderColor: "rgba(56, 189, 248, 0.4)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                    <div>
                      <span className="badge badge-blue">{primary.subject_code || "EXAM"}</span>
                      <span className="badge badge-green" style={{ marginLeft: 8 }}>
                        {primary.session} Session
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 14, fontSize: "0.8rem", color: "#cbd5e1" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <Calendar size={14} color="#38bdf8" /> {primary.exam_date}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <Clock size={14} color="#38bdf8" /> {primary.exam_time}
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: "1.08rem", fontWeight: 800, marginBottom: 14 }}>
                    {primary.subject_name || primary.exam_title}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>TOWER NAME</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 700, marginTop: 3 }}>{primary.tower}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>FLOOR NUMBER</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 700, marginTop: 3, color: "#7dd3fc" }}>
                        {primary.floor_label} (Floor {primary.floor_index})
                      </div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>HALL NUMBER</div>
                      <div style={{ fontSize: "1rem", fontWeight: 800, marginTop: 3, color: "#38bdf8" }}>
                        {primary.hall_number}
                      </div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>SEAT NUMBER</div>
                      <div style={{ fontSize: "1rem", fontWeight: 800, marginTop: 3, color: "#4ade80" }}>
                        {primary.seat_number}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="glass-panel" style={{ padding: 18, color: "#94a3b8" }}>
                  No examination hall allocation has been published for your register number yet.
                </div>
              )}

              {/* Upcoming Exam Dates & Timetable */}
              <div className="glass-panel" style={{ padding: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <strong style={{ fontSize: "0.95rem" }}>Upcoming Examination Timetable</strong>
                  <button type="button" className="btn btn-sm" onClick={() => setSection("timetable")}>
                    View Full Timetable
                  </button>
                </div>
                {timetable.length === 0 && allotments.length === 0 ? (
                  <div style={{ fontSize: "0.82rem", color: "#94a3b8" }}>No published timetable entries yet.</div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Upcoming Exam Date</th>
                          <th>Session</th>
                          <th>Subject Code</th>
                          <th>Subject Name</th>
                          <th>Examination Timing</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(timetable.length > 0 ? timetable : allotments).slice(0, 6).map((item, idx) => (
                          <tr key={idx}>
                            <td><strong>{item.exam_date}</strong></td>
                            <td><span className="badge badge-blue">{item.session || "FN"}</span></td>
                            <td>{item.subject_code || "—"}</td>
                            <td>{item.subject_name || item.exam_title}</td>
                            <td>{item.exam_time}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === "timetable" && (
            <div style={{ display: "grid", gap: 16 }}>
              <div>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>My Examination Timetable</h2>
                <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                  Personalised schedule for {user.full_name} ({user.register_number} • {user.department} • {user.semester || "Semester VI"})
                </div>
              </div>
              <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Exam Date</th>
                      <th>FN / AN Session</th>
                      <th>Subject Code</th>
                      <th>Subject Name</th>
                      <th>Examination Timing</th>
                      <th>Tower</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(timetable.length > 0 ? timetable : allotments).map((item, idx) => (
                      <tr key={idx}>
                        <td><strong>{item.exam_date}</strong></td>
                        <td><span className="badge badge-blue">{item.session || "FN"}</span></td>
                        <td><strong>{item.subject_code || "—"}</strong></td>
                        <td>{item.subject_name || item.exam_title}</td>
                        <td>{item.exam_time}</td>
                        <td>{item.tower}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "allocation" && (
            <div style={{ display: "grid", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>My Hall Allocation</h2>
                  <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                    Verified hall & seat assignments for {user.register_number} only
                  </div>
                </div>
                <button type="button" className="btn btn-primary" onClick={onNavigate3D}>
                  <Compass size={15} /> Launch 3D Hall Navigation
                </button>
              </div>
              <div style={{ display: "grid", gap: 12 }}>
                {allotments.length === 0 ? (
                  <div className="glass-panel" style={{ padding: 18, color: "#94a3b8" }}>
                    No hall allocation published yet.
                  </div>
                ) : (
                  allotments.map((a) => (
                    <div key={a.id} className="glass-panel" style={{ padding: 16 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                        <div>
                          <span className="badge badge-blue">{a.subject_code || "EXAM"}</span>
                          <strong style={{ marginLeft: 10, fontSize: "0.96rem" }}>{a.subject_name || a.exam_title}</strong>
                        </div>
                        <span className="badge badge-green">Hall {a.hall_number} • Seat {a.seat_number}</span>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, fontSize: "0.8rem", color: "#cbd5e1" }}>
                        <div><span style={{ color: "#94a3b8" }}>Date:</span> {a.exam_date}</div>
                        <div><span style={{ color: "#94a3b8" }}>Session:</span> {a.session} ({a.exam_time})</div>
                        <div><span style={{ color: "#94a3b8" }}>Tower Name:</span> {a.tower}</div>
                        <div><span style={{ color: "#94a3b8" }}>Floor Number:</span> {a.floor_label} (Floor {a.floor_index})</div>
                        <div><span style={{ color: "#94a3b8" }}>Hall Number:</span> {a.hall_number}</div>
                        <div><span style={{ color: "#94a3b8" }}>Seat Number:</span> {a.seat_number}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === "pdfs" && (
            <div style={{ display: "grid", gap: 16 }}>
              <div>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Published Examination PDFs</h2>
                <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                  Read-only viewer for published Timetable and Hall Allocation PDFs.
                </div>
              </div>
              <StudentPdfViewer documents={publishedPdfs} />
            </div>
          )}

          {section === "notifications" && (
            <div style={{ display: "grid", gap: 14 }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Notifications</h2>
              {notifications.length === 0 ? (
                <div className="glass-panel" style={{ padding: 18, color: "#94a3b8" }}>
                  No notifications received yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="glass-panel"
                    style={{
                      padding: 14,
                      borderColor: n.is_read ? "rgba(148,163,184,0.18)" : "rgba(56, 189, 248, 0.55)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong style={{ fontSize: "0.9rem" }}>{n.title}</strong>
                      {!n.is_read && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onMarkNotificationRead(n.id)}
                        >
                          Mark Read
                        </button>
                      )}
                    </div>
                    <p style={{ fontSize: "0.8rem", color: "#cbd5e1", marginTop: 6 }}>{n.message}</p>
                    <div style={{ fontSize: "0.7rem", color: "#64748b", marginTop: 6 }}>{n.created_at}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === "profile" && (
            <div style={{ display: "grid", gap: 16 }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>My Profile</h2>
              <div className="glass-panel" style={{ padding: 20, display: "grid", gap: 12, maxWidth: 560 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14, paddingBottom: 12, borderBottom: "1px solid rgba(148,163,184,0.15)" }}>
                  <StudentAvatar user={user} size={62} />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>{user.full_name}</div>
                    <div style={{ fontSize: "0.78rem", color: "#38bdf8" }}>{user.email}</div>
                  </div>
                </div>
                <div><span style={{ color: "#94a3b8", fontSize: "0.78rem" }}>Register Number</span><div style={{ fontWeight: 700 }}>{user.register_number}</div></div>
                <div><span style={{ color: "#94a3b8", fontSize: "0.78rem" }}>Department</span><div style={{ fontWeight: 700 }}>{user.department}</div></div>
                <div><span style={{ color: "#94a3b8", fontSize: "0.78rem" }}>Semester</span><div style={{ fontWeight: 700 }}>{user.semester || "Semester VI"}</div></div>
                <div><span style={{ color: "#94a3b8", fontSize: "0.78rem" }}>Mobile</span><div style={{ fontWeight: 700 }}>{user.phone || "—"}</div></div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
