import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { Product } from '../../types';

/**
 * Pure TypeScript ISO/IEC 15417 Code 128B Barcode Encoder.
 * Generates genuine, scannable SVG vector barcodes with zero external network dependencies.
 */
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_B = 104;
const STOP = 106;

function encodeCode128B(value: string): { bars: Array<{ x: number; w: number }>; totalModules: number } {
  const safe = (value || 'SNR000').replace(/[^\x20-\x7E]/g, '').slice(0, 40) || 'SNR000';
  const codes: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < safe.length; i++) {
    const code = safe.charCodeAt(i) - 32;
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(STOP);

  const quietZone = 10;
  let x = quietZone;
  const bars: Array<{ x: number; w: number }> = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x, w: width });
      }
      x += width;
    }
  }

  return { bars, totalModules: x + quietZone };
}

interface Code128BarcodeProps {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}

export const Code128Barcode: React.FC<Code128BarcodeProps> = ({
  value,
  height = 44,
  showText = true,
  className = '',
}) => {
  const { bars, totalModules } = useMemo(() => encodeCode128B(value), [value]);

  return (
    <div className={`inline-flex flex-col items-center bg-white rounded px-2 py-1 ${className}`}>
      <svg
        viewBox={`0 0 ${totalModules} ${height}`}
        className="w-full h-auto block max-w-[260px]"
        role="img"
        aria-label={`Barcode ${value}`}
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={totalModules} height={height} fill="#FFFFFF" />
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y="0" width={bar.w} height={height} fill="#050506" />
        ))}
      </svg>
      {showText && (
        <span className="font-mono text-[10px] tracking-[0.18em] text-[#050506] font-semibold mt-0.5 select-all">
          {value}
        </span>
      )}
    </div>
  );
};

interface BarcodeLabelModalProps {
  product: Product;
  shopName: string;
  onClose: () => void;
}

export const BarcodeLabelModal: React.FC<BarcodeLabelModalProps> = ({ product, shopName, onClose }) => {
  const barcodeValue = product.barcode || product.sku;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden text-[#FAF7F0]">
        <div className="px-5 py-4 border-b border-[#282830] flex items-center justify-between no-print">
          <div>
            <h3 className="font-display text-base font-bold text-[#E6C667]">Printable Jewellery Tag</h3>
            <p className="text-[11px] text-[#9A948A]">Scannable Code 128B label for tray or thermal tag printer</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9A948A] hover:text-[#FAF7F0] p-1 rounded-lg hover:bg-[#17171C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center gap-4">
          <div className="w-full max-w-[300px] bg-white text-[#050506] rounded-xl border-2 border-[#D4AF37] p-4 text-center space-y-2 shadow-lg">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone-700 border-b border-stone-200 pb-1">
              {shopName}
            </div>
            <div className="text-xs font-bold leading-snug text-stone-950">{product.name}</div>
            <div className="grid grid-cols-2 gap-1 text-[10px] font-mono text-stone-800 bg-stone-50 border border-stone-200 rounded px-2 py-1.5">
              <span>SKU: <strong>{product.sku}</strong></span>
              <span>Purity: <strong>{product.purity}</strong></span>
              <span>Gross: <strong>{Number(product.grossWeight).toFixed(2)}g</strong></span>
              <span>Net: <strong>{Number(product.netWeight).toFixed(2)}g</strong></span>
              {product.huid ? (
                <span className="col-span-2 text-amber-900">HUID: <strong>{product.huid}</strong></span>
              ) : null}
            </div>
            <div className="pt-1 flex justify-center">
              <Code128Barcode value={barcodeValue} height={42} showText />
            </div>
            {product.sellingPrice > 0 && (
              <div className="text-[11px] font-mono font-bold text-stone-900 border-t border-stone-200 pt-1">
                Est. ₹{Math.round(product.sellingPrice).toLocaleString('en-IN')}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full no-print">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg border border-[#282830] bg-[#17171C] hover:bg-[#22222A] text-xs font-semibold text-[#C8C2B8] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Barcode Label
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
