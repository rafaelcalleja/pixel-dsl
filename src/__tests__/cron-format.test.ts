import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSegments, definirFuncion, formatCronRange } from "../index.ts";

describe("cron-format: standard 5-field cron expression generation", () => {
  it("formats single-hour segments without redundant dash (e.g. `5`, not `5-5`)", () => {
    assert.equal(formatCronRange(0, 5, 5, "1-5"), "0 5 * * 1-5");
    assert.equal(formatCronRange(30, 5, 8, "1-5"), "30 5-8 * * 1-5");
  });

  it("splits active hours cleanly around a 1-hour pause into X cron segments", () => {
    // 8 active hours starting at 04:00, pause at 05:00 -> [4] and [6..12]
    const segments = buildSegments([4, 6, 7, 8, 9, 10, 11, 12], 0, "1-5");
    assert.equal(segments.length, 2);
    assert.equal(segments[0]?.cron, "0 4 * * 1-5");
    assert.equal(segments[1]?.cron, "0 6-12 * * 1-5");
  });

  it("supports fin_de_semana and custom minute rules", () => {
    const fn = definirFuncion({
      nombre: "Finde Media Hora",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("fin_de_semana")
      .inicioEntre("06:00", "06:00")
      .duracionHoras(4)
      .pausaSinCron({ horas: 1 })
      .minuto("media")
      .terminarComoTarde("20:00")
      .compilar();

    const sol = fn.ejecutar({ seed: 99 });
    assert.equal(sol.minuto, 30);
    assert.equal(sol.diasCron, "0,6");
    for (const cron of sol.crons) {
      assert.match(cron, /^30 \d+(-\d+)? \* \* 0,6$/);
    }
    assert.equal(fn.verificar(sol).ok, true);
  });
});
