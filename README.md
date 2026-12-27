<p align="center">
  <img src="assets/slot-machine-hero.png" width="460" alt="pixel-dsl — 16-bit Pixel Art Slot Machine Function" />
</p>

<h1 align="center">PIXEL-DSL</h1>

<p align="center">
  <em>Desarrollo Dirigido por Arte: DSL interno determinista en TypeScript compilado en funciones pixel art sobre terminal.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/github/license/rafaelcalleja/pixel-dsl?style=flat-square&color=06d6a0" alt="License: MIT" />
  <img src="https://img.shields.io/github/last-commit/rafaelcalleja/pixel-dsl?style=flat-square&color=ffd166" alt="Last Commit" />
  <img src="https://img.shields.io/github/languages/top/rafaelcalleja/pixel-dsl?style=flat-square&color=4cc9f0" alt="Top Language" />
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
</p>

<p align="center">
  <em>Construido con:</em>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6.svg?style=flat-square&logo=TypeScript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-339933.svg?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/tui-Pixel%20RGBA-ff3b5c.svg?style=flat-square" alt="tui" />
</p>

---

## 📍 Tabla de Contenidos

- [✨ Visión General](#-visión-general)
- [👾 Características](#-características)
- [📚 Documentación (Diátaxis)](#-documentación-diátaxis)
- [📁 Estructura del Proyecto](#-estructura-del-proyecto)
- [🚀 Primeros Pasos](#-primeros-pasos)
  - [☑️ Prerrequisitos](#️-prerrequisitos)
  - [⚙️ Instalación](#️-instalación)
  - [🤖 Uso](#-uso)
  - [🧪 Tests](#-tests)
- [📌 Roadmap](#-roadmap)
- [🔰 Contribuir](#-contribuir)
- [🎗 Licencia](#-licencia)
- [🙌 Agradecimientos](#-agradecimientos)

---

## ✨ Visión General

**pixel-dsl** es un framework de **Desarrollo Dirigido por Arte** (*Art-Driven Development*): en lugar de esconder funciones detrás de formularios o cajas ncurses, cada función se modela como una **caja negra en pixel art 16-bit** (como una máquina tragaperras cuya palanca dispara el cálculo y cuyos rodillos giran hasta revelar un resultado verificado).

Por debajo, la lógica se declara mediante un **DSL interno (Fluent API) en TypeScript** inspirado en la arquitectura de **Zod**: una taxonomía cerrada y legible en español que compila de forma 100 % determinista, rechaza reglas imposibles antes de ejecutar y verifica cada tirada de forma independiente.

<p align="center">
  <img src="assets/slot-machine-showcase.png" width="100%" alt="Flujo visual: 1. IDLE -> 2. PULL -> 3. JACKPOT" />
</p>

```ts
import {
  agruparPorDias,
  definirFuncion,
  DIAS_LABORALES,
  lanzarFuncion,
} from "./src/index.ts";

// 1. Reglas duras de 1 día
const plantillaDia = definirFuncion({
  nombre: "Jornada Diaria",
  artefacto: "tragaperras",
  salida: "crons",
})
  .dias("laborales")
  .inicioEntre("04:00", "06:00")
  .minuto("aleatorio")
  .duracionHoras(8)
  .margenMinutos(5)
  .pausaEntreHoras(1, 10)
  .terminarComoPronto("17:00")
  .terminarComoTarde("23:00");

// 2. Combinador semanal (L-V -> 10 bloques / 20 crons)
const tragaperrasSemana = agruparPorDias({
  nombre: "Semana Laboral (L-V)",
  artefacto: "tragaperras",
  dias: DIAS_LABORALES,
  porDia: plantillaDia,
})
  .sinRepetirInicioExacto()
  .minimizarFranja("09:00", "18:00", { peso: 0.9, toleranciaMinutos: 60 })
  .diasConFinEntre({ cantidad: 1, desde: "19:00", hasta: "20:00" })
  .compilar();

lanzarFuncion(tragaperrasSemana, { tamano: "cuarto", modo: "inline" });
```

---

## 👾 Características

| | Característica | Descripción |
| :--- | :--- | :--- |
| 🎨 | **Pixel Art 16-bit Real (sin ncurses)** | Framebuffer RGBA propio (`PixelBuffer`) renderizado vía `drawImage` de `tui`: gráficos nativos en Kitty/Ghostty y píxeles RGB half-block (`▀`/`▄`) en cualquier otra terminal. |
| 🧩 | **DSL Interno Determinista (estilo Zod)** | Builders inmutables con tipado estricto en español, autocompletado nativo, `.compilar()` / `.compilarSeguro()` y errores estructurados en `locales/`. |
| 🎰 | **Caja Negra Verificada y Reproducible** | Solver con PRNG por semilla (`seed`), verificador independiente (`.verificar()`), reglas duras, reglas ponderadas (`peso`) y combinadores componibles (`agruparPorDias`). |
| 🖥️ | **Tamaños Configurables y Modo `inline`** | Presets `cuarto`, `mediano`, `full` o `{ columns, rows }`, cambio en vivo con `1`/`2`/`3` y renderizado `inline` directo debajo del prompt. |
| 🧪 | **Testing Dual Nativo (Node 24)** | Cero bundler: `tsc --noEmit` (con `AssertEqual` y `@ts-expect-error`) + `node:test` + tests visuales headless con `createTestApp` de `tui`. |

---

## 📚 Documentación (Diátaxis)

La documentación sigue el marco **Diátaxis**, separando claramente **Usuario** y **Developer**:

### 👤 Para Usuarios (`docs/usuario/`)
* **Tutorial:** [docs/usuario/tutorial.md](./docs/usuario/tutorial.md) — Crea tu primera Pixel Art Function (1 día → semana L–V).
* **Guías (How-to):** [docs/usuario/guias.md](./docs/usuario/guias.md) — Modo `inline`, tamaños, semillas, márgenes, reglas ponderadas y subconjuntos de días.
* **Referencia:** [docs/usuario/referencia.md](./docs/usuario/referencia.md) — Taxonomía completa del DSL, controles de teclado y flags CLI.
* **Explicación:** [docs/usuario/explicacion.md](./docs/usuario/explicacion.md) — Desarrollo Dirigido por Arte, taxonomía cerrada y reglas duras frente a ponderadas.

### 🛠️ Para Developers (`docs/developer/`)
* **Tutorial:** [docs/developer/tutorial.md](./docs/developer/tutorial.md) — Cómo añadir una nueva regla de principio a fin.
* **Guías (How-to):** [docs/developer/guias.md](./docs/developer/guias.md) — Crear artefactos pixel art RGBA, reglas de grupo, tests de tipos e idiomas.
* **Referencia:** [docs/developer/referencia.md](./docs/developer/referencia.md) — Mapa de capas, fronteras estrictas y contratos internos.
* **Explicación:** [docs/developer/explicacion.md](./docs/developer/explicacion.md) — Origen del framework, inspiración 1:1 en Zod y decisiones atemporales.

### 🤖 Para Agentes
* **[AGENTS.md](./AGENTS.md)** — Guía atemporal con el origen conceptual, estructura del repositorio, qué pertenece a cada capa e invariantes arquitectónicos.

---

## 📁 Estructura del Proyecto

```text
pixel-dsl/
├── assets/                    # Imágenes pixel art generadas desde el motor RGBA
├── docs/
│   ├── usuario/               # Diátaxis para usuarios del DSL (tutorial, guías, referencia, explicación)
│   └── developer/             # Diátaxis para contribuidores (tutorial, guías, referencia, explicación)
├── src/
│   ├── index.ts               # Fachada pública única del framework
│   ├── locales/               # Mensajes de error deterministas por idioma (es.ts)
│   ├── core/                  # Motor puro: checks, errors, solver, group, core, util (sin UI)
│   ├── fluent/                # Builders inmutables encadenables y combinadores (Fluent API)
│   ├── art/                   # Framebuffer RGBA, registro y artefactos pixel art sobre tui
│   ├── examples/              # Ejemplos ejecutables (jornada diaria y semana L-V)
│   └── __tests__/             # Tests de tipos, compilador, solver, grupos y TUI headless
├── AGENTS.md                  # Guía arquitectónica atemporal para agentes
├── CHANGELOG.md               # Historial de versiones
├── CONTRIBUTING.md            # Guía de contribución
├── LICENSE                    # Licencia MIT
├── package.json
└── tsconfig.json
```

<details>
<summary><b>Índice de módulos de <code>src/</code></b></summary>

| Carpeta | Contenido |
| :--- | :--- |
| `src/locales/` | `es.ts` — Catálogo tipado de códigos de error y mensajes en español. |
| `src/core/` | `checks.ts`, `core.ts`, `errors.ts`, `group.ts`, `solver.ts`, `util.ts` — Compilación determinista, satisfacibilidad, PRNG con semilla, verificador independiente y combinador por días. |
| `src/fluent/` | `builder.ts`, `cron-builder.ts`, `group-builder.ts` — API fluida inmutable con validación estática de cláusulas obligatorias. |
| `src/art/` | `pixel-buffer.ts`, `registry.ts`, `types.ts`, `slot-machine/{machine,pixel-art,view}.ts` — Motor RGBA 16-bit, registro extensible y artefacto tragaperras. |
| `src/examples/` | `jornada-cron.ts`, `semana-cron.ts` — Casos de uso ejecutables con soporte CLI e `inline`. |
| `src/__tests__/` | `fluent.test.ts`, `compiler.test.ts`, `solver.test.ts`, `cron-format.test.ts`, `group.test.ts`, `slot-machine.tui.test.ts`. |

</details>

---

## 🚀 Primeros Pasos

### ☑️ Prerrequisitos

* **Node.js** `>= 24.0.0` (ejecuta TypeScript de forma nativa con strip-types).
* **npm** incluido con Node.js.

### ⚙️ Instalación

1. Clona el repositorio:
   ```bash
   git clone https://github.com/rafaelcalleja/pixel-dsl.git
   cd pixel-dsl
   ```
2. Instala las dependencias:
   ```bash
   npm install
   ```

### 🤖 Uso

```bash
# Tragaperras semanal (L-V) en modo inline a 1/4 de tamaño en tu terminal
npm run demo:semana:inline

# Tragaperras semanal en pantalla completa (teclas 1/2/3 cambian tamaño en vivo)
npm run demo:semana

# Tirada semanal por consola sin TUI (reproducible con --seed=100)
npm run demo:semana:cli

# Tragaperras de 1 día (inline o fullscreen)
npm run demo:inline
npm run demo
```

**Controles dentro de la tragaperras:** `Espacio` / `Enter` / clic para tirar de la palanca · `←` / `→` / `Tab` para cambiar de día · `1` / `2` / `3` para cambiar tamaño · `C` para copiar crons · `Q` / `Esc` para salir.

### 🧪 Tests

Ejecuta el chequeo estricto de tipos (`tsc --noEmit`) y toda la suite (`node --test`, incluyendo tests visuales headless con `createTestApp`):

```bash
npm run check
```

---

## 📌 Roadmap

- [x] Núcleo determinista con validación de satisfacibilidad, PRNG con semilla y verificador independiente.
- [x] DSL interno Fluent tipado en español (diario + combinador semanal `agruparPorDias`).
- [x] Motor pixel art RGBA 16-bit y artefacto `tragaperras` (Kitty graphics + half-block RGB, tamaños configurables e `inline`).
- [x] Documentación Diátaxis separada (Usuario / Developer) y `AGENTS.md` atemporal.
- [ ] Nuevos artefactos pixel art en el catálogo (p. ej. `ruleta`, `radar`, `caldero`).
- [ ] Capa opcional de gramática externa en texto plano (`.paf`) compilando sobre el mismo `core/`.
- [ ] Soporte multidioma adicional en `src/locales/` (`en.ts`).

---

## 🔰 Contribuir

¡Las contribuciones son bienvenidas! Consulta [CONTRIBUTING.md](./CONTRIBUTING.md) y [AGENTS.md](./AGENTS.md) para conocer el flujo y las reglas arquitectónicas del proyecto.

* **💬 [Abrir un Issue](https://github.com/rafaelcalleja/pixel-dsl/issues):** reporta bugs o propón nuevas reglas/artefactos.
* **💡 [Enviar un Pull Request](https://github.com/rafaelcalleja/pixel-dsl/pulls):** recuerda pasar `npm run check` antes de enviar.

<details closed>
<summary>Guía rápida de contribución</summary>

1. Haz **Fork** del repositorio.
2. Clona tu fork localmente: `git clone https://github.com/<tu-usuario>/pixel-dsl.git`.
3. Crea una nueva rama: `git checkout -b feat/mi-mejora`.
4. Implementa tus cambios y añade tests (runtime + tipos + TUI si aplica).
5. Verifica todo con `npm run check`.
6. Haz commit (`git commit -m "feat: ..."`) y push (`git push origin feat/mi-mejora`).
7. Abre un **Pull Request** contra `main`.

</details>

---

## 🎗 Licencia

Este proyecto se distribuye bajo la licencia **MIT**. Consulta el archivo [LICENSE](./LICENSE) para más detalles.

---

## 🙌 Agradecimientos

* [vercel-labs/tui](https://github.com/vercel-labs/tui) — Motor de terminal en TypeScript con soporte nativo para `drawImage`, protocolo Kitty, half-blocks RGB y `createTestApp`.
* [colinhacks/zod](https://github.com/colinhacks/zod) — Inspiración directa para la arquitectura de DSL interno, `AssertEqual` y validación determinista.
* [Diátaxis](https://diataxis.fr/) — Marco de documentación técnica que estructura `docs/usuario/` y `docs/developer/`.
* [eli64s/readme-ai](https://github.com/eli64s/readme-ai) — Referencia de estructura y estilo `modern` para este README.
* [Shields.io](https://shields.io/) — Badges del repositorio.

<p align="right"><a href="#pixel-dsl">⬆ Volver arriba</a></p>
