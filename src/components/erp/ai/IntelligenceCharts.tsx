import React, { useState } from 'react';

interface RevenueSeriesPoint {
  label: string;
  revenue: number;
  bills: number;
}

function formatCompactInr(val: number): string {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)}Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
  return `₹${Math.round(val)}`;
}

export const RevenueBarChart: React.FC<{
  data: RevenueSeriesPoint[];
  hideRevenue?: boolean;
  emptyText?: string;
}> = ({ data, hideRevenue = false, emptyText = 'No completed billing records yet.' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0 || data.every((d) => d.bills === 0 && d.revenue === 0)) {
    return (
      <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-[#282830] bg-[#0B0B0D]/60 text-xs text-[#9A948A]">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => (hideRevenue ? d.bills : d.revenue > 0 ? d.revenue : d.bills))
  );

  const width = 560;
  const height = 180;
  const padX = 16;
  const padTop = 20;
  const padBottom = 26;
  const chartHeight = height - padTop - padBottom;
  const slotWidth = (width - padX * 2) / data.length;
  const barWidth = Math.max(10, Math.min(34, slotWidth * 0.62));

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
        <defs>
          <linearGradient id="sonarGoldBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E6C667" />
            <stop offset="100%" stopColor="#9B7720" />
          </linearGradient>
        </defs>
        {/* Horizontal subtle baseline grid */}
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + chartHeight * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#24242C"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}

        {data.map((pt, idx) => {
          const metric = hideRevenue ? pt.bills : pt.revenue;
          const barH = metric > 0 ? Math.max(4, (metric / maxVal) * chartHeight) : 2;
          const x = padX + idx * slotWidth + (slotWidth - barWidth) / 2;
          const y = padTop + chartHeight - barH;
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={pt.label + idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={3}
                fill={metric > 0 ? 'url(#sonarGoldBar)' : '#282830'}
                opacity={isHovered || hoveredIdx === null ? 1 : 0.65}
              />
              <text
                x={x + barWidth / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="9"
                fill="#9A948A"
                fontFamily="monospace"
              >
                {pt.label}
              </text>
              {isHovered && (
                <g>
                  <rect
                    x={Math.min(width - 135, Math.max(4, x + barWidth / 2 - 64))}
                    y={Math.max(2, y - 34)}
                    width="128"
                    height="28"
                    rx="6"
                    fill="#141418"
                    stroke="#D4AF37"
                    strokeWidth="1"
                  />
                  <text
                    x={Math.min(width - 71, Math.max(68, x + barWidth / 2))}
                    y={Math.max(20, y - 16)}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#FAF7F0"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {hideRevenue
                      ? `${pt.bills} bill(s)`
                      : `${formatCompactInr(pt.revenue)} · ${pt.bills}b`}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const MetalDistributionBars: React.FC<{
  items: Array<{
    key: string;
    label: string;
    sellingValuation: number;
    bullionValuation: number;
    availablePieces: number;
    netWeightGrams: number;
  }>;
}> = ({ items }) => {
  if (!items || items.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-stone-500">
        No active stock items to visualize yet.
      </div>
    );
  }

  const maxVal = Math.max(1, ...items.map((i) => Math.max(i.sellingValuation, i.bullionValuation)));

  return (
    <div className="space-y-3">
      {items.slice(0, 6).map((item) => {
        const sellPct = Math.max(2, Math.round((item.sellingValuation / maxVal) * 100));
        const metalPct = Math.max(2, Math.round((item.bullionValuation / maxVal) * 100));
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-900">
                {item.label}{' '}
                <span className="text-[11px] font-mono font-normal text-stone-500">
                  ({item.availablePieces} pcs · {item.netWeightGrams}g)
                </span>
              </span>
              <span className="font-mono font-bold text-stone-900 tabular-nums">
                ₹{item.sellingValuation.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden relative">
              <div
                className="h-full rounded-full bg-[#0B0B0D]"
                style={{ width: `${sellPct}%` }}
                title={`Selling Value: ₹${item.sellingValuation.toLocaleString('en-IN')}`}
              />
              {item.bullionValuation > 0 && (
                <div
                  className="h-full rounded-full bg-[#D4AF37] absolute top-0 left-0 opacity-90"
                  style={{ width: `${Math.min(sellPct, metalPct)}%` }}
                  title={`Live Metal Value: ₹${item.bullionValuation.toLocaleString('en-IN')}`}
                />
              )}
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-4 pt-1 text-[10px] font-mono text-stone-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#D4AF37] inline-block" /> Live Bullion Metal Value
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#0B0B0D] inline-block" /> Catalog Selling Value
        </span>
      </div>
    </div>
  );
};

export const ValuationTrendSvg: React.FC<{
  points: Array<{
    date: string;
    gold22kRate: number;
    estimatedStockMetalValue: number;
  }>;
}> = ({ points }) => {
  if (!points || points.length < 2) {
    return (
      <div className="h-32 flex items-center justify-center rounded-lg border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500 px-4 text-center">
        At least 2 metal rate snapshots are needed to plot stock valuation movement over time.
      </div>
    );
  }

  const width = 480;
  const height = 130;
  const padX = 18;
  const padY = 18;
  const minVal = Math.min(...points.map((p) => p.estimatedStockMetalValue));
  const maxVal = Math.max(...points.map((p) => p.estimatedStockMetalValue));
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.estimatedStockMetalValue - minVal) / span) * (height - padY * 2 - 14);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - 16} L ${coords[0].x} ${height - 16} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-32">
      <defs>
        <linearGradient id="valTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#valTrendGrad)" />
      <path d={linePath} fill="none" stroke="#B68A1E" strokeWidth="2.5" strokeLinejoin="round" />
      {coords.map((c, idx) => (
        <g key={c.date + idx}>
          <circle cx={c.x} cy={c.y} r="3.5" fill="#0B0B0D" stroke="#D4AF37" strokeWidth="1.5" />
          {(idx === 0 || idx === coords.length - 1) && (
            <text
              x={c.x}
              y={height - 2}
              textAnchor={idx === 0 ? 'start' : 'end'}
              fontSize="9"
              fill="#78716C"
              fontFamily="monospace"
            >
              {c.date.slice(5)} ({formatCompactInr(c.estimatedStockMetalValue)})
            </text>
          )}
        </g>
      ))}
    </svg>
  );
};
