import { useEffect, useRef, useState } from "react";

export function PdfPreview({ file }: { file: File }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    setLoading(true);
    setError(false);
    async function render() {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
      destroy = () => { void task.destroy(); };
      const doc = await task.promise;
      const host = container.current;
      if (cancelled || !host) return;
      host.replaceChildren();
      for (let n = 1; n <= doc.numPages; n++) {
        if (cancelled) return;
        const page = await doc.getPage(n);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.className = "w-full h-auto border border-border";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Página ${n} del PDF corporativo`);
        host.appendChild(canvas);
        await page.render({ canvas, viewport }).promise;
      }
      if (!cancelled) setLoading(false);
    }
    void render().catch(() => {
      if (!cancelled) { setError(true); setLoading(false); }
    });
    return () => { cancelled = true; destroy?.(); };
  }, [file]);

  return (
    <div className="space-y-2" aria-label="Vista del PDF corporativo">
      {loading && <p role="status" className="text-xs text-muted-foreground">Cargando páginas…</p>}
      {error && <p role="alert" className="text-xs text-destructive">No se pudo mostrar el PDF. El archivo sigue listo para descargar.</p>}
      <div ref={container} className="space-y-3" />
    </div>
  );
}