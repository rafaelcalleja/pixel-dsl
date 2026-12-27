import { runApp, type AppOptions } from "tui";
import type { ArtifactName } from "../core/core.ts";
import { createIssue, PixelDslError } from "../core/errors.ts";
import { slotMachineArtifact } from "./slot-machine/view.ts";
import type {
  ArtifactLaunchOptions,
  PixelArtifact,
  RunnableCronPixelFunction,
} from "./types.ts";

const registry = new Map<ArtifactName, PixelArtifact<ArtifactName>>([
  [slotMachineArtifact.id, slotMachineArtifact],
]);

export function registrarArtefacto<TName extends ArtifactName>(
  artifact: PixelArtifact<TName>,
): void {
  registry.set(artifact.id, artifact);
}

export function obtenerArtefacto(name: ArtifactName): PixelArtifact<ArtifactName> {
  const found = registry.get(name);
  if (!found) {
    throw new PixelDslError([createIssue("UNKNOWN_ARTIFACT", ["artefacto"], { value: name })]);
  }
  return found;
}

type OutputOfRunnable<TFn extends RunnableCronPixelFunction<ArtifactName>> =
  ReturnType<TFn["ejecutar"]>;

export function crearAppDeFuncion<
  TFn extends RunnableCronPixelFunction<ArtifactName>,
>(
  fn: TFn,
  options?: ArtifactLaunchOptions<OutputOfRunnable<TFn>>,
): AppOptions {
  const artifact = obtenerArtefacto(fn.artefacto);
  return artifact.createAppOptions(
    fn,
    options as ArtifactLaunchOptions | undefined,
  );
}

export function lanzarFuncion<
  TFn extends RunnableCronPixelFunction<ArtifactName>,
>(
  fn: TFn,
  options?: ArtifactLaunchOptions<OutputOfRunnable<TFn>>,
): ReturnType<typeof runApp> {
  let appHandle: ReturnType<typeof runApp> | null = null;
  const appOptions = crearAppDeFuncion(fn, {
    ...options,
    onQuit: () => {
      options?.onQuit?.();
      appHandle?.stop();
    },
  });
  appHandle = runApp(appOptions);
  return appHandle;
}
