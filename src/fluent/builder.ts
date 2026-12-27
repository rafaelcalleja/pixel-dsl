import type { ArtifactName, DomainName } from "../core/core.ts";
import { CronFunctionBuilder } from "./cron-builder.ts";

export interface DefinirFuncionConfig<
  TArtifact extends ArtifactName = "tragaperras",
  TDomain extends DomainName = "crons",
> {
  readonly nombre: string;
  readonly artefacto: TArtifact;
  readonly salida: TDomain;
}

/**
 * Main Fluent DSL entry point.
 * Selecting `artefacto` and `salida` yields a strongly-typed taxonomy builder.
 */
export function definirFuncion<TArtifact extends ArtifactName>(
  config: DefinirFuncionConfig<TArtifact, "crons">,
): CronFunctionBuilder<TArtifact, never> {
  return new CronFunctionBuilder<TArtifact, never>(config.nombre, config.artefacto);
}
