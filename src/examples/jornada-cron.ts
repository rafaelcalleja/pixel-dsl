import { fileURLToPath } from "node:url";
import {
  definirFuncion,
  formatDurationHM,
  formatScheduleTimeline,
  formatSegmentSum,
  lanzarFuncion,
  type ArtifactDisplayMode,
  type ArtifactSize,
} from "../index.ts";

/**
 * Ejemplo principal del framework Art-Driven DSL:
 * - Artefacto pixel art: tragaperras
 * - Reglas compiladas determinísticamente:
 *   1. Solo días laborales (L-V -> 1-5)
 *   2. Inicio entre las 04:00 y las 06:00 con minuto aleatorio (00..59)
 *   3. 2 bloques de trabajo que suman entre 8h 00m y 8h 05m
 *   4. Margen aleatorio [0..5m] repartido entre el inicio de la 1ª parada y el final de la 2ª
 *   5. Pausa intermedia sin cron entre 1h y 10h
 *   6. Regla ponderada (peso 0.9): reducir al mínimo las horas activas entre 09:00 y 18:00
 *   7. No terminar antes de las 17:00 ni después de las 23:00 exactas
 */
export const tragaperrasJornada = definirFuncion({
  nombre: "Generador de Jornada Laboral",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .minuto("aleatorio")
  .duracionHoras(8)
  .margenMinutos(5)
  .pausaEntreHoras(1, 10)
  .minimizarFranja("09:00", "18:00", { peso: 0.9, toleranciaMinutos: 60 })
  .terminarComoPronto("17:00")
  .terminarComoTarde("23:00")
  .compilar();

function parseSizeArg(argv: readonly string[]): ArtifactSize | undefined {
  const arg = argv.find((a) => a.startsWith("--size="));
  if (!arg) return undefined;
  const val = arg.slice("--size=".length).trim().toLowerCase();
  if (val === "cuarto" || val === "mediano" || val === "full") {
    return val;
  }
  const match = /^(\d+)x(\d+)$/.exec(val);
  if (match) {
    return { columns: Number(match[1]), rows: Number(match[2]) };
  }
  return undefined;
}

function parseDurationArg(argv: readonly string[]): number | undefined {
  const arg = argv.find((a) => a.startsWith("--duration="));
  if (!arg) return undefined;
  const ms = Number(arg.slice("--duration=".length));
  return Number.isFinite(ms) && ms > 0 ? ms : undefined;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  if (process.argv.includes("--once")) {
    const seedArg = process.argv.find((a) => a.startsWith("--seed="));
    const seed = seedArg ? Number(seedArg.slice("--seed=".length)) : undefined;
    const solution = tragaperrasJornada.ejecutar(
      seed !== undefined && Number.isFinite(seed) ? { seed } : undefined,
    );
    const check = tragaperrasJornada.verificar(solution);

    console.log(`=== ${tragaperrasJornada.nombre} [${tragaperrasJornada.artefacto}] ===`);
    console.log(`Seed: ${solution.seed}`);
    console.log(`Rodillos: [ ${solution.rodillos.join(" | ")} ]`);
    console.log(
      `Suma: ${formatSegmentSum(solution)}  (margen +${solution.margenTotalMinutos}m -> +${solution.margenPrimeraParadaMinutos}m 1ª parada, +${solution.margenFinalSegundaMinutos}m fin 2ª)`,
    );
    if (solution.pausaInicioTexto && solution.pausaFinTexto) {
      console.log(
        `Pausa: ${solution.pausaInicioTexto} -> ${solution.pausaFinTexto} (${solution.pausaDuracionHoras}h) | 09-18 activo: ${formatDurationHM(solution.solapamientoEvitadoMinutos)} (${solution.reglaPonderadaAplicada ? "peso 0.9 aplicado" : "variación libre 10%"})`,
      );
    }
    console.log(`Timeline: ${formatScheduleTimeline(solution)}`);
    console.log(`Tramos y crons (${solution.crons.length} crons):`);
    for (let i = 0; i < solution.tramos.length; i++) {
      const seg = solution.tramos[i]!;
      const labelFin = i === 0 ? "parada" : "fin   ";
      console.log(
        `  Tramo ${i + 1} (${seg.inicioTexto} -> ${seg.finTexto}, ${formatDurationHM(seg.duracionMinutos)}, +${seg.margenMinutos}m): inicio "${seg.cronInicio}" | ${labelFin} "${seg.cronFin}"`,
      );
    }
    console.log(`Verificado: ${check.ok ? "OK" : `ERROR (${check.violations.join("; ")})`}`);
  } else {
    const tamano = parseSizeArg(process.argv);
    const duracionTiradaMs = parseDurationArg(process.argv);
    const modo: ArtifactDisplayMode = process.argv.includes("--inline")
      ? "inline"
      : "fullscreen";

    lanzarFuncion(tragaperrasJornada, {
      modo,
      ...(tamano ? { tamano } : {}),
      ...(duracionTiradaMs !== undefined ? { duracionTiradaMs } : {}),
    });
  }
}
