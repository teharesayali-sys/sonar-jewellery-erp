import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { RepairJob, RepairStatus, MetalCategory, KarigarProfile } from '../../types';
import { Plus, Send, MessageSquare, Copy, X, AlertCircle, CheckCircle2 } from 'lucide-react';

export const RepairsView: React.FC = () => {
  const { currentShop, currentBranch } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';

  const [repairs, setRepairs] = useState<RepairJob[]>([]);
  const [karigars, setKarigars] = useState<KarigarProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [activeMessagePreview, setActiveMessagePreview] = useState<RepairJob | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [category, setCategory] = useState<MetalCategory>('gold');
  const [problem, setProblem] = useState('');
  const [grossWeight, setGrossWeight] = useState(10.0);
  const [estimatedCost, setEstimatedCost] = useState(1200);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, kRes] = await Promise.all([
        api.getShopRepairs(shopId),
        api.getShopKarigars(shopId).catch(() => ({ karigars: [] })),
      ]);
      setRepairs(repRes.repairs || []);
      const kList = kRes.karigars || [];
      setKarigars(kList);
      if (kList.length > 0 && !assignedTo) setAssignedTo(kList[0].name);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load repair tickets.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createShopRepair(shopId, {
        branchId: currentBranch.id || 'main',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        itemDescription: itemDescription.trim(),
        category,
        issueDescription: problem.trim(),
        grossWeight,
        estimatedCost,
        actualCost: estimatedCost,
        assignedTo,
        expectedDeliveryDate: expectedDeliveryDate || new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
      });
      setShowNewModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setItemDescription('');
      setProblem('');
      setBanner({ type: 'success', msg: 'Repair intake ticket created.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to create repair ticket.' });
    }
  };

  const handleUpdateStatus = async (repair: RepairJob, nextStatus: RepairStatus) => {
    try {
      await api.updateShopRepair(shopId, repair.id, { status: nextStatus });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to update repair status.' });
    }
  };

  const REPAIR_STATUSES: Array<{ id: string; label: string }> = [
    { id: 'received', label: 'Received' },
    { id: 'assigned_karigar', label: 'With Karigar' },
    { id: 'in_repair', label: 'In Repair' },
    { id: 'ready', label: 'Ready for Pickup' },
    { id: 'delivered', label: 'Delivered' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  const generateCustomerRepairSlip = (rep: RepairJob) => {
    return `Namaste ${rep.customerName},

Your jewellery repair update from ${currentShop?.name || 'New Tehare Jewellers'}.

Repair No: ${rep.repairNumber}
Item: ${rep.itemDescription}
Issue: ${rep.issueDescription}
Status: ${(rep.status || '').replace(/_/g, ' ').toUpperCase()}
Estimated Cost: ₹${(rep.estimatedCost || 0).toLocaleString('en-IN')}

Contact: ${currentShop?.phone || currentBranch.phone}
Thank you for trusting ${currentShop?.name || 'New Tehare Jewellers'}.`;
  };

  const getWhatsAppHref = (rep: RepairJob) => {
    const raw = (rep.customerPhone || '').replace(/[^0-9]/g, '');
    const withCountry = raw.length === 10 ? `91${raw}` : raw;
    return `https://wa.me/${withCountry}?text=${encodeURIComponent(generateCustomerRepairSlip(rep))}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Jewellery Repairs &amp; Service Jobs
          </h1>
          <p className="text-xs text-stone-500">
            Intake receipts, karigar assignment &amp; live customer repair tracking for {currentShop?.name || 'New Tehare Jewellers'}.
          </p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ New Repair</span>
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

      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold font-mono text-[11px] uppercase">
                <th className="py-2.5 px-3">Repair No. / Customer</th>
                <th className="py-2.5 px-3">Article &amp; Problem</th>
                <th className="py-2.5 px-3">Assigned Karigar</th>
                <th className="py-2.5 px-3 text-right">Intake Wt</th>
                <th className="py-2.5 px-3 text-right">Est. Cost</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-stone-400">
                    Loading repair tickets...
                  </td>
                </tr>
              ) : repairs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-stone-400">
                    No repair tickets recorded yet.
                  </td>
                </tr>
              ) : (
                repairs.map((rep: any) => (
                  <tr key={rep.id} className="hover:bg-amber-50/20">
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-stone-900">{rep.repairNumber}</span>
                      <div className="text-[11px] text-stone-600 font-medium">{rep.customerName}</div>
                      <div className="text-[10px] text-stone-500 font-mono">{rep.customerPhone}</div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-semibold text-stone-800">{rep.itemDescription}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">{rep.issueDescription}</div>
                    </td>

                    <td className="py-3 px-3">
                      <span className="text-stone-800 font-medium font-mono text-[11px]">
                        {rep.assignedTo || rep.assignedKarigar || 'Showroom Workshop'}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right font-mono font-bold text-stone-900 tabular-nums">
                      {rep.grossWeight}g
                    </td>

                    <td className="py-3 px-3 text-right font-mono text-stone-800 tabular-nums">
                      ₹{(rep.estimatedCost || 0).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label="Repair Stage"
                        value={rep.status}
                        onChange={(e) => handleUpdateStatus(rep, e.target.value as any)}
                        className="bg-stone-50 border border-stone-300 rounded px-2 py-1 text-[11px] font-mono font-semibold uppercase text-stone-800 cursor-pointer"
                      >
                        {REPAIR_STATUSES.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => setActiveMessagePreview(rep)}
                        className="px-2 py-1 text-[11px] bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-medium cursor-pointer inline-flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3 text-emerald-600" />
                        <span>Notify Customer</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono tracking-wider">
                Intake New Jewellery Repair Job
              </h3>
              <button onClick={() => setShowNewModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRepair} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Jewellery Article *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 22K Gold Antique Bangle"
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Problem / Damage Description *</label>
                <textarea
                  rows={2}
                  required
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MetalCategory)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5"
                  >
                    <option value="gold">Gold</option>
                    <option value="silver">Silver</option>
                    <option value="diamond">Diamond</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Intake Wt (g)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={grossWeight}
                    onChange={(e) => setGrossWeight(Number(e.target.value))}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Est. Cost (₹)</label>
                  <input
                    type="number"
                    required
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(Number(e.target.value))}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Assign to Karigar</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  >
                    {karigars.length === 0 && <option value="Showroom Workshop">Showroom Workshop</option>}
                    {karigars.map((k) => (
                      <option key={k.id} value={k.name}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Delivery Date</label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Save Repair Job
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeMessagePreview && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                Notify {activeMessagePreview.customerName}
              </h3>
              <button onClick={() => setActiveMessagePreview(null)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stone-100 p-3 rounded-lg border border-stone-300 font-mono text-[11px] whitespace-pre-line text-stone-800">
              {generateCustomerRepairSlip(activeMessagePreview)}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={getWhatsAppHref(activeMessagePreview)}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold flex items-center justify-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Open WhatsApp</span>
              </a>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(generateCustomerRepairSlip(activeMessagePreview));
                  setCopiedId(activeMessagePreview.id);
                  setTimeout(() => setCopiedId(null), 2000);
                }}
                className="py-2 bg-stone-800 hover:bg-stone-900 text-white rounded font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === activeMessagePreview.id ? 'Copied!' : 'Copy Slip'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
