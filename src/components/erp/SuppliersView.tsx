import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Supplier, Purchase, MetalCategory } from '../../types';
import { Plus, X, AlertCircle, CheckCircle2 } from 'lucide-react';

export const SuppliersView: React.FC = () => {
  const { currentShop, currentBranch, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canEdit = currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'platform_admin';

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [showInwardModal, setShowInwardModal] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [category, setCategory] = useState<MetalCategory>('gold');

  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [inwardGrossWeight, setInwardGrossWeight] = useState(100.0);
  const [inwardSubtotal, setInwardSubtotal] = useState(680000);
  const [inwardGstAmount, setInwardGstAmount] = useState(20400);
  const [inwardAmountPaid, setInwardAmountPaid] = useState(500000);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, purRes] = await Promise.all([
        api.getShopSuppliers(shopId),
        api.getShopPurchases(shopId),
      ]);
      const sups = supRes.suppliers || [];
      setSuppliers(sups);
      if (sups.length > 0 && !selectedSupplierId) setSelectedSupplierId(sups[0].id);
      setPurchases(purRes.purchases || []);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load suppliers and purchases.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createShopSupplier(shopId, {
        name: name.trim(),
        companyName: companyName.trim(),
        phone: phone.trim(),
        gstin: gstin.toUpperCase().trim(),
        categoriesSupplied: [category],
      });
      setShowAddSupplierModal(false);
      setCompanyName('');
      setName('');
      setPhone('');
      setGstin('');
      setBanner({ type: 'success', msg: 'Supplier added.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to add supplier.' });
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId) return;
    const totalAmount = Math.round(inwardSubtotal + inwardGstAmount);
    try {
      await api.createShopPurchase(shopId, {
        branchId: currentBranch.id || 'main',
        billNumber: billNumber.trim(),
        supplierId: selectedSupplierId,
        subtotal: inwardSubtotal,
        gstAmount: inwardGstAmount,
        totalAmount,
        amountPaid: inwardAmountPaid,
        items: [
          {
            category: 'gold',
            description: `Bullion / Stock Inward (${inwardGrossWeight}g)`,
            purity: '24K',
            grossWeight: inwardGrossWeight,
            netWeight: inwardGrossWeight,
            ratePerGram: Math.round(inwardSubtotal / (inwardGrossWeight || 1)),
            totalCost: totalAmount,
          },
        ],
      });
      setShowInwardModal(false);
      setBillNumber('');
      setBanner({ type: 'success', msg: 'Purchase inward bill & ITC GST recorded.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to record purchase.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Suppliers &amp; Stock Inward Ledger
          </h1>
          <p className="text-xs text-stone-500">
            Bullion houses, diamond suppliers, GST input tax credit bills &amp; payables.
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowInwardModal(true)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Stock Inward</span>
            </button>
            <button
              onClick={() => setShowAddSupplierModal(true)}
              className="px-3.5 py-1.5 bg-stone-800 hover:bg-stone-900 text-stone-100 rounded-md text-xs font-semibold cursor-pointer shadow-xs"
            >
              Add Supplier House
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.msg}
          </span>
          <button onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-3 py-8 text-center text-xs text-stone-400">Loading suppliers...</div>
        ) : (
          suppliers.map((s) => (
            <div key={s.id} className="bg-white rounded-xl border border-stone-200 p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-xs font-bold text-stone-900">{s.companyName}</h4>
                  <div className="text-[11px] text-stone-500 mt-0.5">Contact: {s.name} · {s.phone}</div>
                  {s.gstin && <div className="text-[10px] text-stone-400 font-mono mt-0.5">GSTIN: {s.gstin}</div>}
                </div>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 uppercase">
                  {(s.categoriesSupplied || []).join(', ')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-2.5 bg-stone-50 rounded-lg border border-stone-100 font-mono text-[11px]">
                <div>
                  <span className="text-stone-500 text-[10px] block">Cumulative Purchases</span>
                  <span className="font-bold text-stone-900">₹{((s.totalPurchased || 0) / 100000).toFixed(2)}L</span>
                </div>
                <div>
                  <span className="text-stone-500 text-[10px] block">Outstanding Due</span>
                  <span className={`font-bold ${(s.outstandingBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    ₹{(s.outstandingBalance || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-3 border-b border-stone-200">
          <h3 className="text-xs font-bold text-stone-900 uppercase font-mono">
            Recorded Stock Inward Bills ({purchases.length})
          </h3>
        </div>

        {purchases.length === 0 ? (
          <div className="py-8 text-center text-xs text-stone-400">No purchase bills recorded yet.</div>
        ) : (
          <div className="divide-y divide-stone-100">
            {purchases.map((p: any) => (
              <div key={p.id} className="p-3.5 flex items-center justify-between text-xs hover:bg-stone-50">
                <div>
                  <div className="font-semibold text-stone-900 flex items-center gap-2">
                    <span>{p.billNumber}</span>
                    <span className="text-stone-500 font-normal">from {p.supplierName}</span>
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {new Date(p.date).toLocaleDateString('en-IN')} · {p.items?.[0]?.description || 'Stock Purchase'} · ITC GST: ₹
                    {(p.gstAmount || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-mono font-bold text-stone-900 tabular-nums">
                    ₹{(p.totalAmount || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] font-mono text-stone-500">
                    Paid: ₹{(p.amountPaid || 0).toLocaleString('en-IN')} | Due: ₹{(p.balanceDue || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showInwardModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">Record Stock Inward Bill</h3>
              <button onClick={() => setShowInwardModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePurchase} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Supplier House *</label>
                <select
                  required
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Supplier Bill / Invoice No. *</label>
                <input
                  type="text"
                  required
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="e.g. SK-2026-991"
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Weight (g)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={inwardGrossWeight}
                    onChange={(e) => setInwardGrossWeight(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Subtotal (₹)</label>
                  <input
                    type="number"
                    required
                    value={inwardSubtotal}
                    onChange={(e) => {
                      const sub = Number(e.target.value) || 0;
                      setInwardSubtotal(sub);
                      setInwardGstAmount(Math.round(sub * 0.03));
                    }}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Input GST (₹)</label>
                  <input
                    type="number"
                    value={inwardGstAmount}
                    onChange={(e) => setInwardGstAmount(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">
                  Amount Paid Immediately (Total Bill: ₹{(inwardSubtotal + inwardGstAmount).toLocaleString('en-IN')})
                </label>
                <input
                  type="number"
                  value={inwardAmountPaid}
                  onChange={(e) => setInwardAmountPaid(Number(e.target.value) || 0)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button type="button" onClick={() => setShowInwardModal(false)} className="px-3 py-1.5 bg-stone-100 rounded cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-3.5 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Confirm Inward
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddSupplierModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">Register Bullion / Jewellery Supplier</h3>
              <button onClick={() => setShowAddSupplierModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Company / Firm Name *</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Representative *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Phone *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MetalCategory)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  >
                    <option value="gold">Gold Bullion</option>
                    <option value="silver">Silver Bullion</option>
                    <option value="diamond">Diamond Lot</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button type="button" onClick={() => setShowAddSupplierModal(false)} className="px-3 py-1.5 bg-stone-100 rounded cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-3.5 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
