import React, { useState } from 'react';
import { optimizeBudgetCombinations } from '../../services/aiIntelligence';
import { Product, MetalCategory } from '../../types';
import { Sparkles, X } from 'lucide-react';

interface AIBudgetOptimizerModalProps {
  products: Product[];
  onClose: () => void;
  onSelectProduct: (prod: Product) => void;
}

export const AIBudgetOptimizerModal: React.FC<AIBudgetOptimizerModalProps> = ({
  products,
  onClose,
  onSelectProduct,
}) => {
  const [budget, setBudget] = useState<number>(250000);
  const [occasion, setOccasion] = useState('Wedding Bridal Trousseau');
  const [categoryPref, setCategoryPref] = useState<MetalCategory | 'all'>('gold');
  const [results, setResults] = useState<any[]>(() =>
    optimizeBudgetCombinations(250000, 'gold', 'Wedding Bridal Trousseau', products)
  );

  const handleOptimize = (e: React.FormEvent) => {
    e.preventDefault();
    const matches = optimizeBudgetCombinations(budget, categoryPref, occasion, products);
    setResults(matches);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E6E1D6] text-xs">
        <div className="flex items-center justify-between p-4 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-bold font-display text-[#FAF7F0] tracking-wider">
              AI Budget Jewellery Optimizer
            </h3>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
        <form onSubmit={handleOptimize} className="bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-stone-700 font-semibold mb-1">Your Total Budget (₹)</label>
              <input
                type="number"
                step="5000"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value) || 0)}
                className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 font-mono font-bold text-amber-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-stone-700 font-semibold mb-1">Metal Preference</label>
              <select
                value={categoryPref}
                onChange={(e) => setCategoryPref(e.target.value as any)}
                className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 text-stone-900 text-xs"
              >
                <option value="all">All Metals</option>
                <option value="gold">22K / 18K Gold</option>
                <option value="diamond">Diamond Jewellery</option>
                <option value="silver">925 Silver</option>
              </select>
            </div>

            <div>
              <label className="block text-stone-700 font-semibold mb-1">Occasion / Styling</label>
              <select
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 text-stone-900 text-xs"
              >
                <option value="Wedding Bridal Trousseau">Bridal / Wedding</option>
                <option value="Daily Wear Minimal">Daily Wear</option>
                <option value="Anniversary Gift">Anniversary Gift</option>
                <option value="Festive Diwali">Festive Occasion</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 sonar-btn-gold rounded-lg text-xs cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Match Live Showroom Inventory</span>
            </button>
          </div>
        </form>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-stone-900 uppercase font-mono">
              Curated Ensembles Within ₹{budget.toLocaleString('en-IN')}
            </h4>
          </div>

          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-400">
              No inventory articles matched within this exact budget constraint. Try adjusting the budget or metal preference.
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((res, i) => (
                <div
                  key={i}
                  className="p-4 bg-white rounded-xl border border-stone-200 hover:border-amber-400 transition-colors shadow-xs space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <h5 className="text-xs font-bold text-stone-900">{res.combinationName}</h5>
                    <div className="text-right">
                      <div className="text-sm font-bold font-mono text-amber-900">
                        ₹{res.totalPrice.toLocaleString('en-IN')}
                      </div>
                      {res.savings > 0 && (
                        <div className="text-[10px] text-emerald-700 font-mono font-medium">
                          ₹{res.savings.toLocaleString('en-IN')} remaining under budget
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-stone-600 leading-relaxed">{res.description}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-stone-100">
                    {res.products.map((p: Product) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          onSelectProduct(p);
                          onClose();
                        }}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-stone-50 hover:bg-amber-50 cursor-pointer border border-stone-200/60"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 object-cover rounded shrink-0"
                        />
                        <div className="overflow-hidden">
                          <div className="text-[11px] font-semibold text-stone-900 truncate">{p.name}</div>
                          <div className="text-[10px] text-stone-500 font-mono">
                            {p.purity} · ₹{(p.sellingPrice || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
