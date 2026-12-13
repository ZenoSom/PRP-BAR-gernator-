import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  PAPER_SIZES,
  type BarcodeStudioConfig,
  type Code128Variant,
  type GeneratedBatch,
  type PageOrientation,
  type PaperSizeId,
  type SerialRangeValidation,
} from '../types/barcode';
import { computeSheetGeometry, paginateBarcodes } from '../lib/barcodeEngine';
import { BarcodeSheetSvg } from './BarcodeSheetSvg';

interface GeneratorViewProps {
  startSerial: string;
  endSerial: string;
  onStartSerialChange: (value: string) => void;
  onEndSerialChange: (value: string) => void;
  validation: SerialRangeValidation;
  config: BarcodeStudioConfig;
  onConfigChange: (patch: Partial<BarcodeStudioConfig>) => void;
  activeBatch: GeneratedBatch | null;
  onGenerate: () => void;
  onRegenerate: () => void;
  onResetForm: () => void;
  onOpenPreview: () => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
  onDownloadCsv: () => void;
  isExportingPdf: boolean;
}

const QUICK_PRESETS = [
  { label: '50 Labels (Example)', start: '7D148230917', end: '7D148230966' },
  { label: '36 Labels (1 Full Page)', start: '7D148230901', end: '7D148230936' },
  { label: '100 Labels (3 Pages)', start: '7D148230901', end: '7D148231000' },
];

export const GeneratorView: React.FC<GeneratorViewProps> = ({
  startSerial,
  endSerial,
  onStartSerialChange,
  onEndSerialChange,
  validation,
  config,
  onConfigChange,
  activeBatch,
  onGenerate,
  onRegenerate,
  onResetForm,
  onOpenPreview,
  onPrint,
  onDownloadPdf,
  onDownloadCsv,
  isExportingPdf,
}) => {
  const geometry = useMemo(() => computeSheetGeometry(config), [config]);

  const estimatedPages = useMemo(() => {
    if (!validation.valid || validation.quantity <= 0) return 0;
    return Math.ceil(validation.quantity / geometry.perPage);
  }, [validation, geometry.perPage]);

  const activePages = useMemo(() => {
    if (!activeBatch) return [];
    return paginateBarcodes(activeBatch.items, geometry.perPage);
  }, [activeBatch, geometry.perPage]);

  // Warn if current form inputs differ from the currently generated batch quantity or range
  const hasUnappliedChanges = useMemo(() => {
    if (!activeBatch) return false;
    return (
      activeBatch.startSerial !== startSerial.trim() ||
      activeBatch.endSerial !== endSerial.trim() ||
      activeBatch.configSnapshot.barcodeFormat !== config.barcodeFormat
    );
  }, [activeBatch, startSerial, endSerial, config.barcodeFormat]);

  const quantityMismatchWarning = useMemo(() => {
    if (!activeBatch || !validation.valid) return null;
    if (activeBatch.items.length !== validation.quantity) {
      return `Active sheet has ${activeBatch.items.length} barcodes, while the entered range calculates ${validation.quantity}. Click Generate Barcodes to update the sheet.`;
    }
    if (!activeBatch.verification.countMatchesQuantity) {
      return `Generated count (${activeBatch.items.length}) does not match requested quantity (${activeBatch.requestedQuantity}).`;
    }
    return null;
  }, [activeBatch, validation]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validation.valid) {
      onGenerate();
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Code 128 Sheet Generator
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Professional Code 128 Barcode Generator · Enter a sequential serial range to produce print-ready A4 sheets.
          </p>
        </div>
        {activeBatch && (
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>{activeBatch.items.length} labels</span>
            <span aria-hidden="true">·</span>
            <span>{activePages.length} {activePages.length === 1 ? 'page' : 'pages'}</span>
            <span aria-hidden="true">·</span>
            <span>{PAPER_SIZES[config.paperSize].id.toUpperCase()} {config.orientation}</span>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Generator Form (5 cols on lg) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Serial Number Range
            </h2>
            <button
              type="button"
              onClick={onResetForm}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset form
            </button>
          </div>

          {/* Quick Example Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PRESETS.map((preset) => {
              const isActive =
                startSerial.trim() === preset.start &&
                endSerial.trim() === preset.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onStartSerialChange(preset.start);
                    onEndSerialChange(preset.end);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Serial Inputs */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="start-serial"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Start Serial Number
              </label>
              <input
                id="start-serial"
                type="text"
                value={startSerial}
                onChange={(e) => onStartSerialChange(e.target.value)}
                placeholder="e.g., 7D148230917"
                spellCheck={false}
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="end-serial"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                End Serial Number
              </label>
              <input
                id="end-serial"
                type="text"
                value={endSerial}
                onChange={(e) => onEndSerialChange(e.target.value)}
                placeholder="e.g., 7D148230966"
                spellCheck={false}
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
              />
            </div>

            {/* Auto-calculated Quantity & Detected Prefix */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="calc-quantity"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Quantity (Auto)
                </label>
                <input
                  id="calc-quantity"
                  type="text"
                  readOnly
                  value={
                    validation.valid
                      ? `${validation.quantity.toLocaleString()} barcodes`
                      : '—'
                  }
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg cursor-default"
                />
              </div>

              <div>
                <label
                  htmlFor="barcode-format"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Barcode Type
                </label>
                <select
                  id="barcode-format"
                  value={config.barcodeFormat}
                  onChange={(e) =>
                    onConfigChange({
                      barcodeFormat: e.target.value as Code128Variant,
                    })
                  }
                  className="w-full px-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="CODE128">Code 128 (Auto)</option>
                  <option value="CODE128B">Code 128B (Alphanumeric)</option>
                  <option value="CODE128C">Code 128C (Numeric Pairs)</option>
                </select>
              </div>
            </div>

            {/* Detected pattern summary */}
            {validation.valid && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-0.5">
                <span>
                  Prefix:{' '}
                  <strong className="font-mono text-slate-900">
                    {validation.prefix || '(none)'}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  Numeric width:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {validation.digitLength} digits
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  Sheets:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {estimatedPages} {estimatedPages === 1 ? 'page' : 'pages'}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Validation Error or Warning Messages */}
          {!validation.valid && validation.error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{validation.error}</span>
            </div>
          )}

          {validation.valid && validation.warning && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{validation.warning}</span>
            </div>
          )}

          {quantityMismatchWarning && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{quantityMismatchWarning}</span>
            </div>
          )}

          <hr className="border-slate-200" />

          {/* Sheet & Grid Configuration */}
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Page & Grid Layout
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="paper-size"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Paper Size
                </label>
                <select
                  id="paper-size"
                  value={config.paperSize}
                  onChange={(e) =>
                    onConfigChange({ paperSize: e.target.value as PaperSizeId })
                  }
                  className="w-full px-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {Object.values(PAPER_SIZES).map((paper) => (
                    <option key={paper.id} value={paper.id}>
                      {paper.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Orientation
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg h-[42px]">
                  {(['portrait', 'landscape'] as PageOrientation[]).map((orient) => (
                    <button
                      key={orient}
                      type="button"
                      onClick={() => onConfigChange({ orientation: orient })}
                      className={`flex-1 h-full text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                        config.orientation === orient
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {orient}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="grid-cols"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Columns (1–8)
                </label>
                <input
                  id="grid-cols"
                  type="number"
                  min={1}
                  max={8}
                  value={config.columns}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) {
                      onConfigChange({ columns: Math.max(1, Math.min(8, val)) });
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="grid-rows"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Rows per Page (1–20)
                </label>
                <input
                  id="grid-rows"
                  type="number"
                  min={1}
                  max={20}
                  value={config.rowsPerPage}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) {
                      onConfigChange({ rowsPerPage: Math.max(1, Math.min(20, val)) });
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Capacity: {geometry.perPage} labels / page · Cell size:{' '}
              {geometry.cellWidthMm.toFixed(1)} × {geometry.cellHeightMm.toFixed(1)} mm
            </p>
          </div>

          {/* Primary Actions */}
          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={!validation.valid}
              className="w-full py-3 px-5 text-sm font-semibold tracking-wide text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              GENERATE BARCODES
            </button>

            {activeBatch && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRegenerate}
                  disabled={!validation.valid}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={onOpenPreview}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Inspect Full Preview
                </button>
              </div>
            )}
          </div>
        </form>

        {/* Right Column: Live Sheet Preview & Verification Table (7 cols on lg) */}
        <div className="lg:col-span-7 space-y-6">
          {!activeBatch ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900">
                No barcode sheet generated yet
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Enter a valid start and end serial number range on the left and click{' '}
                <strong>Generate Barcodes</strong> to build your print-ready A4 sheet.
              </p>
            </div>
          ) : (
              /* Batch Action & ISO Verification Card */
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      {activeBatch.verification.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <h2 className="text-base font-semibold text-slate-900">
                        Active Batch:{' '}
                        <span className="font-mono tabular-nums">
                          {activeBatch.startSerial} → {activeBatch.endSerial}
                        </span>
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {activeBatch.verification.passed
                        ? `All ${activeBatch.items.length} barcodes passed independent ISO/IEC 15417 Code 128 decode & checksum verification.`
                        : 'Verification found encoding discrepancies. Review serial format and regenerate.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onPrint}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                    <button
                      type="button"
                      onClick={onDownloadPdf}
                      disabled={isExportingPdf}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isExportingPdf ? 'Building PDF...' : 'Download PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={onDownloadCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      CSV
                    </button>
                  </div>
                </div>

                {/* Quality & Verification Checks Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Generated Count</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {activeBatch.items.length} / {activeBatch.requestedQuantity}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Uniqueness</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {activeBatch.verification.allUnique
                        ? '100% Unique'
                        : `${activeBatch.verification.duplicateCount} duplicates`}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">First / Last Match</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {activeBatch.verification.firstMatchesStart &&
                      activeBatch.verification.lastMatchesEnd
                        ? 'Exact Match'
                        : 'Mismatch'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Sheet Output</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {activePages.length} {activePages.length === 1 ? 'Page' : 'Pages'} ({config.columns}×{config.rowsPerPage})
                    </div>
                  </div>
                </div>

                {hasUnappliedChanges && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                    <span>
                      Form inputs changed. Click <strong>Generate Barcodes</strong> to rebuild this batch.
                    </span>
                    <button
                      type="button"
                      onClick={onGenerate}
                      disabled={!validation.valid}
                      className="font-semibold text-blue-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Update now
                    </button>
                  </div>
                )}

                {/* Quick Page 1 Preview Frame */}
                {activePages.length > 0 && (
                  <div className="pt-2">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-medium text-slate-600">
                        Sheet Preview — Page 1 of {activePages.length}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenPreview}
                        className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline cursor-pointer"
                      >
                        Open full A4 inspector & design controls →
                      </button>
                    </div>
                    <div className="bg-slate-100 rounded-lg p-4 sm:p-6 flex justify-center border border-slate-200/80">
                      <div
                        className="w-full max-w-[440px] bg-white shadow-md border border-slate-200 cursor-pointer transition-transform duration-150 hover:scale-[1.005]"
                        onClick={onOpenPreview}
                        title="Click to open Full Preview & Layout Controls"
                      >
                        <BarcodeSheetSvg
                          items={activePages[0]}
                          config={config}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
          )}
        </div>
      </div>
    </div>
  );
};
