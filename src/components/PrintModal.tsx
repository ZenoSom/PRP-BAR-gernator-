import React, { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  PAPER_SIZES,
  type BarcodeStudioConfig,
  type GeneratedBatch,
} from '../types/barcode';
import {
  createPrintPdfBlobUrl,
  exportBatchToVectorPdf,
} from '../lib/pdfExporter';

interface PrintModalProps {
  open: boolean;
  batch: GeneratedBatch | null;
  config: BarcodeStudioConfig;
  onClose: () => void;
  onRetryDirectPrint: () => void;
  onDownloaded: (filename: string) => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({
  open,
  batch,
  config,
  onClose,
  onRetryDirectPrint,
  onDownloaded,
}) => {
  const [pdfData, setPdfData] = useState<{
    blobUrl: string;
    pageCount: number;
    filename: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !batch) {
      setPdfData(null);
      return;
    }

    const generated = createPrintPdfBlobUrl(batch, config);
    setPdfData(generated);

    return () => {
      URL.revokeObjectURL(generated.blobUrl);
    };
  }, [open, batch, config]);

  if (!open || !batch) return null;

  const handleDownloadAutoPrintPdf = () => {
    const { filename } = exportBatchToVectorPdf(batch, config, {
      autoPrint: true,
      filenameSuffix: '-print-ready',
    });
    onDownloaded(filename);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
      className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="print-modal-title"
              className="text-base font-bold text-slate-900"
            >
              Print Barcode Sheet ({pdfData?.pageCount ?? 1}{' '}
              {(pdfData?.pageCount ?? 1) === 1 ? 'Page' : 'Pages'})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {PAPER_SIZES[config.paperSize].label} · {config.orientation} ·{' '}
              <span className="font-mono">
                {batch.startSerial} → {batch.endSerial}
              </span>{' '}
              — Use the print button in the sheet viewer below or download the print-ready PDF.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close print dialog"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Embedded preview sandboxes restrict direct <code className="font-mono text-slate-800">window.print()</code>. Print directly from the PDF toolbar below (set Scale to <strong>100% / Actual Size</strong>) or download the print-ready PDF.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRetryDirectPrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              System Print
            </button>
            <button
              type="button"
              onClick={handleDownloadAutoPrintPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Print-Ready PDF
            </button>
          </div>
        </div>

        {/* Embedded Native Vector PDF Viewer */}
        <div className="flex-1 bg-slate-200 overflow-hidden">
          {pdfData ? (
            <iframe
              src={pdfData.blobUrl}
              title="Print-ready Code 128 barcode PDF"
              className="w-full h-full border-0"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-slate-600">
              Preparing print-ready A4 sheets...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
