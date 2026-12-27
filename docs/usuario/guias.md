# Guías Prácticas de Usuario (How-to)

Recetas directas para resolver tareas habituales con el DSL y la interfaz pixel art.

---

## Cómo abrir la tragaperras sin pantalla completa (modo `inline` y tamaño configurable)

Por código al lanzar la función:

```ts
lanzarFuncion(miFuncion, {
  tamano: "cuarto",       // "cuarto" | "mediano" | "full" | { columns, rows }
  modo: "inline",         // "inline" (bajo el prompt) | "fullscreen"
  duracionTiradaMs: 3000, // duración de la animación de giro
});
```

Desde los scripts incluidos en el proyecto:

```bash
npm run demo:semana:inline    # Semana L-V a 1/4 de tamaño en el propio terminal
npm run demo:semana           # Semana L-V en pantalla completa
npm run demo:inline           # Jornada de 1 día en modo inline
```

Dentro de la propia tragaperras puedes cambiar de tamaño en vivo con las teclas **`1`** (`cuarto`), **`2`** (`mediano`) y **`3`** (`full`).

---

## Cómo obtener una tirada reproducible (sin interfaz visual)

Toda función compilada se puede invocar directamente como caja negra pasando una semilla numérica (`seed`):

```ts
const resultado = miFuncion.ejecutar({ seed: 42 });
const verificacion = miFuncion.verificar(resultado);
```

Con la misma semilla, la salida es idéntica bit a bit. Sin semilla, cada invocación sortea una nueva combinación válida.

También puedes lanzar una única tirada por consola con los ejemplos incluidos:

```bash
npm run demo:semana:cli
node --no-warnings=ExperimentalWarning src/examples/semana-cron.ts --once --seed=42
```

---

## Cómo validar reglas sin lanzar excepciones

Usa `.compilarSeguro()` en lugar de `.compilar()` para recibir un resultado discriminado con todos los errores estructurados en español:

```ts
const resultado = builder.compilarSeguro();

if (!resultado.success) {
  console.error(resultado.error.issues);
  console.error(resultado.error.flatten());
} else {
  const fn = resultado.data;
  fn.ejecutar();
}
```

---

## Cómo repartir un margen aleatorio de minutos entre parada y fin

Añade `.margenMinutos(N)` junto a `.duracionHoras(H)` y una pausa intermedia:

```ts
plantilla
  .duracionHoras(8)
  .margenMinutos(5)       // total diario entre 8h00m y 8h05m
  .pausaEntreHoras(1, 10)
```

El solver sortea un margen `M` dentro de `[0, N]` y lo divide aleatoriamente en `m1` (inicio de la primera parada) + `m2` (final del segundo bloque).

---

## Cómo evitar una franja horaria de forma ponderada (sin prohibirla al 100 %)

En una función semanal (`agruparPorDias`), añade `.minimizarFranja(...)`:

```ts
agruparPorDias({ ... })
  .minimizarFranja("09:00", "18:00", {
    peso: 0.9,             // ~90% de semanas minimizan esta franja; ~10% varían libremente
    toleranciaMinutos: 60, // permite variedad entre soluciones casi óptimas (ej. fin 21h y 22h)
  })
```

* Usa `peso: 1` si quieres que se aplique en el 100 % de las tiradas.
* Usa `toleranciaMinutos: 0` (por defecto) si solo quieres aceptar el mínimo estricto exacto.

---

## Cómo exigir que N días de la semana terminen en una franja distinta

Usa `.diasConFinEntre(...)` sobre el grupo semanal:

```ts
agruparPorDias({ ... })
  .diasConFinEntre({ cantidad: 1, desde: "19:00", hasta: "20:00" })
```

En cada tirada semanal, se escoge al azar 1 día de la semana que termina obligatoriamente entre `19:00` y `19:59`, mientras el resto de días siguen el comportamiento general del grupo.

---

## Cómo elegir subconjuntos de días específicos

En `agruparPorDias`, `dias` acepta cualquier lista sin duplicados de la taxonomía semanal (`"lunes"`, `"martes"`, `"miercoles"`, `"jueves"`, `"viernes"`, `"sabado"`, `"domingo"`):

```ts
agruparPorDias({
  nombre: "Turno L-X-V",
  artefacto: "tragaperras",
  dias: ["lunes", "miercoles", "viernes"],
  porDia: plantillaDia,
}).compilar();
```
