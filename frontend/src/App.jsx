import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Eye,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "./api/client";
import CampusSceneCanvas from "./three/CampusSceneCanvas";
import { CAMERA_PRESETS, FLOORS } from "./three/campusConstants";
import CinematicSmokeIntro from "./three/CinematicSmokeIntro";
import RathinamLogo from "./components/RathinamLogo";
import LoginModal from "./components/LoginModal";
import StudentJourneyPanel from "./components/StudentJourneyPanel";
import StudentDashboardPortal from "./components/StudentDashboardPortal";
import AdminDashboardModal from "./components/AdminDashboardModal";

export default function App() {
  const [sceneReady, setSceneReady] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [user, setUser] = useState(null);
  const [campusData, setCampusData] = useState({ halls: [], floors: FLOORS });
  const [studentDashboard, setStudentDashboard] = useState(null);
  const [showStudentPortal, setShowStudentPortal] = useState(false);

  // 3D State
  const [viewMode, setViewMode] = useState("campus"); // campus | interior
  const [selectedFloor, setSelectedFloor] = useState(0);
  const [cutawayMode, setCutawayMode] = useState(false);
  const [isNavigatingToHall, setIsNavigatingToHall] = useState(false);
  const [cameraTargetState, setCameraTargetState] = useState({
    position: [16, 17, 62],
    target: [0, 8, 2],
    duration: 0.1,
  });

  // Navigation & Hall Interior State
  const [activeRoute, setActiveRoute] = useState(null);
  const [activeHallInfo, setActiveHallInfo] = useState(null);
  const [interiorHall, setInteriorHall] = useState(null);
  const [interiorSeats, setInteriorSeats] = useState([]);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [flythroughTrigger, setFlythroughTrigger] = useState(0);
  const [isFlythroughActive, setIsFlythroughActive] = useState(false);
  const [flythroughLabel, setFlythroughLabel] = useState("");

  // Modals & Notification Toast
  const [loginRole, setLoginRole] = useState(null); // null | "student" | "admin"
  const [showAdmin, setShowAdmin] = useState(false);
  const [toastNotification, setToastNotification] = useState(null);

  const primaryAllotment = studentDashboard?.allotments?.[0] || null;

  const refreshCampusStructure = useCallback(async () => {
    try {
      const data = await api.getCampusStructure();
      setCampusData(data);
    } catch (err) {
      console.error("Campus load error:", err);
    }
  }, []);

  const refreshStudentDashboard = useCallback(async () => {
    try {
      const dash = await api.getStudentDashboard();
      setStudentDashboard(dash);
      const unread = (dash.notifications || []).find((n) => !n.is_read) || dash.notifications?.[0];
      if (unread) {
        setToastNotification({
          ...unread,
          allotment: dash.allotments?.[0] || null,
        });
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
    }
  }, []);

  useEffect(() => {
    refreshCampusStructure();
    api
      .me()
      .then((res) => {
        if (res.authenticated && res.user) {
          setUser(res.user);
          if (res.user.role === "student") {
            refreshStudentDashboard();
            setShowStudentPortal(true);
          } else if (res.user.role === "admin") {
            setShowAdmin(true);
          }
        }
      })
      .catch(() => {});
  }, [refreshCampusStructure, refreshStudentDashboard]);

  const handleIntroComplete = useCallback(() => {
    setIntroDone(true);
    setCameraTargetState({
      position: [5.5, 9.5, 45],
      target: [1.5, 6.8, 4],
      duration: 2.1,
    });
  }, []);

  function handleExploreCampus() {
    setShowStudentPortal(false);
    setViewMode("campus");
    setCutawayMode(false);
    setIsNavigatingToHall(false);
    setActiveRoute(null);
    setCameraTargetState({ ...CAMERA_PRESETS.front, duration: 1.25 });
  }

  function handleNavigateToExamHall() {
    if (!primaryAllotment) return;
    setShowStudentPortal(false);
    setToastNotification(null);
    setViewMode("campus");
    setIsNavigatingToHall(true);
    setCutawayMode(true);
    setSelectedFloor(primaryAllotment.floor_index);
    setActiveRoute(primaryAllotment.route || null);
    setActiveHallInfo(primaryAllotment);

    const hallCoords = primaryAllotment.route?.hall_coords;
    const tx = hallCoords?.x ?? 0;
    const ty = (FLOORS[primaryAllotment.floor_index]?.elevation || 4) + 1.5;
    setCameraTargetState({
      position: [tx + 10, ty + 9, 28],
      target: [tx, ty, 2],
      duration: 1.35,
    });
  }

  function handleStartFlythrough() {
    if (!primaryAllotment?.route) return;
    setShowStudentPortal(false);
    setViewMode("campus");
    setIsNavigatingToHall(true);
    setCutawayMode(true);
    setSelectedFloor(primaryAllotment.floor_index);
    setActiveRoute(primaryAllotment.route);
    setActiveHallInfo(primaryAllotment);
    setIsFlythroughActive(true);
    setFlythroughTrigger((n) => n + 1);
  }

  async function handleEnterExamHall(hallNumberOverride = null, isAdminPreview = false) {
    const hallNo = hallNumberOverride || primaryAllotment?.hall_number;
    if (!hallNo) return;
    try {
      const data = isAdminPreview
        ? await api.previewHallAllocation(hallNo)
        : user?.role === "student"
        ? await api.getStudentHallLayout(hallNo)
        : await api.getPublicHallLayout(hallNo);

      setInteriorHall(data.hall);
      setInteriorSeats(data.seats || []);
      const mine = (data.seats || []).find((s) => s.is_my_seat) || null;
      setSelectedSeat(mine);
      setViewMode("interior");
      setShowAdmin(false);
      setShowStudentPortal(false);
      setCameraTargetState({
        position: [0, 5.4, 9.8],
        target: [0, 1.1, -0.8],
        duration: 1.2,
      });
    } catch (err) {
      console.error("Failed to open exam hall interior:", err);
    }
  }

  function handleFocusMySeat() {
    if (!interiorSeats?.length || !interiorHall) return;
    const mine = interiorSeats.find((s) => s.is_my_seat);
    if (!mine) return;
    setSelectedSeat(mine);
    const cols = interiorHall.cols || 6;
    const rows = interiorHall.rows || 5;
    const roomDepth = Math.max(12.5, rows * 1.95 + 4.4);
    const startX = -((cols - 1) * 1.85) / 2;
    const startZ = -roomDepth / 2 + 4.1;
    const sx = startX + (mine.col - 1) * 1.85;
    const sz = startZ + (mine.row - 1) * 1.85;
    setCameraTargetState({
      position: [sx + 1.8, 2.7, sz + 3.2],
      target: [sx, 0.85, sz],
      duration: 1.1,
    });
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setStudentDashboard(null);
    setShowStudentPortal(false);
    setActiveRoute(null);
    setActiveHallInfo(null);
    setToastNotification(null);
    setCutawayMode(false);
    setIsNavigatingToHall(false);
    setShowAdmin(false);
    setViewMode("campus");
    setCameraTargetState({ ...CAMERA_PRESETS.front, duration: 1.2 });
  }

  return (
    <div className="app-shell">
      {/* One-Time Cinematic Smoke Title Introduction */}
      {!introDone && <CinematicSmokeIntro onComplete={handleIntroComplete} />}

      {/* WebGL Scene Loader */}
      {!sceneReady && introDone && (
        <div className="loader-3d">
          <div className="cube-spinner" />
          <div style={{ fontWeight: 700, fontSize: "1rem", letterSpacing: "0.02em" }}>
            Loading Rathinam Technical Campus 3D...
          </div>
        </div>
      )}

      {/* Fullscreen Interactive 3D Campus Viewport (UNCHANGED) */}
      <div className="viewport-stage">
        <CampusSceneCanvas
          viewMode={viewMode}
          selectedFloor={selectedFloor}
          assignedFloor={isNavigatingToHall ? primaryAllotment?.floor_index ?? null : null}
          assignedHallNumber={isNavigatingToHall ? primaryAllotment?.hall_number ?? null : null}
          cutawayMode={cutawayMode}
          halls={campusData.halls || []}
          activeRoute={isNavigatingToHall ? activeRoute : null}
          activeHallInfo={activeHallInfo}
          interiorHall={interiorHall}
          interiorSeats={interiorSeats}
          selectedSeat={selectedSeat}
          cameraTargetState={cameraTargetState}
          flythroughTrigger={flythroughTrigger}
          onSelectHall={(hall) => {
            if (user) handleEnterExamHall(hall.hall_number, user.role === "admin");
          }}
          onEnterHall={() => handleEnterExamHall()}
          onSelectSeat={(seat) => setSelectedSeat(seat)}
          onFlythroughStage={(_, label) => setFlythroughLabel(label)}
          onFlythroughComplete={() => {
            setIsFlythroughActive(false);
            setFlythroughLabel("");
          }}
          onSceneReady={() => setSceneReady(true)}
        />
      </div>

      {/* Minimal Top HUD (UNCHANGED on landing screen) */}
      <header className="top-hud">
        <div className="glass-panel brand-pill" style={{ gap: 14, padding: "9px 18px" }}>
          <RathinamLogo size="sm" showSubtitle={false} />
          <div style={{ borderLeft: "1px solid rgba(56, 189, 248, 0.25)", paddingLeft: 14 }}>
            <div className="brand-title">3D EXAM HALL NAVIGATION</div>
            <div className="brand-sub">Rathinam Technical Campus</div>
          </div>
        </div>

        <div className="hud-actions">
          {user && viewMode === "interior" && (
            <button type="button" className="btn btn-primary" onClick={handleExploreCampus}>
              <ArrowLeft size={15} /> Return to Campus 3D
            </button>
          )}

          {user?.role === "student" && !showStudentPortal && (
            <button type="button" className="btn btn-primary" onClick={() => setShowStudentPortal(true)}>
              <LayoutDashboard size={15} /> Student Dashboard
            </button>
          )}

          {user?.role === "admin" && (
            <button type="button" className="btn btn-primary" onClick={() => setShowAdmin(true)}>
              <ShieldCheck size={15} /> Admin Dashboard
            </button>
          )}

          {user ? (
            <div className="glass-panel" style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px" }}>
              <span style={{ fontSize: "0.78rem", fontWeight: 700 }}>{user.full_name}</span>
              <button type="button" className="btn btn-sm" onClick={handleLogout}>
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          ) : (
            <>
              <button type="button" className="btn glass-login-btn" onClick={() => setLoginRole("admin")}>
                <ShieldCheck size={15} color="#38bdf8" /> ADMIN LOGIN
              </button>
              <button type="button" className="btn btn-primary glass-login-btn" onClick={() => setLoginRole("student")}>
                <LogIn size={15} /> STUDENT LOGIN
              </button>
            </>
          )}
        </div>
      </header>

      {/* Student Notification Banner (Only when in 3D navigation view) */}
      {user?.role === "student" && !showStudentPortal && toastNotification && viewMode === "campus" && (
        <div className="glass-panel-strong notif-toast">
          <div className="brand-badge" style={{ width: 38, height: 38, flexShrink: 0 }}>
            <Bell size={17} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.7rem", color: "#38bdf8", fontWeight: 700 }}>
              EXAM HALL ALLOTMENT NOTIFICATION
            </div>
            <div style={{ fontSize: "0.88rem", fontWeight: 700, margin: "2px 0" }}>
              {toastNotification.title}
            </div>
            <div style={{ fontSize: "0.76rem", color: "#cbd5e1", marginBottom: 8 }}>
              {toastNotification.message}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {primaryAllotment && (
                <button type="button" className="btn btn-sm btn-primary" onClick={handleNavigateToExamHall}>
                  <MapPin size={13} /> Navigate to Exam Hall
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  if (toastNotification.id) {
                    await api.markNotificationRead(toastNotification.id).catch(() => {});
                  }
                  setToastNotification(null);
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setToastNotification(null)}
            style={{ padding: 4 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Student 3D Navigation Panel (Only when student enters 3D mode) */}
      {user?.role === "student" && !showStudentPortal && (
        <StudentJourneyPanel
          user={user}
          allotment={primaryAllotment}
          viewMode={viewMode}
          isNavigatingToHall={isNavigatingToHall}
          isFlythroughActive={isFlythroughActive}
          flythroughLabel={flythroughLabel}
          selectedSeat={selectedSeat}
          onExploreCampus={handleExploreCampus}
          onNavigateToExamHall={handleNavigateToExamHall}
          onStartFlythrough={handleStartFlythrough}
          onEnterExamHall={() => handleEnterExamHall()}
          onBackToCampus={handleNavigateToExamHall}
          onFocusMySeat={handleFocusMySeat}
        />
      )}

      {/* Student Sidebar Dashboard Overlay (After Student Login) */}
      {user?.role === "student" && showStudentPortal && (
        <StudentDashboardPortal
          user={user}
          dashboard={studentDashboard}
          onNavigate3D={primaryAllotment ? handleNavigateToExamHall : handleExploreCampus}
          onMarkNotificationRead={async (id) => {
            await api.markNotificationRead(id);
            refreshStudentDashboard();
          }}
          onLogout={handleLogout}
        />
      )}

      {/* Interior Hall Controls */}
      {user && viewMode === "interior" && !showStudentPortal && (
        <div className="glass-panel camera-bar">
          <span style={{ fontSize: "0.72rem", color: "#94a3b8", display: "inline-flex", alignItems: "center", gap: 5, padding: "0 6px" }}>
            <Eye size={13} color="#38bdf8" /> Virtual Exam Hall Representation:
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              setCameraTargetState({ position: [0, 5.4, 9.8], target: [0, 1.1, -0.8], duration: 1.0 })
            }
          >
            Room Overview
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              setCameraTargetState({ position: [0, 2.2, 3.6], target: [0, 1.8, -6.5], duration: 1.0 })
            }
          >
            Board View
          </button>
          {primaryAllotment && (
            <button type="button" className="btn btn-sm btn-primary" onClick={handleFocusMySeat}>
              <Sparkles size={13} /> My Seat ({primaryAllotment.seat_number})
            </button>
          )}
        </div>
      )}

      {/* Login Modal */}
      {loginRole && (
        <LoginModal
          initialRole={loginRole}
          onClose={() => setLoginRole(null)}
          onAuthenticated={(loggedInUser) => {
            setUser(loggedInUser);
            setLoginRole(null);
            if (loggedInUser.role === "student") {
              refreshStudentDashboard();
              setShowStudentPortal(true);
            } else if (loggedInUser.role === "admin") {
              setShowAdmin(true);
            }
          }}
        />
      )}

      {/* Admin Sidebar Dashboard */}
      {showAdmin && user?.role === "admin" && (
        <AdminDashboardModal
          onClose={() => setShowAdmin(false)}
          onLogout={handleLogout}
          onPreviewHall3D={(hallNo) => handleEnterExamHall(hallNo, true)}
          onCampusUpdated={refreshCampusStructure}
        />
      )}
    </div>
  );
}
