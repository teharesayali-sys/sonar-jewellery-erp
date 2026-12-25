import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { calculateOldGoldExchange } from '../../shared/jewelleryMath';
import { OldGoldExchange, Customer, MetalRates } from '../../types';
import { AlertCircle, CheckCircle2, Plus, X } from 'lucide-react';

const DEFAULT_RATES: MetalRates = {
  id: 'default',
  orgId: 'shop_tehare',
  gold24k: 7480,
  gold22k: 6857,
  gold18k: 5610,
  gold14k: 4363,
  silver999: 94,
  silver925: 87,
  platinum950: 3150,
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
};

export const ExchangeView: React.FC = () => {
  const { currentShop, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const isOwnerOrManager = currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'platform_admin';

  const [rates, setRates] = useState<MetalRates>(DEFAULT_RATES);
  const [exchanges, setExchanges] = useState<OldGoldExchange[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [grossWeight, setGrossWeight] = useState(12.0);
  const [stoneDeductionWeight, setStoneDeductionWeight] = useState(0.5);
  const [purityPercent, setPurityPercent] = useState(91.6);
  const [meltingLossPercent, setMeltingLossPercent] = useState(1.5);
  const [overrideValue, setOverrideValue] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [exRes, custRes, rateRes] = await Promise.all([
        api.getShopExchanges(shopId),
        api.getShopCustomers(shopId),
        api.getShopMetalRates(shopId),
      ]);
      setExchanges(exRes.exchanges || []);
      const custs = custRes.customers || [];
      setCustomers(custs);
      if (custs.length > 0 && !selectedCustomerId) setSelectedCustomerId(custs[0].id);
      if (rateRes.rates) setRates(rateRes.rates);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load exchange register.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const liveCalc = calculateOldGoldExchange({
    grossWeight,
    stoneDeductionWeight,
    purityPercent,
    meltingLossPercent,
    gold24kRate: rates.gold24k,
  });

  const handleCreateExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === selectedCustomerId);
    if (!cust) {
      setBanner({ type: 'error', msg: 'Please select a registered customer first.' });
      return;
    }

    try {
      await api.createShopExchange(shopId, {
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: cust.phone,
        itemDescription: itemDescription.trim(),
        grossWeight,
        stoneDeductionWeight,
        purityPercent,
        meltingLossPercent,
        ...(isOwnerOrManager && overrideValue.trim() !== ''
          ? { approvedValue: Number(overrideValue) || 0 }
          : {}),
        notes,
      });
      setShowNewModal(false);
      setItemDescription('');
      setOverrideValue('');
      setNotes('');
      setBanner({ type: 'success', msg: 'Old gold assay evaluation saved.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save exchange evaluation.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Old Gold &amp; Silver Exchange Counter
          </h1>
          <p className="text-xs text-stone-500">
            Assay testing, stone/wax deduction, fine metal equivalent &amp; transparent live exchange valuation.
          </p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Exchange Evaluation</span>
        </button>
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

      <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold">Assaying Rule: </span>
          Exchange valuation uses live 24K bullion rate (₹{rates.gold24k}/g) after stone deduction, purity assay, and melting loss.
        </div>
      </div>

      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-3 border-b border-stone-200">
          <h3 className="text-xs font-bold text-stone-900 uppercase font-mono">
            Recorded Old Metal Exchanges ({exchanges.length})
          </h3>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-stone-400">Loading exchange register...</div>
        ) : exchanges.length === 0 ? (
          <div className="py-10 text-center text-xs text-stone-400">No old gold exchange evaluations recorded yet.</div>
        ) : (
          <div className="divide-y divide-stone-100">
            {exchanges.map((ex) => (
              <div key={ex.id} className="p-4 hover:bg-stone-50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold text-stone-900">{ex.itemDescription}</h4>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-semibold uppercase">
                        {ex.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      Patron: <span className="font-semibold text-stone-700">{ex.customerName}</span> · Tested by: {ex.testedBy}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-bold font-mono text-amber-900 tabular-nums">
                      ₹{(ex.approvedValue || 0).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-stone-500 font-mono">Fine Equivalent: {ex.fineMetalWeight}g</div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-stone-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-stone-600">
                  <div>
                    Gross Wt: <span className="text-stone-900 font-semibold">{ex.grossWeight}g</span>
                  </div>
                  <div>
                    Stone/Wax Ded: <span className="text-stone-900 font-semibold">{ex.stoneDeductionWeight}g</span>
                  </div>
                  <div>
                    Net Metal Wt: <span className="text-stone-900 font-semibold">{ex.netWeight}g</span>
                  </div>
                  <div>
                    Purity Assayed: <span className="text-stone-900 font-semibold">{ex.testedPurity}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono tracking-wider">
                Old Metal Intake &amp; Assay Calculation
              </h3>
              <button onClick={() => setShowNewModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExchange} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Customer / Patron *</label>
                <select
                  required
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Article Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Old 22K Hollow Bangles"
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Gross Weight (g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={grossWeight}
                    onChange={(e) => setGrossWeight(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Stone / Wax Deduction (g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={stoneDeductionWeight}
                    onChange={(e) => setStoneDeductionWeight(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Tested Purity (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="10"
                    max="100"
                    value={purityPercent}
                    onChange={(e) => setPurityPercent(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Melting Loss (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={meltingLossPercent}
                    onChange={(e) => setMeltingLossPercent(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200/80 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between text-stone-600">
                  <span>Net Metal Weight:</span>
                  <span className="font-bold text-stone-900">{liveCalc.netWeight}g</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Fine 24K Metal Equivalent:</span>
                  <span className="font-bold text-amber-900">{liveCalc.fineMetalWeight}g</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Today&apos;s 24K Rate:</span>
                  <span>₹{rates.gold24k}/g</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-amber-200 text-xs font-bold text-amber-950">
                  <span>Calculated Exchange Value:</span>
                  <span className="text-sm font-bold">₹{liveCalc.calculatedValue.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {isOwnerOrManager && (
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Manager Override Value (Optional ₹)</label>
                  <input
                    type="number"
                    placeholder={String(liveCalc.calculatedValue)}
                    value={overrideValue}
                    onChange={(e) => setOverrideValue(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700 cursor-pointer"
                >
                  Approve Exchange Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
