/** Original vector scenery for the playground scenes. No external image assets. */
export interface Palette {
  skyTop: string;
  skyBottom: string;
  ground: string;
  groundDark: string;
  wall: string;
  roof: string;
  leaf: string;
  trunk: string;
}

export const DAY: Palette = {
  skyTop: "#79b8e8", skyBottom: "#fbe3b3", ground: "#d6a96b", groundDark: "#b98a4e",
  wall: "#e8c9a0", roof: "#b4532f", leaf: "#3f8f5a", trunk: "#6b4426",
};
export const NIGHT: Palette = {
  skyTop: "#0f1a2e", skyBottom: "#3b2f4a", ground: "#4a3626", groundDark: "#33261a",
  wall: "#6d5a48", roof: "#7a3a24", leaf: "#1f5b3a", trunk: "#3a2415",
};

export function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

export function setupCanvas(cv: HTMLCanvasElement, aspect: number): { g: CanvasRenderingContext2D; w: number; h: number } | null {
  const g = cv.getContext("2d");
  if (!g) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || 320;
  const h = Math.round(w * aspect);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  cv.style.height = `${h}px`;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

export function drawSky(g: CanvasRenderingContext2D, w: number, horizon: number, p: Palette): void {
  const grad = g.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, p.skyTop);
  grad.addColorStop(1, p.skyBottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, horizon);
}

export function drawGround(g: CanvasRenderingContext2D, w: number, h: number, horizon: number, p: Palette): void {
  const grad = g.createLinearGradient(0, horizon, 0, h);
  grad.addColorStop(0, p.groundDark);
  grad.addColorStop(1, p.ground);
  g.fillStyle = grad;
  g.fillRect(0, horizon, w, h - horizon);
}

export function drawHut(g: CanvasRenderingContext2D, x: number, y: number, s: number, p: Palette): void {
  g.fillStyle = p.wall;
  g.fillRect(x - s, y - s * 0.9, s * 2, s * 0.9);
  g.fillStyle = p.roof;
  g.beginPath();
  g.moveTo(x - s * 1.3, y - s * 0.9);
  g.lineTo(x, y - s * 1.7);
  g.lineTo(x + s * 1.3, y - s * 0.9);
  g.closePath();
  g.fill();
  g.fillStyle = "#4a2d1a";
  g.fillRect(x - s * 0.22, y - s * 0.55, s * 0.44, s * 0.55);
}

export function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s: number, p: Palette): void {
  g.fillStyle = p.trunk;
  g.fillRect(x - s * 0.1, y - s, s * 0.2, s);
  g.fillStyle = p.leaf;
  for (const [dx, dy, r] of [[0, -1.2, 0.5], [-0.35, -0.95, 0.38], [0.35, -0.95, 0.38]] as const) {
    g.beginPath();
    g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    g.fill();
  }
}

/** A cotton-wool wind flag whose lean shows wind direction and strength (-1..1). */
export function drawWindFlag(g: CanvasRenderingContext2D, x: number, y: number, wind: number): void {
  g.strokeStyle = "#5b3d22";
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 38); g.stroke();
  g.fillStyle = "#f59e0b";
  g.beginPath();
  g.moveTo(x, y - 38);
  g.lineTo(x + wind * 26 + (wind >= 0 ? 6 : -6), y - 32);
  g.lineTo(x, y - 24);
  g.closePath();
  g.fill();
}

export function drawMarble(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, shine = "#ffffff"): void {
  g.fillStyle = "rgba(0,0,0,.22)";
  g.beginPath(); g.ellipse(x + r * 0.2, y + r * 0.4, r, r * 0.7, 0, 0, Math.PI * 2); g.fill();
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, shine);
  grad.addColorStop(1, color);
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color = "#1b2a24", align: CanvasTextAlign = "left"): void {
  g.font = `700 ${size}px "DM Sans", sans-serif`;
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(s, x, y);
}
