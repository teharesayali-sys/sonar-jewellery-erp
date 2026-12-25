import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { SonarPoweredBadge } from '../common/SonarBrand';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { InvoiceModal } from './InvoiceModal';
import { SalesHistoryView } from './SalesHistoryView';
import {
  calculateProductPrice,
  calculateOldGoldExchange,
  getDefaultHsnCode,
  splitGstAmount,
  ShopTaxSettingsLike,
} from '../../shared/jewelleryMath';
import {
  Product,
  Customer,
  Sale,
  PaymentMethodType,
  CustomerBooking,
  MetalRates,
  DraftBill,
} from '../../types';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Repeat,
  CheckCircle2,
  FileText,
  UserPlus,
  ShieldCheck,
  AlertCircle,
  X,
  ScanBarcode,
  BookmarkCheck,
  History,
  IndianRupee,
  Gem,
  Calendar,
} from 'lucide-react';

interface CartRow {
  product: Product;
  quantity: number;
}

const ZERO_RATES: MetalRates = {
  id: 'unconfigured',
  orgId: '',
  gold24k: 0,
  gold22k: 0,
  gold18k: 0,
  gold14k: 0,
  silver999: 0,
  silver925: 0,
  platinum950: 0,
  updatedAt: '',
  updatedBy: '',
};

const CATEGORY_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'gold', label: 'Gold' },
  { id: 'silver', label: 'Silver' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'platinum', label: 'Platinum' },
  { id: 'gemstone', label: 'Gemstone' },
  { id: 'one_gram', label: '1 Gram' },
  { id: 'coins', label: 'Coins' },
  { id: 'imitation', label: 'Artificial' },
  { id: 'other', label: 'Other' },
];

export const POSBillingView: React.FC = () => {
  const { currentShop, currentBranch, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const role = currentUser.role;
  const isOwnerOrManager = role === 'owner' || role === 'manager' || role === 'platform_admin';

  const [posTab, setPosTab] = useState<'new_bill' | 'drafts' | 'history'>('new_bill');

  // Master data
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [drafts, setDrafts] = useState<DraftBill[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [rates, setRates] = useState<MetalRates>(ZERO_RATES);
  const [hasConfiguredRates, setHasConfiguredRates] = useState<boolean>(true);
  const [taxSettings, setTaxSettings] = useState<ShopTaxSettingsLike | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'warning'; msg: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [purityFilter, setPurityFilter] = useState('all');
  const [showScanner, setShowScanner] = useState(false);

  // Active Draft / Booking linkage
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);

  // Cart & Billing config
  const [cart, setCart] = useState<CartRow[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [walkInMode, setWalkInMode] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustHistory, setShowCustHistory] = useState(false);
  const [customerPanInput, setCustomerPanInput] = useState('');
  const [customerGstinInput, setCustomerGstinInput] = useState('');
  const [billingMode, setBillingMode] = useState<'gst_invoice' | 'estimate_memo'>('gst_invoice');
  const [taxExemptionReason, setTaxExemptionReason] = useState('Estimate / Non-GST Sale');
  const [isInterState, setIsInterState] = useState(false);
  const [placeOfSupply, setPlaceOfSupply] = useState(currentShop?.state || '');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [otherCharges, setOtherCharges] = useState<number>(0);
  const [otherChargesLabel, setOtherChargesLabel] = useState('');
  const [billNotes, setBillNotes] = useState('');

  // Old Gold Exchange
  const [enableExchange, setEnableExchange] = useState(false);
  const [exchangeDesc, setExchangeDesc] = useState('');
  const [oldGrossWt, setOldGrossWt] = useState(0);
  const [oldStoneWt, setOldStoneWt] = useState(0);
  const [oldPurityPct, setOldPurityPct] = useState(91.6);
  const [oldMeltLossPct, setOldMeltLossPct] = useState(1.5);
  const [oldOverrideVal, setOldOverrideVal] = useState('');

  // Split Payments
  const [payments, setPayments] = useState<
    Array<{ id: string; method: PaymentMethodType; amount: number; referenceNumber?: string }>
  >([{ id: 'p_1', method: 'upi', amount: 0, referenceNumber: '' }]);

  // Modals & action state
  const [savingBill, setSavingBill] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustPan, setNewCustPan] = useState('');
  const [newCustGstin, setNewCustGstin] = useState('');
  const [newCustCity, setNewCustCity] = useState('');
  const [savingCust, setSavingCust] = useState(false);

  const loadPosData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, custRes, bookRes, draftRes, salesRes, ratesRes, settingsRes] = await Promise.all([
        api.getShopProducts(shopId),
        api.getShopCustomers(shopId),
        api.getShopBookings(shopId).catch(() => ({ bookings: [] })),
        api.getShopDraftBills(shopId).catch(() => ({ drafts: [] })),
        api.getShopSales(shopId).catch(() => ({ sales: [] })),
        api.getShopMetalRates(shopId).catch(() => ({ rates: null })),
        api.getShopSettings(shopId).catch(() => ({ taxSettings: null })),
      ]);
      setProducts((prodRes.products || []).filter((p: Product) => !p.isArchived));
      setCustomers(custRes.customers || []);
      setBookings(
        (bookRes.bookings || []).filter((b: CustomerBooking) =>
          ['requested', 'accepted', 'reserved', 'customer_visiting'].includes(b.status)
        )
      );
      setDrafts((draftRes.drafts || []).filter((d: DraftBill) => d.status === 'draft'));
      setRecentSales(salesRes.sales || []);
      if (ratesRes.rates) {
        setRates(ratesRes.rates);
        setHasConfiguredRates(Number(ratesRes.rates.gold22k || 0) > 0 || Number(ratesRes.rates.silver999 || 0) > 0);
      } else {
        setRates(ZERO_RATES);
        setHasConfiguredRates(false);
      }
      if (settingsRes.taxSettings) {
        setTaxSettings(settingsRes.taxSettings);
        setIsInterState(Boolean(settingsRes.taxSettings.interStateIgst));
      }
      if (!placeOfSupply && currentShop?.state) {
        setPlaceOfSupply(currentShop.state);
      }
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load POS billing data.' });
    } finally {
      setLoading(false);
    }
  }, [shopId, currentShop?.state]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  // Available purities derived from real products
  const purities = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.purity) set.add(p.purity);
    });
    return Array.from(set).sort();
  }, [products]);

  // Filtered product grid
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.stockCount <= 0 || p.status === 'archived') return false;
      if (categoryFilter !== 'all' && String(p.category || '').toLowerCase() !== categoryFilter) return false;
      if (purityFilter !== 'all' && String(p.purity || '') !== purityFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.huid || '').toLowerCase().includes(q) ||
        (p.purity || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, categoryFilter, purityFilter]);

  const addToCart = (product: Product) => {
    if (product.isArchived || product.stockCount <= 0) {
      setBanner({ type: 'error', msg: `${product.name} is not available in stock.` });
      return;
    }
    setCart((prev) => {
      const existing = prev.find((r) => r.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stockCount) {
          setBanner({ type: 'warning', msg: `Maximum available stock (${product.stockCount}) already in bill.` });
          return prev;
        }
        return prev.map((r) => (r.product.id === product.id ? { ...r, quantity: r.quantity + 1 } : r));
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    setCart((prev) =>
      prev
        .map((r) => {
          if (r.product.id !== productId) return r;
          const clamped = Math.min(r.product.stockCount, Math.max(0, nextQty));
          return { ...r, quantity: clamped };
        })
        .filter((r) => r.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((r) => r.product.id !== productId));
  };

  // Live computed line items matching server logic
  const isTaxInvoice = billingMode === 'gst_invoice';
  const lineCalculations = useMemo(() => {
    return cart.map(({ product, quantity }) => {
      const unitCalc = calculateProductPrice(
        product.netWeight,
        product.category,
        product.purity,
        product.makingChargeType,
        product.makingChargeValue,
        product.wastagePercent,
        product.stoneCharges,
        rates,
        {
          metalType: product.metalType,
          taxApplicable: product.taxApplicable,
          taxRate: product.taxRate,
          taxSettings,
          isTaxInvoice,
        }
      );
      const lineMetalVal = unitCalc.metalValue * quantity;
      const lineWastageVal = unitCalc.wastageValue * quantity;
      const lineMaking = unitCalc.makingCharges * quantity;
      const lineStone = unitCalc.stoneCharges * quantity;
      const lineTaxable = lineMetalVal + lineWastageVal + lineMaking + lineStone;
      const lineGst = Math.round((lineTaxable * unitCalc.gstPercent) / 100);
      const split = splitGstAmount(lineGst, isInterState);
      return {
        product,
        quantity,
        metalRate: unitCalc.metalRate,
        metalValue: lineMetalVal,
        wastageValue: lineWastageVal,
        makingCharges: lineMaking,
        stoneCharges: lineStone,
        taxableAmount: lineTaxable,
        gstPercent: unitCalc.gstPercent,
        gstAmount: lineGst,
        cgstAmount: split.cgst,
        sgstAmount: split.sgst,
        igstAmount: split.igst,
        totalAmount: lineTaxable + lineGst,
        hsnCode: product.hsnCode || getDefaultHsnCode(product.category),
      };
    });
  }, [cart, rates, taxSettings, isTaxInvoice, isInterState]);

  const exchangeCalc = useMemo(
    () =>
      calculateOldGoldExchange({
        grossWeight: oldGrossWt,
        stoneDeductionWeight: oldStoneWt,
        purityPercent: oldPurityPct,
        meltingLossPercent: oldMeltLossPct,
        gold24kRate: rates.gold24k || 0,
      }),
    [oldGrossWt, oldStoneWt, oldPurityPct, oldMeltLossPct, rates.gold24k]
  );

  const exchangeDeduction = enableExchange
    ? oldOverrideVal.trim() !== ''
      ? Math.max(0, Number(oldOverrideVal) || 0)
      : exchangeCalc.calculatedValue
    : 0;

  const subtotalMetal = lineCalculations.reduce((s, r) => s + r.metalValue, 0);
  const wastageTotal = lineCalculations.reduce((s, r) => s + r.wastageValue, 0);
  const makingTotal = lineCalculations.reduce((s, r) => s + r.makingCharges, 0);
  const stoneTotal = lineCalculations.reduce((s, r) => s + r.stoneCharges, 0);
  const grossBeforeDiscount = subtotalMetal + wastageTotal + makingTotal + stoneTotal + Math.max(0, Number(otherCharges) || 0);
  const maxSalesDiscount = !isOwnerOrManager ? Math.round(grossBeforeDiscount * 0.1) : grossBeforeDiscount;
  const effectiveDiscount = Math.min(Math.max(0, Number(discountAmount) || 0), grossBeforeDiscount);

  // Proportional GST after discount
  const rawTaxableSum = lineCalculations.reduce((s, r) => s + r.taxableAmount, 0);
  const discountRatio = rawTaxableSum > 0 ? Math.min(1, effectiveDiscount / rawTaxableSum) : 0;
  const totalGst = isTaxInvoice
    ? lineCalculations.reduce((s, r) => {
        const netTaxable = Math.max(0, r.taxableAmount * (1 - discountRatio));
        return s + Math.round((netTaxable * r.gstPercent) / 100);
      }, 0)
    : 0;
  const gstSplit = splitGstAmount(totalGst, isInterState);
  const grandTotal = Math.max(0, Math.round(grossBeforeDiscount - effectiveDiscount + totalGst - exchangeDeduction));
  const totalPaid = payments.reduce((s, p) => s + Math.max(0, Number(p.amount) || 0), 0);
  const balanceDue = Math.max(0, grandTotal - totalPaid);
  const panRequired = grandTotal >= 200000;

  const selectedCustomerHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    return recentSales
      .filter((s) => s.customerId === selectedCustomer.id || s.customerPhone === selectedCustomer.phone)
      .slice(0, 5);
  }, [recentSales, selectedCustomer]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 20);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q))
      .slice(0, 20);
  }, [customers, customerSearch]);

  const resetBill = () => {
    setCart([]);
    setSelectedCustomer(null);
    setWalkInMode(false);
    setCustomerPanInput('');
    setCustomerGstinInput('');
    setDiscountAmount(0);
    setOtherCharges(0);
    setOtherChargesLabel('');
    setBillNotes('');
    setEnableExchange(false);
    setExchangeDesc('');
    setOldGrossWt(0);
    setOldStoneWt(0);
    setOldOverrideVal('');
    setPayments([{ id: `p_${Date.now()}`, method: 'upi', amount: 0, referenceNumber: '' }]);
    setActiveDraftId(null);
    setActiveBookingId(null);
  };

  const handleLoadBooking = (b: CustomerBooking) => {
    const prod = products.find((p) => p.id === b.productId);
    if (!prod) {
      setBanner({ type: 'error', msg: 'Booked product is no longer available in active stock.' });
      return;
    }
    setCart([{ product: prod, quantity: 1 }]);
    setActiveBookingId(b.id);
    const existingCust = customers.find((c) => c.phone === b.customerPhone);
    if (existingCust) {
      setSelectedCustomer(existingCust);
      setWalkInMode(false);
      setCustomerPanInput(existingCust.panNumber || '');
      setCustomerGstinInput(existingCust.gstin || '');
    } else {
      setWalkInMode(true);
    }
    setBanner({ type: 'success', msg: `Loaded booking ${b.bookingNumber} into POS bill.` });
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) return;
    setSavingCust(true);
    try {
      const res = await api.saveShopCustomer(shopId, {
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        panNumber: newCustPan.trim().toUpperCase(),
        gstin: newCustGstin.trim().toUpperCase(),
        city: newCustCity.trim(),
      });
      const created = res.customer as Customer;
      setCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setSelectedCustomer(created);
      setWalkInMode(false);
      setCustomerPanInput(created.panNumber || '');
      setCustomerGstinInput(created.gstin || '');
      setShowQuickCust(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustPan('');
      setNewCustGstin('');
      setNewCustCity('');
      setBanner({ type: 'success', msg: `Customer ${created.name} added & selected.` });
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save customer.' });
    } finally {
      setSavingCust(false);
    }
  };

  const handleSaveDraft = async () => {
    if (cart.length === 0) {
      setBanner({ type: 'error', msg: 'Add at least one item before holding a draft bill.' });
      return;
    }
    setSavingDraft(true);
    setBanner(null);
    try {
      const res = await api.saveDraftBill(shopId, {
        id: activeDraftId || undefined,
        customerId: walkInMode ? null : selectedCustomer?.id || null,
        customerName: walkInMode ? 'Walk-in Customer' : selectedCustomer?.name || 'Walk-in Customer',
        customerPhone: walkInMode ? '' : selectedCustomer?.phone || '',
        customerPan: customerPanInput.trim().toUpperCase(),
        customerGstin: customerGstinInput.trim().toUpperCase(),
        billingMode,
        isInterState,
        placeOfSupply,
        taxExemptionReason,
        items: cart.map((r) => ({ productId: r.product.id, quantity: r.quantity })),
        discountAmount: effectiveDiscount,
        otherCharges: Math.max(0, Number(otherCharges) || 0),
        otherChargesLabel: otherChargesLabel.trim(),
        exchangeData: enableExchange
          ? {
              description: exchangeDesc,
              grossWeight: oldGrossWt,
              stoneWeight: oldStoneWt,
              purityPercent: oldPurityPct,
              meltingLossPercent: oldMeltLossPct,
              overrideValue: oldOverrideVal,
            }
          : null,
        notes: billNotes.trim(),
      });
      setActiveDraftId(res.draft.id);
      setBanner({
        type: 'success',
        msg: `Draft bill ${res.draft.draftNumber} saved. Inventory has NOT been deducted.`,
      });
      await loadPosData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save draft bill.' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleResumeDraft = (draft: DraftBill) => {
    const nextCart: CartRow[] = [];
    (draft.items || []).forEach((it) => {
      const prod = products.find((p) => p.id === it.productId);
      if (prod && prod.stockCount > 0) {
        nextCart.push({ product: prod, quantity: Math.min(prod.stockCount, Math.max(1, it.quantity || 1)) });
      }
    });
    if (nextCart.length === 0) {
      setBanner({ type: 'error', msg: 'Items from this draft are no longer available in stock.' });
      return;
    }
    setCart(nextCart);
    setActiveDraftId(draft.id);
    if (draft.customerId) {
      const cust = customers.find((c) => c.id === draft.customerId);
      setSelectedCustomer(cust || null);
      setWalkInMode(!cust);
    } else {
      setSelectedCustomer(null);
      setWalkInMode(true);
    }
    setCustomerPanInput(draft.customerPan || '');
    setCustomerGstinInput(draft.customerGstin || '');
    setBillingMode(draft.billingMode || 'gst_invoice');
    setIsInterState(Boolean(draft.isInterState));
    setPlaceOfSupply(draft.placeOfSupply || currentShop?.state || '');
    setTaxExemptionReason(draft.taxExemptionReason || 'Estimate / Non-GST Sale');
    setDiscountAmount(Number(draft.discountAmount || 0));
    setOtherCharges(Number(draft.otherCharges || 0));
    setOtherChargesLabel(draft.otherChargesLabel || '');
    setBillNotes(draft.notes || '');
    if (draft.exchangeData) {
      setEnableExchange(true);
      setExchangeDesc(draft.exchangeData.description || '');
      setOldGrossWt(Number(draft.exchangeData.grossWeight || 0));
      setOldStoneWt(Number(draft.exchangeData.stoneWeight || 0));
      setOldPurityPct(Number(draft.exchangeData.purityPercent || 91.6));
      setOldMeltLossPct(Number(draft.exchangeData.meltingLossPercent || 1.5));
      setOldOverrideVal(String(draft.exchangeData.overrideValue || ''));
    } else {
      setEnableExchange(false);
    }
    setPosTab('new_bill');
    setBanner({ type: 'success', msg: `Resumed draft ${draft.draftNumber}.` });
  };

  const handleDeleteDraft = async (draftId: string) => {
    try {
      await api.deleteDraftBill(shopId, draftId);
      setDrafts((prev) => prev.filter((d) => d.id !== draftId));
      if (activeDraftId === draftId) setActiveDraftId(null);
      setBanner({ type: 'success', msg: 'Draft bill deleted.' });
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to delete draft bill.' });
    }
  };

  const handleFinalizeSale = async () => {
    if (cart.length === 0) {
      setBanner({ type: 'error', msg: 'Add at least one jewellery item to generate a bill.' });
      return;
    }
    if (!isOwnerOrManager && effectiveDiscount > maxSalesDiscount) {
      setBanner({
        type: 'error',
        msg: `Salesperson discount is capped at 10% (₹${maxSalesDiscount.toLocaleString('en-IN')}). Ask Owner/Manager for higher discount.`,
      });
      return;
    }
    if (panRequired && !customerPanInput.trim()) {
      setBanner({
        type: 'error',
        msg: 'Customer PAN is mandatory for jewellery invoices of ₹2,00,000 or more.',
      });
      return;
    }
    if (totalPaid > grandTotal) {
      setBanner({
        type: 'error',
        msg: `Total payments (₹${totalPaid.toLocaleString('en-IN')}) cannot exceed Grand Total (₹${grandTotal.toLocaleString('en-IN')}).`,
      });
      return;
    }

    const creditUsed = payments
      .filter((p) => p.method === 'credit')
      .reduce((s, p) => s + Math.max(0, Number(p.amount) || 0), 0);
    if (creditUsed > 0) {
      const availCredit = Number(selectedCustomer?.storeCreditBalance || 0);
      if (!selectedCustomer || walkInMode) {
        setBanner({ type: 'error', msg: 'Select a registered customer to redeem Store Credit.' });
        return;
      }
      if (creditUsed > availCredit) {
        setBanner({
          type: 'error',
          msg: `Insufficient store credit. Available: ₹${availCredit.toLocaleString('en-IN')}.`,
        });
        return;
      }
    }

    setSavingBill(true);
    setBanner(null);
    try {
      const idempotencyKey = `pos_${shopId}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const validPayments = payments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({
          method: p.method,
          amount: Math.round(Number(p.amount)),
          referenceNumber: p.referenceNumber?.trim() || undefined,
        }));

      const payload = {
        idempotencyKey,
        branchId: currentBranch?.id || 'main',
        customerId: walkInMode ? 'walk_in' : selectedCustomer?.id || 'walk_in',
        customerName: walkInMode ? 'Walk-in Customer' : selectedCustomer?.name || 'Walk-in Customer',
        customerPhone: walkInMode ? '0000000000' : selectedCustomer?.phone || '0000000000',
        customerPan: customerPanInput.trim().toUpperCase() || undefined,
        customerGstin: customerGstinInput.trim().toUpperCase() || undefined,
        placeOfSupply: placeOfSupply.trim() || currentShop?.state || undefined,
        isInterState,
        isTaxApplicable: isTaxInvoice,
        taxExemptionReason: !isTaxInvoice ? taxExemptionReason.trim() : undefined,
        items: cart.map((r) => ({ productId: r.product.id, quantity: r.quantity })),
        discountAmount: Math.round(effectiveDiscount),
        otherCharges: Math.round(Math.max(0, Number(otherCharges) || 0)),
        otherChargesLabel: otherChargesLabel.trim() || undefined,
        exchange:
          enableExchange && oldGrossWt > 0
            ? {
                itemDescription: exchangeDesc.trim() || 'Old Gold Exchange',
                grossWeight: oldGrossWt,
                stoneDeductionWeight: oldStoneWt,
                purityPercent: oldPurityPct,
                meltingLossPercent: oldMeltLossPct,
                approvedValue:
                  oldOverrideVal.trim() !== '' ? Math.max(0, Math.round(Number(oldOverrideVal) || 0)) : undefined,
              }
            : undefined,
        payments: validPayments,
        bookingId: activeBookingId || undefined,
        draftId: activeDraftId || undefined,
        notes: billNotes.trim() || undefined,
      };

      const res = await api.completeShopSale(shopId, payload);
      setCompletedSale(res.sale as Sale);
      setBanner({
        type: res.ratesWarning ? 'warning' : 'success',
        msg: res.ratesWarning
          ? `Invoice ${res.sale.invoiceNumber} created. Notice: ${res.ratesWarning}`
          : `Invoice ${res.sale.invoiceNumber} finalized & inventory deducted.`,
      });
      resetBill();
      await loadPosData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to finalize invoice.' });
    } finally {
      setSavingBill(false);
    }
  };

  const shopInfo = {
    name: currentShop?.name,
    address: currentShop?.address,
    city: currentShop?.city,
    state: currentShop?.state,
    pincode: currentShop?.pincode,
    phone: currentShop?.phone,
    email: currentShop?.email,
    gstin: currentShop?.gstin,
    pan: currentShop?.pan,
  };

  return (
    <div className="space-y-4">
      {/* Premium Obsidian Header */}
      <div className="bg-[#0B0B0D] border border-[#D4AF37]/25 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#FAF7F0] tracking-wide">
              Jewellery Billing &amp; POS
            </h1>
            <p className="text-xs text-[#C8C2B8] mt-1">
              {currentShop?.name || 'New Tehare Jewellers'} · Live metal pricing, split payments, drafts &amp; GST invoices.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#141418] p-1 rounded-xl border border-[#282830]">
            <button
              type="button"
              onClick={() => setPosTab('new_bill')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                posTab === 'new_bill' ? 'bg-[#D4AF37] text-[#050506]' : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              New Bill
            </button>
            <button
              type="button"
              onClick={() => setPosTab('drafts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                posTab === 'drafts' ? 'bg-[#D4AF37] text-[#050506]' : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              Drafts ({drafts.length})
            </button>
            <button
              type="button"
              onClick={() => setPosTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                posTab === 'history' ? 'bg-[#D4AF37] text-[#050506]' : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Sales History
            </button>
          </div>
        </div>
      </div>

      {/* Live rates warning if unconfigured */}
      {!hasConfiguredRates && !loading && (
        <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>
            Live metal rates are not configured for this shop yet. Update rates under <strong>Live Metal Rates</strong> so weight-based jewellery prices calculate accurately.
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
              : banner.type === 'warning'
              ? 'bg-amber-950/60 border-amber-500/40 text-amber-100'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{banner.msg}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {posTab === 'history' ? (
        <SalesHistoryView embedded onSaleUpdated={loadPosData} />
      ) : posTab === 'drafts' ? (
        <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl overflow-hidden text-[#FAF7F0]">
          <div className="p-4 border-b border-[#282830] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#E6C667]">Held / Draft Bills</h2>
              <p className="text-[11px] text-[#9A948A]">
                Draft bills hold customer &amp; cart selections without deducting showroom inventory until finalized.
              </p>
            </div>
          </div>
          {drafts.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#9A948A]">
              No draft bills saved right now. Use &ldquo;Save Draft&rdquo; in New Bill to hold a cart.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                    <th className="py-2.5 px-3">Draft #</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Items</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Saved By</th>
                    <th className="py-2.5 px-3">Updated</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E24]">
                  {drafts.map((d) => (
                    <tr key={d.id} className="hover:bg-[#141418]">
                      <td className="py-3 px-3 font-mono font-bold text-[#E6C667]">{d.draftNumber}</td>
                      <td className="py-3 px-3">{d.customerName || 'Walk-in Customer'}</td>
                      <td className="py-3 px-3 font-mono">{(d.items || []).length} items</td>
                      <td className="py-3 px-3 text-[11px] uppercase font-mono text-[#C8C2B8]">
                        {d.billingMode === 'estimate_memo' ? 'Estimate' : d.isInterState ? 'GST (IGST)' : 'GST'}
                      </td>
                      <td className="py-3 px-3 text-[#C8C2B8]">{d.createdByName}</td>
                      <td className="py-3 px-3 text-[11px] font-mono text-[#9A948A]">
                        {new Date(d.updatedAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleResumeDraft(d)}
                            className="px-3 py-1 rounded-lg sonar-btn-gold text-[11px] cursor-pointer"
                          >
                            Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(d.id)}
                            className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 cursor-pointer"
                            title="Delete Draft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* MAIN POS WORKSPACE */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT: PRODUCT CATALOG */}
          <div className="xl:col-span-7 space-y-3">
            {/* Search & Scan Bar */}
            <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl p-3.5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A857C]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, SKU, barcode, HUID, purity..."
                    className="w-full pl-9 pr-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-xs text-[#FAF7F0] outline-none"
                  />
                </div>
                <select
                  value={purityFilter}
                  onChange={(e) => setPurityFilter(e.target.value)}
                  className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-2 text-xs text-[#FAF7F0] outline-none"
                >
                  <option value="all">All Purities</option>
                  {purities.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4" />
                  Scan
                </button>
              </div>

              {/* Category Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {CATEGORY_CHIPS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryFilter(c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer border ${
                      categoryFilter === c.id
                        ? 'bg-[#D4AF37] text-[#050506] border-[#D4AF37]'
                        : 'bg-[#141418] text-[#C8C2B8] border-[#282830] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Online Store Reservations Quick Strip */}
            {bookings.length > 0 && (
              <div className="bg-[#0B0B0D] border border-[#D4AF37]/25 rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[#E6C667] font-semibold">
                  <Calendar className="w-3.5 h-3.5" />
                  Active Online Reservations ({bookings.length})
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {bookings.slice(0, 6).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleLoadBooking(b)}
                      className="shrink-0 text-left px-3 py-2 rounded-lg bg-[#141418] hover:bg-[#1E1E24] border border-[#282830] text-[11px] cursor-pointer"
                    >
                      <div className="font-mono font-bold text-[#E6C667]">{b.bookingNumber}</div>
                      <div className="text-[#FAF7F0] truncate max-w-[140px]">{b.customerName}</div>
                      <div className="text-[10px] text-[#9A948A] truncate max-w-[140px]">{b.productName}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Product Grid */}
            <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl p-3.5">
              {loading ? (
                <div className="py-12 text-center text-xs text-[#9A948A]">Loading showroom inventory...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#9A948A]">
                  No available jewellery pieces match your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[680px] overflow-y-auto pr-1">
                  {filteredProducts.map((p) => {
                    const est = calculateProductPrice(
                      p.netWeight,
                      p.category,
                      p.purity,
                      p.makingChargeType,
                      p.makingChargeValue,
                      p.wastagePercent,
                      p.stoneCharges,
                      rates,
                      { metalType: p.metalType, taxApplicable: p.taxApplicable, taxRate: p.taxRate, taxSettings, isTaxInvoice }
                    );
                    const inCart = cart.find((r) => r.product.id === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addToCart(p)}
                        className={`text-left rounded-xl p-2.5 border transition-all cursor-pointer flex flex-col gap-2 bg-[#141418] hover:border-[#D4AF37]/70 ${
                          inCart ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/40' : 'border-[#282830]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-12 h-12 rounded-lg bg-[#050506] border border-[#282830] overflow-hidden shrink-0 flex items-center justify-center">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              <Gem className="w-5 h-5 text-[#D4AF37]/60" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#FAF7F0] leading-tight line-clamp-2">
                              {p.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#9A948A] truncate mt-0.5">
                              {p.sku} · {p.purity}
                            </div>
                          </div>
                        </div>

                        <div className="text-[10px] font-mono text-[#C8C2B8] grid grid-cols-3 gap-1 bg-[#0B0B0D] rounded-md p-1.5">
                          <div>Gr: {Number(p.grossWeight || 0).toFixed(2)}g</div>
                          <div>Net: {Number(p.netWeight || 0).toFixed(2)}g</div>
                          <div>Stn: {Number(p.stoneWeight || 0).toFixed(2)}g</div>
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <span className="font-mono font-bold text-xs text-[#E6C667] tabular-nums">
                            ₹{est.totalSellingPrice.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] font-mono text-emerald-400">
                            Stock: {p.stockCount}
                            {inCart ? ` (${inCart.quantity})` : ''}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: ACTIVE BILL & CHECKOUT */}
          <div className="xl:col-span-5 space-y-3">
            <div className="bg-[#0B0B0D] border border-[#D4AF37]/30 rounded-2xl p-4 space-y-4 text-[#FAF7F0]">
              {/* Customer Section */}
              <div className="space-y-2.5 border-b border-[#282830] pb-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase text-[#D4AF37] font-bold">
                    Customer Details
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[11px] text-[#C8C2B8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={walkInMode}
                        onChange={(e) => {
                          setWalkInMode(e.target.checked);
                          if (e.target.checked) setSelectedCustomer(null);
                        }}
                        className="accent-[#D4AF37]"
                      />
                      Walk-in
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickCust(true)}
                      className="px-2 py-1 rounded bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#E6C667] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3 h-3" />
                      New
                    </button>
                  </div>
                </div>

                {!walkInMode && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Filter customers by name or mobile..."
                      className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0] outline-none"
                    />
                    <select
                      value={selectedCustomer?.id || ''}
                      onChange={(e) => {
                        const c = customers.find((x) => x.id === e.target.value) || null;
                        setSelectedCustomer(c);
                        setCustomerPanInput(c?.panNumber || '');
                        setCustomerGstinInput(c?.gstin || '');
                        setShowCustHistory(false);
                      }}
                      className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-2 text-xs text-[#FAF7F0] outline-none"
                    >
                      <option value="">-- Select Customer --</option>
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>

                    {selectedCustomer && (
                      <div className="bg-[#141418] border border-[#282830] rounded-lg p-2.5 text-[11px] space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                          <span className="text-[#E6C667]">
                            Loyalty: {selectedCustomer.loyaltyPoints || 0} pts
                          </span>
                          <span className="text-emerald-400">
                            Store Credit: ₹{Math.round(Number(selectedCustomer.storeCreditBalance || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[#9A948A]">
                          <span>
                            Lifetime: ₹{Math.round(Number(selectedCustomer.totalPurchases || 0)).toLocaleString('en-IN')} ({selectedCustomer.orderCount || 0} bills)
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowCustHistory((v) => !v)}
                            className="text-[#E6C667] hover:underline cursor-pointer"
                          >
                            {showCustHistory ? 'Hide History' : 'Purchase History'}
                          </button>
                        </div>
                        {showCustHistory && (
                          <div className="pt-1.5 border-t border-[#282830] space-y-1">
                            {selectedCustomerHistory.length === 0 ? (
                              <div className="text-[#8A857C]">No previous invoices found.</div>
                            ) : (
                              selectedCustomerHistory.map((hs) => (
                                <div key={hs.id} className="flex justify-between font-mono text-[10px]">
                                  <span>{hs.invoiceNumber}</span>
                                  <span>₹{Math.round(Number(hs.grandTotal || 0)).toLocaleString('en-IN')}</span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <input
                    type="text"
                    value={customerPanInput}
                    onChange={(e) => setCustomerPanInput(e.target.value.toUpperCase())}
                    placeholder={panRequired ? 'PAN Required (>=₹2L)*' : 'Customer PAN (opt)'}
                    maxLength={10}
                    className={`bg-[#141418] border rounded-lg px-2.5 py-1.5 font-mono text-[#FAF7F0] outline-none ${
                      panRequired && !customerPanInput.trim() ? 'border-rose-500' : 'border-[#282830]'
                    }`}
                  />
                  <input
                    type="text"
                    value={customerGstinInput}
                    onChange={(e) => setCustomerGstinInput(e.target.value.toUpperCase())}
                    placeholder="Customer GSTIN (opt)"
                    maxLength={15}
                    className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 font-mono text-[#FAF7F0] outline-none"
                  />
                </div>
              </div>

              {/* Billing Mode & Place of Supply */}
              <div className="space-y-2 border-b border-[#282830] pb-3.5 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingMode('gst_invoice')}
                    className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      billingMode === 'gst_invoice'
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E6C667]'
                        : 'bg-[#141418] border-[#282830] text-[#9A948A]'
                    }`}
                  >
                    GST Tax Invoice
                  </button>
                  <button
                    type="button"
                    disabled={taxSettings?.allowNonGstSales === false}
                    onClick={() => setBillingMode('estimate_memo')}
                    className={`py-1.5 rounded-lg border font-semibold cursor-pointer disabled:opacity-40 ${
                      billingMode === 'estimate_memo'
                        ? 'bg-amber-950 border-amber-500 text-amber-200'
                        : 'bg-[#141418] border-[#282830] text-[#9A948A]'
                    }`}
                  >
                    Estimate / Non-GST
                  </button>
                </div>

                {billingMode === 'gst_invoice' ? (
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <input
                      type="text"
                      value={placeOfSupply}
                      onChange={(e) => setPlaceOfSupply(e.target.value)}
                      placeholder="Place of Supply (State)"
                      className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-[#FAF7F0] outline-none"
                    />
                    <label className="flex items-center gap-1.5 bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInterState}
                        onChange={(e) => setIsInterState(e.target.checked)}
                        className="accent-[#D4AF37]"
                      />
                      <span>Inter-State (IGST)</span>
                    </label>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={taxExemptionReason}
                    onChange={(e) => setTaxExemptionReason(e.target.value)}
                    placeholder="Reason for Non-GST estimate memo"
                    className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-[#FAF7F0] outline-none"
                  />
                )}
              </div>

              {/* Cart Items */}
              <div className="space-y-2 border-b border-[#282830] pb-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase text-[#D4AF37] font-bold">
                    Bill Items ({lineCalculations.length})
                  </span>
                  {activeDraftId && (
                    <span className="text-[10px] font-mono text-amber-300">Editing Draft</span>
                  )}
                </div>

                {lineCalculations.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[#8A857C] bg-[#141418] rounded-xl border border-dashed border-[#282830]">
                    Tap jewellery pieces on the left or scan a barcode to start billing.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {lineCalculations.map((row) => (
                      <div key={row.product.id} className="bg-[#141418] border border-[#282830] rounded-xl p-2.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{row.product.name}</div>
                            <div className="text-[10px] font-mono text-[#9A948A]">
                              {row.product.sku} · {row.product.purity} · HSN {row.hsnCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(row.product.id)}
                            className="text-[#8A857C] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#C8C2B8]">
                          <span>
                            Metal ₹{row.metalValue.toLocaleString('en-IN')} · Mk ₹{row.makingCharges.toLocaleString('en-IN')}
                            {row.wastageValue > 0 ? ` · Wst ₹${row.wastageValue.toLocaleString('en-IN')}` : ''}
                            {row.stoneCharges > 0 ? ` · Stn ₹${row.stoneCharges.toLocaleString('en-IN')}` : ''}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <div className="flex items-center gap-1 bg-[#0B0B0D] rounded-lg border border-[#282830] px-1 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateCartQty(row.product.id, row.quantity - 1)}
                              className="p-0.5 hover:text-[#E6C667] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center font-mono text-xs">{row.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(row.product.id, row.quantity + 1)}
                              disabled={row.quantity >= row.product.stockCount}
                              className="p-0.5 hover:text-[#E6C667] disabled:opacity-30 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="font-mono font-bold text-xs text-[#E6C667] tabular-nums">
                            ₹{row.totalAmount.toLocaleString('en-IN')}
                            <span className="text-[10px] text-[#9A948A] font-normal ml-1">
                              ({row.gstPercent}% GST)
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Discount, Other Charges & Exchange */}
              <div className="space-y-2 border-b border-[#282830] pb-3.5 text-[11px]">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[#9A948A] block mb-1">
                      Discount (₹){!isOwnerOrManager ? ' ≤10%' : ''}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 font-mono text-[#FAF7F0]"
                    />
                  </div>
                  <div>
                    <label className="text-[#9A948A] block mb-1">Other Charges (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={otherCharges}
                      onChange={(e) => setOtherCharges(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 font-mono text-[#FAF7F0]"
                    />
                  </div>
                  <div>
                    <label className="text-[#9A948A] block mb-1">Charge Label</label>
                    <input
                      type="text"
                      value={otherChargesLabel}
                      onChange={(e) => setOtherChargesLabel(e.target.value)}
                      placeholder="Certification"
                      className="w-full bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 text-[#FAF7F0]"
                    />
                  </div>
                </div>

                {/* Old Gold Exchange toggle */}
                <label className="flex items-center justify-between bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-2 cursor-pointer">
                  <span className="flex items-center gap-1.5 text-[#E6C667] font-semibold">
                    <Repeat className="w-3.5 h-3.5" />
                    Include Old Gold Exchange
                  </span>
                  <input
                    type="checkbox"
                    checked={enableExchange}
                    onChange={(e) => setEnableExchange(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                </label>

                {enableExchange && (
                  <div className="bg-[#141418] border border-[#D4AF37]/30 rounded-xl p-2.5 space-y-2">
                    <input
                      type="text"
                      value={exchangeDesc}
                      onChange={(e) => setExchangeDesc(e.target.value)}
                      placeholder="Old item description (e.g. 22K broken chain)"
                      className="w-full bg-[#0B0B0D] border border-[#282830] rounded px-2 py-1 text-[#FAF7F0]"
                    />
                    <div className="grid grid-cols-4 gap-1.5">
                      <div>
                        <label className="text-[9px] text-[#9A948A]">Gross g</label>
                        <input
                          type="number"
                          step="0.01"
                          value={oldGrossWt}
                          onChange={(e) => setOldGrossWt(Number(e.target.value) || 0)}
                          className="w-full bg-[#0B0B0D] border border-[#282830] rounded px-1.5 py-1 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-[#9A948A]">Stone g</label>
                        <input
                          type="number"
                          step="0.01"
                          value={oldStoneWt}
                          onChange={(e) => setOldStoneWt(Number(e.target.value) || 0)}
                          className="w-full bg-[#0B0B0D] border border-[#282830] rounded px-1.5 py-1 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-[#9A948A]">Purity %</label>
                        <input
                          type="number"
                          step="0.1"
                          value={oldPurityPct}
                          onChange={(e) => setOldPurityPct(Number(e.target.value) || 0)}
                          className="w-full bg-[#0B0B0D] border border-[#282830] rounded px-1.5 py-1 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-[#9A948A]">Melt %</label>
                        <input
                          type="number"
                          step="0.1"
                          value={oldMeltLossPct}
                          onChange={(e) => setOldMeltLossPct(Number(e.target.value) || 0)}
                          className="w-full bg-[#0B0B0D] border border-[#282830] rounded px-1.5 py-1 font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-[#C8C2B8]">
                        Calc: ₹{exchangeCalc.calculatedValue.toLocaleString('en-IN')}
                      </span>
                      <input
                        type="number"
                        value={oldOverrideVal}
                        onChange={(e) => setOldOverrideVal(e.target.value)}
                        placeholder="Override ₹"
                        className="w-24 bg-[#0B0B0D] border border-[#282830] rounded px-1.5 py-1 text-right text-[#E6C667]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Totals Summary */}
              <div className="bg-[#141418] border border-[#282830] rounded-xl p-3 space-y-1 text-xs font-mono">
                <div className="flex justify-between text-[#C8C2B8]">
                  <span>Metal Subtotal</span>
                  <span>₹{subtotalMetal.toLocaleString('en-IN')}</span>
                </div>
                {wastageTotal > 0 && (
                  <div className="flex justify-between text-[#C8C2B8]">
                    <span>Wastage</span>
                    <span>₹{wastageTotal.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#C8C2B8]">
                  <span>Making Charges</span>
                  <span>₹{makingTotal.toLocaleString('en-IN')}</span>
                </div>
                {stoneTotal > 0 && (
                  <div className="flex justify-between text-[#C8C2B8]">
                    <span>Stone Value</span>
                    <span>₹{stoneTotal.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {Number(otherCharges) > 0 && (
                  <div className="flex justify-between text-[#C8C2B8]">
                    <span>{otherChargesLabel || 'Other Charges'}</span>
                    <span>₹{Math.round(Number(otherCharges)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {effectiveDiscount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount</span>
                    <span>- ₹{Math.round(effectiveDiscount).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {isTaxInvoice &&
                  (isInterState ? (
                    <div className="flex justify-between text-[#C8C2B8]">
                      <span>IGST</span>
                      <span>₹{gstSplit.igst.toLocaleString('en-IN')}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-[#C8C2B8]">
                        <span>CGST</span>
                        <span>₹{gstSplit.cgst.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-[#C8C2B8]">
                        <span>SGST</span>
                        <span>₹{gstSplit.sgst.toLocaleString('en-IN')}</span>
                      </div>
                    </>
                  ))}
                {exchangeDeduction > 0 && (
                  <div className="flex justify-between text-amber-300">
                    <span>Old Gold Less</span>
                    <span>- ₹{Math.round(exchangeDeduction).toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 mt-1 border-t border-[#282830] text-sm font-bold text-[#E6C667]">
                  <span>GRAND TOTAL</span>
                  <span>₹{grandTotal.toLocaleString('en-IN')}</span>
                </div>
                {panRequired && (
                  <div className="text-[10px] text-amber-300 flex items-center gap-1 pt-1">
                    <ShieldCheck className="w-3 h-3" />
                    PAN mandatory for bills ≥ ₹2,00,000
                  </div>
                )}
              </div>

              {/* Split Payments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase text-[#D4AF37] font-bold">
                    Payments (Split Supported)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPayments([
                          {
                            id: payments[0]?.id || 'p_1',
                            method: payments[0]?.method || 'upi',
                            amount: grandTotal,
                            referenceNumber: payments[0]?.referenceNumber || '',
                          },
                        ])
                      }
                      className="text-[10px] font-mono text-emerald-400 hover:underline cursor-pointer"
                    >
                      Fill Exact
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPayments((prev) => [
                          ...prev,
                          { id: `p_${Date.now()}`, method: 'cash', amount: 0, referenceNumber: '' },
                        ])
                      }
                      className="text-[10px] font-mono text-[#E6C667] hover:underline cursor-pointer"
                    >
                      + Split Row
                    </button>
                  </div>
                </div>

                {payments.map((row) => (
                  <div key={row.id} className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                    <select
                      value={row.method}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x) =>
                            x.id === row.id ? { ...x, method: e.target.value as PaymentMethodType } : x
                          )
                        )
                      }
                      className="col-span-4 bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 text-[#FAF7F0]"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="credit">Store Credit</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={row.amount}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, amount: Number(e.target.value) || 0 } : x))
                        )
                      }
                      placeholder="Amount"
                      className="col-span-3 bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 font-mono text-[#FAF7F0]"
                    />
                    <input
                      type="text"
                      value={row.referenceNumber || ''}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, referenceNumber: e.target.value } : x))
                        )
                      }
                      placeholder="Ref / UTR"
                      className="col-span-4 bg-[#141418] border border-[#282830] rounded-lg px-2 py-1.5 font-mono text-[#FAF7F0]"
                    />
                    <button
                      type="button"
                      disabled={payments.length === 1}
                      onClick={() => setPayments((prev) => prev.filter((x) => x.id !== row.id))}
                      className="col-span-1 flex justify-center text-[#8A857C] hover:text-rose-400 disabled:opacity-20 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between text-[11px] font-mono bg-[#141418] px-3 py-1.5 rounded-lg border border-[#282830]">
                  <span className="text-emerald-400">Paid: ₹{totalPaid.toLocaleString('en-IN')}</span>
                  <span className={balanceDue > 0 ? 'text-amber-300 font-bold' : 'text-[#9A948A]'}>
                    Due: ₹{balanceDue.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[10px] text-[#9A948A]">
                  Showroom bookkeeping record only — no external payment gateway is connected.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingDraft || cart.length === 0}
                  onClick={handleSaveDraft}
                  className="py-2.5 rounded-xl bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#E6C667] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <FileText className="w-4 h-4" />
                  {savingDraft ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={savingBill || cart.length === 0}
                  onClick={handleFinalizeSale}
                  className="py-2.5 rounded-xl sonar-btn-gold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <IndianRupee className="w-4 h-4" />
                  {savingBill ? 'Finalizing...' : 'Generate Bill'}
                </button>
              </div>

              <div className="pt-1 flex justify-center">
                <SonarPoweredBadge tone="dark" compact />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      {showScanner && (
        <BarcodeScannerModal
          shopId={shopId}
          onProductFound={(prod) => {
            addToCart(prod);
            setShowScanner(false);
            setBanner({ type: 'success', msg: `Added ${prod.name} (${prod.sku}) to bill.` });
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Quick Add Customer Modal */}
      {showQuickCust && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl max-w-md w-full p-5 text-[#FAF7F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#282830] pb-3">
              <h3 className="font-display text-base font-bold text-[#E6C667]">Quick Add Customer</h3>
              <button type="button" onClick={() => setShowQuickCust(false)} className="text-[#9A948A] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateCustomer} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="Customer Full Name *"
                className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-[#FAF7F0]"
              />
              <input
                type="text"
                required
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder="Mobile Number *"
                className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 font-mono text-[#FAF7F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={newCustPan}
                  onChange={(e) => setNewCustPan(e.target.value.toUpperCase())}
                  placeholder="PAN (optional)"
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 font-mono text-[#FAF7F0]"
                />
                <input
                  type="text"
                  maxLength={15}
                  value={newCustGstin}
                  onChange={(e) => setNewCustGstin(e.target.value.toUpperCase())}
                  placeholder="GSTIN (optional)"
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 font-mono text-[#FAF7F0]"
                />
              </div>
              <input
                type="text"
                value={newCustCity}
                onChange={(e) => setNewCustCity(e.target.value)}
                placeholder="City (optional)"
                className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-[#FAF7F0]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuickCust(false)}
                  className="px-4 py-2 rounded-lg bg-[#17171C] text-[#C8C2B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCust}
                  className="px-4 py-2 rounded-lg sonar-btn-gold cursor-pointer disabled:opacity-50"
                >
                  {savingCust ? 'Saving...' : 'Save & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal after checkout */}
      {completedSale && (
        <InvoiceModal
          sale={completedSale}
          shop={shopInfo}
          shopId={shopId}
          invoiceTerms={taxSettings?.invoiceTerms}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
};
