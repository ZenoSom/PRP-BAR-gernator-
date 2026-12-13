import React, { useMemo } from 'react';
import {
  type BarcodeStudioConfig,
  type EncodedBarcodeItem,
} from '../types/barcode';
import { computeLabelMetrics, computeSheetGeometry } from '../lib/barcodeEngine';

interface BarcodeSheetSvgProps {
  items: EncodedBarcodeItem[];
  config: BarcodeStudioConfig;
  /** Physical width/height in CSS mm when rendering for actual @media print */
  printMode?: boolean;
  /** Optional interactive hover/click handler for preview mode */
  onSelectLabel?: (item: EncodedBarcodeItem) => void;
  selectedSerial?: string | null;
  /** Preview-only subtle layout cell outlines (never rendered in printMode) */
  showCellGuides?: boolean;
}

const FONT_WEIGHT_MAP = {
  normal: 400,
  semibold: 600,
  bold: 700,
} as const;

export const BarcodeSheetSvg: React.FC<BarcodeSheetSvgProps> = React.memo(
  ({
    items,
    config,
    printMode = false,
    onSelectLabel,
    selectedSerial,
    showCellGuides = false,
  }) => {
    const geometry = useMemo(() => computeSheetGeometry(config), [config]);
    const cols = Math.max(1, Math.round(config.columns));
    const rows = Math.max(1, Math.round(config.rowsPerPage));
    const fontSizeMm = config.fontSizePt * 0.352778;
    const fontWeight = FONT_WEIGHT_MAP[config.textBoldness];
    const fontStyle = config.textItalic ? 'italic' : 'normal';

    const svgStyle: React.CSSProperties = printMode
      ? {
          width: `${geometry.pageWidthMm}mm`,
          height: `${geometry.pageHeightMm}mm`,
          display: 'block',
          backgroundColor: '#ffffff',
        }
      : {
          width: '100%',
          height: 'auto',
          display: 'block',
          backgroundColor: '#ffffff',
        };

    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${geometry.pageWidthMm} ${geometry.pageHeightMm}`}
        style={svgStyle}
        role="img"
        aria-label={`Code 128 barcode sheet with ${items.length} labels`}
      >
        {/* Pure white printable sheet background */}
        <rect
          x={0}
          y={0}
          width={geometry.pageWidthMm}
          height={geometry.pageHeightMm}
          fill="#ffffff"
        />

        {/* Optional preview-only cell guides (strictly omitted during print) */}
        {!printMode && showCellGuides && (
          <g>
            {/* Printable margin box */}
            <rect
              x={config.marginXmm}
              y={config.marginYmm}
              width={geometry.usableWidthMm}
              height={geometry.usableHeightMm}
              fill="none"
              stroke="#cbd5e1"
              strokeWidth={0.25}
              strokeDasharray="1.5 1.5"
            />
            {Array.from({ length: rows }).map((_, r) =>
              Array.from({ length: cols }).map((__, c) => {
                const cx =
                  config.marginXmm +
                  c * (geometry.cellWidthMm + config.horizontalSpacingMm);
                const cy =
                  config.marginYmm +
                  r * (geometry.cellHeightMm + config.verticalSpacingMm);
                return (
                  <rect
                    key={`guide-${r}-${c}`}
                    x={cx}
                    y={cy}
                    width={geometry.cellWidthMm}
                    height={geometry.cellHeightMm}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth={0.18}
                  />
                );
              })
            )}
          </g>
        )}

        {/* Render each barcode centered inside its allocated cell */}
        {items.map((item, idxOnPage) => {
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

          const isSelected = !printMode && selectedSerial === item.serial;

          return (
            <g
              key={item.serial}
              onClick={
                !printMode && onSelectLabel ? () => onSelectLabel(item) : undefined
              }
              style={!printMode && onSelectLabel ? { cursor: 'pointer' } : undefined}
            >
              {/* Invisible interactive hit target in preview mode only */}
              {!printMode && onSelectLabel && (
                <rect
                  x={cellX}
                  y={cellY}
                  width={geometry.cellWidthMm}
                  height={geometry.cellHeightMm}
                  fill={isSelected ? 'rgba(29, 78, 216, 0.06)' : 'transparent'}
                  stroke={isSelected ? '#1d4ed8' : 'none'}
                  strokeWidth={isSelected ? 0.35 : 0}
                  rx={0.8}
                />
              )}

              {/* Crisp vector Code 128 vertical bars */}
              {item.bars.map((run, barIdx) => (
                <rect
                  key={barIdx}
                  x={barStartX + run.start * metrics.effectiveModuleMm}
                  y={barY}
                  width={run.width * metrics.effectiveModuleMm}
                  height={metrics.effectiveBarHeightMm}
                  fill="#000000"
                  shapeRendering="crispEdges"
                />
              ))}

              {/* Exact serial number directly underneath */}
              <text
                x={cellCenterX}
                y={textBaselineY}
                textAnchor="middle"
                fill="#000000"
                fontFamily="'Helvetica Neue', Helvetica, Arial, sans-serif"
                fontSize={fontSizeMm}
                fontWeight={fontWeight}
                fontStyle={fontStyle}
                letterSpacing="0.02em"
              >
                {item.serial}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }
);

BarcodeSheetSvg.displayName = 'BarcodeSheetSvg';
