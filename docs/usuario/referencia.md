# Referencia de Usuario: Taxonomía del DSL y Controles

Referencia exacta de las palabras permitidas en el DSL, sus opciones y los controles de ejecución.

---

## 1. Definición de función diaria: `definirFuncion(config)`

```ts
definirFuncion({
  nombre: string,
  artefacto: "tragaperras",
  salida: "crons",
})
```

### Cláusulas obligatorias (validadas por TypeScript antes de `.compilar()`)

| Método | Argumentos | Descripción |
| :--- | :--- | :--- |
| `.dias(regla)` | `"laborales" \| "fin_de_semana" \| "todos"` | Días base del calendario cron (`1-5`, `0,6`, `*`). |
| `.inicioEntre(desde, hasta)` | `HoraEnPunto`, `HoraEnPunto` (`"00:00"`..`"23:00"`) | Franja horaria permitida para iniciar la jornada. |
| `.duracionHoras(horas)` | Entero `1..24` | Horas activas base de trabajo/cron por día. |
| `.terminarComoTarde(hora)` | `HoraEnPunto` (`"00:00"`..`"23:00"`) | Hora tope máxima (`HH:00` exacta) de finalización. |

### Cláusulas opcionales diarias

| Método | Argumentos | Descripción |
| :--- | :--- | :--- |
| `.minuto(regla)` | `"en_punto" \| "media" \| "aleatorio" \| 0..59` | Minuto de inicio de la jornada (por defecto `"en_punto"`). |
| `.pausaSinCron(opts)` | `{ horas: number; enMedio?: boolean }` | Pausa fija de `N` horas sin cron (por defecto intermedia). |
| `.pausaEntreHoras(min, max, opts?)` | Enteros `0..22`, `{ enMedio?: boolean }` | Pausa variable entre `min` y `max` horas inclusive. |
| `.margenMinutos(max)` | Entero `0..59` | Margen extra `[0..max]` minutos repartido entre la 1ª parada y el final del 2º tramo. |
| `.terminarComoPronto(hora)` | `HoraEnPunto` | Hora mínima de finalización (`HH:00` exacta). |
| `.minimizarFranja(desde, hasta, opts?)` | `HoraEnPunto`, `HoraEnPunto`, `{ peso?: 0..1; toleranciaMinutos?: number }` | Regla ponderada que minimiza el trabajo activo dentro de `[desde, hasta]`. |

### Compilación

| Método | Comportamiento |
| :--- | :--- |
| `.compilar()` | Valida todas las reglas y devuelve la función compilada. Lanza `PixelDslError` si alguna regla es inválida o imposible. |
| `.compilarSeguro()` | Nunca lanza; devuelve `{ success: true, data }` o `{ success: false, error }`. |

---

## 2. Agrupación semanal: `agruparPorDias(config)`

```ts
agruparPorDias({
  nombre: string,
  artefacto: "tragaperras",
  dias: readonly DiaSemana[],
  porDia: CronFunctionBuilder | CompiledCronFunction,
})
```

Valores válidos de `DiaSemana`: `"lunes"`, `"martes"`, `"miercoles"`, `"jueves"`, `"viernes"`, `"sabado"`, `"domingo"` (constante incluida: `DIAS_LABORALES`).

### Cláusulas de grupo

| Método | Argumentos | Descripción |
| :--- | :--- | :--- |
| `.sinRepetirInicioExacto()` | — | Impide que dos días del grupo empiecen en el mismo `HH:MM`. |
| `.sinRepetirPausaExacta()` | — | Impide que dos días inicien su pausa en el mismo `HH:MM`. |
| `.minimizarFranja(desde, hasta, opts?)` | `HoraEnPunto`, `HoraEnPunto`, `{ peso?: 0..1; toleranciaMinutos?: number }` | Aplica la minimización ponderada a nivel de semana completa (`peso` determina la fracción de semanas óptimas). |
| `.diasConFinEntre(opts)` | `{ cantidad: number; desde: HoraEnPunto; hasta: HoraEnPunto }` | Exige que `cantidad` días elegidos al azar del grupo terminen dentro de `[desde, hasta)`. |
| `.compilar()` / `.compilarSeguro()` | — | Compila la plantilla y valida coherencia y satisfacibilidad del grupo. |

---

## 3. Ejecución y lanzamiento visual

### Ejecución directa (caja negra)

* `fn.ejecutar({ seed? })`: produce una solución válida garantizada.
* `fn.verificar(solucion)`: verifica independientemente todos los invariantes y devuelve `{ ok, violations }`.

### Lanzamiento visual: `lanzarFuncion(fn, opciones?)`

| Opción | Valores | Por defecto |
| :--- | :--- | :--- |
| `tamano` | `"cuarto"` · `"mediano"` · `"full"` · `{ columns, rows }` | `"full"` (o `"cuarto"` en `inline`) |
| `modo` | `"fullscreen"` · `"inline"` | `"fullscreen"` |
| `duracionTiradaMs` | Milisegundos (`>= 400`) | `3000` |
| `seeds` | `readonly number[]` | Aleatorio |
| `onResult` | `(output) => void` | — |

---

## 4. Controles de la tragaperras pixel art

| Tecla / Acción | Efecto |
| :--- | :--- |
| `Espacio` · `Enter` · `R` · Clic en la máquina | Tirar de la palanca y generar una nueva solución válida. |
| `←` · `→` · `Tab` · `Shift+Tab` | Cambiar de día (`LUN`..`VIE`) en funciones agrupadas por días. |
| `1` · `2` · `3` | Cambiar tamaño en vivo (`cuarto`, `mediano`, `full`). |
| `C` | Copiar las crons (o el crontab semanal completo) al portapapeles. |
| `Q` · `Esc` | Salir de la aplicación. |

### Flags CLI de los ejemplos

* `--once`: ejecuta una única tirada por consola sin abrir la TUI.
* `--seed=<numero>`: fija la semilla para una salida reproducible.
* `--size=cuarto|mediano|full|<cols>x<rows>`: ajusta el tamaño de la vista.
* `--inline`: renderiza directamente debajo del prompt sin pantalla completa.
* `--duration=<ms>`: ajusta la duración del giro.
