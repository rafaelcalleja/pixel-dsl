import {
  validateCronDraft,
  type CronRuleDraft,
  type CronRuleSpec,
  type DiasRegla,
  type MinimizeWindowRule,
  type MinutoRegla,
} from "../core/checks.ts";
import {
  createCompiledCronFunction,
  type ArtifactName,
  type CompiledPixelFunction,
} from "../core/core.ts";
import {
  createIssue,
  PixelDslError,
  type PixelDslIssue,
  type SafeCompileResult,
} from "../core/errors.ts";
import type { CronSolution } from "../core/solver.ts";
import { parseTimeHHMM, type HoraEnPunto } from "../core/util.ts";

export type RequiredCronRuleKey = "dias" | "inicio" | "duracion" | "tope";

export type AllRequiredCronRules = "dias" | "inicio" | "duracion" | "tope";

export interface PausaSinCronOptions {
  readonly horas: number;
  readonly enMedio?: boolean;
}

export type CompiledCronFunction<TArtifact extends ArtifactName = ArtifactName> =
  CompiledPixelFunction<TArtifact, "crons", CronRuleSpec, CronSolution>;

/**
 * Immutable Fluent API builder for Cron Pixel Art Functions.
 * Models Zod's chainable schema builder pattern:
 * - Every method returns a brand-new immutable builder.
 * - Tracks required taxonomy clauses at the type level (TDefined).
 * - `.compilar()` guarantees required clauses at compile time + full deterministic checks at runtime.
 * - `.compilarSeguro()` mirrors Zod's `.safeParse()` for non-throwing validation.
 */
export class CronFunctionBuilder<
  TArtifact extends ArtifactName = "tragaperras",
  TDefined extends RequiredCronRuleKey = never,
> {
  declare readonly _defined: (required: TDefined) => void;
  readonly nombre: string;
  readonly artefacto: TArtifact;
  readonly dominio = "crons" as const;
  readonly _draft: Readonly<CronRuleDraft>;

  constructor(nombre: string, artefacto: TArtifact, draft: CronRuleDraft = {}) {
    this.nombre = nombre;
    this.artefacto = artefacto;
    this._draft = Object.freeze({
      ...draft,
      rawIssues: Object.freeze([...(draft.rawIssues ?? [])]),
    });
  }

  private clone<TNext extends RequiredCronRuleKey>(
    patch: Partial<CronRuleDraft>,
    extraIssues: readonly PixelDslIssue[] = [],
  ): CronFunctionBuilder<TArtifact, TDefined | TNext> {
    const mergedIssues = [...(this._draft.rawIssues ?? []), ...extraIssues];
    return new CronFunctionBuilder<TArtifact, TDefined | TNext>(this.nombre, this.artefacto, {
      ...this._draft,
      ...patch,
      rawIssues: mergedIssues,
    });
  }

  dias(regla: DiasRegla): CronFunctionBuilder<TArtifact, TDefined | "dias"> {
    return this.clone<"dias">({ dias: regla });
  }

  inicioEntre(
    desde: HoraEnPunto,
    hasta: HoraEnPunto,
  ): CronFunctionBuilder<TArtifact, TDefined | "inicio"> {
    const parsedFrom = parseTimeHHMM(desde);
    const parsedTo = parseTimeHHMM(hasta);
    const issues: PixelDslIssue[] = [];

    if (!parsedFrom || parsedFrom.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["inicio", "desde"], { value: desde }));
    }
    if (!parsedTo || parsedTo.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["inicio", "hasta"], { value: hasta }));
    }

    return this.clone<"inicio">(
      {
        ...(parsedFrom ? { inicioMinHora: parsedFrom.hour } : {}),
        ...(parsedTo ? { inicioMaxHora: parsedTo.hour } : {}),
      },
      issues,
    );
  }

  duracionHoras(horas: number): CronFunctionBuilder<TArtifact, TDefined | "duracion"> {
    return this.clone<"duracion">({ duracionHoras: horas });
  }

  pausaSinCron(opciones: PausaSinCronOptions): CronFunctionBuilder<TArtifact, TDefined> {
    return this.clone<never>({
      pausaHoras: opciones.horas,
      pausaMinHoras: opciones.horas,
      pausaMaxHoras: opciones.horas,
      pausaEnMedio: opciones.enMedio ?? true,
    });
  }

  /**
   * Allows a variable pause duration between `minHoras` and `maxHoras` (inclusive),
   * automatically selecting values that satisfy both `terminarComoPronto` and `terminarComoTarde`.
   */
  pausaEntreHoras(
    minHoras: number,
    maxHoras: number,
    opciones?: { readonly enMedio?: boolean },
  ): CronFunctionBuilder<TArtifact, TDefined> {
    return this.clone<never>({
      pausaHoras: minHoras,
      pausaMinHoras: minHoras,
      pausaMaxHoras: maxHoras,
      pausaEnMedio: opciones?.enMedio ?? true,
    });
  }

  terminarComoPronto(hora: HoraEnPunto): CronFunctionBuilder<TArtifact, TDefined> {
    const parsed = parseTimeHHMM(hora);
    const issues: PixelDslIssue[] = [];
    if (!parsed || parsed.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["terminarComoPronto"], { value: hora }));
    }
    return this.clone<never>(
      {
        ...(parsed ? { terminarComoProntoHora: parsed.hour } : {}),
      },
      issues,
    );
  }

  terminarComoTarde(hora: HoraEnPunto): CronFunctionBuilder<TArtifact, TDefined | "tope"> {
    const parsed = parseTimeHHMM(hora);
    const issues: PixelDslIssue[] = [];
    if (!parsed || parsed.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["terminarComoTarde"], { value: hora }));
    }
    return this.clone<"tope">(
      {
        ...(parsed ? { terminarComoTardeHora: parsed.hour } : {}),
      },
      issues,
    );
  }

  minuto(regla: MinutoRegla): CronFunctionBuilder<TArtifact, TDefined> {
    return this.clone<never>({ minuto: regla });
  }

  /**
   * Adds a random duration margin [0..maxMinutos] (e.g. 8h 00m .. 8h 05m) distributed
   * randomly between the end of the first block (start of pause) and the end of the second block.
   */
  margenMinutos(maxMinutos: number): CronFunctionBuilder<TArtifact, TDefined> {
    return this.clone<never>({ margenMaxMinutos: maxMinutos });
  }

  /**
   * Soft/weighted constraint: minimizes active work time inside [desde, hasta]
   * with probability `peso` in [0, 1] (default 0.9 -> ~90% of pulls minimize overlap,
   * ~10% remain unconstrained across the valid space).
   */
  minimizarFranja(
    desde: HoraEnPunto,
    hasta: HoraEnPunto,
    opciones?: { readonly peso?: number; readonly toleranciaMinutos?: number },
  ): CronFunctionBuilder<TArtifact, TDefined> {
    const parsedFrom = parseTimeHHMM(desde);
    const parsedTo = parseTimeHHMM(hasta);
    const issues: PixelDslIssue[] = [];

    if (!parsedFrom || parsedFrom.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["minimizarFranja", "desde"], { value: desde }));
    }
    if (!parsedTo || parsedTo.minute !== 0) {
      issues.push(createIssue("INVALID_TIME_FORMAT", ["minimizarFranja", "hasta"], { value: hasta }));
    }

    const peso = opciones?.peso ?? 0.9;
    const nextList: MinimizeWindowRule[] = [...(this._draft.minimizarFranjas ?? [])];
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

    return this.clone<never>({ minimizarFranjas: nextList }, issues);
  }

  /**
   * Non-throwing deterministic compilation (1:1 Zod `.safeParse()`).
   */
  compilarSeguro(): SafeCompileResult<CompiledCronFunction<TArtifact>> {
    const { spec, issues } = validateCronDraft(this._draft);
    if (!spec || issues.length > 0) {
      return {
        success: false,
        error: new PixelDslError(issues),
      };
    }

    return {
      success: true,
      data: createCompiledCronFunction(this.nombre, this.artefacto, spec),
    };
  }

  /**
   * Throwing deterministic compilation (1:1 Zod `.parse()`).
   * Compile-time guarded: TypeScript requires all mandatory rules (`dias`, `inicio`, `duracion`, `tope`).
   */
  compilar(
    this: CronFunctionBuilder<TArtifact, AllRequiredCronRules>,
  ): CompiledCronFunction<TArtifact> {
    const result = this.compilarSeguro();
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  }
}
