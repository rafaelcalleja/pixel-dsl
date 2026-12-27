import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  definirFuncion,
  EXPORT_SCHEMA_VERSION,
  exportarFuncion,
  listarExportadores,
  type BuiltinExportStrategy,
  type ExportablePixelFunction,
} from "../../index.ts";
import { tragaperrasSemana } from "../../examples/semana-cron.ts";

const singleClassicFn = definirFuncion({
  nombre: "Jornada Clásica",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .duracionHoras(8)
  .pausaSinCron({ horas: 1 })
  .terminarComoTarde("23:00")
  .compilar();

const singleMarginFn = definirFuncion({
  nombre: "Jornada Margen",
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
  .terminarComoTarde("23:00")
  .compilar();

const FIXTURES: readonly { readonly label: string; readonly fn: ExportablePixelFunction }[] = [
  { label: "single-day classic (crons)", fn: singleClassicFn },
  { label: "single-day margin (crons)", fn: singleMarginFn },
  { label: "weekly group (crons_grupo)", fn: tragaperrasSemana },
];

/**
 * Universal contract suite over ALL registered built-in exporters
 * (modeled directly after `style-dictionary/__tests__/formats/all.test.js`).
 */
describe("export formats: universal contract across ALL built-in strategies", () => {
  for (const strategy of listarExportadores() as readonly BuiltinExportStrategy[]) {
    describe(`strategy "${strategy}"`, () => {
      for (const fixture of FIXTURES) {
        it(`emits frozen, deterministic, non-empty relative files for ${fixture.label}`, () => {
          const first = exportarFuncion(fixture.fn, { estrategia: strategy });
          const second = exportarFuncion(fixture.fn, { estrategia: strategy });

          assert.equal(first.kind, "pixel_export");
          assert.equal(first.estrategia, strategy);
          assert.equal(first.schemaVersion, EXPORT_SCHEMA_VERSION);
          assert.equal(first.nombre, fixture.fn.nombre);
          assert.equal(first.dominio, fixture.fn.dominio);

          // Strict immutability
          assert.equal(Object.isFrozen(first), true);
          assert.equal(Object.isFrozen(first.archivos), true);
          assert.ok(first.archivos.length >= 1);

          for (const file of first.archivos) {
            assert.equal(Object.isFrozen(file), true);
            assert.equal(typeof file.ruta, "string");
            assert.ok(file.ruta.length > 0);
            assert.equal(file.ruta.startsWith("/"), false);
            assert.equal(file.ruta.includes(".."), false);
            assert.equal(typeof file.contenido, "string");
            assert.ok(file.contenido.trim().length > 0);
            assert.equal(file.contenido.endsWith("\n"), true);
          }

          // Strict byte-for-byte determinism (no hidden timestamps)
          assert.deepEqual(first, second);
        });
      }

      it("respects custom nombreArchivo and cabecera=false options", () => {
        const res = exportarFuncion(singleClassicFn, {
          estrategia: strategy,
          nombreArchivo: `custom/out-${strategy}.txt`,
          cabecera: false,
        });
        assert.equal(res.archivos[0]?.ruta, `custom/out-${strategy}.txt`);
        assert.equal(
          res.archivos[0]?.contenido.includes("Generado por pixel-dsl"),
          false,
        );
      });
    });
  }
});
