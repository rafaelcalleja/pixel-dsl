import type { MinimizeWindowRule } from "../core/checks.ts";
import type { ArtifactName } from "../core/core.ts";
import {
  createIssue,
  PixelDslError,
  type PixelDslIssue,
  type SafeCompileResult,
} from "../core/errors.ts";
import {
  createCompiledCronGroupFunction,
  validateCronGroupSpec,
  type CompiledCronGroupFunction,
  type DiaSemana,
  type GroupDayEndWindowRule,
} from "../core/group.ts";
import { parseTimeHHMM, type HoraEnPunto } from "../core/util.ts";
import {
  CronFunctionBuilder,
  type AllRequiredCronRules,
  type CompiledCronFunction,
} from "./cron-builder.ts";

export type DayTemplateSource<TArtifact extends ArtifactName = ArtifactName> =
  | CompiledCronFunction<TArtifact>
  | CronFunctionBuilder<TArtifact, AllRequiredCronRules>;

export interface AgruparPorDiasConfig<TArtifact extends ArtifactName = "tragaperras"> {
  readonly nombre: string;
  readonly artefacto: TArtifact;
  readonly dias: readonly DiaSemana[];
  readonly porDia: DayTemplateSource<TArtifact>;
}

/**
 * Immutable Zod-style Fluent Combinator Builder for multi-day Cron Pixel Art Functions.
 * Composes a single-day template across a list of weekdays (`lunes`..`domingo`),
 * applying optional group-level constraints (`.sinRepetirInicioExacto()`, `.minimizarFranja(...)`).
 */
export class CronGroupBuilder<TArtifact extends ArtifactName = "tragaperras"> {
  readonly nombre: string;
  readonly artefacto: TArtifact;
  readonly dominio = "crons_grupo" as const;
  readonly _dias: readonly DiaSemana[];
  readonly _porDia: DayTemplateSource<TArtifact>;
  readonly _sinRepetirInicioExacto: boolean;
  readonly _sinRepetirPausaExacta: boolean;
  readonly _minimizarFranjas: readonly MinimizeWindowRule[];
  readonly _diasConFinEntre: readonly GroupDayEndWindowRule[];
  readonly _rawIssues: readonly PixelDslIssue[];

  constructor(
    nombre: string,
    artefacto: TArtifact,
    dias: readonly DiaSemana[],
    porDia: DayTemplateSource<TArtifact>,
    options?: {
      readonly sinRepetirInicioExacto?: boolean;
      readonly sinRepetirPausaExacta?: boolean;
      readonly minimizarFranjas?: readonly MinimizeWindowRule[];
      readonly diasConFinEntre?: readonly GroupDayEndWindowRule[];
      readonly rawIssues?: readonly PixelDslIssue[];
    },
  ) {
    this.nombre = nombre;
    this.artefacto = artefacto;
    this._dias = Object.freeze([...dias]);
    this._porDia = porDia;
    this._sinRepetirInicioExacto = options?.sinRepetirInicioExacto ?? false;
    this._sinRepetirPausaExacta = options?.sinRepetirPausaExacta ?? false;
    this._minimizarFranjas = Object.freeze([...(options?.minimizarFranjas ?? [])]);
    this._diasConFinEntre = Object.freeze([...(options?.diasConFinEntre ?? [])]);
    this._rawIssues = Object.freeze([...(options?.rawIssues ?? [])]);
  }

  private clone(
    patch: {
      readonly sinRepetirInicioExacto?: boolean;
      readonly sinRepetirPausaExacta?: boolean;
      readonly minimizarFranjas?: readonly MinimizeWindowRule[];
      readonly diasConFinEntre?: readonly GroupDayEndWindowRule[];
    },
    extraIssues: readonly PixelDslIssue[] = [],
  ): CronGroupBuilder<TArtifact> {
    return new CronGroupBuilder<TArtifact>(
      this.nombre,
      this.artefacto,
      this._dias,
      this._porDia,
      {
        sinRepetirInicioExacto:
          patch.sinRepetirInicioExacto ?? this._sinRepetirInicioExacto,
        sinRepetirPausaExacta:
          patch.sinRepetirPausaExacta ?? this._sinRepetirPausaExacta,
        minimizarFranjas: patch.minimizarFranjas ?? this._minimizarFranjas,
        diasConFinEntre: patch.diasConFinEntre ?? this._diasConFinEntre,
        rawIssues: [...this._rawIssues, ...extraIssues],
      },
    );
  }

  /** Group-level rule: no two days in the group may start at the exact same HH:MM. */
  sinRepetirInicioExacto(): CronGroupBuilder<TArtifact> {
    return this.clone({ sinRepetirInicioExacto: true });
  }

  /** Group-level rule: no two days in the group may start their pause at the exact same HH:MM. */
  sinRepetirPausaExacta(): CronGroupBuilder<TArtifact> {
    return this.clone({ sinRepetirPausaExacta: true });
  }

  /**
   * Group-level weighted soft constraint: across pulled weeks, with probability `peso` (e.g. 0.9),
   * minimizes active work time inside [desde, hasta] for all days in the group.
   */
  minimizarFranja(
    desde: HoraEnPunto,
    hasta: HoraEnPunto,
    opciones?: { readonly peso?: number; readonly toleranciaMinutos?: number },
  ): CronGroupBuilder<TArtifact> {
    const parsedFrom = parseTimeHHMM(desde);
    const parsedTo = parseTimeHHMM(hasta);
    const issues: PixelDslIssue[] = [];

    if (!parsedFrom || parsedFrom.minute !== 0) {
      issues.push(
        createIssue("INVALID_TIME_FORMAT", ["minimizarFranja", "desde"], { value: desde }),
      );
    }
    if (!parsedTo || parsedTo.minute !== 0) {
      issues.push(
        createIssue("INVALID_TIME_FORMAT", ["minimizarFranja", "hasta"], { value: hasta }),
      );
    }

    const peso = opciones?.peso ?? 0.9;
    const nextList: MinimizeWindowRule[] = [...this._minimizarFranjas];
    if (parsedFrom && parsedTo) {
      nextList.push({
        desdeHora: parsedFrom.hour,
        hastaHora: parsedTo.hour,
        peso,
        ...(opciones?.toleranciaMinutos !== undefined
          ? { toleranciaMinutos: opciones.toleranciaMinutos }
          : {}),
      });
    }

    return this.clone({ minimizarFranjas: nextList }, issues);
  }

  /**
   * Group-level constraint: requires `cantidad` randomly selected day(s) in the group
   * to end within [desde, hasta) (e.g. { cantidad: 1, desde: "19:00", hasta: "20:00" } -> 19:00..19:59).
   */
  diasConFinEntre(opciones: {
    readonly cantidad: number;
    readonly desde: HoraEnPunto;
    readonly hasta: HoraEnPunto;
  }): CronGroupBuilder<TArtifact> {
    const parsedFrom = parseTimeHHMM(opciones.desde);
    const parsedTo = parseTimeHHMM(opciones.hasta);
    const issues: PixelDslIssue[] = [];

    if (!parsedFrom || parsedFrom.minute !== 0) {
      issues.push(
        createIssue("INVALID_TIME_FORMAT", ["diasConFinEntre", "desde"], {
          value: opciones.desde,
        }),
      );
    }
    if (!parsedTo || parsedTo.minute !== 0) {
      issues.push(
        createIssue("INVALID_TIME_FORMAT", ["diasConFinEntre", "hasta"], {
          value: opciones.hasta,
        }),
      );
    }

    const nextList: GroupDayEndWindowRule[] = [...this._diasConFinEntre];
    if (parsedFrom && parsedTo) {
      nextList.push({
        cantidad: opciones.cantidad,
        desdeHora: parsedFrom.hour,
        hastaHora: parsedTo.hour,
      });
    }

    return this.clone({ diasConFinEntre: nextList }, issues);
  }

  /** Non-throwing deterministic compilation (1:1 Zod `.safeParse()`). */
  compilarSeguro(): SafeCompileResult<CompiledCronGroupFunction<TArtifact>> {
    let compiledTemplate: CompiledCronFunction<TArtifact>;

    if (this._porDia instanceof CronFunctionBuilder) {
      const tplRes = this._porDia.compilarSeguro();
      if (!tplRes.success) {
        return tplRes;
      }
      compiledTemplate = tplRes.data;
    } else {
      compiledTemplate = this._porDia;
    }

    const { spec, issues } = validateCronGroupSpec(this._dias, compiledTemplate.spec, {
      sinRepetirInicioExacto: this._sinRepetirInicioExacto,
      sinRepetirPausaExacta: this._sinRepetirPausaExacta,
      minimizarFranjas: this._minimizarFranjas,
      diasConFinEntre: this._diasConFinEntre,
      rawIssues: this._rawIssues,
    });

    if (!spec || issues.length > 0) {
      return {
        success: false,
        error: new PixelDslError(issues),
      };
    }

    return {
      success: true,
      data: createCompiledCronGroupFunction(this.nombre, this.artefacto, spec),
    };
  }

  /** Throwing deterministic compilation (1:1 Zod `.parse()`). */
  compilar(): CompiledCronGroupFunction<TArtifact> {
    const result = this.compilarSeguro();
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  }
}

/**
 * Compositional combinator (Zod `.record()` equivalent):
 * repeats a single-day cron template independently across each listed weekday.
 */
export function agruparPorDias<TArtifact extends ArtifactName>(
  config: AgruparPorDiasConfig<TArtifact>,
): CronGroupBuilder<TArtifact> {
  return new CronGroupBuilder<TArtifact>(
    config.nombre,
    config.artefacto,
    config.dias,
    config.porDia,
  );
}
