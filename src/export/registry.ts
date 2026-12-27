import { createIssue, PixelDslError } from "../core/errors.ts";
import { EXPORT_STRATEGIES, type BuiltinExportStrategy } from "./enums.ts";
import { c99Exporter } from "./formats/c99.ts";
import { crontabExporter } from "./formats/crontab.ts";
import { irJsonExporter } from "./formats/ir-json.ts";
import { jsExporter } from "./formats/js.ts";
import { assertSafeRelativePath } from "./helpers/slug.ts";
import type {
  BuiltinExportOptionsMap,
  ExportablePixelFunction,
  ExportRegistry,
  ExportResult,
  PixelExporter,
} from "./types.ts";

type AnyExporter = PixelExporter<string, Record<string, unknown>>;

const BUILTIN_EXPORTERS: Readonly<Record<BuiltinExportStrategy, AnyExporter>> =
  Object.freeze({
    [EXPORT_STRATEGIES.irJson]: irJsonExporter as unknown as AnyExporter,
    [EXPORT_STRATEGIES.crontab]: crontabExporter as unknown as AnyExporter,
    [EXPORT_STRATEGIES.js]: jsExporter as unknown as AnyExporter,
    [EXPORT_STRATEGIES.c99]: c99Exporter as unknown as AnyExporter,
  });

function validateExporterRegistration(exporter: unknown): asserts exporter is AnyExporter {
  if (typeof exporter !== "object" || exporter === null) {
    throw new PixelDslError([
      createIssue("INVALID_EXPORTER", ["exporter"], {
        field: "exporter",
        value: "debe ser un objeto con { name, descripcion, exportar }",
      }),
    ]);
  }
  const candidate = exporter as Record<string, unknown>;
  if (typeof candidate["name"] !== "string" || candidate["name"].trim().length === 0) {
    throw new PixelDslError([
      createIssue("INVALID_EXPORTER", ["name"], {
        field: "name",
        value: "exporter.name debe ser un string no vacío",
      }),
    ]);
  }
  if (typeof candidate["exportar"] !== "function") {
    throw new PixelDslError([
      createIssue("INVALID_EXPORTER", ["exportar"], {
        field: "exportar",
        value: "exporter.exportar debe ser una función",
      }),
    ]);
  }
}

function freezeAndVerifyResult<TStrategy extends string>(
  result: ExportResult<TStrategy>,
  exporterName: string,
): ExportResult<TStrategy> {
  if (!Array.isArray(result.archivos) || result.archivos.length === 0) {
    throw new PixelDslError([
      createIssue("INVALID_EXPORTER", ["archivos"], {
        field: exporterName,
        value: "el exportador debe emitir al menos un archivo",
      }),
    ]);
  }
  const normalizedFiles = result.archivos.map((file) => {
    const safeRuta = assertSafeRelativePath(file.ruta, exporterName);
    if (typeof file.contenido !== "string") {
      throw new PixelDslError([
        createIssue("INVALID_EXPORTER", ["contenido"], {
          field: exporterName,
          value: `el contenido de "${safeRuta}" debe ser un string`,
        }),
      ]);
    }
    return Object.freeze({
      ruta: safeRuta,
      contenido: file.contenido,
      ...(file.ejecutable !== undefined ? { ejecutable: file.ejecutable } : {}),
    });
  });

  return Object.freeze({
    kind: "pixel_export",
    estrategia: result.estrategia,
    schemaVersion: result.schemaVersion,
    nombre: result.nombre,
    dominio: result.dominio,
    archivos: Object.freeze(normalizedFiles),
  });
}

/**
 * Instantiable exporter registry modeled after Style Dictionary's `Register.js`:
 * isolates custom registrations per instance, supports explicit overrides, and
 * creates child scopes via `.extender()` without mutating parent or global state.
 */
export function crearRegistroExportadores(
  initial: ReadonlyMap<string, AnyExporter> = new Map(Object.entries(BUILTIN_EXPORTERS)),
): ExportRegistry {
  const exporters = new Map<string, AnyExporter>(initial);

  const registry: ExportRegistry = {
    registrarExportador<TStrategy extends string, TOptions = Record<string, unknown>>(
      exporter: PixelExporter<TStrategy, TOptions>,
    ): ExportRegistry {
      validateExporterRegistration(exporter);
      exporters.set(exporter.name, Object.freeze({ ...exporter }) as unknown as AnyExporter);
      return registry;
    },

    obtenerExportador(name: string): any {
      const found = exporters.get(name);
      if (!found) {
        throw new PixelDslError([
          createIssue("UNKNOWN_EXPORTER", ["estrategia"], { value: name }),
        ]);
      }
      return found;
    },

    listarExportadores(): readonly string[] {
      return Object.freeze(Array.from(exporters.keys()));
    },

    extender(): ExportRegistry {
      return crearRegistroExportadores(exporters);
    },

    exportar(
      fn: ExportablePixelFunction,
      request: { readonly estrategia: string } & Record<string, unknown>,
    ): any {
      const { estrategia, ...options } = request;
      const exporter = registry.obtenerExportador(estrategia);
      const result = exporter.exportar(fn, options);
      return freezeAndVerifyResult(result, exporter.name);
    },
  };

  return Object.freeze(registry);
}

const defaultExportRegistry = crearRegistroExportadores();

export function obtenerExportador<TStrategy extends BuiltinExportStrategy>(
  estrategia: TStrategy,
): PixelExporter<TStrategy, BuiltinExportOptionsMap[TStrategy]>;
export function obtenerExportador(estrategia: string): PixelExporter<string, Record<string, unknown>>;
export function obtenerExportador(estrategia: string): any {
  return defaultExportRegistry.obtenerExportador(estrategia);
}

export function listarExportadores(): readonly string[] {
  return defaultExportRegistry.listarExportadores();
}

export function exportarFuncion<TStrategy extends BuiltinExportStrategy>(
  fn: ExportablePixelFunction,
  request: { readonly estrategia: TStrategy } & BuiltinExportOptionsMap[TStrategy],
): ExportResult<TStrategy> {
  return defaultExportRegistry.exportar(fn, request);
}
