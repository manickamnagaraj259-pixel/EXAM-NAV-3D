import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html, Text } from "@react-three/drei";
import { RATHINAM_PALETTE } from "./campusConstants";

function DeskUnit({ seat, position, isSelected, onClick }) {
  const ringRef = useRef();
  const isMine = seat.is_my_seat;

  useFrame(({ clock }) => {
    if (ringRef.current && isMine) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 3.5) * 0.1;
      ringRef.current.scale.set(s, s, 1);
    }
  });

  const deskTopColor = isMine
    ? "#0ea5e9"
    : seat.occupied
    ? "#9d764d"
    : "#b8956a";

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(seat);
      }}
    >
      {/* Highlight Ring for Student's Assigned Seat */}
      {isMine && (
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0.22]}>
          <ringGeometry args={[0.72, 0.94, 32]} />
          <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      )}

      {/* Selected Outline */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0.22]}>
          <ringGeometry args={[0.96, 1.08, 32]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Desk Top */}
      <mesh castShadow receiveShadow position={[0, 0.74, 0]}>
        <boxGeometry args={[1.15, 0.07, 0.65]} />
        <meshStandardMaterial
          color={deskTopColor}
          emissive={isMine ? "#0284c7" : "#000000"}
          emissiveIntensity={isMine ? 0.55 : 0}
          roughness={0.45}
        />
      </mesh>

      {/* Desk Steel Legs */}
      {[
        [-0.5, 0.36, -0.25],
        [0.5, 0.36, -0.25],
        [-0.5, 0.36, 0.25],
        [0.5, 0.36, 0.25],
      ].map(([lx, ly, lz], i) => (
        <mesh key={i} position={[lx, ly, lz]} castShadow>
          <boxGeometry args={[0.05, 0.72, 0.05]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}

      {/* Chair Seat & Backrest */}
      <mesh castShadow position={[0, 0.44, 0.55]}>
        <boxGeometry args={[0.52, 0.06, 0.48]} />
        <meshStandardMaterial color={isMine ? "#38bdf8" : "#475569"} roughness={0.55} />
      </mesh>
      <mesh castShadow position={[0, 0.72, 0.77]}>
        <boxGeometry args={[0.52, 0.52, 0.06]} />
        <meshStandardMaterial color={isMine ? "#0284c7" : "#334155"} roughness={0.55} />
      </mesh>

      {/* Seat Number Label on Desk */}
      <Text
        position={[0, 0.79, 0.14]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.2}
        color={isMine ? "#ffffff" : "#0f172a"}
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
      >
        {seat.seat_number}
      </Text>

      {/* Floating Beacon for Assigned Seat */}
      {isMine && (
        <Html position={[0, 1.55, 0.2]} center distanceFactor={14} zIndexRange={[15, 0]}>
          <button
            type="button"
            onClick={() => onClick?.(seat)}
            style={{
              background: "linear-gradient(135deg, #2563eb, #0ea5e9)",
              color: "#fff",
              border: "1px solid #bae6fd",
              borderRadius: "999px",
              padding: "4px 10px",
              fontSize: "11px",
              fontWeight: 800,
              cursor: "pointer",
              whiteSpace: "nowrap",
              boxShadow: "0 0 20px rgba(56, 189, 248, 0.85)",
            }}
          >
            ★ YOUR SEAT ({seat.seat_number}) — Click
          </button>
        </Html>
      )}
    </group>
  );
}

export default function ExamHallInterior({
  hall,
  seats = [],
  selectedSeat,
  onSelectSeat,
}) {
  const rows = hall?.rows || 5;
  const cols = hall?.cols || 6;

  const roomWidth = Math.max(12.5, cols * 1.95 + 3.2);
  const roomDepth = Math.max(12.5, rows * 1.95 + 4.4);
  const roomHeight = 3.9;

  const deskPositions = useMemo(() => {
    const startX = -((cols - 1) * 1.85) / 2;
    const startZ = -roomDepth / 2 + 4.1;
    return seats.map((seat) => ({
      seat,
      pos: [
        startX + (seat.col - 1) * 1.85,
        0,
        startZ + (seat.row - 1) * 1.85,
      ],
    }));
  }, [seats, cols, roomDepth]);

  return (
    <group>
      {/* Tiled Classroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[roomWidth, roomDepth]} />
        <meshStandardMaterial color="#d8d2c5" roughness={0.65} />
      </mesh>

      {/* Ceiling (semi-cutaway translucent from top angle, solid white underneath) */}
      <mesh position={[0, roomHeight, 0]}>
        <boxGeometry args={[roomWidth, 0.16, roomDepth]} />
        <meshStandardMaterial color="#f1f5f9" transparent opacity={0.18} depthWrite={false} />
      </mesh>

      {/* Front Wall (with Teaching Board) */}
      <mesh position={[0, roomHeight / 2, -roomDepth / 2]} receiveShadow>
        <boxGeometry args={[roomWidth, roomHeight, 0.25]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.creamBeige} roughness={0.85} />
      </mesh>

      {/* Front Green Teaching Chalkboard */}
      <group position={[0, 1.95, -roomDepth / 2 + 0.16]}>
        <mesh castShadow>
          <boxGeometry args={[5.6, 1.75, 0.08]} />
          <meshStandardMaterial color="#1f4d3a" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[5.8, 1.92, 0.04]} />
          <meshStandardMaterial color={RATHINAM_PALETTE.darkBrown} roughness={0.5} />
        </mesh>
        <Text
          position={[0, 0.25, 0.06]}
          fontSize={0.26}
          color="#e2e8f0"
          anchorX="center"
        >
          {`RATHINAM EXAMINATION HALL — ${hall?.hall_number || ""}`}
        </Text>
        <Text
          position={[0, -0.22, 0.06]}
          fontSize={0.17}
          color="#94a3b8"
          anchorX="center"
        >
          {`${hall?.tower || "Main Academic Block"} • ${hall?.floor_label || ""}`}
        </Text>
      </group>

      {/* Raised Podium & Invigilator Desk */}
      <mesh position={[0, 0.1, -roomDepth / 2 + 1.55]} receiveShadow>
        <boxGeometry args={[6.4, 0.2, 2.2]} />
        <meshStandardMaterial color="#948c7e" roughness={0.8} />
      </mesh>
      <mesh position={[-2.1, 0.62, -roomDepth / 2 + 1.6]} castShadow>
        <boxGeometry args={[1.4, 0.85, 0.72]} />
        <meshStandardMaterial color="#7c5b3e" roughness={0.5} />
      </mesh>

      {/* Back Wall + Classroom Entrance Door */}
      <mesh position={[0, roomHeight / 2, roomDepth / 2]} receiveShadow>
        <boxGeometry args={[roomWidth, roomHeight, 0.25]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.creamBeige} roughness={0.85} />
      </mesh>
      <group position={[-roomWidth / 2 + 2.1, 1.25, roomDepth / 2 - 0.16]}>
        <mesh castShadow>
          <boxGeometry args={[1.35, 2.45, 0.12]} />
          <meshStandardMaterial color="#5c4033" roughness={0.55} />
        </mesh>
        <mesh position={[0.48, -0.05, -0.09]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        <Text
          position={[0, 0.75, -0.08]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.16}
          color="#f8fafc"
          anchorX="center"
        >
          {`EXIT / ENTRANCE • ${hall?.hall_number || ""}`}
        </Text>
      </group>

      {/* Left Wall with Natural Daylight Windows */}
      <mesh position={[-roomWidth / 2, roomHeight / 2, 0]} receiveShadow>
        <boxGeometry args={[0.25, roomHeight, roomDepth]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.khakiBeige} roughness={0.85} />
      </mesh>
      {[-3.2, 0.2, 3.6].map((wz, idx) => (
        <group key={idx} position={[-roomWidth / 2 + 0.16, 2.05, wz]}>
          <mesh>
            <boxGeometry args={[0.08, 1.8, 2.2]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.windowFrameWhite} />
          </mesh>
          <mesh position={[0.05, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.95, 1.55]} />
            <meshStandardMaterial
              color="#bae6fd"
              emissive="#e0f2fe"
              emissiveIntensity={0.45}
              roughness={0.15}
            />
          </mesh>
        </group>
      ))}

      {/* Right Wall */}
      <mesh position={[roomWidth / 2, roomHeight / 2, 0]} receiveShadow>
        <boxGeometry args={[0.25, roomHeight, roomDepth]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.khakiBeige} roughness={0.85} />
      </mesh>

      {/* Desks & Chairs Grid */}
      {deskPositions.map(({ seat, pos }) => (
        <DeskUnit
          key={seat.seat_number}
          seat={seat}
          position={pos}
          isSelected={selectedSeat?.seat_number === seat.seat_number}
          onClick={onSelectSeat}
        />
      ))}
    </group>
  );
}
