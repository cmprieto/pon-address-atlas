import { describe, it, expect } from "vitest";
import { assignCtoIds, buildGroups, buildList, findConflicts, nextAiRenewalDate, parsePages, ponKey, sortFincasClockwise, splitCalle, tomorrowDate, type Finca, type PageResult } from "./replanteo";

const res: PageResult[] = [
  { page: 1, pon: "P1", poblacion: "X", fincas: [{ calle: "Calle Mayor", numero: "3" }, { calle: "Calle Mayor", numero: "3" }] },
  { page: 2, pon: "P2", poblacion: "X", fincas: [{ calle: "calle mayor", numero: "3" }, { calle: "Sol", numero: "1" }] },
];

describe("replanteo", () => {
  it("ordena las fincas en sentido horario desde la parte superior sin alterar la entrada", () => {
    const fincas: Finca[] = [
      { calle: "Oeste", numero: "1", x: 10, y: 50 },
      { calle: "Sur", numero: "1", x: 50, y: 90 },
      { calle: "Norte", numero: "1", x: 50, y: 10 },
      { calle: "Este", numero: "1", x: 90, y: 50 },
      { calle: "Noreste alto", numero: "1", x: 70, y: 5 },
    ];
    expect(sortFincasClockwise(fincas).map((f) => f.calle)).toEqual(["Noreste alto", "Este", "Sur", "Oeste", "Norte"]);
    expect(fincas.map((f) => f.calle)).toEqual(["Oeste", "Sur", "Norte", "Este", "Noreste alto"]);
  });

  it("conserva el orden recibido cuando falta la posición de alguna finca", () => {
    const fincas: Finca[] = [
      { calle: "Primera", numero: "1" },
      { calle: "Segunda", numero: "2", x: 90, y: 50 },
      { calle: "Tercera", numero: "3", x: 50, y: 90 },
    ];
    expect(sortFincasClockwise(fincas)).toEqual(fincas);
  });

  it("ordena cada hoja en sentido horario antes de unir las hojas del mismo PON", () => {
    const pages: PageResult[] = [
      { page: 2, pon: "P1 Hoja 2 de 2", poblacion: "X", fincas: [{ calle: "Hoja 2 Oeste", numero: "1", x: 10, y: 50 }, { calle: "Hoja 2 Norte", numero: "1", x: 50, y: 10 }] },
      { page: 1, pon: "P1 Hoja 1 de 2", poblacion: "X", fincas: [{ calle: "Hoja 1 Sur", numero: "1", x: 50, y: 90 }, { calle: "Hoja 1 Norte", numero: "1", x: 50, y: 10 }] },
    ];
    expect(buildGroups(pages, {})[0]?.fincas.map((f) => f.calle)).toEqual(["Hoja 1 Norte", "Hoja 1 Sur", "Hoja 2 Norte", "Hoja 2 Oeste"]);
  });

  it("conserva tipo y ubicación de cada CTO al agrupar hojas del mismo PON", () => {
    const groups = buildGroups([
      { page: 1, pon: "P1", poblacion: "X", fincas: [], ctos: [{ numero: "CTO-10", tipo: "FACHADA", ubicacion: "" }] },
      { page: 2, pon: "P1", poblacion: "X", fincas: [], ctos: [{ numero: "cto-10", ubicacion: "CALLE MAYOR 3" }, { numero: "CTO-11", tipo: "POSTE", ubicacion: "CALLE SOL 5" }] },
    ], {});
    expect(groups[0]?.ctos).toEqual([
      { id: 1, numero: "CTO-10", tipo: "FACHADA", ubicacion: "CALLE MAYOR 3" },
      { id: 2, numero: "CTO-11", tipo: "POSTE", ubicacion: "CALLE SOL 5" },
    ]);
  });
  it("mantiene repetidas en el mismo plano", () => {
    expect(buildList([res[0]!], {}).length).toBe(2);
  });
  it("detecta repetidas entre PONs distintos", () => {
    expect(findConflicts(res).map((c) => c.pages)).toEqual([[1, 2]]);
  });
  it("excluye repetida de otro PON si no se confirma", () => {
    expect(buildList(res, {}).length).toBe(3);
  });
  it("incluye repetida de otro PON si se confirma", () => {
    expect(buildList(res, { "CALLE MAYOR|3": true }).length).toBe(4);
  });
  it("hace una lista por PON", () => {
    expect(buildGroups(res, {}).map((g) => g.pon)).toEqual(["P1", "P2"]);
  });
  it("une las hojas de un mismo PON en una lista pero pregunta por repetidas entre hojas", () => {
    const h: PageResult[] = [
      { page: 1, pon: "PON-7 Hoja 1 de 2", poblacion: "X", fincas: [{ calle: "Sol", numero: "1" }] },
      { page: 2, pon: "PON-7 hoja 2 de 2", poblacion: "X", fincas: [{ calle: "Sol", numero: "1" }] },
    ];
    expect(ponKey(h[0]!.pon)).toBe("PON-7");
    expect(findConflicts(h).length).toBe(1);
    const g = buildGroups(h, {});
    expect(g.length).toBe(1);
    expect(g[0]!.fincas.length).toBe(1);
    expect(buildGroups(h, { "SOL|1": true })[0]!.fincas.length).toBe(2);
  });
  it("interpreta rangos de páginas", () => {
    expect(parsePages("1-3, 5, 9", 6)).toEqual([1, 2, 3, 5]);
  });
  it("separa tipo de vía y nombre de vía", () => {
    expect(splitCalle("Calle Mayor")).toEqual({ tipoVia: "Calle", nombreVia: "Mayor" });
    expect(splitCalle("Avda. de España")).toEqual({ tipoVia: "Avda", nombreVia: "de España" });
    expect(splitCalle("Sol")).toEqual({ tipoVia: "", nombreVia: "Sol" });
  });
  it("asigna ID correlativo desde 1 a las CTO por PON sin duplicar entre hojas", () => {
    const pages: PageResult[] = [
      { page: 1, pon: "PON-1 Hoja 1 de 2", poblacion: "Getafe", fincas: [], ctos: ["CTO-10", "CTO-11"] },
      { page: 2, pon: "PON-1 Hoja 2 de 2", poblacion: "Getafe", fincas: [], ctos: ["cto-11", "CTO-12"] },
      { page: 3, pon: "PON-2", poblacion: "Getafe", fincas: [], ctos: ["CTO-20", "CTO-21"] },
    ];
    const groups = buildGroups(pages, {});
    expect(groups[0]!.ctos).toEqual([
      { id: 1, numero: "CTO-10" },
      { id: 2, numero: "CTO-11" },
      { id: 3, numero: "CTO-12" },
    ]);
    expect(groups[1]!.ctos).toEqual([
      { id: 1, numero: "CTO-20" },
      { id: 2, numero: "CTO-21" },
    ]);
    expect(assignCtoIds(["  001 ", "002", "001"])).toEqual([
      { id: 1, numero: "001" },
      { id: 2, numero: "002" },
    ]);
  });
  it("calcula siempre la fecha del día siguiente", () => {
    expect(tomorrowDate(new Date(2026, 10, 25))).toBe("26/11/2026");
    expect(tomorrowDate(new Date(2026, 11, 31))).toBe("01/01/2027");
  });
  it("calcula el día 1 del mes siguiente en UTC como fecha de renovación de créditos de IA", () => {
    expect(nextAiRenewalDate(new Date("2026-11-26T10:22:00Z"))).toBe("1 de diciembre de 2026");
    expect(nextAiRenewalDate(new Date("2026-12-31T23:59:59Z"))).toBe("1 de enero de 2027");
    expect(nextAiRenewalDate(new Date("2026-01-31T12:00:00Z"))).toBe("1 de febrero de 2026");
  });
});
