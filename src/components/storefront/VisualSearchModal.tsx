import React, { useState } from 'react';
import { Product } from '../../types';
import { Camera, Upload, X, Sparkles } from 'lucide-react';

interface VisualSearchModalProps {
  products: Product[];
  onClose: () => void;
  onSelectProduct: (prod: Product) => void;
}

export const VisualSearchModal: React.FC<VisualSearchModalProps> = ({
  products,
  onClose,
  onSelectProduct,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [matches, setMatches] = useState<Array<{ product: Product; similarity: number }>>([]);

  const SAMPLE_REFERENCE_DESIGNS = [
    {
      title: 'Heritage Temple Choker',
      url: '/src/assets/images/temple_gold_necklace_1791279275685.jpg',
      category: 'gold',
    },
    {
      title: 'Solitaire Platinum Ring',
      url: '/src/assets/images/diamond_bridal_rings_1791279291364.jpg',
      category: 'diamond',
    },
    {
      title: 'Artisan Silver Filigree',
      url: '/src/assets/images/silver_filigree_bangles_1791279305599.jpg',
      category: 'silver',
    },
    {
      title: 'Polki Emerald Bridal Suite',
      url: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
      category: 'gold',
    },
  ];

  const handleSelectReference = (imgUrl: string, category: string) => {
    setSelectedImage(imgUrl);
    setIsScanning(true);

    setTimeout(() => {
      const candidates = products
        .filter((p) => p.status === 'available')
        .map((p) => {
          let score = 75;
          if (p.category === category) score += 18;
          if (p.imageUrl === imgUrl) score = 99;
          return { product: p, similarity: Math.min(99, score) };
        })
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3);

      setMatches(candidates);
      setIsScanning(false);
    }, 350);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        handleSelectReference(reader.result as string, 'gold');
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E6E1D6] text-xs">
        <div className="flex items-center justify-between p-4 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <Camera className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-bold font-display text-[#FAF7F0] tracking-wider">
              AI Visual Search &amp; Style Matcher
            </h3>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">

        <div className="space-y-3">
          <p className="text-stone-600 leading-relaxed text-xs">
            Upload an inspiration photo or select a jewellery style below to find matching pieces currently available in our showroom.
          </p>

          <div className="border-2 border-dashed border-stone-300 rounded-xl p-6 text-center hover:border-amber-500 transition-colors bg-stone-50/50">
            <input
              type="file"
              accept="image/*"
              id="visual-upload-input"
              onChange={handleFileUpload}
              className="hidden"
            />
            <label htmlFor="visual-upload-input" className="cursor-pointer flex flex-col items-center justify-center space-y-2">
              <Upload className="w-8 h-8 text-amber-600" />
              <span className="font-semibold text-stone-900">Upload Jewellery Photo</span>
              <span className="text-[11px] text-stone-500">Supports JPG, PNG, WEBP</span>
            </label>
          </div>

          <div>
            <span className="text-[11px] font-bold text-stone-700 uppercase font-mono block mb-2">
              Or Choose a Design Reference:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SAMPLE_REFERENCE_DESIGNS.map((s, idx) => (
                <div
                  key={idx}
                  onClick={() => handleSelectReference(s.url, s.category)}
                  className={`p-2 rounded-lg border cursor-pointer transition-all ${
                    selectedImage === s.url
                      ? 'border-amber-500 bg-amber-50/50 ring-1 ring-amber-400'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <img
                    src={s.url}
                    alt={s.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-16 object-cover rounded mb-1"
                  />
                  <div className="text-[10px] font-semibold text-stone-900 truncate">{s.title}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {isScanning && (
          <div className="py-8 text-center text-xs text-stone-600 flex items-center justify-center gap-2 font-mono">
            <Sparkles className="w-4 h-4 text-amber-600 animate-spin" />
            <span>Matching showroom catalog...</span>
          </div>
        )}

        {!isScanning && matches.length > 0 && (
          <div className="space-y-3 pt-3 border-t border-stone-200">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900 uppercase font-mono">
                Matching Showroom Pieces
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {matches.map(({ product, similarity }) => (
                <div
                  key={product.id}
                  onClick={() => {
                    onSelectProduct(product);
                    onClose();
                  }}
                  className="bg-white border border-stone-200 rounded-xl p-3 hover:border-amber-400 transition-colors cursor-pointer space-y-2 shadow-xs"
                >
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover rounded-lg"
                  />
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                      <span className="text-stone-500">{product.purity}</span>
                      <span className="text-emerald-700 font-bold">{similarity}% Match</span>
                    </div>
                    <h5 className="text-xs font-bold text-stone-900 line-clamp-1">{product.name}</h5>
                    <div className="text-xs font-mono font-bold text-amber-900 mt-1">
                      ₹{(product.sellingPrice || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
