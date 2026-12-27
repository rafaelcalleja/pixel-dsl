import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { definirFuncion } from "../index.ts";
import { tragaperrasJornada } from "../examples/jornada-cron.ts";

describe("solver: deterministic invariants across 1,000 slot-machine pulls", () => {
  it("satisfies 100% of compiled rules across 1,000 spins (random minute + 8h00m..8h05m + pausa 1..10h + fin >= 17:00)", () => {
    const seenStarts = new Set<number>();
    const seenPauseDurations = new Set<number>();
    const seenMinutes = new Set<number>();
    const seenTotalMargins = new Set<number>();
    const seenFirstMargins = new Set<number>();
    const seenSecondMargins = new Set<number>();

    assert.ok(tragaperrasJornada.espacioSoluciones > 100000);

    for (let seed = 1; seed <= 1000; seed++) {
      const solution = tragaperrasJornada.ejecutar({ seed });
      const check = tragaperrasJornada.verificar(solution);

      assert.equal(
        check.ok,
        true,
        `Seed ${seed} violated invariants: ${check.violations.join("; ")}`,
      );
      assert.equal(solution.dias, "laborales");
      assert.equal(solution.diasCron, "1-5");
      assert.ok(solution.inicioHora >= 4 && solution.inicioHora <= 6);
      assert.ok(solution.minuto >= 0 && solution.minuto <= 59);
      assert.equal(solution.tramos.length, 2);
      assert.equal(solution.crons.length, 4);

      // Total duration of both blocks MUST be in [8h 00m (480m), 8h 05m (485m)]
      assert.ok(
        solution.duracionTotalMinutos >= 480 && solution.duracionTotalMinutos <= 485,
        `Duration ${solution.duracionTotalMinutos}m outside [480, 485]`,
      );
      const t1 = solution.tramos[0]!;
      const t2 = solution.tramos[1]!;
      assert.equal(t1.duracionMinutos + t2.duracionMinutos, solution.duracionTotalMinutos);
      // Pause duration within [1h, 10h] and matches gap between blocks
      assert.ok(solution.pausaDuracionHoras >= 1 && solution.pausaDuracionHoras <= 10);
      assert.equal(t2.inicioMinutosDia - t1.finMinutosDia, solution.pausaDuracionHoras * 60);
      // Margin distributed between start of 1st pause and end of 2nd block
      assert.equal(
        solution.margenPrimeraParadaMinutos + solution.margenFinalSegundaMinutos,
        solution.margenTotalMinutos,
      );
      assert.equal(t1.margenMinutos, solution.margenPrimeraParadaMinutos);
      assert.equal(t2.margenMinutos, solution.margenFinalSegundaMinutos);
      // Must finish between 17:00 and 23:00
      assert.ok(t2.finMinutosDia >= 17 * 60, `Ended before 17:00: ${t2.finTexto}`);
      assert.ok(t2.finMinutosDia <= 23 * 60, `Ended after 23:00: ${t2.finTexto}`);

      seenStarts.add(solution.inicioHora);
      seenPauseDurations.add(solution.pausaDuracionHoras);
      seenMinutes.add(solution.minuto);
      seenTotalMargins.add(solution.margenTotalMinutos);
      seenFirstMargins.add(solution.margenPrimeraParadaMinutos);
      seenSecondMargins.add(solution.margenFinalSegundaMinutos);
    }

    assert.ok(seenStarts.has(4));
    assert.ok(seenPauseDurations.has(9) || seenPauseDurations.has(10));
    assert.ok(seenMinutes.size >= 50, `Expected random minutes across 0..59, got ${seenMinutes.size}`);
    assert.deepEqual([...seenTotalMargins].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual([...seenFirstMargins].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual([...seenSecondMargins].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
  });

  it("is 100% deterministic for the same seed", () => {
    const run1 = tragaperrasJornada.ejecutar({ seed: 20261227 });
    const run2 = tragaperrasJornada.ejecutar({ seed: 20261227 });
    assert.deepEqual(run1, run2);
  });

  it("clamps start candidates automatically so finHora never exceeds terminarComoTarde", () => {
    const tight = definirFuncion({
      nombre: "Tope Ajustado",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("14:00", "20:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    // Only start=14 (ends 22) and start=15 (ends 23) are valid -> 2 * 7 = 14 solutions
    assert.equal(tight.espacioSoluciones, 14);

    for (let seed = 1; seed <= 200; seed++) {
      const sol = tight.ejecutar({ seed });
      assert.ok(sol.inicioHora === 14 || sol.inicioHora === 15);
      assert.ok(sol.finHora <= 23);
      assert.equal(tight.verificar(sol).ok, true);
    }
  });

  it("clamps random minutes at 23:00 boundary so 23:01..23:59 is never emitted", () => {
    const boundary = definirFuncion({
      nombre: "Borde Minuto Exacto",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("14:00", "16:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    // start=14 -> ends 22:00..22:59 (60 mins x 7 pauses = 420)
    // start=15 -> ends 23:00 ONLY (1 min x 7 pauses = 7)
    // start=16 -> ends 24:00 (excluded)
    assert.equal(boundary.espacioSoluciones, 427);

    for (let seed = 1; seed <= 300; seed++) {
      const sol = boundary.ejecutar({ seed });
      assert.ok(sol.finHora * 60 + sol.minuto <= 23 * 60);
      if (sol.finHora === 23) {
        assert.equal(sol.minuto, 0);
      }
      assert.equal(boundary.verificar(sol).ok, true);
    }
  });

  it("clamps margin minutes cleanly near the 23:00 deadline and handles hour rollover", () => {
    const tightMargin = definirFuncion({
      nombre: "Margen en Borde 23h",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("13:00", "15:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .margenMinutos(5)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    for (let seed = 1; seed <= 300; seed++) {
      const sol = tightMargin.ejecutar({ seed });
      assert.ok(sol.finHora * 60 + sol.finMinuto <= 23 * 60);
      assert.ok(sol.duracionTotalMinutos >= 480 && sol.duracionTotalMinutos <= 485);
      assert.equal(tightMargin.verificar(sol).ok, true);
    }

    // Explicit hour rollover test: starting at 05:58 + margin crosses into next hour cleanly
    const rollover = definirFuncion({
      nombre: "Rollover Minuto 58",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("05:00", "05:00")
      .minuto(58)
      .duracionHoras(8)
      .margenMinutos(5)
      .pausaSinCron({ horas: 1 })
      .terminarComoTarde("23:00")
      .compilar();

    for (let seed = 1; seed <= 50; seed++) {
      const sol = rollover.ejecutar({ seed });
      assert.equal(rollover.verificar(sol).ok, true);
      assert.equal(sol.tramos[0]!.inicioTexto, "05:58");
      assert.equal(
        sol.tramos[0]!.duracionMinutos + sol.tramos[1]!.duracionMinutos,
        sol.duracionTotalMinutos,
      );
    }
  });

  it("enforces terminarComoPronto('17:00') strictly across 500 spins including boundary minutes", () => {
    const minEnd17 = definirFuncion({
      nombre: "Fin Mínimo 17h",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("07:00", "10:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .margenMinutos(5)
      .pausaSinCron({ horas: 1 })
      .terminarComoPronto("17:00")
      .terminarComoTarde("23:00")
      .compilar();

    for (let seed = 1; seed <= 500; seed++) {
      const sol = minEnd17.ejecutar({ seed });
      const endMinutes = sol.finHora * 60 + sol.finMinuto;
      assert.ok(
        endMinutes >= 17 * 60,
        `Seed ${seed} ended before 17:00 (${sol.finHora}:${sol.finMinuto})`,
      );
      assert.ok(endMinutes <= 23 * 60);
      assert.ok(sol.duracionTotalMinutos >= 480 && sol.duracionTotalMinutos <= 485);
      assert.equal(minEnd17.verificar(sol).ok, true);
    }
  });

  it("honors minimizarFranja('09:00', '18:00', { peso: 0.9, toleranciaMinutos: 60 }) with variance across 21:xx and 22:xx endings", () => {
    let weightedHits = 0;
    let lowOverlapHits = 0;
    let highOverlapHits = 0;
    const weightedEndHours = new Set<number>();

    for (let seed = 1; seed <= 1000; seed++) {
      const sol = tragaperrasJornada.ejecutar({ seed });
      assert.equal(tragaperrasJornada.verificar(sol).ok, true);

      if (sol.reglaPonderadaAplicada) {
        weightedHits += 1;
        // Tolerance of 60m over bestOverlap (0m) keeps overlap <= 60m while unlocking 21:xx and 22:xx finishes
        assert.ok(
          sol.solapamientoEvitadoMinutos <= 65,
          `Seed ${seed} applied weight 0.9 but got ${sol.solapamientoEvitadoMinutos}m overlap`,
        );
        weightedEndHours.add(sol.finHora);
      }

      if (sol.solapamientoEvitadoMinutos <= 65) {
        lowOverlapHits += 1;
      } else {
        highOverlapHits += 1;
      }
    }

    assert.ok(
      weightedHits >= 850 && weightedHits <= 950,
      `Expected ~900 weighted draws, got ${weightedHits}`,
    );
    assert.ok(lowOverlapHits >= weightedHits);
    assert.ok(highOverlapHits >= 30, `Expected some non-minimal variation, got ${highOverlapHits}`);
    assert.ok(
      weightedEndHours.has(21) && weightedEndHours.has(22),
      `Expected finishes at both 21:xx and 22:xx, got ${[...weightedEndHours].join(",")}`,
    );

    // Verify peso = 1.0 minimizes 100% of spins
    const strict100 = definirFuncion({
      nombre: "Peso 100%",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("laborales")
      .inicioEntre("04:00", "06:00")
      .minuto("aleatorio")
      .duracionHoras(8)
      .margenMinutos(5)
      .pausaEntreHoras(1, 10)
      .minimizarFranja("09:00", "18:00", { peso: 1 })
      .terminarComoPronto("17:00")
      .terminarComoTarde("23:00")
      .compilar();

    for (let seed = 1; seed <= 100; seed++) {
      const sol = strict100.ejecutar({ seed });
      assert.equal(sol.reglaPonderadaAplicada, true);
      assert.ok(sol.solapamientoEvitadoMinutos <= 59);
    }
  });

  it("produces 1 continuous cron when pausaSinCron is 0", () => {
    const sinPausa = definirFuncion({
      nombre: "Sin Pausa",
      artefacto: "tragaperras",
      salida: "crons",
    })
      .dias("todos")
      .inicioEntre("05:00", "05:00")
      .duracionHoras(8)
      .pausaSinCron({ horas: 0 })
      .terminarComoTarde("23:00")
      .compilar();

    const sol = sinPausa.ejecutar({ seed: 1 });
    assert.equal(sol.crons.length, 1);
    assert.equal(sol.crons[0], "0 5-12 * * *");
    assert.equal(sinPausa.verificar(sol).ok, true);
  });
});
