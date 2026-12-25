import React, { useState } from 'react';
import { api } from '../../services/api';
import { Appointment, Product } from '../../types';
import { calculateProductPrice } from '../../services/aiIntelligence';
import { MetalRatesLike } from '../../shared/jewelleryMath';
import { SonarPoweredBadge } from '../common/SonarBrand';
import {
  X,
  CheckCircle2,
  Copy,
  ShieldCheck,
  Store,
  MapPin,
  AlertCircle,
  KeyRound,
  Gem,
} from 'lucide-react';

interface AppointmentModalProps {
  shopSlug: string;
  shopName: string;
  shopAddress: string;
  shopCity: string;
  shopPhone: string;
  rates: MetalRatesLike;
  onClose: () => void;
  preselectedProduct?: Product | null;
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  shopSlug,
  shopName,
  shopAddress,
  shopCity,
  shopPhone,
  rates,
  onClose,
  preselectedProduct,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [type, setType] = useState<Appointment['type']>('bridal_consultation');
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [timeSlot, setTimeSlot] = useState('14:00 - 17:00 (Afternoon)');
  const [specialNotes, setSpecialNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null);
  const [verificationPin, setVerificationPin] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<any | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const priceCalc = preselectedProduct
    ? calculateProductPrice(
        preselectedProduct.netWeight || 0,
        preselectedProduct.category,
        preselectedProduct.purity,
        preselectedProduct.makingChargeType,
        preselectedProduct.makingChargeValue,
        preselectedProduct.wastagePercent,
        preselectedProduct.stoneCharges,
        rates
      )
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      if (preselectedProduct) {
        const res = await api.submitStoreBooking(shopSlug, {
          productId: preselectedProduct.id,
          customerName: name.trim(),
          customerPhone: phone.trim(),
          customerEmail: email.trim() || undefined,
          visitDate: date,
          visitTimeSlot: timeSlot,
          notes: specialNotes.trim() || undefined,
        });
        setConfirmedBooking(res.booking);
        setVerificationPin(res.verificationPin);
      } else {
        const res = await api.bookPublicAppointment(shopSlug, {
          customerName: name.trim(),
          customerPhone: phone.trim(),
          customerEmail: email.trim() || undefined,
          type,
          date,
          timeSlot,
          notes: specialNotes.trim() || undefined,
        });
        setConfirmedAppointment(res.appointment);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to submit booking. Please verify details.');
    } finally {
      setSubmitting(false);
    }
  };

  const copySlip = () => {
    if (!confirmedBooking) return;
    const msg = `${shopName} — STORE VISIT PASS
Booking Number: ${confirmedBooking.bookingNumber}
Tracking PIN: ${verificationPin || ''}
Name: ${confirmedBooking.customerName} (${confirmedBooking.customerPhone})
Article: ${confirmedBooking.productName} (${confirmedBooking.productSku})
Scheduled Visit: ${confirmedBooking.visitDate} (${confirmedBooking.visitTimeSlot})
Showroom: ${shopName}, ${shopAddress}, ${shopCity}
Ph: ${shopPhone}
Booked via SONAR`;

    navigator.clipboard.writeText(msg);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto border border-[#E6E1D6] text-xs">
        <div className="p-4 border-b border-[#282830] flex items-center justify-between bg-[#0B0B0D] text-[#FAF7F0] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#17171C] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-display text-[#FAF7F0] tracking-wider">
                Book Online. Collect From Store.
              </h3>
              <span className="text-[10px] text-[#C8C2B8] font-mono">
                {shopName} · Zero Deposit · Showroom Inspection
              </span>
            </div>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer p-1 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="p-6 space-y-4">
            <div className="text-center space-y-1">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold font-display text-stone-900">Booking Confirmed!</h4>
              <p className="text-xs text-stone-600">
                Save your Booking Number and 6-digit Tracking PIN below to verify your reservation status anytime.
              </p>
            </div>

            <div className="p-4 bg-[#FAF8F4] rounded-xl border-2 border-dashed border-[#D4AF37]/60 space-y-3">
              <div className="flex justify-between items-start border-b border-[#E6E1D6] pb-2">
                <div>
                  <span className="text-[10px] uppercase font-mono text-stone-500 block">Booking Number</span>
                  <span className="text-sm font-bold font-mono text-[#9A7B3E] tabular-nums">
                    {confirmedBooking.bookingNumber}
                  </span>
                </div>
                {verificationPin && (
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-mono text-stone-500 flex items-center justify-end gap-1">
                      <KeyRound className="w-3 h-3 text-[#B5892E]" />
                      <span>6-Digit Tracking PIN</span>
                    </span>
                    <span className="text-base font-bold font-mono text-emerald-800 tracking-widest tabular-nums">
                      {verificationPin}
                    </span>
                  </div>
                )}
              </div>

              {preselectedProduct && (
                <div className="flex items-center gap-3 bg-white p-2.5 rounded-lg border border-[#E6E1D6]">
                  {!imgFailed && preselectedProduct.imageUrl ? (
                    <img
                      src={preselectedProduct.imageUrl}
                      alt={preselectedProduct.name}
                      onError={() => setImgFailed(true)}
                      className="w-12 h-12 object-cover rounded shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded bg-[#111115] flex items-center justify-center shrink-0 text-[#D4AF37]">
                      <Gem className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <h5 className="font-semibold text-stone-900 text-xs">{preselectedProduct.name}</h5>
                    <div className="text-[11px] font-mono text-stone-600">
                      {preselectedProduct.purity} · Net Wt: {preselectedProduct.netWeight}g
                    </div>
                    <div className="text-xs font-bold font-mono text-[#9A7B3E] tabular-nums">
                      ₹{(confirmedBooking.productPrice || priceCalc?.totalSellingPrice || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-stone-700 bg-white p-2.5 rounded-lg border border-[#E6E1D6]">
                <div>
                  <span className="text-stone-400 block text-[10px]">Customer</span>
                  <span className="font-semibold text-stone-900">{confirmedBooking.customerName}</span>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px]">Phone</span>
                  <span className="font-semibold text-stone-900">{confirmedBooking.customerPhone}</span>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px]">Visit Date</span>
                  <span className="font-semibold text-stone-900">{confirmedBooking.visitDate}</span>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px]">Time Slot</span>
                  <span className="font-semibold text-stone-900">{confirmedBooking.visitTimeSlot}</span>
                </div>
              </div>

              <div className="text-[11px] text-stone-600 flex items-start gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5 text-[#B5892E] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-stone-800">
                    {shopName}, {shopAddress}, {shopCity}
                  </span>
                  <br />
                  Phone: {shopPhone}
                </div>
              </div>

              <div className="pt-2 border-t border-[#E6E1D6] flex items-center justify-between">
                <SonarPoweredBadge tone="light" compact />
                <span className="text-[10px] font-mono text-stone-400 uppercase">Showroom Pass</span>
              </div>
            </div>

            <button
              onClick={copySlip}
              className="w-full py-2.5 bg-[#0B0B0D] hover:bg-[#17171C] text-[#FAF7F0] border border-[#D4AF37]/30 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer text-xs"
            >
              <Copy className="w-4 h-4 text-[#D4AF37]" />
              <span>{copied ? 'Pass & Tracking PIN Copied' : 'Copy Pass & Tracking PIN'}</span>
            </button>

            <button
              onClick={onClose}
              className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : confirmedAppointment ? (
          <div className="p-6 space-y-4 text-center">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold font-display text-stone-900">Showroom Visit Scheduled!</h4>
            <p className="text-xs text-stone-600">
              We look forward to welcoming {confirmedAppointment.customerName} on {confirmedAppointment.date} (
              {confirmedAppointment.timeSlot}) at {shopName}.
            </p>
            <div className="flex justify-center pt-1">
              <SonarPoweredBadge tone="light" compact />
            </div>
            <button
              onClick={onClose}
              className="w-full py-2.5 sonar-btn-gold rounded-lg cursor-pointer"
            >
              Return to Showroom
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {preselectedProduct ? (
              <div className="flex items-center gap-3 bg-[#FAF8F4] p-3 rounded-xl border border-[#D4AF37]/45">
                {!imgFailed && preselectedProduct.imageUrl ? (
                  <img
                    src={preselectedProduct.imageUrl}
                    alt={preselectedProduct.name}
                    onError={() => setImgFailed(true)}
                    className="w-12 h-12 object-cover rounded-lg border border-[#D4AF37]/50 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-[#111115] flex items-center justify-center shrink-0 text-[#D4AF37]">
                    <Gem className="w-5 h-5" />
                  </div>
                )}
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#9A7B3E] font-bold">
                    Reserving Selected Piece:
                  </span>
                  <h4 className="text-xs font-bold text-stone-900 line-clamp-1">{preselectedProduct.name}</h4>
                  <div className="text-[11px] text-stone-600 font-mono tabular-nums">
                    {preselectedProduct.purity} · Approx: ₹
                    {(preselectedProduct.sellingPrice ?? priceCalc?.totalSellingPrice ?? 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Consultation Purpose</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as any)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                >
                  <option value="bridal_consultation">Bridal Jewellery Consultation</option>
                  <option value="custom_jewellery">Custom Design Order</option>
                  <option value="exchange_evaluation">Old Gold Exchange Valuation</option>
                  <option value="repair_service">Repair / Polish Drop-off</option>
                  <option value="general_viewing">General Showroom Viewing</option>
                </select>
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suman Deshmukh"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">WhatsApp / Phone Number *</label>
                  <input
                    type="tel"
                    required
                    minLength={8}
                    placeholder="e.g. 9820311223"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Email (Optional)</label>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Preferred Visit Date *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Preferred Time Slot *</label>
                  <select
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                  >
                    <option value="11:30 - 14:00 (Morning)">11:30 - 14:00 (Morning)</option>
                    <option value="14:00 - 17:00 (Afternoon)">14:00 - 17:00 (Afternoon)</option>
                    <option value="17:00 - 20:30 (Evening)">17:00 - 20:30 (Evening)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Special Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Would like to inspect matching bangles or exchange old gold."
                  value={specialNotes}
                  onChange={(e) => setSpecialNotes(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>
            </div>

            <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-[11px] text-stone-600 space-y-1">
              <span className="font-semibold text-stone-900 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                <span>In-Store Collection Only</span>
              </span>
              <p>
                No online payment or delivery. Visit {shopName} to inspect, pay at the counter, and collect.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E1D6]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-stone-300 rounded-lg font-semibold hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 sonar-btn-gold rounded-lg cursor-pointer shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Confirming...' : 'Confirm Booking & Get Pass'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
