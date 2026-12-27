# Guías Prácticas de Developer (How-to)

Recetas concretas para extender el framework con nuevos artefactos visuales, combinadores, pruebas o idiomas.

---

## Cómo crear un nuevo artefacto pixel art (sin ncurses)

Todo artefacto visual vive en `src/art/<nombre-artefacto>/` e implementa la interfaz `PixelArtifact` definida en `src/art/types.ts`.

1. **Registra el nombre del artefacto** en el tipo unión `ArtifactName` (`src/core/core.ts`). Así TypeScript ofrece autocompletado y rechaza nombres desconocidos en `definirFuncion({ artefacto: ... })`.
2. **Dibuja sobre `PixelBuffer` (RGBA puro):**
   * Usa las primitivas de `src/art/pixel-buffer.ts` (`bevelRect`, `drawPixelDisc`, `drawGlow`, `blitPixelSprite`, `drawPixelText`, `upscaleNearest`).
   * **Prohibido usar `drawBox` u otros bordes estilo ncurses** para dibujar el artefacto: el arte debe renderizarse como píxeles RGBA y presentarse mediante `createImage` / `updateImage` / `drawImage` de `tui` (que renderiza gráficos nativos Kitty/Ghostty y cae automáticamente a half-blocks RGB de 24 bits en el resto de terminales).
3. **Separa la máquina de estados del renderizado:**
   * `machine.ts`: estado puro, temporización y llamadas a `fn.ejecutar` / `fn.verificar`.
   * `pixel-art.ts`: función pura `(state, timeMs, targetBuffer) => PixelBuffer`.
   * `view.ts`: adaptador `AppOptions` compatible con `runApp` y `createTestApp`, soportando tamaños configurables y modo `inline`.
4. **Registra el artefacto** en `src/art/registry.ts` (o vía `registrarArtefacto(...)`).
5. **Añade tests headless** usando `createTestApp` de `tui`:
   * Comprueba que no existen caracteres de borde ncurses (`/[╭╮╰╯╔╗╚╝]/`).
   * Comprueba que `app.graphics()` emite secuencias Kitty con `graphics: true` y half-blocks RGB (`/[▀▄]/`) en modo estándar.
   * Verifica la mutación real del `PixelBuffer` entre fases de animación.

---

## Cómo añadir una nueva regla a nivel de grupo

Las reglas que relacionan varios elementos de una agrupación (como `agruparPorDias`) pertenecen a la capa de grupo, no a la plantilla individual:

1. Añade el campo de configuración en `CronGroupSpec` (`src/core/group.ts`).
2. Valida su satisfacibilidad conjunta en `validateCronGroupSpec`.
3. Aplícala en `solveCronGroupSpec` y compruébala independientemente en `verifyCronGroupSolution`.
4. Expón el método inmutable en `CronGroupBuilder` (`src/fluent/group-builder.ts`).
5. Cubre compilación, invariantes multi-tirada y comportamiento en TUI dentro de `src/__tests__/group.test.ts`.

---

## Cómo escribir tests de tipos en compilación (patrón Zod)

El proyecto valida el contrato de tipos durante `npm run test:types` (`tsc --noEmit`) usando las utilidades de `src/core/util.ts`:

* **Igualdad estricta de tipos:** usa `AssertEqual<A, B>` y `assertEqual<A, B>(true)` para garantizar que la inferencia del DSL coincide exactamente con el tipo esperado.
* **Pruebas negativas (lo que NO debe compilar):** usa `// @ts-expect-error` encima de llamadas inválidas (reglas obligatorias faltantes, tokens fuera de taxonomía o artefactos inexistentes). Si en el futuro alguien afloja un tipo y esa línea deja de dar error, `tsc --noEmit` fallará automáticamente.

---

## Cómo mantener compatibilidad con Node 24 nativo sin bundler

El `tsconfig.json` activa `erasableSyntaxOnly: true` y `verbatimModuleSyntax: true`:

* Importa tipos siempre con `import type { ... }`.
* Usa extensiones `.ts` en imports relativos.
* No uses sintaxis TypeScript que requiera transformación en runtime (`enum`, `namespace`, propiedades declaradas en parámetros de constructor). Usa uniones de literales (`type X = "a" | "b"`) y objetos `Object.freeze(...)`.

---

## Cómo añadir un nuevo idioma en `locales/`

1. Crea `src/locales/<codigo>.ts` implementando el mismo diccionario tipado `Record<IssueCode, (ctx: IssueTemplateContext) => string>` que `src/locales/es.ts`.
2. TypeScript garantiza en compilación que no falte ningún código de error por traducir.
