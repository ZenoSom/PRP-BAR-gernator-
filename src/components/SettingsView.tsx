import React, { useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import {
  DEFAULT_CONFIG,
  PAPER_SIZES,
  type BarcodeStudioConfig,
  type Code128Variant,
  type PageOrientation,
  type PaperSizeId,
} from '../types/barcode';
import {
  computeLabelMetrics,
  computeSheetGeometry,
  encodeSingleCode128,
} from '../lib/barcodeEngine';
import { DesignControls } from './DesignControls';

interface SettingsViewProps {
  config: BarcodeStudioConfig;
  sampleSerial: string;
  onConfigChange: (patch: Partial<BarcodeStudioConfig>) => void;
  onRestoreAllDefaults: () => void;
}

const FONT_WEIGHT_MAP = {
  normal: 400,
  semibold: 600,
  bold: 700,
} as const;

export const SettingsView: React.FC<SettingsViewProps> = ({
  config,
  sampleSerial,
  onConfigChange,
  onRestoreAllDefaults,
}) => {
  const [savedNotice, setSavedNotice] = useState(false);

  const specimen = useMemo(
    () => encodeSingleCode128(sampleSerial || '7D148230917', 0, config.barcodeFormat),
    [sampleSerial, config.barcodeFormat]
  );

  const geometry = useMemo(() => computeSheetGeometry(config), [config]);
  const metrics = useMemo(
    () => computeLabelMetrics(specimen.totalModules || 134, config, geometry),
    [specimen.totalModules, config, geometry]
  );

  const handleConfirmSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  // Magnified single-cell specimen viewBox in mm
  const fontSizeMm = config.fontSizePt * 0.352778;
  const contentTopY = (geometry.cellHeightMm - metrics.totalContentHeightMm) / 2;
  const cellCenterX = geometry.cellWidthMm / 2;
  const barStartX = cellCenterX - metrics.barsWidthMm / 2;
  const textBaselineY =
    contentTopY +
    metrics.effectiveBarHeightMm +
    config.textGapMm +
    fontSizeMm * 0.82;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Barcode & Sheet Settings
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            All adjustments are saved automatically to your browser and applied immediately to Preview, Print, and PDF output.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRestoreAllDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore A4 4×9 Preset
          </button>
          <button
            type="button"
            onClick={handleConfirmSaved}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {savedNotice ? 'Preferences Saved' : 'Save Preferences'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Magnified Specimen & Default Paper Grid */}
        <div className="lg:col-span-5 space-y-6">
          {/* Magnified Single-Label Specimen */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Single-Label Specimen (Magnified)
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {geometry.cellWidthMm.toFixed(1)} × {geometry.cellHeightMm.toFixed(1)} mm cell
              </span>
            </div>

            <div className="bg-slate-100 rounded-lg p-6 flex items-center justify-center border border-slate-200/80">
              <div className="w-full max-w-[340px] bg-white shadow-sm border border-dashed border-slate-300">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox={`0 0 ${geometry.cellWidthMm} ${geometry.cellHeightMm}`}
                  className="w-full h-auto block"
                  role="img"
                  aria-label={`Magnified Code 128 preview for ${specimen.serial}`}
                >
                  <rect
                    x={0}
                    y={0}
                    width={geometry.cellWidthMm}
                    height={geometry.cellHeightMm}
                    fill="#ffffff"
                  />
                  {specimen.bars.map((run, idx) => (
                    <rect
                      key={idx}
                      x={barStartX + run.start * metrics.effectiveModuleMm}
                      y={contentTopY}
                      width={run.width * metrics.effectiveModuleMm}
                      height={metrics.effectiveBarHeightMm}
                      fill="#000000"
                      shapeRendering="crispEdges"
                    />
                  ))}
                  <text
                    x={cellCenterX}
                    y={textBaselineY}
                    textAnchor="middle"
                    fill="#000000"
                    fontFamily="'Helvetica Neue', Helvetica, Arial, sans-serif"
                    fontSize={fontSizeMm}
                    fontWeight={FONT_WEIGHT_MAP[config.textBoldness]}
                    fontStyle={config.textItalic ? 'italic' : 'normal'}
                    letterSpacing="0.02em"
                  >
                    {specimen.serial}
                  </text>
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="space-y-0.5">
                <div className="text-slate-500">Effective X-Dimension</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.effectiveModuleMm.toFixed(3)} mm ({metrics.xDimMils.toFixed(1)} mil)
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-slate-500">Bars Footprint</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.barsWidthMm.toFixed(2)} × {metrics.effectiveBarHeightMm.toFixed(1)} mm
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-slate-500">Quiet Zone (Left & Right)</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.quietZoneMm.toFixed(2)} mm (10X)
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-slate-500">Encoded Modules</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900">
                  {specimen.totalModules} modules ({config.barcodeFormat})
                </div>
              </div>
            </div>
          </div>

          {/* Default Paper & Grid Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Default Sheet Format
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="settings-paper"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Paper Size
                </label>
                <select
                  id="settings-paper"
                  value={config.paperSize}
                  onChange={(e) =>
                    onConfigChange({ paperSize: e.target.value as PaperSizeId })
                  }
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                >
                  {Object.values(PAPER_SIZES).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-orient"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Orientation
                </label>
                <select
                  id="settings-orient"
                  value={config.orientation}
                  onChange={(e) =>
                    onConfigChange({
                      orientation: e.target.value as PageOrientation,
                    })
                  }
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-cols"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Columns
                </label>
                <input
                  id="settings-cols"
                  type="number"
                  min={1}
                  max={8}
                  value={config.columns}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v)) {
                      onConfigChange({ columns: Math.max(1, Math.min(8, v)) });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-rows"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Rows per Page
                </label>
                <input
                  id="settings-rows"
                  type="number"
                  min={1}
                  max={20}
                  value={config.rowsPerPage}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v)) {
                      onConfigChange({ rowsPerPage: Math.max(1, Math.min(20, v)) });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-format"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Code 128 Encoding Mode
              </label>
              <select
                id="settings-format"
                value={config.barcodeFormat}
                onChange={(e) =>
                  onConfigChange({
                    barcodeFormat: e.target.value as Code128Variant,
                  })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              >
                <option value="CODE128">Code 128 Auto (Recommended — optimal A/B/C compression)</option>
                <option value="CODE128B">Code 128B (Full ASCII alphanumeric)</option>
                <option value="CODE128C">Code 128C (High-density numeric pairs)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right: Detailed Design & Spacing Sliders */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <DesignControls
            config={config}
            sampleModuleCount={specimen.totalModules || 134}
            onChange={onConfigChange}
            onResetDesign={() =>
              onConfigChange({
                barThicknessMm: DEFAULT_CONFIG.barThicknessMm,
                barcodeWidthPercent: DEFAULT_CONFIG.barcodeWidthPercent,
                barcodeHeightMm: DEFAULT_CONFIG.barcodeHeightMm,
                fontSizePt: DEFAULT_CONFIG.fontSizePt,
                textBoldness: DEFAULT_CONFIG.textBoldness,
                textItalic: DEFAULT_CONFIG.textItalic,
                textGapMm: DEFAULT_CONFIG.textGapMm,
                horizontalSpacingMm: DEFAULT_CONFIG.horizontalSpacingMm,
                verticalSpacingMm: DEFAULT_CONFIG.verticalSpacingMm,
                marginXmm: DEFAULT_CONFIG.marginXmm,
                marginYmm: DEFAULT_CONFIG.marginYmm,
              })
            }
          />
        </div>
      </div>
    </div>
  );
};
