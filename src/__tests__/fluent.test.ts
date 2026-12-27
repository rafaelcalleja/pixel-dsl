import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertEqual,
  definirFuncion,
  type AssertEqual,
  type CompiledCronFunction,
  type CronSolution,
} from "../index.ts";

describe("fluent DSL: immutability, chaining order, and compile-time types (Zod 1:1)", () => {
  it("builder is strictly immutable when branching rules", () => {
    const base = definirFuncion({
      nombre: "Base",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .duracionHoras(8)
      .terminarComoTarde("23:00");

    const temprana = base.inicioEntre("04:00", "06:00").pausaSinCron({ horas: 1 }).compilar();
    const tardia = base.inicioEntre("08:00", "10:00").pausaSinCron({ horas: 0 }).compilar();

    assert.equal(temprana.spec.inicioMinHora, 4);
    assert.equal(temprana.spec.pausaHoras, 1);
    assert.equal(tardia.spec.inicioMinHora, 8);
    assert.equal(tardia.spec.pausaHoras, 0);
    // Base draft remains untouched without inicio or pausa
    assert.equal(base._draft.inicioMinHora, undefined);
    assert.equal(base._draft.pausaHoras, undefined);
  });

  it("produces identical compiled specs regardless of fluent clause order", () => {
    const a = definirFuncion({
      nombre: "Orden A",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    const b = definirFuncion({
      nombre: "Orden B",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .terminarComoTarde("23:00")
      .pausaSinCron({ horas: 1 })
      .duracionHoras(8)
      .inicioEntre("04:00", "06:00")
      .dias("laborales")
      .compilar();

    assert.deepEqual(a.spec, b.spec);
    assert.deepEqual(a.reglasLegibles, b.reglasLegibles);
    assert.equal(a.espacioSoluciones, b.espacioSoluciones);
    assert.deepEqual(a.ejecutar({ seed: 42 }), b.ejecutar({ seed: 42 }));
  });

  it("enforces taxonomy and mandatory rules at compile time (AssertEqual + @ts-expect-error)", () => {
    const compiled = definirFuncion({
      nombre: "Tipo Estricto",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    // 1:1 Zod AssertEqual compile-time checks
    const fnTypeCheck: AssertEqual<typeof compiled, CompiledCronFunction<"tragaperras">> = true;
    assertEqual<typeof compiled, CompiledCronFunction<"tragaperras">>(true);
    assert.equal(fnTypeCheck, true);

    const out = compiled.ejecutar({ seed: 7 });
    const outTypeCheck: AssertEqual<typeof out, CronSolution> = true;
    assertEqual<typeof out, CronSolution>(true);
    assert.equal(outTypeCheck, true);

    // Compile-time guard: missing mandatory rules cannot call `.compilar()`
    const incomplete = definirFuncion({
      nombre: "Incompleta",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .duracionHoras(8);

    // @ts-expect-error Missing `inicioEntre` and `terminarComoTarde` must fail typecheck
    const _mustNotCompile = () => incomplete.compilar();
    assert.equal(typeof _mustNotCompile, "function");

    // Compile-time guard: invalid taxonomy tokens rejected by TS
    const _invalidTokens = () => {
      // @ts-expect-error Invalid day keyword outside taxonomy
      definirFuncion({ nombre: "X", artefacto: "tragaperras", salida: "crons" }).dias("martes");
      // @ts-expect-error Invalid hour literal outside 00:00..23:00
      definirFuncion({ nombre: "X", artefacto: "tragaperras", salida: "crons" }).inicioEntre("25:00", "06:00");
      // @ts-expect-error Unknown pixel art artifact
      definirFuncion({ nombre: "X", artefacto: "cohete", salida: "crons" });
    };
    assert.equal(typeof _invalidTokens, "function");
  });
});
