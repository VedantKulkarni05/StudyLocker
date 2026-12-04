import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type PDFDocumentLoadingTask,
  type RenderTask,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export default function PdfPreview({
  url,
  name,
  onError,
}: {
  url: string;
  name: string;
  onError: (message: string) => void;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [width, setWidth] = useState(700);
  const [rendering, setRendering] = useState(true);
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;
    setDocument(null);
    setPageNumber(1);
    setRendering(true);
    async function load() {
      try {
        // Fetch once while the signed URL is fresh. Paging then uses local memory.
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("PDF download failed");
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (cancelled) return;
        task = getDocument({
          data: bytes,
          useSystemFonts: true,
        });
        const loaded = await task.promise;
        if (!cancelled) setDocument(loaded);
      } catch {
        if (!cancelled)
          onError(
            "The PDF could not load. Request a fresh preview and try again, or use Download.",
          );
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
      void task?.destroy().catch(() => undefined);
    };
  }, [url, onError]);

  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver((entries) => {
      const available = Math.floor(entries[0].contentRect.width);
      if (available > 0) setWidth(available);
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!document) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    setRendering(true);
    async function render() {
      try {
        const page = await document!.getPage(pageNumber);
        const target = canvas.current;
        if (cancelled || !target) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.max(0.1, width / base.width),
        });
        const density = Math.min(window.devicePixelRatio || 1, 2);
        target.width = Math.ceil(viewport.width * density);
        target.height = Math.ceil(viewport.height * density);
        target.style.width = `${viewport.width}px`;
        target.style.height = `${viewport.height}px`;
        const context = target.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        task = page.render({
          canvas: target,
          canvasContext: context,
          viewport,
          background: "#ffffff",
          transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0],
        });
        await task.promise;
        if (!cancelled) setRendering(false);
      } catch {
        if (!cancelled)
          onError(
            "This PDF could not be rendered. You can download it to open it on your device.",
          );
      }
    }
    void render();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [document, pageNumber, width, onError]);

  return (
    <section className="pdf-viewer" aria-label={`PDF preview of ${name}`}>
      <div className="pdf-page-controls">
        <button
          className="button secondary"
          disabled={!document || pageNumber <= 1 || rendering}
          onClick={() => setPageNumber((value) => value - 1)}
          aria-label="Previous PDF page"
        >
          <ChevronLeft size={17} />
          Previous
        </button>
        <span className="caption" role="status" aria-live="polite">
          {document
            ? `Page ${pageNumber} of ${document.numPages}`
            : "Loading PDF…"}
        </span>
        <button
          className="button secondary"
          disabled={!document || pageNumber >= document.numPages || rendering}
          onClick={() => setPageNumber((value) => value + 1)}
          aria-label="Next PDF page"
        >
          Next
          <ChevronRight size={17} />
        </button>
      </div>
      <div ref={container} className="pdf-canvas-wrap" aria-busy={rendering}>
        {rendering && (
          <div className="pdf-render-status" role="status">
            <LoaderCircle className="spin" size={19} />
            Rendering page…
          </div>
        )}
        <canvas
          key={pageNumber}
          ref={canvas}
          role="img"
          aria-label={`${name}, page ${pageNumber}`}
          style={{ visibility: document ? "visible" : "hidden" }}
        />
      </div>
      <p className="caption">
        Use Download to open the original document in your preferred reader.
      </p>
    </section>
  );
}
