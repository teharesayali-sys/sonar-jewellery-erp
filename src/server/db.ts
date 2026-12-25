import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface ShopRecord {
  id: string;
  name: string;
  slug: string;
  gstin: string;
  pan: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  status: 'active' | 'suspended';
  plan: 'starter' | 'growth' | 'pro' | 'enterprise';
  createdAt: string;
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  shopId: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string; // salted hash
  salt: string;
  role: 'platform_admin' | 'owner' | 'salesperson' | 'ca';
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface AuditRecord {
  id: string;
  shopId?: string;
  userId?: string;
  userName?: string;
  role?: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  ip?: string;
  timestamp: string;
}

export interface SonarDatabase {
  shops: ShopRecord[];
  users: UserRecord[];
  branches: any[];
  products: any[];
  categories: any[];
  customers: any[];
  sales: any[];
  purchases: any[];
  suppliers: any[];
  exchanges: any[];
  karigarJobs: any[];
  repairs: any[];
  bookings: any[];
  metalRates: Record<string, any>; // keyed by shopId
  taxSettings: Record<string, any>; // keyed by shopId
  storeSettings: Record<string, any>; // keyed by shopId
  auditLogs: AuditRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'sonar-db.json');

// Password hashing helpers using crypto PBKDF2
export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const generatedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, generatedSalt, 1000, 64, 'sha512').toString('hex');
  return { hash, salt: generatedSalt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const result = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return result === hash;
}

// In-memory cache + disk persistence
let dbState: SonarDatabase | null = null;

function ensureDataDirectory() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getInitialDatabase(): SonarDatabase {
  const now = new Date().toISOString();

  // Create initial demo users
  const adminCreds = hashPassword('sonaradmin', 'sonar_salt_admin');
  const ownerCreds = hashPassword('tehare123', 'tehare_salt_owner');
  const salesCreds = hashPassword('sales123', 'tehare_salt_sales');
  const caCreds = hashPassword('tax123', 'tehare_salt_ca');

  const defaultShopId = 'shop_tehare';

  const defaultShop: ShopRecord = {
    id: defaultShopId,
    name: 'New Tehare Jewellers',
    slug: 'new-tehare',
    gstin: '27AABCS1429B1Z8',
    pan: 'AABCS1429B',
    phone: '+91 98200 12345',
    email: 'contact@teharejewellers.com',
    address: 'Shop No. 12, Gold Souk Market, Zaveri Bazaar',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400002',
    status: 'active',
    plan: 'pro',
    createdAt: now,
    updatedAt: now,
  };

  const defaultUsers: UserRecord[] = [
    {
      id: 'user_admin',
      shopId: 'platform',
      name: 'SONAR Platform Admin',
      email: 'admin@sonar.jewel',
      phone: '+91 99999 00000',
      passwordHash: adminCreds.hash,
      salt: adminCreds.salt,
      role: 'platform_admin',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user_sayali',
      shopId: defaultShopId,
      name: 'Sayali Tehare',
      email: 'sayali@teharejewellers.com',
      phone: '+91 98765 43210',
      passwordHash: ownerCreds.hash,
      salt: ownerCreds.salt,
      role: 'owner',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user_ananya',
      shopId: defaultShopId,
      name: 'Ananya Sharma',
      email: 'ananya@teharejewellers.com',
      phone: '+91 98111 22334',
      passwordHash: salesCreds.hash,
      salt: salesCreds.salt,
      role: 'salesperson',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user_mahesh',
      shopId: defaultShopId,
      name: 'Mahesh Joshi (CA)',
      email: 'mahesh.ca@taxfirm.in',
      phone: '+91 98222 33445',
      passwordHash: caCreds.hash,
      salt: caCreds.salt,
      role: 'ca',
      status: 'active',
      createdAt: now,
    },
  ];

  const defaultBranch = {
    id: 'branch_tehare_flagship',
    shopId: defaultShopId,
    orgId: defaultShopId,
    name: 'Zaveri Bazaar Flagship',
    code: 'NTJ-01',
    address: 'Shop No. 12, Gold Souk Market, Zaveri Bazaar',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400002',
    phone: '+91 98200 12345',
    isMain: true,
  };

  const defaultRates = {
    gold24k: 7480,
    gold22k: 6857,
    gold18k: 5610,
    gold14k: 4363,
    silver999: 94,
    silver925: 87,
    platinum950: 3150,
    updatedAt: now,
  };

  const defaultTaxSettings = {
    isGstRegistered: true,
    gstin: '27AABCS1429B1Z8',
    pan: 'AABCS1429B',
    defaultGstPercent: 3,
    pricingType: 'tax_inclusive',
    allowNonGstSales: true,
    taxNotes: 'Jewellery attracts 3% GST (1.5% CGST + 1.5% SGST within Maharashtra).',
  };

  const defaultStoreSettings = {
    storeName: 'New Tehare Jewellers',
    tagline: 'Timeless Heritage Fine Jewellery & Hallmarked Gold',
    phone: '+91 98200 12345',
    address: 'Shop No. 12, Gold Souk Market, Zaveri Bazaar, Mumbai 400002',
    openingHours: 'Monday – Saturday: 10:30 AM – 8:30 PM (Sunday Closed)',
    isEnabled: true,
    allowOnlineBookings: true,
    reservationDurationHours: 48,
    bookingNotice: 'Reservation holds the article in shop for 48 hours for personal viewing and trial. No advance deposit required.',
  };

  // Seed initial showcase products for New Tehare Jewellers
  const defaultProducts = [
    {
      id: 'prod_aadrika_necklace',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-GLD-NK-001',
      barcode: '8901234001',
      huid: 'HT7892',
      name: 'Aadrika Royal Polki & Emerald Bridal Choker Necklace',
      category: 'gold',
      subcategory: 'necklace',
      collection: 'Royal Heritage Bridal 2026',
      description: 'Handcrafted 22K yellow gold choker set with natural Zambian emeralds, uncut polki diamonds, and pearl drops.',
      imageUrl: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
      grossWeight: 54.2,
      stoneWeight: 5.8,
      netWeight: 48.4,
      metalType: 'gold',
      purity: '22K',
      fineWeight: 44.33,
      makingChargeType: 'per_gram',
      makingChargeValue: 650,
      wastagePercent: 1.5,
      stoneCharges: 42000,
      purchaseCost: 320000,
      sellingPrice: 412500,
      status: 'available',
      location: 'bridal_lounge',
      stockCount: 1,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod_nakshi_temple_necklace',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-GLD-NK-002',
      barcode: '8901234002',
      huid: 'NX4419',
      name: 'Padmavathi Nakshi Antique Temple Gold Long Haar',
      category: 'gold',
      subcategory: 'necklace',
      collection: 'Devotional Heritage',
      description: 'Sacred Goddess Lakshmi embossing sculpted by expert Chettinad karigars with antique matte gold finish.',
      imageUrl: '/src/assets/images/antique_temple_necklace_1791279259718.jpg',
      grossWeight: 72.8,
      stoneWeight: 2.1,
      netWeight: 70.7,
      metalType: 'gold',
      purity: '22K',
      fineWeight: 64.76,
      makingChargeType: 'per_gram',
      makingChargeValue: 720,
      wastagePercent: 2.0,
      stoneCharges: 15000,
      purchaseCost: 445000,
      sellingPrice: 535200,
      status: 'available',
      location: 'display_window',
      stockCount: 1,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod_solitaire_ring',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-DIA-RG-001',
      barcode: '8901234003',
      huid: 'DS9920',
      name: 'Celeste 1.50ct Solitaire Platinum & Diamond Ring',
      category: 'diamond',
      subcategory: 'ring',
      collection: 'Forever Love Solitaires',
      description: 'Certified VVS-EF brilliant cut certified natural solitaire set on 950 pure platinum prongs with micro pavé shank.',
      imageUrl: '/src/assets/images/diamond_solitaire_ring_1791279259718.jpg',
      grossWeight: 4.8,
      stoneWeight: 0.3,
      netWeight: 4.5,
      metalType: 'diamond',
      purity: '18K',
      fineWeight: 3.375,
      makingChargeType: 'flat',
      makingChargeValue: 12000,
      wastagePercent: 0,
      stoneCharges: 290000,
      purchaseCost: 265000,
      sellingPrice: 338000,
      status: 'available',
      location: 'display_counter_diamond',
      stockCount: 2,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod_silver_filigree_bangles',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-SLV-BG-001',
      barcode: '8901234004',
      huid: 'SL8812',
      name: 'Tarangini Handcrafted 925 Silver Filigree Kada Bangles (Pair)',
      category: 'silver',
      subcategory: 'bangle',
      collection: 'Cuttack Heritage Filigree',
      description: 'Intricate silver filigree work with protective rhodium finish and screw opening mechanism.',
      imageUrl: '/src/assets/images/silver_bangles_filigree_1791279259718.jpg',
      grossWeight: 68.0,
      stoneWeight: 0,
      netWeight: 68.0,
      metalType: 'silver',
      purity: '925',
      fineWeight: 62.9,
      makingChargeType: 'per_gram',
      makingChargeValue: 28,
      wastagePercent: 1.0,
      stoneCharges: 0,
      purchaseCost: 5100,
      sellingPrice: 6600,
      status: 'available',
      location: 'silver_section',
      stockCount: 5,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod_peacock_jhumka',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-GLD-ER-001',
      barcode: '8901234005',
      huid: 'JH1024',
      name: 'Mayur Peacock Chandelier Gold Jhumkas with Ruby Accents',
      category: 'gold',
      subcategory: 'jhumka',
      collection: 'Royal Heritage 2026',
      description: 'Traditional 3-tier chandelier jhumkas adorned with natural rubies and gentle gold tassel hangings.',
      imageUrl: '/src/assets/images/antique_temple_necklace_1791279259718.jpg',
      grossWeight: 22.4,
      stoneWeight: 1.2,
      netWeight: 21.2,
      metalType: 'gold',
      purity: '22K',
      fineWeight: 19.42,
      makingChargeType: 'per_gram',
      makingChargeValue: 620,
      wastagePercent: 1.5,
      stoneCharges: 8500,
      purchaseCost: 135000,
      sellingPrice: 168400,
      status: 'available',
      location: 'display_window',
      stockCount: 2,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod_platinum_couple_bands',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      sku: 'NTJ-PLT-BD-001',
      barcode: '8901234006',
      huid: 'PL3391',
      name: 'Aeterna 950 Platinum Couple Wedding Bands',
      category: 'platinum',
      subcategory: 'ring',
      collection: 'Modern Promises',
      description: 'Matching brushed platinum bands with single diamond inlay for bride and groom.',
      imageUrl: '/src/assets/images/diamond_solitaire_ring_1791279259718.jpg',
      grossWeight: 14.5,
      stoneWeight: 0.1,
      netWeight: 14.4,
      metalType: 'platinum',
      purity: '950',
      fineWeight: 13.68,
      makingChargeType: 'flat',
      makingChargeValue: 9000,
      wastagePercent: 0,
      stoneCharges: 2500,
      purchaseCost: 46000,
      sellingPrice: 56900,
      status: 'available',
      location: 'display_counter_diamond',
      stockCount: 3,
      showOnline: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const defaultCustomers = [
    {
      id: 'cust_priya',
      shopId: defaultShopId,
      name: 'Priya Mukherjee',
      phone: '+91 98201 98201',
      email: 'priya.m@gmail.com',
      address: 'Bandra West, Mumbai',
      panNumber: 'ABCDE1234F',
      totalPurchases: 412500,
      loyaltyPoints: 412,
      notes: 'Prefers 22K antique temple and polki designs.',
      createdAt: now,
    },
    {
      id: 'cust_rajesh',
      shopId: defaultShopId,
      name: 'Rajesh Kulkarni',
      phone: '+91 98334 11223',
      email: 'rajesh.k@rediffmail.com',
      address: 'Dadar East, Mumbai',
      panNumber: 'PQRST5678K',
      totalPurchases: 168400,
      loyaltyPoints: 168,
      notes: 'Family jeweller client since 2012.',
      createdAt: now,
    },
    {
      id: 'cust_kavita',
      shopId: defaultShopId,
      name: 'Kavita Choksi',
      phone: '+91 98199 44556',
      email: 'kavita.c@yahoo.com',
      address: 'Marine Drive, Mumbai',
      panNumber: 'LMNOP9012R',
      totalPurchases: 535200,
      loyaltyPoints: 535,
      notes: 'Bridal jewellery buyer.',
      createdAt: now,
    },
  ];

  const defaultBookings = [
    {
      id: 'book_101',
      shopId: defaultShopId,
      bookingNumber: 'BK-2026-8819',
      productId: 'prod_aadrika_necklace',
      productName: 'Aadrika Royal Polki & Emerald Bridal Choker Necklace',
      productSku: 'NTJ-GLD-NK-001',
      productImageUrl: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
      productPrice: 412500,
      productPurity: '22K',
      productWeight: 48.4,
      customerId: 'cust_priya',
      customerName: 'Priya Mukherjee',
      customerPhone: '+91 98201 98201',
      customerEmail: 'priya.m@gmail.com',
      visitDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      visitTimeSlot: '4:00 PM – 5:30 PM',
      status: 'reserved',
      notes: 'Reserved for bridal trial. Family visiting the Zaveri Bazaar flagship.',
      createdAt: now,
    },
    {
      id: 'book_102',
      shopId: defaultShopId,
      bookingNumber: 'BK-2026-8820',
      productId: 'prod_solitaire_ring',
      productName: 'Celeste 1.50ct Solitaire Platinum & Diamond Ring',
      productSku: 'NTJ-DIA-RG-001',
      productImageUrl: '/src/assets/images/diamond_solitaire_ring_1791279259718.jpg',
      productPrice: 338000,
      productPurity: '18K',
      productWeight: 4.5,
      customerId: 'cust_kavita',
      customerName: 'Kavita Choksi',
      customerPhone: '+91 98199 44556',
      customerEmail: 'kavita.c@yahoo.com',
      visitDate: new Date(Date.now() + 172800000).toISOString().split('T')[0],
      visitTimeSlot: '2:00 PM – 3:30 PM',
      status: 'requested',
      notes: 'Customer booked via online store for engagement ring trial.',
      createdAt: now,
    },
  ];

  const defaultSales = [
    {
      id: 'sale_101',
      shopId: defaultShopId,
      branchId: defaultBranch.id,
      invoiceNumber: 'INV-2026-10492',
      date: new Date(Date.now() - 86400000 * 2).toISOString(),
      customerId: 'cust_rajesh',
      customerName: 'Rajesh Kulkarni',
      customerPhone: '+91 98334 11223',
      items: [
        {
          productId: 'prod_peacock_jhumka',
          productName: 'Mayur Peacock Chandelier Gold Jhumkas with Ruby Accents',
          sku: 'NTJ-GLD-ER-001',
          hsnCode: '7113',
          purity: '22K',
          grossWeight: 22.4,
          netWeight: 21.2,
          metalRate: 6857,
          metalValue: 145368,
          makingCharges: 13144,
          stoneCharges: 8500,
          totalPrice: 167012,
        },
      ],
      subtotal: 167012,
      makingChargesTotal: 13144,
      discountAmount: 1012,
      isTaxApplicable: true,
      gstTotal: 4980,
      exchangeValueDeduction: 0,
      grandTotal: 170980,
      amountPaid: 170980,
      balanceDue: 0,
      paymentStatus: 'paid',
      payments: [{ id: 'p_1', method: 'upi', amount: 170980, date: now }],
      salespersonId: 'user_ananya',
      salespersonName: 'Ananya Sharma',
      notes: 'Official GST Tax Invoice · Customer paid via UPI QR',
    },
  ];

  const defaultAuditLogs: AuditRecord[] = [
    {
      id: 'log_01',
      shopId: defaultShopId,
      userId: 'user_sayali',
      userName: 'Sayali Tehare (Owner)',
      role: 'owner',
      action: 'SYSTEM_INITIALIZED',
      entity: 'Shop',
      entityId: defaultShopId,
      details: 'SONAR Jewellery Operating System activated for New Tehare Jewellers.',
      timestamp: now,
    },
  ];

  return {
    shops: [defaultShop],
    users: defaultUsers,
    branches: [defaultBranch],
    products: defaultProducts,
    categories: [],
    customers: defaultCustomers,
    sales: defaultSales,
    purchases: [],
    suppliers: [],
    exchanges: [],
    karigarJobs: [],
    repairs: [],
    bookings: defaultBookings,
    metalRates: { [defaultShopId]: defaultRates },
    taxSettings: { [defaultShopId]: defaultTaxSettings },
    storeSettings: { [defaultShopId]: defaultStoreSettings },
    auditLogs: defaultAuditLogs,
  };
}

export function loadDatabase(): SonarDatabase {
  if (dbState) return dbState;

  ensureDataDirectory();
  if (fs.existsSync(DB_FILE)) {
    try {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      dbState = JSON.parse(content);
      return dbState!;
    } catch (e) {
      console.error('Error loading database file, falling back to seed:', e);
    }
  }

  dbState = getInitialDatabase();
  saveDatabase(dbState);
  return dbState;
}

export function saveDatabase(data: SonarDatabase) {
  ensureDataDirectory();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    dbState = data;
  } catch (err) {
    console.error('Failed to write database file:', err);
  }
}

// Data isolation queries
export function getShopById(shopId: string): ShopRecord | undefined {
  const db = loadDatabase();
  return db.shops.find((s) => s.id === shopId);
}

export function getShopBySlug(slug: string): ShopRecord | undefined {
  const db = loadDatabase();
  return db.shops.find((s) => s.slug.toLowerCase() === slug.toLowerCase());
}

export function getAllShops(): ShopRecord[] {
  const db = loadDatabase();
  return db.shops;
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const db = loadDatabase();
  return db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

export function findUserById(id: string): UserRecord | undefined {
  const db = loadDatabase();
  return db.users.find((u) => u.id === id);
}

export function addAuditLog(entry: Omit<AuditRecord, 'id' | 'timestamp'>) {
  const db = loadDatabase();
  const log: AuditRecord = {
    ...entry,
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 200) {
    db.auditLogs.pop();
  }
  saveDatabase(db);
}
