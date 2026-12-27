## 1.0.0 (2026-12-27)

### Features

* **export:** add pluggable multi-target export layer and semantic-release CI ([ce1a7a1](https://github.com/rafaelcalleja/pixel-dsl/commit/ce1a7a157667f249ddaf5c432fddfb12621b432f))

### Bug Fixes

* **export:** avoid GCC 14 -Wrestrict warning in generated C99 code ([efbba58](https://github.com/rafaelcalleja/pixel-dsl/commit/efbba584e65d37f490ee3ca20a42a5e30168f7b9))

# Changelog

Todos los cambios relevantes de **pixel-dsl** se documentan en este archivo.

## [0.1.0] - 2026-12-27

### Added
* **Core determinista (`src/core/`):** motor de validación y satisfacibilidad en compilación, errores estructurados (`PixelDslError` / `SafeCompileResult`), PRNG con semilla, solver caja negra con verificador independiente y combinador semanal (`agruparPorDias`).
* **DSL Interno Fluent (`src/fluent/`):** `definirFuncion` y `agruparPorDias` inmutables en español con verificación de reglas obligatorias en compilación (`AssertEqual` / guarda contravariante), soporte para márgenes de minutos repartidos, pausas variables, reglas ponderadas (`minimizarFranja`) y restricciones de fin por día (`diasConFinEntre`).
* **Motor Pixel Art RGBA (`src/art/`):** `PixelBuffer` 16-bit con fuente bitmap 3×5, sprites, brillo y renderizado mediante `drawImage` de `tui` (gráficos Kitty/Ghostty nativos + fallback automático half-block RGB sin cajas ncurses).
* **Artefacto Tragaperras:** tirada animada de 3 segundos, palanca articulada, 4 rodillos con iconos pixel art, barra horaria 24h, navegación semanal (`←`/`→`/`Tab`), tamaños configurables (`cuarto`, `mediano`, `full`, `{ columns, rows }`) y modo `inline`.
* **Documentación Diátaxis y guías:** `docs/usuario/`, `docs/developer/`, `AGENTS.md`, `CONTRIBUTING.md`, `LICENSE` y `README.md`.
