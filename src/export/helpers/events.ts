import { DIAS_ETIQUETA } from "../../core/checks.ts";
import { isCronGroupSolution, type CronGroupSolution } from "../../core/group.ts";
import type { CronSolution } from "../../core/solver.ts";
import type { ExportCronEvent } from "../types.ts";

function extractSingleDayEvents(
  sol: CronSolution,
  dayTag: string,
  marginMode: boolean,
): ExportCronEvent[] {
  const events: ExportCronEvent[] = [];

  if (marginMode) {
    for (let i = 0; i < sol.tramos.length; i++) {
      const seg = sol.tramos[i]!;
      const sHour = Math.floor(seg.inicioMinutosDia / 60);
      const sMin = seg.inicioMinutosDia % 60;
      const eHour = Math.floor(seg.finMinutosDia / 60);
      const eMin = seg.finMinutosDia % 60;

      events.push(
        Object.freeze({
          minuto: sMin,
          hora: String(sHour),
          dom: "*",
          mes: "*",
          dow: sol.diasCron,
          diaEtiqueta: dayTag,
          tramo: i + 1,
          evento: "start",
          cron: seg.cronInicio,
          margenMinutos: 0,
        }),
      );
      events.push(
        Object.freeze({
          minuto: eMin,
          hora: String(eHour),
          dom: "*",
          mes: "*",
          dow: sol.diasCron,
          diaEtiqueta: dayTag,
          tramo: i + 1,
          evento: "stop",
          cron: seg.cronFin,
          margenMinutos: seg.margenMinutos,
        }),
      );
    }
  } else {
    for (let i = 0; i < sol.tramos.length; i++) {
      const seg = sol.tramos[i]!;
      const hourField =
        seg.desdeHora === seg.hastaHora
          ? String(seg.desdeHora)
          : `${seg.desdeHora}-${seg.hastaHora}`;

      events.push(
        Object.freeze({
          minuto: sol.minuto,
          hora: hourField,
          dom: "*",
          mes: "*",
          dow: sol.diasCron,
          diaEtiqueta: dayTag,
          tramo: i + 1,
          evento: "tick",
          cron: seg.cron,
          margenMinutos: 0,
        }),
      );
    }
  }

  return events;
}

/**
 * Extracts normalized atomic cron events (`start` / `stop` / `tick`) from any single-day
 * or group solution so downstream consumers can bind 1..N tasks without re-parsing crons.
 */
export function extractCronEvents(
  output: CronSolution | CronGroupSolution,
  marginMode: boolean,
): readonly ExportCronEvent[] {
  if (isCronGroupSolution(output)) {
    const all: ExportCronEvent[] = [];
    for (const entry of output.dias) {
      all.push(...extractSingleDayEvents(entry.solucion, entry.etiqueta, marginMode));
    }
    return Object.freeze(all);
  }
  const dayTag = DIAS_ETIQUETA[output.dias];
  return Object.freeze(extractSingleDayEvents(output, dayTag, marginMode));
}

/**
 * Formats atomic cron events as POSIX-shell-friendly TSV (`min\thour\tdom\tmon\tdow\tday\tseg\tevent`).
 */
export function formatEventsAsTsv(
  seed: number,
  verified: boolean,
  events: readonly ExportCronEvent[],
): string {
  const lines: string[] = [`# seed=${seed} verified=${verified ? "ok" : "error"}`];
  for (const ev of events) {
    lines.push(
      `${ev.minuto}\t${ev.hora}\t${ev.dom}\t${ev.mes}\t${ev.dow}\t${ev.diaEtiqueta}\t${ev.tramo}\t${ev.evento}`,
    );
  }
  return `${lines.join("\n")}\n`;
}
