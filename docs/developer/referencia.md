# Referencia de Developer: Contratos y Fronteras Internas

Referencia atemporal de las interfaces, invariantes y contratos entre las capas del framework.

---

## Mapa de capas (`src/`)

| Capa | Ruta | Dependencias permitidas | Responsabilidad |
| :--- | :--- | :--- | :--- |
| **Locales** | `src/locales/` | Ninguna | Diccionarios de mensajes de error deterministas indexados por `IssueCode`. |
| **Core** | `src/core/` | `src/locales/` (sin `tui`) | IR de reglas, validación de satisfacibilidad, errores estructurados, PRNG con semilla, solver caja negra, verificador independiente y combinadores de grupo. |
| **Fluent** | `src/fluent/` | `src/core/` | Builders inmutables encadenables con estado de tipos en compilación (taxonomía orientada a legibilidad). |
| **Art** | `src/art/` | `src/core/`, `tui` | Motor de framebuffer RGBA puro, registro de artefactos pixel art y máquinas de estados/vistas interactivas. |
| **Examples** | `src/examples/` | `src/index.ts` | Casos de uso ejecutables que consumen únicamente la API pública. |
| **Tests** | `src/__tests__/` | `src/index.ts`, `tui` (`createTestApp`), `node:test` | Validación de tipos en compilación, errores de compilación, invariantes estadísticos/deterministas y regresiones TUI headless. |

> **Frontera estricta:** `src/core/` y `src/fluent/` nunca importan `tui` ni contienen lógica de presentación. Toda la lógica de dominio debe poder compilarse, ejecutarse y verificarse sin terminal.

---

## Contratos principales

### `CompiledPixelFunction<TArtifact, TDomain, TSpec, TOutput>` (`src/core/core.ts`)
Contrato universal de cualquier función compilada (individual o agrupada):
* `kind`: `"pixel_function"`
* `nombre`: etiqueta legible de la función.
* `artefacto`: identificador tipado del artefacto visual (`ArtifactName`).
* `dominio`: dominio de salida (`DomainName`).
* `spec`: especificación inmutable compilada.
* `reglasLegibles`: descripción textual de las reglas compiladas.
* `espacioSoluciones`: cardinalidad exacta del espacio válido.
* `ejecutar(options?: { seed?: number }): TOutput`: resolución determinista caja negra.
* `verificar(output: TOutput): VerificationResult`: validación independiente de todos los invariantes.

### `PixelDslError` y `SafeCompileResult<T>` (`src/core/errors.ts`)
Modelados 1:1 sobre `ZodError` y `safeParse`:
* `PixelDslError.issues`: lista inmutable de `PixelDslIssue` (`{ code, path, message, details }`).
* `PixelDslError.flatten()`: agrupa errores globales (`formErrors`) y por campo (`fieldErrors`).
* `SafeCompileResult<T>`: unión discriminada `{ success: true; data: T } | { success: false; error: PixelDslError }`.

### `CronFunctionBuilder` y `CronGroupBuilder` (`src/fluent/`)
* **Inmutabilidad:** cada método retorna una nueva instancia; nunca mutan estado compartido.
* **Guarda de tipos contravariante:** `CronFunctionBuilder` rastrea qué cláusulas obligatorias han sido declaradas y bloquea `.compilar()` en tiempo de compilación hasta completarlas.
* **Doble modo de compilación:** `.compilar()` (lanza `PixelDslError`) y `.compilarSeguro()` (retorna `SafeCompileResult`).

### `PixelBuffer` y `PixelArtifact` (`src/art/`)
* `PixelBuffer`: buffer RGBA (`width`, `height`, `Uint8Array`) independiente de terminal.
* `PixelArtifact`: contrato plug-and-play para registrar cualquier máquina pixel art (`id`, `titulo`, `createAppOptions`).
* `crearAppDeFuncion(fn, options)` / `lanzarFuncion(fn, options)`: infieren automáticamente el tipo de salida `TOutput` desde la función pasada, sin casts manuales.

### Utilidades de verificación de tipos (`src/core/util.ts`)
* `AssertEqual<T, U>` / `assertEqual<A, B>(val)`: aserción estricta de equivalencia de tipos en compilación (patrón Zod).
* `createPrng(seed)`: generador pseudoaleatorio determinista de 32 bits (Mulberry32).
