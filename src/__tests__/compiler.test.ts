import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { definirFuncion, PixelDslError, type HoraEnPunto } from "../index.ts";

describe("compiler: deterministic validation and structured PixelDslError", () => {
  it("compiles valid workday rule set and computes exact solution space cardinality", () => {
    const result = definirFuncion({
      nombre: "Jornada",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilarSeguro();

    assert.equal(result.success, true);
    if (result.success) {
      // 3 start hours (04, 05, 06) x 7 interior pause positions (between 8 active hours) = 21
      assert.equal(result.data.espacioSoluciones, 21);
      assert.equal(result.data.reglasLegibles.length, 5);
    }
  });

  it("reports MISSING_RULE issues deterministically in compilarSeguro()", () => {
    const result = definirFuncion({
      nombre: "Vacía",
      artefacto: "tragaperras",
      salida: "crons",
    }).compilarSeguro();

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.error instanceof PixelDslError);
      const codes = result.error.issues.map((i) => i.code);
      assert.deepEqual(codes, [
        "MISSING_RULE",
        "MISSING_RULE",
        "MISSING_RULE",
        "MISSING_RULE",
      ]);
      const flat = result.error.flatten();
      assert.ok(flat.fieldErrors["dias"]);
      assert.ok(flat.fieldErrors["inicio"]);
      assert.ok(flat.fieldErrors["duracionHoras"]);
      assert.ok(flat.fieldErrors["terminarComoTarde"]);
    }
  });

  it("rejects inverted start hour ranges (INVALID_HOUR_RANGE)", () => {
    const res = definirFuncion({
      nombre: "Rango invertido",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("08:00", "04:00")
      .duracionHoras(8)
      .terminarComoTarde("23:00")
      .compilarSeguro();

    assert.equal(res.success, false);
    if (!res.success) {
      assert.equal(res.error.issues[0]?.code, "INVALID_HOUR_RANGE");
    }
  });

  it("rejects invalid runtime time formats (INVALID_TIME_FORMAT)", () => {
    const res = definirFuncion({
      nombre: "Hora mala",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("99:00" as HoraEnPunto, "06:00")
      .duracionHoras(8)
      .terminarComoTarde("23:00")
      .compilarSeguro();

    assert.equal(res.success, false);
    if (!res.success) {
      assert.ok(res.error.issues.some((i) => i.code === "INVALID_TIME_FORMAT"));
    }
  });

  it("rejects impossible schedules at compile time (IMPOSSIBLE_SCHEDULE)", () => {
    assert.throws(
      () => {
        definirFuncion({
          nombre: "Imposible",
          artefacto: "tragaperras",
          salida: "crons",
        })
          .dias("laborales")
          .inicioEntre("20:00", "22:00")
          .duracionHoras(8)
          .pausaSinCron({ horas: 1 })
          .terminarComoTarde("23:00")
          .compilar();
      },
      (err: unknown) => {
        assert.ok(err instanceof PixelDslError);
        assert.equal(err.issues[0]?.code, "IMPOSSIBLE_SCHEDULE");
        assert.match(err.message, /Reglas imposibles de satisfacer/);
        return true;
      },
    );
  });

  it("rejects schedules whose minute pushes the end past terminarComoTarde (23:30 > 23:00)", () => {
    const res = definirFuncion({
      nombre: "Pasado por minutos",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("15:00", "15:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .minuto("media")
      .terminarComoTarde("23:00")
      .compilarSeguro();

    assert.equal(res.success, false);
    if (!res.success) {
      assert.equal(res.error.issues[0]?.code, "IMPOSSIBLE_SCHEDULE");
    }
  });

  it("rejects terminarComoPronto > terminarComoTarde (INVALID_END_RANGE) and unreachable min end (IMPOSSIBLE_MIN_END)", () => {
    const invertedEnd = definirFuncion({
      nombre: "Fin invertido",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("08:00", "10:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoPronto("20:00")
      .terminarComoTarde("18:00")
      .compilarSeguro();

    assert.equal(invertedEnd.success, false);
    if (!invertedEnd.success) {
      assert.equal(invertedEnd.error.issues[0]?.code, "INVALID_END_RANGE");
    }

    // 04:00..06:59 + 8h05m + 1h pause = max 16:04 < 17:00 -> deterministically caught at compile time!
    const impossible17 = definirFuncion({
      nombre: "Imposible llegar a 17h",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .margenMinutos(5)
      .pausaSinCron({ horas: 1 })
      .terminarComoPronto("17:00")
      .terminarComoTarde("23:00")
      .compilarSeguro();

    assert.equal(impossible17.success, false);
    if (!impossible17.success) {
      assert.equal(impossible17.error.issues[0]?.code, "IMPOSSIBLE_MIN_END");
      assert.match(impossible17.error.message, /16:04/);
      assert.match(impossible17.error.message, /17:00/);
    }
  });

  it("rejects invalid duration, pause, and minute values", () => {
    const badDuration = definirFuncion({
      nombre: "Duración mala",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(0)
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(badDuration.success, false);
    if (!badDuration.success) {
      assert.equal(badDuration.error.issues[0]?.code, "INVALID_DURATION");
    }

    const badPause = definirFuncion({
      nombre: "Pausa sin medio",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(1)
      .pausaSinCron({ horas: 1, enMedio: true })
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(badPause.success, false);
    if (!badPause.success) {
      assert.equal(badPause.error.issues[0]?.code, "INVALID_PAUSE");
    }

    const badMinute = definirFuncion({
      nombre: "Minuto inválido",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .minuto(75)
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(badMinute.success, false);
    if (!badMinute.success) {
      assert.equal(badMinute.error.issues[0]?.code, "INVALID_MINUTE");
    }

    const badMargin = definirFuncion({
      nombre: "Margen inválido",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .margenMinutos(-2)
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(badMargin.success, false);
    if (!badMargin.success) {
      assert.equal(badMargin.error.issues[0]?.code, "INVALID_MARGIN");
    }

    const invertedPauseRange = definirFuncion({
      nombre: "Pausa invertida",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .pausaEntreHoras(5, 1)
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(invertedPauseRange.success, false);
    if (!invertedPauseRange.success) {
      assert.equal(invertedPauseRange.error.issues[0]?.code, "INVALID_PAUSE");
    }

    const badWeight = definirFuncion({
      nombre: "Peso fuera de rango",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .duracionHoras(8)
      .pausaEntreHoras(1, 5)
      .minimizarFranja("09:00", "17:00", { peso: 1.5 })
      .terminarComoTarde("23:00")
      .compilarSeguro();
    assert.equal(badWeight.success, false);
    if (!badWeight.success) {
      assert.equal(badWeight.error.issues[0]?.code, "INVALID_WEIGHT");
    }
  });
});
