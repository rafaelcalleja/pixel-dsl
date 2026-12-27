import {
  validateCronDraft,
  type CronRuleDraft,
  type CronRuleSpec,
  type DiasRegla,
  type MinimizeWindowRule,
  type MinutoRegla,
} from "../core/checks.ts";
import {
  createCompiledCronFunction,
  type ArtifactName,
} from "../core/core.ts";
import {
  createIssue,
  PixelDslError,
  type SafeCompileResult,
} from "../core/errors.ts";
import {
  createCompiledCronGroupFunction,
  DIA_SEMANA_META,
  validateCronGroupSpec,
  type DiaSemana,
  type GroupDayEndWindowRule,
} from "../core/group.ts";
import { EXPORT_SCHEMA_VERSION } from "./enums.ts";
import type {
  ExportablePixelFunction,
  IrCronDocumentV1,
  IrCronGroupDocumentV1,
  IrDocumentV1,
} from "./types.ts";

function cloneMinimizeRules(
  rules: readonly MinimizeWindowRule[],
): readonly MinimizeWindowRule[] {
  return Object.freeze(
    rules.map((r) =>
      Object.freeze({
        desdeHora: r.desdeHora,
        hastaHora: r.hastaHora,
        peso: r.peso,
        ...(r.toleranciaMinutos !== undefined
          ? { toleranciaMinutos: r.toleranciaMinutos }
          : {}),
      }),
    ),
  );
}

function cloneCronSpec(spec: CronRuleSpec): CronRuleSpec {
  return Object.freeze({
    dias: spec.dias,
    inicioMinHora: spec.inicioMinHora,
    inicioMaxHora: spec.inicioMaxHora,
    duracionHoras: spec.duracionHoras,
    pausaHoras: spec.pausaHoras,
    pausaMinHoras: spec.pausaMinHoras,
    pausaMaxHoras: spec.pausaMaxHoras,
    pausaEnMedio: spec.pausaEnMedio,
    terminarComoProntoHora: spec.terminarComoProntoHora,
    terminarComoTardeHora: spec.terminarComoTardeHora,
    minuto: spec.minuto,
    margenMaxMinutos: spec.margenMaxMinutos,
    minimizarFranjas: cloneMinimizeRules(spec.minimizarFranjas),
  });
}

/**
 * Converts a compiled pixel function into a canonical, deeply frozen versioned IR document.
 */
export function serializeIrV1(fn: ExportablePixelFunction): IrDocumentV1 {
  if (fn.dominio === "crons") {
    const doc: IrCronDocumentV1 = Object.freeze({
      kind: "pixel_dsl_ir",
      schemaVersion: EXPORT_SCHEMA_VERSION,
      nombre: fn.nombre,
      artefacto: fn.artefacto,
      dominio: "crons",
      reglasLegibles: Object.freeze([...fn.reglasLegibles]),
      spec: cloneCronSpec(fn.spec),
    });
    return doc;
  }

  const doc: IrCronGroupDocumentV1 = Object.freeze({
    kind: "pixel_dsl_ir",
    schemaVersion: EXPORT_SCHEMA_VERSION,
    nombre: fn.nombre,
    artefacto: fn.artefacto,
    dominio: "crons_grupo",
    reglasLegibles: Object.freeze([...fn.reglasLegibles]),
    spec: Object.freeze({
      dias: Object.freeze([...fn.spec.dias]),
      plantilla: cloneCronSpec(fn.spec.plantilla),
      sinRepetirInicioExacto: fn.spec.sinRepetirInicioExacto,
      sinRepetirPausaExacta: fn.spec.sinRepetirPausaExacta,
      minimizarFranjas: cloneMinimizeRules(fn.spec.minimizarFranjas),
      diasConFinEntre: Object.freeze(
        fn.spec.diasConFinEntre.map((r) =>
          Object.freeze({
            cantidad: r.cantidad,
            desdeHora: r.desdeHora,
            hastaHora: r.hastaHora,
          }),
        ),
      ),
    }),
  });
  return doc;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function isDiasRegla(val: unknown): val is DiasRegla {
  return val === "laborales" || val === "fin_de_semana" || val === "todos";
}

function isMinutoRegla(val: unknown): val is MinutoRegla {
  return (
    val === "en_punto" ||
    val === "media" ||
    val === "aleatorio" ||
    (typeof val === "number" && Number.isInteger(val))
  );
}

function isArtifactName(val: unknown): val is ArtifactName {
  return val === "tragaperras";
}

function isDiaSemana(val: unknown): val is DiaSemana {
  return typeof val === "string" && Object.prototype.hasOwnProperty.call(DIA_SEMANA_META, val);
}

function parseMinimizeRules(
  raw: unknown,
  pathPrefix: readonly string[],
): readonly MinimizeWindowRule[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new PixelDslError([
      createIssue("INVALID_IR", pathPrefix, {
        value: "minimizarFranjas debe ser un array",
      }),
    ]);
  }
  const rules: MinimizeWindowRule[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (
      !isRecord(item) ||
      typeof item["desdeHora"] !== "number" ||
      typeof item["hastaHora"] !== "number" ||
      typeof item["peso"] !== "number" ||
      (item["toleranciaMinutos"] !== undefined &&
        typeof item["toleranciaMinutos"] !== "number")
    ) {
      throw new PixelDslError([
        createIssue("INVALID_IR", [...pathPrefix, String(i)], {
          value: "regla minimizarFranja mal formada",
        }),
      ]);
    }
    rules.push({
      desdeHora: item["desdeHora"],
      hastaHora: item["hastaHora"],
      peso: item["peso"],
      ...(item["toleranciaMinutos"] !== undefined
        ? { toleranciaMinutos: item["toleranciaMinutos"] }
        : {}),
    });
  }
  return rules;
}

function parseCronSpecFromIr(
  raw: unknown,
  pathPrefix: readonly string[],
): CronRuleSpec {
  if (!isRecord(raw)) {
    throw new PixelDslError([
      createIssue("INVALID_IR", pathPrefix, {
        value: "spec debe ser un objeto",
      }),
    ]);
  }

  if (!isDiasRegla(raw["dias"])) {
    throw new PixelDslError([
      createIssue("INVALID_IR", [...pathPrefix, "dias"], {
        value: `valor de dias no reconocido (${String(raw["dias"])})`,
      }),
    ]);
  }

  if (
    typeof raw["inicioMinHora"] !== "number" ||
    typeof raw["inicioMaxHora"] !== "number" ||
    typeof raw["duracionHoras"] !== "number" ||
    typeof raw["terminarComoTardeHora"] !== "number"
  ) {
    throw new PixelDslError([
      createIssue("INVALID_IR", pathPrefix, {
        value: "faltan campos numéricos obligatorios en spec",
      }),
    ]);
  }

  const minutoRaw = raw["minuto"] ?? "en_punto";
  if (!isMinutoRegla(minutoRaw)) {
    throw new PixelDslError([
      createIssue("INVALID_IR", [...pathPrefix, "minuto"], {
        value: `valor de minuto inválido (${String(minutoRaw)})`,
      }),
    ]);
  }

  const terminarComoProntoRaw = raw["terminarComoProntoHora"];
  if (
    terminarComoProntoRaw !== undefined &&
    terminarComoProntoRaw !== null &&
    typeof terminarComoProntoRaw !== "number"
  ) {
    throw new PixelDslError([
      createIssue("INVALID_IR", [...pathPrefix, "terminarComoProntoHora"], {
        value: "terminarComoProntoHora debe ser número o null",
      }),
    ]);
  }

  const pausaMin =
    typeof raw["pausaMinHoras"] === "number"
      ? raw["pausaMinHoras"]
      : typeof raw["pausaHoras"] === "number"
        ? raw["pausaHoras"]
        : 0;
  const pausaMax =
    typeof raw["pausaMaxHoras"] === "number"
      ? raw["pausaMaxHoras"]
      : typeof raw["pausaHoras"] === "number"
        ? raw["pausaHoras"]
        : pausaMin;

  const draft: CronRuleDraft = {
    dias: raw["dias"],
    inicioMinHora: raw["inicioMinHora"],
    inicioMaxHora: raw["inicioMaxHora"],
    duracionHoras: raw["duracionHoras"],
    pausaHoras: typeof raw["pausaHoras"] === "number" ? raw["pausaHoras"] : pausaMin,
    pausaMinHoras: pausaMin,
    pausaMaxHoras: pausaMax,
    ...(typeof raw["pausaEnMedio"] === "boolean"
      ? { pausaEnMedio: raw["pausaEnMedio"] }
      : {}),
    ...(typeof terminarComoProntoRaw === "number"
      ? { terminarComoProntoHora: terminarComoProntoRaw }
      : {}),
    terminarComoTardeHora: raw["terminarComoTardeHora"],
    minuto: minutoRaw,
    margenMaxMinutos:
      typeof raw["margenMaxMinutos"] === "number" ? raw["margenMaxMinutos"] : 0,
    minimizarFranjas: parseMinimizeRules(raw["minimizarFranjas"], [
      ...pathPrefix,
      "minimizarFranjas",
    ]),
  };

  const { spec, issues } = validateCronDraft(draft);
  if (!spec || issues.length > 0) {
    throw new PixelDslError(issues);
  }
  return spec;
}

/**
 * Recompiles a canonical IR v1 document (JSON string or object) back into a verified
 * `CompiledPixelFunction` (Zod `fromJSONSchema` lossless round-trip pattern).
 */
export function importarFuncionDesdeIR(
  input: string | IrDocumentV1,
): ExportablePixelFunction {
  let raw: unknown;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch (err) {
      throw new PixelDslError([
        createIssue("INVALID_IR", [], {
          value: `JSON inválido (${err instanceof Error ? err.message : String(err)})`,
        }),
      ]);
    }
  } else {
    raw = input;
  }

  if (!isRecord(raw)) {
    throw new PixelDslError([
      createIssue("INVALID_IR", [], { value: "el documento IR debe ser un objeto JSON" }),
    ]);
  }

  if (raw["kind"] !== "pixel_dsl_ir") {
    throw new PixelDslError([
      createIssue("INVALID_IR", ["kind"], {
        value: `kind esperado "pixel_dsl_ir", recibido "${String(raw["kind"])}"`,
      }),
    ]);
  }

  if (raw["schemaVersion"] !== EXPORT_SCHEMA_VERSION) {
    throw new PixelDslError([
      createIssue("INVALID_IR", ["schemaVersion"], {
        value: `versión de esquema no soportada (${String(raw["schemaVersion"])}), se esperaba ${EXPORT_SCHEMA_VERSION}`,
      }),
    ]);
  }

  const nombre = raw["nombre"];
  if (typeof nombre !== "string" || nombre.trim().length === 0) {
    throw new PixelDslError([
      createIssue("INVALID_IR", ["nombre"], {
        value: "nombre debe ser un string no vacío",
      }),
    ]);
  }

  const artefacto = raw["artefacto"];
  if (!isArtifactName(artefacto)) {
    throw new PixelDslError([
      createIssue("UNKNOWN_ARTIFACT", ["artefacto"], { value: String(artefacto) }),
    ]);
  }

  const dominio = raw["dominio"];
  if (dominio === "crons") {
    const spec = parseCronSpecFromIr(raw["spec"], ["spec"]);
    return createCompiledCronFunction(nombre, artefacto, spec);
  }

  if (dominio === "crons_grupo") {
    const rawSpec = raw["spec"];
    if (!isRecord(rawSpec)) {
      throw new PixelDslError([
        createIssue("INVALID_IR", ["spec"], { value: "spec de grupo debe ser un objeto" }),
      ]);
    }
    const rawDias = rawSpec["dias"];
    if (!Array.isArray(rawDias) || !rawDias.every(isDiaSemana)) {
      throw new PixelDslError([
        createIssue("INVALID_IR", ["spec", "dias"], {
          value: "dias debe ser un array de días de la semana válidos",
        }),
      ]);
    }
    const plantilla = parseCronSpecFromIr(rawSpec["plantilla"], ["spec", "plantilla"]);
    const minimizarFranjas = parseMinimizeRules(rawSpec["minimizarFranjas"], [
      "spec",
      "minimizarFranjas",
    ]);

    const rawEndRules = rawSpec["diasConFinEntre"] ?? [];
    if (!Array.isArray(rawEndRules)) {
      throw new PixelDslError([
        createIssue("INVALID_IR", ["spec", "diasConFinEntre"], {
          value: "diasConFinEntre debe ser un array",
        }),
      ]);
    }
    const diasConFinEntre: GroupDayEndWindowRule[] = [];
    for (let i = 0; i < rawEndRules.length; i++) {
      const r = rawEndRules[i];
      if (
        !isRecord(r) ||
        typeof r["cantidad"] !== "number" ||
        typeof r["desdeHora"] !== "number" ||
        typeof r["hastaHora"] !== "number"
      ) {
        throw new PixelDslError([
          createIssue("INVALID_IR", ["spec", "diasConFinEntre", String(i)], {
            value: "regla diasConFinEntre mal formada",
          }),
        ]);
      }
      diasConFinEntre.push({
        cantidad: r["cantidad"],
        desdeHora: r["desdeHora"],
        hastaHora: r["hastaHora"],
      });
    }

    const { spec, issues } = validateCronGroupSpec(rawDias, plantilla, {
      sinRepetirInicioExacto: Boolean(rawSpec["sinRepetirInicioExacto"]),
      sinRepetirPausaExacta: Boolean(rawSpec["sinRepetirPausaExacta"]),
      minimizarFranjas,
      diasConFinEntre,
    });
    if (!spec || issues.length > 0) {
      throw new PixelDslError(issues);
    }
    return createCompiledCronGroupFunction(nombre, artefacto, spec);
  }

  throw new PixelDslError([
    createIssue("INVALID_IR", ["dominio"], {
      value: `dominio no soportado (${String(dominio)})`,
    }),
  ]);
}

export function importarFuncionDesdeIRSeguro(
  input: string | IrDocumentV1,
): SafeCompileResult<ExportablePixelFunction> {
  try {
    return Object.freeze({
      success: true,
      data: importarFuncionDesdeIR(input),
    });
  } catch (err) {
    if (err instanceof PixelDslError) {
      return Object.freeze({ success: false, error: err });
    }
    throw err;
  }
}
