import { createIssue, PixelDslError } from "../../core/errors.ts";
import { EXPORT_SCHEMA_VERSION, EXPORT_STRATEGIES } from "../enums.ts";
import { extractCronEvents, formatEventsAsTsv } from "../helpers/events.ts";
import { formatExportHeader } from "../helpers/header.ts";
import { assertSafeRelativePath, slugifyName } from "../helpers/slug.ts";
import type {
  CrontabExportOptions,
  ExportablePixelFunction,
  ExportResult,
  PixelExporter,
} from "../types.ts";

export const crontabExporter: PixelExporter<
  typeof EXPORT_STRATEGIES.crontab,
  CrontabExportOptions
> = Object.freeze({
  name: EXPORT_STRATEGIES.crontab,
  descripcion:
    "Evalúa la función compilada con una semilla y exporta el resultado en formato cron, TSV o JSON.",
  exportar(
    fn: ExportablePixelFunction,
    options?: CrontabExportOptions,
  ): ExportResult<typeof EXPORT_STRATEGIES.crontab> {
    const seed = options?.seed !== undefined ? options.seed >>> 0 : 1;
    const formato = options?.formato ?? "cron";
    const includeHeader = options?.cabecera ?? true;
    const slug = slugifyName(fn.nombre);

    const execOpts = { seed };
    const marginMode =
      fn.dominio === "crons_grupo"
        ? fn.spec.plantilla.margenMaxMinutos > 0
        : fn.spec.margenMaxMinutos > 0;

    let verifiedOk: boolean;
    let bodyCron: string;
    let cronsList: readonly string[];
    let events: ReturnType<typeof extractCronEvents>;

    if (fn.dominio === "crons_grupo") {
      const output = fn.ejecutar(execOpts);
      const check = fn.verificar(output);
      verifiedOk = check.ok;
      if (!verifiedOk) {
        throw new PixelDslError([
          createIssue("UNSUPPORTED_EXPORT_FEATURE", ["crontab"], {
            field: EXPORT_STRATEGIES.crontab,
            value: `verificación fallida: ${check.violations.join("; ")}`,
          }),
        ]);
      }
      bodyCron = output.cronsFormateadas;
      cronsList = output.crons;
      events = extractCronEvents(output, marginMode);
    } else {
      const output = fn.ejecutar(execOpts);
      const check = fn.verificar(output);
      verifiedOk = check.ok;
      if (!verifiedOk) {
        throw new PixelDslError([
          createIssue("UNSUPPORTED_EXPORT_FEATURE", ["crontab"], {
            field: EXPORT_STRATEGIES.crontab,
            value: `verificación fallida: ${check.violations.join("; ")}`,
          }),
        ]);
      }
      bodyCron = output.crons.join("\n");
      cronsList = output.crons;
      events = extractCronEvents(output, marginMode);
    }

    let contenido: string;
    let ext: string;

    if (formato === "tsv") {
      ext = "tsv";
      const header = includeHeader
        ? formatExportHeader("#", {
            nombre: fn.nombre,
            estrategia: EXPORT_STRATEGIES.crontab,
            schemaVersion: EXPORT_SCHEMA_VERSION,
          })
        : "";
      contenido = `${header}${formatEventsAsTsv(seed, verifiedOk, events)}`;
    } else if (formato === "json") {
      ext = "json";
      contenido = `${JSON.stringify(
        {
          schemaVersion: EXPORT_SCHEMA_VERSION,
          nombre: fn.nombre,
          dominio: fn.dominio,
          seed,
          verified: verifiedOk,
          crons: cronsList,
          eventos: events,
        },
        null,
        2,
      )}\n`;
    } else {
      ext = "cron";
      const header = includeHeader
        ? formatExportHeader("#", {
            nombre: fn.nombre,
            estrategia: EXPORT_STRATEGIES.crontab,
            schemaVersion: EXPORT_SCHEMA_VERSION,
          })
        : "";
      if (options?.marcador) {
        contenido = `${header}# BEGIN ${options.marcador}\n# seed=${seed} verified=ok\n${bodyCron}\n# END ${options.marcador}\n`;
      } else {
        contenido = `${header}# seed=${seed} verified=ok\n${bodyCron}\n`;
      }
    }

    const ruta = assertSafeRelativePath(
      options?.nombreArchivo ?? `${slug}.${ext}`,
      EXPORT_STRATEGIES.crontab,
    );

    return Object.freeze({
      kind: "pixel_export",
      estrategia: EXPORT_STRATEGIES.crontab,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      nombre: fn.nombre,
      dominio: fn.dominio,
      archivos: Object.freeze([Object.freeze({ ruta, contenido })]),
    });
  },
});
