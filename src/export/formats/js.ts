import { EXPORT_SCHEMA_VERSION, EXPORT_STRATEGIES } from "../enums.ts";
import { formatExportHeader } from "../helpers/header.ts";
import { assertSafeRelativePath, slugifyName } from "../helpers/slug.ts";
import { serializeIrV1 } from "../ir.ts";
import type {
  ExportablePixelFunction,
  ExportResult,
  JsExportOptions,
  PixelExporter,
} from "../types.ts";

function buildStandaloneJsSource(
  fn: ExportablePixelFunction,
  options?: JsExportOptions,
): string {
  const ir = serializeIrV1(fn);
  const includeHeader = options?.cabecera ?? true;
  const verifyOnRun = options?.verificarAlEjecutar ?? true;

  const header = includeHeader
    ? formatExportHeader("//", {
        nombre: fn.nombre,
        estrategia: EXPORT_STRATEGIES.js,
        schemaVersion: EXPORT_SCHEMA_VERSION,
      })
    : "";

  return `${header}export const IR = Object.freeze(${JSON.stringify(ir, null, 2)});

const DIAS_A_CRON = Object.freeze({
  laborales: "1-5",
  fin_de_semana: "0,6",
  todos: "*",
});

const DIAS_ETIQUETA = Object.freeze({
  laborales: "L-V",
  fin_de_semana: "S-D",
  todos: "L-D",
});

const DIA_SEMANA_META = Object.freeze({
  lunes: Object.freeze({ cron: "1", etiqueta: "LUN", titulo: "Lunes" }),
  martes: Object.freeze({ cron: "2", etiqueta: "MAR", titulo: "Martes" }),
  miercoles: Object.freeze({ cron: "3", etiqueta: "MIE", titulo: "Miércoles" }),
  jueves: Object.freeze({ cron: "4", etiqueta: "JUE", titulo: "Jueves" }),
  viernes: Object.freeze({ cron: "5", etiqueta: "VIE", titulo: "Viernes" }),
  sabado: Object.freeze({ cron: "6", etiqueta: "SAB", titulo: "Sábado" }),
  domingo: Object.freeze({ cron: "0", etiqueta: "DOM", titulo: "Domingo" }),
});

function formatHour(hour, minute = 0) {
  return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
}

function formatMinutesOfDay(totalMinutes) {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  return formatHour(Math.floor(clamped / 60), clamped % 60);
}

function formatDurationHM(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? h + "h" : h + "h" + String(m).padStart(2, "0") + "m";
}

function formatSinglePointCron(totalMinutes, diasCron) {
  return (totalMinutes % 60) + " " + Math.floor(totalMinutes / 60) + " * * " + diasCron;
}

function formatCronRange(minute, fromHour, toHour, diasCron) {
  const hourField = fromHour === toHour ? String(fromHour) : fromHour + "-" + toHour;
  return minute + " " + hourField + " * * " + diasCron;
}

function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandomInt(rng, minInclusive, maxInclusive) {
  if (maxInclusive <= minInclusive) return minInclusive;
  const span = maxInclusive - minInclusive + 1;
  return minInclusive + Math.floor(rng() * span);
}

function generateSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

function buildSegments(horasActivas, minute, diasCron) {
  if (horasActivas.length === 0) return [];
  const sorted = [...horasActivas].sort((a, b) => a - b);
  const segments = [];
  let start = sorted[0];
  let prev = start;
  let currentHours = [start];

  const pushSeg = (segStart, segEnd, segHours) => {
    const inicioMinutosDia = segStart * 60 + minute;
    const finMinutosDia = (segEnd + 1) * 60 + minute;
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
        duracionMinutos: segHours.length * 60,
        margenMinutos: 0,
        cronInicio: formatSinglePointCron(inicioMinutosDia, diasCron),
        cronFin: formatSinglePointCron(finMinutosDia, diasCron),
      }),
    );
  };

  for (let i = 1; i < sorted.length; i++) {
    const h = sorted[i];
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

function getBaseMinuteCandidates(spec) {
  if (spec.minuto === "en_punto") return [0];
  if (spec.minuto === "media") return [30];
  if (spec.minuto === "aleatorio") return Array.from({ length: 60 }, (_, m) => m);
  return [spec.minuto];
}

function getAllowedMarginRangeForPause(spec, startHour, startMinute, pauseHours, endWindowOverride) {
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
    return baseEndMinutes >= minEndMinutes && baseEndMinutes <= maxEndMinutes
      ? { min: 0, max: 0 }
      : null;
  }
  const min = Math.max(0, minEndMinutes - baseEndMinutes);
  const max = Math.min(spec.margenMaxMinutos, maxEndMinutes - baseEndMinutes);
  return min > max ? null : { min, max };
}

function getValidPauseHoursForStart(spec, startHour, startMinute, endWindowOverride) {
  const valid = [];
  for (let p = spec.pausaMinHoras; p <= spec.pausaMaxHoras; p++) {
    if (getAllowedMarginRangeForPause(spec, startHour, startMinute, p, endWindowOverride) !== null) {
      valid.push(p);
    }
  }
  return valid;
}

function getValidMinutesForStartHour(spec, startHour, endWindowOverride) {
  return getBaseMinuteCandidates(spec).filter(
    (m) => getValidPauseHoursForStart(spec, startHour, m, endWindowOverride).length > 0,
  );
}

function getValidStartHours(spec, endWindowOverride) {
  const hours = [];
  for (let h = spec.inicioMinHora; h <= spec.inicioMaxHora; h++) {
    if (getValidMinutesForStartHour(spec, h, endWindowOverride).length > 0) {
      hours.push(h);
    }
  }
  return hours;
}

function computeIntervalOverlapMinutes(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function computeSolutionOverlapMinutes(tramos, rules) {
  let total = 0;
  for (const rule of rules) {
    const rStart = rule.desdeHora * 60;
    const rEnd = rule.hastaHora * 60;
    for (const seg of tramos) {
      total += computeIntervalOverlapMinutes(seg.inicioMinutosDia, seg.finMinutosDia, rStart, rEnd);
    }
  }
  return total;
}

function buildSolutionCandidate(spec, params) {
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
  const diasCron = dowOverride ? dowOverride.cron : DIAS_A_CRON[spec.dias];
  const diasEtiqueta = dowOverride ? dowOverride.label : DIAS_ETIQUETA[spec.dias];

  const horasPausa = [];
  if (pausaDuracionHoras > 0) {
    const pauseStartHour = inicioHora + pauseOffset;
    for (let i = 0; i < pausaDuracionHoras; i++) horasPausa.push(pauseStartHour + i);
  }
  const pauseSet = new Set(horasPausa);
  const horasActivas = [];
  for (let h = inicioHora; h <= inicioHora + totalSpan - 1; h++) {
    if (!pauseSet.has(h)) horasActivas.push(h);
  }

  if (spec.margenMaxMinutos === 0) {
    const finHora = inicioHora + totalSpan - 1;
    const tramos = buildSegments(horasActivas, minuto, diasCron);
    const crons = Object.freeze(tramos.map((t) => t.cron));
    const pausaInicioTexto = horasPausa.length > 0 ? formatHour(horasPausa[0], minuto) : null;
    const pausaFinTexto =
      horasPausa.length > 0 ? formatHour(horasPausa[horasPausa.length - 1] + 1, minuto) : null;
    const pausaLabel =
      horasPausa.length === 0
        ? "SIN PAUSA"
        : horasPausa.length === 1
          ? "OFF " + formatHour(horasPausa[0], minuto)
          : "OFF " +
            String(horasPausa[0]).padStart(2, "0") +
            "-" +
            String(horasPausa[horasPausa.length - 1]).padStart(2, "0") +
            "h";
    const rodillos = Object.freeze([
      diasEtiqueta,
      formatHour(inicioHora, minuto),
      pausaLabel,
      crons.length + " CRON" + (crons.length === 1 ? "" : "S"),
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

  const startTotalMin = inicioHora * 60 + minuto;
  const hasTwoBlocks = pausaDuracionHoras > 0 && spec.pausaEnMedio;
  const m1 = hasTwoBlocks ? margenPrimeraParadaMinutos : 0;
  const m2 = margenTotalMinutos - m1;
  const tramos = [];
  let pausaInicioTexto = null;
  let pausaFinTexto = null;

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

  const lastSegment = tramos[tramos.length - 1];
  const finHora = Math.floor(lastSegment.finMinutosDia / 60);
  const finMinuto = lastSegment.finMinutosDia % 60;
  const duracionTotalMinutos = tramos.reduce((acc, s) => acc + s.duracionMinutos, 0);
  const crons = Object.freeze(tramos.flatMap((t) => [t.cronInicio, t.cronFin]));
  const pausaLabel = pausaInicioTexto ? "OFF " + pausaInicioTexto : "SIN PAUSA";
  const rodillos = Object.freeze([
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

function solveCronSpec(spec, options) {
  const seed = (options?.seed ?? generateSeed()) >>> 0;
  const rng = createPrng(seed);
  const endWindow = options?.endWindowOverride;
  const validStarts = getValidStartHours(spec, endWindow);
  if (validStarts.length === 0) {
    throw new Error("No existen soluciones válidas para la especificación compilada.");
  }

  const allMinRules =
    options?.extraMinRules && options.extraMinRules.length > 0
      ? [...spec.minimizarFranjas, ...options.extraMinRules]
      : spec.minimizarFranjas;

  const activeMinRules =
    options?.forceMinimize === true
      ? allMinRules
      : options?.forceMinimize === false
        ? []
        : allMinRules.filter((rule) => rng() < rule.peso);

  if (activeMinRules.length > 0) {
    const scored = [];
    let bestOverlap = Number.POSITIVE_INFINITY;
    const totalTolerance = activeMinRules.reduce((acc, r) => acc + (r.toleranciaMinutos ?? 0), 0);

    for (const inicioHora of validStarts) {
      const validMinutes = getValidMinutesForStartHour(spec, inicioHora, endWindow);
      if (validMinutes.length === 0) continue;
      const minuto = validMinutes[pickRandomInt(rng, 0, validMinutes.length - 1)];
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
            dowOverride: options?.dowOverride,
            reglaPonderadaAplicada: true,
            minRulesForMetric: allMinRules,
          });
          const overlap = computeSolutionOverlapMinutes(sol.tramos, activeMinRules);
          if (overlap < bestOverlap) bestOverlap = overlap;
          scored.push({ sol, overlap });
        }
      }
    }

    const threshold = bestOverlap + totalTolerance;
    const eligible = scored.filter((entry) => entry.overlap <= threshold);
    if (eligible.length > 0) {
      return eligible[pickRandomInt(rng, 0, eligible.length - 1)].sol;
    }
  }

  const inicioHora = validStarts[pickRandomInt(rng, 0, validStarts.length - 1)];
  const validMinutes = getValidMinutesForStartHour(spec, inicioHora, endWindow);
  const minuto = validMinutes[pickRandomInt(rng, 0, validMinutes.length - 1)];
  const validPauses = getValidPauseHoursForStart(spec, inicioHora, minuto, endWindow);
  const pausaDuracionHoras = validPauses[pickRandomInt(rng, 0, validPauses.length - 1)];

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
  const margenTotalMinutos = marginRange ? pickRandomInt(rng, marginRange.min, marginRange.max) : 0;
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
    dowOverride: options?.dowOverride,
    reglaPonderadaAplicada: false,
    minRulesForMetric: allMinRules,
  });
}

function verifyCronSolution(spec, solution, options) {
  const violations = [];
  const expectedDowCron = options?.dowOverride ? options.dowOverride.cron : DIAS_A_CRON[spec.dias];

  if (solution.dias !== spec.dias || solution.diasCron !== expectedDowCron) {
    violations.push("Días inválidos.");
  }
  if (solution.inicioHora < spec.inicioMinHora || solution.inicioHora > spec.inicioMaxHora) {
    violations.push("Inicio fuera de franja.");
  }
  if (solution.horasActivas.length !== spec.duracionHoras) {
    violations.push("Duración activa incorrecta.");
  }
  if (
    solution.pausaDuracionHoras < spec.pausaMinHoras ||
    solution.pausaDuracionHoras > spec.pausaMaxHoras ||
    solution.horasPausa.length !== solution.pausaDuracionHoras
  ) {
    violations.push("Horas de pausa incorrectas.");
  }
  const endTotalMinutes = solution.finHora * 60 + solution.finMinuto;
  if (endTotalMinutes > spec.terminarComoTardeHora * 60) {
    violations.push("Excede hora tope.");
  }
  if (spec.terminarComoProntoHora !== null && endTotalMinutes < spec.terminarComoProntoHora * 60) {
    violations.push("Termina demasiado pronto.");
  }
  if (
    solution.duracionTotalMinutos < spec.duracionHoras * 60 ||
    solution.duracionTotalMinutos > spec.duracionHoras * 60 + spec.margenMaxMinutos
  ) {
    violations.push("Duración total fuera de rango.");
  }
  if (
    solution.margenPrimeraParadaMinutos + solution.margenFinalSegundaMinutos !==
    solution.margenTotalMinutos
  ) {
    violations.push("Reparto de margen inconsistente.");
  }
  const sumSegmentMinutes = solution.tramos.reduce((acc, s) => acc + s.duracionMinutos, 0);
  if (sumSegmentMinutes !== solution.duracionTotalMinutos) {
    violations.push("Suma de tramos inconsistente.");
  }

  return Object.freeze({ ok: violations.length === 0, violations: Object.freeze(violations) });
}

function formatWeeklyCrontab(entries) {
  const lines = [];
  for (const entry of entries) {
    const sol = entry.solucion;
    lines.push("# " + entry.titulo.toUpperCase() + " (" + formatDurationHM(sol.duracionTotalMinutos) + ")");
    if (sol.tramos.length > 0 && sol.crons.length === sol.tramos.length * 2) {
      for (let i = 0; i < sol.tramos.length; i++) {
        const seg = sol.tramos[i];
        const endLabel = i === 0 ? "parada" : "fin";
        lines.push(seg.cronInicio + "  # T" + (i + 1) + " inicio (" + seg.inicioTexto + ")");
        lines.push(seg.cronFin + "  # T" + (i + 1) + " " + endLabel + " (" + seg.finTexto + ", +" + seg.margenMinutos + "m)");
      }
    } else {
      for (const cron of sol.crons) lines.push(cron);
    }
  }
  return lines.join("\\n");
}

function solveCronGroupSpec(spec, options) {
  const seed = (options?.seed ?? generateSeed()) >>> 0;
  const masterRng = createPrng(seed);

  const combinedMinRules = [...spec.plantilla.minimizarFranjas, ...spec.minimizarFranjas];
  const hasWeightedRules = combinedMinRules.length > 0;
  const applyWeightedWeek =
    hasWeightedRules && combinedMinRules.every((rule) => masterRng() < rule.peso);

  const dayEndWindowMap = new Map();
  if (spec.diasConFinEntre.length > 0) {
    const availableIndices = spec.dias.map((_, idx) => idx);
    for (const rule of spec.diasConFinEntre) {
      const override = { minMinutes: rule.desdeHora * 60, maxMinutes: rule.hastaHora * 60 - 1 };
      for (let k = 0; k < rule.cantidad && availableIndices.length > 0; k++) {
        const pickPos = pickRandomInt(masterRng, 0, availableIndices.length - 1);
        const dayIdx = availableIndices.splice(pickPos, 1)[0];
        dayEndWindowMap.set(dayIdx, override);
      }
    }
  }

  const usedStarts = new Set();
  const usedPauses = new Set();
  const entries = [];

  for (let dayIdx = 0; dayIdx < spec.dias.length; dayIdx++) {
    const dia = spec.dias[dayIdx];
    const meta = DIA_SEMANA_META[dia];
    const dayEndOverride = dayEndWindowMap.get(dayIdx);
    let chosen = null;

    for (let attempt = 0; attempt < 512; attempt++) {
      const subSeed = Math.floor(masterRng() * 0xffffffff) >>> 0;
      const candidate = solveCronSpec(spec.plantilla, {
        seed: subSeed,
        dowOverride: { cron: meta.cron, label: meta.etiqueta },
        ...(hasWeightedRules ? { forceMinimize: applyWeightedWeek } : {}),
        ...(spec.minimizarFranjas.length > 0 ? { extraMinRules: spec.minimizarFranjas } : {}),
        ...(dayEndOverride ? { endWindowOverride: dayEndOverride } : {}),
      });

      const startKey = formatHour(candidate.inicioHora, candidate.minuto);
      const pauseKey = candidate.pausaInicioTexto;
      if (spec.sinRepetirInicioExacto && usedStarts.has(startKey)) continue;
      if (spec.sinRepetirPausaExacta && pauseKey && usedPauses.has(pauseKey)) continue;

      usedStarts.add(startKey);
      if (pauseKey) usedPauses.add(pauseKey);
      chosen = candidate;
      break;
    }

    if (!chosen) {
      throw new Error("No se pudo resolver una combinación única para " + meta.titulo + ".");
    }

    entries.push(
      Object.freeze({
        dia,
        etiqueta: meta.etiqueta,
        titulo: meta.titulo,
        dowCron: meta.cron,
        solucion: chosen,
      }),
    );
  }

  const totalBloques = entries.reduce((acc, e) => acc + e.solucion.tramos.length, 0);
  const allCrons = Object.freeze(entries.flatMap((e) => e.solucion.crons));
  const duracionTotalSemanaMinutos = entries.reduce((acc, e) => acc + e.solucion.duracionTotalMinutos, 0);

  return Object.freeze({
    kind: "cron_group_solution",
    seed,
    dias: Object.freeze(entries),
    totalBloques,
    totalCrons: allCrons.length,
    duracionTotalSemanaMinutos,
    reglaPonderadaAplicada: applyWeightedWeek,
    crons: allCrons,
    cronsFormateadas: formatWeeklyCrontab(entries),
  });
}

function verifyCronGroupSolution(spec, solution) {
  const violations = [];
  if (solution.dias.length !== spec.dias.length) {
    violations.push("Cantidad de días incorrecta.");
  }
  const seenStarts = new Set();
  const seenPauses = new Set();

  for (let i = 0; i < solution.dias.length; i++) {
    const entry = solution.dias[i];
    const meta = DIA_SEMANA_META[entry.dia];
    const dayCheck = verifyCronSolution(spec.plantilla, entry.solucion, {
      dowOverride: { cron: meta.cron, label: meta.etiqueta },
    });
    if (!dayCheck.ok) {
      for (const v of dayCheck.violations) violations.push("[" + meta.etiqueta + "] " + v);
    }
    const startKey = formatHour(entry.solucion.inicioHora, entry.solucion.minuto);
    if (spec.sinRepetirInicioExacto && seenStarts.has(startKey)) {
      violations.push("Inicio repetido: " + startKey);
    }
    seenStarts.add(startKey);
    const pauseKey = entry.solucion.pausaInicioTexto;
    if (spec.sinRepetirPausaExacta && pauseKey && seenPauses.has(pauseKey)) {
      violations.push("Pausa repetida: " + pauseKey);
    }
    if (pauseKey) seenPauses.add(pauseKey);
  }

  for (const rule of spec.diasConFinEntre) {
    const matching = solution.dias.filter((entry) => {
      const endMin = entry.solucion.finHora * 60 + entry.solucion.finMinuto;
      return endMin >= rule.desdeHora * 60 && endMin < rule.hastaHora * 60;
    }).length;
    if (matching < rule.cantidad) {
      violations.push("Regla diasConFinEntre incumplida.");
    }
  }

  return Object.freeze({ ok: violations.length === 0, violations: Object.freeze(violations) });
}

export function verificar(output) {
  return IR.dominio === "crons_grupo"
    ? verifyCronGroupSolution(IR.spec, output)
    : verifyCronSolution(IR.spec, output);
}

export function ejecutar(options) {
  const output =
    IR.dominio === "crons_grupo"
      ? solveCronGroupSpec(IR.spec, options)
      : solveCronSpec(IR.spec, options);
  if (${verifyOnRun ? "true" : "false"}) {
    const check = verificar(output);
    if (!check.ok) {
      throw new Error("Verificación fallida: " + check.violations.join("; "));
    }
  }
  return output;
}

function extractDayEvents(sol, dayTag, marginMode) {
  const events = [];
  if (marginMode) {
    for (let i = 0; i < sol.tramos.length; i++) {
      const seg = sol.tramos[i];
      events.push({
        minuto: seg.inicioMinutosDia % 60,
        hora: String(Math.floor(seg.inicioMinutosDia / 60)),
        dom: "*",
        mes: "*",
        dow: sol.diasCron,
        diaEtiqueta: dayTag,
        tramo: i + 1,
        evento: "start",
        cron: seg.cronInicio,
        margenMinutos: 0,
      });
      events.push({
        minuto: seg.finMinutosDia % 60,
        hora: String(Math.floor(seg.finMinutosDia / 60)),
        dom: "*",
        mes: "*",
        dow: sol.diasCron,
        diaEtiqueta: dayTag,
        tramo: i + 1,
        evento: "stop",
        cron: seg.cronFin,
        margenMinutos: seg.margenMinutos,
      });
    }
  } else {
    for (let i = 0; i < sol.tramos.length; i++) {
      const seg = sol.tramos[i];
      const hourField = seg.desdeHora === seg.hastaHora ? String(seg.desdeHora) : seg.desdeHora + "-" + seg.hastaHora;
      events.push({
        minuto: sol.minuto,
        hora: hourField,
        dom: "*",
        mes: "*",
        dow: sol.diasCron,
        diaEtiqueta: dayTag,
        tramo: i + 1,
        evento: "tick",
        cron: seg.cron,
        margenMinutos: 0,
      });
    }
  }
  return events;
}

export function extraerEventos(output) {
  const marginMode =
    IR.dominio === "crons_grupo"
      ? IR.spec.plantilla.margenMaxMinutos > 0
      : IR.spec.margenMaxMinutos > 0;
  if (IR.dominio === "crons_grupo") {
    const out = [];
    for (const entry of output.dias) {
      out.push(...extractDayEvents(entry.solucion, entry.etiqueta, marginMode));
    }
    return out;
  }
  return extractDayEvents(output, DIAS_ETIQUETA[output.dias], marginMode);
}

export function formatear(output, formato = "cron") {
  const check = verificar(output);
  if (formato === "tsv") {
    const lines = ["# seed=" + output.seed + " verified=" + (check.ok ? "ok" : "error")];
    for (const ev of extraerEventos(output)) {
      lines.push(
        ev.minuto + "\\t" + ev.hora + "\\t" + ev.dom + "\\t" + ev.mes + "\\t" + ev.dow + "\\t" + ev.diaEtiqueta + "\\t" + ev.tramo + "\\t" + ev.evento,
      );
    }
    return lines.join("\\n") + "\\n";
  }
  if (formato === "json") {
    return (
      JSON.stringify(
        {
          schemaVersion: IR.schemaVersion,
          nombre: IR.nombre,
          dominio: IR.dominio,
          seed: output.seed,
          verified: check.ok,
          crons: output.crons,
          eventos: extraerEventos(output),
        },
        null,
        2,
      ) + "\\n"
    );
  }
  return (IR.dominio === "crons_grupo" ? output.cronsFormateadas : output.crons.join("\\n")) + "\\n";
}

if (typeof process !== "undefined" && Array.isArray(process.argv) && process.argv[1]) {
  const entry = process.argv[1];
  if (import.meta.url.endsWith(entry) || import.meta.url === "file://" + entry) {
    const seedArg = process.argv.find((a) => a.startsWith("--seed="));
    const formatArg = process.argv.find((a) => a.startsWith("--format="));
    const seed = seedArg ? Number(seedArg.slice("--seed=".length)) : undefined;
    const formato = formatArg ? formatArg.slice("--format=".length) : "cron";
    const result = ejecutar(seed !== undefined && Number.isFinite(seed) ? { seed } : undefined);
    process.stdout.write(formatear(result, formato));
  }
}
`;
}

export const jsExporter: PixelExporter<
  typeof EXPORT_STRATEGIES.js,
  JsExportOptions
> = Object.freeze({
  name: EXPORT_STRATEGIES.js,
  descripcion:
    "Compila la función a un módulo JavaScript ESM autocontenido sin dependencias externas.",
  exportar(
    fn: ExportablePixelFunction,
    options?: JsExportOptions,
  ): ExportResult<typeof EXPORT_STRATEGIES.js> {
    const slug = slugifyName(fn.nombre);
    const ruta = assertSafeRelativePath(
      options?.nombreArchivo ?? `${slug}.mjs`,
      EXPORT_STRATEGIES.js,
    );
    const contenido = buildStandaloneJsSource(fn, options);

    return Object.freeze({
      kind: "pixel_export",
      estrategia: EXPORT_STRATEGIES.js,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      nombre: fn.nombre,
      dominio: fn.dominio,
      archivos: Object.freeze([Object.freeze({ ruta, contenido, ejecutable: true })]),
    });
  },
});
