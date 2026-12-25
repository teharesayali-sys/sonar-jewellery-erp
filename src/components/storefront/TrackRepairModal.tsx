import React, { useState } from 'react';
import { api } from '../../services/api';
import { Wrench, X, CheckCircle2, AlertCircle } from 'lucide-react';

interface TrackRepairModalProps {
  shopSlug: string;
  shopAddress: string;
  onClose: () => void;
}

export const TrackRepairModal: React.FC<TrackRepairModalProps> = ({ shopSlug, shopAddress, onClose }) => {
  const [ticketNumber, setTicketNumber] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [foundJob, setFoundJob] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketNumber.trim() || phoneLast4.length !== 4) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getPublicRepair(shopSlug, ticketNumber.trim(), phoneLast4);
      setFoundJob(res.repair);
    } catch (err: any) {
      setFoundJob(null);
      setErrorMsg(err.message || 'No matching repair ticket found.');
    } finally {
      setLoading(false);
    }
  };

  const STAGES = ['received', 'inspection', 'estimate', 'approved', 'repairing', 'qc', 'ready', 'delivered'];

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-[#E6E1D6] text-xs overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0]">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-bold font-display text-[#FAF7F0] tracking-wider">
              Track Repair &amp; Servicing Ticket
            </h3>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
        <form onSubmit={handleSearch} className="space-y-3">
          <div>
            <label className="block text-stone-700 font-semibold mb-1">Repair Ticket Number *</label>
            <input
              type="text"
              required
              placeholder="e.g. RP-2026-..."
              value={ticketNumber}
              onChange={(e) => setTicketNumber(e.target.value)}
              className="w-full bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-mono font-medium text-stone-900 uppercase"
            />
          </div>
          <div>
            <label className="block text-stone-700 font-semibold mb-1">Last 4 Digits of Registered Phone *</label>
            <input
              type="text"
              required
              maxLength={4}
              inputMode="numeric"
              placeholder="1234"
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
              className="w-full bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-mono font-medium text-stone-900"
            />
          </div>
          <button
            type="submit"
            disabled={loading || phoneLast4.length !== 4}
            className="w-full py-2.5 sonar-btn-gold rounded-lg text-xs cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Checking...' : 'Track Repair Status'}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {foundJob ? (
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
            <div>
              <span className="text-[10px] font-mono font-bold text-amber-800 uppercase block">
                {foundJob.repairNumber}
              </span>
              <h4 className="text-xs font-bold text-stone-900 mt-0.5">{foundJob.itemDescription}</h4>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between items-center text-[10px] font-mono">
                <span className="text-stone-500">Current Stage:</span>
                <span className="font-bold text-emerald-700 uppercase">{foundJob.status}</span>
              </div>
              <div className="h-2 w-full bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(12, ((STAGES.indexOf(foundJob.status) + 1) / STAGES.length) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-2 border-t border-stone-200">
              <div>Est. Cost: <span className="font-bold text-stone-900">₹{(foundJob.estimatedCost || 0).toLocaleString('en-IN')}</span></div>
              <div>Est. Delivery: <span className="font-bold text-stone-900">{foundJob.expectedDeliveryDate}</span></div>
            </div>

            {foundJob.status === 'ready' && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-[11px] font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Your article is ready for collection at {shopAddress}.</span>
              </div>
            )}
          </div>
        ) : (
          !errorMsg && (
            <div className="py-4 text-center text-xs text-stone-400">
              Enter your repair ticket number and last 4 phone digits to check status.
            </div>
          )
        )}
        </div>
      </div>
    </div>
  );
};
