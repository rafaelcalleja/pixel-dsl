import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  definirFuncion,
  exportarFuncion,
  extractCronEvents,
  formatEventsAsTsv,
  type ExportablePixelFunction,
} from "../../index.ts";
import { tragaperrasSemana } from "../../examples/semana-cron.ts";

const singleClassic = definirFuncion({
  nombre: "Jornada Clásica Parity",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .minuto("media")
  .duracionHoras(8)
  .pausaSinCron({ horas: 1 })
  .terminarComoTarde("23:00")
  .compilar();

const singleMargin = definirFuncion({
  nombre: "Jornada Margen Parity",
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

const PARITY_SEEDS = [1, 7, 42, 100, 314, 999, 20261227, 4294967295] as const;

const PARITY_CASES: readonly {
  readonly id: string;
  readonly fn: ExportablePixelFunction;
}[] = [
  { id: "single-classic", fn: singleClassic },
  { id: "single-margin", fn: singleMargin },
  { id: "weekly-group", fn: tragaperrasSemana },
];

/**
 * Cross-target conformance & parity suite:
 * Compiles and executes the exported standalone JS and ISO C99 artifacts
 * (strict `gcc -std=c99 -Wall -Wextra -Werror -O2`) and asserts 100% bit-for-bit
 * parity against the TypeScript reference implementation across seeds & formats.
 */
describe("export codegen parity: TypeScript === exported JS === compiled C99 binary", () => {
  const workDir = mkdtempSync(join(tmpdir(), "pixel-dsl-codegen-parity-"));

  after(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  for (const tc of PARITY_CASES) {
    it(`achieves 100% bit-for-bit parity (cron, tsv, json) across seeds for ${tc.id}`, async () => {
      const jsExport = exportarFuncion(tc.fn, {
        estrategia: "js",
        nombreArchivo: `${tc.id}.mjs`,
      });
      const c99Export = exportarFuncion(tc.fn, {
        estrategia: "c99",
        nombreArchivo: `${tc.id}.c`,
        nombreBinario: tc.id,
      });

      const jsPath = join(workDir, jsExport.archivos[0]!.ruta);
      const cPath = join(workDir, c99Export.archivos[0]!.ruta);
      const binPath = join(workDir, `${tc.id}.bin`);

      writeFileSync(jsPath, jsExport.archivos[0]!.contenido, "utf8");
      writeFileSync(cPath, c99Export.archivos[0]!.contenido, "utf8");

      // Compile generated C99 with strict zero-warnings flags
      execFileSync(
        "gcc",
        ["-std=c99", "-Wall", "-Wextra", "-Werror", "-O2", "-o", binPath, cPath],
        { encoding: "utf8" },
      );

      // Import generated standalone JS module
      const jsMod = (await import(pathToFileURL(jsPath).href)) as {
        ejecutar: (opts?: { seed?: number }) => unknown;
        verificar: (out: unknown) => { ok: boolean; violations: readonly string[] };
        formatear: (out: unknown, formato?: "cron" | "tsv" | "json") => string;
      };

      const marginMode =
        tc.fn.dominio === "crons_grupo"
          ? tc.fn.spec.plantilla.margenMaxMinutos > 0
          : tc.fn.spec.margenMaxMinutos > 0;

      for (const seed of PARITY_SEEDS) {
        const tsOut = tc.fn.ejecutar({ seed });
        const tsCheck = tc.fn.verificar(tsOut as never);
        assert.equal(tsCheck.ok, true);

        const tsCronText =
          (tc.fn.dominio === "crons_grupo"
            ? (tsOut as { cronsFormateadas: string }).cronsFormateadas
            : tsOut.crons.join("\n")) + "\n";
        const tsEvents = extractCronEvents(tsOut, marginMode);
        const tsTsvText = formatEventsAsTsv(seed, true, tsEvents);

        // 1) JS exported module parity
        const jsOut = jsMod.ejecutar({ seed });
        assert.deepEqual(jsOut, tsOut);
        assert.equal(jsMod.verificar(jsOut).ok, true);
        assert.equal(jsMod.formatear(jsOut, "cron"), tsCronText);
        assert.equal(jsMod.formatear(jsOut, "tsv"), tsTsvText);

        // 2) C99 compiled binary parity (cron, tsv, json)
        const cCronText = execFileSync(binPath, [`--seed=${seed}`, "--format=cron"], {
          encoding: "utf8",
        });
        assert.equal(cCronText, tsCronText, `C99 cron mismatch for ${tc.id} seed=${seed}`);

        const cTsvText = execFileSync(binPath, [`--seed=${seed}`, "--format=tsv"], {
          encoding: "utf8",
        });
        assert.equal(cTsvText, tsTsvText, `C99 tsv mismatch for ${tc.id} seed=${seed}`);

        const cJsonText = execFileSync(binPath, [`--seed=${seed}`, "--format=json"], {
          encoding: "utf8",
        });
        const cJson = JSON.parse(cJsonText) as {
          schemaVersion: number;
          nombre: string;
          dominio: string;
          seed: number;
          verified: boolean;
          crons: string[];
          eventos: typeof tsEvents;
        };
        assert.equal(cJson.schemaVersion, 1);
        assert.equal(cJson.nombre, tc.fn.nombre);
        assert.equal(cJson.dominio, tc.fn.dominio);
        assert.equal(cJson.seed, seed);
        assert.equal(cJson.verified, true);
        assert.deepEqual(cJson.crons, [...tsOut.crons]);
        assert.deepEqual(cJson.eventos, [...tsEvents]);
      }

      // 3) C99 binary also runs cleanly without --seed (entropy mode)
      const autoTsv = execFileSync(binPath, ["--format=tsv"], { encoding: "utf8" });
      assert.match(autoTsv, /^# seed=\d+ verified=ok\n/);
    });
  }

  it("compiled C99 binary rejects invalid CLI arguments with non-zero exit code", () => {
    const c99Export = exportarFuncion(tragaperrasSemana, {
      estrategia: "c99",
      nombreArchivo: "cli-check.c",
      nombreBinario: "semana-cron",
    });
    const cPath = join(workDir, "cli-check.c");
    const binPath = join(workDir, "cli-check.bin");
    writeFileSync(cPath, c99Export.archivos[0]!.contenido, "utf8");
    execFileSync(
      "gcc",
      ["-std=c99", "-Wall", "-Wextra", "-Werror", "-O2", "-o", binPath, cPath],
      { encoding: "utf8" },
    );

    assert.throws(() => execFileSync(binPath, ["--seed=abc"], { stdio: "pipe" }));
    assert.throws(() => execFileSync(binPath, ["--format=yaml"], { stdio: "pipe" }));
    assert.throws(() => execFileSync(binPath, ["--unknown"], { stdio: "pipe" }));
  });
});
