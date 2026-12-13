export type PaperSizeId = 'a4' | 'letter' | 'legal';

export type PageOrientation = 'portrait' | 'landscape';

export type Code128Variant = 'CODE128' | 'CODE128B' | 'CODE128C';

export type TextBoldness = 'normal' | 'semibold' | 'bold';

export type ActiveTab = 'generator' | 'preview' | 'history' | 'settings';

export interface PaperDimensionsMm {
  id: PaperSizeId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PAPER_SIZES: Record<PaperSizeId, PaperDimensionsMm> = {
  a4: { id: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  letter: { id: 'letter', label: 'US Letter (215.9 × 279.4 mm)', widthMm: 215.9, heightMm: 279.4 },
  legal: { id: 'legal', label: 'US Legal (215.9 × 355.6 mm)', widthMm: 215.9, heightMm: 355.6 },
};

export interface BarcodeDesignSettings {
  /** Code 128 encoding mode (auto optimizes A/B/C for compact, thick bars) */
  barcodeFormat: Code128Variant;
  /** Target width of a single narrow module (X-dimension) in mm */
  barThicknessMm: number;
  /** Maximum target barcode width as percentage of cell width (55-100%) */
  barcodeWidthPercent: number;
  /** Height of vertical barcode bars in mm */
  barcodeHeightMm: number;
  /** Serial number font size in pt */
  fontSizePt: number;
  /** Font weight for serial number */
  textBoldness: TextBoldness;
  /** Italic styling matching the industrial bold-italic reference label */
  textItalic: boolean;
  /** Vertical gap between bottom of barcode bars and serial text in mm */
  textGapMm: number;
  /** Horizontal gap between barcode columns in mm */
  horizontalSpacingMm: number;
  /** Vertical gap between barcode rows in mm */
  verticalSpacingMm: number;
  /** Left & right page margins in mm */
  marginXmm: number;
  /** Top & bottom page margins in mm */
  marginYmm: number;
}

export interface SheetLayoutSettings {
  paperSize: PaperSizeId;
  orientation: PageOrientation;
  columns: number;
  rowsPerPage: number;
}

export interface BarcodeStudioConfig extends BarcodeDesignSettings, SheetLayoutSettings {}

export const DEFAULT_CONFIG: BarcodeStudioConfig = {
  barcodeFormat: 'CODE128',
  paperSize: 'a4',
  orientation: 'portrait',
  columns: 4,
  rowsPerPage: 9,
  barThicknessMm: 0.31,
  barcodeWidthPercent: 96,
  barcodeHeightMm: 16.5,
  fontSizePt: 9.5,
  textBoldness: 'bold',
  textItalic: true,
  textGapMm: 1.5,
  horizontalSpacingMm: 5,
  verticalSpacingMm: 5.5,
  marginXmm: 10,
  marginYmm: 12,
};

export interface BarRun {
  /** Starting module index (0-based from left of start symbol) */
  start: number;
  /** Number of consecutive black modules (1, 2, 3, or 4) */
  width: number;
}

export interface EncodedBarcodeItem {
  index: number;
  serial: string;
  binary: string;
  bars: BarRun[];
  totalModules: number;
  decodedSerial: string | null;
  checksumValid: boolean;
  verified: boolean;
  error?: string;
}

export interface SerialRangeValidation {
  valid: boolean;
  error?: string;
  warning?: string;
  prefix: string;
  startNumStr: string;
  endNumStr: string;
  digitLength: number;
  quantity: number;
}

export interface BatchVerificationReport {
  allUnique: boolean;
  duplicateCount: number;
  allEncodedMatchSerial: boolean;
  firstMatchesStart: boolean;
  lastMatchesEnd: boolean;
  countMatchesQuantity: boolean;
  allValidCode128: boolean;
  mismatchCount: number;
  passed: boolean;
}

export interface GeneratedBatch {
  id: string;
  createdAt: string;
  startSerial: string;
  endSerial: string;
  requestedQuantity: number;
  items: EncodedBarcodeItem[];
  verification: BatchVerificationReport;
  configSnapshot: BarcodeStudioConfig;
}

export interface HistoryEntry {
  id: string;
  createdAt: string;
  startSerial: string;
  endSerial: string;
  quantity: number;
  pageCount: number;
  config: BarcodeStudioConfig;
}

export interface ComputedSheetGeometry {
  pageWidthMm: number;
  pageHeightMm: number;
  usableWidthMm: number;
  usableHeightMm: number;
  cellWidthMm: number;
  cellHeightMm: number;
  perPage: number;
}

export interface ComputedLabelMetrics {
  /** Effective module width (X-dimension) in mm after respecting uniform cell fit */
  effectiveModuleMm: number;
  /** X-dimension in mils (thousandths of an inch) */
  xDimMils: number;
  /** Quiet zone width on each side in mm */
  quietZoneMm: number;
  /** Width of bars only (excluding quiet zones) in mm */
  barsWidthMm: number;
  /** Total footprint width including left & right quiet zones in mm */
  totalWidthMm: number;
  /** Effective bar height in mm */
  effectiveBarHeightMm: number;
  /** Font height approximation in mm */
  textHeightMm: number;
  /** Total vertical content height (bars + gap + text) in mm */
  totalContentHeightMm: number;
  /** True if requested barThicknessMm had to be uniformly scaled down to fit cell width */
  scaledToFitWidth: boolean;
  /** True if bar height had to be trimmed to fit cell height */
  scaledToFitHeight: boolean;
  /** True if effectiveModuleMm < 0.19mm (below standard handheld scanner recommendation) */
  lowReadabilityWarning: boolean;
}
