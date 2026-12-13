import {
  type BarcodeStudioConfig,
  type EncodedBarcodeItem,
  type GeneratedBatch,
} from '../types/barcode';
import {
  computeLabelMetrics,
  computeSheetGeometry,
  paginateBarcodes,
} from './barcodeEngine';

const FONT_WEIGHT_MAP = {
  normal: 400,
  semibold: 600,
  bold: 700,
} as const;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildPageSvgMarkup(
  pageItems: EncodedBarcodeItem[],
  config: BarcodeStudioConfig
): string {
  const geometry = computeSheetGeometry(config);
  const cols = Math.max(1, Math.round(config.columns));
  const fontSizeMm = config.fontSizePt * 0.352778;
  const fontWeight = FONT_WEIGHT_MAP[config.textBoldness];
  const fontStyle = config.textItalic ? 'italic' : 'normal';

  const labelGroups = pageItems
    .map((item, idxOnPage) => {
      const col = idxOnPage % cols;
      const row = Math.floor(idxOnPage / cols);

      const cellX =
        config.marginXmm +
        col * (geometry.cellWidthMm + config.horizontalSpacingMm);
      const cellY =
        config.marginYmm +
        row * (geometry.cellHeightMm + config.verticalSpacingMm);
      const cellCenterX = cellX + geometry.cellWidthMm / 2;

      const metrics = computeLabelMetrics(item.totalModules, config, geometry);
      const contentTopY =
        cellY + (geometry.cellHeightMm - metrics.totalContentHeightMm) / 2;
      const barStartX = cellCenterX - metrics.barsWidthMm / 2;
      const barY = contentTopY;
      const textBaselineY =
        barY +
        metrics.effectiveBarHeightMm +
        config.textGapMm +
        fontSizeMm * 0.82;

      const rects = item.bars
        .map((run) => {
          const rx = (barStartX + run.start * metrics.effectiveModuleMm).toFixed(4);
          const rw = (run.width * metrics.effectiveModuleMm).toFixed(4);
          return `<rect x="${rx}" y="${barY.toFixed(4)}" width="${rw}" height="${metrics.effectiveBarHeightMm.toFixed(4)}" fill="#000000" shape-rendering="crispEdges"/>`;
        })
        .join('');

      const textEl = `<text x="${cellCenterX.toFixed(4)}" y="${textBaselineY.toFixed(4)}" text-anchor="middle" fill="#000000" font-family="'Helvetica Neue', Helvetica, Arial, sans-serif" font-size="${fontSizeMm.toFixed(4)}" font-weight="${fontWeight}" font-style="${fontStyle}" letter-spacing="0.02em">${escapeXml(item.serial)}</text>`;

      return `<g>${rects}${textEl}</g>`;
    })
    .join('');

  // Slightly subtract 0.2mm from height in print container to prevent Chromium rounding into extra blank pages
  const safeHeightMm = Math.max(10, geometry.pageHeightMm - 0.2);

  return `<div class="sheet-page"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geometry.pageWidthMm} ${geometry.pageHeightMm}" width="${geometry.pageWidthMm}mm" height="${safeHeightMm}mm" style="display:block;width:${geometry.pageWidthMm}mm;height:${safeHeightMm}mm;background:#ffffff;"><rect x="0" y="0" width="${geometry.pageWidthMm}" height="${geometry.pageHeightMm}" fill="#ffffff"/>${labelGroups}</svg></div>`;
}

/**
 * Builds a complete standalone HTML document containing only the exact physical millimeter
 * vector SVG sheets and @page rules for crisp browser printing.
 */
export function buildStandalonePrintHtml(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig
): string {
  const geometry = computeSheetGeometry(config);
  const pages = paginateBarcodes(batch.items, geometry.perPage);
  const pagesMarkup = pages
    .map((pageItems) => buildPageSvgMarkup(pageItems, config))
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Barcode Studio Print Sheet (${escapeXml(batch.startSerial)} - ${escapeXml(batch.endSerial)})</title>
  <style>
    @page {
      size: ${geometry.pageWidthMm}mm ${geometry.pageHeightMm}mm;
      margin: 0mm;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet-page {
      width: ${geometry.pageWidthMm}mm;
      height: ${(geometry.pageHeightMm - 0.2).toFixed(2)}mm;
      margin: 0;
      padding: 0;
      background: #ffffff;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sheet-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  </style>
</head>
<body>${pagesMarkup}</body>
</html>`;
}

/**
 * Triggers native browser printing via a dedicated clean hidden iframe containing only the
 * exact vector A4 barcode sheets. Detects if the host environment (e.g. a sandboxed iframe
 * without allow-modals) silently blocked print() so the UI can open the interactive Print Sheet
 * modal with embedded PDF printing and one-click print-ready PDF download.
 */
export function triggerReliableSheetPrint(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig
): Promise<'printed' | 'blocked'> {
  return new Promise((resolve) => {
    const html = buildStandalonePrintHtml(batch, config);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';

    let settled = false;
    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    };

    const finish = (status: 'printed' | 'blocked') => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(status);
    };

    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        finish('blocked');
        return;
      }

      let beforePrintFired = false;
      const onBeforePrint = () => {
        beforePrintFired = true;
      };
      win.addEventListener('beforeprint', onBeforePrint, { once: true });

      const startTime = performance.now();
      try {
        win.focus();
        win.print();
      } catch {
        finish('blocked');
        return;
      }
      const elapsed = performance.now() - startTime;

      // In standard browsers, print() blocks while the dialog is open (>150ms) and/or fires beforeprint.
      // In sandboxed iframes without allow-modals, print() returns instantly (<80ms) with no beforeprint event.
      if (beforePrintFired || elapsed > 120) {
        finish('printed');
      } else {
        // Fallback check on main window as well (some browsers only honor top-frame window.print)
        let mainBeforePrint = false;
        const onMainBeforePrint = () => {
          mainBeforePrint = true;
        };
        window.addEventListener('beforeprint', onMainBeforePrint, { once: true });
        const mainStart = performance.now();
        try {
          window.print();
        } catch {
          // Blocked
        }
        const mainElapsed = performance.now() - mainStart;
        window.removeEventListener('beforeprint', onMainBeforePrint);

        if (mainBeforePrint || mainElapsed > 120) {
          finish('printed');
        } else {
          finish('blocked');
        }
      }
    };

    document.body.appendChild(iframe);

    // Populate iframe document synchronously via srcdoc / doc.write
    const doc = iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    } else {
      iframe.srcdoc = html;
    }

    // Safety timeout in case onload never fires
    window.setTimeout(() => finish('blocked'), 2500);
  });
}
