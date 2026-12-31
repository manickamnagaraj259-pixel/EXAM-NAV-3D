import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { BUILDING_DEPTH } from "./campusConstants";

const WATER_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATER_FRAGMENT = `
  uniform float uTime;
  uniform float uSpeed;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    float wave1 = sin(uv.x * 26.0 + uTime * 3.0) * 0.5 + 0.5;
    float streak = sin(uv.x * 48.0 + sin(uv.y * 12.0 - uTime * uSpeed) * 2.0) * 0.5 + 0.5;
    float fall = fract(uv.y * 4.0 + uTime * uSpeed);
    float foam = smoothstep(0.65, 0.98, streak) * 0.45 + smoothstep(0.82, 1.0, wave1) * 0.25;
    foam += smoothstep(0.0, 0.16, 1.0 - uv.y) * 0.45;

    vec3 baseWater = vec3(0.14, 0.58, 0.88);
    vec3 highlight = vec3(0.86, 0.96, 1.0);
    vec3 col = mix(baseWater, highlight, clamp(foam + fall * 0.15, 0.0, 1.0));

    gl_FragColor = vec4(col, 0.82);
  }
`;

export default function CampusWaterfall() {
  const cascadeMatRef = useRef();
  const poolMatRef = useRef();
  const dropletsRef = useRef([]);
  const splashRing1Ref = useRef();
  const splashRing2Ref = useRef();

  const cascadeUniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSpeed: { value: 2.8 } }),
    []
  );
  const poolUniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSpeed: { value: 1.1 } }),
    []
  );

  const dropletSeeds = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        x: -2.15 + (i / 41) * 4.3 + (Math.random() - 0.5) * 0.18,
        phase: Math.random() * Math.PI * 2,
        speed: 1.45 + Math.random() * 1.1,
        spreadZ: (Math.random() - 0.5) * 0.5,
      })),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cascadeMatRef.current) cascadeMatRef.current.uniforms.uTime.value = t;
    if (poolMatRef.current) poolMatRef.current.uniforms.uTime.value = t;

    dropletSeeds.forEach((seed, idx) => {
      const mesh = dropletsRef.current[idx];
      if (!mesh) return;
      const cycle = (t * seed.speed + seed.phase) % 1;
      if (cycle < 0.76) {
        const fallT = cycle / 0.76;
        mesh.position.set(
          seed.x,
          2.6 - fallT * 2.02,
          0.18 + fallT * 0.65 + seed.spreadZ * 0.3
        );
        mesh.scale.setScalar(0.8 + fallT * 0.45);
      } else {
        const splashT = (cycle - 0.76) / 0.24;
        mesh.position.set(
          seed.x + seed.spreadZ * 0.35,
          0.55 + Math.sin(splashT * Math.PI) * 0.48,
          0.82 + splashT * 0.48 + seed.spreadZ * 0.45
        );
        mesh.scale.setScalar(1.05 - splashT * 0.72);
      }
    });

    if (splashRing1Ref.current) {
      const p1 = (t * 0.95) % 1;
      const s1 = 0.55 + p1 * 1.25;
      splashRing1Ref.current.scale.set(s1, s1, 1);
      splashRing1Ref.current.material.opacity = 0.58 * (1 - p1);
    }
    if (splashRing2Ref.current) {
      const p2 = (t * 0.95 + 0.5) % 1;
      const s2 = 0.55 + p2 * 1.25;
      splashRing2Ref.current.scale.set(s2, s2, 1);
      splashRing2Ref.current.material.opacity = 0.58 * (1 - p2);
    }
  });

  return (
    <group position={[-1.0, 0, BUILDING_DEPTH / 2 + 2.35]}>
      {/* Dark Granite Fountain Basin */}
      <mesh position={[0, 0.26, 0.95]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.52, 2.95]} />
        <meshStandardMaterial color="#1f2329" roughness={0.48} metalness={0.2} />
      </mesh>

      {/* Reflective Animated Pool Water Surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.535, 0.95]} receiveShadow>
        <planeGeometry args={[5.9, 2.48]} />
        <shaderMaterial
          ref={poolMatRef}
          vertexShader={WATER_VERTEX}
          fragmentShader={WATER_FRAGMENT}
          uniforms={poolUniforms}
          transparent
        />
      </mesh>

      {/* Upper Stone Cascade Weir */}
      <mesh position={[0, 2.62, -0.08]} castShadow>
        <boxGeometry args={[4.6, 0.2, 0.52]} />
        <meshStandardMaterial color="#374151" roughness={0.5} />
      </mesh>

      {/* Shader-Driven Flowing Waterfall Sheet */}
      <mesh position={[0, 1.58, 0.24]} rotation={[-0.14, 0, 0]}>
        <planeGeometry args={[4.35, 2.1]} />
        <shaderMaterial
          ref={cascadeMatRef}
          vertexShader={WATER_VERTEX}
          fragmentShader={WATER_FRAGMENT}
          uniforms={cascadeUniforms}
          transparent
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Second Cascade Step */}
      <mesh position={[0, 1.12, 0.46]} castShadow>
        <boxGeometry args={[4.85, 0.16, 0.4]} />
        <meshStandardMaterial color="#272c33" roughness={0.52} />
      </mesh>

      {/* Pool Splash Ripples */}
      <mesh ref={splashRing1Ref} rotation={[-Math.PI / 2, 0, 0]} position={[-1.05, 0.545, 0.72]}>
        <ringGeometry args={[0.35, 0.46, 28]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={splashRing2Ref} rotation={[-Math.PI / 2, 0, 0]} position={[1.05, 0.545, 0.72]}>
        <ringGeometry args={[0.35, 0.46, 28]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>

      {/* Animated Spray & Splash Droplets */}
      {dropletSeeds.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            dropletsRef.current[idx] = el;
          }}
        >
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#7dd3fc"
            emissiveIntensity={0.45}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}

      {/* Soft Fountain Shimmer */}
      <pointLight position={[0, 1.15, 1.35]} color="#7dd3fc" intensity={1.9} distance={8} />
    </group>
  );
}
