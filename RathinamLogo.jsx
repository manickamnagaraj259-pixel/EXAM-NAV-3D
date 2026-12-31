import React from "react";

/**
 * Preserves the exact Rathinam Technical Campus emblem proportions and colors
 * observed on the Rathinam main entrance signage (white RATHIN + orange/green looped A + M + 4-color bar).
 */
export default function RathinamLogo({ size = "md", showSubtitle = true }) {
  const sizes = {
    sm: { fontSize: "1.05rem", sub: "0.56rem", barH: 3, gap: 4 },
    md: { fontSize: "1.35rem", sub: "0.66rem", barH: 3.5, gap: 5 },
    lg: { fontSize: "clamp(2rem, 4.5vw, 3.35rem)", sub: "0.85rem", barH: 5, gap: 8 },
  };
  const s = sizes[size] || sizes.md;

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", userSelect: "none" }}>
      <div
        style={{
          fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
          fontWeight: 800,
          fontSize: s.fontSize,
          letterSpacing: "0.08em",
          lineHeight: 1,
          display: "inline-flex",
          alignItems: "center",
        }}
      >
        <span style={{ color: "#f8fafc" }}>RATHIN</span>
        <span
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#ea580c",
            margin: "0 1px",
          }}
        >
          A
          <span
            style={{
              position: "absolute",
              inset: "-2px -4px",
              borderRadius: "50%",
              border: "2px solid #22c55e",
              borderTopColor: "transparent",
              transform: "rotate(-20deg)",
              pointerEvents: "none",
            }}
          />
        </span>
        <span style={{ color: "#f8fafc" }}>M</span>
      </div>

      {/* Signature 4-color horizontal bar beneath RATHINAM */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: s.gap,
          width: "100%",
          marginTop: 5,
        }}
      >
        <span style={{ height: s.barH, background: "#ef4444", borderRadius: 2 }} />
        <span style={{ height: s.barH, background: "#f97316", borderRadius: 2 }} />
        <span style={{ height: s.barH, background: "#0ea5e9", borderRadius: 2 }} />
        <span style={{ height: s.barH, background: "#22c55e", borderRadius: 2 }} />
      </div>

      {showSubtitle && (
        <div
          style={{
            marginTop: 6,
            fontSize: s.sub,
            letterSpacing: "0.26em",
            fontWeight: 700,
            color: "#7dd3fc",
            textTransform: "uppercase",
          }}
        >
          TECHNICAL CAMPUS
        </div>
      )}
    </div>
  );
}
