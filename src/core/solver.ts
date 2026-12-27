import {
  DIAS_A_CRON,
  DIAS_ETIQUETA,
  type CronRuleSpec,
  type DiasRegla,
  type MinimizeWindowRule,
} from "./checks.ts";
import { createPrng, formatHour, generateSeed, pickRandomInt } from "./util.ts";

export interface CronSegment {
  readonly desdeHora: number;
  readonly hastaHora: number;
  readonly horas: readonly number[];
  readonly cron: string;
  readonly inicioMinutosDia: number;
  readonly finMinutosDia: number;
  readonly inicioTexto: string;
  readonly finTexto: string;
  readonly duracionMinutos: number;
  readonly margenMinutos: number;
  readonly cronInicio: string;
  readonly cronFin: string;
}

export interface CronSolution {
  readonly seed: number;
  readonly dias: DiasRegla;
  readonly diasCron: string;
  readonly inicioHora: number;
  readonly finHora: number;
  readonly minuto: number;
  readonly finMinuto: number;
  readonly duracionTotalMinutos: number;
  readonly margenTotalMinutos: number;
  readonly margenPrimeraParadaMinutos: number;
  readonly margenFinalSegundaMinutos: number;
  readonly pausaDuracionHoras: number;
  readonly pausaInicioTexto: string | null;
  readonly pausaFinTexto: string | null;
  readonly solapamientoEvitadoMinutos: number;
  readonly reglaPonderadaAplicada: boolean;
  readonly horasActivas: readonly number[];
  readonly horasPausa: readonly number[];
  readonly tramos: readonly CronSegment[];
  readonly crons: readonly string[];
  readonly rodillos: readonly [string, string, string, string];
}

export interface VerificationResult {
  readonly ok: boolean;
  readonly violations: readonly string[];
}

export function formatMinutesOfDay(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return formatHour(h, m);
}

export function formatDurationHM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}m`;
}

export function formatSinglePointCron(totalMinutes: number, diasCron: string): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${m} ${h} * * ${diasCron}`;
}

export function formatCronRange(
  minute: number,
  fromHour: number,
  toHour: number,
  diasCron: string,
): string {
  const hourField = fromHour === toHour ? String(fromHour) : `${fromHour}-${toHour}`;
  return `${minute} ${hourField} * * ${diasCron}`;
}

export function buildSegments(
  horasActivas: readonly number[],
  minute: number,
  diasCron: string,
): readonly CronSegment[] {
  if (horasActivas.length === 0) return [];
  const sorted = [...horasActivas].sort((a, b) => a - b);
  const segments: CronSegment[] = [];

  let start = sorted[0]!;
  let prev = start;
  let currentHours: number[] = [start];

  const pushSeg = (segStart: number, segEnd: number, segHours: readonly number[]) => {
    const inicioMinutosDia = segStart * 60 + minute;
    const finMinutosDia = (segEnd + 1) * 60 + minute;
    const duracionMinutos = segHours.length * 60;
    segments.push(
      Object.freeze({
        desdeHora: segStart,
        hastaHora: segEnd,
        horas: Object.freeze([...segHours]),
        cron: formatCronRange(minute, segStart, segEnd, diasCron),
        inicioMinutosDia,
        finMinutosDia,
        inicioTexto: formatMinutesOfDay(inicioMinutosDia),
        finTexto: formatMinutesOfDay(finMinutosDia),
        duracionMinutos,
        margenMinutos: 0,
        cronInicio: formatSinglePointCron(inicioMinutosDia, diasCron),
        cronFin: formatSinglePointCron(finMinutosDia, diasCron),
      }),
    );
  };

  for (let i = 1; i < sorted.length; i++) {
    const h = sorted[i]!;
    if (h === prev + 1) {
      prev = h;
      currentHours.push(h);
    } else {
      pushSeg(start, prev, currentHours);
      start = h;
      prev = h;
      currentHours = [h];
    }
  }

  pushSeg(start, prev, currentHours);
  return Object.freeze(segments);
}

function getBaseMinuteCandidates(spec: CronRuleSpec): readonly number[] {
  if (spec.minuto === "en_punto") return [0];
  if (spec.minuto === "media") return [30];
  if (spec.minuto === "aleatorio") return Array.from({ length: 60 }, (_, m) => m);
  return [spec.minuto];
}

export interface EndWindowOverride {
  readonly minMinutes: number;
  readonly maxMinutes: number;
}

function getAllowedMarginRangeForPause(
  spec: CronRuleSpec,
  startHour: number,
  startMinute: number,
  pauseHours: number,
  endWindowOverride?: EndWindowOverride,
): { readonly min: number; readonly max: number } | null {
  const totalSpan = spec.duracionHoras + pauseHours;
  const baseEndMinutes =
    spec.margenMaxMinutos > 0
      ? startHour * 60 + startMinute + totalSpan * 60
      : (startHour + totalSpan - 1) * 60 + startMinute;
  const minEndMinutes = endWindowOverride
    ? Math.max((spec.terminarComoProntoHora ?? 0) * 60, endWindowOverride.minMinutes)
    : (spec.terminarComoProntoHora ?? 0) * 60;
  const maxEndMinutes = endWindowOverride
    ? Math.min(spec.terminarComoTardeHora * 60, endWindowOverride.maxMinutes)
    : spec.terminarComoTardeHora * 60;

  if (minEndMinutes > maxEndMinutes) return null;

  if (spec.margenMaxMinutos === 0) {
    if (baseEndMinutes >= minEndMinutes && baseEndMinutes <= maxEndMinutes) {
      return { min: 0, max: 0 };
    }
    return null;
  }

  const min = Math.max(0, minEndMinutes - baseEndMinutes);
  const max = Math.min(spec.margenMaxMinutos, maxEndMinutes - baseEndMinutes);
  if (min > max) return null;
  return { min, max };
}

/**
 * Returns all pause durations in [spec.pausaMinHoras, spec.pausaMaxHoras] that yield at
 * least one valid schedule within the effective end window.
 */
export function getValidPauseHoursForStart(
  spec: CronRuleSpec,
  startHour: number,
  startMinute: number,
  endWindowOverride?: EndWindowOverride,
): readonly number[] {
  const valid: number[] = [];
  for (let p = spec.pausaMinHoras; p <= spec.pausaMaxHoras; p++) {
    if (
      getAllowedMarginRangeForPause(spec, startHour, startMinute, p, endWindowOverride) !== null
    ) {
      valid.push(p);
    }
  }
  return Object.freeze(valid);
}

/**
 * Returns valid starting minutes (0..59) for a given start hour such that at least one
 * (pauseDuration, margin) finishes within the effective end window.
 */
export function getValidMinutesForStartHour(
  spec: CronRuleSpec,
  startHour: number,
  endWindowOverride?: EndWindowOverride,
): readonly number[] {
  const candidates = getBaseMinuteCandidates(spec);
  return Object.freeze(
    candidates.filter(
      (m) => getValidPauseHoursForStart(spec, startHour, m, endWindowOverride).length > 0,
    ),
  );
}

/**
 * Returns the exact valid start-hour candidates that satisfy all rules simultaneously,
 * respecting the effective end window.
 */
export function getValidStartHours(
  spec: CronRuleSpec,
  endWindowOverride?: EndWindowOverride,
): readonly number[] {
  const hours: number[] = [];
  for (let h = spec.inicioMinHora; h <= spec.inicioMaxHora; h++) {
    if (getValidMinutesForStartHour(spec, h, endWindowOverride).length > 0) {
      hours.push(h);
    }
  }
  return Object.freeze(hours);
}

/**
 * Computes the exact cardinality of the deterministic valid solution space.
 */
export function countCronSolutions(spec: CronRuleSpec): number {
  const validStarts = getValidStartHours(spec);
  if (validStarts.length === 0) return 0;

  let total = 0;

  for (const h of validStarts) {
    const mins = getValidMinutesForStartHour(spec, h);
    for (const m of mins) {
      const validPauses = getValidPauseHoursForStart(spec, h, m);
      for (const p of validPauses) {
        const range = getAllowedMarginRangeForPause(spec, h, m, p);
        if (!range) continue;

        const pauseChoices =
          p === 0
            ? 1
            : spec.pausaEnMedio
              ? Math.max(0, spec.duracionHoras - 1)
              : spec.duracionHoras + 1;
        const hasTwoBlocks = p > 0 && spec.pausaEnMedio;

        if (spec.margenMaxMinutos === 0) {
          total += pauseChoices;
        } else {
          let marginSplits = 0;
          for (let M = range.min; M <= range.max; M++) {
            marginSplits += hasTwoBlocks ? M + 1 : 1;
          }
          total += pauseChoices * marginSplits;
        }
      }
    }
  }
  return total;
}

/**
 * Formats the segment duration sum breakdown (e.g. "3h02m + 5h02m = 8h04m" or "3h + 5h = 8h").
 */
export function formatSegmentSum(solution: CronSolution): string {
  const parts = solution.tramos.map((t) => formatDurationHM(t.duracionMinutos));
  const total = formatDurationHM(solution.duracionTotalMinutos);
  return parts.length > 1 ? `${parts.join(" + ")} = ${total}` : total;
}

export interface DowOverride {
  readonly cron: string;
  readonly label: string;
}

export function computeIntervalOverlapMinutes(
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function computeSolutionOverlapMinutes(
  tramos: readonly CronSegment[],
  rules: readonly MinimizeWindowRule[],
): number {
  let total = 0;
  for (const rule of rules) {
    const rStart = rule.desdeHora * 60;
    const rEnd = rule.hastaHora * 60;
    for (const seg of tramos) {
      total += computeIntervalOverlapMinutes(
        seg.inicioMinutosDia,
        seg.finMinutosDia,
        rStart,
        rEnd,
      );
    }
  }
  return total;
}

function buildSolutionCandidate(
  spec: CronRuleSpec,
  params: {
    readonly seed: number;
    readonly inicioHora: number;
    readonly minuto: number;
    readonly pausaDuracionHoras: number;
    readonly pauseOffset: number;
    readonly margenTotalMinutos: number;
    readonly margenPrimeraParadaMinutos: number;
    readonly dowOverride?: DowOverride;
    readonly reglaPonderadaAplicada: boolean;
    readonly minRulesForMetric: readonly MinimizeWindowRule[];
  },
): CronSolution {
  const {
    seed,
    inicioHora,
    minuto,
    pausaDuracionHoras,
    pauseOffset,
    margenTotalMinutos,
    margenPrimeraParadaMinutos,
    dowOverride,
    reglaPonderadaAplicada,
    minRulesForMetric,
  } = params;

  const totalSpan = spec.duracionHoras + pausaDuracionHoras;
  const diasCron = dowOverride?.cron ?? DIAS_A_CRON[spec.dias];
  const diasEtiqueta = dowOverride?.label ?? DIAS_ETIQUETA[spec.dias];

  const horasPausa: number[] = [];
  if (pausaDuracionHoras > 0) {
    const pauseStartHour = inicioHora + pauseOffset;
    for (let i = 0; i < pausaDuracionHoras; i++) {
      horasPausa.push(pauseStartHour + i);
    }
  }

  const pauseSet = new Set(horasPausa);
  const horasActivas: number[] = [];
  for (let h = inicioHora; h <= inicioHora + totalSpan - 1; h++) {
    if (!pauseSet.has(h)) {
      horasActivas.push(h);
    }
  }

  // --- MODE A: Classic hourly range crons (margenMaxMinutos === 0) ---
  if (spec.margenMaxMinutos === 0) {
    const finHora = inicioHora + totalSpan - 1;
    const tramos = buildSegments(horasActivas, minuto, diasCron);
    const crons = Object.freeze(tramos.map((t) => t.cron));
    const pausaInicioTexto =
      horasPausa.length > 0 ? formatHour(horasPausa[0]!, minuto) : null;
    const pausaFinTexto =
      horasPausa.length > 0
        ? formatHour(horasPausa[horasPausa.length - 1]! + 1, minuto)
        : null;

    const pausaLabel =
      horasPausa.length === 0
        ? "SIN PAUSA"
        : horasPausa.length === 1
          ? `OFF ${formatHour(horasPausa[0]!, minuto)}`
          : `OFF ${String(horasPausa[0]!).padStart(2, "0")}-${String(horasPausa[horasPausa.length - 1]!).padStart(2, "0")}h`;

    const rodillos: readonly [string, string, string, string] = Object.freeze([
      diasEtiqueta,
      formatHour(inicioHora, minuto),
      pausaLabel,
      `${crons.length} CRON${crons.length === 1 ? "" : "S"}`,
    ]);

    return Object.freeze({
      seed,
      dias: spec.dias,
      diasCron,
      inicioHora,
      finHora,
      minuto,
      finMinuto: minuto,
      duracionTotalMinutos: spec.duracionHoras * 60,
      margenTotalMinutos: 0,
      margenPrimeraParadaMinutos: 0,
      margenFinalSegundaMinutos: 0,
      pausaDuracionHoras,
      pausaInicioTexto,
      pausaFinTexto,
      solapamientoEvitadoMinutos: computeSolutionOverlapMinutes(tramos, minRulesForMetric),
      reglaPonderadaAplicada,
      horasActivas: Object.freeze(horasActivas),
      horasPausa: Object.freeze(horasPausa),
      tramos,
      crons,
      rodillos,
    });
  }

  // --- MODE B: Exact wall-clock duration with random margin split between pause start & 2nd end ---
  const startTotalMin = inicioHora * 60 + minuto;
  const hasTwoBlocks = pausaDuracionHoras > 0 && spec.pausaEnMedio;
  const m1 = hasTwoBlocks ? margenPrimeraParadaMinutos : 0;
  const m2 = margenTotalMinutos - m1;

  const tramos: CronSegment[] = [];
  let pausaInicioTexto: string | null = null;
  let pausaFinTexto: string | null = null;

  if (hasTwoBlocks) {
    const block1BaseHours = pauseOffset;
    const block2BaseHours = spec.duracionHoras - pauseOffset;

    const b1Start = startTotalMin;
    const b1Duration = block1BaseHours * 60 + m1;
    const b1End = b1Start + b1Duration;

    const b2Start = b1End + pausaDuracionHoras * 60;
    const b2Duration = block2BaseHours * 60 + m2;
    const b2End = b2Start + b2Duration;

    pausaInicioTexto = formatMinutesOfDay(b1End);
    pausaFinTexto = formatMinutesOfDay(b2Start);

    const b1Hours = horasActivas.slice(0, block1BaseHours);
    const b2Hours = horasActivas.slice(block1BaseHours);

    const b1CronInicio = formatSinglePointCron(b1Start, diasCron);
    const b1CronFin = formatSinglePointCron(b1End, diasCron);
    const b2CronInicio = formatSinglePointCron(b2Start, diasCron);
    const b2CronFin = formatSinglePointCron(b2End, diasCron);

    tramos.push(
      Object.freeze({
        desdeHora: Math.floor(b1Start / 60),
        hastaHora: Math.floor(b1End / 60),
        horas: Object.freeze(b1Hours),
        cron: b1CronInicio,
        inicioMinutosDia: b1Start,
        finMinutosDia: b1End,
        inicioTexto: formatMinutesOfDay(b1Start),
        finTexto: formatMinutesOfDay(b1End),
        duracionMinutos: b1Duration,
        margenMinutos: m1,
        cronInicio: b1CronInicio,
        cronFin: b1CronFin,
      }),
    );

    tramos.push(
      Object.freeze({
        desdeHora: Math.floor(b2Start / 60),
        hastaHora: Math.floor(b2End / 60),
        horas: Object.freeze(b2Hours),
        cron: b2CronInicio,
        inicioMinutosDia: b2Start,
        finMinutosDia: b2End,
        inicioTexto: formatMinutesOfDay(b2Start),
        finTexto: formatMinutesOfDay(b2End),
        duracionMinutos: b2Duration,
        margenMinutos: m2,
        cronInicio: b2CronInicio,
        cronFin: b2CronFin,
      }),
    );
  } else {
    const bStart = startTotalMin;
    const bDuration = spec.duracionHoras * 60 + margenTotalMinutos;
    const bEnd = bStart + bDuration;
    const bCronInicio = formatSinglePointCron(bStart, diasCron);
    const bCronFin = formatSinglePointCron(bEnd, diasCron);

    tramos.push(
      Object.freeze({
        desdeHora: Math.floor(bStart / 60),
        hastaHora: Math.floor(bEnd / 60),
        horas: Object.freeze([...horasActivas]),
        cron: bCronInicio,
        inicioMinutosDia: bStart,
        finMinutosDia: bEnd,
        inicioTexto: formatMinutesOfDay(bStart),
        finTexto: formatMinutesOfDay(bEnd),
        duracionMinutos: bDuration,
        margenMinutos: margenTotalMinutos,
        cronInicio: bCronInicio,
        cronFin: bCronFin,
      }),
    );
  }

  const lastSegment = tramos[tramos.length - 1]!;
  const finHora = Math.floor(lastSegment.finMinutosDia / 60);
  const finMinuto = lastSegment.finMinutosDia % 60;
  const duracionTotalMinutos = tramos.reduce((acc, s) => acc + s.duracionMinutos, 0);
  const crons = Object.freeze(tramos.flatMap((t) => [t.cronInicio, t.cronFin]));

  const pausaLabel = pausaInicioTexto ? `OFF ${pausaInicioTexto}` : "SIN PAUSA";
  const rodillos: readonly [string, string, string, string] = Object.freeze([
    diasEtiqueta,
    formatHour(inicioHora, minuto),
    pausaLabel,
    formatDurationHM(duracionTotalMinutos).toUpperCase(),
  ]);

  return Object.freeze({
    seed,
    dias: spec.dias,
    diasCron,
    inicioHora,
    finHora,
    minuto,
    finMinuto,
    duracionTotalMinutos,
    margenTotalMinutos,
    margenPrimeraParadaMinutos: m1,
    margenFinalSegundaMinutos: m2,
    pausaDuracionHoras,
    pausaInicioTexto,
    pausaFinTexto,
    solapamientoEvitadoMinutos: computeSolutionOverlapMinutes(tramos, minRulesForMetric),
    reglaPonderadaAplicada,
    horasActivas: Object.freeze(horasActivas),
    horasPausa: Object.freeze(horasPausa),
    tramos: Object.freeze(tramos),
    crons,
    rodillos,
  });
}

/**
 * Black-box deterministic solver: given compiled rules and an optional seed,
 * draws a guaranteed-valid solution from the constrained solution space.
 * Supports weighted soft rules (`minimizarFranjas`) with exact probability `peso`.
 */
export function solveCronSpec(
  spec: CronRuleSpec,
  options?: {
    readonly seed?: number;
    readonly dowOverride?: DowOverride;
    readonly forceMinimize?: boolean;
    readonly extraMinRules?: readonly MinimizeWindowRule[];
    readonly endWindowOverride?: EndWindowOverride;
  },
): CronSolution {
  const seed = (options?.seed ?? generateSeed()) >>> 0;
  const rng = createPrng(seed);
  const endWindow = options?.endWindowOverride;

  const validStarts = getValidStartHours(spec, endWindow);
  if (validStarts.length === 0) {
    throw new Error("No existen soluciones válidas para la especificación compilada.");
  }

  const allMinRules: readonly MinimizeWindowRule[] =
    options?.extraMinRules && options.extraMinRules.length > 0
      ? [...spec.minimizarFranjas, ...options.extraMinRules]
      : spec.minimizarFranjas;

  const activeMinRules =
    options?.forceMinimize === true
      ? allMinRules
      : options?.forceMinimize === false
        ? []
        : allMinRules.filter((rule) => rng() < rule.peso);

  // Weighted path: evaluate all valid (startHour, pauseDuration, pauseOffset) configurations
  // and sample uniformly among those within [bestOverlap, bestOverlap + maxTolerance].
  if (activeMinRules.length > 0) {
    const scored: { readonly sol: CronSolution; readonly overlap: number }[] = [];
    let bestOverlap = Number.POSITIVE_INFINITY;
    const totalTolerance = activeMinRules.reduce(
      (acc, r) => acc + (r.toleranciaMinutos ?? 0),
      0,
    );

    for (const inicioHora of validStarts) {
      const validMinutes = getValidMinutesForStartHour(spec, inicioHora, endWindow);
      if (validMinutes.length === 0) continue;

      const minuto = validMinutes[pickRandomInt(rng, 0, validMinutes.length - 1)]!;
      const validPauses = getValidPauseHoursForStart(spec, inicioHora, minuto, endWindow);

      for (const pausaDuracionHoras of validPauses) {
        const marginRange = getAllowedMarginRangeForPause(
          spec,
          inicioHora,
          minuto,
          pausaDuracionHoras,
          endWindow,
        );
        if (!marginRange) continue;

        const minOffset = pausaDuracionHoras > 0 ? (spec.pausaEnMedio ? 1 : 0) : spec.duracionHoras;
        const maxOffset =
          pausaDuracionHoras > 0
            ? spec.pausaEnMedio
              ? spec.duracionHoras - 1
              : spec.duracionHoras
            : spec.duracionHoras;

        for (let pauseOffset = minOffset; pauseOffset <= maxOffset; pauseOffset++) {
          const margenTotalMinutos = pickRandomInt(rng, marginRange.min, marginRange.max);
          const hasTwoBlocks = pausaDuracionHoras > 0 && spec.pausaEnMedio;
          const m1 = hasTwoBlocks ? pickRandomInt(rng, 0, margenTotalMinutos) : 0;

          const sol = buildSolutionCandidate(spec, {
            seed,
            inicioHora,
            minuto,
            pausaDuracionHoras,
            pauseOffset,
            margenTotalMinutos,
            margenPrimeraParadaMinutos: m1,
            ...(options?.dowOverride ? { dowOverride: options.dowOverride } : {}),
            reglaPonderadaAplicada: true,
            minRulesForMetric: allMinRules,
          });

          const overlap = computeSolutionOverlapMinutes(sol.tramos, activeMinRules);
          if (overlap < bestOverlap) {
            bestOverlap = overlap;
          }
          scored.push({ sol, overlap });
        }
      }
    }

    const threshold = bestOverlap + totalTolerance;
    const eligible = scored.filter((entry) => entry.overlap <= threshold);
    if (eligible.length > 0) {
      return eligible[pickRandomInt(rng, 0, eligible.length - 1)]!.sol;
    }
  }

  // Unweighted path (either no soft rules defined, or the `(1 - peso)` organic variation draw)
  const inicioHora = validStarts[pickRandomInt(rng, 0, validStarts.length - 1)]!;
  const validMinutes = getValidMinutesForStartHour(spec, inicioHora, endWindow);
  const minuto = validMinutes[pickRandomInt(rng, 0, validMinutes.length - 1)]!;
  const validPauses = getValidPauseHoursForStart(spec, inicioHora, minuto, endWindow);
  const pausaDuracionHoras = validPauses[pickRandomInt(rng, 0, validPauses.length - 1)]!;

  let pauseOffset = spec.duracionHoras;
  if (pausaDuracionHoras > 0) {
    const minOffset = spec.pausaEnMedio ? 1 : 0;
    const maxOffset = spec.pausaEnMedio ? spec.duracionHoras - 1 : spec.duracionHoras;
    pauseOffset = pickRandomInt(rng, minOffset, maxOffset);
  }

  const marginRange = getAllowedMarginRangeForPause(
    spec,
    inicioHora,
    minuto,
    pausaDuracionHoras,
    endWindow,
  );
  const margenTotalMinutos = marginRange
    ? pickRandomInt(rng, marginRange.min, marginRange.max)
    : 0;
  const hasTwoBlocks = pausaDuracionHoras > 0 && spec.pausaEnMedio;
  const m1 = hasTwoBlocks ? pickRandomInt(rng, 0, margenTotalMinutos) : 0;

  return buildSolutionCandidate(spec, {
    seed,
    inicioHora,
    minuto,
    pausaDuracionHoras,
    pauseOffset,
    margenTotalMinutos,
    margenPrimeraParadaMinutos: m1,
    ...(options?.dowOverride ? { dowOverride: options.dowOverride } : {}),
    reglaPonderadaAplicada: false,
    minRulesForMetric: allMinRules,
  });
}

/**
 * Independent invariant verifier: validates any CronSolution against every rule in CronRuleSpec.
 */
export function verifyCronSolution(
  spec: CronRuleSpec,
  solution: CronSolution,
  options?: { readonly dowOverride?: DowOverride },
): VerificationResult {
  const violations: string[] = [];
  const expectedDowCron = options?.dowOverride?.cron ?? DIAS_A_CRON[spec.dias];

  if (solution.dias !== spec.dias || solution.diasCron !== expectedDowCron) {
    violations.push(`Días inválidos: esperado ${expectedDowCron}, recibido ${solution.diasCron}.`);
  }

  if (solution.inicioHora < spec.inicioMinHora || solution.inicioHora > spec.inicioMaxHora) {
    violations.push(
      `Inicio fuera de franja: ${solution.inicioHora}h no está en [${spec.inicioMinHora}, ${spec.inicioMaxHora}].`,
    );
  }

  if (solution.horasActivas.length !== spec.duracionHoras) {
    violations.push(
      `Duración activa incorrecta: esperadas ${spec.duracionHoras}h, obtenidas ${solution.horasActivas.length}h.`,
    );
  }

  if (
    solution.pausaDuracionHoras < spec.pausaMinHoras ||
    solution.pausaDuracionHoras > spec.pausaMaxHoras ||
    solution.horasPausa.length !== solution.pausaDuracionHoras
  ) {
    violations.push(
      `Horas de pausa incorrectas: esperadas en [${spec.pausaMinHoras}, ${spec.pausaMaxHoras}]h, obtenidas ${solution.pausaDuracionHoras}h.`,
    );
  }

  const endTotalMinutes = solution.finHora * 60 + solution.finMinuto;
  const deadlineTotalMinutes = spec.terminarComoTardeHora * 60;
  if (endTotalMinutes > deadlineTotalMinutes) {
    violations.push(
      `Excede hora tope: termina a las ${formatHour(solution.finHora, solution.finMinuto)} (> ${formatHour(spec.terminarComoTardeHora, 0)}).`,
    );
  }
  if (spec.terminarComoProntoHora !== null) {
    const minEndTotalMinutes = spec.terminarComoProntoHora * 60;
    if (endTotalMinutes < minEndTotalMinutes) {
      violations.push(
        `Termina demasiado pronto: acaba a las ${formatHour(solution.finHora, solution.finMinuto)} (< ${formatHour(spec.terminarComoProntoHora, 0)}).`,
      );
    }
  }

  const minAllowedDur = spec.duracionHoras * 60;
  const maxAllowedDur = spec.duracionHoras * 60 + spec.margenMaxMinutos;
  if (
    solution.duracionTotalMinutos < minAllowedDur ||
    solution.duracionTotalMinutos > maxAllowedDur
  ) {
    violations.push(
      `Duración total (${solution.duracionTotalMinutos}m) fuera de [${minAllowedDur}m, ${maxAllowedDur}m].`,
    );
  }

  if (
    solution.margenPrimeraParadaMinutos + solution.margenFinalSegundaMinutos !==
    solution.margenTotalMinutos
  ) {
    violations.push(
      `Reparto de margen inconsistente: ${solution.margenPrimeraParadaMinutos}m + ${solution.margenFinalSegundaMinutos}m != ${solution.margenTotalMinutos}m.`,
    );
  }

  if (solution.margenTotalMinutos < 0 || solution.margenTotalMinutos > spec.margenMaxMinutos) {
    violations.push(
      `Margen total (${solution.margenTotalMinutos}m) fuera de [0, ${spec.margenMaxMinutos}].`,
    );
  }

  const sumSegmentMinutes = solution.tramos.reduce((acc, s) => acc + s.duracionMinutos, 0);
  if (sumSegmentMinutes !== solution.duracionTotalMinutos) {
    violations.push(
      `La suma de duración de los tramos (${sumSegmentMinutes}m) no coincide con duracionTotalMinutos (${solution.duracionTotalMinutos}m).`,
    );
  }

  // Validate exact pause gap when margin mode is active and there are 2 blocks
  if (spec.margenMaxMinutos > 0 && solution.tramos.length === 2) {
    const t1 = solution.tramos[0]!;
    const t2 = solution.tramos[1]!;
    const pauseGap = t2.inicioMinutosDia - t1.finMinutosDia;
    if (pauseGap !== solution.pausaDuracionHoras * 60) {
      violations.push(
        `Pausa real entre bloques (${pauseGap}m) distinta de ${solution.pausaDuracionHoras * 60}m.`,
      );
    }
    if (t1.margenMinutos !== solution.margenPrimeraParadaMinutos) {
      violations.push("Margen del primer tramo no coincide con margenPrimeraParadaMinutos.");
    }
    if (t2.margenMinutos !== solution.margenFinalSegundaMinutos) {
      violations.push("Margen del segundo tramo no coincide con margenFinalSegundaMinutos.");
    }
    for (const cron of solution.crons) {
      const parts = cron.split(" ");
      if (parts.length !== 5 || parts[2] !== "*" || parts[3] !== "*" || parts[4] !== expectedDowCron) {
        violations.push(`Expresión cron mal formada: "${cron}".`);
      }
    }
  } else {
    // Classic hourly range cron verification
    const activeSet = new Set(solution.horasActivas);
    for (const ph of solution.horasPausa) {
      if (activeSet.has(ph)) {
        violations.push(`La hora de pausa ${ph}:00 aparece también como hora activa.`);
      }
      if (spec.pausaEnMedio && (ph <= solution.inicioHora || ph >= solution.finHora)) {
        violations.push(
          `La pausa ${ph}:00 no está estrictamente en medio del bloque [${solution.inicioHora}..${solution.finHora}].`,
        );
      }
    }

    const reconstructedHours = new Set<number>();
    for (const cron of solution.crons) {
      const parts = cron.split(" ");
      if (parts.length !== 5) {
        violations.push(`Expresión cron mal formada: "${cron}".`);
        continue;
      }
      const [minField, hourField, domField, monthField, dowField] = parts;
      if (Number(minField) !== solution.minuto) {
        violations.push(`Minuto inconsistente en "${cron}".`);
      }
      if (domField !== "*" || monthField !== "*" || dowField !== expectedDowCron) {
        violations.push(`Campos de calendario inconsistentes en "${cron}".`);
      }
      if (hourField!.includes("-")) {
        const [aStr, bStr] = hourField!.split("-");
        const a = Number(aStr);
        const b = Number(bStr);
        for (let h = a; h <= b; h++) reconstructedHours.add(h);
      } else {
        reconstructedHours.add(Number(hourField));
      }
    }

    if (reconstructedHours.size !== solution.horasActivas.length) {
      violations.push(
        `Las crons cubren ${reconstructedHours.size}h, pero horasActivas tiene ${solution.horasActivas.length}h.`,
      );
    }
    for (const h of solution.horasActivas) {
      if (!reconstructedHours.has(h)) {
        violations.push(`La hora activa ${h}:00 falta en las crons generadas.`);
      }
    }
    for (const ph of solution.horasPausa) {
      if (reconstructedHours.has(ph)) {
        violations.push(`La hora de pausa ${ph}:00 aparece ejecutada en una cron.`);
      }
    }
  }

  return Object.freeze({
    ok: violations.length === 0,
    violations: Object.freeze(violations),
  });
}
