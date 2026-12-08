import { describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFPage } from "pdf-lib";
import { fillPlantillaPdf } from "./fill-plantilla";

describe("registro CTO en la plantilla", () => {
  it("rellena tipo y ubicación en sus columnas y observaciones fijas en cada CTO, también en hojas adicionales", async () => {
    const template = await PDFDocument.create();
    template.addPage([841.89, 595.276]);
    template.addPage([841.89, 595.276]);
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      const bytes = await fillPlantillaPdf(await template.save(), {
        proyecto: "Getafe", pon: "P1", fecha: "08/12/2026", tecnico: "Carlos P.", fincas: [],
        ctos: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, numero: `CTO-${i + 1}`, tipo: "fachada", ubicacion: "Calle Mayor 3" })),
      });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
      expect(draw.mock.calls.filter(([text, options]) => text === "FACHADA" && options?.x === 172)).toHaveLength(10);
      expect(draw.mock.calls.filter(([text, options]) => text === "CALLE MAYOR 3" && options?.x === 368.3)).toHaveLength(10);
      expect(draw.mock.calls.filter(([text, options]) => text === "CON-SIN RIESGO DE ALTURA // SIN VERIFICAR" && options?.x === 563.2)).toHaveLength(10);
    } finally {
      draw.mockRestore();
    }
  });
});