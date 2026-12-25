import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const shops = pgTable('shops', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  gstin: text('gstin').notNull().default(''),
  pan: text('pan').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  pincode: text('pincode').notNull().default(''),
  currency: text('currency').notNull().default('INR'),
  status: text('status').notNull().default('active'),
  plan: text('plan').notNull().default('pro'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const branches = pgTable(
  'branches',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    address: text('address').notNull().default(''),
    city: text('city').notNull().default(''),
    state: text('state').notNull().default(''),
    pincode: text('pincode').notNull().default(''),
    phone: text('phone').notNull().default(''),
    isMain: boolean('is_main').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('branches_shop_idx').on(table.shopId)]
);

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    uid: text('uid').unique(),
    shopId: text('shop_id').notNull(),
    branchId: text('branch_id').notNull().default(''),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull().default(''),
    passwordHash: text('password_hash').notNull().default(''),
    salt: text('salt').notNull().default(''),
    hashAlgorithm: text('hash_algorithm').notNull().default('pbkdf2_sha512_210k'),
    role: text('role').notNull(),
    status: text('status').notNull().default('active'),
    mfaEnabled: boolean('mfa_enabled').notNull().default(false),
    mfaSecretEnc: text('mfa_secret_enc'),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until'),
    tokenVersion: integer('token_version').notNull().default(1),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_shop_role_idx').on(table.shopId, table.role)]
);

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shopId: text('shop_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenVersion: integer('token_version').notNull().default(1),
    mfaVerified: boolean('mfa_verified').notNull().default(false),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expires_idx').on(table.expiresAt),
  ]
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    requestedIp: text('requested_ip').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('password_resets_user_idx').on(table.userId)]
);

export const shopSupportGrants = pgTable(
  'shop_support_grants',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    grantedByUserId: text('granted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    adminUserId: text('admin_user_id'),
    reason: text('reason').notNull(),
    ticketRef: text('ticket_ref').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('support_grants_shop_exp_idx').on(table.shopId, table.expiresAt)]
);

export const categories = pgTable(
  'categories',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    icon: text('icon').notNull().default('gem'),
    displayOrder: integer('display_order').notNull().default(0),
    showOnline: boolean('show_online').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    gstPercent: doublePrecision('gst_percent').notNull().default(3),
    hsnCode: text('hsn_code').notNull().default('7113'),
    subcategories: jsonb('subcategories').notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('categories_shop_slug_idx').on(table.shopId, table.slug)]
);

export const metalRates = pgTable('metal_rates', {
  shopId: text('shop_id')
    .primaryKey()
    .references(() => shops.id, { onDelete: 'cascade' }),
  gold24k: doublePrecision('gold_24k').notNull(),
  gold22k: doublePrecision('gold_22k').notNull(),
  gold18k: doublePrecision('gold_18k').notNull(),
  gold14k: doublePrecision('gold_14k').notNull(),
  silver999: doublePrecision('silver_999').notNull(),
  silver925: doublePrecision('silver_925').notNull(),
  platinum950: doublePrecision('platinum_950').notNull(),
  updatedBy: text('updated_by').notNull().default('System'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const metalRateHistory = pgTable(
  'metal_rate_history',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    gold24k: doublePrecision('gold_24k').notNull(),
    gold22k: doublePrecision('gold_22k').notNull(),
    gold18k: doublePrecision('gold_18k').notNull(),
    gold14k: doublePrecision('gold_14k').notNull(),
    silver999: doublePrecision('silver_999').notNull(),
    silver925: doublePrecision('silver_925').notNull(),
    platinum950: doublePrecision('platinum_950').notNull(),
    updatedBy: text('updated_by').notNull().default('Owner'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('metal_rate_history_shop_idx').on(table.shopId, table.recordedAt)]
);

export const taxSettings = pgTable('tax_settings', {
  shopId: text('shop_id')
    .primaryKey()
    .references(() => shops.id, { onDelete: 'cascade' }),
  isGstRegistered: boolean('is_gst_registered').notNull().default(true),
  gstin: text('gstin').notNull().default(''),
  pan: text('pan').notNull().default(''),
  defaultGstPercent: doublePrecision('default_gst_percent').notNull().default(3),
  categoryGstRules: jsonb('category_gst_rules').notNull().default({}),
  pricingType: text('pricing_type').notNull().default('tax_inclusive'),
  allowNonGstSales: boolean('allow_non_gst_sales').notNull().default(true),
  interStateIgst: boolean('inter_state_igst').notNull().default(false),
  billingFormulas: jsonb('billing_formulas').notNull().default({}),
  invoiceTerms: text('invoice_terms').notNull().default(''),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  taxNotes: text('tax_notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const storeSettings = pgTable('store_settings', {
  shopId: text('shop_id')
    .primaryKey()
    .references(() => shops.id, { onDelete: 'cascade' }),
  storeName: text('store_name').notNull(),
  tagline: text('tagline').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  openingHours: text('opening_hours').notNull().default(''),
  isEnabled: boolean('is_enabled').notNull().default(true),
  allowOnlineBookings: boolean('allow_online_bookings').notNull().default(true),
  reservationDurationHours: integer('reservation_duration_hours').notNull().default(48),
  bookingNotice: text('booking_notice').notNull().default(''),
  showLivePrice: boolean('show_live_price').notNull().default(true),
  allowAppointments: boolean('allow_appointments').notNull().default(true),
  showWeightBreakdown: boolean('show_weight_breakdown').notNull().default(true),
  enableBudgetOptimizer: boolean('enable_budget_optimizer').notNull().default(true),
  pickupPolicyNotice: text('pickup_policy_notice').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    sku: text('sku').notNull(),
    barcode: text('barcode').notNull().default(''),
    huid: text('huid').notNull().default(''),
    hsnCode: text('hsn_code').notNull().default('7113'),
    name: text('name').notNull(),
    category: text('category').notNull(),
    subcategory: text('subcategory').notNull().default('custom'),
    collection: text('collection').notNull().default(''),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    galleryImages: jsonb('gallery_images').notNull().default([]),
    grossWeight: doublePrecision('gross_weight').notNull().default(0),
    stoneWeight: doublePrecision('stone_weight').notNull().default(0),
    netWeight: doublePrecision('net_weight').notNull().default(0),
    metalType: text('metal_type').notNull(),
    purity: text('purity').notNull(),
    fineWeight: doublePrecision('fine_weight').notNull().default(0),
    makingChargeType: text('making_charge_type').notNull().default('per_gram'),
    makingChargeValue: doublePrecision('making_charge_value').notNull().default(0),
    wastagePercent: doublePrecision('wastage_percent').notNull().default(0),
    stoneCharges: doublePrecision('stone_charges').notNull().default(0),
    stoneDetails: text('stone_details').notNull().default(''),
    purchaseCost: doublePrecision('purchase_cost').notNull().default(0),
    sellingPrice: doublePrecision('selling_price').notNull().default(0),
    taxApplicable: boolean('tax_applicable').notNull().default(true),
    taxRate: doublePrecision('tax_rate').notNull().default(3),
    showOnline: boolean('show_online').notNull().default(true),
    allowBooking: boolean('allow_booking').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    showPriceOnline: boolean('show_price_online').notNull().default(true),
    showWeightOnline: boolean('show_weight_online').notNull().default(true),
    diamonds: jsonb('diamonds').notNull().default([]),
    gemstones: jsonb('gemstones').notNull().default([]),
    status: text('status').notNull().default('available'),
    location: text('location').notNull().default('main_counter'),
    stockCount: integer('stock_count').notNull().default(1),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(2),
    supplierId: text('supplier_id'),
    karigarId: text('karigar_id'),
    internalNotes: text('internal_notes').notNull().default(''),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    lastMovedAt: timestamp('last_moved_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('products_shop_sku_idx').on(table.shopId, table.sku),
    index('products_shop_status_idx').on(table.shopId, table.status),
    index('products_shop_online_idx').on(table.shopId, table.showOnline),
    index('products_shop_cat_idx').on(table.shopId, table.category),
    index('products_shop_barcode_idx').on(table.shopId, table.barcode),
    index('products_shop_archived_idx').on(table.shopId, table.isArchived),
  ]
);

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    movementType: text('movement_type').notNull().default('transfer'),
    quantity: integer('quantity').notNull().default(0),
    previousStock: integer('previous_stock').notNull().default(0),
    newStock: integer('new_stock').notNull().default(0),
    fromLocation: text('from_location').notNull(),
    toLocation: text('to_location').notNull(),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    reason: text('reason').notNull(),
    performedBy: text('performed_by').notNull(),
    performedByUserId: text('performed_by_user_id').notNull().default(''),
    referenceId: text('reference_id').notNull().default(''),
    notes: text('notes').notNull().default(''),
    timestamp: timestamp('timestamp').defaultNow().notNull(),
  },
  (table) => [
    index('inv_movements_shop_prod_idx').on(table.shopId, table.productId),
    index('inv_movements_shop_ts_idx').on(table.shopId, table.timestamp),
  ]
);

export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    city: text('city').notNull().default(''),
    pincode: text('pincode').notNull().default(''),
    panNumber: text('pan_number').notNull().default(''),
    gstin: text('gstin').notNull().default(''),
    budgetRange: text('budget_range').notNull().default(''),
    preferredCategory: text('preferred_category').notNull().default('gold'),
    totalPurchases: doublePrecision('total_purchases').notNull().default(0),
    orderCount: integer('order_count').notNull().default(0),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    storeCreditBalance: doublePrecision('store_credit_balance').notNull().default(0),
    lastPurchaseDate: timestamp('last_purchase_date'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('customers_shop_phone_idx').on(table.shopId, table.phone)]
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    companyName: text('company_name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    gstin: text('gstin').notNull().default(''),
    categoriesSupplied: jsonb('categories_supplied').notNull().default([]),
    totalPurchased: doublePrecision('total_purchased').notNull().default(0),
    outstandingBalance: doublePrecision('outstanding_balance').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('suppliers_shop_idx').on(table.shopId)]
);

export const purchases = pgTable(
  'purchases',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    billNumber: text('bill_number').notNull(),
    date: timestamp('date').defaultNow().notNull(),
    supplierId: text('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    supplierName: text('supplier_name').notNull(),
    items: jsonb('items').notNull().default([]),
    subtotal: doublePrecision('subtotal').notNull().default(0),
    gstAmount: doublePrecision('gst_amount').notNull().default(0),
    totalAmount: doublePrecision('total_amount').notNull(),
    amountPaid: doublePrecision('amount_paid').notNull().default(0),
    balanceDue: doublePrecision('balance_due').notNull().default(0),
    paymentStatus: text('payment_status').notNull().default('unpaid'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('purchases_shop_bill_idx').on(table.shopId, table.billNumber)]
);

export const bookings = pgTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    bookingNumber: text('booking_number').notNull().unique(),
    verificationHash: text('verification_hash').notNull().default(''),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    productSku: text('product_sku').notNull(),
    productImageUrl: text('product_image_url').notNull().default(''),
    productPrice: doublePrecision('product_price').notNull(),
    productPurity: text('product_purity').notNull().default(''),
    productWeight: doublePrecision('product_weight').notNull().default(0),
    customerId: text('customer_id'),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email').notNull().default(''),
    visitDate: text('visit_date').notNull(),
    visitTimeSlot: text('visit_time_slot').notNull(),
    status: text('status').notNull().default('requested'),
    notes: text('notes').notNull().default(''),
    convertedSaleId: text('converted_sale_id'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('bookings_shop_status_idx').on(table.shopId, table.status),
    index('bookings_shop_phone_idx').on(table.shopId, table.customerPhone),
  ]
);

export const sales = pgTable(
  'sales',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    invoiceNumber: text('invoice_number').notNull(),
    idempotencyKey: text('idempotency_key'),
    date: timestamp('date').defaultNow().notNull(),
    customerId: text('customer_id').notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerPan: text('customer_pan').notNull().default(''),
    customerGstin: text('customer_gstin').notNull().default(''),
    placeOfSupply: text('place_of_supply').notNull().default(''),
    isInterState: boolean('is_inter_state').notNull().default(false),
    items: jsonb('items').notNull().default([]),
    subtotal: doublePrecision('subtotal').notNull(),
    wastageTotal: doublePrecision('wastage_total').notNull().default(0),
    makingChargesTotal: doublePrecision('making_charges_total').notNull().default(0),
    stoneChargesTotal: doublePrecision('stone_charges_total').notNull().default(0),
    otherCharges: doublePrecision('other_charges').notNull().default(0),
    otherChargesLabel: text('other_charges_label').notNull().default(''),
    discountAmount: doublePrecision('discount_amount').notNull().default(0),
    isTaxApplicable: boolean('is_tax_applicable').notNull().default(true),
    taxExemptionReason: text('tax_exemption_reason').notNull().default(''),
    cgstTotal: doublePrecision('cgst_total').notNull().default(0),
    sgstTotal: doublePrecision('sgst_total').notNull().default(0),
    igstTotal: doublePrecision('igst_total').notNull().default(0),
    gstTotal: doublePrecision('gst_total').notNull().default(0),
    exchangeValueDeduction: doublePrecision('exchange_value_deduction').notNull().default(0),
    grandTotal: doublePrecision('grand_total').notNull(),
    amountPaid: doublePrecision('amount_paid').notNull().default(0),
    balanceDue: doublePrecision('balance_due').notNull().default(0),
    paymentStatus: text('payment_status').notNull().default('paid'),
    saleStatus: text('sale_status').notNull().default('completed'),
    payments: jsonb('payments').notNull().default([]),
    salespersonId: text('salesperson_id').notNull(),
    salespersonName: text('salesperson_name').notNull(),
    bookingId: text('booking_id'),
    draftId: text('draft_id'),
    creditNoteNumber: text('credit_note_number').notNull().default(''),
    notes: text('notes').notNull().default(''),
    cancelledAt: timestamp('cancelled_at'),
    cancelReason: text('cancel_reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sales_shop_invoice_idx').on(table.shopId, table.invoiceNumber),
    uniqueIndex('sales_shop_idemp_idx').on(table.shopId, table.idempotencyKey),
    index('sales_shop_date_idx').on(table.shopId, table.date),
  ]
);

export const draftBills = pgTable(
  'draft_bills',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    draftNumber: text('draft_number').notNull(),
    customerId: text('customer_id'),
    customerName: text('customer_name').notNull().default('Walk-in Customer'),
    customerPhone: text('customer_phone').notNull().default(''),
    customerPan: text('customer_pan').notNull().default(''),
    customerGstin: text('customer_gstin').notNull().default(''),
    billingMode: text('billing_mode').notNull().default('gst_invoice'),
    isInterState: boolean('is_inter_state').notNull().default(false),
    placeOfSupply: text('place_of_supply').notNull().default(''),
    taxExemptionReason: text('tax_exemption_reason').notNull().default(''),
    items: jsonb('items').notNull().default([]),
    discountAmount: doublePrecision('discount_amount').notNull().default(0),
    otherCharges: doublePrecision('other_charges').notNull().default(0),
    otherChargesLabel: text('other_charges_label').notNull().default(''),
    exchangeData: jsonb('exchange_data'),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('draft'),
    createdByUserId: text('created_by_user_id').notNull(),
    createdByName: text('created_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('draft_bills_shop_num_idx').on(table.shopId, table.draftNumber),
    index('draft_bills_shop_status_idx').on(table.shopId, table.status),
  ]
);

export const saleReturns = pgTable(
  'sale_returns',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    saleId: text('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    creditNoteNumber: text('credit_note_number').notNull().default(''),
    returnType: text('return_type').notNull(),
    status: text('status').notNull().default('approved'),
    refundMethod: text('refund_method').notNull().default('cash'),
    refundAmount: doublePrecision('refund_amount').notNull().default(0),
    gstReversed: doublePrecision('gst_reversed').notNull().default(0),
    cgstReversed: doublePrecision('cgst_reversed').notNull().default(0),
    sgstReversed: doublePrecision('sgst_reversed').notNull().default(0),
    igstReversed: doublePrecision('igst_reversed').notNull().default(0),
    restockApproved: boolean('restock_approved').notNull().default(true),
    returnedItems: jsonb('returned_items').notNull().default([]),
    restockedItems: jsonb('restocked_items').notNull().default([]),
    reason: text('reason').notNull(),
    processedByUserId: text('processed_by_user_id').notNull(),
    processedByName: text('processed_by_name').notNull(),
    approvedByUserId: text('approved_by_user_id').notNull().default(''),
    approvedByName: text('approved_by_name').notNull().default(''),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('sale_returns_shop_sale_idx').on(table.shopId, table.saleId),
    index('sale_returns_shop_status_idx').on(table.shopId, table.status),
  ]
);

export const oldGoldExchanges = pgTable(
  'old_gold_exchanges',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    saleId: text('sale_id'),
    invoiceNumber: text('invoice_number').notNull().default(''),
    customerId: text('customer_id').notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull().default(''),
    itemDescription: text('item_description').notNull(),
    grossWeight: doublePrecision('gross_weight').notNull(),
    stoneDeductionWeight: doublePrecision('stone_deduction_weight').notNull().default(0),
    netWeight: doublePrecision('net_weight').notNull(),
    testedPurity: text('tested_purity').notNull(),
    purityPercent: doublePrecision('purity_percent').notNull().default(91.6),
    fineMetalWeight: doublePrecision('fine_metal_weight').notNull(),
    currentRatePerGram: doublePrecision('current_rate_per_gram').notNull(),
    meltingLossPercent: doublePrecision('melting_loss_percent').notNull().default(0),
    calculatedValue: doublePrecision('calculated_value').notNull(),
    approvedValue: doublePrecision('approved_value').notNull(),
    status: text('status').notNull().default('approved'),
    testedBy: text('tested_by').notNull().default('Owner'),
    notes: text('notes').notNull().default(''),
    date: timestamp('date').defaultNow().notNull(),
  },
  (table) => [index('exchanges_shop_date_idx').on(table.shopId, table.date)]
);

export const karigarProfiles = pgTable(
  'karigar_profiles',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    specialization: jsonb('specialization').notNull().default([]),
    workTypes: jsonb('work_types').notNull().default([]),
    experienceYears: integer('experience_years').notNull().default(0),
    currentWorkload: integer('current_workload').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('karigar_profiles_shop_idx').on(table.shopId)]
);

export const karigarJobs = pgTable(
  'karigar_jobs',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    jobOrderNumber: text('job_order_number').notNull(),
    karigarId: text('karigar_id'),
    karigarName: text('karigar_name').notNull(),
    karigarPhone: text('karigar_phone').notNull(),
    customerName: text('customer_name').notNull().default(''),
    designName: text('design_name').notNull(),
    category: text('category').notNull(),
    purity: text('purity').notNull(),
    description: text('description').notNull().default(''),
    referenceImageUrl: text('reference_image_url').notNull().default(''),
    issuedMetalWeight: doublePrecision('issued_metal_weight').notNull().default(0),
    expectedFinishedWeight: doublePrecision('expected_finished_weight').notNull().default(0),
    actualFinishedWeight: doublePrecision('actual_finished_weight'),
    wastageAllowedPercent: doublePrecision('wastage_allowed_percent').notNull().default(2),
    scrapReturnedWeight: doublePrecision('scrap_returned_weight'),
    weightVariance: doublePrecision('weight_variance'),
    hasAnomaly: boolean('has_anomaly').notNull().default(false),
    anomalyNotes: text('anomaly_notes').notNull().default(''),
    labourCharges: doublePrecision('labour_charges').notNull().default(0),
    dueDate: text('due_date').notNull(),
    status: text('status').notNull().default('assigned'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [uniqueIndex('karigar_jobs_shop_order_idx').on(table.shopId, table.jobOrderNumber)]
);

export const repairs = pgTable(
  'repairs',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    repairNumber: text('repair_number').notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    itemDescription: text('item_description').notNull(),
    category: text('category').notNull(),
    issueDescription: text('issue_description').notNull(),
    grossWeight: doublePrecision('gross_weight').notNull().default(0),
    estimatedCost: doublePrecision('estimated_cost').notNull().default(0),
    actualCost: doublePrecision('actual_cost').notNull().default(0),
    assignedTo: text('assigned_to').notNull().default(''),
    status: text('status').notNull().default('received'),
    receivedDate: text('received_date').notNull(),
    expectedDeliveryDate: text('expected_delivery_date').notNull(),
    actualDeliveryDate: text('actual_delivery_date'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('repairs_shop_number_idx').on(table.shopId, table.repairNumber)]
);

export const expenses = pgTable(
  'expenses',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    date: text('date').notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    amount: doublePrecision('amount').notNull(),
    paymentMode: text('payment_mode').notNull(),
    paidTo: text('paid_to').notNull().default(''),
    receiptNumber: text('receipt_number').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('expenses_shop_date_idx').on(table.shopId, table.date)]
);

export const appointments = pgTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    branchId: text('branch_id').notNull().default('main'),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email').notNull().default(''),
    type: text('type').notNull(),
    date: text('date').notNull(),
    timeSlot: text('time_slot').notNull(),
    status: text('status').notNull().default('pending'),
    notes: text('notes').notNull().default(''),
    assignedStaff: text('assigned_staff').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('appointments_shop_date_idx').on(table.shopId, table.date)]
);

export const digitalPassports = pgTable(
  'digital_passports',
  {
    jewelleryId: text('jewellery_id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: text('product_id').notNull(),
    productName: text('product_name').notNull(),
    category: text('category').notNull(),
    purity: text('purity').notNull(),
    grossWeight: doublePrecision('gross_weight').notNull(),
    netWeight: doublePrecision('net_weight').notNull(),
    huid: text('huid').notNull().default(''),
    hallmarkCenter: text('hallmark_center').notNull().default('BIS Certified Assay Center'),
    diamondCarat: doublePrecision('diamond_carat'),
    certificateLab: text('certificate_lab'),
    certificateNumber: text('certificate_number'),
    purchaseDate: text('purchase_date').notNull(),
    invoiceNumber: text('invoice_number').notNull(),
    storeName: text('store_name').notNull(),
    warrantyValidUntil: text('warranty_valid_until').notNull(),
    serviceHistory: jsonb('service_history').notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('passports_shop_idx').on(table.shopId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id').notNull(),
    userId: text('user_id').notNull().default(''),
    userName: text('user_name').notNull().default('System'),
    userRole: text('user_role').notNull().default('system'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    previousValue: text('previous_value'),
    newValue: text('new_value'),
    ipAddress: text('ip_address').notNull().default(''),
    details: text('details').notNull(),
    timestamp: timestamp('timestamp').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_shop_ts_idx').on(table.shopId, table.timestamp),
    index('audit_logs_user_idx').on(table.userId),
  ]
);

export const databaseBackups = pgTable(
  'database_backups',
  {
    id: text('id').primaryKey(),
    triggerType: text('trigger_type').notNull().default('manual'),
    createdByUserId: text('created_by_user_id').notNull().default('system'),
    schemaVersion: text('schema_version').notNull().default('1.0.0'),
    sha256Checksum: text('sha256_checksum').notNull(),
    fileName: text('file_name').notNull(),
    byteSize: integer('byte_size').notNull(),
    recordCounts: jsonb('record_counts').notNull().default({}),
    verifiedAt: timestamp('verified_at'),
    verificationStatus: text('verification_status').notNull().default('verified'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('db_backups_created_idx').on(table.createdAt)]
);

export const aiAlertStates = pgTable(
  'ai_alert_states',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    alertKey: text('alert_key').notNull(),
    alertCategory: text('alert_category').notNull().default('general'),
    severity: text('severity').notNull().default('medium'),
    title: text('title').notNull(),
    status: text('status').notNull().default('dismissed'),
    actionedByUserId: text('actioned_by_user_id').notNull(),
    actionedByName: text('actioned_by_name').notNull(),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('ai_alert_states_shop_key_idx').on(table.shopId, table.alertKey),
    index('ai_alert_states_shop_status_idx').on(table.shopId, table.status),
  ]
);

