/**
 * Closed catalog of built-in export strategy identifiers.
 * Modeled after Style Dictionary's `lib/enums/formats.js` with `erasableSyntaxOnly` compatibility.
 */
export const EXPORT_STRATEGIES = Object.freeze({
  irJson: "ir-json",
  crontab: "crontab",
  js: "js",
  c99: "c99",
} as const);

export type BuiltinExportStrategy =
  (typeof EXPORT_STRATEGIES)[keyof typeof EXPORT_STRATEGIES];

export const EXPORT_SCHEMA_VERSION = 1 as const;
