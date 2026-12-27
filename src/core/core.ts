import {
  describeCronSpec,
  type CronRuleSpec,
} from "./checks.ts";
import {
  countCronSolutions,
  solveCronSpec,
  verifyCronSolution,
  type CronSolution,
  type VerificationResult,
} from "./solver.ts";

export type ArtifactName = "tragaperras";

export type DomainName = "crons" | "crons_grupo";

export interface ExecutionOptions {
  readonly seed?: number;
}

export interface CompiledPixelFunction<
  TArtifact extends ArtifactName = ArtifactName,
  TDomain extends DomainName = DomainName,
  TSpec = CronRuleSpec,
  TOutput = CronSolution,
> {
  readonly kind: "pixel_function";
  readonly nombre: string;
  readonly artefacto: TArtifact;
  readonly dominio: TDomain;
  readonly spec: Readonly<TSpec>;
  readonly reglasLegibles: readonly string[];
  readonly espacioSoluciones: number;
  ejecutar(options?: ExecutionOptions): TOutput;
  verificar(output: TOutput): VerificationResult;
}

export function createCompiledCronFunction<TArtifact extends ArtifactName>(
  nombre: string,
  artefacto: TArtifact,
  spec: CronRuleSpec,
): CompiledPixelFunction<TArtifact, "crons", CronRuleSpec, CronSolution> {
  const reglasLegibles = describeCronSpec(spec);
  const espacioSoluciones = countCronSolutions(spec);

  return Object.freeze({
    kind: "pixel_function",
    nombre,
    artefacto,
    dominio: "crons",
    spec,
    reglasLegibles,
    espacioSoluciones,
    ejecutar(options?: ExecutionOptions): CronSolution {
      return solveCronSpec(spec, options);
    },
    verificar(output: CronSolution): VerificationResult {
      return verifyCronSolution(spec, output);
    },
  });
}
