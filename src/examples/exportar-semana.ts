import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXPORT_STRATEGIES,
  exportarFuncion,
  type BuiltinExportStrategy,
} from "../index.ts";
import { tragaperrasSemana } from "./semana-cron.ts";

function parseStrategy(argv: readonly string[]): BuiltinExportStrategy {
  const arg = argv.find((a) => a.startsWith("--estrategia="));
  const raw = arg ? arg.slice("--estrategia=".length).trim() : EXPORT_STRATEGIES.c99;
  const values: readonly string[] = Object.values(EXPORT_STRATEGIES);
  if (!values.includes(raw)) {
    throw new Error(`Estrategia desconocida "${raw}". Usa una de: ${values.join(", ")}`);
  }
  return raw as BuiltinExportStrategy;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const estrategia = parseStrategy(process.argv);
  const outArg = process.argv.find((a) => a.startsWith("--out="));
  const nameArg = process.argv.find((a) => a.startsWith("--name="));
  const seedArg = process.argv.find((a) => a.startsWith("--seed="));

  const nombreArchivo = nameArg ? nameArg.slice("--name=".length) : undefined;
  const seed = seedArg ? Number(seedArg.slice("--seed=".length)) : undefined;

  const result =
    estrategia === "crontab"
      ? exportarFuncion(tragaperrasSemana, {
          estrategia: "crontab",
          ...(seed !== undefined && Number.isFinite(seed) ? { seed } : {}),
          ...(nombreArchivo ? { nombreArchivo } : {}),
        })
      : estrategia === "c99"
        ? exportarFuncion(tragaperrasSemana, {
            estrategia: "c99",
            ...(nombreArchivo ? { nombreArchivo } : {}),
            nombreBinario: "semana-cron",
          })
        : exportarFuncion(tragaperrasSemana, {
            estrategia,
            ...(nombreArchivo ? { nombreArchivo } : {}),
          });

  if (outArg) {
    const outDir = resolve(outArg.slice("--out=".length));
    for (const file of result.archivos) {
      const targetPath = join(outDir, file.ruta);
      mkdirSync(dirname(targetPath), { recursive: true });
      writeFileSync(targetPath, file.contenido, {
        encoding: "utf8",
        mode: file.ejecutable ? 0o755 : 0o644,
      });
      console.log(`Exportado [${result.estrategia}]: ${targetPath}`);
    }
  } else {
    for (const file of result.archivos) {
      process.stdout.write(file.contenido);
    }
  }
}
