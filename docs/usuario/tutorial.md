# Tutorial de Usuario: Tu primera Pixel Art Function

En este tutorial crearás tu primera función compilada en **pixel-dsl**, la ejecutarás en la máquina tragaperras pixel art y luego la escalarás a una semana completa (L–V).

---

## Requisitos previos

* Node.js 24 o superior.
* Dependencias instaladas en el proyecto:

```bash
npm install
```

---

## Paso 1: Definir una jornada diaria

Crea un archivo nuevo, por ejemplo `src/examples/mi-jornada.ts`.

Empieza seleccionando el **artefacto pixel art** (`tragaperras`), el **dominio de salida** (`crons`) y las reglas obligatorias de la taxonomía:

```ts
import { definirFuncion, lanzarFuncion } from "../index.ts";

const miJornada = definirFuncion({
  nombre: "Mi Jornada Laboral",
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
  .terminarComoTarde("23:00")
  .compilar();

lanzarFuncion(miJornada, { tamano: "cuarto", modo: "inline" });
```

### Qué ocurre al llamar a `.compilar()`
Antes de dibujar nada en pantalla, el compilador valida:
1. Que todas las reglas obligatorias estén presentes (si falta alguna, TypeScript ya te avisará en el editor).
2. Que las reglas no se contradigan entre sí (por ejemplo, si el horario elegido no pudiera llegar nunca a las `17:00` o sobrepasara las `23:00`, la compilación falla con un mensaje claro en español).

---

## Paso 2: Tirar de la palanca

Ejecuta tu archivo directamente con Node:

```bash
node --no-warnings=ExperimentalWarning src/examples/mi-jornada.ts
```

1. Aparecerá la tragaperras pixel art directamente debajo de tu prompt (modo `inline`, tamaño `cuarto`).
2. Pulsa **`Espacio`** o **`Enter`** (o haz clic sobre la máquina) para tirar de la palanca.
3. Durante **3 segundos**, los 4 rodillos giran y se van fijando uno a uno.
4. Al detenerse, verás:
   * El resumen legible del día: `Entrada X · Parada Y · Entrada Z · Parada F`.
   * Las expresiones `cron` exactas y la suma total (`8h00m`–`8h05m`).
   * La barra horaria 24h en la bandeja inferior.
5. Pulsa **`C`** para copiar las crons al portapapeles o **`Q`** para salir.

---

## Paso 3: Componer una semana completa (L–V)

Cuando necesites que cada día laboral tenga su propia combinación independiente, no repitas la definición cinco veces: reutiliza la plantilla con **`agruparPorDias`** y añade reglas a nivel de semana:

```ts
import {
  agruparPorDias,
  definirFuncion,
  DIAS_LABORALES,
  lanzarFuncion,
} from "../index.ts";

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

const miSemana = agruparPorDias({
  nombre: "Semana Laboral (L-V)",
  artefacto: "tragaperras",
  dias: DIAS_LABORALES,
  porDia: plantillaDia,
})
  .sinRepetirInicioExacto()
  .minimizarFranja("09:00", "18:00", { peso: 0.9, toleranciaMinutos: 60 })
  .diasConFinEntre({ cantidad: 1, desde: "19:00", hasta: "20:00" })
  .compilar();

lanzarFuncion(miSemana, { tamano: "cuarto", modo: "inline" });
```

Al tirar de la palanca, la máquina resuelve los 5 días a la vez:
* Usa **`←` / `→`** (o **`Tab`**) para inspeccionar `LUN`, `MAR`, `MIE`, `JUE` y `VIE`.
* Pulsa **`C`** para copiar el crontab semanal entero, comentado por día.

---

## Siguientes pasos

* Consulta las [Guías prácticas (How-to)](./guias.md) para recetas concretas.
* Revisa la [Referencia de la taxonomía](./referencia.md) para ver todas las palabras y opciones disponibles.
* Lee la [Explicación conceptual](./explicacion.md) para entender cómo funciona el modelo por dentro.
