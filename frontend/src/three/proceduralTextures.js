import * as THREE from "three";

/**
 * Generates realistic procedural CanvasTextures so the Rathinam Campus model
 * matches the uploaded photos (laterite sandy ground, stacked slate stone wall,
 * sage-green relief panel, subtle stucco plaster) without external image dependencies.
 */
export function createLateriteGroundTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#a56d40";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 2.5;
    const shade = Math.random();
    if (shade > 0.65) ctx.fillStyle = "rgba(189, 134, 86, 0.28)";
    else if (shade > 0.3) ctx.fillStyle = "rgba(130, 82, 46, 0.26)";
    else ctx.fillStyle = "rgba(210, 165, 118, 0.16)";
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStackedStoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#413f3e";
  ctx.fillRect(0, 0, 256, 256);

  const rows = 16;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -18;
    while (x < 256) {
      const w = 28 + Math.random() * 34;
      const v = 56 + Math.floor(Math.random() * 36);
      ctx.fillStyle = `rgb(${v + 4}, ${v + 2}, ${v})`;
      ctx.fillRect(x + 1, r * rowH + 1, w - 2, rowH - 2);
      x += w;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createReliefPanelTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#6f8c73";
  ctx.fillRect(0, 0, 256, 128);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 10; c++) {
      const g = 126 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${g - 18}, ${g + 4}, ${g - 12})`;
      ctx.fillRect(c * 26 + 2, r * 16 + 2, 22, 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRathinamSignTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 220;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 1024, 220);

  // Subtle dark slate backing glow for crisp legibility
  ctx.font = "800 122px 'Plus Jakarta Sans', 'Inter', Arial, sans-serif";
  ctx.textBaseline = "middle";

  const letters = [
    { ch: "R", color: "#f8fafc" },
    { ch: "A", color: "#f8fafc" },
    { ch: "T", color: "#f8fafc" },
    { ch: "H", color: "#f8fafc" },
    { ch: "I", color: "#f8fafc" },
    { ch: "N", color: "#f8fafc" },
    { ch: "A", color: "#ea580c", accent: "#22c55e" },
    { ch: "M", color: "#f8fafc" },
  ];

  let x = 52;
  const y = 98;
  for (const item of letters) {
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillText(item.ch, x + 4, y + 5);
    ctx.fillStyle = item.color;
    ctx.fillText(item.ch, x, y);
    if (item.accent) {
      ctx.strokeStyle = item.accent;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(x + 44, y + 4, 34, Math.PI * 0.15, Math.PI * 1.35);
      ctx.stroke();
    }
    x += ctx.measureText(item.ch).width + 8;
  }

  // Colored underline bars matching the photo's logo accent
  const bars = ["#ef4444", "#f97316", "#0ea5e9", "#22c55e"];
  const barW = 190;
  bars.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(54 + i * (barW + 10), 174, barW, 10);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
