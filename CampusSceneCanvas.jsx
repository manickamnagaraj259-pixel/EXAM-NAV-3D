import React, { useEffect, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Environment, OrbitControls, Sky } from "@react-three/drei";
import gsap from "gsap";
import RathinamBuilding from "./RathinamBuilding";
import NavigationRoute3D from "./NavigationRoute3D";
import ExamHallInterior from "./ExamHallInterior";

function CameraRig({
  controlsRef,
  cameraTargetState,
  flythroughTrigger,
  route,
  viewMode,
  onFlythroughStage,
  onFlythroughComplete,
}) {
  const { camera } = useThree();
  const tlRef = useRef(null);

  // Smooth GSAP camera & target transition for presets, floor changes, and interior view
  useEffect(() => {
    if (!cameraTargetState || !controlsRef.current) return;
    if (tlRef.current) {
      tlRef.current.kill();
      tlRef.current = null;
    }

    const { position, target, duration = 1.25 } = cameraTargetState;
    const ctrl = controlsRef.current;

    gsap.to(camera.position, {
      x: position[0],
      y: position[1],
      z: position[2],
      duration,
      ease: "power3.inOut",
      overwrite: true,
    });
    gsap.to(ctrl.target, {
      x: target[0],
      y: target[1],
      z: target[2],
      duration,
      ease: "power3.inOut",
      overwrite: true,
      onUpdate: () => ctrl.update(),
    });
  }, [cameraTargetState, camera, controlsRef]);

  // Multi-stage 3D Corridor Flythrough Animation along the route waypoints
  useEffect(() => {
    if (!flythroughTrigger || viewMode !== "campus" || !route?.waypoints?.length || !controlsRef.current) {
      return;
    }

    if (tlRef.current) {
      tlRef.current.kill();
    }

    const ctrl = controlsRef.current;
    const tl = gsap.timeline({
      onComplete: () => {
        onFlythroughComplete?.();
      },
    });
    tlRef.current = tl;

    const wps = route.waypoints;
    // Start outside looking at the RATHINAM entrance
    tl.to(camera.position, {
      x: wps[0].pos[0] + 2,
      y: 4.5,
      z: wps[0].pos[2] + 9,
      duration: 1.0,
      ease: "power2.out",
      onStart: () => onFlythroughStage?.(0, wps[0].label),
    });
    tl.to(
      ctrl.target,
      {
        x: wps[1].pos[0],
        y: 2.8,
        z: wps[1].pos[2],
        duration: 1.0,
        ease: "power2.out",
        onUpdate: () => ctrl.update(),
      },
      "<"
    );

    // Travel through entrance canopy, lobby, stairs, corridor, and stop at Exam Hall Door
    for (let i = 1; i < wps.length; i++) {
      const wp = wps[i];
      const next = wps[Math.min(i + 1, wps.length - 1)];
      const camOffsetZ = wp.stage === "door" ? 4.2 : 5.5;
      const camOffsetY = wp.stage === "door" ? 2.1 : 3.2;

      tl.to(camera.position, {
        x: wp.pos[0] + (wp.stage === "corridor" ? 0 : 1.5),
        y: wp.pos[1] + camOffsetY,
        z: wp.pos[2] + camOffsetZ,
        duration: 1.35,
        ease: "power2.inOut",
        onStart: () => onFlythroughStage?.(i, wp.label),
      });
      tl.to(
        ctrl.target,
        {
          x: next.pos[0],
          y: next.pos[1] + 0.8,
          z: next.pos[2],
          duration: 1.35,
          ease: "power2.inOut",
          onUpdate: () => ctrl.update(),
        },
        "<"
      );
    }

    return () => {
      tl.kill();
    };
  }, [flythroughTrigger]);

  return null;
}

export default function CampusSceneCanvas({
  viewMode,
  selectedFloor,
  assignedFloor,
  assignedHallNumber,
  cutawayMode,
  halls,
  activeRoute,
  activeHallInfo,
  interiorHall,
  interiorSeats,
  selectedSeat,
  cameraTargetState,
  flythroughTrigger,
  onSelectHall,
  onEnterHall,
  onSelectSeat,
  onFlythroughStage,
  onFlythroughComplete,
  onSceneReady,
}) {
  const controlsRef = useRef();

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [6, 10.5, 48], fov: 45, near: 0.2, far: 450 }}
      onCreated={() => onSceneReady?.()}
    >
      {viewMode === "campus" ? (
        <>
          <color attach="background" args={["#cfe5f5"]} />
          <fog attach="fog" args={["#d7e7f4", 95, 220]} />
          <Sky sunPosition={[70, 55, 45]} turbidity={5.5} rayleigh={1.4} />
        </>
      ) : (
        <>
          <color attach="background" args={["#0b1428"]} />
        </>
      )}

      {/* Natural Daylight + Bounce Fill */}
      <ambientLight intensity={viewMode === "campus" ? 0.55 : 0.72} />
      <hemisphereLight
        args={[
          viewMode === "campus" ? "#e0f2fe" : "#f8fafc",
          viewMode === "campus" ? "#b6885c" : "#334155",
          0.6,
        ]}
      />
      <directionalLight
        castShadow
        position={viewMode === "campus" ? [48, 56, 42] : [6, 12, 8]}
        intensity={viewMode === "campus" ? 1.85 : 1.35}
        color="#fffbeb"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={45}
        shadow-camera-bottom={-30}
        shadow-camera-near={5}
        shadow-camera-far={180}
        shadow-bias={-0.0004}
      />

      <Environment preset="city" environmentIntensity={0.35} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.07}
        enablePan
        enableZoom
        enableRotate
        minDistance={viewMode === "campus" ? 4 : 3.2}
        maxDistance={viewMode === "campus" ? 120 : 22}
        maxPolarAngle={viewMode === "campus" ? Math.PI / 2 - 0.03 : Math.PI / 2 - 0.05}
      />

      <CameraRig
        controlsRef={controlsRef}
        cameraTargetState={cameraTargetState}
        flythroughTrigger={flythroughTrigger}
        route={activeRoute}
        viewMode={viewMode}
        onFlythroughStage={onFlythroughStage}
        onFlythroughComplete={onFlythroughComplete}
      />

      {viewMode === "campus" ? (
        <group>
          <RathinamBuilding
            selectedFloor={selectedFloor}
            assignedFloor={assignedFloor}
            assignedHallNumber={assignedHallNumber}
            cutawayMode={cutawayMode}
            halls={halls}
            onSelectHall={onSelectHall}
          />
          {activeRoute && (
            <NavigationRoute3D
              route={activeRoute}
              hallInfo={activeHallInfo}
              onEnterHall={onEnterHall}
            />
          )}
        </group>
      ) : (
        <ExamHallInterior
          hall={interiorHall}
          seats={interiorSeats}
          selectedSeat={selectedSeat}
          onSelectSeat={onSelectSeat}
        />
      )}
    </Canvas>
  );
}
