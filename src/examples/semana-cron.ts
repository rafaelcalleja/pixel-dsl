import { fileURLToPath } from "node:url";
import {
  agruparPorDias,
  definirFuncion,
  DIAS_LABORALES,
  formatDurationHM,
  formatSegmentSum,
  lanzarFuncion,
  type ArtifactDisplayMode,
  type ArtifactSize,
} from "../index.ts";

/**
 * Plantilla de 1 día reutilizable (reglas duras diarias):
 * - Inicio entre 04:00 y 06:00 con minuto aleatorio
 * - 2 bloques que suman entre 8h00m y 8h05m (margen repartido entre 1ª parada y final 2ª)
 * - Pausa intermedia variable entre 1h y 10h
 * - No terminar antes de las 17:00 ni después de las 23:00 exactas
 */
export const plantillaDiaLaboral = definirFuncion({
  nombre: "Jornada Diaria",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .minuto("aleatorio")
  .duracionHoras(8)
  .margenMinutos(5)
  .pausaEntreHoras(1, 10)
  .terminarComoPronto("17:00")
  .terminarComoTarde("23:00");

/**
 * Combinador semanal (L-V):
 * - Ejecuta la plantilla de forma independiente para Lunes (1) .. Viernes (5).
 * - Produce 5 días x 2 bloques = 10 bloques de jornada (20 crons exactas).
 * - Reglas a nivel de semana:
 *   1. Sin repetir exactamente la misma hora:minuto de inicio entre días.
 *   2. Minimizar la franja 09:00–18:00 con peso 0.9 entre semanas (~90% de semanas óptimas).
 *   3. 1 día aleatorio a la semana debe terminar en la franja 19:00–19:59.
 */
export const tragaperrasSemana = agruparPorDias({
  nombre: "Semana Laboral (L-V)",
  artefacto: "tragaperras",
  dias: DIAS_LABORALES,
  porDia: plantillaDiaLaboral,
})
  .sinRepetirInicioExacto()
  .minimizarFranja("09:00", "18:00", { peso: 0.9, toleranciaMinutos: 60 })
  .diasConFinEntre({ cantidad: 1, desde: "19:00", hasta: "20:00" })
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
    const week = tragaperrasSemana.ejecutar(
      seed !== undefined && Number.isFinite(seed) ? { seed } : undefined,
    );
    const check = tragaperrasSemana.verificar(week);

    console.log(`=== ${tragaperrasSemana.nombre} [${tragaperrasSemana.artefacto}] ===`);
    console.log(
      `Seed: ${week.seed} | ${week.dias.length} días | ${week.totalBloques} bloques | ${week.totalCrons} crons | Total: ${formatDurationHM(week.duracionTotalSemanaMinutos)} | Regla 09-18 (0.9): ${week.reglaPonderadaAplicada ? "APLICADA (semana óptima)" : "variación libre (10%)"}`,
    );
    for (const entry of week.dias) {
      const s = entry.solucion;
      const t1 = s.tramos[0]!;
      const t2 = s.tramos[1]!;
      console.log(
        `  ${entry.etiqueta} (dow=${entry.dowCron}) | ${formatSegmentSum(s).padEnd(21)} | pausa ${String(s.pausaDuracionHoras).padStart(2)}h | 09-18: ${formatDurationHM(s.solapamientoEvitadoMinutos).padEnd(5)} | T1 ${t1.inicioTexto}->${t1.finTexto} (+${t1.margenMinutos}m) | T2 ${t2.inicioTexto}->${t2.finTexto} (+${t2.margenMinutos}m)`,
      );
    }
    console.log("\n--- Crontab semanal ---");
    console.log(week.cronsFormateadas);
    console.log(`\nVerificado: ${check.ok ? "OK" : `ERROR (${check.violations.join("; ")})`}`);
  } else {
    const tamano = parseSizeArg(process.argv);
    const duracionTiradaMs = parseDurationArg(process.argv);
    const modo: ArtifactDisplayMode = process.argv.includes("--inline")
      ? "inline"
      : "fullscreen";

    lanzarFuncion(tragaperrasSemana, {
      modo,
      ...(tamano ? { tamano } : {}),
      ...(duracionTiradaMs !== undefined ? { duracionTiradaMs } : {}),
    });
  }
}
