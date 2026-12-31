import React, { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Compass,
  DoorOpen,
  Eye,
  MapPin,
  Navigation,
  Sparkles,
  UserCheck,
} from "lucide-react";

export default function StudentJourneyPanel({
  user,
  allotment,
  viewMode,
  isNavigatingToHall,
  isFlythroughActive,
  flythroughLabel,
  selectedSeat,
  onExploreCampus,
  onNavigateToExamHall,
  onStartFlythrough,
  onEnterExamHall,
  onBackToCampus,
  onFocusMySeat,
}) {
  const [showDetails, setShowDetails] = useState(true);

  if (!user || user.role !== "student") return null;

  return (
    <aside className="glass-panel-strong journey-panel">
      {/* Personalised Welcome Header */}
      <div>
        <div style={{ fontSize: "0.7rem", color: "#38bdf8", fontWeight: 700, letterSpacing: "0.06em" }}>
          WELCOME TO RATHINAM CAMPUS
        </div>
        <div style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: 2 }}>{user.full_name}</div>
        <div style={{ fontSize: "0.76rem", color: "#94a3b8" }}>
          Register No: <strong style={{ color: "#e2e8f0" }}>{user.register_number}</strong>
        </div>
      </div>

      {!allotment ? (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: "rgba(15, 29, 58, 0.55)",
            border: "1px solid rgba(148,163,184,0.18)",
            fontSize: "0.82rem",
            color: "#cbd5e1",
          }}
        >
          No published examination allotment found for your Register Number yet.
        </div>
      ) : (
        <>
          {/* Three Primary Actions */}
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <button
              type="button"
              className={`btn ${showDetails ? "btn-active" : ""}`}
              onClick={() => setShowDetails((v) => !v)}
            >
              <Eye size={15} color="#38bdf8" /> VIEW EXAM DETAILS
            </button>
            <button type="button" className="btn" onClick={onExploreCampus}>
              <Compass size={15} color="#38bdf8" /> EXPLORE 3D CAMPUS
            </button>
            {viewMode === "campus" ? (
              <button type="button" className="btn btn-primary" onClick={onNavigateToExamHall}>
                <MapPin size={15} /> NAVIGATE TO EXAM HALL
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onFocusMySeat}>
                <Sparkles size={15} /> HIGHLIGHT MY SEAT ({allotment.seat_number})
              </button>
            )}
          </div>

          {showDetails && (
            <>
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: "rgba(15, 29, 58, 0.68)",
                  border: "1px solid rgba(56, 189, 248, 0.25)",
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#38bdf8", fontWeight: 700 }}>
                  {allotment.subject_code || "EXAM"}
                </div>
                <div style={{ fontSize: "0.86rem", fontWeight: 700, margin: "2px 0 8px" }}>
                  {allotment.exam_title}
                </div>
                <div style={{ display: "flex", gap: 10, fontSize: "0.74rem", color: "#cbd5e1", flexWrap: "wrap" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Calendar size={13} color="#38bdf8" /> {allotment.exam_date}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Clock size={13} color="#38bdf8" /> {allotment.exam_time}
                  </span>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="glass-panel" style={{ padding: 9, borderRadius: 11 }}>
                  <div style={{ fontSize: "0.64rem", color: "#94a3b8" }}>TOWER</div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, marginTop: 2 }}>{allotment.tower}</div>
                </div>
                <div className="glass-panel" style={{ padding: 9, borderRadius: 11 }}>
                  <div style={{ fontSize: "0.64rem", color: "#94a3b8" }}>FLOOR</div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, marginTop: 2, color: "#7dd3fc" }}>
                    {allotment.floor_label}
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: 9, borderRadius: 11 }}>
                  <div style={{ fontSize: "0.64rem", color: "#94a3b8" }}>HALL NUMBER</div>
                  <div style={{ fontSize: "0.9rem", fontWeight: 800, marginTop: 2, color: "#38bdf8" }}>
                    {allotment.hall_number}
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: 9, borderRadius: 11 }}>
                  <div style={{ fontSize: "0.64rem", color: "#94a3b8" }}>SEAT NUMBER</div>
                  <div style={{ fontSize: "0.9rem", fontWeight: 800, marginTop: 2, color: "#4ade80" }}>
                    {allotment.seat_number}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Corridor Flythrough & Enter Exam Hall Actions (shown only when navigating) */}
          {viewMode === "campus" && isNavigatingToHall && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={onStartFlythrough}
                disabled={isFlythroughActive}
              >
                <Navigation size={15} color="#38bdf8" />
                {isFlythroughActive ? `Navigating: ${flythroughLabel || "..."}` : "Animate Corridor Camera"}
              </button>
              <button type="button" className="btn btn-active" onClick={onEnterExamHall}>
                <DoorOpen size={15} /> Enter Exam Hall ({allotment.hall_number})
              </button>
              <div style={{ fontSize: "0.7rem", color: "#94a3b8", lineHeight: 1.4 }}>
                Note: Internal corridor & room layout is a configurable 3D virtual representation.
              </div>
            </div>
          )}

          {viewMode === "interior" && (
            <>
              <button type="button" className="btn" onClick={onBackToCampus}>
                <ArrowLeft size={15} /> Back to Corridor Navigation
              </button>

              {selectedSeat && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: selectedSeat.is_my_seat
                      ? "rgba(14, 165, 233, 0.16)"
                      : "rgba(15, 29, 58, 0.7)",
                    border: selectedSeat.is_my_seat
                      ? "1px solid rgba(56, 189, 248, 0.65)"
                      : "1px solid rgba(148, 163, 184, 0.25)",
                  }}
                >
                  {selectedSeat.is_my_seat && selectedSeat.authorized_details ? (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#4ade80", fontSize: "0.74rem", fontWeight: 700, marginBottom: 6 }}>
                        <UserCheck size={14} /> AUTHORIZED SEAT VERIFIED
                      </div>
                      <div style={{ fontSize: "0.8rem", display: "grid", gap: 4 }}>
                        <div>
                          <span style={{ color: "#94a3b8" }}>Student Name: </span>
                          <strong>{selectedSeat.authorized_details.student_name}</strong>
                        </div>
                        <div>
                          <span style={{ color: "#94a3b8" }}>Register No: </span>
                          <strong>{selectedSeat.authorized_details.register_number}</strong>
                        </div>
                        <div>
                          <span style={{ color: "#94a3b8" }}>Exam Hall: </span>
                          <strong>{selectedSeat.authorized_details.exam_hall_number}</strong>
                        </div>
                        <div>
                          <span style={{ color: "#94a3b8" }}>Seat Number: </span>
                          <strong style={{ color: "#38bdf8" }}>{selectedSeat.authorized_details.seat_number}</strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: "0.78rem", color: "#cbd5e1" }}>
                      <strong>Seat {selectedSeat.seat_number}</strong> —{" "}
                      {selectedSeat.occupied
                        ? "Reserved for another candidate (details protected)."
                        : "Unassigned desk."}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </aside>
  );
}
