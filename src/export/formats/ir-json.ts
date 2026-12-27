import { EXPORT_SCHEMA_VERSION, EXPORT_STRATEGIES } from "../enums.ts";
import { assertSafeRelativePath, slugifyName } from "../helpers/slug.ts";
import { serializeIrV1 } from "../ir.ts";
import type {
  ExportablePixelFunction,
  ExportResult,
  IrJsonExportOptions,
  PixelExporter,
} from "../types.ts";

export const irJsonExporter: PixelExporter<
  typeof EXPORT_STRATEGIES.irJson,
  IrJsonExportOptions
> = Object.freeze({
  name: EXPORT_STRATEGIES.irJson,
  descripcion: "Serializa la especificación compilada al IR canónico versionado (JSON v1).",
  exportar(
    fn: ExportablePixelFunction,
    options?: IrJsonExportOptions,
  ): ExportResult<typeof EXPORT_STRATEGIES.irJson> {
    const indent =
      options?.indentacion !== undefined &&
      Number.isInteger(options.indentacion) &&
      options.indentacion >= 0
        ? options.indentacion
        : 2;

    const doc = serializeIrV1(fn);
    const defaultFile = `${slugifyName(fn.nombre)}.ir.json`;
    const ruta = assertSafeRelativePath(
      options?.nombreArchivo ?? defaultFile,
      EXPORT_STRATEGIES.irJson,
    );
    const contenido = `${JSON.stringify(doc, null, indent)}\n`;

    return Object.freeze({
      kind: "pixel_export",
      estrategia: EXPORT_STRATEGIES.irJson,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      nombre: fn.nombre,
      dominio: fn.dominio,
      archivos: Object.freeze([Object.freeze({ ruta, contenido })]),
    });
  },
});
