import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertEqual,
  crearRegistroExportadores,
  definirFuncion,
  EXPORT_STRATEGIES,
  exportarFuncion,
  listarExportadores,
  obtenerExportador,
  PixelDslError,
  type AssertEqual,
  type ExportResult,
} from "../../index.ts";
import { registerExporterSuite } from "./register.suite.ts";

const sampleFn = definirFuncion({
  nombre: "Jornada Test",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .duracionHoras(8)
  .pausaSinCron({ horas: 1 })
  .terminarComoTarde("23:00")
  .compilar();

registerExporterSuite({ sampleFn });

describe("export registry: built-ins, method parity, error codes, and compile-time types", () => {
  it("registers all built-in strategies by default", () => {
    const names = listarExportadores();
    assert.deepEqual(names, [
      EXPORT_STRATEGIES.irJson,
      EXPORT_STRATEGIES.crontab,
      EXPORT_STRATEGIES.js,
      EXPORT_STRATEGIES.c99,
    ]);
    assert.equal(Object.isFrozen(names), true);
  });

  it("throws structured PixelDslError(UNKNOWN_EXPORTER) for unregistered strategies", () => {
    assert.throws(
      () => obtenerExportador("inexistente"),
      (err: unknown) => {
        assert.ok(err instanceof PixelDslError);
        assert.equal(err.issues[0]?.code, "UNKNOWN_EXPORTER");
        assert.match(err.message, /inexistente/);
        return true;
      },
    );
  });

  it("maintains exact parity between exportarFuncion() and crearRegistroExportadores().exportar() (Zod method-match pattern)", () => {
    const localRegistry = crearRegistroExportadores();

    for (const estrategia of Object.values(EXPORT_STRATEGIES)) {
      const fromFacade = exportarFuncion(sampleFn, { estrategia });
      const fromRegistry = localRegistry.exportar(sampleFn, { estrategia });
      assert.deepEqual(fromRegistry, fromFacade);
    }
  });

  it("enforces strategy names and strategy-specific option types at compile time (AssertEqual + @ts-expect-error)", () => {
    const resC99 = exportarFuncion(sampleFn, {
      estrategia: "c99",
      nombreBinario: "mi-binario",
    });
    const resTypeCheck: AssertEqual<typeof resC99, ExportResult<"c99">> = true;
    assertEqual<typeof resC99, ExportResult<"c99">>(true);
    assert.equal(resTypeCheck, true);

    const _invalidCalls = () => {
      // @ts-expect-error Unknown built-in strategy rejected at compile time
      exportarFuncion(sampleFn, { estrategia: "rust" });
      // @ts-expect-error Invalid crontab formato rejected at compile time
      exportarFuncion(sampleFn, { estrategia: "crontab", formato: "yaml" });
      // @ts-expect-error Option belonging to ir-json rejected on c99
      exportarFuncion(sampleFn, { estrategia: "c99", indentacion: 4 });
    };
    assert.equal(typeof _invalidCalls, "function");
  });
});
