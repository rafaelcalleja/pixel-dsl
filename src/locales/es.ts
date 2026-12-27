export type IssueCode =
  | "INVALID_TIME_FORMAT"
  | "INVALID_HOUR_RANGE"
  | "INVALID_END_RANGE"
  | "INVALID_DURATION"
  | "INVALID_PAUSE"
  | "INVALID_MINUTE"
  | "INVALID_MARGIN"
  | "INVALID_WEIGHT"
  | "MISSING_RULE"
  | "IMPOSSIBLE_SCHEDULE"
  | "IMPOSSIBLE_MIN_END"
  | "EMPTY_GROUP"
  | "DUPLICATE_GROUP_DAY"
  | "IMPOSSIBLE_GROUP"
  | "UNKNOWN_ARTIFACT"
  | "UNKNOWN_EXPORTER"
  | "INVALID_EXPORTER"
  | "INVALID_IR"
  | "UNSUPPORTED_EXPORT_FEATURE";

export interface IssueTemplateContext {
  readonly min?: number | string;
  readonly max?: number | string;
  readonly value?: number | string;
  readonly field?: string;
  readonly requiredMinSpan?: number;
  readonly latestEnd?: number;
  readonly earliestStart?: number;
}

export const esLocale: Readonly<
  Record<IssueCode, (ctx: IssueTemplateContext) => string>
> = Object.freeze({
  INVALID_TIME_FORMAT: (ctx) =>
    `Formato de hora inválido (${String(ctx.value)}). Usa "HH:MM" entre 00:00 y 23:59.`,
  INVALID_HOUR_RANGE: (ctx) =>
    `Rango de horas inválido: inicio mínimo (${String(ctx.min)}) no puede ser mayor que inicio máximo (${String(ctx.max)}).`,
  INVALID_END_RANGE: (ctx) =>
    `Rango de fin inválido: terminar como pronto (${String(ctx.min)}:00) no puede ser mayor que terminar como tarde (${String(ctx.max)}:00).`,
  INVALID_DURATION: (ctx) =>
    `Duración inválida (${String(ctx.value)}). Debe ser un número entero entre 1 y 24 horas.`,
  INVALID_PAUSE: (ctx) =>
    `Pausa inválida (${String(ctx.value)}). Debe ser un entero >= 0 y compatible con la duración (para pausa intermedia se requieren al menos 2 horas de cron).`,
  INVALID_MINUTE: (ctx) =>
    `Minuto inválido (${String(ctx.value)}). Debe ser un entero entre 0 y 59.`,
  INVALID_MARGIN: (ctx) =>
    `Margen de minutos inválido (${String(ctx.value)}). Debe ser un entero entre 0 y 59.`,
  INVALID_WEIGHT: (ctx) =>
    `Peso inválido (${String(ctx.value)}). Debe ser un número entre 0 y 1 (ej. 0.9).`,
  MISSING_RULE: (ctx) =>
    `Falta definir la regla obligatoria "${String(ctx.field)}" antes de compilar.`,
  IMPOSSIBLE_SCHEDULE: (ctx) =>
    `Reglas imposibles de satisfacer: empezando como pronto a las ${String(ctx.earliestStart)}:00 se necesitan ${String(ctx.requiredMinSpan)}h de ventana (cron + pausa), lo que supera el tope de las ${String(ctx.latestEnd)}:00.`,
  IMPOSSIBLE_MIN_END: (ctx) =>
    `Reglas imposibles de satisfacer: incluso empezando lo más tarde posible, el fin máximo alcanzable es ${String(ctx.max)}, que es anterior al mínimo exigido de ${String(ctx.min)}.`,
  EMPTY_GROUP: () =>
    `El grupo debe incluir al menos 1 día antes de compilar.`,
  DUPLICATE_GROUP_DAY: (ctx) =>
    `Día duplicado en el grupo: "${String(ctx.value)}". Cada día solo puede aparecer una vez.`,
  IMPOSSIBLE_GROUP: (ctx) =>
    `Regla de grupo imposible de satisfacer: se piden ${String(ctx.min)} valores distintos pero la plantilla solo ofrece ${String(ctx.max)}.`,
  UNKNOWN_ARTIFACT: (ctx) =>
    `Artefacto pixel art desconocido: "${String(ctx.value)}".`,
  UNKNOWN_EXPORTER: (ctx) =>
    `Estrategia de exportación desconocida: "${String(ctx.value)}".`,
  INVALID_EXPORTER: (ctx) =>
    `Exportador inválido en "${String(ctx.field)}": ${String(ctx.value)}.`,
  INVALID_IR: (ctx) =>
    `Documento IR inválido: ${String(ctx.value)}.`,
  UNSUPPORTED_EXPORT_FEATURE: (ctx) =>
    `Característica no soportada por el exportador "${String(ctx.field)}": ${String(ctx.value)}.`,
});
