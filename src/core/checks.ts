import { createIssue, type PixelDslIssue } from "./errors.ts";
import { formatHour } from "./util.ts";

export type DiasRegla = "laborales" | "fin_de_semana" | "todos";

export type MinutoRegla = "en_punto" | "media" | "aleatorio" | number;

export interface MinimizeWindowRule {
  readonly desdeHora: number;
  readonly hastaHora: number;
  readonly peso: number;
  readonly toleranciaMinutos?: number;
}

export interface CronRuleDraft {
  readonly dias?: DiasRegla;
  readonly inicioMinHora?: number;
  readonly inicioMaxHora?: number;
  readonly duracionHoras?: number;
  readonly pausaHoras?: number;
  readonly pausaMinHoras?: number;
  readonly pausaMaxHoras?: number;
  readonly pausaEnMedio?: boolean;
  readonly terminarComoProntoHora?: number;
  readonly terminarComoTardeHora?: number;
  readonly minuto?: MinutoRegla;
  readonly margenMaxMinutos?: number;
  readonly minimizarFranjas?: readonly MinimizeWindowRule[];
  readonly rawIssues?: readonly PixelDslIssue[];
}

export interface CronRuleSpec {
  readonly dias: DiasRegla;
  readonly inicioMinHora: number;
  readonly inicioMaxHora: number;
  readonly duracionHoras: number;
  readonly pausaHoras: number;
  readonly pausaMinHoras: number;
  readonly pausaMaxHoras: number;
  readonly pausaEnMedio: boolean;
  readonly terminarComoProntoHora: number | null;
  readonly terminarComoTardeHora: number;
  readonly minuto: MinutoRegla;
  readonly margenMaxMinutos: number;
  readonly minimizarFranjas: readonly MinimizeWindowRule[];
}

export const DIAS_A_CRON: Readonly<Record<DiasRegla, string>> = Object.freeze({
  laborales: "1-5",
  fin_de_semana: "0,6",
  todos: "*",
});

export const DIAS_ETIQUETA: Readonly<Record<DiasRegla, string>> = Object.freeze({
  laborales: "L-V",
  fin_de_semana: "S-D",
  todos: "L-D",
});

export function validateCronDraft(draft: CronRuleDraft): {
  readonly spec: CronRuleSpec | null;
  readonly issues: readonly PixelDslIssue[];
} {
  const issues: PixelDslIssue[] = [...(draft.rawIssues ?? [])];

  if (draft.dias === undefined) {
    issues.push(createIssue("MISSING_RULE", ["dias"], { field: "dias" }));
  }
  if (draft.inicioMinHora === undefined || draft.inicioMaxHora === undefined) {
    issues.push(createIssue("MISSING_RULE", ["inicio"], { field: "inicioEntre" }));
  }
  if (draft.duracionHoras === undefined) {
    issues.push(createIssue("MISSING_RULE", ["duracionHoras"], { field: "duracionHoras" }));
  }
  if (draft.terminarComoTardeHora === undefined) {
    issues.push(
      createIssue("MISSING_RULE", ["terminarComoTarde"], { field: "terminarComoTarde" }),
    );
  }

  const pausaMinHoras = draft.pausaMinHoras ?? draft.pausaHoras ?? 0;
  const pausaMaxHoras = draft.pausaMaxHoras ?? draft.pausaHoras ?? 0;
  const pausaHoras = pausaMinHoras;
  const pausaEnMedio = draft.pausaEnMedio ?? pausaMaxHoras > 0;
  const minuto: MinutoRegla = draft.minuto ?? "en_punto";
  const margenMaxMinutos = draft.margenMaxMinutos ?? 0;
  const minimizarFranjas = draft.minimizarFranjas ?? [];

  if (draft.inicioMinHora !== undefined && draft.inicioMaxHora !== undefined) {
    if (
      !Number.isInteger(draft.inicioMinHora) ||
      draft.inicioMinHora < 0 ||
      draft.inicioMinHora > 23 ||
      !Number.isInteger(draft.inicioMaxHora) ||
      draft.inicioMaxHora < 0 ||
      draft.inicioMaxHora > 23 ||
      draft.inicioMinHora > draft.inicioMaxHora
    ) {
      issues.push(
        createIssue("INVALID_HOUR_RANGE", ["inicio"], {
          min: draft.inicioMinHora,
          max: draft.inicioMaxHora,
        }),
      );
    }
  }

  if (
    draft.duracionHoras !== undefined &&
    (!Number.isInteger(draft.duracionHoras) ||
      draft.duracionHoras < 1 ||
      draft.duracionHoras > 24)
  ) {
    issues.push(
      createIssue("INVALID_DURATION", ["duracionHoras"], {
        value: draft.duracionHoras,
      }),
    );
  }

  if (
    !Number.isInteger(pausaMinHoras) ||
    !Number.isInteger(pausaMaxHoras) ||
    pausaMinHoras < 0 ||
    pausaMaxHoras < 0 ||
    pausaMaxHoras > 22 ||
    pausaMinHoras > pausaMaxHoras
  ) {
    issues.push(
      createIssue("INVALID_PAUSE", ["pausa"], {
        value:
          pausaMinHoras === pausaMaxHoras
            ? pausaMinHoras
            : `${pausaMinHoras}..${pausaMaxHoras}`,
      }),
    );
  } else if (
    pausaMaxHoras > 0 &&
    pausaEnMedio &&
    draft.duracionHoras !== undefined &&
    draft.duracionHoras < 2
  ) {
    issues.push(createIssue("INVALID_PAUSE", ["pausa"], { value: pausaMaxHoras }));
  }

  if (
    draft.terminarComoProntoHora !== undefined &&
    (!Number.isInteger(draft.terminarComoProntoHora) ||
      draft.terminarComoProntoHora < 0 ||
      draft.terminarComoProntoHora > 23)
  ) {
    issues.push(
      createIssue("INVALID_TIME_FORMAT", ["terminarComoPronto"], {
        value: draft.terminarComoProntoHora,
      }),
    );
  }

  if (
    draft.terminarComoProntoHora !== undefined &&
    draft.terminarComoTardeHora !== undefined &&
    Number.isInteger(draft.terminarComoProntoHora) &&
    Number.isInteger(draft.terminarComoTardeHora) &&
    draft.terminarComoProntoHora > draft.terminarComoTardeHora
  ) {
    issues.push(
      createIssue("INVALID_END_RANGE", ["terminarComoPronto"], {
        min: draft.terminarComoProntoHora,
        max: draft.terminarComoTardeHora,
      }),
    );
  }

  if (
    draft.terminarComoTardeHora !== undefined &&
    (!Number.isInteger(draft.terminarComoTardeHora) ||
      draft.terminarComoTardeHora < 0 ||
      draft.terminarComoTardeHora > 23)
  ) {
    issues.push(
      createIssue("INVALID_TIME_FORMAT", ["terminarComoTarde"], {
        value: draft.terminarComoTardeHora,
      }),
    );
  }

  if (
    typeof minuto === "number" &&
    (!Number.isInteger(minuto) || minuto < 0 || minuto > 59)
  ) {
    issues.push(createIssue("INVALID_MINUTE", ["minuto"], { value: minuto }));
  }

  if (
    !Number.isInteger(margenMaxMinutos) ||
    margenMaxMinutos < 0 ||
    margenMaxMinutos > 59
  ) {
    issues.push(
      createIssue("INVALID_MARGIN", ["margenMinutos"], { value: margenMaxMinutos }),
    );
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

  // Satisfiability check: ensure at least 1 valid (startHour, minute, margin) fits in [terminarComoPronto, terminarComoTarde].
  if (
    issues.length === 0 &&
    draft.dias !== undefined &&
    draft.inicioMinHora !== undefined &&
    draft.inicioMaxHora !== undefined &&
    draft.duracionHoras !== undefined &&
    draft.terminarComoTardeHora !== undefined
  ) {
    const minSpanSlots = draft.duracionHoras + pausaMinHoras;
    const maxSpanSlots = draft.duracionHoras + pausaMaxHoras;
    const minPossibleMinute =
      minuto === "en_punto" || minuto === "aleatorio"
        ? 0
        : minuto === "media"
          ? 30
          : minuto;
    const maxPossibleMinute =
      minuto === "en_punto"
        ? 0
        : minuto === "media"
          ? 30
          : minuto === "aleatorio"
            ? 59
            : minuto;

    // When margenMaxMinutos > 0, blocks model exact wall-clock duration (duracionHoras + pausa hours).
    // When margenMaxMinutos === 0, hourly trigger ticks span (spanSlots - 1) hours.
    const earliestEndMinutes =
      margenMaxMinutos > 0
        ? draft.inicioMinHora * 60 + minPossibleMinute + minSpanSlots * 60
        : (draft.inicioMinHora + minSpanSlots - 1) * 60 + minPossibleMinute;
    const deadlineMinutes = draft.terminarComoTardeHora * 60;
    if (earliestEndMinutes > deadlineMinutes) {
      issues.push(
        createIssue("IMPOSSIBLE_SCHEDULE", [], {
          earliestStart: draft.inicioMinHora,
          requiredMinSpan: minSpanSlots,
          latestEnd: draft.terminarComoTardeHora,
        }),
      );
    }

    if (draft.terminarComoProntoHora !== undefined) {
      const latestEndMinutes =
        margenMaxMinutos > 0
          ? draft.inicioMaxHora * 60 + maxPossibleMinute + maxSpanSlots * 60 + margenMaxMinutos
          : (draft.inicioMaxHora + maxSpanSlots - 1) * 60 + maxPossibleMinute;
      const minEndMinutes = draft.terminarComoProntoHora * 60;
      if (latestEndMinutes < minEndMinutes) {
        const lh = Math.floor(latestEndMinutes / 60);
        const lm = latestEndMinutes % 60;
        issues.push(
          createIssue("IMPOSSIBLE_MIN_END", ["terminarComoPronto"], {
            min: formatHour(draft.terminarComoProntoHora, 0),
            max: formatHour(lh, lm),
          }),
        );
      }
    }
  }

  if (issues.length > 0) {
    return { spec: null, issues };
  }

  const spec: CronRuleSpec = Object.freeze({
    dias: draft.dias!,
    inicioMinHora: draft.inicioMinHora!,
    inicioMaxHora: draft.inicioMaxHora!,
    duracionHoras: draft.duracionHoras!,
    pausaHoras,
    pausaMinHoras,
    pausaMaxHoras,
    pausaEnMedio,
    terminarComoProntoHora: draft.terminarComoProntoHora ?? null,
    terminarComoTardeHora: draft.terminarComoTardeHora!,
    minuto,
    margenMaxMinutos,
    minimizarFranjas: Object.freeze(minimizarFranjas.map((r) => Object.freeze({ ...r }))),
  });

  return { spec, issues: [] };
}

export function describeCronSpec(spec: CronRuleSpec): readonly string[] {
  const diasTexto =
    spec.dias === "laborales"
      ? "solo días laborales (L-V)"
      : spec.dias === "fin_de_semana"
        ? "solo fines de semana (S-D)"
        : "todos los días (L-D)";

  const lines: string[] = [
    `Días: ${diasTexto}`,
    `Inicio: entre ${formatHour(spec.inicioMinHora)} y ${formatHour(spec.inicioMaxHora)}`,
    `Bloque: ${spec.duracionHoras}h activas de cron`,
  ];

  if (spec.pausaMaxHoras > 0) {
    const rango =
      spec.pausaMinHoras === spec.pausaMaxHoras
        ? `${spec.pausaMinHoras}h`
        : `entre ${spec.pausaMinHoras}h y ${spec.pausaMaxHoras}h`;
    lines.push(
      `Pausa: ${rango} sin cron ${spec.pausaEnMedio ? "intermedia" : "en el bloque"}`,
    );
  } else {
    lines.push("Pausa: sin pausas");
  }

  if (spec.minuto === "aleatorio") {
    lines.push("Minuto de inicio: aleatorio (00..59)");
  } else if (spec.minuto === "media") {
    lines.push("Minuto de inicio: :30");
  } else if (typeof spec.minuto === "number") {
    lines.push(`Minuto de inicio: :${String(spec.minuto).padStart(2, "0")}`);
  }

  if (spec.margenMaxMinutos > 0) {
    lines.push(
      `Margen: ${spec.duracionHoras}h 00m a ${spec.duracionHoras}h ${String(spec.margenMaxMinutos).padStart(2, "0")}m (repartido entre 1ª parada y fin 2ª)`,
    );
  }

  for (const rule of spec.minimizarFranjas) {
    lines.push(
      `Minimizar franja ${formatHour(rule.desdeHora)}-${formatHour(rule.hastaHora)} (peso ${rule.peso})`,
    );
  }

  if (spec.terminarComoProntoHora !== null) {
    lines.push(
      `Fin mínimo: no terminar antes de las ${formatHour(spec.terminarComoProntoHora)}`,
    );
  }

  lines.push(`Tope máximo: terminar como tarde a las ${formatHour(spec.terminarComoTardeHora)}`);
  return Object.freeze(lines);
}
