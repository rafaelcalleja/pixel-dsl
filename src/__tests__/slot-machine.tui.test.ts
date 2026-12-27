import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTestApp } from "tui";
import {
  crearAppDeFuncion,
  createSlotMachineController,
  DEFAULT_SPIN_DURATION_MS,
  PULL_DURATION_MS,
  renderSlotMachinePixels,
  resolveViewportRect,
  SLOT_ART_HEIGHT,
  SLOT_ART_WIDTH,
  SLOT_SIZE_PRESETS,
  SPIN_TOTAL_MS,
  type CronSolution,
} from "../index.ts";
import { tragaperrasJornada } from "../examples/jornada-cron.ts";

function screenText(app: ReturnType<typeof createTestApp>): string {
  return app.screen().join("\n");
}

function countPixelsWithColor(rgba: Uint8Array, hex: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  let count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] === r && rgba[i + 1] === g && rgba[i + 2] === b) {
      count += 1;
    }
  }
  return count;
}

describe("art/slot-machine pixel-art TUI: 3s spin, configurable sizes, and zero ncurses", () => {
  it("renders genuine pixel art without ncurses box-drawing borders", () => {
    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasJornada, { seeds: [42] }),
      columns: 110,
      rows: 36,
    });

    const screen = screenText(app);
    assert.doesNotMatch(screen, /[╭╮╰╯╔╗╚╝]/);
    assert.match(screen, /[▀▄]/);
    assert.match(screen, /Generador de Jornada Laboral/);
    assert.match(screen, /\d+ combinaciones válidas/);
  });

  it("emits Kitty graphics protocol bitmap frames when terminal supports graphics", () => {
    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasJornada, { seeds: [42] }),
      columns: 110,
      rows: 36,
      graphics: true,
    });

    const gfx = app.graphics();
    assert.ok(gfx.length > 0, "Expected Kitty graphics protocol output");
    assert.ok(gfx.includes("\x1b_G"), "Expected Kitty APC graphics escape command");
  });

  it("enforces 3-second default suspense spin with staggered reel locking", () => {
    assert.equal(DEFAULT_SPIN_DURATION_MS, 3000);
    assert.equal(SPIN_TOTAL_MS, 3000);

    const seed = 42;
    const expected = tragaperrasJornada.ejecutar({ seed });
    const captured: CronSolution[] = [];

    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasJornada, {
        seeds: [seed],
        onResult: (sol) => captured.push(sol),
      }),
      columns: 110,
      rows: 36,
    });

    app.press("space");

    // 100ms -> pulling lever
    app.advance(100);
    assert.match(screenText(app), /Tirando de la palanca/);
    assert.equal(captured.length, 0);

    // 1500ms total -> still spinning with 1/4 reels locked (halfway through 3s wait)
    app.advance(1400);
    assert.match(screenText(app), /Girando rodillos\.\.\. \(1\/4\)/);
    assert.equal(captured.length, 0);

    // 2500ms total -> still spinning with 3/4 reels locked
    app.advance(1000);
    assert.match(screenText(app), /Girando rodillos\.\.\. \(3\/4\)/);
    assert.equal(captured.length, 0);

    // Past 3000ms -> all 4 reels locked and verified X crons displayed
    app.advance(600);
    const resultScreen = screenText(app);
    assert.equal(captured.length, 1);
    assert.deepEqual(captured[0], expected);
    assert.match(resultScreen, /✓ TIRADA #1 VERIFICADA/);

    for (const cron of expected.crons) {
      assert.ok(resultScreen.includes(cron), `Expected cron "${cron}" on screen`);
    }
    const t1 = expected.tramos[0]!;
    const t2 = expected.tramos[1]!;
    assert.ok(
      resultScreen.includes(
        `Entrada ${t1.inicioTexto} · Parada ${t1.finTexto} · Entrada ${t2.inicioTexto} · Parada ${t2.finTexto}`,
      ),
      "Expected Entrada/Parada/Entrada/Parada day summary line on screen",
    );
    assert.match(resultScreen, /margen \+\dm \(\+\dm 1ª parada, \+\dm fin 2ª\)/);

    app.press("c");
    assert.deepEqual(app.copied(), [expected.crons.join("\n")]);
  });

  it("supports configurable viewport sizes (cuarto, mediano, full, custom) and inline mode", () => {
    const bigScreen = { x: 0, y: 0, columns: 120, rows: 40 };

    const cuartoRect = resolveViewportRect(bigScreen, "cuarto", false);
    assert.equal(cuartoRect.columns, SLOT_SIZE_PRESETS.cuarto.columns);
    assert.equal(cuartoRect.rows, SLOT_SIZE_PRESETS.cuarto.rows);
    // Centered inside the 120x40 screen
    assert.ok(cuartoRect.x > 0 && cuartoRect.y > 0);

    const customRect = resolveViewportRect(bigScreen, { columns: 48, rows: 20 }, false);
    assert.equal(customRect.columns, 48);
    assert.equal(customRect.rows, 20);

    // Inline mode sets AppOptions.rows so tui draws below the prompt instead of fullscreen
    const inlineOpts = crearAppDeFuncion(tragaperrasJornada, {
      tamano: "cuarto",
      modo: "inline",
      seeds: [42],
    });
    assert.equal(inlineOpts.rows, SLOT_SIZE_PRESETS.cuarto.rows);

    const inlineRect = resolveViewportRect(
      { x: 0, y: 0, columns: 120, rows: 22 },
      "cuarto",
      true,
    );
    assert.equal(inlineRect.x, 0);
    assert.equal(inlineRect.y, 0);
    assert.equal(inlineRect.columns, SLOT_SIZE_PRESETS.cuarto.columns);

    // Renders cleanly at quarter-size and switches sizes live with keys 1 / 2 / 3
    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasJornada, {
        tamano: "cuarto",
        seeds: [42],
      }),
      columns: 110,
      rows: 36,
    });
    assert.match(screenText(app), /\[1\/2\/3\] cuarto/);
    assert.doesNotMatch(screenText(app), /[╭╮╰╯╔╗╚╝]/);

    app.press("2");
    assert.match(screenText(app), /Tamaño \(mediano\)/);

    app.press("3");
    assert.match(screenText(app), /Tamaño \(full\)/);

    app.press("1");
    assert.match(screenText(app), /\[1\/2\/3\] cuarto/);
  });

  it("animates the pixel buffer across idle -> pulling -> result states", () => {
    const ctrl = createSlotMachineController(tragaperrasJornada, { seeds: [42] });

    const idleBuf = renderSlotMachinePixels(ctrl.state, 0);
    assert.equal(idleBuf.width, SLOT_ART_WIDTH);
    assert.equal(idleBuf.height, SLOT_ART_HEIGHT);
    assert.ok(countPixelsWithColor(idleBuf.pixels, 0xc81d25) > 80);
    assert.ok(countPixelsWithColor(idleBuf.pixels, 0xffb703) > 150);
    assert.ok(countPixelsWithColor(idleBuf.pixels, 0xff3b5c) > 10);

    ctrl.pull(42);
    ctrl.tick(PULL_DURATION_MS - 10);
    const pullingBuf = renderSlotMachinePixels(ctrl.state, 310);
    assert.notDeepEqual(pullingBuf.pixels, idleBuf.pixels);

    ctrl.tick(SPIN_TOTAL_MS + 100);
    const resultBuf = renderSlotMachinePixels(ctrl.state, 3500);
    assert.ok(
      countPixelsWithColor(resultBuf.pixels, 0x06d6a0) >
        countPixelsWithColor(idleBuf.pixels, 0x06d6a0),
      "Expected emerald jackpot pixels to increase on result",
    );
  });

  it("supports clicking the pixel-art machine, custom spin duration, and quitting on Q", () => {
    let quitCount = 0;
    const results: CronSolution[] = [];

    const app = createTestApp({
      ...crearAppDeFuncion(tragaperrasJornada, {
        seeds: [10, 25],
        duracionTiradaMs: 1200,
        onResult: (sol) => results.push(sol),
        onQuit: () => {
          quitCount += 1;
        },
      }),
      columns: 110,
      rows: 36,
    });

    app.click(40, 12);
    app.advance(1300);
    assert.equal(results.length, 1);
    assert.equal(tragaperrasJornada.verificar(results[0]!).ok, true);

    app.press("enter");
    app.advance(1300);
    assert.equal(results.length, 2);
    assert.equal(tragaperrasJornada.verificar(results[1]!).ok, true);

    app.press("q");
    assert.equal(quitCount, 1);
  });
});
