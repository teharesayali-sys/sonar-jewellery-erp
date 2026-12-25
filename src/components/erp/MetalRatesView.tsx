import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { MetalRates } from '../../types';
import { Save, ShieldCheck, CheckCircle2, AlertCircle, X } from 'lucide-react';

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

export const MetalRatesView: React.FC = () => {
  const { currentShop, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canEdit = currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'platform_admin';

  const [rates, setRates] = useState<MetalRates>(DEFAULT_RATES);
  const [formData, setFormData] = useState<MetalRates>(DEFAULT_RATES);
  const [history, setHistory] = useState<any[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const loadRates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getShopMetalRates(shopId);
      if (res.rates) {
        setRates(res.rates);
        setFormData(res.rates);
      }
      setHistory(res.history || []);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load live metal rates.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadRates();
  }, [loadRates]);

  const handleGold24kChange = (val24k: number) => {
    setFormData((prev) => ({
      ...prev,
      gold24k: val24k,
      gold22k: Math.round(val24k * (22 / 24)),
      gold18k: Math.round(val24k * (18 / 24)),
      gold14k: Math.round(val24k * (14 / 24)),
    }));
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await api.updateShopMetalRates(shopId, {
        gold24k: Number(formData.gold24k),
        gold22k: Number(formData.gold22k),
        gold18k: Number(formData.gold18k),
        gold14k: Number(formData.gold14k),
        silver999: Number(formData.silver999),
        silver925: Number(formData.silver925),
        platinum950: Number(formData.platinum950),
      });
      setIsEditing(false);
      setBanner({ type: 'success', msg: 'Daily metal rates updated and synced across POS and Storefront.' });
      await loadRates();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save metal rates.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Daily Live Bullion Rates Board
          </h1>
          <p className="text-xs text-stone-500">
            Official showroom rates for Gold (24K, 22K, 18K, 14K), Silver &amp; Platinum 950.
          </p>
        </div>
        {canEdit && !isEditing && (
          <button
            onClick={() => setIsEditing(true)}
            className="px-3.5 py-1.5 sonar-btn-gold rounded-md text-xs cursor-pointer shadow-xs"
          >
            Adjust Today&apos;s Board Rates
          </button>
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

      <div className="bg-[#0B0B0D] text-[#FAF7F0] rounded-xl p-4 border border-[#282830] flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#D4AF37]">
            <ShieldCheck className="w-4 h-4" />
            <span>IBJA Purity Standard · {currentShop?.name || 'New Tehare Jewellers'}</span>
          </div>
          <p className="text-xs text-[#C8C2B8] mt-1">
            Last Updated: {rates.updatedAt ? new Date(rates.updatedAt).toLocaleString('en-IN') : 'Today'} by{' '}
            <span className="font-semibold text-[#FAF7F0]">{rates.updatedBy || 'Shop Owner'}</span>.
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveRates} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-amber-900 uppercase font-mono tracking-wider flex items-center justify-between">
              <span>Gold Rates (INR / Gram)</span>
              <span className="text-[10px] text-stone-500">Per Gram</span>
            </h3>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between p-2 rounded bg-amber-50/60 border border-amber-200/50">
                <span className="font-bold text-stone-800">24K Fine Gold (999):</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.gold24k}
                    onChange={(e) => handleGold24kChange(Number(e.target.value) || 0)}
                    className="w-24 bg-white border border-amber-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-amber-950 text-sm">₹{rates.gold24k}</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-amber-50/40 border border-amber-200/40">
                <span className="font-bold text-stone-800">22K Standard (916):</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.gold22k}
                    onChange={(e) => setFormData({ ...formData, gold22k: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-amber-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-amber-950 text-sm">₹{rates.gold22k}</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-stone-50 border border-stone-200">
                <span className="font-semibold text-stone-700">18K Diamond Mounting:</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.gold18k}
                    onChange={(e) => setFormData({ ...formData, gold18k: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-stone-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-stone-900 text-sm">₹{rates.gold18k}</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-stone-50 border border-stone-200">
                <span className="font-semibold text-stone-700">14K Casual Wear:</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.gold14k}
                    onChange={(e) => setFormData({ ...formData, gold14k: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-stone-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-stone-900 text-sm">₹{rates.gold14k}</span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-stone-800 uppercase font-mono tracking-wider flex items-center justify-between">
              <span>Silver Bullion Rates</span>
              <span className="text-[10px] text-stone-500">Per Gram</span>
            </h3>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between p-2 rounded bg-stone-50 border border-stone-200">
                <span className="font-bold text-stone-800">999 Fine Silver:</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.silver999}
                    onChange={(e) => setFormData({ ...formData, silver999: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-stone-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-stone-900 text-sm">₹{rates.silver999}</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-stone-50 border border-stone-200">
                <span className="font-bold text-stone-800">925 Sterling Silver:</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.silver925}
                    onChange={(e) => setFormData({ ...formData, silver925: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-stone-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-stone-900 text-sm">₹{rates.silver925}</span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-blue-900 uppercase font-mono tracking-wider flex items-center justify-between">
              <span>Platinum Rates</span>
              <span className="text-[10px] text-stone-500">Per Gram</span>
            </h3>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between p-2 rounded bg-blue-50/50 border border-blue-200/60">
                <span className="font-bold text-blue-950">950 Pure Platinum:</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={formData.platinum950}
                    onChange={(e) => setFormData({ ...formData, platinum950: Number(e.target.value) || 0 })}
                    className="w-24 bg-white border border-blue-300 rounded px-2 py-0.5 text-right font-bold"
                  />
                ) : (
                  <span className="font-bold text-blue-950 text-sm">₹{rates.platinum950}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {isEditing && (
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={() => {
                setFormData(rates);
                setIsEditing(false);
              }}
              className="px-4 py-2 bg-stone-100 text-stone-700 rounded text-xs font-semibold hover:bg-stone-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 sonar-btn-gold rounded text-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Updating...' : 'Broadcast Rates to POS & Storefront'}</span>
            </button>
          </div>
        )}
      </form>

      <div className="bg-white rounded-xl border border-stone-200 shadow-xs p-5">
        <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider mb-3">
          Bullion Rate History Log
        </h3>

        {loading ? (
          <div className="text-xs text-stone-400 py-4">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="text-xs text-stone-400 py-4">No recent rate adjustments recorded.</div>
        ) : (
          <div className="space-y-2.5 divide-y divide-stone-100 text-xs">
            {history.map((h) => (
              <div key={h.id} className="pt-2 first:pt-0 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-stone-900">
                    24K: ₹{h.gold24k}/g · 22K: ₹{h.gold22k}/g · Silver 925: ₹{h.silver925}/g
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono mt-0.5">
                    Updated by {h.updatedBy} · {new Date(h.recordedAt).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
