import { jsPDF } from 'jspdf';
import {
  type BarcodeStudioConfig,
  type GeneratedBatch,
} from '../types/barcode';
import {
  computeLabelMetrics,
  computeSheetGeometry,
  paginateBarcodes,
} from './barcodeEngine';

function getPdfFontStyle(config: BarcodeStudioConfig): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  const isBold = config.textBoldness === 'bold' || config.textBoldness === 'semibold';
  if (isBold && config.textItalic) return 'bolditalic';
  if (isBold) return 'bold';
  if (config.textItalic) return 'italic';
  return 'normal';
}

export function buildPdfFilename(batch: GeneratedBatch, suffix = ''): string {
  const safeStart = batch.startSerial.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeEnd = batch.endSerial.replace(/[^a-zA-Z0-9_-]/g, '');
  return `barcodes-code128-${safeStart}-to-${safeEnd}${suffix}.pdf`;
}

/**
 * Builds the 100% vector multi-page jsPDF document with exact millimeter geometry.
 */
export function buildVectorPdfDocument(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig,
  options?: { autoPrint?: boolean }
): { doc: jsPDF; pageCount: number } {
  const geometry = computeSheetGeometry(config);
  const pages = paginateBarcodes(batch.items, geometry.perPage);
  const pdfFormat: [number, number] = [geometry.pageWidthMm, geometry.pageHeightMm];

  const doc = new jsPDF({
    orientation: config.orientation,
    unit: 'mm',
    format: pdfFormat,
    compress: true,
    putOnlyUsedFonts: true,
  });

  doc.setProperties({
    title: `Code 128 Barcode Sheet (${batch.startSerial} - ${batch.endSerial})`,
    subject: `${batch.items.length} Code 128 sequential serial barcodes`,
    creator: 'Barcode Studio',
    keywords: `Code 128, barcode, ${batch.startSerial}, ${batch.endSerial}`,
  });

  const fontStyle = getPdfFontStyle(config);
  const cols = Math.max(1, Math.round(config.columns));

  pages.forEach((pageItems, pageIdx) => {
    if (pageIdx > 0) {
      doc.addPage(pdfFormat, config.orientation);
    }

    // Pure white page background
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, geometry.pageWidthMm, geometry.pageHeightMm, 'F');

    // Pure black fill & text for maximum scanner contrast
    doc.setFillColor(0, 0, 0);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(config.fontSizePt);

    pageItems.forEach((item, idxOnPage) => {
      const col = idxOnPage % cols;
      const row = Math.floor(idxOnPage / cols);

      const cellX = config.marginXmm + col * (geometry.cellWidthMm + config.horizontalSpacingMm);
      const cellY = config.marginYmm + row * (geometry.cellHeightMm + config.verticalSpacingMm);
      const cellCenterX = cellX + geometry.cellWidthMm / 2;

      const metrics = computeLabelMetrics(item.totalModules, config, geometry);

      // Center vertically inside allocated cell
      const contentTopY = cellY + (geometry.cellHeightMm - metrics.totalContentHeightMm) / 2;
      const barStartX = cellCenterX - metrics.barsWidthMm / 2;
      const barY = contentTopY;

      // Render every Code 128 bar run as an exact vector rectangle
      for (const run of item.bars) {
        const rx = barStartX + run.start * metrics.effectiveModuleMm;
        const rw = run.width * metrics.effectiveModuleMm;
        doc.rect(rx, barY, rw, metrics.effectiveBarHeightMm, 'F');
      }

      // Render exact searchable serial number directly underneath
      const textBaselineY =
        barY +
        metrics.effectiveBarHeightMm +
        config.textGapMm +
        config.fontSizePt * 0.352778 * 0.82;

      doc.text(item.serial, cellCenterX, textBaselineY, {
        align: 'center',
      });
    });
  });

  if (options?.autoPrint) {
    doc.autoPrint();
  }

  return { doc, pageCount: pages.length };
}

/**
 * Generates and downloads a print-ready, 100% vector multi-page PDF document.
 */
export function exportBatchToVectorPdf(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig,
  options?: { autoPrint?: boolean; filenameSuffix?: string }
): { filename: string; pageCount: number } {
  const { doc, pageCount } = buildVectorPdfDocument(batch, config, {
    autoPrint: options?.autoPrint,
  });
  const filename = buildPdfFilename(batch, options?.filenameSuffix ?? '');
  doc.save(filename);
  return { filename, pageCount };
}

/**
 * Creates a Blob URL for the vector PDF (used for embedded Print Preview when iframe sandboxes block window.print).
 */
export function createPrintPdfBlobUrl(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig
): { blobUrl: string; pageCount: number; filename: string } {
  const { doc, pageCount } = buildVectorPdfDocument(batch, config, {
    autoPrint: false,
  });
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    pageCount,
    filename: buildPdfFilename(batch, '-print'),
  };
}
