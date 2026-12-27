import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTestApp } from "tui";
import {
  agruparPorDias,
  assertEqual,
  crearAppDeFuncion,
  definirFuncion,
  DIAS_LABORALES,
  formatHour,
  PixelDslError,
  SPIN_TOTAL_MS,
  type AssertEqual,
  type CompiledCronGroupFunction,
  type CronGroupSolution,
} from "../index.ts";
import { plantillaDiaLaboral, tragaperrasSemana } from "../examples/semana-cron.ts";

function screenText(app: ReturnType<typeof createTestApp>): string {
  return app.screen().join("\n");
}

describe("group combinator: agruparPorDias (Zod-style composition, invariants & TUI)", () => {
  it("enforces immutability and strict compile-time types (AssertEqual)", () => {
    const base = agruparPorDias({
      nombre: "Base",
      artefacto: "tragaperras",
      dias: DIAS_LABORALES,
      porDia: plantillaDiaLaboral,
    });

    const strict = base.sinRepetirInicioExacto().sinRepetirPausaExacta();
    assert.equal(base._sinRepetirInicioExacto, false);
    assert.equal(strict._sinRepetirInicioExacto, true);
    assert.equal(strict._sinRepetirPausaExacta, true);

    const compiled = strict.compilar();
    const fnCheck: AssertEqual<typeof compiled, CompiledCronGroupFunction<"tragaperras">> = true;
    assertEqual<typeof compiled, CompiledCronGroupFunction<"tragaperras">>(true);
    assert.equal(fnCheck, true);

    const out = compiled.ejecutar({ seed: 7 });
    const outCheck: AssertEqual<typeof out, CronGroupSolution> = true;
    assertEqual<typeof out, CronGroupSolution>(true);
    assert.equal(outCheck, true);
  });

  it("rejects empty groups, duplicate days, and unsatisfiable uniqueness rules at compile time", () => {
    const empty = agruparPorDias({
      nombre: "Vacío",
      artefacto: "tragaperras",
      dias: [],
      porDia: plantillaDiaLaboral,
    }).compilarSeguro();
    assert.equal(empty.success, false);
    if (!empty.success) {
      assert.ok(empty.error instanceof PixelDslError);
      assert.equal(empty.error.issues[0]?.code, "EMPTY_GROUP");
    }

    const dup = agruparPorDias({
      nombre: "Duplicado",
      artefacto: "tragaperras",
      dias: ["lunes", "martes", "lunes"],
      porDia: plantillaDiaLaboral,
    }).compilarSeguro();
    assert.equal(dup.success, false);
    if (!dup.success) {
      assert.equal(dup.error.issues[0]?.code, "DUPLICATE_GROUP_DAY");
    }

    // Template only allows 2 distinct start times (05:00 and 06:00), cannot satisfy 5 unique starts!
    const narrowTemplate = definirFuncion({
      nombre: "Estrecha",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("05:00", "06:00")
      .minuto("en_punto")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00");

    const impossible = agruparPorDias({
      nombre: "Imposible",
      artefacto: "tragaperras",
      dias: DIAS_LABORALES,
      porDia: narrowTemplate,
    })
      .sinRepetirInicioExacto()
      .compilarSeguro();

    assert.equal(impossible.success, false);
    if (!impossible.success) {
      assert.equal(impossible.error.issues[0]?.code, "IMPOSSIBLE_GROUP");
    }

    const badGroupWeight = agruparPorDias({
      nombre: "Peso grupo malo",
      artefacto: "tragaperras",
      dias: DIAS_LABORALES,
      porDia: plantillaDiaLaboral,
    })
      .minimizarFranja("09:00", "17:00", { peso: 2 })
      .compilarSeguro();

    assert.equal(badGroupWeight.success, false);
    if (!badGroupWeight.success) {
      assert.equal(badGroupWeight.error.issues[0]?.code, "INVALID_WEIGHT");
    }

    const tooManyDays19 = agruparPorDias({
      nombre: "Demasiados días a las 19h",
      artefacto: "tragaperras",
      dias: DIAS_LABORALES,
      porDia: plantillaDiaLaboral,
    })
      .diasConFinEntre({ cantidad: 6, desde: "19:00", hasta: "20:00" })
      .compilarSeguro();

    assert.equal(tooManyDays19.success, false);
    if (!tooManyDays19.success) {
      assert.equal(tooManyDays19.error.issues[0]?.code, "IMPOSSIBLE_GROUP");
    }
  });

  it("produces 5 independent weekdays (10 blocks / 20 crons) with 1 random day ending at 19:xx across 200 weekly spins", () => {
    const expectedDows = ["1", "2", "3", "4", "5"];
    const seenDay19Labels = new Set<string>();

    for (let seed = 1; seed <= 200; seed++) {
      const week = tragaperrasSemana.ejecutar({ seed });
      const check = tragaperrasSemana.verificar(week);

      assert.equal(
        check.ok,
        true,
        `Weekly seed ${seed} violated invariants: ${check.violations.join("; ")}`,
      );
      assert.equal(week.dias.length, 5);
      assert.equal(week.totalBloques, 10);
      assert.equal(week.totalCrons, 20);
      assert.deepEqual(
        week.dias.map((d) => d.dowCron),
        expectedDows,
      );

      // Every day has a distinct HH:MM start time
      const starts = new Set(
        week.dias.map((d) => formatHour(d.solucion.inicioHora, d.solucion.minuto)),
      );
      assert.equal(starts.size, 5);

      // Every day finishes >= 17:00 and <= 23:00 with pause in [1h, 10h], and >= 1 day ends in 19:00..19:59
      let daysAt19 = 0;
      for (const entry of week.dias) {
        const endMin = entry.solucion.finHora * 60 + entry.solucion.finMinuto;
        assert.ok(endMin >= 17 * 60 && endMin <= 23 * 60);
        assert.ok(
          entry.solucion.pausaDuracionHoras >= 1 && entry.solucion.pausaDuracionHoras <= 10,
        );
        if (entry.solucion.finHora === 19) {
          daysAt19 += 1;
          seenDay19Labels.add(entry.etiqueta);
        }
      }
      assert.ok(daysAt19 >= 1, `Week seed ${seed} had no day ending at 19:xx`);

      // Total weekly duration in [40h 00m (2400m), 40h 25m (2425m)]
      assert.ok(
        week.duracionTotalSemanaMinutos >= 2400 && week.duracionTotalSemanaMinutos <= 2425,
      );
    }

    // The 19:xx day rotates randomly across all 5 weekdays over 200 weeks
    assert.equal(seenDay19Labels.size, 5);

    // Reproducible determinism for identical seed
    assert.deepEqual(
      tragaperrasSemana.ejecutar({ seed: 2026 }),
      tragaperrasSemana.ejecutar({ seed: 2026 }),
    );
  });

  it("applies peso=0.9 at the full-week pull level (~90% of weeks optimize 4 days to 21/22h + 1 day to 19h)", () => {
    let optimalWeeks = 0;
    let freeWeeks = 0;

    for (let seed = 1; seed <= 500; seed++) {
      const week = tragaperrasSemana.ejecutar({ seed });
      assert.equal(tragaperrasSemana.verificar(week).ok, true);

      if (week.reglaPonderadaAplicada) {
        optimalWeeks += 1;
        const daysAt19 = week.dias.filter((e) => e.solucion.finHora === 19);
        assert.ok(daysAt19.length >= 1);
        const lateDays = week.dias.filter((e) => e.solucion.finHora !== 19);
        // The 4 regular days of an optimal week keep [09:00, 18:00] overlap <= 65m
        for (const entry of lateDays) {
          assert.ok(
            entry.solucion.solapamientoEvitadoMinutos <= 65,
            `Week seed ${seed} day ${entry.etiqueta} was not minimized (${entry.solucion.solapamientoEvitadoMinutos}m)`,
          );
        }
      } else {
        freeWeeks += 1;
      }
    }

    assert.ok(
      optimalWeeks >= 420 && optimalWeeks <= 480,
      `Expected ~450 optimal full weeks out of 500, got ${optimalWeeks}`,
    );
    assert.ok(freeWeeks >= 20, `Expected ~50 natural-variation weeks, got ${freeWeeks}`);
  });

  it("supports range-mode grouping yielding exactly 10 cron expressions (2 per day x 5 days)", () => {
    const plantillaRango = definirFuncion({
      nombre: "Día Rango",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00");

    const semana10 = agruparPorDias({
      nombre: "Semana 10 Crons",
      artefacto: "tragaperras",
      dias: DIAS_LABORALES,
      porDia: plantillaRango,
    }).compilar();

    const week = semana10.ejecutar({ seed: 77 });
    assert.equal(semana10.verificar(week).ok, true);
    assert.equal(week.totalBloques, 10);
    assert.equal(week.totalCrons, 10);
    assert.equal(week.crons.length, 10);
  });

  it("navigates LUN..VIE in pixel-art slot machine TUI and copies complete weekly crontab on C", () => {
    const seed = 42;
    const expected = tragaperrasSemana.ejecutar({ seed });
    const captured: CronGroupSolution[] = [];

    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasSemana, {
        seeds: [seed],
        onResult: (out) => captured.push(out),
      }),
      columns: 112,
      rows: 36,
    });

    assert.match(screenText(app), /Semana Laboral \(L-V\)/);
    assert.match(screenText(app), /5 días independientes/);

    app.press("space");
    app.advance(SPIN_TOTAL_MS + 100);

    assert.equal(captured.length, 1);
    assert.deepEqual(captured[0], expected);

    // Initially focused on LUN (index 0)
    const lunScreen = screenText(app);
    assert.match(lunScreen, /\[LUN\] MAR MIE JUE VIE/);
    assert.match(lunScreen, /10 bloques · 20 crons/);
    const lunT1 = expected.dias[0]!.solucion.tramos[0]!;
    const lunT2 = expected.dias[0]!.solucion.tramos[1]!;
    assert.ok(
      lunScreen.includes(
        `Entrada ${lunT1.inicioTexto} · Parada ${lunT1.finTexto} · Entrada ${lunT2.inicioTexto} · Parada ${lunT2.finTexto}`,
      ),
    );
    assert.ok(lunScreen.includes(lunT1.cronInicio));

    // Press Right -> switches to MAR (index 1)
    app.press("right");
    const marScreen = screenText(app);
    assert.match(marScreen, /LUN \[MAR\] MIE JUE VIE/);
    assert.ok(marScreen.includes(expected.dias[1]!.solucion.tramos[0]!.cronInicio));

    // Press Left twice -> wraps around to VIE (index 4)
    app.press("left");
    app.press("left");
    const vieScreen = screenText(app);
    assert.match(vieScreen, /LUN MAR MIE JUE \[VIE\]/);
    assert.ok(vieScreen.includes(expected.dias[4]!.solucion.tramos[0]!.cronInicio));

    // Press C -> copies full weekly crontab with all 5 days
    app.press("c");
    assert.deepEqual(app.copied(), [expected.cronsFormateadas]);
    assert.match(app.copied()[0]!, /# LUNES/);
    assert.match(app.copied()[0]!, /# VIERNES/);
  });
});
