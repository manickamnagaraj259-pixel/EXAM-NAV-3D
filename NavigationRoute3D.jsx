import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";

export default function NavigationRoute3D({ route, hallInfo, onEnterHall }) {
  const pulseRef = useRef();

  const { curve, points } = useMemo(() => {
    if (!route?.waypoints?.length) return { curve: null, points: [] };
    const pts = route.waypoints.map((w) => new THREE.Vector3(...w.pos));
    const c = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.18);
    return { curve: c, points: route.waypoints };
  }, [route]);

  useFrame(({ clock }) => {
    if (pulseRef.current && curve) {
      const t = (clock.getElapsedTime() * 0.22) % 1;
      const pos = curve.getPointAt(t);
      pulseRef.current.position.copy(pos);
    }
  });

  if (!curve) return null;

  const doorPoint = points[points.length - 1];

  return (
    <group>
      {/* Glowing Electric-Blue 3D Path Ribbon */}
      <mesh>
        <tubeGeometry args={[curve, 96, 0.16, 12, false]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0ea5e9"
          emissiveIntensity={1.4}
          roughness={0.2}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Moving Glowing Beacon Orb */}
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.38, 20, 20]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#38bdf8"
          emissiveIntensity={2.4}
        />
      </mesh>

      {/* Waypoint Markers */}
      {points.map((wp, idx) => (
        <group key={idx} position={wp.pos}>
          <mesh>
            <sphereGeometry args={[0.24, 16, 16]} />
            <meshStandardMaterial
              color={idx === points.length - 1 ? "#22c55e" : "#38bdf8"}
              emissive={idx === points.length - 1 ? "#16a34a" : "#0284c7"}
              emissiveIntensity={1.3}
            />
          </mesh>
        </group>
      ))}

      {/* Exam Hall Entrance Door Portal & Enter CTA */}
      {doorPoint && (
        <group position={doorPoint.pos}>
          {/* Illuminated Door Frame */}
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[1.45, 2.35, 0.24]} />
            <meshStandardMaterial
              color="#0284c7"
              emissive="#38bdf8"
              emissiveIntensity={0.8}
              transparent
              opacity={0.55}
            />
          </mesh>

          <Html position={[0, 2.2, 0]} center distanceFactor={24} zIndexRange={[20, 0]}>
            <div
              style={{
                background: "rgba(6, 13, 29, 0.92)",
                border: "1px solid rgba(56, 189, 248, 0.7)",
                borderRadius: "12px",
                padding: "8px 12px",
                color: "#fff",
                textAlign: "center",
                boxShadow: "0 8px 30px rgba(14, 165, 233, 0.45)",
                whiteSpace: "nowrap",
              }}
            >
              <div style={{ fontSize: "10px", color: "#38bdf8", fontWeight: 700 }}>
                EXAM HALL ENTRANCE
              </div>
              <div style={{ fontSize: "13px", fontWeight: 800, margin: "2px 0 6px" }}>
                {hallInfo?.hall_number || "Exam Hall"} • {hallInfo?.floor_label || ""}
              </div>
              {onEnterHall && (
                <button
                  type="button"
                  onClick={onEnterHall}
                  style={{
                    background: "linear-gradient(135deg, #2563eb, #0ea5e9)",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "5px 11px",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Enter Exam Hall →
                </button>
              )}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}
