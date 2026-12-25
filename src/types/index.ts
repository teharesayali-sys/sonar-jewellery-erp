export type UserRole =
  | 'platform_admin'
  | 'super_admin'
  | 'owner'
  | 'manager'
  | 'salesperson'
  | 'inventory_staff'
  | 'accountant'
  | 'ca'
  | 'karigar'
  | 'customer';

export interface User {
  id: string;
  uid?: string | null;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  orgId: string;
  branchId: string;
  avatarUrl?: string;
  mfaEnabled?: boolean;
  mustChangePassword?: boolean;
}

export interface ShopTaxSettings {
  isGstRegistered: boolean;
  gstin?: string;
  pan?: string;
  defaultGstPercent: number; // e.g. 3% for jewellery
  categoryGstRules?: Record<string, number>;
  pricingType: 'tax_inclusive' | 'tax_exclusive';
  allowNonGstSales: boolean;
  interStateIgst?: boolean;
  taxNotes?: string;
}

export interface StorefrontSettings {
  storeName: string;
  tagline: string;
  phone: string;
  address: string;
  openingHours: string;
  isEnabled: boolean;
  allowOnlineBookings: boolean;
  reservationDurationHours: number; // e.g. 48 hours hold
  bookingNotice: string;
  showLivePrice?: boolean;
  allowAppointments?: boolean;
  showWeightBreakdown?: boolean;
  enableBudgetOptimizer?: boolean;
  pickupPolicyNotice?: string;
}

export interface Category {
  id: string;
  orgId: string;
  name: string;
  slug: string;
  icon?: string;
  displayOrder: number;
  showOnline: boolean;
  isActive: boolean;
  subcategories: Subcategory[];
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  showOnline: boolean;
  isActive: boolean;
}

export interface KarigarProfile {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  specialization: string[]; // e.g. ['Gold Chains', 'Bridal Jewellery', 'Stone Setting', 'Repairs']
  workTypes: string[];
  experienceYears: number;
  currentWorkload: number; // number of pending jobs
  isActive: boolean;
  notes?: string;
}

export type BookingStatus =
  | 'requested'
  | 'accepted'
  | 'reserved'
  | 'customer_visiting'
  | 'purchased'
  | 'cancelled'
  | 'expired';

export interface CustomerBooking {
  id: string;
  orgId: string;
  branchId: string;
  bookingNumber: string;
  productId: string;
  productName: string;
  productSku: string;
  productImageUrl?: string;
  productPrice: number;
  productPurity?: string;
  productWeight?: number;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  visitDate: string;
  visitTimeSlot: string;
  status: BookingStatus;
  notes?: string;
  createdAt: string;
  expiresAt?: string;
  convertedSaleId?: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  gstin: string;
  pan: string;
  currency: string;
  plan: 'starter' | 'growth' | 'pro' | 'enterprise';
  createdAt: string;
}

export interface Branch {
  id: string;
  orgId: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  isMain: boolean;
}

export type MetalCategory =
  | 'gold'
  | 'silver'
  | 'platinum'
  | 'diamond'
  | 'gemstone'
  | 'one_gram'
  | 'imitation'
  | 'coins'
  | 'other'
  | 'bridal'
  | 'accessories';

export type JewellerySubcategory =
  | 'necklace'
  | 'choker'
  | 'bangle'
  | 'bracelet'
  | 'ring'
  | 'earrings'
  | 'jhumka'
  | 'chain'
  | 'pendant'
  | 'mangalsutra'
  | 'nosepin'
  | 'anklet'
  | 'coin'
  | 'waistband'
  | 'custom';

export type GoldPurity = '24K' | '22K' | '20K' | '18K' | '14K';
export type SilverPurity = '999' | '925' | '800';
export type PlatinumPurity = '950' | '900';

export interface MetalRates {
  id?: string;
  shopId?: string;
  orgId?: string;
  date?: string;
  gold24k: number; // per gram in INR
  gold22k: number;
  gold18k: number;
  gold14k: number;
  silver999: number;
  silver925: number;
  platinum950: number;
  updatedAt: string;
  updatedBy: string;
}

export interface DiamondDetails {
  carat: number;
  cut: 'Round' | 'Princess' | 'Emerald' | 'Oval' | 'Marquise' | 'Cushion' | 'Pear';
  color: 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  clarity: 'FL' | 'IF' | 'VVS1' | 'VVS2' | 'VS1' | 'VS2' | 'SI1' | 'SI2';
  pieces: number;
  certificateLab?: 'IGI' | 'GIA' | 'SGL' | 'In-House';
  certificateNumber?: string;
  estimatedValue: number;
}

export interface GemstoneDetails {
  type: 'Ruby' | 'Emerald' | 'Sapphire' | 'Pearl' | 'Navratna' | 'Semi-Precious';
  weightCarat: number;
  color: string;
  pieces: number;
  treatment?: string;
  certificateNumber?: string;
  estimatedValue: number;
}

export type InventoryStatus =
  | 'available'
  | 'reserved'
  | 'sold'
  | 'under_repair'
  | 'under_manufacturing'
  | 'with_karigar'
  | 'in_transit'
  | 'in_workshop'
  | 'damaged'
  | 'exchanged'
  | 'archived';

export type InventoryLocation =
  | 'main_counter'
  | 'display_window'
  | 'safe_locker'
  | 'workshop'
  | 'karigar'
  | 'repair_section'
  | 'branch_transfer';

export type StockMovementType =
  | 'initial'
  | 'stock_in'
  | 'stock_out'
  | 'adjustment'
  | 'transfer'
  | 'sale'
  | 'return'
  | 'archive'
  | 'restore'
  | 'import';

export interface Product {
  id: string;
  orgId?: string;
  shopId?: string;
  branchId: string;
  sku: string;
  barcode: string;
  huid?: string; // BIS Hallmark Unique Identification
  hsnCode?: string;
  name: string;
  category: MetalCategory | string;
  subcategory: JewellerySubcategory | string;
  collection?: 'Bridal' | 'Heritage' | 'Daily Wear' | 'Festive' | 'Solitaire' | 'Temple' | 'Modern Minimal' | string;
  description: string;
  imageUrl: string;
  galleryImages?: string[];
  
  // Weights (grams)
  grossWeight: number;
  stoneWeight: number;
  netWeight: number; // gross - stone
  
  // Purity details
  metalType: MetalCategory | string;
  purity: string; // e.g., '22K', '925', '18K'
  fineWeight: number; // netWeight * purityPercentage
  
  // Making charges & pricing structure
  makingChargeType: 'per_gram' | 'percentage' | 'fixed';
  makingChargeValue: number;
  wastagePercent: number;
  stoneCharges: number;
  stoneDetails?: string;
  purchaseCost: number;
  sellingPrice: number; // calculated from metal rate + making + stones + GST

  // Tax configuration per product
  taxApplicable?: boolean; // defaults to true
  taxRate?: number; // defaults to 3%
  
  // Online Store Visibility Controls
  showOnline?: boolean;
  allowBooking?: boolean;
  isFeatured?: boolean;
  showPriceOnline?: boolean;
  showWeightOnline?: boolean;
  
  // Diamond / Stone specifics if applicable
  diamonds?: DiamondDetails[];
  gemstones?: GemstoneDetails[];
  
  // Stock tracking
  status: InventoryStatus;
  location: InventoryLocation;
  stockCount: number; // 1 for unique hallmarked jewellery, N for 1-gram/imitation/coins
  lowStockThreshold?: number;
  supplierId?: string | null;
  karigarId?: string | null;
  internalNotes?: string;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
  lastMovedAt: string;
}

export interface InventoryMovement {
  id: string;
  orgId?: string;
  shopId?: string;
  productId: string;
  productName: string;
  sku: string;
  movementType?: StockMovementType | string;
  quantity?: number;
  previousStock?: number;
  newStock?: number;
  fromLocation: InventoryLocation | string;
  toLocation: InventoryLocation | string;
  fromStatus: InventoryStatus | string;
  toStatus: InventoryStatus | string;
  reason: string;
  performedBy: string;
  performedByUserId?: string;
  referenceId?: string;
  timestamp: string;
  notes?: string;
}

export interface Customer {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  pincode?: string;
  panNumber?: string; // required for transactions > 2 Lakhs
  gstin?: string;
  budgetRange?: string;
  preferredCategory?: MetalCategory;
  totalPurchases: number;
  orderCount: number;
  loyaltyPoints: number;
  storeCreditBalance?: number;
  lastPurchaseDate?: string;
  notes?: string;
  createdAt: string;
}

export interface OldGoldExchange {
  id: string;
  saleId?: string;
  customerId: string;
  customerName: string;
  date: string;
  itemDescription: string;
  grossWeight: number;
  stoneDeductionWeight: number;
  netWeight: number;
  testedPurity: string; // e.g. 88% (21.1K) or 91.6% (22K)
  fineMetalWeight: number;
  currentRatePerGram: number;
  meltingLossPercent: number;
  calculatedValue: number;
  approvedValue: number;
  status: 'estimate' | 'tested' | 'approved' | 'settled';
  testedBy: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  category: MetalCategory | string;
  hsnCode?: string;
  purity: string;
  grossWeight: number;
  stoneWeight?: number;
  netWeight: number;
  quantity?: number;
  metalRate: number;
  metalValue: number;
  wastagePercent?: number;
  wastageValue?: number;
  makingCharges: number;
  stoneCharges: number;
  discountAllocated?: number;
  taxableAmount: number;
  gstPercent: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  gstAmount: number;
  totalAmount: number;
  huid?: string;
}

export type PaymentMethodType = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit' | 'exchange_adjustment';

export interface PaymentRecord {
  id: string;
  method: PaymentMethodType;
  amount: number;
  referenceNumber?: string;
  date: string;
}

export interface Sale {
  id: string;
  orgId?: string;
  shopId?: string;
  branchId: string;
  invoiceNumber: string;
  date: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerPan?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  isInterState?: boolean;
  idempotencyKey?: string;
  items: SaleItem[];
  subtotal: number;
  wastageTotal?: number;
  makingChargesTotal: number;
  stoneChargesTotal?: number;
  otherCharges?: number;
  otherChargesLabel?: string;
  discountAmount: number;
  isTaxApplicable?: boolean;
  taxExemptionReason?: string;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  gstTotal: number;
  exchangeValueDeduction: number;
  exchangeDetails?: OldGoldExchange[];
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  saleStatus?: 'completed' | 'partially_returned' | 'cancelled' | 'returned';
  payments: PaymentRecord[];
  salespersonId: string;
  salespersonName: string;
  bookingId?: string | null;
  draftId?: string | null;
  creditNoteNumber?: string;
  cancelledAt?: string | null;
  cancelReason?: string;
  notes?: string;
}

export interface CategoryBillingFormula {
  makingChargeType?: 'per_gram' | 'percentage' | 'fixed';
  makingChargeValue?: number;
  wastagePercent?: number;
  hsnCode?: string;
}

export interface DraftBill {
  id: string;
  shopId: string;
  branchId: string;
  draftNumber: string;
  customerId?: string | null;
  customerName: string;
  customerPhone: string;
  customerPan: string;
  customerGstin: string;
  billingMode: 'gst_invoice' | 'estimate_memo';
  isInterState: boolean;
  placeOfSupply: string;
  taxExemptionReason: string;
  items: Array<{ productId: string; quantity: number }>;
  discountAmount: number;
  otherCharges: number;
  otherChargesLabel: string;
  exchangeData?: any;
  notes: string;
  status: 'draft' | 'finalized';
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaleReturnRecord {
  id: string;
  shopId: string;
  saleId: string;
  invoiceNumber?: string;
  customerName?: string;
  creditNoteNumber: string;
  returnType: 'cancellation' | 'return';
  status: 'approved' | 'pending' | 'rejected';
  refundMethod: string;
  refundAmount: number;
  gstReversed: number;
  cgstReversed: number;
  sgstReversed: number;
  igstReversed: number;
  restockApproved: boolean;
  returnedItems: Array<{
    productId: string;
    sku: string;
    productName: string;
    quantity: number;
    taxableAmount: number;
    gstAmount: number;
    refundAmount: number;
    restocked?: boolean;
  }>;
  restockedItems: Array<{ productId: string; sku: string; quantity: number }>;
  reason: string;
  processedByUserId: string;
  processedByName: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string | null;
  createdAt: string;
}

export interface PurchaseItem {
  category: MetalCategory;
  description: string;
  purity: string;
  grossWeight: number;
  netWeight: number;
  fineWeight: number;
  ratePerGram: number;
  stoneValue: number;
  makingCharges: number;
  totalCost: number;
}

export interface Purchase {
  id: string;
  orgId: string;
  branchId: string;
  billNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  notes?: string;
}

export interface Supplier {
  id: string;
  orgId: string;
  name: string;
  companyName: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  categoriesSupplied: MetalCategory[];
  totalPurchased: number;
  outstandingBalance: number;
  createdAt: string;
}

export type KarigarJobStatus =
  | 'assigned'
  | 'material_issued'
  | 'message_sent'
  | 'message_ready'
  | 'work_received'
  | 'in_progress'
  | 'in_production'
  | 'ready'
  | 'qc_check'
  | 'checked'
  | 'returned_to_shop'
  | 'returned'
  | 'completed'
  | 'delivered';

export interface KarigarJob {
  id: string;
  orgId: string;
  branchId: string;
  jobOrderNumber: string;
  karigarId?: string;
  karigarName: string;
  karigarPhone: string;
  customerName?: string;
  designName: string;
  category: MetalCategory | string;
  purity: string;
  description: string;
  referenceImageUrl?: string;
  
  // Metal accounting
  issuedMetalWeight: number; // gold/silver issued in grams
  expectedFinishedWeight: number;
  actualFinishedWeight?: number;
  wastageAllowedPercent: number; // e.g., 2%
  scrapReturnedWeight?: number;
  weightVariance?: number; // actual - (issued - expectedWastage)
  hasAnomaly: boolean;
  anomalyNotes?: string;
  
  labourCharges: number;
  dueDate: string;
  status: KarigarJobStatus;
  startedAt: string;
  completedAt?: string;
}

export type RepairStatus =
  | 'received'
  | 'inspection'
  | 'estimate'
  | 'approved'
  | 'repairing'
  | 'qc'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export interface RepairJob {
  id: string;
  orgId: string;
  branchId: string;
  repairNumber: string;
  customerName: string;
  customerPhone: string;
  itemDescription: string;
  category: MetalCategory;
  issueDescription: string;
  grossWeight: number;
  estimatedCost: number;
  actualCost: number;
  assignedTo?: string;
  status: RepairStatus;
  receivedDate: string;
  expectedDeliveryDate: string;
  actualDeliveryDate?: string;
  notes?: string;
}

export interface Appointment {
  id: string;
  orgId: string;
  branchId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  type: 'bridal_consultation' | 'custom_jewellery' | 'exchange_evaluation' | 'repair_service' | 'general_viewing';
  date: string;
  timeSlot: string;
  status: 'confirmed' | 'pending' | 'completed' | 'cancelled';
  notes?: string;
  assignedStaff?: string;
}

export interface Expense {
  id: string;
  orgId: string;
  branchId: string;
  date: string;
  category: 'rent' | 'salaries' | 'electricity' | 'marketing' | 'packaging' | 'karigar_labour' | 'tools' | 'misc';
  title: string;
  amount: number;
  paymentMode: 'cash' | 'upi' | 'bank_transfer';
  paidTo: string;
  receiptNumber?: string;
}

export interface DigitalPassport {
  jewelleryId: string; // Unique Passport ID, e.g. JID-2026-GLD-8821
  productId: string;
  productName: string;
  category: MetalCategory;
  purity: string;
  grossWeight: number;
  netWeight: number;
  huid: string;
  hallmarkCenter: string;
  diamondCarat?: number;
  certificateLab?: string;
  certificateNumber?: string;
  purchaseDate: string;
  invoiceNumber: string;
  storeName: string;
  warrantyValidUntil: string;
  serviceHistory: Array<{
    date: string;
    type: string;
    notes: string;
  }>;
}

export interface AuditLog {
  id: string;
  orgId: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  entityType: 'product' | 'sale' | 'purchase' | 'inventory' | 'exchange' | 'karigar' | 'rate' | 'customer';
  entityId: string;
  previousValue?: string;
  newValue?: string;
  ipAddress?: string;
  details: string;
}

export interface AIBusinessInsight {
  id: string;
  type: 'rule_based' | 'statistical' | 'predictive_ml' | 'ai_explanation';
  category: 'inventory' | 'sales' | 'customer' | 'karigar' | 'cashflow';
  title: string;
  summary: string;
  evidence: string;
  recommendation: string;
  confidence: 'High (Direct DB Fact)' | 'Medium (Statistical Trend)' | 'Preliminary (Rule-Based)';
  metricValue?: string;
  createdAt: string;
}
