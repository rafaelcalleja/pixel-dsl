import { describeCronSpec, type CronRuleSpec, type MinimizeWindowRule } from "./checks.ts";
import type { ArtifactName, CompiledPixelFunction, ExecutionOptions } from "./core.ts";
import { createIssue, type PixelDslIssue } from "./errors.ts";
import {
  countCronSolutions,
  formatDurationHM,
  getValidMinutesForStartHour,
  getValidStartHours,
  solveCronSpec,
  verifyCronSolution,
  type CronSolution,
  type EndWindowOverride,
  type VerificationResult,
} from "./solver.ts";
import { createPrng, formatHour, generateSeed, pickRandomInt } from "./util.ts";

export type DiaSemana =
  | "lunes"
  | "martes"
  | "miercoles"
  | "jueves"
  | "viernes"
  | "sabado"
  | "domingo";

export const DIAS_LABORALES: readonly DiaSemana[] = Object.freeze([
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
]);

export const DIA_SEMANA_META: Readonly<
  Record<DiaSemana, { readonly cron: string; readonly etiqueta: string; readonly titulo: string }>
> = Object.freeze({
  lunes: Object.freeze({ cron: "1", etiqueta: "LUN", titulo: "Lunes" }),
  martes: Object.freeze({ cron: "2", etiqueta: "MAR", titulo: "Martes" }),
  miercoles: Object.freeze({ cron: "3", etiqueta: "MIE", titulo: "Miércoles" }),
  jueves: Object.freeze({ cron: "4", etiqueta: "JUE", titulo: "Jueves" }),
  viernes: Object.freeze({ cron: "5", etiqueta: "VIE", titulo: "Viernes" }),
  sabado: Object.freeze({ cron: "6", etiqueta: "SAB", titulo: "Sábado" }),
  domingo: Object.freeze({ cron: "0", etiqueta: "DOM", titulo: "Domingo" }),
});

export interface GroupDayEndWindowRule {
  readonly cantidad: number;
  readonly desdeHora: number;
  readonly hastaHora: number;
}

export interface CronGroupSpec {
  readonly dias: readonly DiaSemana[];
  readonly plantilla: CronRuleSpec;
  readonly sinRepetirInicioExacto: boolean;
  readonly sinRepetirPausaExacta: boolean;
  readonly minimizarFranjas: readonly MinimizeWindowRule[];
  readonly diasConFinEntre: readonly GroupDayEndWindowRule[];
}

export interface CronDayEntry {
  readonly dia: DiaSemana;
  readonly etiqueta: string;
  readonly titulo: string;
  readonly dowCron: string;
  readonly solucion: CronSolution;
}

export interface CronGroupSolution {
  readonly kind: "cron_group_solution";
  readonly seed: number;
  readonly dias: readonly CronDayEntry[];
  readonly totalBloques: number;
  readonly totalCrons: number;
  readonly duracionTotalSemanaMinutos: number;
  readonly reglaPonderadaAplicada: boolean;
  readonly crons: readonly string[];
  readonly cronsFormateadas: string;
}

export type CompiledCronGroupFunction<TArtifact extends ArtifactName = ArtifactName> =
  CompiledPixelFunction<TArtifact, "crons_grupo", CronGroupSpec, CronGroupSolution>;

export function isCronGroupSolution(
  value: CronSolution | CronGroupSolution,
): value is CronGroupSolution {
  return "kind" in value && value.kind === "cron_group_solution";
}

function countDistinctStartTimestamps(spec: CronRuleSpec): number {
  let count = 0;
  for (const h of getValidStartHours(spec)) {
    count += getValidMinutesForStartHour(spec, h).length;
  }
  return count;
}

export function validateCronGroupSpec(
  dias: readonly DiaSemana[],
  plantilla: CronRuleSpec,
  options: {
    readonly sinRepetirInicioExacto: boolean;
    readonly sinRepetirPausaExacta: boolean;
    readonly minimizarFranjas?: readonly MinimizeWindowRule[];
    readonly diasConFinEntre?: readonly GroupDayEndWindowRule[];
    readonly rawIssues?: readonly PixelDslIssue[];
  },
): { readonly spec: CronGroupSpec | null; readonly issues: readonly PixelDslIssue[] } {
  const issues: PixelDslIssue[] = [...(options.rawIssues ?? [])];
  const minimizarFranjas = options.minimizarFranjas ?? [];
  const diasConFinEntre = options.diasConFinEntre ?? [];

  if (dias.length === 0) {
    issues.push(createIssue("EMPTY_GROUP", ["dias"]));
  }

  const seen = new Set<DiaSemana>();
  for (const dia of dias) {
    if (seen.has(dia)) {
      issues.push(createIssue("DUPLICATE_GROUP_DAY", ["dias"], { value: dia }));
    }
    seen.add(dia);
  }

  if (issues.length === 0 && options.sinRepetirInicioExacto) {
    const distinctStarts = countDistinctStartTimestamps(plantilla);
    if (dias.length > distinctStarts) {
      issues.push(
        createIssue("IMPOSSIBLE_GROUP", ["sinRepetirInicioExacto"], {
          min: dias.length,
          max: distinctStarts,
        }),
      );
    }
  }

  if (issues.length === 0 && options.sinRepetirPausaExacta && plantilla.pausaMaxHoras > 0) {
    // At least pauseChoices * minValidMinutes distinct pause starts exist
    const pauseChoices = plantilla.pausaEnMedio
      ? Math.max(0, plantilla.duracionHoras - 1)
      : plantilla.duracionHoras + 1;
    const distinctStarts = countDistinctStartTimestamps(plantilla);
    const maxDistinctPauses = distinctStarts * pauseChoices;
    if (dias.length > maxDistinctPauses) {
      issues.push(
        createIssue("IMPOSSIBLE_GROUP", ["sinRepetirPausaExacta"], {
          min: dias.length,
          max: maxDistinctPauses,
        }),
      );
    }
  }

  for (let i = 0; i < minimizarFranjas.length; i++) {
    const rule = minimizarFranjas[i]!;
    if (
      !Number.isInteger(rule.desdeHora) ||
      !Number.isInteger(rule.hastaHora) ||
      rule.desdeHora < 0 ||
      rule.desdeHora > 23 ||
      rule.hastaHora < 1 ||
      rule.hastaHora > 24 ||
      rule.desdeHora >= rule.hastaHora
    ) {
      issues.push(
        createIssue("INVALID_HOUR_RANGE", ["minimizarFranja", String(i)], {
          min: rule.desdeHora,
          max: rule.hastaHora,
        }),
      );
    }
    if (!Number.isFinite(rule.peso) || rule.peso < 0 || rule.peso > 1) {
      issues.push(
        createIssue("INVALID_WEIGHT", ["minimizarFranja", String(i), "peso"], {
          value: rule.peso,
        }),
      );
    }
    const tol = rule.toleranciaMinutos ?? 0;
    if (!Number.isInteger(tol) || tol < 0 || tol > 480) {
      issues.push(
        createIssue("INVALID_MARGIN", ["minimizarFranja", String(i), "toleranciaMinutos"], {
          value: tol,
        }),
      );
    }
  }

  let totalAssignedEndDays = 0;
  for (let i = 0; i < diasConFinEntre.length; i++) {
    const rule = diasConFinEntre[i]!;
    if (!Number.isInteger(rule.cantidad) || rule.cantidad < 1 || rule.cantidad > dias.length) {
      issues.push(
        createIssue("IMPOSSIBLE_GROUP", ["diasConFinEntre", String(i), "cantidad"], {
          min: rule.cantidad,
          max: dias.length,
        }),
      );
    } else {
      totalAssignedEndDays += rule.cantidad;
    }

    if (
      !Number.isInteger(rule.desdeHora) ||
      !Number.isInteger(rule.hastaHora) ||
      rule.desdeHora < 0 ||
      rule.desdeHora > 23 ||
      rule.hastaHora < 1 ||
      rule.hastaHora > 24 ||
      rule.desdeHora >= rule.hastaHora
    ) {
      issues.push(
        createIssue("INVALID_HOUR_RANGE", ["diasConFinEntre", String(i)], {
          min: rule.desdeHora,
          max: rule.hastaHora,
        }),
      );
    } else if (issues.length === 0) {
      const windowOverride: EndWindowOverride = {
        minMinutes: rule.desdeHora * 60,
        maxMinutes: rule.hastaHora * 60 - 1,
      };
      if (getValidStartHours(plantilla, windowOverride).length === 0) {
        issues.push(
          createIssue("IMPOSSIBLE_GROUP", ["diasConFinEntre", String(i)], {
            min: rule.cantidad,
            max: 0,
          }),
        );
      }
    }
  }

  if (issues.length === 0 && totalAssignedEndDays > dias.length) {
    issues.push(
      createIssue("IMPOSSIBLE_GROUP", ["diasConFinEntre"], {
        min: totalAssignedEndDays,
        max: dias.length,
      }),
    );
  }

  if (issues.length > 0) {
    return { spec: null, issues };
  }

  return {
    spec: Object.freeze({
      dias: Object.freeze([...dias]),
      plantilla,
      sinRepetirInicioExacto: options.sinRepetirInicioExacto,
      sinRepetirPausaExacta: options.sinRepetirPausaExacta,
      minimizarFranjas: Object.freeze(minimizarFranjas.map((r) => Object.freeze({ ...r }))),
      diasConFinEntre: Object.freeze(diasConFinEntre.map((r) => Object.freeze({ ...r }))),
    }),
    issues: [],
  };
}

export function formatWeeklyCrontab(entries: readonly CronDayEntry[]): string {
  const lines: string[] = [];
  for (const entry of entries) {
    const sol = entry.solucion;
    lines.push(
      `# ${entry.titulo.toUpperCase()} (${formatDurationHM(sol.duracionTotalMinutos)})`,
    );
    if (sol.tramos.length > 0 && sol.crons.length === sol.tramos.length * 2) {
      for (let i = 0; i < sol.tramos.length; i++) {
        const seg = sol.tramos[i]!;
        const endLabel = i === 0 ? "parada" : "fin";
        lines.push(`${seg.cronInicio}  # T${i + 1} inicio (${seg.inicioTexto})`);
        lines.push(
          `${seg.cronFin}  # T${i + 1} ${endLabel} (${seg.finTexto}, +${seg.margenMinutos}m)`,
        );
      }
    } else {
      for (const cron of sol.crons) {
        lines.push(cron);
      }
    }
  }
  return lines.join("\n");
}

export function solveCronGroupSpec(
  spec: CronGroupSpec,
  options?: ExecutionOptions,
): CronGroupSolution {
  const seed = (options?.seed ?? generateSeed()) >>> 0;
  const masterRng = createPrng(seed);

  // Roll weighted soft constraints ONCE per weekly pull so e.g. peso=0.9 means
  // ~90% of FULL weeks apply minimization across all days, and ~10% of weeks allow variation.
  const combinedMinRules: readonly MinimizeWindowRule[] = [
    ...spec.plantilla.minimizarFranjas,
    ...spec.minimizarFranjas,
  ];
  const hasWeightedRules = combinedMinRules.length > 0;
  const applyWeightedWeek =
    hasWeightedRules &&
    combinedMinRules.every((rule) => masterRng() < rule.peso);

  // Deterministically assign specific day slots for `diasConFinEntre` rules (e.g. 1 random weekday ending 19:00..19:59)
  const dayEndWindowMap = new Map<number, EndWindowOverride>();
  if (spec.diasConFinEntre.length > 0) {
    const availableIndices = spec.dias.map((_, idx) => idx);
    for (const rule of spec.diasConFinEntre) {
      const override: EndWindowOverride = {
        minMinutes: rule.desdeHora * 60,
        maxMinutes: rule.hastaHora * 60 - 1,
      };
      for (let k = 0; k < rule.cantidad && availableIndices.length > 0; k++) {
        const pickPos = pickRandomInt(masterRng, 0, availableIndices.length - 1);
        const dayIdx = availableIndices.splice(pickPos, 1)[0]!;
        dayEndWindowMap.set(dayIdx, override);
      }
    }
  }

  const usedStarts = new Set<string>();
  const usedPauses = new Set<string>();
  const entries: CronDayEntry[] = [];

  for (let dayIdx = 0; dayIdx < spec.dias.length; dayIdx++) {
    const dia = spec.dias[dayIdx]!;
    const meta = DIA_SEMANA_META[dia];
    const dayEndOverride = dayEndWindowMap.get(dayIdx);
    let chosen: CronSolution | null = null;

    // Deterministic bounded retry to satisfy group-level uniqueness constraints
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

      if (spec.sinRepetirInicioExacto && usedStarts.has(startKey)) {
        continue;
      }
      if (spec.sinRepetirPausaExacta && pauseKey && usedPauses.has(pauseKey)) {
        continue;
      }

      usedStarts.add(startKey);
      if (pauseKey) usedPauses.add(pauseKey);
      chosen = candidate;
      break;
    }

    if (!chosen) {
      throw new Error(
        `No se pudo resolver una combinación única para ${meta.titulo} con las reglas de grupo.`,
      );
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
  const duracionTotalSemanaMinutos = entries.reduce(
    (acc, e) => acc + e.solucion.duracionTotalMinutos,
    0,
  );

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

export function verifyCronGroupSolution(
  spec: CronGroupSpec,
  solution: CronGroupSolution,
): VerificationResult {
  const violations: string[] = [];

  if (solution.dias.length !== spec.dias.length) {
    violations.push(
      `Cantidad de días incorrecta: esperados ${spec.dias.length}, obtenidos ${solution.dias.length}.`,
    );
  }

  const seenStarts = new Set<string>();
  const seenPauses = new Set<string>();

  for (let i = 0; i < solution.dias.length; i++) {
    const entry = solution.dias[i]!;
    const expectedDay = spec.dias[i];
    const meta = DIA_SEMANA_META[entry.dia];

    if (expectedDay && entry.dia !== expectedDay) {
      violations.push(
        `Orden de día incorrecto en índice ${i}: esperado ${expectedDay}, recibido ${entry.dia}.`,
      );
    }

    const dayCheck = verifyCronSolution(spec.plantilla, entry.solucion, {
      dowOverride: { cron: meta.cron, label: meta.etiqueta },
    });
    if (!dayCheck.ok) {
      for (const v of dayCheck.violations) {
        violations.push(`[${meta.etiqueta}] ${v}`);
      }
    }

    const startKey = formatHour(entry.solucion.inicioHora, entry.solucion.minuto);
    if (spec.sinRepetirInicioExacto && seenStarts.has(startKey)) {
      violations.push(`Inicio repetido en grupo: ${startKey} aparece en más de un día.`);
    }
    seenStarts.add(startKey);

    const pauseKey = entry.solucion.pausaInicioTexto;
    if (spec.sinRepetirPausaExacta && pauseKey && seenPauses.has(pauseKey)) {
      violations.push(`Pausa repetida en grupo: ${pauseKey} aparece en más de un día.`);
    }
    if (pauseKey) seenPauses.add(pauseKey);
  }

  for (const rule of spec.diasConFinEntre) {
    const matchingDays = solution.dias.filter((entry) => {
      const endMin = entry.solucion.finHora * 60 + entry.solucion.finMinuto;
      return endMin >= rule.desdeHora * 60 && endMin < rule.hastaHora * 60;
    }).length;
    if (matchingDays < rule.cantidad) {
      violations.push(
        `Regla de grupo incumplida: se requerían al menos ${rule.cantidad} día(s) terminando en [${formatHour(rule.desdeHora)}..${formatHour(rule.hastaHora - 1, 59)}], obtenidos ${matchingDays}.`,
      );
    }
  }

  const expectedTotalCrons = solution.dias.reduce((acc, e) => acc + e.solucion.crons.length, 0);
  if (solution.totalCrons !== expectedTotalCrons || solution.crons.length !== expectedTotalCrons) {
    violations.push("Inconsistencia en el conteo total de crons del grupo.");
  }

  return Object.freeze({
    ok: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

export function createCompiledCronGroupFunction<TArtifact extends ArtifactName>(
  nombre: string,
  artefacto: TArtifact,
  spec: CronGroupSpec,
): CompiledCronGroupFunction<TArtifact> {
  const dayRules = describeCronSpec(spec.plantilla);
  const groupLines: string[] = [
    `Grupo: ${spec.dias.map((d) => DIA_SEMANA_META[d].etiqueta).join(", ")} (${spec.dias.length} días independientes)`,
    ...dayRules,
  ];
  if (spec.sinRepetirInicioExacto) {
    groupLines.push("Grupo: sin repetir hora:minuto de inicio entre días");
  }
  if (spec.sinRepetirPausaExacta) {
    groupLines.push("Grupo: sin repetir hora:minuto de pausa entre días");
  }
  for (const rule of spec.minimizarFranjas) {
    groupLines.push(
      `Grupo: minimizar franja ${formatHour(rule.desdeHora)}-${formatHour(rule.hastaHora)} (peso ${rule.peso})`,
    );
  }
  for (const rule of spec.diasConFinEntre) {
    groupLines.push(
      `Grupo: ${rule.cantidad} día(s) terminando entre ${formatHour(rule.desdeHora)} y ${formatHour(rule.hastaHora - 1, 59)}`,
    );
  }

  const perDaySpace = countCronSolutions(spec.plantilla);

  return Object.freeze({
    kind: "pixel_function",
    nombre,
    artefacto,
    dominio: "crons_grupo",
    spec,
    reglasLegibles: Object.freeze(groupLines),
    espacioSoluciones: perDaySpace * spec.dias.length,
    ejecutar(options?: ExecutionOptions): CronGroupSolution {
      return solveCronGroupSpec(spec, options);
    },
    verificar(output: CronGroupSolution): VerificationResult {
      return verifyCronGroupSolution(spec, output);
    },
  });
}
