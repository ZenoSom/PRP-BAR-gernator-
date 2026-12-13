import JsBarcode, { type JsBarcodeDataTarget } from 'jsbarcode';
import {
  PAPER_SIZES,
  type BarcodeStudioConfig,
  type BarRun,
  type BatchVerificationReport,
  type Code128Variant,
  type ComputedLabelMetrics,
  type ComputedSheetGeometry,
  type EncodedBarcodeItem,
  type GeneratedBatch,
  type SerialRangeValidation,
} from '../types/barcode';
import { decodeAndVerifyCode128 } from './code128Verifier';

export const MAX_BATCH_QUANTITY = 2500;
const QUIET_ZONE_MODULES = 10; // ISO/IEC 15417 minimum 10X quiet zone on each side
const ASCII_PRINTABLE_REGEX = /^[\x20-\x7E]+$/;
const SERIAL_SPLIT_REGEX = /^(.*?)(\d+)$/;

/**
 * Validates and parses a start & end serial range.
 * Automatically identifies the common alphanumeric prefix and trailing numeric sequence
 * while preserving original digit padding (using BigInt for arbitrary length precision).
 */
export function validateSerialRange(startRaw: string, endRaw: string): SerialRangeValidation {
  const start = startRaw.trim();
  const end = endRaw.trim();

  if (!start || !end) {
    return {
      valid: false,
      error: 'Enter both a starting and ending serial number.',
      prefix: '',
      startNumStr: '',
      endNumStr: '',
      digitLength: 0,
      quantity: 0,
    };
  }

  if (!ASCII_PRINTABLE_REGEX.test(start) || !ASCII_PRINTABLE_REGEX.test(end)) {
    return {
      valid: false,
      error: 'Serial numbers must contain only standard ASCII characters supported by Code 128.',
      prefix: '',
      startNumStr: '',
      endNumStr: '',
      digitLength: 0,
      quantity: 0,
    };
  }

  const startMatch = start.match(SERIAL_SPLIT_REGEX);
  const endMatch = end.match(SERIAL_SPLIT_REGEX);

  if (!startMatch || !endMatch) {
    return {
      valid: false,
      error: 'Both serial numbers must end with a numeric sequence (e.g., 7D148230917).',
      prefix: '',
      startNumStr: '',
      endNumStr: '',
      digitLength: 0,
      quantity: 0,
    };
  }

  const [, startPrefix, startNumStr] = startMatch;
  const [, endPrefix, endNumStr] = endMatch;

  if (startPrefix !== endPrefix) {
    return {
      valid: false,
      error: `Serial prefixes do not match ("${startPrefix || '(none)'}" vs "${endPrefix || '(none)'}"). Both serials must share the same prefix.`,
      prefix: startPrefix,
      startNumStr,
      endNumStr,
      digitLength: startNumStr.length,
      quantity: 0,
    };
  }

  // Detect inconsistent zero-padding when end has fewer digits than start
  if (endNumStr.length < startNumStr.length) {
    return {
      valid: false,
      error: `Numeric suffix length mismatch: start has ${startNumStr.length} digits (${startNumStr}) while end has ${endNumStr.length} digits (${endNumStr}).`,
      prefix: startPrefix,
      startNumStr,
      endNumStr,
      digitLength: startNumStr.length,
      quantity: 0,
    };
  }

  // If end has extra leading zeros not matching start's digit width
  if (endNumStr.length > startNumStr.length && endNumStr.startsWith('0')) {
    return {
      valid: false,
      error: `Inconsistent leading zeros: start has ${startNumStr.length} digits (${startNumStr}) while end has ${endNumStr.length} zero-padded digits (${endNumStr}).`,
      prefix: startPrefix,
      startNumStr,
      endNumStr,
      digitLength: startNumStr.length,
      quantity: 0,
    };
  }

  const startVal = BigInt(startNumStr);
  const endVal = BigInt(endNumStr);

  if (endVal < startVal) {
    return {
      valid: false,
      error: 'Ending serial number must be greater than or equal to the starting serial number.',
      prefix: startPrefix,
      startNumStr,
      endNumStr,
      digitLength: startNumStr.length,
      quantity: 0,
    };
  }

  const diff = endVal - startVal + 1n;
  if (diff > BigInt(MAX_BATCH_QUANTITY)) {
    return {
      valid: false,
      error: `Batch size (${diff.toLocaleString()}) exceeds the single-document limit of ${MAX_BATCH_QUANTITY.toLocaleString()} barcodes. Split into smaller batches for fast printing and PDF export.`,
      prefix: startPrefix,
      startNumStr,
      endNumStr,
      digitLength: startNumStr.length,
      quantity: Number(diff > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : diff),
    };
  }

  const quantity = Number(diff);
  const warning =
    quantity > 500
      ? `Large batch (${quantity} labels). Preview and vector PDF export are supported, though generation may take a moment.`
      : undefined;

  return {
    valid: true,
    warning,
    prefix: startPrefix,
    startNumStr,
    endNumStr,
    digitLength: startNumStr.length,
    quantity,
  };
}

/**
 * Generates the exact sequential serial number list from a validated range.
 */
export function expandSerialNumbers(validation: SerialRangeValidation): string[] {
  if (!validation.valid || validation.quantity <= 0) {
    return [];
  }

  const startVal = BigInt(validation.startNumStr);
  const results: string[] = new Array(validation.quantity);

  for (let i = 0; i < validation.quantity; i++) {
    const numStr = (startVal + BigInt(i)).toString().padStart(validation.digitLength, '0');
    results[i] = `${validation.prefix}${numStr}`;
  }

  return results;
}

/**
 * Extracts contiguous bar runs from a Code 128 binary string ("110100...").
 */
export function extractBarRuns(binary: string): BarRun[] {
  const runs: BarRun[] = [];
  let i = 0;
  const len = binary.length;

  while (i < len) {
    if (binary[i] === '1') {
      const start = i;
      while (i < len && binary[i] === '1') {
        i++;
      }
      runs.push({ start, width: i - start });
    } else {
      i++;
    }
  }

  return runs;
}

/**
 * Encodes a single serial string using JsBarcode's genuine Code 128 encoder,
 * then independently verifies the binary output via our ISO/IEC 15417 decoder.
 */
export function encodeSingleCode128(
  serial: string,
  index: number,
  format: Code128Variant = 'CODE128'
): EncodedBarcodeItem {
  const target: JsBarcodeDataTarget = {};
  let effectiveFormat: Code128Variant = format;

  // Code 128C only accepts even-length pure numeric strings; fall back to auto CODE128 if incompatible
  if (effectiveFormat === 'CODE128C' && !/^(\d\d)+$/.test(serial)) {
    effectiveFormat = 'CODE128';
  }

  try {
    JsBarcode(target, serial, {
      format: effectiveFormat,
      displayValue: false,
    });
  } catch (err) {
    return {
      index,
      serial,
      binary: '',
      bars: [],
      totalModules: 0,
      decodedSerial: null,
      checksumValid: false,
      verified: false,
      error: err instanceof Error ? err.message : 'Code 128 encoding failed',
    };
  }

  const encoding = target.encodings?.[0];
  if (!encoding || !encoding.data) {
    return {
      index,
      serial,
      binary: '',
      bars: [],
      totalModules: 0,
      decodedSerial: null,
      checksumValid: false,
      verified: false,
      error: 'No Code 128 encoding produced',
    };
  }

  const binary = encoding.data;
  const bars = extractBarRuns(binary);
  const verification = decodeAndVerifyCode128(binary);
  const matchesSerial = verification.valid && verification.decodedText === serial;

  return {
    index,
    serial,
    binary,
    bars,
    totalModules: binary.length,
    decodedSerial: verification.decodedText,
    checksumValid: verification.checksumValid,
    verified: matchesSerial,
    error: matchesSerial ? undefined : verification.error ?? 'Decoded barcode does not match serial',
  };
}

/**
 * Generates and verifies a complete Code 128 barcode batch from start & end serials.
 */
export function generateBarcodeBatch(
  startSerial: string,
  endSerial: string,
  config: BarcodeStudioConfig
): { batch: GeneratedBatch | null; validation: SerialRangeValidation } {
  const validation = validateSerialRange(startSerial, endSerial);
  if (!validation.valid) {
    return { batch: null, validation };
  }

  const serials = expandSerialNumbers(validation);
  const items = serials.map((serial, idx) =>
    encodeSingleCode128(serial, idx, config.barcodeFormat)
  );

  // Full quality & uniqueness audit
  const seen = new Set<string>();
  let duplicateCount = 0;
  let mismatchCount = 0;
  let allValidCode128 = true;

  for (const item of items) {
    if (seen.has(item.serial)) {
      duplicateCount++;
    } else {
      seen.add(item.serial);
    }
    if (!item.verified) {
      mismatchCount++;
    }
    if (!item.checksumValid || !item.binary) {
      allValidCode128 = false;
    }
  }

  const firstMatchesStart = items.length > 0 && items[0].serial === startSerial.trim();
  const lastMatchesEnd =
    items.length > 0 && items[items.length - 1].serial === endSerial.trim();
  const countMatchesQuantity = items.length === validation.quantity;
  const allUnique = duplicateCount === 0;
  const allEncodedMatchSerial = mismatchCount === 0;

  const verification: BatchVerificationReport = {
    allUnique,
    duplicateCount,
    allEncodedMatchSerial,
    firstMatchesStart,
    lastMatchesEnd,
    countMatchesQuantity,
    allValidCode128,
    mismatchCount,
    passed:
      allUnique &&
      allEncodedMatchSerial &&
      firstMatchesStart &&
      lastMatchesEnd &&
      countMatchesQuantity &&
      allValidCode128,
  };

  const batch: GeneratedBatch = {
    id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    startSerial: startSerial.trim(),
    endSerial: endSerial.trim(),
    requestedQuantity: validation.quantity,
    items,
    verification,
    configSnapshot: { ...config },
  };

  return { batch, validation };
}

/**
 * Computes exact physical page and cell geometry in millimeters.
 * Shared identically by Preview, Print CSS, and Vector PDF Exporter.
 */
export function computeSheetGeometry(config: BarcodeStudioConfig): ComputedSheetGeometry {
  const paper = PAPER_SIZES[config.paperSize];
  const pageWidthMm = config.orientation === 'portrait' ? paper.widthMm : paper.heightMm;
  const pageHeightMm = config.orientation === 'portrait' ? paper.heightMm : paper.widthMm;

  const cols = Math.max(1, Math.min(10, Math.round(config.columns)));
  const rows = Math.max(1, Math.min(25, Math.round(config.rowsPerPage)));

  const usableWidthMm = Math.max(20, pageWidthMm - config.marginXmm * 2);
  const usableHeightMm = Math.max(20, pageHeightMm - config.marginYmm * 2);

  const totalHGap = config.horizontalSpacingMm * (cols - 1);
  const totalVGap = config.verticalSpacingMm * (rows - 1);

  const cellWidthMm = Math.max(10, (usableWidthMm - totalHGap) / cols);
  const cellHeightMm = Math.max(8, (usableHeightMm - totalVGap) / rows);

  return {
    pageWidthMm,
    pageHeightMm,
    usableWidthMm,
    usableHeightMm,
    cellWidthMm,
    cellHeightMm,
    perPage: cols * rows,
  };
}

/**
 * Computes uniform, scanner-safe physical label dimensions inside a grid cell.
 * Guarantees bars are NEVER stretched non-uniformly: every module uses one exact X-dimension.
 */
export function computeLabelMetrics(
  totalModules: number,
  config: BarcodeStudioConfig,
  geometry: ComputedSheetGeometry
): ComputedLabelMetrics {
  const safeModules = Math.max(35, totalModules);
  const modulesWithQuietZone = safeModules + QUIET_ZONE_MODULES * 2;

  // Allowed horizontal footprint inside the cell based on user's Barcode Width %
  const maxAllowedWidthMm =
    geometry.cellWidthMm * (Math.min(100, Math.max(45, config.barcodeWidthPercent)) / 100);

  // Module width cap from available width
  const maxModuleFromWidth = maxAllowedWidthMm / modulesWithQuietZone;

  // Choose the smaller of user's desired barThicknessMm and max uniform fit
  const scaledToFitWidth = config.barThicknessMm > maxModuleFromWidth + 0.0005;
  const effectiveModuleMm = Math.min(config.barThicknessMm, maxModuleFromWidth);

  const quietZoneMm = effectiveModuleMm * QUIET_ZONE_MODULES;
  const barsWidthMm = effectiveModuleMm * safeModules;
  const totalWidthMm = barsWidthMm + quietZoneMm * 2;

  // Text height in mm (1 pt = 0.352778 mm; cap+descender line height ~1.18x)
  const textHeightMm = config.fontSizePt * 0.352778 * 1.15;

  // Ensure bars + text gap + text never exceed cell height
  const maxBarHeightMm = Math.max(5, geometry.cellHeightMm - config.textGapMm - textHeightMm - 0.8);
  const scaledToFitHeight = config.barcodeHeightMm > maxBarHeightMm + 0.05;
  const effectiveBarHeightMm = Math.min(config.barcodeHeightMm, maxBarHeightMm);

  const totalContentHeightMm = effectiveBarHeightMm + config.textGapMm + textHeightMm;
  const xDimMils = effectiveModuleMm / 0.0254;
  const lowReadabilityWarning = effectiveModuleMm < 0.19;

  return {
    effectiveModuleMm,
    xDimMils,
    quietZoneMm,
    barsWidthMm,
    totalWidthMm,
    effectiveBarHeightMm,
    textHeightMm,
    totalContentHeightMm,
    scaledToFitWidth,
    scaledToFitHeight,
    lowReadabilityWarning,
  };
}

/**
 * Splits items into pages of (columns * rowsPerPage) items.
 */
export function paginateBarcodes(
  items: EncodedBarcodeItem[],
  perPage: number
): EncodedBarcodeItem[][] {
  if (items.length === 0) return [];
  const safePerPage = Math.max(1, perPage);
  const pages: EncodedBarcodeItem[][] = [];
  for (let i = 0; i < items.length; i += safePerPage) {
    pages.push(items.slice(i, i + safePerPage));
  }
  return pages;
}
