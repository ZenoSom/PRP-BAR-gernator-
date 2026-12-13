import {
  DEFAULT_CONFIG,
  type BarcodeStudioConfig,
  type HistoryEntry,
} from '../types/barcode';

const SETTINGS_KEY = 'barcode_studio_settings_v1';
const HISTORY_KEY = 'barcode_studio_history_v1';
const MAX_HISTORY_ITEMS = 40;

export function loadSavedConfig(): BarcodeStudioConfig {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<BarcodeStudioConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: BarcodeStudioConfig): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearSavedConfig(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // Ignore
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as HistoryEntry[];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function addHistoryEntry(
  existing: HistoryEntry[],
  entry: HistoryEntry
): HistoryEntry[] {
  // Deduplicate immediate identical range + config if re-clicked, keeping latest at top
  const filtered = existing.filter(
    (item) =>
      !(
        item.startSerial === entry.startSerial &&
        item.endSerial === entry.endSerial &&
        item.config.columns === entry.config.columns &&
        item.config.rowsPerPage === entry.config.rowsPerPage &&
        item.config.paperSize === entry.config.paperSize &&
        item.config.orientation === entry.config.orientation
      )
  );
  const next = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  saveHistory(next);
  return next;
}
