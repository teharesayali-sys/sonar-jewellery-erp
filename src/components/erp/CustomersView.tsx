import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Customer, Sale, OldGoldExchange, RepairJob } from '../../types';
import {
  Search,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export const CustomersView: React.FC = () => {
  const { currentShop } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [exchanges, setExchanges] = useState<OldGoldExchange[]>([]);
  const [repairs, setRepairs] = useState<RepairJob[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [panNumber, setPanNumber] = useState('');
  const [budgetRange, setBudgetRange] = useState('₹2,00,000 - ₹5,00,000');
  const [preferredCategory, setPreferredCategory] = useState('gold');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [custRes, salesRes, exRes, repRes] = await Promise.all([
        api.getShopCustomers(shopId),
        api.getShopSales(shopId),
        api.getShopExchanges(shopId),
        api.getShopRepairs(shopId),
      ]);
      const custs = custRes.customers || [];
      setCustomers(custs);
      if (custs.length > 0 && !selectedCustomer) {
        setSelectedCustomer(custs[0]);
      }
      setSales(salesRes.sales || []);
      setExchanges(exRes.exchanges || []);
      setRepairs(repRes.repairs || []);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load customer register.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery) ||
      (c.email && c.email.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    try {
      const res = await api.saveShopCustomer(shopId, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim(),
        panNumber: panNumber.toUpperCase().trim(),
        budgetRange,
        preferredCategory,
      });
      setSelectedCustomer(res.customer);
      setShowAddModal(false);
      setName('');
      setPhone('');
      setEmail('');
      setPanNumber('');
      setBanner({ type: 'success', msg: 'Customer profile saved.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save customer.' });
    }
  };

  const customerSales = sales.filter((s) => s.customerId === selectedCustomer?.id);
  const customerExchanges = exchanges.filter((e) => e.customerId === selectedCustomer?.id);
  const customerRepairs = repairs.filter(
    (r) => r.customerPhone === selectedCustomer?.phone || r.customerName === selectedCustomer?.name
  );

  const getAIScoring = (c: Customer) => {
    if ((c.orderCount || 0) === 0 && c.budgetRange) {
      return {
        priority: 'High Follow-Up Priority',
        rationale: 'Active inquiry logged without a completed bill yet.',
        tagColor: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    }
    if ((c.totalPurchases || 0) > 400000) {
      return {
        priority: 'VIP High Lifetime Value Patron',
        rationale: 'High-ticket buyer eligible for curated showroom previews.',
        tagColor: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      };
    }
    return {
      priority: 'Regular Showroom Patron',
      rationale: 'Periodic festive buyer eligible for new arrivals alerts.',
      tagColor: 'bg-stone-100 text-stone-800 border-stone-200',
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Customers &amp; 360° Patron Register
          </h1>
          <p className="text-xs text-stone-500">
            Purchase history, old-gold exchange records &amp; repair tickets for {currentShop?.name || 'New Tehare Jewellers'}.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Customer Profile</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white rounded-xl border border-stone-200 shadow-xs p-3 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
            <input
              type="text"
              placeholder="Search by name, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-stone-50 border border-stone-300 rounded-lg pl-9 pr-3 py-1.5 text-xs font-medium text-stone-900"
            />
          </div>

          <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1 divide-y divide-stone-100">
            {loading ? (
              <div className="py-8 text-center text-xs text-stone-400">Loading customers...</div>
            ) : (
              filteredCustomers.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCustomer(c)}
                    className={`p-3 rounded-lg cursor-pointer transition-colors pt-2.5 first:pt-3 ${
                      isSelected ? 'bg-amber-50/80 border border-amber-300/80' : 'hover:bg-stone-50 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-stone-900">{c.name}</h4>
                      <span className="font-mono text-xs font-bold text-stone-900 tabular-nums">
                        ₹{((c.totalPurchases || 0) / 100000).toFixed(2)}L
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5 flex items-center justify-between">
                      <span>{c.phone}</span>
                      <span>{c.orderCount || 0} Orders</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {selectedCustomer ? (
            <>
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold font-display text-stone-900">{selectedCustomer.name}</h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 mt-1">
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3.5 h-3.5 text-stone-400" />
                        {selectedCustomer.phone}
                      </span>
                      {selectedCustomer.email && (
                        <span className="flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-stone-400" />
                          {selectedCustomer.email}
                        </span>
                      )}
                      {selectedCustomer.city && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-stone-400" />
                          {selectedCustomer.city}
                        </span>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const ai = getAIScoring(selectedCustomer);
                    return (
                      <div className={`p-2 rounded-lg border text-xs max-w-xs ${ai.tagColor}`}>
                        <div className="flex items-center gap-1 font-bold text-[11px] uppercase tracking-wide">
                          <Sparkles className="w-3 h-3 text-amber-700" />
                          <span>{ai.priority}</span>
                        </div>
                        <p className="text-[10px] mt-0.5 leading-snug">{ai.rationale}</p>
                      </div>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-stone-100 font-mono">
                  <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                    <span className="text-[10px] text-stone-500 block uppercase">Lifetime Purchases</span>
                    <span className="text-base font-bold text-stone-900">
                      ₹{(selectedCustomer.totalPurchases || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                    <span className="text-[10px] text-stone-500 block uppercase">Total Invoices</span>
                    <span className="text-base font-bold text-stone-900">{selectedCustomer.orderCount || 0} Orders</span>
                  </div>
                  <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                    <span className="text-[10px] text-stone-500 block uppercase">Old Gold Exchanges</span>
                    <span className="text-base font-bold text-stone-900">{customerExchanges.length}</span>
                  </div>
                  <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                    <span className="text-[10px] text-stone-500 block uppercase">Repairs Logged</span>
                    <span className="text-base font-bold text-stone-900">{customerRepairs.length}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider">
                  Patron Interaction Timeline
                </h3>

                <div className="space-y-4 border-l-2 border-amber-200 pl-4 text-xs">
                  {customerSales.map((s) => (
                    <div key={s.id} className="relative">
                      <div className="absolute -left-[23px] top-0.5 w-3 h-3 rounded-full bg-amber-500 border-2 border-white"></div>
                      <div className="font-semibold text-stone-900 flex items-center gap-2">
                        <span>Invoice {s.invoiceNumber}</span>
                        <span className="font-mono text-amber-900 font-bold">₹{(s.grandTotal || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="text-stone-500 text-[11px] mt-0.5">
                        {new Date(s.date).toLocaleDateString('en-IN')} · {(s.items || []).map((i: any) => i.productName).join(', ')}
                      </div>
                    </div>
                  ))}

                  {customerExchanges.map((ex) => (
                    <div key={ex.id} className="relative">
                      <div className="absolute -left-[23px] top-0.5 w-3 h-3 rounded-full bg-blue-500 border-2 border-white"></div>
                      <div className="font-semibold text-stone-900 flex items-center gap-2">
                        <span>Old Gold Exchange</span>
                        <span className="font-mono text-blue-900 font-bold">
                          Credit: ₹{(ex.approvedValue || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-stone-500 text-[11px] mt-0.5">
                        {new Date(ex.date).toLocaleDateString('en-IN')} · {ex.itemDescription} ({ex.netWeight}g net)
                      </div>
                    </div>
                  ))}

                  {customerRepairs.map((r) => (
                    <div key={r.id} className="relative">
                      <div className="absolute -left-[23px] top-0.5 w-3 h-3 rounded-full bg-stone-500 border-2 border-white"></div>
                      <div className="font-semibold text-stone-900 flex items-center gap-2">
                        <span>Repair {r.repairNumber}</span>
                        <span className="font-mono text-stone-700 font-semibold uppercase text-[10px]">{r.status}</span>
                      </div>
                      <div className="text-stone-500 text-[11px] mt-0.5">
                        {r.itemDescription} · {r.issueDescription}
                      </div>
                    </div>
                  ))}

                  {customerSales.length === 0 && customerExchanges.length === 0 && customerRepairs.length === 0 && (
                    <div className="text-stone-400 text-xs italic">No recorded bills or repairs yet.</div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white rounded-xl border border-stone-200 p-12 text-center text-xs text-stone-400">
              Select a customer from the directory to inspect Customer 360 intelligence.
            </div>
          )}
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">Create Customer Profile</h3>
              <button onClick={() => setShowAddModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Mobile Phone *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">PAN (Optional)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Preferred Category</label>
                  <select
                    value={preferredCategory}
                    onChange={(e) => setPreferredCategory(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  >
                    <option value="gold">Gold</option>
                    <option value="diamond">Diamond</option>
                    <option value="silver">Silver</option>
                    <option value="gemstone">Gemstones</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Budget Range</label>
                  <input
                    type="text"
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-3.5 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
