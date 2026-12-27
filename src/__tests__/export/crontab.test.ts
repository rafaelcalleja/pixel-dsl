import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportarFuncion } from "../../index.ts";
import { tragaperrasSemana } from "../../examples/semana-cron.ts";

describe("export crontab strategy: cron, tsv, and json formats", () => {
  it("emits idempotent BEGIN/END crontab block matching tragaperrasSemana.ejecutar({ seed })", () => {
    const expected = tragaperrasSemana.ejecutar({ seed: 42 });
    const res = exportarFuncion(tragaperrasSemana, {
      estrategia: "crontab",
      seed: 42,
      marcador: "semana-cron",
      cabecera: false,
    });

    const content = res.archivos[0]!.contenido;
    assert.equal(content.startsWith("# BEGIN semana-cron\n# seed=42 verified=ok\n"), true);
    assert.equal(content.endsWith("\n# END semana-cron\n"), true);
    assert.equal(content.includes(expected.cronsFormateadas), true);
  });

  it("emits POSIX-shell-friendly TSV with 8 columns and exact start/stop events", () => {
    const res = exportarFuncion(tragaperrasSemana, {
      estrategia: "crontab",
      seed: 42,
      formato: "tsv",
      cabecera: false,
    });

    assert.equal(res.archivos[0]?.ruta.endsWith(".tsv"), true);
    const lines = res.archivos[0]!.contenido.trim().split("\n");
    assert.equal(lines[0], "# seed=42 verified=ok");

    const dataLines = lines.slice(1);
    assert.equal(dataLines.length, 20); // 5 days x 2 blocks x (start + stop)

    for (let i = 0; i < dataLines.length; i++) {
      const cols = dataLines[i]!.split("\t");
      assert.equal(cols.length, 8);
      const [min, hour, dom, mon, dow, dayTag, seg, event] = cols;
      assert.ok(Number(min) >= 0 && Number(min) <= 59);
      assert.ok(Number(hour) >= 0 && Number(hour) <= 23);
      assert.equal(dom, "*");
      assert.equal(mon, "*");
      assert.ok(["1", "2", "3", "4", "5"].includes(dow!));
      assert.ok(["LUN", "MAR", "MIE", "JUE", "VIE"].includes(dayTag!));
      assert.ok(["1", "2"].includes(seg!));
      assert.equal(event, i % 2 === 0 ? "start" : "stop");
    }
  });

  it("emits valid JSON payload with crons and atomic events", () => {
    const expected = tragaperrasSemana.ejecutar({ seed: 42 });
    const res = exportarFuncion(tragaperrasSemana, {
      estrategia: "crontab",
      seed: 42,
      formato: "json",
    });

    assert.equal(res.archivos[0]?.ruta.endsWith(".json"), true);
    const parsed = JSON.parse(res.archivos[0]!.contenido) as {
      seed: number;
      verified: boolean;
      crons: string[];
      eventos: Array<{ cron: string; evento: string }>;
    };
    assert.equal(parsed.seed, 42);
    assert.equal(parsed.verified, true);
    assert.deepEqual(parsed.crons, [...expected.crons]);
    assert.deepEqual(
      parsed.eventos.map((e) => e.cron),
      [...expected.crons],
    );
  });
});
