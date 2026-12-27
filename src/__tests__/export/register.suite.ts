import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  crearRegistroExportadores,
  EXPORT_SCHEMA_VERSION,
  listarExportadores,
  PixelDslError,
  type ExportablePixelFunction,
  type ExportRegistry,
  type PixelExporter,
} from "../../index.ts";

/**
 * Reusable registration contract suite modeled directly after
 * `style-dictionary/__tests__/register/register.suite.js`.
 */
export function registerExporterSuite(opts: {
  readonly sampleFn: ExportablePixelFunction;
  readonly createRegistry?: () => ExportRegistry;
}): void {
  const makeRegistry = opts.createRegistry ?? (() => crearRegistroExportadores());

  const makeMockExporter = (
    name: string,
    marker: string,
  ): PixelExporter<string, Record<string, unknown>> => ({
    name,
    descripcion: `Mock exporter ${name}`,
    exportar(fn) {
      return Object.freeze({
        kind: "pixel_export",
        estrategia: name,
        schemaVersion: EXPORT_SCHEMA_VERSION,
        nombre: fn.nombre,
        dominio: fn.dominio,
        archivos: Object.freeze([
          Object.freeze({
            ruta: `${name}.txt`,
            contenido: `${marker}:${fn.nombre}\n`,
          }),
        ]),
      });
    },
  });

  describe("Register Exporter Test Suite (Style Dictionary register.suite pattern)", () => {
    it("isolates custom registrations per registry instance without leaking to default or sibling registries", () => {
      const reg1 = makeRegistry();
      const reg2 = makeRegistry();
      const reg3 = reg2.extender();

      reg2.registrarExportador(makeMockExporter("custom-foo", "FOO"));

      assert.equal(listarExportadores().includes("custom-foo"), false);
      assert.equal(reg1.listarExportadores().includes("custom-foo"), false);
      assert.equal(reg2.listarExportadores().includes("custom-foo"), true);
      // reg3 was created BEFORE registering on reg2, so it must remain isolated
      assert.equal(reg3.listarExportadores().includes("custom-foo"), false);
    });

    it("propagates parent registrations into child scopes created via .extender()", () => {
      const parent = makeRegistry();
      parent.registrarExportador(makeMockExporter("custom-bar", "BAR"));

      const child = parent.extender();
      assert.equal(child.listarExportadores().includes("custom-bar"), true);

      const exported = child.exportar(opts.sampleFn, { estrategia: "custom-bar" });
      assert.equal(exported.archivos[0]?.contenido, `BAR:${opts.sampleFn.nombre}\n`);
    });

    it("allows explicitly overriding an already registered exporter in the same scope", () => {
      const reg = makeRegistry();
      reg.registrarExportador(makeMockExporter("custom-ov", "V1"));
      const first = reg.exportar(opts.sampleFn, { estrategia: "custom-ov" });
      assert.equal(first.archivos[0]?.contenido, `V1:${opts.sampleFn.nombre}\n`);

      reg.registrarExportador(makeMockExporter("custom-ov", "V2"));
      const second = reg.exportar(opts.sampleFn, { estrategia: "custom-ov" });
      assert.equal(second.archivos[0]?.contenido, `V2:${opts.sampleFn.nombre}\n`);
    });

    it("rejects invalid exporter definitions deterministically with PixelDslError(INVALID_EXPORTER)", () => {
      const reg = makeRegistry();

      const invalidNames: unknown[] = [undefined, "", "   ", 123, [], {}];
      for (const badName of invalidNames) {
        assert.throws(
          () => {
            reg.registrarExportador({
              name: badName as string,
              descripcion: "bad",
              exportar: () => {
                throw new Error("unreachable");
              },
            });
          },
          (err: unknown) => {
            assert.ok(err instanceof PixelDslError);
            assert.equal(err.issues[0]?.code, "INVALID_EXPORTER");
            return true;
          },
        );
      }

      const invalidFns: unknown[] = [undefined, null, 1, "fn", [], {}];
      for (const badFn of invalidFns) {
        assert.throws(
          () => {
            reg.registrarExportador({
              name: "valid-name",
              descripcion: "bad fn",
              exportar: badFn as PixelExporter["exportar"],
            });
          },
          (err: unknown) => {
            assert.ok(err instanceof PixelDslError);
            assert.equal(err.issues[0]?.code, "INVALID_EXPORTER");
            return true;
          },
        );
      }
    });

    it("rejects unsafe relative paths emitted by custom exporters", () => {
      const reg = makeRegistry();
      reg.registrarExportador({
        name: "unsafe-path",
        descripcion: "tries path traversal",
        exportar(fn) {
          return {
            kind: "pixel_export",
            estrategia: "unsafe-path",
            schemaVersion: EXPORT_SCHEMA_VERSION,
            nombre: fn.nombre,
            dominio: fn.dominio,
            archivos: [{ ruta: "../etc/passwd", contenido: "nope" }],
          };
        },
      });

      assert.throws(
        () => reg.exportar(opts.sampleFn, { estrategia: "unsafe-path" }),
        (err: unknown) => {
          assert.ok(err instanceof PixelDslError);
          assert.equal(err.issues[0]?.code, "INVALID_EXPORTER");
          return true;
        },
      );
    });
  });
}
