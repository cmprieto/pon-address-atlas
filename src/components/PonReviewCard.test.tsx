import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PonReviewCard } from "./PonReviewCard";

vi.mock("@/lib/fill-plantilla", () => ({ fillPlantillaPdf: vi.fn(async () => new Uint8Array([37, 80, 68, 70])) }));
vi.mock("@/components/PdfPreview", () => ({ PdfPreview: () => <div aria-label="Vista del PDF corporativo" /> }));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })));
  vi.stubGlobal("URL", class extends URL {
    static override createObjectURL = vi.fn(() => "blob:http://localhost/prepared");
    static override revokeObjectURL = vi.fn();
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function prepare() {
  render(<PonReviewCard group={{ pon: "PON-1", poblacion: "MADRID", pages: [1], fincas: [], ctos: [] }} index={0} total={1} defaultDate="11/12/2026" tecnico="Carlos P." onTecnicoChange={() => {}} blocked={false} templateUrl="/template.pdf" copied={false} onCopy={() => {}} />);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
  await screen.findByRole("link", { name: "Descargar PDF" });
}

describe("Prepared corporate PDF delivery", () => {
  it("shares the prepared PDF synchronously during the tap, without another fetch", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    await prepare();
    fireEvent.click(screen.getByRole("button", { name: "Guardar o compartir PDF" }));
    expect(share).toHaveBeenCalledTimes(1);
    const file = share.mock.calls[0]?.[0]?.files[0];
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("Plantilla_PON-1.pdf");
    expect(file.type).toBe("application/pdf");
    expect(file.size).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => {});
  });

  it("shows the PDF in the app when a preview blocks sharing and keeps the download", async () => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: vi.fn().mockRejectedValue(new DOMException("Blocked", "NotAllowedError")) });
    await prepare();
    fireEvent.click(screen.getByRole("button", { name: "Guardar o compartir PDF" }));
    await waitFor(() => expect(screen.getByLabelText("Vista del PDF corporativo")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Descargar PDF" })).toHaveAttribute("href", "blob:http://localhost/prepared");
  });

  it("shows the PDF in the app when a new tab is blocked", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    await prepare();
    fireEvent.click(screen.getByRole("button", { name: "Abrir PDF en otra pestaña" }));
    expect(screen.getByLabelText("Vista del PDF corporativo")).toBeInTheDocument();
    expect(window.open).toHaveBeenCalledWith("blob:http://localhost/prepared", "_blank");
  });
});