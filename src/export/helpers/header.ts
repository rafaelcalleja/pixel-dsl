/**
 * Shared deterministic file header helper (no timestamps by default,
 * mirroring Style Dictionary's `formatHelpers/fileHeader.js`).
 */
export function formatExportHeader(
  commentPrefix: string,
  meta: {
    readonly nombre: string;
    readonly estrategia: string;
    readonly schemaVersion: number;
  },
): string {
  const lines = [
    `${commentPrefix} Generado por pixel-dsl (estrategia=${meta.estrategia}, schemaVersion=${meta.schemaVersion})`,
    `${commentPrefix} Función: ${meta.nombre}`,
    `${commentPrefix} No editar manualmente: regenerar desde la especificación compilada.`,
  ];
  return `${lines.join("\n")}\n\n`;
}
