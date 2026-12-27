/**
 * Pure RGBA Pixel-Art Framebuffer Engine for Art-Driven Functions.
 * Renders crisp 16-bit style pixel art into an RGBA Uint8Array compatible with
 * `tui`'s `createImage` / `drawImage` (native Kitty graphics OR 24-bit RGB half-blocks).
 */

export interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

export function createPixelBuffer(width: number, height: number): PixelBuffer {
  return {
    width,
    height,
    pixels: new Uint8Array(width * height * 4),
  };
}

export function clearPixels(buf: PixelBuffer, color: number, alpha = 255): void {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const p = buf.pixels;
  for (let i = 0; i < p.length; i += 4) {
    p[i] = r;
    p[i + 1] = g;
    p[i + 2] = b;
    p[i + 3] = alpha;
  }
}

export function setPixel(
  buf: PixelBuffer,
  x: number,
  y: number,
  color: number,
  alpha = 1,
): void {
  const px = x | 0;
  const py = y | 0;
  if (px < 0 || py < 0 || px >= buf.width || py >= buf.height || alpha <= 0) {
    return;
  }
  const idx = (py * buf.width + px) * 4;
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;

  if (alpha >= 1) {
    buf.pixels[idx] = r;
    buf.pixels[idx + 1] = g;
    buf.pixels[idx + 2] = b;
    buf.pixels[idx + 3] = 255;
    return;
  }

  const inv = 1 - alpha;
  buf.pixels[idx] = Math.round((buf.pixels[idx] ?? 0) * inv + r * alpha);
  buf.pixels[idx + 1] = Math.round((buf.pixels[idx + 1] ?? 0) * inv + g * alpha);
  buf.pixels[idx + 2] = Math.round((buf.pixels[idx + 2] ?? 0) * inv + b * alpha);
  buf.pixels[idx + 3] = 255;
}

export function fillRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  alpha = 1,
): void {
  const x0 = Math.max(0, x | 0);
  const y0 = Math.max(0, y | 0);
  const x1 = Math.min(buf.width, (x + w) | 0);
  const y1 = Math.min(buf.height, (y + h) | 0);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPixel(buf, px, py, color, alpha);
    }
  }
}

export function strokeRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  alpha = 1,
): void {
  fillRect(buf, x, y, w, 1, color, alpha);
  fillRect(buf, x, y + h - 1, w, 1, color, alpha);
  fillRect(buf, x, y, 1, h, color, alpha);
  fillRect(buf, x + w - 1, y, 1, h, color, alpha);
}

/**
 * 16-bit beveled pixel-art panel: dark outline, top-left highlight, bottom-right shadow.
 */
export function bevelRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  colors: {
    readonly fill: number;
    readonly light: number;
    readonly dark: number;
    readonly outline?: number;
  },
): void {
  if (colors.outline !== undefined) {
    fillRect(buf, x, y, w, h, colors.outline);
    x += 1;
    y += 1;
    w -= 2;
    h -= 2;
  }
  if (w <= 0 || h <= 0) return;
  fillRect(buf, x, y, w, h, colors.fill);
  // Top & left highlight
  fillRect(buf, x, y, w, 1, colors.light);
  fillRect(buf, x, y, 1, h, colors.light);
  // Bottom & right shadow
  fillRect(buf, x, y + h - 1, w, 1, colors.dark);
  fillRect(buf, x + w - 1, y, 1, h, colors.dark);
}

/**
 * Crisp Bresenham pixel line with optional thickness.
 */
export function drawPixelLine(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  thickness = 1,
): void {
  let cx = Math.round(x0);
  let cy = Math.round(y0);
  const ex = Math.round(x1);
  const ey = Math.round(y1);
  const dx = Math.abs(ex - cx);
  const dy = Math.abs(ey - cy);
  const sx = cx < ex ? 1 : -1;
  const sy = cy < ey ? 1 : -1;
  let err = dx - dy;

  const half = Math.floor(thickness / 2);

  while (true) {
    fillRect(buf, cx - half, cy - half, thickness, thickness, color);
    if (cx === ex && cy === ey) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

export function drawPixelDisc(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  alpha = 1,
): void {
  const r2 = radius * radius;
  const x0 = Math.floor(cx - radius);
  const x1 = Math.ceil(cx + radius);
  const y0 = Math.floor(cy - radius);
  const y1 = Math.ceil(cy + radius);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const dy = py - cy;
      if (dx * dx + dy * dy <= r2) {
        setPixel(buf, px, py, color, alpha);
      }
    }
  }
}

/** Soft radial glow halo (alpha-blended). */
export function drawGlow(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  maxAlpha: number,
): void {
  const x0 = Math.floor(cx - radius);
  const x1 = Math.ceil(cx + radius);
  const y0 = Math.floor(cy - radius);
  const y1 = Math.ceil(cy + radius);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist <= radius) {
        const t = 1 - dist / radius;
        setPixel(buf, px, py, color, t * t * maxAlpha);
      }
    }
  }
}

/**
 * Draws a multi-color pixel-art sprite defined as ASCII art rows + RGB palette.
 * Spaces and `.` are transparent. Optional clip rectangle keeps scrolling reel icons inside the drum.
 */
export function blitPixelSprite(
  buf: PixelBuffer,
  rows: readonly string[],
  palette: Readonly<Record<string, number>>,
  x: number,
  y: number,
  clip?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): void {
  const baseX = Math.round(x);
  const baseY = Math.round(y);

  for (let ry = 0; ry < rows.length; ry++) {
    const line = rows[ry]!;
    const py = baseY + ry;
    if (clip && (py < clip.y || py >= clip.y + clip.h)) continue;
    for (let rx = 0; rx < line.length; rx++) {
      const ch = line[rx]!;
      if (ch === " " || ch === ".") continue;
      const color = palette[ch];
      if (color === undefined) continue;
      const px = baseX + rx;
      if (clip && (px < clip.x || px >= clip.x + clip.w)) continue;
      setPixel(buf, px, py, color);
    }
  }
}

/**
 * Nearest-neighbor integer upscale for ultra-crisp chunky pixels in Kitty/Ghostty graphics terminals.
 */
export function upscaleNearest(src: PixelBuffer, factor: number): PixelBuffer {
  if (factor <= 1) return src;
  const dstW = src.width * factor;
  const dstH = src.height * factor;
  const dst = createPixelBuffer(dstW, dstH);

  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const sIdx = (sy * src.width + sx) * 4;
      const r = src.pixels[sIdx]!;
      const g = src.pixels[sIdx + 1]!;
      const b = src.pixels[sIdx + 2]!;
      const a = src.pixels[sIdx + 3]!;
      for (let oy = 0; oy < factor; oy++) {
        const dy = sy * factor + oy;
        for (let ox = 0; ox < factor; ox++) {
          const dIdx = (dy * dstW + sx * factor + ox) * 4;
          dst.pixels[dIdx] = r;
          dst.pixels[dIdx + 1] = g;
          dst.pixels[dIdx + 2] = b;
          dst.pixels[dIdx + 3] = a;
        }
      }
    }
  }
  return dst;
}

/**
 * Crisp 3x5 arcade pixel-art bitmap font (uppercase + digits + punctuation).
 */
const FONT_3X5: Readonly<Record<string, readonly string[]>> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["111", "100", "100", "100", "111"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  G: ["111", "100", "101", "101", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  J: ["001", "001", "001", "101", "111"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["111", "101", "101", "101", "101"],
  O: ["111", "101", "101", "101", "111"],
  P: ["111", "101", "111", "100", "100"],
  Q: ["111", "101", "101", "111", "001"],
  R: ["110", "101", "110", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"],
  "-": ["000", "000", "111", "000", "000"],
  ".": ["0", "0", "0", "0", "1"],
  ":": ["000", "010", "000", "010", "000"],
  "*": ["000", "101", "010", "101", "000"],
  "?": ["111", "001", "010", "000", "010"],
  "/": ["001", "001", "010", "100", "100"],
  " ": ["00", "00", "00", "00", "00"],
};

export function measurePixelText(text: string): number {
  const upper = text.toUpperCase();
  let width = 0;
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i]!;
    const glyph = FONT_3X5[ch] ?? FONT_3X5["?"]!;
    width += glyph[0]!.length + (i < upper.length - 1 ? 1 : 0);
  }
  return width;
}

export function drawPixelText(
  buf: PixelBuffer,
  x: number,
  y: number,
  text: string,
  color: number,
  shadowColor?: number,
): void {
  const upper = text.toUpperCase();
  let cx = Math.round(x);
  const cy = Math.round(y);

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i]!;
    const glyph = FONT_3X5[ch] ?? FONT_3X5["?"]!;
    const gw = glyph[0]!.length;

    for (let ry = 0; ry < glyph.length; ry++) {
      const row = glyph[ry]!;
      for (let rx = 0; rx < gw; rx++) {
        if (row[rx] === "1") {
          if (shadowColor !== undefined) {
            setPixel(buf, cx + rx + 1, cy + ry + 1, shadowColor);
          }
          setPixel(buf, cx + rx, cy + ry, color);
        }
      }
    }
    cx += gw + 1;
  }
}

export function drawCenteredPixelText(
  buf: PixelBuffer,
  centerX: number,
  y: number,
  text: string,
  color: number,
  shadowColor?: number,
): void {
  const w = measurePixelText(text);
  drawPixelText(buf, Math.round(centerX - w / 2), y, text, color, shadowColor);
}
