import type { AppOptions } from "tui";
import type { ArtifactName, CompiledPixelFunction } from "../core/core.ts";
import type { CronRuleSpec } from "../core/checks.ts";
import type { CronGroupSolution, CronGroupSpec } from "../core/group.ts";
import type { CronSolution } from "../core/solver.ts";

export type ArtifactSizePreset = "cuarto" | "mediano" | "full";

export interface ArtifactCustomSize {
  readonly columns: number;
  readonly rows: number;
}

export type ArtifactSize = ArtifactSizePreset | ArtifactCustomSize;

export type ArtifactDisplayMode = "fullscreen" | "inline";

export type CronArtifactOutput = CronSolution | CronGroupSolution;

export type RunnableCronPixelFunction<TName extends ArtifactName = ArtifactName> =
  | CompiledPixelFunction<TName, "crons", CronRuleSpec, CronSolution>
  | CompiledPixelFunction<TName, "crons_grupo", CronGroupSpec, CronGroupSolution>;

export interface ArtifactLaunchOptions<TOutput = CronArtifactOutput> {
  /** Optional deterministic seed sequence (useful for reproducible demos and tests). */
  readonly seeds?: readonly number[];
  /** Total spin duration in milliseconds (default: 3000 ms for 3s suspense). */
  readonly duracionTiradaMs?: number;
  /** Viewport size: "cuarto" (~1/4 screen), "mediano", "full" (default), or custom { columns, rows }. */
  readonly tamano?: ArtifactSize;
  /** "fullscreen" uses alternate screen; "inline" renders right below the terminal prompt. */
  readonly modo?: ArtifactDisplayMode;
  /** Optional callback fired when a spin/execution settles on a result. */
  readonly onResult?: (output: TOutput) => void;
  /** Optional callback to stop the app (wired automatically by `runApp`). */
  readonly onQuit?: () => void;
}

export interface PixelArtifact<TName extends ArtifactName = ArtifactName> {
  readonly id: TName;
  readonly titulo: string;
  createAppOptions(
    fn: RunnableCronPixelFunction<TName>,
    options?: ArtifactLaunchOptions,
  ): AppOptions;
}
