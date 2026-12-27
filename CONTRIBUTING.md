# Contributing to pixel-dsl

¡Gracias por tu interés en contribuir a **pixel-dsl**! Antes de enviar cambios, revisa [AGENTS.md](./AGENTS.md) y la documentación de desarrollo en [`docs/developer/`](./docs/developer/explicacion.md).

---

## Principios que toda contribución debe respetar

1. **Separación estricta de capas:** `src/core/` y `src/fluent/` nunca importan `tui` ni lógica de pantalla.
2. **Inmutabilidad y determinismo:** los builders son inmutables y toda aleatoriedad pasa por PRNG con semilla (`createPrng`).
3. **Compilación estricta antes de ejecutar:** las combinaciones imposibles fallan en `.compilar()` / `.compilarSeguro()`, nunca en runtime visual.
4. **Pixel art real, nunca ncurses:** los nuevos artefactos se dibujan sobre `PixelBuffer` RGBA y `drawImage`, sin bordes `drawBox`.
5. **Sintaxis borrable nativa de Node 24:** respeta `erasableSyntaxOnly` y `verbatimModuleSyntax` en `tsconfig.json`.

---

## Flujo de contribución

1. **Haz Fork** del repositorio en GitHub.
2. **Clona** tu fork en local:
   ```bash
   git clone https://github.com/<tu-usuario>/pixel-dsl.git
   cd pixel-dsl
   npm install
   ```
3. **Crea una rama** descriptiva para tu cambio:
   ```bash
   git checkout -b feat/mi-nueva-regla
   ```
4. **Implementa y documenta:**
   * Si añades una nueva regla, sigue el [Tutorial de Developer](./docs/developer/tutorial.md).
   * Si añades un nuevo artefacto pixel art, sigue las [Guías de Developer](./docs/developer/guias.md).
   * Actualiza la documentación Diátaxis correspondiente en `docs/usuario/` y/o `docs/developer/`.
5. **Verifica tipos y tests** (deben pasar sin errores):
   ```bash
   npm run check
   ```
6. **Haz commit** con un mensaje claro (estilo Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`) y abre un **Pull Request** contra `main`.

---

## Reportar errores o proponer ideas

* Abre un [Issue en GitHub](https://github.com/rafaelcalleja/pixel-dsl/issues) describiendo el escenario, las reglas del DSL usadas y, si aplica, la semilla (`seed`) que reproduce el problema.
