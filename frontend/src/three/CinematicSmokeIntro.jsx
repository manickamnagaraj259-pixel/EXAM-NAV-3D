import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import gsap from "gsap";
import RathinamLogo from "../components/RathinamLogo";

const SMOKE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SMOKE_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);

    vec2 q = vec2(
      fbm(vUv * 3.2 + vec2(uTime * 0.09, -uTime * 0.05)),
      fbm(vUv * 3.2 + vec2(-uTime * 0.07, uTime * 0.08))
    );
    float n = fbm(vUv * 3.6 + q * 1.45 - vec2(0.0, uTime * 0.06));

    float vignette = smoothstep(0.68, 0.1, dist);
    float density = smoothstep(0.28, 0.82, n) * vignette;

    vec3 deepBlue = vec3(0.05, 0.24, 0.58);
    vec3 electricBlue = vec3(0.22, 0.72, 0.98);
    vec3 softWhite = vec3(0.88, 0.95, 1.0);

    vec3 col = mix(deepBlue, electricBlue, smoothstep(0.32, 0.65, n));
    col = mix(col, softWhite, smoothstep(0.62, 0.92, n) * 0.65);

    gl_FragColor = vec4(col, density * uOpacity * 0.72);
  }
`;

function SmokeShaderPlane({ opacityRef }) {
  const matRef = useRef();
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    }),
    []
  );

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
      matRef.current.uniforms.uOpacity.value = opacityRef.current;
    }
  });

  return (
    <mesh position={[0, 0, -1]}>
      <planeGeometry args={[18, 10]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SMOKE_VERTEX_SHADER}
        fragmentShader={SMOKE_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function GlowingParticles({ opacityRef }) {
  const pointsRef = useRef();
  const count = 280;

  const { positions, speeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 4;
      spd[i * 3] = (Math.random() - 0.5) * 0.35;
      spd[i * 3 + 1] = 0.12 + Math.random() * 0.32;
      spd[i * 3 + 2] = (Math.random() - 0.5) * 0.15;
    }
    return { positions: pos, speeds: spd };
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const attr = pointsRef.current.geometry.attributes.position;
    for (let i = 0; i < count; i++) {
      attr.array[i * 3] += speeds[i * 3] * delta;
      attr.array[i * 3 + 1] += speeds[i * 3 + 1] * delta;
      if (attr.array[i * 3 + 1] > 3.8) attr.array[i * 3 + 1] = -3.8;
      if (attr.array[i * 3] > 7.5) attr.array[i * 3] = -7.5;
      if (attr.array[i * 3] < -7.5) attr.array[i * 3] = 7.5;
    }
    attr.needsUpdate = true;
    pointsRef.current.material.opacity = opacityRef.current * 0.85;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.065}
        color="#7dd3fc"
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export default function CinematicSmokeIntro({ onComplete }) {
  const overlayRef = useRef();
  const logoWrapRef = useRef();
  const titleRef = useRef();
  const subtitleRef = useRef();
  const smokeOpacityRef = useRef(0);

  useEffect(() => {
    const smokeObj = { value: 0 };
    const tl = gsap.timeline({
      onComplete: () => onComplete?.(),
    });

    tl.to(smokeObj, {
      value: 1,
      duration: 1.35,
      ease: "power2.out",
      onUpdate: () => {
        smokeOpacityRef.current = smokeObj.value;
      },
    })
      .fromTo(
        logoWrapRef.current,
        { opacity: 0, scale: 0.82, filter: "blur(14px)" },
        { opacity: 1, scale: 1, filter: "blur(0px)", duration: 1.35, ease: "power3.out" },
        "-=0.7"
      )
      .fromTo(
        titleRef.current,
        { opacity: 0, y: 18, letterSpacing: "0.42em", filter: "blur(10px)" },
        { opacity: 1, y: 0, letterSpacing: "0.22em", filter: "blur(0px)", duration: 1.25, ease: "power3.out" },
        "-=0.85"
      )
      .fromTo(
        subtitleRef.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.8, ease: "power2.out" },
        "-=0.6"
      )
      .to({}, { duration: 0.9 })
      .to([logoWrapRef.current, titleRef.current, subtitleRef.current], {
        opacity: 0,
        scale: 1.06,
        filter: "blur(10px)",
        duration: 0.9,
        ease: "power2.in",
      })
      .to(
        smokeObj,
        {
          value: 0,
          duration: 1.0,
          ease: "power2.inOut",
          onUpdate: () => {
            smokeOpacityRef.current = smokeObj.value;
          },
        },
        "-=0.7"
      )
      .to(
        overlayRef.current,
        {
          opacity: 0,
          duration: 0.8,
          ease: "power2.inOut",
        },
        "-=0.65"
      );

    return () => {
      tl.kill();
    };
  }, [onComplete]);

  return (
    <div
      ref={overlayRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "radial-gradient(circle at 50% 45%, #07142b 0%, #02050d 78%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {/* Three.js Blue & White Volumetric Smoke Shader + Glowing Particles */}
      <div style={{ position: "absolute", inset: 0 }}>
        <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
          <SmokeShaderPlane opacityRef={smokeOpacityRef} />
          <GlowingParticles opacityRef={smokeOpacityRef} />
        </Canvas>
      </div>

      {/* Logo & Title Reveal */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          textAlign: "center",
          padding: "0 24px",
          pointerEvents: "none",
        }}
      >
        <div ref={logoWrapRef} style={{ opacity: 0, marginBottom: 22 }}>
          <RathinamLogo size="lg" showSubtitle={false} />
        </div>
        <h1
          ref={titleRef}
          style={{
            opacity: 0,
            fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
            fontSize: "clamp(1.2rem, 2.8vw, 2.15rem)",
            fontWeight: 800,
            color: "#f8fafc",
            textShadow: "0 0 32px rgba(56, 189, 248, 0.55)",
            marginBottom: 10,
          }}
        >
          RATHINAM TECHNICAL CAMPUS
        </h1>
        <p
          ref={subtitleRef}
          style={{
            opacity: 0,
            fontSize: "0.85rem",
            letterSpacing: "0.28em",
            color: "#7dd3fc",
            fontWeight: 600,
            textTransform: "uppercase",
          }}
        >
          3D Examination Hall Navigation System
        </p>
      </div>

      {/* Subtle Skip Intro Control */}
      <button
        type="button"
        onClick={() => onComplete?.()}
        style={{
          position: "absolute",
          bottom: 24,
          right: 24,
          zIndex: 3,
          background: "rgba(8, 17, 36, 0.65)",
          border: "1px solid rgba(56, 189, 248, 0.3)",
          color: "#cbd5e1",
          padding: "7px 14px",
          borderRadius: 999,
          fontSize: "0.75rem",
          fontWeight: 600,
          cursor: "pointer",
          backdropFilter: "blur(10px)",
        }}
      >
        Skip Intro →
      </button>
    </div>
  );
}
