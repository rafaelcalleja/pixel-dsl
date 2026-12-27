# AGENTS.md

Guía atemporal de arquitectura, propósito y convenciones para agentes y contribuidores que trabajen en **pixel-dsl**.

> **Nota sobre atemporalidad:** este documento describe el origen, la filosofía, la estructura y los invariantes que deben mantenerse verdaderos a lo largo de la evolución del proyecto. No depende de recuentos de tests, detalles efímeros de un ejemplo concreto ni números de línea.

---

## 1. De dónde nace este proyecto

**pixel-dsl** nace de la convergencia de tres principios:

1. **Desarrollo Dirigido por Arte (*Art-Driven Development*):** una función no es solo lógica invisible detrás de un formulario; es una **caja negra representada por un artefacto en pixel art**. El artefacto define la metáfora de disparo (ej. tirar de la palanca), la visualización del cálculo (ej. giro de rodillos) y la presentación del resultado.
2. **Lenguaje legible pero determinista:** el usuario expresa reglas de dominio con una interfaz fluida en español cercana al lenguaje natural, pero construida sobre una **taxonomía cerrada**. Ninguna frase ambigua o combinación imposible puede compilar.
3. **Arquitectura de DSL interno inspirada en Zod:** la separación entre núcleo puro, API fluida inmutable, errores localizados, combinadores de composición y verificación dual (tipos en compilación + invariantes en runtime) replica la disciplina de librerías DSL modernas en TypeScript.

---

## 2. Estructura del repositorio y qué va en cada parte

```text
pixel-dsl/
├── README.md                  # Entrada principal y mapa de la documentación
├── AGENTS.md                  # Este documento: origen, fronteras y principios atemporales
├── package.json               # Manifiesto ESM, scripts y dependencias mínimas
├── tsconfig.json              # Tipado estricto y sintaxis borrable compatible con Node nativo
├── docs/                      # Documentación Diátaxis separada por audiencia
│   ├── usuario/               # Quien compone y ejecuta funciones con el DSL
│   │   ├── tutorial.md        # Aprendizaje guiado paso a paso
│   │   ├── guias.md           # Recetas prácticas orientadas a tareas
│   │   ├── referencia.md      # Taxonomía, opciones y controles
│   │   └── explicacion.md     # Conceptos y modelo mental
│   └── developer/             # Quien extiende el framework
│       ├── tutorial.md        # Cómo añadir una regla de principio a fin
│       ├── guias.md           # Cómo crear artefactos, combinadores, tests e idiomas
│       ├── referencia.md      # Contratos entre capas y utilidades internas
│       └── explicacion.md     # Origen, decisiones de arquitectura y porqués
└── src/
    ├── index.ts               # Única fachada pública (re-exporta las capas estables)
    ├── locales/               # Diccionarios de mensajes de error deterministas por idioma
    ├── core/                  # Motor puro del dominio (CERO dependencias de UI/terminal)
    ├── fluent/                # Capa DSL encadenable e inmutable (builders y combinadores)
    ├── art/                   # Motor de pixel art RGBA y catálogo de artefactos TUI
    ├── examples/              # Ejemplos ejecutables que solo consumen la API pública
    └── __tests__/             # Verificación integral: compilación, tipos, solver, grupos y TUI
```

### Qué pertenece a cada carpeta de `src/`

* **`src/locales/` — Textos de diagnóstico.**
  Contiene exclusivamente los códigos de error (`IssueCode`) y sus mensajes legibles por idioma. No contiene lógica de validación ni estado.

* **`src/core/` — Núcleo determinista del dominio.**
  Contiene la representación intermedia (IR) de las reglas, la validación de sintaxis y satisfacibilidad en compilación, el modelo de errores estructurados, utilidades de tipado (`AssertEqual`), el generador pseudoaleatorio con semilla, los solvers caja negra, los verificadores independientes y los combinadores de agrupación.
  **Nunca importa `tui` ni conoce detalles de pantalla.**

* **`src/fluent/` — Taxonomía encadenable (Fluent API).**
  Envuelve `src/core/` ofreciendo una interfaz declarativa, inmutable y guiada por tipos en español (builders individuales y combinadores de grupo). Traduce llamadas legibles a borradores de `core/` y delega la compilación determinista.
  **No contiene algoritmos de resolución ni renderizado.**

* **`src/art/` — Capa Art-Driven (pixel art real sobre `tui`).**
  Contiene el framebuffer RGBA genérico, el contrato y registro de artefactos (`PixelArtifact`), y una subcarpeta por cada artefacto pixel art (separando máquina de estados, renderizado de píxeles y vista `tui`).
  **Consume `CompiledPixelFunction` como caja negra (`ejecutar` y `verificar`); nunca reimplementa reglas de negocio.**

* **`src/examples/` — Casos de uso reales.**
  Define funciones concretas usando únicamente la fachada pública (`src/index.ts`). Sirven a la vez como demostraciones ejecutables y pruebas vivas de ergonomía del DSL.

* **`src/__tests__/` — Disciplina de verificación.**
  Cubre cinco ejes complementarios:
  1. Inmutabilidad y pruebas de tipos en compilación (`AssertEqual` + `@ts-expect-error`).
  2. Errores estructurados y detección de reglas imposibles al compilar.
  3. Invariantes del solver sobre múltiples semillas y reproducibilidad exacta.
  4. Reglas y composición a nivel de grupo.
  5. Comportamiento visual e interactivo en TUI headless (incluyendo la ausencia de bordes ncurses).

---

## 3. Principios arquitectónicos invariantes

Cualquier cambio futuro debe preservar estas reglas:

1. **Dirección de dependencias estricta:**
   `locales` ← `core` ← `fluent`
   `core` ← `art` (y `tui` solo entra en `art` y tests de TUI)
   `examples` solo importa desde `src/index.ts`.
2. **Inmutabilidad total en builders y salidas:**
   Encadenar métodos nunca muta un builder existente; las especificaciones y soluciones compiladas se congelan (`Object.freeze`).
3. **Fallo temprano y determinista al compilar:**
   Toda contradicción entre reglas o espacio de soluciones vacío debe rechazarse en `.compilar()` / `.compilarSeguro()`, jamás fallando a medias durante una animación visual.
4. **Separación entre resolver y verificar:**
   Todo dominio y combinador mantiene un verificador independiente que comprueba cualquier salida contra la especificación compilada sin asumir cómo fue generada.
5. **Determinismo reproducible:**
   Toda fuente de aleatoriedad (resolución, reparto de márgenes, pesos probabilísticos, sub-semillas de grupo y animaciones de giro) debe derivarse de una semilla explícita o trazable.
6. **Arte pixel art genuino, nunca ncurses:**
   Los artefactos se dibujan píxel a píxel sobre buffers RGBA (`createImage` / `drawImage`), evitando marcos de cajas administrativas (`drawBox`). Deben funcionar tanto en terminales gráficos nativos como en modo half-block RGB y soportar tamaños configurables e `inline`.
7. **Composición sobre duplicación:**
   Las reglas que operan sobre conjuntos (como semanas o lotes) se modelan como combinadores reutilizables que envuelven plantillas atómicas, no duplicando lógica dentro del caso unitario.
8. **TypeScript nativo borrable:**
   Mantener compatibilidad directa con ejecución nativa en Node (`erasableSyntaxOnly`, `verbatimModuleSyntax`, extensiones `.ts` en imports relativos).

---

## 4. Dónde consultar más detalle

* Conceptos y guía de uso del DSL: [`docs/usuario/`](./docs/usuario/explicacion.md)
* Arquitectura, contratos y guías de extensión: [`docs/developer/`](./docs/developer/explicacion.md)
* Comando único de validación tras cualquier cambio: `npm run check`
