import { describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFPage } from "pdf-lib";
import { fillPlantillaPdf, type PlantillaData } from "./fill-plantilla";
import { buildGroups } from "./replanteo";

async function createTemplate() {
  const template = await PDFDocument.create();
  template.addPage([841.89, 595.276]);
  template.addPage([841.89, 595.276]);
  return template.save();
}

const baseData: PlantillaData = {
  proyecto: "Getafe",
  pon: "P1",
  fecha: "08/12/2026",
  tecnico: "Carlos P.",
  fincas: [],
  ctos: [],
};

describe("paginación de la plantilla corporativa", () => {
  it("mantiene una hoja 1 y una hoja 2 cuando hay exactamente 17 direcciones y 9 CTO", async () => {
    const bytes = await fillPlantillaPdf(await createTemplate(), {
      ...baseData,
      fincas: Array.from({ length: 17 }, (_, i) => ({ calle: `Calle ${i + 1}`, numero: `${i + 1}` })),
      ctos: Array.from({ length: 9 }, (_, i) => ({ id: i + 1, numero: `CTO-${i + 1}` })),
    });

    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });

  it("añade una hoja 1 por cada 17 direcciones sin perder ni repetir ninguna", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      const bytes = await fillPlantillaPdf(await createTemplate(), {
        ...baseData,
        fincas: Array.from({ length: 35 }, (_, i) => ({ tipoVia: "Calle", nombreVia: `Via ${i + 1}`, calle: `Calle Via ${i + 1}`, numero: `${i + 1}` })),
      });
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(4);

      const drawn = draw.mock.calls.map(([text]) => text);
      for (let i = 1; i <= 35; i++) {
        expect(drawn.filter((text) => text === `VIA ${i}`)).toHaveLength(1);
      }

      const secondAddressY = draw.mock.calls.find(([text]) => text === "VIA 18")?.[1]?.y;
      const firstAddressY = draw.mock.calls.find(([text]) => text === "VIA 1")?.[1]?.y;
      expect(secondAddressY).toBe(firstAddressY);
      const lastAddressY = draw.mock.calls.find(([text]) => text === "VIA 35")?.[1]?.y;
      expect(lastAddressY).toBe(firstAddressY);
    } finally {
      draw.mockRestore();
    }
  });

  it("añade una hoja 2 por cada 9 CTO y conserva tipo, ubicación, observaciones e ID correlativo", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      const bytes = await fillPlantillaPdf(await createTemplate(), {
        ...baseData,
        ctos: Array.from({ length: 19 }, (_, i) => ({ id: i + 1, numero: `CTO-${i + 1}`, tipo: "fachada", ubicacion: "Calle Mayor 3" })),
      });
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(4);

      const drawn = draw.mock.calls.map(([text]) => text);
      for (let i = 1; i <= 19; i++) {
        expect(drawn.filter((text) => text === `CTO-${i}`)).toHaveLength(1);
        expect(drawn.filter((text) => text === String(i))).toHaveLength(1);
      }
      expect(draw.mock.calls.filter(([text, options]) => text === "FACHADA" && options?.x === 172)).toHaveLength(19);
      expect(draw.mock.calls.filter(([text, options]) => text === "CALLE MAYOR 3" && options?.x === 368.3)).toHaveLength(19);
      expect(draw.mock.calls.filter(([text, options]) => text === "CON-SIN RIESGO DE ALTURA // SIN VERIFICAR" && options?.x === 563.2)).toHaveLength(19);

      const firstCtoY = draw.mock.calls.find(([text]) => text === "CTO-1")?.[1]?.y;
      expect(draw.mock.calls.find(([text]) => text === "CTO-10")?.[1]?.y).toBe(firstCtoY);
      expect(draw.mock.calls.find(([text]) => text === "CTO-19")?.[1]?.y).toBe(firstCtoY);
    } finally {
      draw.mockRestore();
    }
  });

  it("escribe las direcciones en sentido horario desde la parte superior", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      const group = buildGroups([{
        page: 1,
        pon: "P1",
        poblacion: "Getafe",
        fincas: [
          { calle: "Oeste", numero: "1", x: 10, y: 50 },
          { calle: "Sur", numero: "1", x: 50, y: 90 },
          { calle: "Norte", numero: "1", x: 50, y: 10 },
          { calle: "Este", numero: "1", x: 90, y: 50 },
          { calle: "Noreste alto", numero: "1", x: 70, y: 5 },
        ],
      }], {})[0]!;
      await fillPlantillaPdf(await createTemplate(), { ...baseData, fincas: group.fincas });

      const streets = draw.mock.calls.map(([text]) => text).filter((text) => ["NORTE", "ESTE", "SUR", "OESTE", "NORESTE ALTO"].includes(text));
      expect(streets).toEqual(["NORESTE ALTO", "ESTE", "SUR", "OESTE", "NORTE"]);
    } finally {
      draw.mockRestore();
    }
  });
});
