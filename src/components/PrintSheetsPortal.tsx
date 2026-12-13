import React, { useEffect, useMemo } from 'react';
import {
  type BarcodeStudioConfig,
  type GeneratedBatch,
} from '../types/barcode';
import { computeSheetGeometry, paginateBarcodes } from '../lib/barcodeEngine';
import { BarcodeSheetSvg } from './BarcodeSheetSvg';

interface PrintSheetsPortalProps {
  batch: GeneratedBatch | null;
  config: BarcodeStudioConfig;
}

/**
 * Dedicated print-only DOM tree.
 * Hidden completely on screen (.print-only-sheets) and rendered at exact
 * millimeter dimensions during browser printing (@media print) with dynamic @page sizing.
 */
export const PrintSheetsPortal: React.FC<PrintSheetsPortalProps> = ({
  batch,
  config,
}) => {
  const geometry = useMemo(() => computeSheetGeometry(config), [config]);
  const pages = useMemo(() => {
    if (!batch) return [];
    return paginateBarcodes(batch.items, geometry.perPage);
  }, [batch, geometry.perPage]);

  // Keep @page exact paper dimensions synchronized with selected paper size & orientation
  useEffect(() => {
    const styleId = 'barcode-studio-dynamic-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: ${geometry.pageWidthMm}mm ${geometry.pageHeightMm}mm; margin: 0mm; }`;
  }, [geometry.pageWidthMm, geometry.pageHeightMm]);

  if (!batch || pages.length === 0) {
    return null;
  }

  return (
    <div className="print-only-sheets" aria-hidden="true">
      {pages.map((pageItems, pageIndex) => (
        <div
          key={`print-page-${pageIndex}`}
          className="print-sheet-page"
          style={{
            width: `${geometry.pageWidthMm}mm`,
            height: `${geometry.pageHeightMm}mm`,
          }}
        >
          <BarcodeSheetSvg items={pageItems} config={config} printMode />
        </div>
      ))}
    </div>
  );
};
