import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, LogOut } from 'lucide-react';
import {
  DEFAULT_CONFIG,
  type ActiveTab,
  type BarcodeStudioConfig,
  type GeneratedBatch,
  type HistoryEntry,
} from './types/barcode';
import {
  computeSheetGeometry,
  generateBarcodeBatch,
  validateSerialRange,
} from './lib/barcodeEngine';
import { exportBatchToVectorPdf } from './lib/pdfExporter';
import { exportBatchToCsv } from './lib/csvExporter';
import {
  addHistoryEntry,
  clearSavedConfig,
  loadHistory,
  loadSavedConfig,
  saveConfig,
  saveHistory,
} from './lib/storage';
import { GeneratorView } from './components/GeneratorView';
import { PreviewView } from './components/PreviewView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { PrintSheetsPortal } from './components/PrintSheetsPortal';
import { PrintModal } from './components/PrintModal';
import { LoginView, type AuthUser } from './components/LoginView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { getDesignDefaultsPatch } from './components/DesignControls';
import { triggerReliableSheetPrint } from './lib/printHelper';

const DEFAULT_START_SERIAL = '7D148230917';
const DEFAULT_END_SERIAL = '7D148230966';

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'generator', label: 'Generator' },
  { id: 'preview', label: 'Preview' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('generator');
  const [config, setConfig] = useState<BarcodeStudioConfig>(() => loadSavedConfig());
  const [startSerial, setStartSerial] = useState<string>(DEFAULT_START_SERIAL);
  const [endSerial, setEndSerial] = useState<string>(DEFAULT_END_SERIAL);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Initialize with the reference example batch (7D148230917 -> 7D148230966, 50 labels) ready to inspect
  const [activeBatch, setActiveBatch] = useState<GeneratedBatch | null>(() => {
    const initialConfig = loadSavedConfig();
    const { batch } = generateBarcodeBatch(
      DEFAULT_START_SERIAL,
      DEFAULT_END_SERIAL,
      initialConfig
    );
    return batch;
  });

  // Persist user settings automatically whenever changed
  useEffect(() => {
    saveConfig(config);
  }, [config]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const validation = useMemo(
    () => validateSerialRange(startSerial, endSerial),
    [startSerial, endSerial]
  );

  const handleConfigChange = useCallback((patch: Partial<BarcodeStudioConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      // If barcode encoding subset changed while a batch is active, re-encode items immediately
      if (patch.barcodeFormat && patch.barcodeFormat !== prev.barcodeFormat) {
        setActiveBatch((curr) => {
          if (!curr) return curr;
          const { batch } = generateBarcodeBatch(curr.startSerial, curr.endSerial, next);
          return batch ?? curr;
        });
      }
      return next;
    });
  }, []);

  const runGeneration = useCallback(
    (
      startVal: string,
      endVal: string,
      targetConfig: BarcodeStudioConfig,
      options?: { navigateToPreview?: boolean; recordHistory?: boolean; toastLabel?: string }
    ) => {
      const { batch } = generateBarcodeBatch(startVal, endVal, targetConfig);
      if (!batch) return;

      setActiveBatch(batch);

      if (options?.recordHistory !== false) {
        const geometry = computeSheetGeometry(targetConfig);
        const pageCount = Math.max(1, Math.ceil(batch.items.length / geometry.perPage));
        const entry: HistoryEntry = {
          id: batch.id,
          createdAt: batch.createdAt,
          startSerial: batch.startSerial,
          endSerial: batch.endSerial,
          quantity: batch.items.length,
          pageCount,
          config: { ...targetConfig },
        };
        setHistory((prev) => addHistoryEntry(prev, entry));
      }

      if (options?.navigateToPreview) {
        setActiveTab('preview');
      }

      showToast(
        options?.toastLabel ??
          `Generated ${batch.items.length} verified Code 128 barcodes`
      );
    },
    [showToast]
  );

  const handleGenerate = useCallback(() => {
    runGeneration(startSerial, endSerial, config, {
      navigateToPreview: true,
      recordHistory: true,
    });
  }, [startSerial, endSerial, config, runGeneration]);

  const handleRegenerate = useCallback(() => {
    runGeneration(startSerial, endSerial, config, {
      navigateToPreview: false,
      recordHistory: true,
      toastLabel: 'Barcode sheet regenerated and verified',
    });
  }, [startSerial, endSerial, config, runGeneration]);

  const handleResetForm = useCallback(() => {
    setStartSerial(DEFAULT_START_SERIAL);
    setEndSerial(DEFAULT_END_SERIAL);
    setConfig({ ...DEFAULT_CONFIG });
    runGeneration(DEFAULT_START_SERIAL, DEFAULT_END_SERIAL, DEFAULT_CONFIG, {
      navigateToPreview: false,
      recordHistory: false,
      toastLabel: 'Form and A4 4×9 defaults reset',
    });
  }, [runGeneration]);

  const handleResetDesign = useCallback(() => {
    handleConfigChange(getDesignDefaultsPatch());
    showToast('Barcode geometry and spacing reset to defaults');
  }, [handleConfigChange, showToast]);

  const handleRestoreAllDefaults = useCallback(() => {
    clearSavedConfig();
    setConfig({ ...DEFAULT_CONFIG });
    showToast('Restored A4 4×9 factory preset');
  }, [showToast]);

  const handlePrint = useCallback(async () => {
    if (!activeBatch || activeBatch.items.length === 0) return;
    const result = await triggerReliableSheetPrint(activeBatch, config);
    if (result === 'blocked') {
      setPrintModalOpen(true);
    }
  }, [activeBatch, config]);

  const handleRetryDirectPrint = useCallback(async () => {
    if (!activeBatch || activeBatch.items.length === 0) return;
    const result = await triggerReliableSheetPrint(activeBatch, config);
    if (result === 'blocked') {
      showToast('Direct print is restricted in this preview frame — use the PDF toolbar or Download Print-Ready PDF.');
    } else {
      setPrintModalOpen(false);
    }
  }, [activeBatch, config, showToast]);

  const handleDownloadPdf = useCallback(() => {
    if (!activeBatch || activeBatch.items.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    // Defer slightly so button state paints before synchronous vector PDF assembly
    window.setTimeout(() => {
      try {
        const { filename, pageCount } = exportBatchToVectorPdf(activeBatch, config);
        showToast(`Downloaded ${filename} (${pageCount} ${pageCount === 1 ? 'page' : 'pages'})`);
      } finally {
        setIsExportingPdf(false);
      }
    }, 30);
  }, [activeBatch, config, isExportingPdf, showToast]);

  const handleDownloadCsv = useCallback(() => {
    if (!activeBatch || activeBatch.items.length === 0) return;
    const filename = exportBatchToCsv(activeBatch, config);
    showToast(`Exported ${filename}`);
  }, [activeBatch, config, showToast]);

  const handleReopenHistory = useCallback(
    (entry: HistoryEntry) => {
      setStartSerial(entry.startSerial);
      setEndSerial(entry.endSerial);
      setConfig({ ...entry.config });
      runGeneration(entry.startSerial, entry.endSerial, entry.config, {
        navigateToPreview: true,
        recordHistory: false,
        toastLabel: `Reopened batch ${entry.startSerial} → ${entry.endSerial}`,
      });
    },
    [runGeneration]
  );

  const handleDeleteHistory = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveHistory(next);
        return next;
      });
      showToast('History entry removed');
    },
    [showToast]
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
    showToast('Cleared all history entries');
  }, [showToast]);

  const handleAuthenticated = useCallback(
    (token: string, user: AuthUser) => {
      setAuthToken(token);
      setAuthUser(user);
      setActiveTab('generator');
      showToast(`Signed in as ${user.username}`);
    },
    [showToast]
  );

  const handleSignOut = useCallback(async () => {
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setAuthUser(null);
    setPrintModalOpen(false);
    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenToRevoke}`,
          },
        });
      } catch {
        // Session already cleared in client memory
      }
    }
  }, [authToken]);

  if (!authToken || !authUser) {
    return (
      <>
        <LoginView onAuthenticated={handleAuthenticated} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <div className="no-print min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('generator')}
              className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
            >
              <svg
                width="22"
                height="18"
                viewBox="0 0 22 18"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="0" y="1" width="2.5" height="16" fill="#0F172A" />
                <rect x="4" y="1" width="1.2" height="16" fill="#0F172A" />
                <rect x="6.8" y="1" width="3" height="16" fill="#1D4ED8" />
                <rect x="11.3" y="1" width="1.5" height="16" fill="#0F172A" />
                <rect x="14.3" y="1" width="2.2" height="16" fill="#0F172A" />
                <rect x="18" y="1" width="1.2" height="16" fill="#0F172A" />
                <rect x="20.4" y="1" width="1.6" height="16" fill="#0F172A" />
              </svg>
              <span className="font-display text-base font-extrabold tracking-tight text-slate-900">
                BARCODE STUDIO
              </span>
            </button>

            {/* Zone 2: 4 Clean Single-Line Navigation Links */}
            <nav
              aria-label="Primary navigation"
              className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'text-blue-700 font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-700 rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Install App, Primary Action & Admin Sign Out */}
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!activeBatch || isExportingPdf}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" />
                {isExportingPdf ? 'Exporting...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${authUser.username} — Sign out`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport Canvas */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeTab === 'generator' && (
            <GeneratorView
              startSerial={startSerial}
              endSerial={endSerial}
              onStartSerialChange={setStartSerial}
              onEndSerialChange={setEndSerial}
              validation={validation}
              config={config}
              onConfigChange={handleConfigChange}
              activeBatch={activeBatch}
              onGenerate={handleGenerate}
              onRegenerate={handleRegenerate}
              onResetForm={handleResetForm}
              onOpenPreview={() => setActiveTab('preview')}
              onPrint={handlePrint}
              onDownloadPdf={handleDownloadPdf}
              onDownloadCsv={handleDownloadCsv}
              isExportingPdf={isExportingPdf}
            />
          )}

          {activeTab === 'preview' && (
            <PreviewView
              batch={activeBatch}
              config={config}
              onConfigChange={handleConfigChange}
              onResetDesign={handleResetDesign}
              onGoToGenerator={() => setActiveTab('generator')}
              onPrint={handlePrint}
              onDownloadPdf={handleDownloadPdf}
              onDownloadCsv={handleDownloadCsv}
              isExportingPdf={isExportingPdf}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              entries={history}
              onReopen={handleReopenHistory}
              onDelete={handleDeleteHistory}
              onClearAll={handleClearHistory}
              onGoToGenerator={() => setActiveTab('generator')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              config={config}
              sampleSerial={activeBatch?.items[0]?.serial ?? startSerial}
              onConfigChange={handleConfigChange}
              onRestoreAllDefaults={handleRestoreAllDefaults}
            />
          )}
        </main>

        {/* Quiet Footer with Developer Attribution */}
        <footer className="border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>Barcode Studio · ISO/IEC 15417 Code 128 Vector Sheet Generator</span>
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-slate-600">
              <span>
                Developed by <strong className="font-semibold text-slate-900">Somnath</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://www.linkedin.com/in/somnath-singh-zeno2006/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-700 hover:text-blue-800 hover:underline transition-colors"
              >
                LinkedIn
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://somnath.zeno"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono text-slate-500 hover:text-blue-700 hover:underline transition-colors"
              >
                somnath.zeno
              </a>
            </div>
          </div>
        </footer>

        {/* Subtle Non-Blocking Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>

      {/* Print Fallback Modal when iframe sandbox blocks native window.print() */}
      <PrintModal
        open={printModalOpen}
        batch={activeBatch}
        config={config}
        onClose={() => setPrintModalOpen(false)}
        onRetryDirectPrint={handleRetryDirectPrint}
        onDownloaded={(filename) => showToast(`Downloaded ${filename}`)}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />

      {/* Dedicated Print-Only A4 Pages */}
      <PrintSheetsPortal batch={activeBatch} config={config} />
    </>
  );
}
