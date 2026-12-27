# Tutorial de Developer: Cómo añadir una regla nueva de principio a fin

Este tutorial guía el proceso completo para incorporar una nueva regla a la taxonomía del framework respetando la separación en capas y la disciplina de testing estilo Zod.

Como ejemplo didáctico, supón que quieres añadir una regla diaria que exija una duración mínima por cada tramo (por ejemplo, `.minimoHorasPorTramo(2)` para evitar tramos cortos de 1 hora).

---

## Paso 1: Definir el contrato y la validación en `core/` + `locales/`

1. **Mensaje de error en `src/locales/es.ts`:**
   Añade el nuevo `IssueCode` (por ejemplo `"INVALID_SEGMENT_MIN"`) y su plantilla de mensaje legible en español.

2. **Modelo y compilación en `src/core/checks.ts`:**
   * Añade el campo opcional en `CronRuleDraft` y su campo normalizado en `CronRuleSpec`.
   * En `validateCronDraft`, valida:
     * El rango sintáctico del valor (entero positivo).
     * La **satisfacibilidad conjunta** con las demás reglas (si `pausaMaxHoras > 0` y `minimoHorasPorTramo * 2 > duracionHoras`, las reglas son imposibles y deben fallar en compilación).
   * Añade la descripción legible en `describeCronSpec`.

> **Regla de oro:** ninguna regla imposible debe llegar jamás al solver. Si el espacio de soluciones es vacío, falla al compilar.

---

## Paso 2: Aplicar la restricción y su verificador en `src/core/solver.ts`

1. **Espacio de soluciones:**
   Actualiza el cálculo de posiciones válidas de pausa (tanto en `countCronSolutions` como en `solveCronSpec`) para restringir `pauseOffset` al intervalo que deja al menos `minimoHorasPorTramo` antes y después de la pausa.

2. **Verificador independiente:**
   En `verifyCronSolution`, comprueba explícitamente que todo tramo de la solución cumple `seg.horas.length >= spec.minimoHorasPorTramo`. El verificador nunca confía en el solver: valida el resultado desde fuera.

---

## Paso 3: Exponer el método inmutable en `src/fluent/cron-builder.ts`

Añade el método al `CronFunctionBuilder` usando `this.clone(...)`:

```ts
minimoHorasPorTramo(horas: number): CronFunctionBuilder<TArtifact, TDefined> {
  return this.clone<never>({ minimoHorasPorTramo: horas });
}
```

* Si la regla es opcional, el parámetro genérico de reglas obligatorias (`TDefined`) se mantiene igual (`this.clone<never>(...)`).
* Nunca mutes `this._draft` directamente: los builders deben ser 100 % inmutables para permitir ramificar plantillas sin efectos secundarios.

---

## Paso 4: Escribir los tests en 3 niveles (`src/__tests__/`)

1. **Test de compilación (`compiler.test.ts`):**
   * Verifica que un valor inválido produce el `IssueCode` esperado en `compilarSeguro()`.
   * Verifica que una combinación imposible (ej. `duracionHoras(3)` + `minimoHorasPorTramo(2)` con pausa intermedia) falla al compilar.

2. **Test de invariantes del solver (`solver.test.ts`):**
   * Ejecuta cientos o miles de tiradas con semillas consecutivas comprobando `fn.verificar(sol).ok === true` y la propiedad matemática exacta de la nueva regla.
   * Comprueba determinismo con semilla fija (`ejecutar({ seed })`).

3. **Test de tipos e inmutabilidad (`fluent.test.ts`):**
   * Verifica que ramificar desde un builder base no modifica el original y que los tipos inferidos siguen pasando `AssertEqual` y `tsc --noEmit`.

---

## Paso 5: Verificar todo el proyecto

```bash
npm run check
```

Este comando ejecuta el chequeo estricto de tipos (`tsc --noEmit`) y toda la batería de tests nativos de Node (`node --test`).
