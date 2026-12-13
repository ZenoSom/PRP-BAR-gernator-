import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Grid,
  Maximize2,
  Printer,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PAPER_SIZES,
  type BarcodeStudioConfig,
  type EncodedBarcodeItem,
  type GeneratedBatch,
} from '../types/barcode';
import { computeSheetGeometry, paginateBarcodes } from '../lib/barcodeEngine';
import { BarcodeSheetSvg } from './BarcodeSheetSvg';
import { DesignControls } from './DesignControls';

interface PreviewViewProps {
  batch: GeneratedBatch | null;
  config: BarcodeStudioConfig;
  onConfigChange: (patch: Partial<BarcodeStudioConfig>) => void;
  onResetDesign: () => void;
  onGoToGenerator: () => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
  onDownloadCsv: () => void;
  isExportingPdf: boolean;
}

const MM_TO_PX_96DPI = 96 / 25.4; // ~3.7795 px per mm at 100% scale

export const PreviewView: React.FC<PreviewViewProps> = ({
  batch,
  config,
  onConfigChange,
  onResetDesign,
  onGoToGenerator,
  onPrint,
  onDownloadPdf,
  onDownloadCsv,
  isExportingPdf,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState<number>(0.85);
  const [fitMode, setFitMode] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(false);
  const [showControlsPanel, setShowControlsPanel] = useState<boolean>(true);
  const [selectedLabel, setSelectedLabel] = useState<EncodedBarcodeItem | null>(null);
  const [copiedSelected, setCopiedSelected] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);

  const geometry = useMemo(() => computeSheetGeometry(config), [config]);
  const pages = useMemo(() => {
    if (!batch) return [];
    return paginateBarcodes(batch.items, geometry.perPage);
  }, [batch, geometry.perPage]);

  const totalPages = pages.length;

  // Keep current page clamped when rows/columns or batch changes
  useEffect(() => {
    if (totalPages === 0) {
      setCurrentPage(1);
    } else if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  // Recompute fit-to-page zoom when container resizes or paper orientation changes
  const computeFitZoom = () => {
    const el = stageRef.current;
    if (!el) return 0.85;
    const availW = Math.max(260, el.clientWidth - 48);
    const availH = Math.max(360, el.clientHeight - 48);
    const baseW = geometry.pageWidthMm * MM_TO_PX_96DPI;
    const baseH = geometry.pageHeightMm * MM_TO_PX_96DPI;
    const scale = Math.min(availW / baseW, availH / baseH, 1.35);
    return Math.max(0.35, Math.round(scale * 100) / 100);
  };

  useEffect(() => {
    if (!fitMode) return;
    const update = () => setZoom(computeFitZoom());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitMode, geometry.pageWidthMm, geometry.pageHeightMm, showControlsPanel]);

  const handleZoomIn = () => {
    setFitMode(false);
    setZoom((z) => Math.min(2.0, Math.round((z + 0.15) * 100) / 100));
  };

  const handleZoomOut = () => {
    setFitMode(false);
    setZoom((z) => Math.max(0.35, Math.round((z - 0.15) * 100) / 100));
  };

  const handleFitToPage = () => {
    setFitMode(true);
    setZoom(computeFitZoom());
  };

  const handleCopySelected = async () => {
    if (!selectedLabel) return;
    try {
      await navigator.clipboard.writeText(selectedLabel.serial);
      setCopiedSelected(true);
      window.setTimeout(() => setCopiedSelected(false), 1500);
    } catch {
      // Ignore
    }
  };

  if (!batch || pages.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          No barcode sheet ready to preview
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Generate a Code 128 serial range first to inspect every page at true A4 proportions before printing or exporting to PDF.
        </p>
        <button
          type="button"
          onClick={onGoToGenerator}
          className="inline-flex items-center px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
        >
          Go to Generator
        </button>
      </div>
    );
  }

  const pageItems = pages[currentPage - 1] ?? [];
  const sampleModules = pageItems[0]?.totalModules ?? batch.items[0]?.totalModules ?? 134;
  const pageRenderWidthPx = geometry.pageWidthMm * MM_TO_PX_96DPI * zoom;
  const pageRenderHeightPx = geometry.pageHeightMm * MM_TO_PX_96DPI * zoom;
  const pageStartSerial = pageItems[0]?.serial ?? '';
  const pageEndSerial = pageItems[pageItems.length - 1]?.serial ?? '';

  return (
    <div className="space-y-4">
      {/* Preview Action & Pagination Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Page Navigation */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowControlsPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showControlsPanel
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Controls
          </button>

          <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <span className="px-2.5 text-xs font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Zoom & Guide Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-12 text-center text-xs font-mono tabular-nums font-semibold text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFitToPage}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              fitMode
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Fit to Page
          </button>
          <button
            type="button"
            onClick={() => setShowGuides((g) => !g)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showGuides
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title="Toggle non-printing grid guides"
          >
            <Grid className="w-3.5 h-3.5" />
            Guides
          </button>
        </div>

        {/* Right: Print & Download PDF */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            PRINT
          </button>
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExportingPdf ? 'Exporting...' : 'DOWNLOAD PDF'}
          </button>
        </div>
      </div>

      {/* Main Preview Split: Controls Sidebar + A4 Sheet Canvas */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {showControlsPanel && (
          <aside className="w-full lg:w-[320px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 lg:max-h-[calc(100vh-185px)] lg:overflow-y-auto">
            <DesignControls
              config={config}
              sampleModuleCount={sampleModules}
              onChange={onConfigChange}
              onResetDesign={onResetDesign}
              compact
            />
          </aside>
        )}

        {/* Realistic A4 Drafting Stage */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-3">
          {/* Sub-bar: Current Page Info & Selected Label Inspector */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span className="font-semibold text-slate-900">
                {PAPER_SIZES[config.paperSize].label} · {config.orientation}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Showing {pageItems.length} of {geometry.perPage} slots ({pageStartSerial} – {pageEndSerial})
              </span>
            </div>
            {selectedLabel ? (
              <div className="flex items-center gap-2.5 text-slate-800">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Selected:
                </span>
                <span className="font-mono font-semibold">{selectedLabel.serial}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-slate-500">
                  {selectedLabel.totalModules} modules
                </span>
                <button
                  type="button"
                  onClick={handleCopySelected}
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium cursor-pointer"
                >
                  {copiedSelected ? (
                    <>
                      <Check className="w-3 h-3" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            ) : (
              <span className="text-slate-500">
                Click any barcode on the sheet to inspect or copy its serial number.
              </span>
            )}
          </div>

          {/* Scrollable Paper Stage */}
          <div
            ref={stageRef}
            className="bg-slate-200/75 border border-slate-300/80 rounded-xl p-6 overflow-auto min-h-[640px] max-h-[calc(100vh-220px)] flex justify-center items-start"
          >
            <div
              className="bg-white shadow-lg ring-1 ring-slate-900/10 shrink-0 transition-[width,height] duration-150"
              style={{
                width: `${pageRenderWidthPx}px`,
                height: `${pageRenderHeightPx}px`,
              }}
            >
              <BarcodeSheetSvg
                items={pageItems}
                config={config}
                showCellGuides={showGuides}
                selectedSerial={selectedLabel?.serial ?? null}
                onSelectLabel={(item) => setSelectedLabel(item)}
              />
            </div>
          </div>

          {/* Multi-Page Quick Jump Strip when > 1 page */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 flex-wrap pt-1">
              {pages.map((pItems, idx) => {
                const pageNumber = idx + 1;
                const active = pageNumber === currentPage;
                return (
                  <button
                    key={pageNumber}
                    type="button"
                    onClick={() => setCurrentPage(pageNumber)}
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 border-blue-700 text-white font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                    title={`Page ${pageNumber} (${pItems.length} labels)`}
                  >
                    Page {pageNumber} ({pItems.length})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
