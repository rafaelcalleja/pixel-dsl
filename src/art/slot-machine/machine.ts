import { isCronGroupSolution, type CronGroupSolution } from "../../core/group.ts";
import type { CronSolution, VerificationResult } from "../../core/solver.ts";
import { createPrng, formatHour, generateSeed } from "../../core/util.ts";
import type { CronArtifactOutput, RunnableCronPixelFunction } from "../types.ts";

export type LeverPose = "up" | "mid" | "down";

export type SlotPhase = "idle" | "pulling" | "spinning" | "result";

export interface SlotMachineState {
  phase: SlotPhase;
  leverPose: LeverPose;
  spinCount: number;
  elapsedMs: number;
  pullDurationMs: number;
  reelLockTimesMs: readonly [number, number, number, number];
  spinTotalMs: number;
  reelTick: number;
  lockedReels: number;
  displayReels: [string, string, string, string];
  pendingOutput: CronArtifactOutput | null;
  pendingSolution: CronSolution | null;
  currentGroup: CronGroupSolution | null;
  selectedDayIndex: number;
  currentSolution: CronSolution | null;
  verification: VerificationResult | null;
  copiedNoticeMs: number;
}

/** Default 3-second arcade spin timing for dramatic suspense. */
export const DEFAULT_SPIN_DURATION_MS = 3000;
export const PULL_DURATION_MS = 320;
export const REEL_LOCK_TIMES_MS: readonly [number, number, number, number] = [
  1200,
  1800,
  2400,
  3000,
];
export const SPIN_TOTAL_MS = DEFAULT_SPIN_DURATION_MS;

export function computeSpinSchedule(totalMs = DEFAULT_SPIN_DURATION_MS): {
  readonly pullDurationMs: number;
  readonly reelLockTimesMs: readonly [number, number, number, number];
  readonly spinTotalMs: number;
} {
  const spinTotalMs = Math.max(400, Math.round(totalMs));
  const pullDurationMs = Math.min(360, Math.max(120, Math.round(spinTotalMs * 0.11)));
  const reelLockTimesMs: readonly [number, number, number, number] = [
    Math.round(spinTotalMs * 0.4),
    Math.round(spinTotalMs * 0.6),
    Math.round(spinTotalMs * 0.8),
    spinTotalMs,
  ];
  return { pullDurationMs, reelLockTimesMs, spinTotalMs };
}

const SPIN_POOL_0 = ["LUN", "MAR", "MIE", "JUE", "VIE", "L-V"] as const;
const SPIN_POOL_1 = ["04:00", "05:00", "06:00", "07:00", "08:00", "09:00"] as const;
const SPIN_POOL_2 = ["OFF 07:00", "OFF 08:00", "OFF 09:00", "OFF 10:00", "OFF 11:00"] as const;
const SPIN_POOL_3 = ["8H00M", "8H02M", "8H04M", "8H05M", "2 CRONS"] as const;

export interface SlotMachineController {
  readonly state: SlotMachineState;
  pull(explicitSeed?: number): boolean;
  tick(deltaMs: number): void;
  selectDay(delta: number): void;
  markCopied(): void;
}

function extractActiveDaySolution(
  output: CronArtifactOutput,
  dayIndex: number,
): CronSolution {
  if (isCronGroupSolution(output)) {
    const idx = ((dayIndex % output.dias.length) + output.dias.length) % output.dias.length;
    return output.dias[idx]!.solucion;
  }
  return output;
}

function verifyOutput(
  fn: RunnableCronPixelFunction<"tragaperras">,
  output: CronArtifactOutput,
): VerificationResult {
  if (fn.dominio === "crons_grupo" && isCronGroupSolution(output)) {
    return fn.verificar(output);
  }
  if (fn.dominio === "crons" && !isCronGroupSolution(output)) {
    return fn.verificar(output);
  }
  return { ok: false, violations: ["Tipo de salida incompatible con la función."] };
}

export function createSlotMachineController(
  fn: RunnableCronPixelFunction<"tragaperras">,
  options?: {
    readonly seeds?: readonly number[];
    readonly duracionTiradaMs?: number;
    readonly onResult?: (output: CronArtifactOutput) => void;
  },
): SlotMachineController {
  let seedCursor = 0;
  let spinRng = createPrng(1337);
  const schedule = computeSpinSchedule(options?.duracionTiradaMs ?? DEFAULT_SPIN_DURATION_MS);

  const state: SlotMachineState = {
    phase: "idle",
    leverPose: "up",
    spinCount: 0,
    elapsedMs: 0,
    pullDurationMs: schedule.pullDurationMs,
    reelLockTimesMs: schedule.reelLockTimesMs,
    spinTotalMs: schedule.spinTotalMs,
    reelTick: 0,
    lockedReels: 0,
    displayReels: ["???", "??:??", "OFF ??", "? CRONS"],
    pendingOutput: null,
    pendingSolution: null,
    currentGroup: null,
    selectedDayIndex: 0,
    currentSolution: null,
    verification: null,
    copiedNoticeMs: 0,
  };

  function nextSeed(explicitSeed?: number): number {
    if (explicitSeed !== undefined) return explicitSeed >>> 0;
    if (options?.seeds && options.seeds.length > 0) {
      const s = options.seeds[seedCursor % options.seeds.length]!;
      seedCursor += 1;
      return s >>> 0;
    }
    return generateSeed();
  }

  function randomSpinFace(reelIndex: 0 | 1 | 2 | 3): string {
    const pools = [SPIN_POOL_0, SPIN_POOL_1, SPIN_POOL_2, SPIN_POOL_3] as const;
    const pool = pools[reelIndex];
    const idx = Math.floor(spinRng() * pool.length) % pool.length;
    return pool[idx]!;
  }

  return {
    state,

    pull(explicitSeed?: number): boolean {
      if (state.phase === "pulling" || state.phase === "spinning") {
        return false;
      }

      const seed = nextSeed(explicitSeed);
      const output: CronArtifactOutput = fn.ejecutar({ seed });
      const firstSolution = extractActiveDaySolution(output, 0);
      spinRng = createPrng(seed ^ 0x9e3779b9);

      state.phase = "pulling";
      state.leverPose = "mid";
      state.spinCount += 1;
      state.elapsedMs = 0;
      state.reelTick = 0;
      state.lockedReels = 0;
      state.pendingOutput = output;
      state.pendingSolution = firstSolution;
      state.selectedDayIndex = 0;
      state.copiedNoticeMs = 0;
      return true;
    },

    tick(deltaMs: number): void {
      if (state.copiedNoticeMs > 0) {
        state.copiedNoticeMs = Math.max(0, state.copiedNoticeMs - deltaMs);
      }

      if (state.phase !== "pulling" && state.phase !== "spinning") {
        return;
      }

      state.elapsedMs += Math.max(0, deltaMs);

      if (state.elapsedMs < state.pullDurationMs * 0.5) {
        state.phase = "pulling";
        state.leverPose = "mid";
      } else if (state.elapsedMs < state.pullDurationMs) {
        state.phase = "pulling";
        state.leverPose = "down";
      } else if (state.elapsedMs < state.spinTotalMs) {
        state.phase = "spinning";
        state.leverPose = state.elapsedMs < state.pullDurationMs + 220 ? "mid" : "up";
      }

      let locked = 0;
      for (let i = 0; i < 4; i++) {
        if (state.elapsedMs >= state.reelLockTimesMs[i]!) {
          locked = i + 1;
        }
      }
      state.lockedReels = locked;

      const target = state.pendingSolution;
      if (target) {
        const nextTick = Math.floor(state.elapsedMs / 65);
        const shouldAdvanceSpin = nextTick !== state.reelTick;
        state.reelTick = nextTick;

        for (let i = 0; i < 4; i++) {
          if (i < locked) {
            state.displayReels[i] = target.rodillos[i]!;
          } else if (shouldAdvanceSpin || state.displayReels[i]!.startsWith("?")) {
            state.displayReels[i] = randomSpinFace(i as 0 | 1 | 2 | 3);
          }
        }
      }

      if (state.elapsedMs >= state.spinTotalMs && target && state.pendingOutput) {
        const settledOutput = state.pendingOutput;
        state.phase = "result";
        state.leverPose = "up";
        state.lockedReels = 4;
        state.displayReels = [...target.rodillos] as [string, string, string, string];
        state.currentGroup = isCronGroupSolution(settledOutput) ? settledOutput : null;
        state.selectedDayIndex = 0;
        state.currentSolution = target;
        state.pendingOutput = null;
        state.pendingSolution = null;
        state.verification = verifyOutput(fn, settledOutput);
        options?.onResult?.(settledOutput);
      }
    },

    selectDay(delta: number): void {
      if (!state.currentGroup || state.currentGroup.dias.length === 0) return;
      const len = state.currentGroup.dias.length;
      state.selectedDayIndex = (((state.selectedDayIndex + delta) % len) + len) % len;
      const daySol = state.currentGroup.dias[state.selectedDayIndex]!.solucion;
      state.currentSolution = daySol;
      state.displayReels = [...daySol.rodillos] as [string, string, string, string];
    },

    markCopied(): void {
      state.copiedNoticeMs = 1500;
    },
  };
}

/**
 * Formats a clear human-readable day summary:
 * "Entrada 05:21 · Parada 11:21 · Entrada 12:21 · Parada 14:24"
 * (or compact form for 52-col quarter-screen viewports).
 */
export function formatDaySummary(solution: CronSolution, compact = false): string {
  const eLabel = compact ? "Ent" : "Entrada";
  const pLabel = compact ? "Par" : "Parada";
  if (solution.tramos.length >= 2) {
    const t1 = solution.tramos[0]!;
    const t2 = solution.tramos[1]!;
    return `${eLabel} ${t1.inicioTexto} · ${pLabel} ${t1.finTexto} · ${eLabel} ${t2.inicioTexto} · ${pLabel} ${t2.finTexto}`;
  }
  if (solution.tramos.length === 1) {
    const t1 = solution.tramos[0]!;
    return `${eLabel} ${t1.inicioTexto} · ${pLabel} ${t1.finTexto}`;
  }
  return `${eLabel} ${formatHour(solution.inicioHora, solution.minuto)} · ${pLabel} ${formatHour(solution.finHora, solution.finMinuto)}`;
}

/**
 * Formats a compact 24-hour visual bar showing active cron hours (█) and pause hours (OFF).
 */
export function formatScheduleTimeline(solution: CronSolution): string {
  const activeSet = new Set(solution.horasActivas);
  const pauseSet = new Set(solution.horasPausa);
  const parts: string[] = [];

  for (let h = solution.inicioHora; h <= solution.finHora; h++) {
    const hh = String(h).padStart(2, "0");
    if (pauseSet.has(h)) {
      parts.push(`[${hh}:OFF]`);
    } else if (activeSet.has(h)) {
      parts.push(`${hh}█`);
    } else {
      parts.push(`${hh}·`);
    }
  }
  return `${formatHour(solution.inicioHora, solution.minuto)} -> ${formatHour(solution.finHora, solution.finMinuto)}  ${parts.join(" ")}`;
}
