import React, { useState } from 'react';
import { api } from '../../services/api';
import { QrCode, X, Search, Award, AlertCircle } from 'lucide-react';

interface DigitalPassportModalProps {
  shopSlug: string;
  onClose: () => void;
  defaultPassportId?: string;
}

export const DigitalPassportModal: React.FC<DigitalPassportModalProps> = ({
  shopSlug,
  onClose,
  defaultPassportId,
}) => {
  const [searchId, setSearchId] = useState(defaultPassportId || '');
  const [selectedPassport, setSelectedPassport] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchId.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getPublicPassport(shopSlug, searchId.trim());
      setSelectedPassport(res.passport);
    } catch (err: any) {
      setSelectedPassport(null);
      setErrorMsg(err.message || `No Digital Passport found for "${searchId}".`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E6E1D6] text-xs">
        <div className="flex items-center justify-between p-4 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-sm font-bold font-display text-[#FAF7F0] tracking-wider">
                Digital Jewellery Authenticity Passport
              </h3>
              <p className="text-[10px] text-[#C8C2B8]">
                BIS Hallmarked Authenticity &amp; Ownership Verification
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
        <form onSubmit={handleLookup} className="flex gap-2">
          <input
            type="text"
            required
            placeholder="Enter exact Jewellery Passport ID (e.g. JID-2026-...)..."
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            className="flex-1 bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-mono font-medium text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 sonar-btn-gold rounded-lg text-xs cursor-pointer flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{loading ? 'Checking...' : 'Verify'}</span>
          </button>
        </form>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {selectedPassport ? (
          <div className="border border-amber-300 bg-amber-50/20 rounded-xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-amber-200 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-900 font-bold block">
                  PASSPORT NUMBER: {selectedPassport.jewelleryId}
                </span>
                <h4 className="text-base font-bold font-display text-stone-900 mt-1">
                  {selectedPassport.productName}
                </h4>
                <div className="flex items-center gap-2 text-[11px] text-stone-600 font-mono mt-1">
                  <span>Store: {selectedPassport.storeName}</span>
                  <span>·</span>
                  <span>Issued: {selectedPassport.purchaseDate}</span>
                </div>
              </div>

              <div className="bg-white p-2.5 rounded-lg border border-amber-300 shadow-xs flex flex-col items-center justify-center shrink-0">
                <QrCode className="w-14 h-14 text-stone-900" />
                <span className="text-[9px] font-mono text-stone-500 mt-1 uppercase">Verified Seal</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[11px]">
              <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                <span className="text-[10px] text-stone-500 block uppercase">BIS Hallmark HUID</span>
                <span className="font-bold text-amber-950 text-xs">{selectedPassport.huid || 'BIS Certified'}</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                <span className="text-[10px] text-stone-500 block uppercase">Assayed Purity</span>
                <span className="font-bold text-stone-900 text-xs">{selectedPassport.purity}</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                <span className="text-[10px] text-stone-500 block uppercase">Certified Net Wt</span>
                <span className="font-bold text-stone-900 text-xs">{selectedPassport.netWeight}g</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                <span className="text-[10px] text-stone-500 block uppercase">Assaying Center</span>
                <span className="font-bold text-stone-900 text-xs">{selectedPassport.hallmarkCenter}</span>
              </div>
            </div>

            {Array.isArray(selectedPassport.serviceHistory) && (
              <div className="bg-white p-3.5 rounded-xl border border-stone-200 space-y-2">
                <h5 className="text-[11px] font-bold text-stone-900 uppercase font-mono">
                  Authenticity &amp; Maintenance Record
                </h5>
                <div className="divide-y divide-stone-100 text-[11px]">
                  {selectedPassport.serviceHistory.map((s: any, idx: number) => (
                    <div key={idx} className="py-1.5 flex items-start justify-between">
                      <div>
                        <span className="font-semibold text-stone-900">{s.type}</span>
                        <p className="text-stone-500 text-[10px] mt-0.5">{s.notes}</p>
                      </div>
                      <span className="font-mono text-stone-400 text-[10px] shrink-0">{s.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          !errorMsg && (
            <div className="py-8 text-center text-xs text-stone-400">
              Enter the Jewellery Passport ID printed on your invoice or authenticity card to verify.
            </div>
          )
        )}
        </div>
      </div>
    </div>
  );
};
