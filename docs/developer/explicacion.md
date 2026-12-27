# Explicación de Developer: Origen, Filosofía y Decisiones de Arquitectura

Este documento recoge **por qué** existe este framework, **de dónde nace** cada decisión de diseño y qué principios deben mantenerse invariables a lo largo del tiempo.

---

## 1. De dónde nace el proyecto

**pixel-dsl** nace de unir tres ideas que rara vez conviven juntas:

1. **Desarrollo Dirigido por Arte:** tratar cada función como una caja negra tangible con identidad visual en pixel art (por ejemplo, una tragaperras cuya palanca ejecuta la función y cuyos rodillos visualizan el cálculo).
2. **Lenguaje legible pero estrictamente determinista:** permitir expresar reglas complejas con una lectura casi natural, evitando tanto el código imperativo verboso como la ambigüedad no determinista de prompts libres.
3. **Calidad de librería DSL moderna:** estructurar el código y su verificación con el mismo rigor que las librerías DSL de referencia en el ecosistema TypeScript.

---

## 2. Por qué una arquitectura inspirada 1:1 en Zod

Entre los distintos enfoques posibles para construir un DSL (parser externo de texto, macros o DSL interno fluido), se eligió un **DSL Interno (Fluent API) en TypeScript** siguiendo la anatomía de **Zod**:

* **Separación núcleo / interfaz pública (`core/` frente a `fluent/`):** el motor de validación y resolución es independiente de cómo el usuario construya la especificación. Si en el futuro se añade una gramática externa de texto plano, compilará directamente hacia el mismo `core/`.
* **Inmutabilidad por defecto:** encadenar reglas nunca muta un builder previo, lo que hace segura la reutilización de plantillas base.
* **Compilación determinista con errores estructurados (`PixelDslError` / `compilarSeguro`):** las reglas imposibles se rechazan antes de ejecutarse con códigos estables e internacionalizables (`locales/`).
* **Doble barrera de verificación (tipos + runtime):** TypeScript garantiza la gramática y completitud en compilación (`AssertEqual`, `@ts-expect-error`), mientras el runtime garantiza la satisfacibilidad matemática y los invariantes de salida.
* **Composición mediante combinadores:** igual que Zod compone schemas atómicos en estructuras mayores (`record`, `array`), el framework compone funciones atómicas (un día) en agrupaciones (una semana) mediante combinadores que añaden reglas propias de grupo sin contaminar la plantilla base.

---

## 3. Por qué un verificador independiente del solver

Toda función compilada expone `.verificar(output)` separado de `.ejecutar()`.

* El **solver** sabe *cómo construir* una solución dentro del espacio válido.
* El **verificador** solo sabe *qué condiciones debe cumplir* cualquier solución candidata.

Mantenerlos separados evita errores circulares y permite probar el solver con pruebas basadas en propiedades (cientos o miles de tiradas verificadas de forma independiente), además de garantizar reproducibilidad exacta mediante PRNG con semilla.

---

## 4. Por qué pixel art RGBA real y no interfaz ncurses

El nombre *Desarrollo Dirigido por Arte* exige que el artefacto visual sea **arte**, no un panel administrativo de cajas Unicode (`drawBox`) con aspecto ncurses.

Por ello, la capa visual (`src/art/`) renderiza sobre un **framebuffer RGBA propio (`PixelBuffer`)** y delega la presentación en `drawImage` de `tui`:

* En terminales con protocolo gráfico (Kitty, Ghostty), el usuario ve los píxeles bitmap reales escalados con *nearest-neighbor*.
* En terminales estándar, `tui` los traduce automáticamente a píxeles RGB de 24 bits con medio bloque (`▀`/`▄`), preservando la estética pixel art en cualquier entorno y permitiendo vistas configurables (`cuarto`, `mediano`, `full` e `inline`).

---

## 5. Por qué Node 24 nativo sin tooling extra de inicio

El proyecto evita introducir bundlers ni frameworks de test adicionales al principio:

* Node 24 ejecuta TypeScript directamente cuando se respeta `erasableSyntaxOnly`, alineándose con el runtime nativo de `tui`.
* `node:test` + `tsc --noEmit` + `createTestApp` de `tui` cubren los tres pilares necesarios (lógica determinista, tipos en compilación y pruebas visuales headless) con cero fricción y cero capas intermedias.
* Si en el futuro el proyecto requiere utilidades adicionales (como snapshots avanzados de Vitest), la arquitectura desacoplada permite añadirlas sin reescribir el framework.
