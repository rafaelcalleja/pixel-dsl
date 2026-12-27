import { createIssue, PixelDslError } from "../../core/errors.ts";

/**
 * Deterministic ASCII slug suitable for filenames and C/JS identifiers.
 */
export function slugifyName(raw: string, fallback = "pixel-function"): string {
  const normalized = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized.length > 0 ? normalized : fallback;
}

/**
 * Converts a name to a valid C/JS snake_case identifier.
 */
export function toIdentifier(raw: string, fallback = "pixel_function"): string {
  const base = slugifyName(raw, fallback).replace(/-/g, "_");
  return /^[0-9]/.test(base) ? `fn_${base}` : base;
}

/**
 * Ensures exported virtual file paths are safe, normalized relative paths (no traversal).
 */
export function assertSafeRelativePath(path: string, exporterName: string): string {
  const trimmed = path.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    trimmed.includes("\0") ||
    trimmed.split(/[\\/]+/).some((seg) => seg === "..")
  ) {
    throw new PixelDslError([
      createIssue("INVALID_EXPORTER", ["ruta"], {
        field: exporterName,
        value: `ruta relativa insegura "${path}"`,
      }),
    ]);
  }
  return trimmed.replace(/\\/g, "/");
}
