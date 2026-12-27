import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  definirFuncion,
  exportarFuncion,
  importarFuncionDesdeIR,
  importarFuncionDesdeIRSeguro,
  PixelDslError,
  serializeIrV1,
  type IrDocumentV1,
} from "../../index.ts";
import { tragaperrasSemana } from "../../examples/semana-cron.ts";

/**
 * Lossless IR round-trip suite modeled after `zod/.../from-json-schema.test.ts`.
 */
describe("export IR v1: lossless round-trip (fn -> ir-json -> importarFuncionDesdeIR -> fn2)", () => {
  const singleClassic = definirFuncion({
    nombre: "Clásica IR",
    artefacto: "tragaperras",
    salida: "crons",
  })
    .dias("fin_de_semana")
    .inicioEntre("07:00", "10:00")
    .minuto(15)
    .duracionHoras(6)
    .pausaSinCron({ horas: 2 })
    .terminarComoTarde("22:00")
    .compilar();

  const singleWeighted = definirFuncion({
    nombre: "Ponderada IR",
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

  const cases = [
    { name: "single classic", fn: singleClassic },
    { name: "single weighted + margin", fn: singleWeighted },
    { name: "weekly group (tragaperrasSemana)", fn: tragaperrasSemana },
  ] as const;

  for (const tc of cases) {
    it(`preserves spec, solution space, and bit-exact outputs across seeds for ${tc.name}`, () => {
      const exported = exportarFuncion(tc.fn, { estrategia: "ir-json" });
      const rawJson = exported.archivos[0]!.contenido;
      const parsed = JSON.parse(rawJson) as IrDocumentV1;

      assert.deepEqual(parsed, serializeIrV1(tc.fn));

      const recompiled = importarFuncionDesdeIR(rawJson);
      assert.equal(recompiled.nombre, tc.fn.nombre);
      assert.equal(recompiled.dominio, tc.fn.dominio);
      assert.equal(recompiled.artefacto, tc.fn.artefacto);
      assert.equal(recompiled.espacioSoluciones, tc.fn.espacioSoluciones);
      assert.deepEqual(recompiled.spec, tc.fn.spec);
      assert.deepEqual(recompiled.reglasLegibles, tc.fn.reglasLegibles);

      for (const seed of [1, 7, 42, 999, 20261227]) {
        const expected = tc.fn.ejecutar({ seed });
        const actual = recompiled.ejecutar({ seed });
        assert.deepEqual(actual, expected);
        assert.equal(recompiled.verificar(actual as never).ok, true);
      }
    });
  }

  it("rejects malformed, unsupported-version, or tampered-impossible IR documents deterministically", () => {
    const badJson = importarFuncionDesdeIRSeguro("{not valid json");
    assert.equal(badJson.success, false);
    if (!badJson.success) {
      assert.ok(badJson.error instanceof PixelDslError);
      assert.equal(badJson.error.issues[0]?.code, "INVALID_IR");
    }

    const baseIr = serializeIrV1(singleClassic);
    assert.equal(baseIr.dominio, "crons");
    if (baseIr.dominio !== "crons") {
      throw new Error("expected crons IR");
    }

    const wrongVersion = importarFuncionDesdeIRSeguro({
      ...baseIr,
      schemaVersion: 99 as 1,
    });
    assert.equal(wrongVersion.success, false);
    if (!wrongVersion.success) {
      assert.equal(wrongVersion.error.issues[0]?.code, "INVALID_IR");
    }

    // Tampered IR with impossible schedule MUST be caught by deterministic compiler checks
    const tampered = importarFuncionDesdeIRSeguro({
      ...baseIr,
      spec: {
        ...baseIr.spec,
        inicioMinHora: 20,
        inicioMaxHora: 22,
        duracionHoras: 8,
        terminarComoTardeHora: 23,
      },
    });
    assert.equal(tampered.success, false);
    if (!tampered.success) {
      assert.equal(tampered.error.issues[0]?.code, "IMPOSSIBLE_SCHEDULE");
    }
  });
});
