export interface MetalRatesLike {
  gold24k: number;
  gold22k: number;
  gold18k: number;
  gold14k: number;
  silver999: number;
  silver925: number;
  platinum950: number;
}

export interface CategoryBillingFormulaLike {
  makingChargeType?: 'per_gram' | 'percentage' | 'fixed' | 'flat' | string;
  makingChargeValue?: number;
  wastagePercent?: number;
  hsnCode?: string;
}

export interface ShopTaxSettingsLike {
  isGstRegistered?: boolean;
  defaultGstPercent?: number;
  categoryGstRules?: Record<string, number>;
  billingFormulas?: Record<string, CategoryBillingFormulaLike>;
  invoiceTerms?: string;
  invoicePrefix?: string;
  pricingType?: 'tax_inclusive' | 'tax_exclusive' | string;
  allowNonGstSales?: boolean;
  interStateIgst?: boolean;
}

export function splitGstAmount(gstAmount: number, isInterState = false): {
  cgst: number;
  sgst: number;
  igst: number;
} {
  const amt = Math.max(0, Math.round(gstAmount || 0));
  if (isInterState) {
    return { cgst: 0, sgst: 0, igst: amt };
  }
  const cgst = Math.round(amt / 2);
  return { cgst, sgst: amt - cgst, igst: 0 };
}

export function getPurityFactor(purity: string, metalType?: string): number {
  const p = (purity || '').toUpperCase().trim();
  const m = (metalType || '').toLowerCase().trim();

  if (p.includes('24K') || p === '24') return 0.999;
  if (p.includes('22K') || p === '22') return 0.916;
  if (p.includes('20K') || p === '20') return 0.833;
  if (p.includes('18K') || p === '18') return 0.75;
  if (p.includes('14K') || p === '14') return 0.585;
  if (p.includes('999')) return 0.999;
  if (p.includes('950')) return 0.95;
  if (p.includes('925')) return 0.925;
  if (p.includes('900')) return 0.9;
  if (p.includes('800')) return 0.8;

  const pctMatch = p.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const val = Number(pctMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      return Number((val / 100).toFixed(4));
    }
  }

  if (m === 'silver') return 0.925;
  if (m === 'platinum') return 0.95;
  if (m === 'diamond') return 0.75;
  if (m === 'one_gram' || m === 'imitation' || m === 'accessories' || m === 'other') return 0;
  return 0.916;
}

export function computeFineWeight(netWeight: number, purity: string, metalType?: string): number {
  const nw = Math.max(0, Number(netWeight) || 0);
  const factor = getPurityFactor(purity, metalType);
  return Number((nw * factor).toFixed(3));
}

export function getMetalRateForItem(
  category: string,
  purity: string,
  rates: MetalRatesLike,
  metalType?: string
): number {
  const cat = (metalType || category || '').toLowerCase().trim();
  const p = (purity || '').toUpperCase().trim();

  if (cat === 'one_gram' || cat === 'imitation' || cat === 'accessories' || cat === 'other') {
    return 0;
  }

  if (cat === 'platinum' || p.includes('950') || p.includes('900')) {
    if (p.includes('900')) return Math.round((rates.platinum950 || 3150) * (0.9 / 0.95));
    return Number(rates.platinum950) || 0;
  }

  if (cat === 'silver' || ((p.includes('999') || p.includes('925') || p.includes('800')) && !p.includes('24'))) {
    if (p.includes('999')) return Number(rates.silver999) || 0;
    if (p.includes('800')) return Math.round((Number(rates.silver999) || 0) * 0.8);
    return Number(rates.silver925) || 0;
  }

  // Gold, Bridal, Coins, Diamond mountings, Gemstone settings
  if (p.includes('24')) return Number(rates.gold24k) || 0;
  if (p.includes('22')) return Number(rates.gold22k) || 0;
  if (p.includes('20')) return Math.round((Number(rates.gold24k) || 0) * 0.8333);
  if (p.includes('18')) return Number(rates.gold18k) || 0;
  if (p.includes('14')) return Number(rates.gold14k) || 0;

  if (cat === 'diamond') return Number(rates.gold18k) || 0;
  if (cat === 'gold' || cat === 'bridal' || cat === 'coins' || cat === 'gemstone') {
    return Number(rates.gold22k) || 0;
  }

  return 0;
}

export function getDefaultHsnCode(category: string): string {
  const cat = (category || '').toLowerCase();
  if (cat === 'silver') return '7114';
  if (cat === 'coins') return '7118';
  if (cat === 'imitation' || cat === 'one_gram' || cat === 'accessories') return '7117';
  return '7113';
}

export function resolveGstPercent(params: {
  category: string;
  productTaxRate?: number | null;
  productTaxApplicable?: boolean | null;
  taxSettings?: ShopTaxSettingsLike | null;
  isTaxInvoice?: boolean;
}): number {
  const { category, productTaxRate, productTaxApplicable, taxSettings, isTaxInvoice = true } = params;
  if (!isTaxInvoice) return 0;
  if (taxSettings && taxSettings.isGstRegistered === false) return 0;
  if (productTaxApplicable === false) return 0;

  const catKey = (category || '').toLowerCase().trim();
  const categoryOverride = taxSettings?.categoryGstRules?.[catKey];
  if (typeof categoryOverride === 'number' && Number.isFinite(categoryOverride) && categoryOverride >= 0) {
    return categoryOverride;
  }

  if (typeof productTaxRate === 'number' && Number.isFinite(productTaxRate) && productTaxRate >= 0) {
    return productTaxRate;
  }

  if (typeof taxSettings?.defaultGstPercent === 'number' && Number.isFinite(taxSettings.defaultGstPercent)) {
    return Math.max(0, taxSettings.defaultGstPercent);
  }

  return 3;
}

export function calculateProductPrice(
  netWeight: number,
  category: string,
  purity: string,
  makingChargeType: 'per_gram' | 'percentage' | 'fixed' | 'flat' | string,
  makingChargeValue: number,
  wastagePercent: number,
  stoneCharges: number,
  rates: MetalRatesLike,
  options?: {
    metalType?: string;
    taxApplicable?: boolean;
    taxRate?: number;
    taxSettings?: ShopTaxSettingsLike | null;
    isTaxInvoice?: boolean;
  }
): {
  metalRate: number;
  metalValue: number;
  wastageValue: number;
  makingCharges: number;
  stoneCharges: number;
  taxableAmount: number;
  gstPercent: number;
  gstAmount: number;
  totalSellingPrice: number;
} {
  const nw = Math.max(0, Number(netWeight) || 0);
  const formula = options?.taxSettings?.billingFormulas?.[(category || '').toLowerCase().trim()];
  const effectiveMcType =
    mcValOrType(makingChargeValue, makingChargeType, formula?.makingChargeType);
  const mcVal = Math.max(0, Number(makingChargeValue) || Number(formula?.makingChargeValue) || 0);
  const wastePct = Math.max(0, Number(wastagePercent) || Number(formula?.wastagePercent) || 0);
  const stones = Math.max(0, Number(stoneCharges) || 0);

  const rate = getMetalRateForItem(category, purity, rates, options?.metalType);
  const baseMetalValue = nw * rate;
  const wastageValue = (baseMetalValue * wastePct) / 100;
  const effectiveMetalValue = baseMetalValue + wastageValue;

  let making = 0;
  if (effectiveMcType === 'per_gram') {
    making = nw * mcVal;
  } else if (effectiveMcType === 'percentage') {
    making = (effectiveMetalValue * mcVal) / 100;
  } else {
    making = mcVal;
  }

  const taxableAmount = effectiveMetalValue + making + stones;
  const gstPercent = resolveGstPercent({
    category,
    productTaxRate: options?.taxRate,
    productTaxApplicable: options?.taxApplicable,
    taxSettings: options?.taxSettings,
    isTaxInvoice: options?.isTaxInvoice ?? true,
  });

  const gstAmount = Math.round((taxableAmount * gstPercent) / 100);
  const totalSellingPrice = Math.round(taxableAmount + gstAmount);

  return {
    metalRate: rate,
    metalValue: Math.round(baseMetalValue),
    wastageValue: Math.round(wastageValue),
    makingCharges: Math.round(making),
    stoneCharges: Math.round(stones),
    taxableAmount: Math.round(taxableAmount),
    gstPercent,
    gstAmount,
    totalSellingPrice,
  };
}

export function calculateOldGoldExchange(params: {
  grossWeight: number;
  stoneDeductionWeight: number;
  purityPercent: number;
  meltingLossPercent: number;
  gold24kRate: number;
}): {
  netWeight: number;
  fineMetalWeight: number;
  grossMetalValue: number;
  meltDeductionValue: number;
  calculatedValue: number;
} {
  const gw = Math.max(0, Number(params.grossWeight) || 0);
  const sw = Math.min(gw, Math.max(0, Number(params.stoneDeductionWeight) || 0));
  const purity = Math.min(100, Math.max(0, Number(params.purityPercent) || 0));
  const loss = Math.min(50, Math.max(0, Number(params.meltingLossPercent) || 0));
  const rate = Math.max(0, Number(params.gold24kRate) || 0);

  const netWeight = Number((gw - sw).toFixed(3));
  const fineMetalWeight = Number((netWeight * (purity / 100)).toFixed(3));
  const grossMetalValue = fineMetalWeight * rate;
  const meltDeductionValue = (grossMetalValue * loss) / 100;
  const calculatedValue = Math.max(0, Math.round(grossMetalValue - meltDeductionValue));

  return {
    netWeight,
    fineMetalWeight,
    grossMetalValue: Math.round(grossMetalValue),
    meltDeductionValue: Math.round(meltDeductionValue),
    calculatedValue,
  };
}

function mcValOrType(
  rawValue: number,
  productType: string,
  formulaType?: string
): string {
  if (Number(rawValue) > 0) return productType;
  return formulaType || productType;
}
