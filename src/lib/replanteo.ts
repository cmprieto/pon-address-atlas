export type Finca = { tipoVia?: string; nombreVia?: string; calle: string; numero: string; x?: number; y?: number };
export type Cto = { id: number; numero: string; tipo?: string; ubicacion?: string };
export type ExtractedCto = string | { numero: string; tipo?: string; ubicacion?: string };
export const CTO_OBSERVACIONES = "con-sin riesgo de altura // sin verificar";
export type PageResult = { page: number; pon: string; poblacion: string; fincas: Finca[]; ctos?: ExtractedCto[] };
export type Conflict = { key: string; calle: string; numero: string; pages: number[]; pons: string[] };
export type PonGroup = { pon: string; poblacion: string; pages: number[]; fincas: Finca[]; ctos: Cto[] };

export const norm = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ");

const VIA_RE =
  /^(C\/|CALLE|CL\.?|AVDA\.?|AV\.?|AVENIDA|PLAZA|PL\.?|PZA\.?|PASEO|P\.?º|TRAVES[IÍ]A|TRV\.?|CAMINO|CMNO\.?|RONDA|CARRETERA|CTRA\.?|URBANIZACI[OÓ]N|URB\.?|GLORIETA|GTA\.?|PASAJE|PSJE\.?|CALLEJ[OÓ]N|BULEVAR|BLVR\.?|PARQUE|VIA|V[IÍ]A)\s+(.+)$/i;

export function splitCalle(calle: string): { tipoVia: string; nombreVia: string } {
  const clean = calle.trim().replace(/\s+/g, " ");
  const m = clean.match(VIA_RE);
  if (m && m[1] && m[2]) return { tipoVia: m[1].replace(/\.$/, ""), nombreVia: m[2] };
  return { tipoVia: "", nombreVia: clean };
}

type FincaConPosicion = { x?: number | undefined; y?: number | undefined };

/** Orden horario desde las 12, usando coordenadas normalizadas sobre el plano (0-100). */
export function sortFincasClockwise<T extends FincaConPosicion>(fincas: T[]): T[] {
  if (fincas.length < 2) return [...fincas];
  const hasAllPositions = fincas.every((f) =>
    typeof f.x === "number" && Number.isFinite(f.x) && typeof f.y === "number" && Number.isFinite(f.y),
  );
  if (!hasAllPositions) return [...fincas];
  const sorted = fincas
    .map((finca, index) => {
      const angle = Math.atan2((finca.x ?? 50) - 50, 50 - (finca.y ?? 50));
      return { finca, index, angle: (angle + Math.PI * 2) % (Math.PI * 2) };
    })
    .sort((a, b) => a.angle - b.angle || a.index - b.index);
  const start = sorted.reduce((best, item, index) =>
    (item.finca.y ?? 50) < (sorted[best]?.finca.y ?? 50) ? index : best, 0,
  );
  return [...sorted.slice(start), ...sorted.slice(0, start)].map(({ finca }) => finca);
}

export function normalizeFinca(f: { tipoVia?: string; nombreVia?: string; calle?: string; numero: string; x?: number | undefined; y?: number | undefined }): Finca {
  const numero = f.numero.trim();
  const rawTipo = (f.tipoVia ?? "").trim();
  const rawNombre = (f.nombreVia ?? "").trim();
  const x = typeof f.x === "number" && Number.isFinite(f.x) ? f.x : undefined;
  const y = typeof f.y === "number" && Number.isFinite(f.y) ? f.y : undefined;
  const posicion = x !== undefined && y !== undefined ? { x, y } : {};
  if (rawTipo || rawNombre) {
    const calle = [rawTipo, rawNombre].filter(Boolean).join(" ");
    return { tipoVia: rawTipo, nombreVia: rawNombre, calle, numero, ...posicion };
  }
  const rawCalle = (f.calle ?? "").trim();
  const { tipoVia, nombreVia } = splitCalle(rawCalle);
  return { tipoVia, nombreVia, calle: rawCalle, numero, ...posicion };
}

export const fincaKey = (f: Finca) => `${norm(f.calle || [f.tipoVia, f.nombreVia].filter(Boolean).join(" "))}|${norm(f.numero)}`;
/** Clave de PON sin el "hoja X de Y". */
export const ponKey = (pon: string) =>
  norm(pon.replace(/\(?\s*hoja\s*\d+\s*(de|\/)\s*\d+\s*\)?/gi, "")).replace(/[\s\-_.]+$/, "") || "SIN PON";

export function assignCtoIds(rawCtos: ExtractedCto[]): Cto[] {
  const seen = new Map<string, Cto>();
  const out: Cto[] = [];
  for (const raw of rawCtos) {
    const fields = typeof raw === "string" ? { numero: raw } : raw;
    const clean = fields.numero.trim().replace(/\s+/g, " ");
    if (!clean) continue;
    const k = norm(clean);
    const existing = seen.get(k);
    if (existing) {
      if (!existing.tipo && fields.tipo?.trim()) existing.tipo = fields.tipo.trim();
      if (!existing.ubicacion && fields.ubicacion?.trim()) existing.ubicacion = fields.ubicacion.trim();
      continue;
    }
    const cto: Cto = {
      id: out.length + 1, numero: clean,
      ...(fields.tipo?.trim() ? { tipo: fields.tipo.trim() } : {}),
      ...(fields.ubicacion?.trim() ? { ubicacion: fields.ubicacion.trim() } : {}),
    };
    seen.set(k, cto);
    out.push(cto);
  }
  return out;
}

/** Fincas que aparecen en páginas (hojas/planos) diferentes, aunque sean del mismo PON. */
export function findConflicts(results: PageResult[]): Conflict[] {
  const map = new Map<string, Conflict>();
  for (const r of results) {
    const p = ponKey(r.pon);
    for (const f of r.fincas) {
      const nf = normalizeFinca(f);
      const k = fincaKey(nf);
      const c = map.get(k) ?? { key: k, calle: nf.calle, numero: nf.numero, pages: [], pons: [] };
      if (!c.pages.includes(r.page)) c.pages.push(r.page);
      if (!c.pons.includes(p)) c.pons.push(p);
      map.set(k, c);
    }
  }
  return [...map.values()].filter((c) => c.pages.length > 1);
}

/** Una lista por PON. Si una finca ya salió en otra página, solo se añade si decisions[key] === true. */
export function buildGroups(results: PageResult[], decisions: Record<string, boolean>): PonGroup[] {
  const firstPage = new Map<string, number>();
  const groups = new Map<string, { pon: string; poblacion: string; pages: number[]; fincas: Finca[]; rawCtos: ExtractedCto[] }>();
  for (const r of [...results].sort((a, b) => a.page - b.page)) {
    const p = ponKey(r.pon);
    const g = groups.get(p) ?? { pon: p, poblacion: "", pages: [], fincas: [], rawCtos: [] };
    g.pages.push(r.page);
    if (!g.poblacion && r.poblacion) g.poblacion = r.poblacion;
    for (const f of sortFincasClockwise(r.fincas)) {
      const nf = normalizeFinca(f);
      const k = fincaKey(nf);
      const first = firstPage.get(k);
      if (first === undefined) firstPage.set(k, r.page);
      if (first === undefined || first === r.page || decisions[k] === true) g.fincas.push(nf);
    }
    if (r.ctos) g.rawCtos.push(...r.ctos);
    groups.set(p, g);
  }
  return [...groups.values()].map(({ rawCtos, ...rest }) => ({ ...rest, ctos: assignCtoIds(rawCtos) }));
}

export const buildList = (results: PageResult[], decisions: Record<string, boolean>) =>
  buildGroups(results, decisions).flatMap((g) => g.fincas);

export function parsePages(input: string, max: number): number[] {
  const set = new Set<number>();
  for (const part of input.split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= max) set.add(i);
  }
  return [...set].sort((x, y) => x - y);
}

export const groupText = (g: PonGroup) => {
  const lines = [
    `PON: ${g.pon}`,
    `Población: ${g.poblacion || "-"}`,
    "",
    ...g.fincas.map((f) => `${f.calle || [f.tipoVia, f.nombreVia].filter(Boolean).join(" ")} ${f.numero}`.trim()),
  ];
  if (g.ctos.length > 0) {
    lines.push("", "CTO:", ...g.ctos.map((c) => [ `${c.id} - ${c.numero}`, c.tipo, c.ubicacion ].filter(Boolean).join(" · ")));
  }
  return lines.join("\n");
};

export const toText = (results: PageResult[], decisions: Record<string, boolean>) =>
  buildGroups(results, decisions).map(groupText).join("\n\n");

/** Devuelve la fecha del día siguiente en formato DD/MM/AAAA. */
export function tomorrowDate(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

const MESES_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

/** Próxima fecha de renovación de créditos gratuitos mensuales de IA (día 1 del mes siguiente, UTC). */
export function nextAiRenewalDate(now: Date = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const mes = MESES_ES[next.getUTCMonth()] ?? "";
  return `1 de ${mes} de ${next.getUTCFullYear()}`;
}
