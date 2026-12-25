import React, { useState } from 'react';
import { api } from '../../services/api';
import { SonarPoweredBadge } from '../common/SonarBrand';
import { X, Search, Bookmark, AlertCircle, KeyRound, Phone } from 'lucide-react';

interface CustomerBookingTrackerModalProps {
  shopSlug: string;
  shopName: string;
  onClose: () => void;
}

export const CustomerBookingTrackerModal: React.FC<CustomerBookingTrackerModalProps> = ({
  shopSlug,
  shopName,
  onClose,
}) => {
  const [bookingNumber, setBookingNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingNumber.trim() || !phone.trim() || !pin.trim()) return;
    setLoading(true);
    setSearched(true);
    setErrorMsg(null);
    try {
      const res = await api.lookupBookingVerified({
        shopSlug,
        bookingNumber: bookingNumber.trim().toUpperCase(),
        phone: phone.trim(),
        pin: pin.trim(),
      });
      setResults(res.bookings || []);
    } catch (err: any) {
      setResults([]);
      setErrorMsg(err.message || 'No matching verified booking found.');
    } finally {
      setLoading(false);
    }
  };

  const statusBadges: Record<string, { label: string; class: string }> = {
    requested: { label: 'Viewing Requested', class: 'bg-amber-500/10 text-amber-800 border-amber-500/30' },
    accepted: { label: 'Confirmed by Shop', class: 'bg-emerald-500/10 text-emerald-800 border-emerald-500/30' },
    reserved: { label: 'Article Kept on Hold in Vault', class: 'bg-blue-500/10 text-blue-800 border-blue-500/30' },
    customer_visiting: { label: 'Customer Visiting Showroom', class: 'bg-purple-500/10 text-purple-800 border-purple-500/30' },
    purchased: { label: 'Collected & Paid at Counter', class: 'bg-stone-500/10 text-stone-700 border-stone-500/30' },
    cancelled: { label: 'Hold Released', class: 'bg-rose-500/10 text-rose-800 border-rose-500/30' },
    expired: { label: 'Hold Expired', class: 'bg-stone-200 text-stone-600 border-stone-300' },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050506]/80 backdrop-blur-xs">
      <div className="bg-white border border-[#E6E1D6] text-stone-900 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#17171C] border border-[#D4AF37]/35 flex items-center justify-center text-[#D4AF37]">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold font-display text-[#FAF7F0]">Track Store Visit Booking</h3>
              <p className="text-xs text-[#C8C2B8]">
                {shopName} · Verify with Booking Number, Phone &amp; 6-Digit PIN
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#A8A095] hover:text-[#FAF7F0] p-1.5 rounded-lg hover:bg-[#17171C] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSearch} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Booking Number *</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
                <input
                  type="text"
                  required
                  placeholder="e.g. BK-2026-A1B2C3"
                  value={bookingNumber}
                  onChange={(e) => setBookingNumber(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg pl-9 pr-3 py-2 text-xs text-stone-900 font-mono uppercase focus:outline-none focus:border-amber-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Mobile Number *</label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
                  <input
                    type="tel"
                    required
                    placeholder="9820311223"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg pl-9 pr-3 py-2 text-xs text-stone-900 font-mono focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">6-Digit Tracking PIN *</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    placeholder="123456"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg pl-9 pr-3 py-2 text-xs text-stone-900 font-mono tracking-widest focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || pin.length !== 6}
              className="w-full py-2.5 rounded-lg sonar-btn-gold text-xs cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Check Status'}
            </button>
          </form>

          <div className="space-y-3 pt-2">
            {results.length > 0 &&
              results.map((b, idx) => {
                const badge = statusBadges[b.status] || {
                  label: b.status,
                  class: 'bg-stone-100 text-stone-700 border-stone-300',
                };
                return (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-stone-200 bg-stone-50/50 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-amber-800 text-sm">{b.bookingNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold font-mono uppercase border ${badge.class}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="font-semibold text-stone-900">{b.productName}</div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-600 pt-1 border-t border-stone-200 font-mono">
                      <div>
                        <span className="text-stone-400 block">Visit Date:</span>
                        <span className="font-semibold">{b.visitDate}</span>
                      </div>
                      <div>
                        <span className="text-stone-400 block">Time Slot:</span>
                        <span>{b.visitTimeSlot}</span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between text-[11px] text-stone-500 border-t border-stone-100">
                      <span>Showroom: {b.shopName || shopName}</span>
                      <span className="font-mono font-bold text-stone-900">
                        ₹{(b.productPrice || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                );
              })}

            {searched && !loading && results.length === 0 && (
              <div className="text-center py-6 text-stone-500 space-y-1">
                <AlertCircle className="w-8 h-8 mx-auto text-stone-400" />
                <p className="text-xs">{errorMsg || 'No matching verified booking found.'}</p>
              </div>
            )}
          </div>
          <div className="pt-3 border-t border-[#E6E1D6] flex justify-center">
            <SonarPoweredBadge tone="light" compact />
          </div>
        </div>
      </div>
    </div>
  );
};
