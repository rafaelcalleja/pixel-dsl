import {
  bevelRect,
  blitPixelSprite,
  clearPixels,
  createPixelBuffer,
  drawCenteredPixelText,
  drawGlow,
  drawPixelDisc,
  drawPixelLine,
  fillRect,
  setPixel,
  strokeRect,
  type PixelBuffer,
} from "../pixel-buffer.ts";
import type { SlotMachineState } from "./machine.ts";

/** Native 16-bit pixel-art resolution (clean 3:2 arcade cabinet aspect). */
export const SLOT_ART_WIDTH = 104;
export const SLOT_ART_HEIGHT = 64;

const ICON_PALETTE: Readonly<Record<string, number>> = {
  K: 0x120d1d, // Ink outline
  W: 0xffffff, // Pure white shine
  R: 0xe63946, // Ruby red
  r: 0x9b1b26, // Deep crimson
  G: 0x06d6a0, // Emerald green
  g: 0x048a66, // Deep emerald
  Y: 0xffd166, // Bright gold
  y: 0xe09f1f, // Deep gold
  O: 0xf77f00, // Warm orange
  B: 0x4cc9f0, // Cyan neon
  b: 0x2563eb, // Royal blue
  C: 0x8d5524, // Coffee brown
  c: 0x5c3310, // Dark roast
  S: 0xcbd5e1, // Light steam / silver
  P: 0xd946ef, // Neon magenta
};

/** 9x9 pixel-art calendar / workday icon */
const ICON_CALENDAR: readonly string[] = [
  ".KKKKKKK.",
  "KRRRRRRRK",
  "KRRRRRRRK",
  "KWWWWWWWK",
  "KWbWbWbWK",
  "KWWWWWWWK",
  "KWbWbWbWK",
  "KWWWWWWWK",
  ".KKKKKKK.",
];

/** 9x9 pixel-art alarm clock icon */
const ICON_CLOCK: readonly string[] = [
  "YY..K..YY",
  ".K.KKK.K.",
  ".KBBBBBKK",
  "KBWWKWWBK",
  "KBWWKWWBK",
  "KBWWKKKBK",
  "KBWWWWWBK",
  ".KBBBBBK.",
  "..KKKKK..",
];

/** 9x9 pixel-art steaming pause coffee mug icon */
const ICON_COFFEE: readonly string[] = [
  "..S...S..",
  "...S...S.",
  ".KKKKKK..",
  "KCCCCCCKK",
  "KWWCCCCK.",
  "KCCCCCCKK",
  "KccccccK.",
  ".KKKKKK..",
  "KKKKKKKK.",
];

/** 9x9 pixel-art lucky 7 / cron jackpot icon */
const ICON_SEVEN: readonly string[] = [
  ".KKKKKKK.",
  "KGGGGGGGK",
  "KWWGGGGGK",
  ".KKKKGGK.",
  "....KGGK.",
  "...KGGK..",
  "..KGGK...",
  "..KggK...",
  "..KKKK...",
];

/** 9x9 pixel-art arcade cherry icon (for reel spinning cycle) */
const ICON_CHERRY: readonly string[] = [
  "....KKG..",
  "...KGK...",
  "..K..K...",
  ".KK..KK..",
  "KWRKKWRK.",
  "KRRRKKRRK",
  "KRrrKRRrK",
  ".KK..KK..",
  ".........",
];

/** 9x9 pixel-art golden bell icon (for reel spinning cycle) */
const ICON_BELL: readonly string[] = [
  "...KKK...",
  "..KYYYK..",
  ".KWYYYYK.",
  ".KYYYYYK.",
  "KYYYYYYYK",
  "KyyyyyyyK",
  "KKKKKKKKK",
  "...KYK...",
  "....K....",
];

const REEL_FINAL_ICONS = [ICON_CALENDAR, ICON_CLOCK, ICON_COFFEE, ICON_SEVEN] as const;
const SPIN_CYCLE_ICONS = [
  ICON_CHERRY,
  ICON_CLOCK,
  ICON_SEVEN,
  ICON_COFFEE,
  ICON_BELL,
  ICON_CALENDAR,
] as const;

function drawBackground(buf: PixelBuffer, timeMs: number): void {
  // Deep retro arcade twilight gradient
  for (let y = 0; y < buf.height; y++) {
    const t = y / (buf.height - 1);
    const r = Math.round(10 + t * 14);
    const g = Math.round(9 + t * 10);
    const b = Math.round(24 + t * 22);
    fillRect(buf, 0, y, buf.width, 1, (r << 16) | (g << 8) | b);
  }

  // Subtle retro pixel floor horizon + reflection
  fillRect(buf, 0, 56, buf.width, 8, 0x0c0918);
  fillRect(buf, 0, 56, buf.width, 1, 0x261d45);
  drawGlow(buf, 46, 58, 36, 0xf77f00, 0.22);

  // Twinkling background arcade stars
  const stars: readonly [number, number][] = [
    [5, 6],
    [97, 8],
    [4, 24],
    [99, 32],
    [6, 46],
    [96, 49],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy] = stars[i]!;
    const pulse = Math.sin(timeMs / 400 + i * 1.7) > 0.2;
    setPixel(buf, sx, sy, pulse ? 0xffd166 : 0x4cc9f0, pulse ? 0.9 : 0.45);
  }
}

function drawMarquee(buf: PixelBuffer, state: SlotMachineState, timeMs: number): void {
  const isWin = state.phase === "result";
  const phaseStep = Math.floor(timeMs / 170) % 2;

  // Curved top arcade dome outline + crimson fill
  fillRect(buf, 16, 2, 58, 12, 0x100b1a);
  fillRect(buf, 14, 4, 62, 10, 0x100b1a);
  bevelRect(buf, 17, 3, 56, 10, {
    fill: isWin ? 0x065f46 : 0x9b1b26,
    light: isWin ? 0x34d399 : 0xff5c6c,
    dark: isWin ? 0x022c22 : 0x59080f,
  });

  // Inner dark sign plate
  fillRect(buf, 22, 5, 46, 7, 0x160e26);
  strokeRect(buf, 21, 4, 48, 9, 0xffb703);

  // Pixel-art marquee text
  const signText = isWin ? "JACKPOT" : "CRON 777";
  drawCenteredPixelText(
    buf,
    45,
    6,
    signText,
    isWin ? 0x06d6a0 : 0xffd166,
    0x0a0714,
  );

  // Chasing glowing marquee bulbs across top arch and sides
  const bulbs: readonly [number, number][] = [
    [16, 4],
    [23, 2],
    [31, 2],
    [39, 2],
    [45, 2],
    [51, 2],
    [59, 2],
    [67, 2],
    [74, 4],
    [15, 9],
    [75, 9],
  ];

  for (let i = 0; i < bulbs.length; i++) {
    const [bx, by] = bulbs[i]!;
    const lit = isWin || i % 2 === phaseStep;
    const bulbColor = isWin
      ? i % 2 === phaseStep
        ? 0x06d6a0
        : 0xffd166
      : lit
        ? 0xfff3b0
        : 0x7c4a03;
    if (lit) {
      drawGlow(buf, bx, by, 3, isWin ? 0x06d6a0 : 0xffb703, 0.55);
    }
    setPixel(buf, bx, by, bulbColor);
  }
}

function drawReelsAndIcons(buf: PixelBuffer, state: SlotMachineState, timeMs: number): void {
  // Outer gold chrome frame around the 4 drums
  bevelRect(buf, 11, 16, 68, 25, {
    fill: 0x1d142b,
    light: 0xffe58f,
    dark: 0x8f4e00,
    outline: 0x100b1a,
  });
  strokeRect(buf, 12, 17, 66, 23, 0xffb703);

  const drumWidth = 15;
  const drumHeight = 21;
  const drumY = 18;
  const startX = 13;
  const gap = 1;

  for (let i = 0; i < 4; i++) {
    const dx = startX + i * (drumWidth + gap);
    const isLocked = i < state.lockedReels || state.phase === "result";
    const isSpinning = state.phase === "spinning" && !isLocked;

    // Cylindrical shaded reel drum (darker at top/bottom curvature, bright cream center)
    for (let row = 0; row < drumHeight; row++) {
      let bg = 0xfff8e7;
      if (row === 0 || row === drumHeight - 1) bg = 0x8f8577;
      else if (row === 1 || row === drumHeight - 2) bg = 0xc9bfb0;
      else if (row === 2 || row === drumHeight - 3) bg = 0xeae1d0;
      else if (state.phase === "result" && row >= 14) bg = 0xe6fff7;
      fillRect(buf, dx, drumY + row, drumWidth, 1, bg);
    }

    // Reel side dark slot edges
    fillRect(buf, dx, drumY, 1, drumHeight, 0x2a2038, 0.45);
    fillRect(buf, dx + drumWidth - 1, drumY, 1, drumHeight, 0x2a2038, 0.45);

    const clip = { x: dx + 1, y: drumY + 1, w: drumWidth - 2, h: drumHeight - 2 };
    const iconX = dx + 3;

    if (isSpinning) {
      // Smooth continuous pixel scroll of icons down the drum
      const speedPxPerMs = 0.055 + i * 0.008;
      const offset = (timeMs * speedPxPerMs + i * 7) % (SPIN_CYCLE_ICONS.length * 12);
      const baseIdx = Math.floor(offset / 12);
      const fracY = Math.floor(offset % 12);

      for (let k = -1; k <= 2; k++) {
        const iconIdx =
          (((baseIdx + k) % SPIN_CYCLE_ICONS.length) + SPIN_CYCLE_ICONS.length) %
          SPIN_CYCLE_ICONS.length;
        const icon = SPIN_CYCLE_ICONS[iconIdx]!;
        blitPixelSprite(buf, icon, ICON_PALETTE, iconX, drumY + 2 + k * 12 - fracY, clip);
      }

      // Subtle vertical motion-blur streaks
      fillRect(buf, dx + 2, drumY + 2, 1, drumHeight - 4, 0x4cc9f0, 0.25);
      fillRect(buf, dx + drumWidth - 3, drumY + 2, 1, drumHeight - 4, 0x4cc9f0, 0.25);
    } else {
      // Bounce overshoot right after reel locks
      let bounceY = 0;
      const lockTime = state.reelLockTimesMs[i]!;
      if (state.phase === "spinning" && isLocked) {
        const sinceLock = state.elapsedMs - lockTime;
        if (sinceLock >= 0 && sinceLock < 140) {
          bounceY = sinceLock < 70 ? 2 : -1;
        }
      }

      const icon = REEL_FINAL_ICONS[i]!;
      blitPixelSprite(buf, icon, ICON_PALETTE, iconX, drumY + 2 + bounceY, clip);

      // Compact pixel-art label inside the lower reel band
      const rawLabel = state.displayReels[i]!;
      const compact =
        i === 0
          ? rawLabel
          : i === 1
            ? rawLabel.slice(0, 2) + "H"
            : i === 2
              ? rawLabel.startsWith("OFF")
                ? rawLabel.replace("OFF ", "X").slice(0, 3)
                : "---"
              : rawLabel.replace(" CRONS", "C").replace(" CRON", "C").slice(0, 3);

      const labelColor =
        state.phase === "result"
          ? 0x047857
          : isLocked
            ? 0x9a3412
            : 0x64748b;
      drawCenteredPixelText(buf, dx + Math.floor(drumWidth / 2), drumY + 13, compact, labelColor);
    }

    // Center payline gold indicator ticks on sides
    setPixel(buf, dx, drumY + 10, 0xff3b5c);
    setPixel(buf, dx + drumWidth - 1, drumY + 10, 0xff3b5c);
  }
}

function drawLever(buf: PixelBuffer, state: SlotMachineState): void {
  // Compute smooth lever angle in radians:
  // resting UP = -1.05 rad (~ -60 deg), fully DOWN = +1.00 rad (~ +57 deg)
  let t = 0;
  if (state.phase === "pulling") {
    t = Math.min(1, state.elapsedMs / state.pullDurationMs);
  } else if (state.phase === "spinning") {
    const returnProgress = Math.min(1, (state.elapsedMs - state.pullDurationMs) / 280);
    t = Math.max(0, 1 - returnProgress);
  }
  const angle = -1.05 + t * 2.05;

  // Metallic chrome mount socket bolted flush onto right wall of cabinet (x = 79..85, y = 26..34)
  bevelRect(buf, 79, 26, 7, 9, {
    fill: 0x94a3b8,
    light: 0xf1f5f9,
    dark: 0x334155,
    outline: 0x100b1a,
  });
  fillRect(buf, 82, 29, 2, 3, 0x1e293b);

  const pivotX = 83;
  const pivotY = 30;
  const armLen = 14;
  const knobX = Math.round(pivotX + Math.cos(angle) * 10);
  const knobY = Math.round(pivotY + Math.sin(angle) * armLen);

  // Dark outline + chrome steel arm
  drawPixelLine(buf, pivotX, pivotY, knobX, knobY, 0x100b1a, 3);
  drawPixelLine(buf, pivotX, pivotY, knobX, knobY, 0xcbd5e1, 1);
  drawPixelLine(buf, pivotX, pivotY - 1, knobX, knobY - 1, 0xffffff, 1);

  // Glossy 3D ruby ball knob with outline, shade, and white specular highlight
  if (state.phase === "idle" || state.phase === "result") {
    drawGlow(buf, knobX, knobY, 6, 0xff3b5c, 0.35);
  }
  drawPixelDisc(buf, knobX, knobY, 4.3, 0x100b1a);
  drawPixelDisc(buf, knobX, knobY, 3.4, 0xb91c1c);
  drawPixelDisc(buf, knobX - 0.5, knobY - 0.5, 2.6, 0xff3b5c);
  setPixel(buf, knobX - 1, knobY - 2, 0xffccd5);
  setPixel(buf, knobX - 1, knobY - 1, 0xffffff);
  setPixel(buf, knobX - 2, knobY - 1, 0xffccd5);
}

function drawControlDeckAndTray(buf: PixelBuffer, state: SlotMachineState, timeMs: number): void {
  const isPressed = state.phase === "pulling";
  const isWin = state.phase === "result";

  // Angled arcade control shelf (y = 41..47)
  bevelRect(buf, 8, 41, 74, 7, {
    fill: 0xb91c1c,
    light: 0xff6b6b,
    dark: 0x59080f,
    outline: 0x100b1a,
  });

  // 4 Rule/Reel Emerald LED indicators on the left of the deck
  for (let i = 0; i < 4; i++) {
    const lx = 15 + i * 7;
    const ly = 44;
    const lit = i < state.lockedReels || isWin;
    fillRect(buf, lx - 1, ly - 1, 4, 3, 0x100b1a);
    const ledColor = lit ? 0x06d6a0 : 0x334155;
    fillRect(buf, lx, ly, 2, 1, ledColor);
    if (lit) {
      drawGlow(buf, lx + 0.5, ly, 3, 0x06d6a0, 0.45);
    }
  }

  // Chunky pixel-art arcade SPIN button (depresses visually when pulling)
  const btnY = isPressed ? 43 : 42;
  bevelRect(buf, 48, btnY, 26, 5, {
    fill: isWin ? 0x059669 : 0xf59e0b,
    light: isWin ? 0x6ee7b7 : 0xfef08a,
    dark: isWin ? 0x064e3b : 0x92400e,
    outline: 0x100b1a,
  });

  // Lower cabinet base & recessed pixel-art timeline / coin tray (y = 48..59)
  bevelRect(buf, 10, 48, 70, 12, {
    fill: 0x7f1d1d,
    light: 0xdc2626,
    dark: 0x450a0a,
    outline: 0x100b1a,
  });

  // Recessed dark pixel tray
  fillRect(buf, 15, 50, 60, 8, 0x0d0a16);
  strokeRect(buf, 14, 49, 62, 10, 0xf59e0b);

  // Inside the tray: draw the 24-hour pixel timeline bar when a solution is ready!
  if (state.currentSolution && isWin) {
    const sol = state.currentSolution;
    const activeSet = new Set(sol.horasActivas);
    const pauseSet = new Set(sol.horasPausa);
    const barX = 21;
    const barY = 52;
    // 24 hours x 2 pixels wide each = 48px centered inside 60px tray
    for (let h = 0; h < 24; h++) {
      const hx = barX + h * 2;
      if (activeSet.has(h)) {
        fillRect(buf, hx, barY, 2, 4, 0x06d6a0);
        setPixel(buf, hx, barY, 0x99f6e4);
      } else if (pauseSet.has(h)) {
        const blink = Math.floor(timeMs / 300) % 2 === 0;
        fillRect(buf, hx, barY, 2, 4, blink ? 0xff3b5c : 0xf59e0b);
      } else {
        fillRect(buf, hx, barY + 1, 2, 2, 0x1e293b);
      }
    }

    // Golden victory coins glinting at tray sides
    drawPixelDisc(buf, 17, 54, 1.5, 0xffd166);
    setPixel(buf, 17, 53, 0xffffff);
    drawPixelDisc(buf, 72, 54, 1.5, 0xffd166);
    setPixel(buf, 72, 53, 0xffffff);
  } else {
    // Idle / spinning pixel-art coin slot shimmer
    fillRect(buf, 22, 53, 46, 2, 0x1e293b);
    const scanX = 22 + (Math.floor(timeMs / 45) % 42);
    fillRect(buf, scanX, 53, 5, 2, state.phase === "spinning" ? 0x4cc9f0 : 0xffb703);
  }

  // Cabinet rubber feet
  fillRect(buf, 13, 60, 10, 2, 0x100b1a);
  fillRect(buf, 67, 60, 10, 2, 0x100b1a);
}

function drawJackpotSparkles(buf: PixelBuffer, timeMs: number): void {
  const sparkles: readonly [number, number][] = [
    [7, 10],
    [88, 12],
    [5, 36],
    [94, 42],
    [12, 4],
    [79, 5],
  ];
  for (let i = 0; i < sparkles.length; i++) {
    const [sx, sy] = sparkles[i]!;
    const phase = Math.floor(timeMs / 180 + i) % 3;
    if (phase === 0) {
      setPixel(buf, sx, sy, 0xffffff);
      setPixel(buf, sx - 1, sy, 0xffd166);
      setPixel(buf, sx + 1, sy, 0xffd166);
      setPixel(buf, sx, sy - 1, 0xffd166);
      setPixel(buf, sx, sy + 1, 0xffd166);
    } else if (phase === 1) {
      setPixel(buf, sx, sy, 0x06d6a0);
    }
  }
}

/**
 * Renders one full 16-bit pixel-art frame of the Slot Machine into a PixelBuffer.
 */
export function renderSlotMachinePixels(
  state: SlotMachineState,
  timeMs: number,
  target?: PixelBuffer,
): PixelBuffer {
  const buf = target ?? createPixelBuffer(SLOT_ART_WIDTH, SLOT_ART_HEIGHT);
  clearPixels(buf, 0x0a0918, 255);

  drawBackground(buf, timeMs);

  // Main crimson arcade cabinet chassis (y = 12..48)
  bevelRect(buf, 9, 12, 72, 31, {
    fill: 0xc81d25,
    light: 0xff5c6c,
    dark: 0x6b0f1a,
    outline: 0x100b1a,
  });

  drawMarquee(buf, state, timeMs);
  drawReelsAndIcons(buf, state, timeMs);
  drawLever(buf, state);
  drawControlDeckAndTray(buf, state, timeMs);

  if (state.phase === "result") {
    drawJackpotSparkles(buf, timeMs);
  }

  return buf;
}
