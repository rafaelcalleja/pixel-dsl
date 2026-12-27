import type { CronRuleSpec } from "../core/checks.ts";
import type { ArtifactName, CompiledPixelFunction, DomainName } from "../core/core.ts";
import type {
  CompiledCronGroupFunction,
  CronGroupSpec,
} from "../core/group.ts";
import type { CronSolution } from "../core/solver.ts";
import type { BuiltinExportStrategy, EXPORT_SCHEMA_VERSION } from "./enums.ts";

export type ExportablePixelFunction =
  | CompiledPixelFunction<ArtifactName, "crons", CronRuleSpec, CronSolution>
  | CompiledCronGroupFunction<ArtifactName>;

export interface ExportFile {
  readonly ruta: string;
  readonly contenido: string;
  readonly ejecutable?: boolean;
}

export interface ExportResult<TStrategy extends string = string> {
  readonly kind: "pixel_export";
  readonly estrategia: TStrategy;
  readonly schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  readonly nombre: string;
  readonly dominio: DomainName;
  readonly archivos: readonly ExportFile[];
}

export type ExportEventKind = "start" | "stop" | "tick";

export interface ExportCronEvent {
  readonly minuto: number;
  readonly hora: string;
  readonly dom: "*";
  readonly mes: "*";
  readonly dow: string;
  readonly diaEtiqueta: string;
  readonly tramo: number;
  readonly evento: ExportEventKind;
  readonly cron: string;
  readonly margenMinutos: number;
}

export interface IrCronDocumentV1 {
  readonly kind: "pixel_dsl_ir";
  readonly schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  readonly nombre: string;
  readonly artefacto: ArtifactName;
  readonly dominio: "crons";
  readonly reglasLegibles: readonly string[];
  readonly spec: CronRuleSpec;
}

export interface IrCronGroupDocumentV1 {
  readonly kind: "pixel_dsl_ir";
  readonly schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  readonly nombre: string;
  readonly artefacto: ArtifactName;
  readonly dominio: "crons_grupo";
  readonly reglasLegibles: readonly string[];
  readonly spec: CronGroupSpec;
}

export type IrDocumentV1 = IrCronDocumentV1 | IrCronGroupDocumentV1;

export interface BaseExportOptions {
  readonly cabecera?: boolean;
  readonly nombreArchivo?: string;
}

export interface IrJsonExportOptions extends BaseExportOptions {
  readonly indentacion?: number;
}

export interface CrontabExportOptions extends BaseExportOptions {
  readonly seed?: number;
  readonly formato?: "cron" | "tsv" | "json";
  readonly marcador?: string;
}

export interface JsExportOptions extends BaseExportOptions {
  readonly verificarAlEjecutar?: boolean;
}

export interface C99ExportOptions extends BaseExportOptions {
  readonly nombreBinario?: string;
}

export interface BuiltinExportOptionsMap {
  readonly "ir-json": IrJsonExportOptions;
  readonly crontab: CrontabExportOptions;
  readonly js: JsExportOptions;
  readonly c99: C99ExportOptions;
}

export type ExportOptionsFor<TStrategy extends string> =
  TStrategy extends BuiltinExportStrategy
    ? BuiltinExportOptionsMap[TStrategy]
    : Record<string, unknown>;

export interface PixelExporter<
  TStrategy extends string = string,
  TOptions = ExportOptionsFor<TStrategy>,
> {
  readonly name: TStrategy;
  readonly descripcion: string;
  exportar(
    fn: ExportablePixelFunction,
    options?: TOptions,
  ): ExportResult<TStrategy>;
}

export interface ExportRegistry {
  registrarExportador<
    TStrategy extends string,
    TOptions = Record<string, unknown>,
  >(exporter: PixelExporter<TStrategy, TOptions>): ExportRegistry;
  obtenerExportador<TStrategy extends BuiltinExportStrategy>(
    name: TStrategy,
  ): PixelExporter<TStrategy, BuiltinExportOptionsMap[TStrategy]>;
  obtenerExportador(name: string): PixelExporter<string, Record<string, unknown>>;
  listarExportadores(): readonly string[];
  extender(): ExportRegistry;
  exportar<TStrategy extends BuiltinExportStrategy>(
    fn: ExportablePixelFunction,
    request: { readonly estrategia: TStrategy } & BuiltinExportOptionsMap[TStrategy],
  ): ExportResult<TStrategy>;
  exportar<TStrategy extends string>(
    fn: ExportablePixelFunction,
    request: { readonly estrategia: TStrategy } & Record<string, unknown>,
  ): ExportResult<TStrategy>;
}
