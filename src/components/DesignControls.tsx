import React from 'react';
import { RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  DEFAULT_CONFIG,
  type BarcodeStudioConfig,
  type TextBoldness,
} from '../types/barcode';
import { computeLabelMetrics, computeSheetGeometry } from '../lib/barcodeEngine';

interface DesignControlsProps {
  config: BarcodeStudioConfig;
  sampleModuleCount: number;
  onChange: (patch: Partial<BarcodeStudioConfig>) => void;
  onResetDesign: () => void;
  compact?: boolean;
}

interface SliderFieldProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  hint?: string;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
  hint,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs">
      <label className="font-medium text-slate-700">{label}</label>
      <span className="font-mono tabular-nums text-slate-900 font-medium">
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
    />
    {hint && <p className="text-[11px] text-slate-500 leading-snug">{hint}</p>}
  </div>
);

export const DesignControls: React.FC<DesignControlsProps> = ({
  config,
  sampleModuleCount,
  onChange,
  onResetDesign,
  compact = false,
}) => {
  const geometry = computeSheetGeometry(config);
  const metrics = computeLabelMetrics(sampleModuleCount, config, geometry);

  return (
    <div className={compact ? 'space-y-5' : 'space-y-6'}>
      {/* Section: Barcode Proportions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Barcode Geometry
          </h3>
          <button
            type="button"
            onClick={onResetDesign}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset defaults
          </button>
        </div>

        <SliderField
          label="Bar / Module Thickness (X-dim)"
          valueLabel={`${config.barThicknessMm.toFixed(2)} mm`}
          value={config.barThicknessMm}
          min={0.19}
          max={0.45}
          step={0.01}
          onChange={(val) => onChange({ barThicknessMm: val })}
          hint={
            metrics.scaledToFitWidth
              ? `Uniformly fitted to ${metrics.effectiveModuleMm.toFixed(2)} mm (${metrics.xDimMils.toFixed(1)} mil) to keep 10X quiet zones inside cell.`
              : `Active X-dimension: ${metrics.effectiveModuleMm.toFixed(2)} mm (${metrics.xDimMils.toFixed(1)} mil).`
          }
        />

        <SliderField
          label="Barcode Width (Uniform Fit)"
          valueLabel={`${config.barcodeWidthPercent}% (${metrics.barsWidthMm.toFixed(1)} mm)`}
          value={config.barcodeWidthPercent}
          min={55}
          max={100}
          step={1}
          onChange={(val) => onChange({ barcodeWidthPercent: val })}
          hint="Scales module width uniformly — never stretches bar ratios."
        />

        <SliderField
          label="Barcode Height"
          valueLabel={`${metrics.effectiveBarHeightMm.toFixed(1)} mm`}
          value={config.barcodeHeightMm}
          min={8}
          max={28}
          step={0.5}
          onChange={(val) => onChange({ barcodeHeightMm: val })}
          hint={
            metrics.scaledToFitHeight
              ? `Capped to ${metrics.effectiveBarHeightMm.toFixed(1)} mm to fit row height (${geometry.cellHeightMm.toFixed(1)} mm).`
              : undefined
          }
        />
      </div>

      <hr className="border-slate-200" />

      {/* Section: Serial Typography */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Serial Number Typography
        </h3>

        <SliderField
          label="Text Font Size"
          valueLabel={`${config.fontSizePt.toFixed(1)} pt`}
          value={config.fontSizePt}
          min={6.5}
          max={14}
          step={0.5}
          onChange={(val) => onChange({ fontSizePt: val })}
        />

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">
            Text Boldness & Style
          </span>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['normal', 'semibold', 'bold'] as TextBoldness[]).map((weight) => (
                <button
                  key={weight}
                  type="button"
                  onClick={() => onChange({ textBoldness: weight })}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.textBoldness === weight
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {weight === 'normal'
                    ? 'Regular'
                    : weight === 'semibold'
                      ? 'Semi'
                      : 'Bold'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onChange({ textItalic: !config.textItalic })}
              aria-pressed={config.textItalic}
              className={`px-3 py-2 text-xs font-semibold italic rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.textItalic
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Toggle italic serial label"
            >
              Italic
            </button>
          </div>
        </div>

        <SliderField
          label="Barcode-to-Serial Gap"
          valueLabel={`${config.textGapMm.toFixed(1)} mm`}
          value={config.textGapMm}
          min={0.5}
          max={5}
          step={0.1}
          onChange={(val) => onChange({ textGapMm: val })}
        />
      </div>

      <hr className="border-slate-200" />

      {/* Section: Sheet Spacing & Margins */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Label Spacing & Margins
        </h3>

        <SliderField
          label="Horizontal Label Spacing"
          valueLabel={`${config.horizontalSpacingMm.toFixed(1)} mm`}
          value={config.horizontalSpacingMm}
          min={0}
          max={16}
          step={0.5}
          onChange={(val) => onChange({ horizontalSpacingMm: val })}
        />

        <SliderField
          label="Vertical Label Spacing"
          valueLabel={`${config.verticalSpacingMm.toFixed(1)} mm`}
          value={config.verticalSpacingMm}
          min={0}
          max={16}
          step={0.5}
          onChange={(val) => onChange({ verticalSpacingMm: val })}
        />

        <div className="grid grid-cols-2 gap-3">
          <SliderField
            label="Side Margins"
            valueLabel={`${config.marginXmm} mm`}
            value={config.marginXmm}
            min={5}
            max={25}
            step={1}
            onChange={(val) => onChange({ marginXmm: val })}
          />
          <SliderField
            label="Top / Bottom"
            valueLabel={`${config.marginYmm} mm`}
            value={config.marginYmm}
            min={5}
            max={25}
            step={1}
            onChange={(val) => onChange({ marginYmm: val })}
          />
        </div>
      </div>

      <hr className="border-slate-200" />

      {/* Scanner Readability Summary (Real Computed Optical Geometry) */}
      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-2 font-medium">
          {metrics.lowReadabilityWarning ? (
            <>
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-amber-800">
                Narrow modules ({metrics.xDimMils.toFixed(1)} mil) — reduce columns or increase width
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="text-emerald-800">
                Scanner-ready Code 128 ({metrics.xDimMils.toFixed(1)} mil · 10X quiet zone)
              </span>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600 font-mono tabular-nums pt-1">
          <span>Cell: {geometry.cellWidthMm.toFixed(1)} × {geometry.cellHeightMm.toFixed(1)} mm</span>
          <span>Bars: {metrics.barsWidthMm.toFixed(1)} × {metrics.effectiveBarHeightMm.toFixed(1)} mm</span>
          <span>Quiet zone: {metrics.quietZoneMm.toFixed(1)} mm</span>
          <span>Per page: {geometry.perPage} labels</span>
        </div>
      </div>
    </div>
  );
};

export function getDesignDefaultsPatch(): Partial<BarcodeStudioConfig> {
  return {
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
  };
}
