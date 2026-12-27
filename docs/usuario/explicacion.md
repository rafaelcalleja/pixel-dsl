# Explicación de Usuario: Desarrollo Dirigido por Arte y Taxonomía Determinista

Este documento explica las ideas fundamentales detrás de **pixel-dsl**, sin entrar en detalles internos de código.

---

## 1. Qué es el Desarrollo Dirigido por Arte

Normalmente, el software se construye de dentro hacia fuera: primero se escribe una función abstracta y, al final, se le pega una pantalla genérica con formularios o tablas.

El **Desarrollo Dirigido por Arte** invierte esa metáfora: cada función se concibe como un **artefacto visual en pixel art** que actúa como una caja negra física:

* **El artefacto expresa la naturaleza del problema.** Una función que sortea combinaciones válidas dentro de unas restricciones se representa como una **máquina tragaperras**.
* **La interacción es física, no administrativa.** Invocar la función no es rellenar un formulario; es **tirar de la palanca**.
* **El cálculo se siente y se ve.** El giro escalonado de los rodillos representa el proceso de resolución y culmina revelando un resultado verificado.

---

## 2. Por qué una taxonomía cerrada y no lenguaje natural libre

Si un usuario pudiera escribir cualquier frase en lenguaje natural libre, el sistema tendría que *adivinar* su intención. Adivinar introduce ambigüedad, y la ambigüedad rompe el determinismo.

**pixel-dsl** resuelve esto mediante un **DSL interno (Fluent API)** basado en una **taxonomía cerrada**:

* Las palabras permitidas en la cadena son legibles como español casi natural (`dias`, `inicioEntre`, `duracionHoras`, `pausaEntreHoras`, `terminarComoTarde`).
* Cada palabra corresponde a una única regla matemática inequívoca.
* Si escribes una palabra que no existe en la taxonomía o dejas fuera una regla obligatoria, **el programa ni siquiera compila**.
* Si combinas reglas válidas por separado pero contradictorias entre sí (por ejemplo, empezar demasiado tarde para poder cumplir la duración antes de la hora tope), **el compilador lo detecta antes de ejecutar**.

El resultado es un puente limpio: **legibilidad cercana al lenguaje natural en la superficie, determinismo estricto por debajo**.

---

## 3. Reglas duras frente a reglas ponderadas

El framework distingue dos familias de restricciones:

* **Reglas duras (invariantes, 100 % obligatorias):** nunca se violan. Ninguna tirada puede producir un resultado que incumpla la duración, los días permitidos, la hora mínima o el tope máximo.
* **Reglas ponderadas (preferencias con peso entre `0` y `1`):** moldean la distribución estadística de los resultados sin volver el sistema rígido. Un peso `0.9` significa que la gran mayoría de las tiradas (aproximadamente 9 de cada 10) optimizan ese criterio, mientras que una pequeña fracción (~1 de cada 10) conserva variación orgánica dentro del espacio válido.

---

## 4. Composición: de un día a una semana

Las reglas de un día y las reglas de un conjunto de días viven en planos distintos:

* La **plantilla diaria** define qué hace que **una jornada aislada** sea válida.
* El **combinador de grupo** define cómo se relacionan **varios días entre sí** (no repetir inicios, aplicar un peso a la semana entera, exigir que un día acabe antes).

Esta separación evita duplicar reglas y permite que la misma plantilla diaria sirva para un día suelto, una semana laboral L–V o cualquier subconjunto de días.
