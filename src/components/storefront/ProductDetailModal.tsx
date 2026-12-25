import React, { useState } from 'react';
import { Product } from '../../types';
import { calculateProductPrice } from '../../services/aiIntelligence';
import { MetalRatesLike } from '../../shared/jewelleryMath';
import { X, ShieldCheck, Calendar, Gem } from 'lucide-react';

interface ProductDetailModalProps {
  product: Product;
  rates: MetalRatesLike;
  onClose: () => void;
  onBookAppointment: (prod: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  rates,
  onClose,
  onBookAppointment,
}) => {
  const priceCalc = calculateProductPrice(
    product.netWeight || 0,
    product.category,
    product.purity,
    product.makingChargeType,
    product.makingChargeValue,
    product.wastagePercent,
    product.stoneCharges,
    rates
  );
  const displayPrice = product.sellingPrice ?? priceCalc.totalSellingPrice;

  const galleryList = Array.from(
    new Set(
      [
        ...(product.imageUrl ? [product.imageUrl] : []),
        ...(Array.isArray(product.galleryImages) ? product.galleryImages : []),
      ].filter((u): u is string => typeof u === 'string' && u.length > 0)
    )
  );
  const [selectedImage, setSelectedImage] = useState<string>(galleryList[0] || product.imageUrl || '');
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-[#E6E1D6]">
        <div className="relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-[#0B0B0D]/80 text-[#FAF7F0] border border-[#D4AF37]/30 flex items-center justify-center hover:bg-[#0B0B0D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="bg-[#111115] flex flex-col items-center justify-center p-6 border-b md:border-b-0 md:border-r border-[#E6E1D6] min-h-[260px] gap-3">
              {!imgFailed && selectedImage ? (
                <img
                  src={selectedImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full max-h-72 object-cover rounded-xl shadow-md"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-[#D4AF37]/80 gap-2 py-12">
                  <Gem className="w-12 h-12" />
                  <span className="text-xs font-mono uppercase tracking-widest text-[#C8C2B8]">
                    {product.purity} {product.category}
                  </span>
                </div>
              )}
              {galleryList.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
                  {galleryList.map((img, i) => (
                    <button
                      key={`${img.slice(0, 24)}_${i}`}
                      type="button"
                      onClick={() => {
                        setImgFailed(false);
                        setSelectedImage(img);
                      }}
                      className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                        selectedImage === img ? 'border-[#D4AF37]' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt={`${product.name} view ${i + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <span className="text-[10px] font-mono text-stone-500 uppercase tracking-wider block">
                  {product.collection || 'Heritage'} Collection · {product.sku}
                </span>
                <h2 className="text-base sm:text-lg font-bold font-display text-stone-900 mt-1 leading-snug">
                  {product.name}
                </h2>
                <div className="mt-2 text-xl font-bold font-mono text-amber-900 tabular-nums">
                  {product.showPriceOnline === false || displayPrice === null
                    ? 'Price Available in Showroom'
                    : `₹${Number(displayPrice).toLocaleString('en-IN')}`}
                </div>
                <span className="text-[10px] text-stone-500">
                  (Incl. of GST &amp; BIS Hallmark verification)
                </span>
              </div>

              <p className="text-stone-600 leading-relaxed text-xs">{product.description}</p>

              <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-2">
                <h4 className="text-[11px] font-bold text-stone-900 uppercase font-mono">
                  Assay &amp; Weight Specifications
                </h4>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-stone-700">
                  <div>Purity: <span className="font-bold text-stone-900">{product.purity}</span></div>
                  <div>Category: <span className="font-bold text-stone-900 capitalize">{product.category.replace('_', ' ')}</span></div>
                  {product.grossWeight !== undefined && (
                    <div>Gross Weight: <span className="font-bold text-stone-900">{product.grossWeight}g</span></div>
                  )}
                  {product.netWeight !== undefined && (
                    <div>Net Metal Wt: <span className="font-bold text-stone-900">{product.netWeight}g</span></div>
                  )}
                  {product.huid && (
                    <div className="col-span-2 text-amber-900 font-bold bg-amber-100/60 p-1 rounded">
                      BIS Hallmark Unique ID (HUID): {product.huid}
                    </div>
                  )}
                </div>
              </div>

              {product.stoneDetails && (
                <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 text-[11px] space-y-1">
                  <h4 className="font-bold text-amber-950 font-mono uppercase text-[10px]">Stone Details</h4>
                  <p className="text-stone-700">{product.stoneDetails}</p>
                </div>
              )}

              {product.diamonds && product.diamonds.length > 0 && (
                <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-200 text-[11px] space-y-1">
                  <h4 className="font-bold text-blue-950 font-mono uppercase text-[10px]">
                    Diamond Solitaire 4Cs Certification
                  </h4>
                  {product.diamonds.map((d, i) => (
                    <div key={i} className="font-mono text-stone-700">
                      {d.carat} Carats · {d.cut} Cut · {d.color} Color · {d.clarity} Clarity
                      {d.certificateNumber && ` (${d.certificateLab} Cert #${d.certificateNumber})`}
                    </div>
                  ))}
                </div>
              )}

              <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200/80 text-[11px] text-amber-950 space-y-0.5">
                <span className="font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                  <span>Book Online. Collect From Store.</span>
                </span>
                <p className="text-stone-600">
                  Zero advance deposit. Inspect and verify in person at our showroom before paying.
                </p>
              </div>

              <div className="pt-1 flex items-center gap-3">
                <button
                  onClick={() => onBookAppointment(product)}
                  className="flex-1 py-2.5 sonar-btn-gold rounded-lg text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Book In-Store Viewing (Free Token Pass)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
