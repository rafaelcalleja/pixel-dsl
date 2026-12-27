import {
  center,
  createImage,
  drawImage,
  matchesShortcut,
  paint,
  split,
  text,
  truncate,
  updateImage,
  type AppOptions,
  type Frame,
  type Image,
  type Key,
  type Rect,
} from "tui";
import {
  formatDurationHM,
  formatSegmentSum,
} from "../../core/solver.ts";
import { createPixelBuffer, upscaleNearest } from "../pixel-buffer.ts";
import type {
  ArtifactLaunchOptions,
  ArtifactSize,
  ArtifactSizePreset,
  PixelArtifact,
  RunnableCronPixelFunction,
} from "../types.ts";
import {
  createSlotMachineController,
  formatDaySummary,
  formatScheduleTimeline,
} from "./machine.ts";
import {
  renderSlotMachinePixels,
  SLOT_ART_HEIGHT,
  SLOT_ART_WIDTH,
} from "./pixel-art.ts";

/**
 * Built-in viewport size presets in terminal cells (art stage + readout + footer).
 * - "cuarto": 52x22 (52x16 art = exact 2x2 downsample of 104x64 -> ~1/4 of a standard terminal)
 * - "mediano": 78x30 (balanced mid-size cabinet)
 * - "full": stretches cleanly to the entire terminal
 */
export const SLOT_SIZE_PRESETS: Readonly<
  Record<Exclude<ArtifactSizePreset, "full">, { readonly columns: number; readonly rows: number }>
> = Object.freeze({
  cuarto: Object.freeze({ columns: 52, rows: 23 }),
  mediano: Object.freeze({ columns: 78, rows: 31 }),
});

export function resolveViewportRect(
  frameRect: Rect,
  size: ArtifactSize,
  isInline: boolean,
): Rect {
  if (size === "full") {
    return frameRect;
  }
  const preset = typeof size === "string" ? SLOT_SIZE_PRESETS[size] : size;
  const targetCols = Math.max(36, Math.min(frameRect.columns, Math.round(preset.columns)));
  const targetRows = Math.max(14, Math.min(frameRect.rows, Math.round(preset.rows)));

  if (isInline) {
    return {
      x: frameRect.x,
      y: frameRect.y,
      columns: targetCols,
      rows: targetRows,
    };
  }
  return center(frameRect, targetCols, targetRows);
}

function resolveInlineRows(size: ArtifactSize): number {
  if (size === "full") return 34;
  const preset = typeof size === "string" ? SLOT_SIZE_PRESETS[size] : size;
  return Math.max(14, Math.round(preset.rows));
}

function sizeLabel(size: ArtifactSize): string {
  if (typeof size === "string") return size;
  return `${size.columns}x${size.rows}`;
}

function drawCenteredLine(
  frame: Frame,
  rect: Rect,
  y: number,
  value: string,
  style: Parameters<typeof text>[4],
): void {
  if (y < rect.y || y >= rect.y + rect.rows) return;
  const clipped = truncate(value, Math.max(1, rect.columns));
  const x = rect.x + Math.max(0, Math.floor((rect.columns - clipped.length) / 2));
  text(frame, x, y, clipped, style, rect);
}

function hasMarginMode(fn: RunnableCronPixelFunction<"tragaperras">): boolean {
  return fn.dominio === "crons_grupo"
    ? fn.spec.plantilla.margenMaxMinutos > 0
    : fn.spec.margenMaxMinutos > 0;
}

export function createSlotMachineAppOptions(
  fn: RunnableCronPixelFunction<"tragaperras">,
  options?: ArtifactLaunchOptions,
): AppOptions {
  const controller = createSlotMachineController(fn, {
    ...(options?.seeds ? { seeds: options.seeds } : {}),
    ...(options?.duracionTiradaMs !== undefined
      ? { duracionTiradaMs: options.duracionTiradaMs }
      : {}),
    ...(options?.onResult ? { onResult: options.onResult } : {}),
  });

  const isInline = options?.modo === "inline";
  let currentSize: ArtifactSize = options?.tamano ?? (isInline ? "cuarto" : "full");

  const nativeBuf = createPixelBuffer(SLOT_ART_WIDTH, SLOT_ART_HEIGHT);
  let image: Image | null = null;
  let artRect: Rect = { x: 0, y: 0, columns: 0, rows: 0 };

  const appOptions: AppOptions = {
    mouse: true,
    ...(isInline ? { rows: resolveInlineRows(currentSize) } : {}),
    view: (frame: Frame) => {
      controller.tick(frame.delta);
      const state = controller.state;

      if (
        state.phase === "pulling" ||
        state.phase === "spinning" ||
        state.copiedNoticeMs > 0
      ) {
        frame.animate();
      }

      const viewport = resolveViewportRect(frame.rect, currentSize, isInline);
      const isCompact = viewport.columns <= 60;

      if (!isInline) {
        paint(frame, frame.rect, { bg: "#06050e", fg: "#e2e8f0" });
      }
      paint(frame, viewport, { bg: "#0a0918", fg: "#e2e8f0" });

      const readoutHeight = isCompact ? 5 : 6;
      const rows = split(viewport, "rows", [-1, readoutHeight, 1]);
      const stageRect = rows[0]!;
      const readoutRect = rows[1]!;
      const footerRect = rows[2]!;
      artRect = stageRect;

      // Render pure 16-bit RGBA pixel-art frame (ZERO ncurses boxes!)
      renderSlotMachinePixels(state, frame.time, nativeBuf);

      const displayBuf = frame.graphics ? upscaleNearest(nativeBuf, 4) : nativeBuf;

      if (!image) {
        image = createImage(displayBuf.pixels, displayBuf.width, displayBuf.height);
      } else {
        updateImage(image, displayBuf.pixels, displayBuf.width, displayBuf.height);
      }

      drawImage(frame, stageRect, image);

      // Minimal arcade LED readout strip below the pixel-art cabinet (no box borders)
      paint(frame, readoutRect, { bg: "#0f0d22", fg: "#e2e8f0" });

      if (state.phase === "idle") {
        const subtitle =
          fn.dominio === "crons_grupo"
            ? `${fn.nombre}  ·  ${fn.spec.dias.length} días independientes`
            : isCompact
              ? `${fn.nombre} (${fn.espacioSoluciones} válidas)`
              : `${fn.nombre}  ·  ${fn.espacioSoluciones} combinaciones válidas`;
        drawCenteredLine(frame, readoutRect, readoutRect.y + (isCompact ? 0 : 1), subtitle, {
          fg: "#ffd166",
          bold: true,
        });
        drawCenteredLine(
          frame,
          readoutRect,
          readoutRect.y + (isCompact ? 2 : 3),
          isCompact
            ? "[ESPACIO] o clic para tirar de la palanca"
            : "Pulsa [ESPACIO] / [ENTER] o haz clic en la máquina para tirar de la palanca",
          { fg: "#94a3b8" },
        );
      } else if (state.phase === "pulling" || state.phase === "spinning") {
        const remainingSec = Math.max(0, (state.spinTotalMs - state.elapsedMs) / 1000).toFixed(1);
        drawCenteredLine(
          frame,
          readoutRect,
          readoutRect.y + (isCompact ? 1 : 2),
          state.phase === "pulling"
            ? "Tirando de la palanca..."
            : `Girando rodillos... (${state.lockedReels}/4) · ${remainingSec}s`,
          { fg: "#4cc9f0", bold: true },
        );
      } else if (state.currentSolution) {
        const sol = state.currentSolution;
        const grp = state.currentGroup;

        if (grp) {
          const dayStrip = grp.dias
            .map((d, i) => (i === state.selectedDayIndex ? `[${d.etiqueta}]` : d.etiqueta))
            .join(" ");
          const weekMeta = isCompact
            ? `${dayStrip} (${formatDurationHM(grp.duracionTotalSemanaMinutos)})`
            : `✓ ${dayStrip}  ·  Semana: ${formatDurationHM(grp.duracionTotalSemanaMinutos)} (${grp.totalBloques} bloques · ${grp.totalCrons} crons)`;
          drawCenteredLine(frame, readoutRect, readoutRect.y, weekMeta, {
            fg: state.verification?.ok ? "#06d6a0" : "#ff3b5c",
            bold: true,
          });
        } else {
          const badge = state.verification?.ok
            ? isCompact
              ? `✓ #${state.spinCount} OK · ${sol.rodillos.join(" | ")}`
              : `✓ TIRADA #${state.spinCount} VERIFICADA  ·  [ ${sol.rodillos.join(" | ")} ]`
            : `✗ ERROR DE VERIFICACIÓN`;
          drawCenteredLine(frame, readoutRect, readoutRect.y, badge, {
            fg: state.verification?.ok ? "#06d6a0" : "#ff3b5c",
            bold: true,
          });
        }

        const daySummaryLine = formatDaySummary(sol, isCompact);
        drawCenteredLine(
          frame,
          readoutRect,
          readoutRect.y + (isCompact ? 1 : 2),
          daySummaryLine,
          { fg: "#ffd166", bold: true },
        );

        const sumText = formatSegmentSum(sol);
        const isMarginMode = hasMarginMode(fn);

        if (isMarginMode) {
          const blocksLine = sol.tramos
            .map((seg, idx) =>
              isCompact
                ? `T${idx + 1} ${seg.cronInicio} -> ${seg.cronFin}`
                : `T${idx + 1}: ${seg.cronInicio} -> ${seg.cronFin} (${formatDurationHM(seg.duracionMinutos)})`,
            )
            .join(isCompact ? " | " : "   |   ");
          drawCenteredLine(
            frame,
            readoutRect,
            readoutRect.y + (isCompact ? 2 : 3),
            blocksLine,
            { fg: "#ffffff", bold: true },
          );

          const marginDetail =
            state.copiedNoticeMs > 0
              ? grp
                ? "Semana completa copiada al portapapeles."
                : "Crons copiadas al portapapeles."
              : isCompact
                ? `${sumText} · pausa ${sol.pausaDuracionHoras}h (+${sol.margenPrimeraParadaMinutos}m/+${sol.margenFinalSegundaMinutos}m)`
                : `${sumText} · pausa ${sol.pausaDuracionHoras}h · margen +${sol.margenTotalMinutos}m (+${sol.margenPrimeraParadaMinutos}m 1ª parada, +${sol.margenFinalSegundaMinutos}m fin 2ª)`;
          drawCenteredLine(
            frame,
            readoutRect,
            readoutRect.y + (isCompact ? 4 : 5),
            marginDetail,
            { fg: state.copiedNoticeMs > 0 ? "#06d6a0" : "#94a3b8" },
          );
        } else {
          const cronSummary = sol.tramos
            .map((seg, idx) => `#${idx + 1} ${seg.cron} (${seg.horas.length}h)`)
            .join(isCompact ? " | " : "   |   ");
          drawCenteredLine(
            frame,
            readoutRect,
            readoutRect.y + (isCompact ? 2 : 3),
            isCompact ? cronSummary : `${cronSummary}   [${sumText}]`,
            { fg: "#ffffff", bold: true },
          );

          const bottomInfo =
            state.copiedNoticeMs > 0
              ? grp
                ? "Semana completa copiada al portapapeles."
                : "Crons copiadas al portapapeles."
              : isCompact
                ? `Suma: ${sumText} · ${formatScheduleTimeline(sol)}`
                : formatScheduleTimeline(sol);
          drawCenteredLine(
            frame,
            readoutRect,
            readoutRect.y + (isCompact ? 4 : 5),
            bottomInfo,
            { fg: state.copiedNoticeMs > 0 ? "#06d6a0" : "#94a3b8" },
          );
        }
      }

      // Single-line footer controls
      paint(frame, footerRect, { bg: "#17142e", fg: "#94a3b8" });
      const activeDayTag = state.currentGroup
        ? state.currentGroup.dias[state.selectedDayIndex]?.etiqueta ?? ""
        : "";
      const footerText = state.currentGroup
        ? isCompact
          ? `[ESP] Tirar · [←/→] ${activeDayTag} · [1/2/3] · [C] · [Q]`
          : `[ESPACIO] Tirar · [←/→/Tab] Día (${activeDayTag}) · [1/2/3] ${sizeLabel(currentSize)} · [C] Copiar semana · [Q]`
        : isCompact
          ? `[ESP] Tirar · [1/2/3] ${sizeLabel(currentSize)} · [C] Copiar · [Q]`
          : `[ESPACIO] Tirar · [1/2/3] Tamaño (${sizeLabel(currentSize)}) · [C] Copiar · [Q] Salir`;
      drawCenteredLine(frame, footerRect, footerRect.y, footerText, {
        fg: "#94a3b8",
        bg: "#17142e",
      });
    },

    keys: (key: Key, frame: Frame) => {
      if (matchesShortcut(key, "q") || matchesShortcut(key, "escape")) {
        options?.onQuit?.();
        return true;
      }

      if (
        matchesShortcut(key, "space") ||
        matchesShortcut(key, "enter") ||
        matchesShortcut(key, "r")
      ) {
        controller.pull();
        frame.animate();
        return true;
      }

      if (controller.state.currentGroup) {
        if (matchesShortcut(key, "right") || matchesShortcut(key, "tab")) {
          controller.selectDay(1);
          return true;
        }
        if (matchesShortcut(key, "left") || matchesShortcut(key, "shift+tab")) {
          controller.selectDay(-1);
          return true;
        }
      }

      if (matchesShortcut(key, "1")) {
        currentSize = "cuarto";
        return true;
      }
      if (matchesShortcut(key, "2")) {
        currentSize = "mediano";
        return true;
      }
      if (matchesShortcut(key, "3")) {
        currentSize = "full";
        return true;
      }

      if (matchesShortcut(key, "c")) {
        if (controller.state.currentGroup) {
          frame.copy(controller.state.currentGroup.cronsFormateadas);
          controller.markCopied();
          frame.animate();
          return true;
        }
        if (controller.state.currentSolution) {
          frame.copy(controller.state.currentSolution.crons.join("\n"));
          controller.markCopied();
          frame.animate();
          return true;
        }
      }

      if (key.name === "mouse" && key.mouse && key.mouse.action === "press") {
        const { x, y } = key.mouse;
        const inArt =
          x >= artRect.x &&
          x < artRect.x + artRect.columns &&
          y >= artRect.y &&
          y < artRect.y + artRect.rows;
        if (inArt) {
          controller.pull();
          frame.animate();
          return true;
        }
      }

      return false;
    },
  };

  return appOptions;
}

export const slotMachineArtifact: PixelArtifact<"tragaperras"> = Object.freeze({
  id: "tragaperras",
  titulo: "Máquina Tragaperras Pixel Art",
  createAppOptions: createSlotMachineAppOptions,
});
