import {
  PDFViewer,
  type Viewer,
  type ViewerConfig,
} from "@embedpdf/viewer-react";
import { useTheme } from "./theme";

const studyViewer = {
  locale: "en",
  strings: { en: { "document:download": "Download annotated copy" } },
  features: {
    "documents.open": false,
    "documents.tabs": false,
    "documents.print": false,
    "annotations.links": false,
    "outline.editing": false,
    attachments: false,
    forms: false,
    signatures: false,
    stamps: false,
    pages: false,
  },
  plugins: {
    actions: { javascript: { enabled: false } },
    stage: { scrollChaining: false },
  },
} satisfies ViewerConfig;

export default function PdfPreview({
  file,
  onReady,
}: {
  file: File;
  onReady: (viewer: Viewer) => void;
}) {
  const { isDark } = useTheme();

  return (
    <section
      className="pdf-viewer"
      aria-label="PDF reader and annotation tools"
    >
      <PDFViewer
        {...studyViewer}
        src={file}
        theme={isDark ? "dark" : "light"}
        onReady={onReady}
        style={{ height: "100%", width: "100%" }}
      />
    </section>
  );
}
