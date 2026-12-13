import { type BarcodeStudioConfig, type GeneratedBatch } from '../types/barcode';
import { computeSheetGeometry } from './barcodeEngine';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Downloads the complete generated serial number list with grid coordinates & verification status as CSV.
 */
export function exportBatchToCsv(
  batch: GeneratedBatch,
  config: BarcodeStudioConfig
): string {
  const geometry = computeSheetGeometry(config);
  const cols = Math.max(1, Math.round(config.columns));

  const header = ['Index', 'SerialNumber', 'BarcodeFormat', 'Page', 'Row', 'Column', 'Verified'];
  const rows = batch.items.map((item, idx) => {
    const page = Math.floor(idx / geometry.perPage) + 1;
    const idxOnPage = idx % geometry.perPage;
    const row = Math.floor(idxOnPage / cols) + 1;
    const col = (idxOnPage % cols) + 1;

    return [
      idx + 1,
      item.serial,
      config.barcodeFormat,
      page,
      row,
      col,
      item.verified ? 'VALID' : 'ERROR',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [header.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const safeStart = batch.startSerial.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeEnd = batch.endSerial.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `serials-code128-${safeStart}-to-${safeEnd}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}
