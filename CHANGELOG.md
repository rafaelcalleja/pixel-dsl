# Changelog

Todos los cambios relevantes de **pixel-dsl** se documentan en este archivo.

## [0.1.0] - 2026-12-27

### Added
* **Core determinista (`src/core/`):** motor de validación y satisfacibilidad en compilación, errores estructurados (`PixelDslError` / `SafeCompileResult`), PRNG con semilla, solver caja negra con verificador independiente y combinador semanal (`agruparPorDias`).
* **DSL Interno Fluent (`src/fluent/`):** `definirFuncion` y `agruparPorDias` inmutables en español con verificación de reglas obligatorias en compilación (`AssertEqual` / guarda contravariante), soporte para márgenes de minutos repartidos, pausas variables, reglas ponderadas (`minimizarFranja`) y restricciones de fin por día (`diasConFinEntre`).
* **Motor Pixel Art RGBA (`src/art/`):** `PixelBuffer` 16-bit con fuente bitmap 3×5, sprites, brillo y renderizado mediante `drawImage` de `tui` (gráficos Kitty/Ghostty nativos + fallback automático half-block RGB sin cajas ncurses).
* **Artefacto Tragaperras:** tirada animada de 3 segundos, palanca articulada, 4 rodillos con iconos pixel art, barra horaria 24h, navegación semanal (`←`/`→`/`Tab`), tamaños configurables (`cuarto`, `mediano`, `full`, `{ columns, rows }`) y modo `inline`.
* **Documentación Diátaxis y guías:** `docs/usuario/`, `docs/developer/`, `AGENTS.md`, `CONTRIBUTING.md`, `LICENSE` y `README.md`.
