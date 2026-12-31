import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { ENTRANCE_X, FLOORS } from "./campusConstants";

/**
 * Anatomically proportioned articulated college student character
 * (capsule limbs with knee & elbow joints, backpack, shoes, lanyard, smooth stride).
 */
function SculptedStudent({
  waypoints,
  speed = 1.5,
  initialOffset = 0,
  shirtColor = "#2563eb",
  pantsColor = "#1e293b",
  skinColor = "#c68b59",
  hairColor = "#171717",
  backpackColor = "#0f172a",
  scale = 1,
}) {
  const rootRef = useRef();
  const spineRef = useRef();
  const leftHipRef = useRef();
  const rightHipRef = useRef();
  const leftKneeRef = useRef();
  const rightKneeRef = useRef();
  const leftShoulderRef = useRef();
  const rightShoulderRef = useRef();
  const leftElbowRef = useRef();
  const rightElbowRef = useRef();

  const curve = useMemo(() => {
    const pts = waypoints.map((p) => new THREE.Vector3(...p));
    return new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.14);
  }, [waypoints]);

  const totalLength = useMemo(() => Math.max(0.1, curve.getLength()), [curve]);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    const t = clock.getElapsedTime();
    const u = ((t * speed) / totalLength + initialOffset) % 1;

    const pos = curve.getPointAt(u);
    const lookAheadU = Math.min(0.999, u + 0.01);
    const nextPos = curve.getPointAt(lookAheadU);

    const stride = t * speed * 4.6 + initialOffset * 12;
    rootRef.current.position.set(
      pos.x,
      pos.y + Math.abs(Math.sin(stride)) * 0.038,
      pos.z
    );

    const dx = nextPos.x - pos.x;
    const dz = nextPos.z - pos.z;
    if (Math.abs(dx) > 0.0002 || Math.abs(dz) > 0.0002) {
      rootRef.current.rotation.y = Math.atan2(dx, dz);
    }

    const hipSwing = Math.sin(stride) * 0.52;
    const leftKneeBend = Math.max(0, -Math.sin(stride + 0.4)) * 0.68;
    const rightKneeBend = Math.max(0, Math.sin(stride + 0.4)) * 0.68;

    if (leftHipRef.current) leftHipRef.current.rotation.x = hipSwing;
    if (rightHipRef.current) rightHipRef.current.rotation.x = -hipSwing;
    if (leftKneeRef.current) leftKneeRef.current.rotation.x = leftKneeBend;
    if (rightKneeRef.current) rightKneeRef.current.rotation.x = rightKneeBend;

    if (leftShoulderRef.current) leftShoulderRef.current.rotation.x = -hipSwing * 0.72;
    if (rightShoulderRef.current) rightShoulderRef.current.rotation.x = hipSwing * 0.72;
    if (leftElbowRef.current) leftElbowRef.current.rotation.x = -0.35 - Math.max(0, hipSwing) * 0.35;
    if (rightElbowRef.current) rightElbowRef.current.rotation.x = -0.35 - Math.max(0, -hipSwing) * 0.35;

    if (spineRef.current) {
      spineRef.current.rotation.y = Math.sin(stride) * 0.06;
      spineRef.current.rotation.x = 0.05;
    }
  });

  return (
    <group ref={rootRef} scale={scale}>
      {/* Pelvis / Hip */}
      <mesh position={[0, 0.88, 0]} castShadow>
        <capsuleGeometry args={[0.12, 0.14, 6, 10]} />
        <meshStandardMaterial color={pantsColor} roughness={0.78} />
      </mesh>

      {/* Upper Body Spine Group */}
      <group ref={spineRef} position={[0, 0.94, 0]}>
        {/* Sculpted Torso */}
        <mesh position={[0, 0.24, 0]} castShadow>
          <capsuleGeometry args={[0.155, 0.26, 8, 12]} />
          <meshStandardMaterial color={shirtColor} roughness={0.68} />
        </mesh>

        {/* College ID Card Lanyard */}
        <mesh position={[0, 0.25, 0.165]}>
          <boxGeometry args={[0.055, 0.085, 0.015]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.4} />
        </mesh>

        {/* Contoured Backpack */}
        <mesh position={[0, 0.25, -0.17]} castShadow>
          <capsuleGeometry args={[0.12, 0.2, 6, 10]} />
          <meshStandardMaterial color={backpackColor} roughness={0.75} />
        </mesh>

        {/* Neck & Sculpted Head */}
        <mesh position={[0, 0.48, 0]}>
          <cylinderGeometry args={[0.048, 0.055, 0.1, 10]} />
          <meshStandardMaterial color={skinColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.61, 0]} castShadow>
          <sphereGeometry args={[0.125, 16, 16]} />
          <meshStandardMaterial color={skinColor} roughness={0.68} />
        </mesh>
        {/* Hair */}
        <mesh position={[0, 0.65, -0.02]} castShadow>
          <sphereGeometry args={[0.132, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={hairColor} roughness={0.82} />
        </mesh>

        {/* Left Arm (Shoulder -> Elbow -> Forearm) */}
        <group ref={leftShoulderRef} position={[-0.2, 0.39, 0]}>
          <mesh position={[0, -0.12, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.18, 6, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.7} />
          </mesh>
          <group ref={leftElbowRef} position={[0, -0.24, 0]}>
            <mesh position={[0, -0.11, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.17, 6, 8]} />
              <meshStandardMaterial color={skinColor} roughness={0.7} />
            </mesh>
          </group>
        </group>

        {/* Right Arm */}
        <group ref={rightShoulderRef} position={[0.2, 0.39, 0]}>
          <mesh position={[0, -0.12, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.18, 6, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.7} />
          </mesh>
          <group ref={rightElbowRef} position={[0, -0.24, 0]}>
            <mesh position={[0, -0.11, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.17, 6, 8]} />
              <meshStandardMaterial color={skinColor} roughness={0.7} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Left Leg (Hip -> Thigh -> Knee -> Shin -> Shoe) */}
      <group ref={leftHipRef} position={[-0.09, 0.85, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.062, 0.28, 6, 10]} />
          <meshStandardMaterial color={pantsColor} roughness={0.8} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.28, 6, 10]} />
            <meshStandardMaterial color={pantsColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.41, 0.04]} castShadow>
            <capsuleGeometry args={[0.048, 0.1, 6, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.6} />
          </mesh>
        </group>
      </group>

      {/* Right Leg */}
      <group ref={rightHipRef} position={[0.09, 0.85, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.062, 0.28, 6, 10]} />
          <meshStandardMaterial color={pantsColor} roughness={0.8} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.28, 6, 10]} />
            <meshStandardMaterial color={pantsColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.41, 0.04]} castShadow>
            <capsuleGeometry args={[0.048, 0.1, 6, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export default function WalkingStudents({ includeIndoor = true }) {
  const gfY = FLOORS[0].elevation + 0.16;
  const f1Y = FLOORS[1].elevation + 0.16;
  const f2Y = FLOORS[2].elevation + 0.16;
  const f3Y = FLOORS[3].elevation + 0.16;

  const outdoorStudents = useMemo(
    () => [
      // Group 1: Pair walking West -> East across campus plaza
      {
        waypoints: [[-28, 0, 21.5], [-10, 0, 20.8], [10, 0, 22], [28, 0, 20.5]],
        speed: 1.55,
        initialOffset: 0.08,
        shirtColor: "#1d4ed8",
        skinColor: "#c68b59",
      },
      {
        waypoints: [[-28.9, 0, 22.6], [-10.7, 0, 21.9], [9.2, 0, 23.1], [27.2, 0, 21.6]],
        speed: 1.55,
        initialOffset: 0.09,
        shirtColor: "#e11d48",
        skinColor: "#d99b6c",
      },
      // Group 2: Pair walking East -> West
      {
        waypoints: [[30, 0, 26.5], [11, 0, 25.5], [-9, 0, 27.2], [-29, 0, 24.5]],
        speed: 1.4,
        initialOffset: 0.34,
        shirtColor: "#0284c7",
        skinColor: "#b87a4b",
      },
      {
        waypoints: [[30.8, 0, 27.5], [11.8, 0, 26.5], [-8.2, 0, 28.2], [-28.2, 0, 25.5]],
        speed: 1.4,
        initialOffset: 0.35,
        shirtColor: "#f59e0b",
        skinColor: "#d99b6c",
      },
      // Group 3: Students walking towards entrance & ascending steps into the main portico
      {
        waypoints: [[15, 0, 32], [11, 0, 22], [7.6, 0.1, 15.2], [6.4, 0.65, 13.0], [5.4, 0.68, 9.2]],
        speed: 1.38,
        initialOffset: 0.12,
        shirtColor: "#0ea5e9",
        skinColor: "#c68b59",
      },
      {
        waypoints: [[2.2, 0, 30], [4.4, 0, 21], [5.6, 0.1, 15.2], [5.4, 0.65, 13.0], [5.1, 0.68, 9.2]],
        speed: 1.28,
        initialOffset: 0.58,
        shirtColor: "#16a34a",
        skinColor: "#b87a4b",
      },
      {
        waypoints: [[-10, 0, 29], [0, 0, 22], [6.8, 0.1, 15.2], [6.5, 0.65, 13.0], [5.3, 0.68, 9.2]],
        speed: 1.32,
        initialOffset: 0.82,
        shirtColor: "#7c3aed",
        skinColor: "#d99b6c",
      },
    ],
    []
  );

  const indoorStudents = useMemo(
    () => [
      // Corridor walkers on Ground, First, Second, and Third Floors
      {
        waypoints: [[-22, gfY, 0.4], [-4, gfY, 0.4], [14, gfY, 0.4], [24, gfY, 0.4]],
        speed: 1.45,
        initialOffset: 0.2,
        shirtColor: "#2563eb",
      },
      {
        waypoints: [[24, f1Y, -0.4], [6, f1Y, -0.4], [-12, f1Y, -0.4], [-24, f1Y, -0.4]],
        speed: 1.35,
        initialOffset: 0.45,
        shirtColor: "#0d9488",
      },
      {
        waypoints: [[-20, f2Y, 0.3], [0, f2Y, 0.3], [20, f2Y, 0.3]],
        speed: 1.4,
        initialOffset: 0.15,
        shirtColor: "#38bdf8",
      },
      {
        waypoints: [[18, f3Y, -0.3], [0, f3Y, -0.3], [-20, f3Y, -0.3]],
        speed: 1.3,
        initialOffset: 0.65,
        shirtColor: "#ec4899",
      },
      // Students climbing & descending the Central Staircase Core between floors
      {
        waypoints: [
          [ENTRANCE_X - 0.6, gfY, 0.5],
          [ENTRANCE_X + 0.5, (gfY + f1Y) / 2, 0.5],
          [ENTRANCE_X + 0.9, f1Y, 0.4],
          [ENTRANCE_X - 0.6, (f1Y + f2Y) / 2, 0.4],
          [ENTRANCE_X + 0.8, f2Y, 0.4],
        ],
        speed: 1.15,
        initialOffset: 0.1,
        shirtColor: "#f97316",
      },
      {
        waypoints: [
          [ENTRANCE_X + 0.8, f2Y, -0.3],
          [ENTRANCE_X - 0.4, (f1Y + f2Y) / 2, 0.3],
          [ENTRANCE_X + 0.6, f1Y, -0.3],
          [ENTRANCE_X - 0.5, (gfY + f1Y) / 2, 0.3],
          [ENTRANCE_X + 0.4, gfY, 0.4],
        ],
        speed: 1.1,
        initialOffset: 0.55,
        shirtColor: "#6366f1",
      },
    ],
    [gfY, f1Y, f2Y, f3Y]
  );

  return (
    <group>
      {outdoorStudents.map((cfg, i) => (
        <SculptedStudent key={`out-${i}`} {...cfg} />
      ))}
      {includeIndoor &&
        indoorStudents.map((cfg, i) => (
          <SculptedStudent key={`in-${i}`} {...cfg} />
        ))}
    </group>
  );
}
