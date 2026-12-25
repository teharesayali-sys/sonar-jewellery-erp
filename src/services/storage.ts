import {
  Organization,
  Branch,
  User,
  MetalRates,
  Product,
  Customer,
  Sale,
  Purchase,
  Supplier,
  OldGoldExchange,
  KarigarJob,
  RepairJob,
  Appointment,
  Expense,
  InventoryMovement,
  DigitalPassport,
  AuditLog,
  Category,
  KarigarProfile,
  CustomerBooking,
  ShopTaxSettings,
  StorefrontSettings,
  MetalCategory,
} from '../types';

const STORAGE_KEYS = {
  ORGS: 'swarna_orgs',
  BRANCHES: 'swarna_branches',
  USERS: 'swarna_users',
  RATES: 'swarna_rates',
  PRODUCTS: 'swarna_products',
  CUSTOMERS: 'swarna_customers',
  SALES: 'swarna_sales',
  PURCHASES: 'swarna_purchases',
  SUPPLIERS: 'swarna_suppliers',
  EXCHANGES: 'swarna_exchanges',
  KARIGAR_JOBS: 'swarna_karigar_jobs',
  REPAIRS: 'swarna_repairs',
  APPOINTMENTS: 'swarna_appointments',
  EXPENSES: 'swarna_expenses',
  MOVEMENTS: 'swarna_movements',
  PASSPORTS: 'swarna_passports',
  AUDIT_LOGS: 'swarna_audit_logs',
  CATEGORIES: 'swarna_categories',
  BOOKINGS: 'swarna_bookings',
  KARIGAR_PROFILES: 'swarna_karigar_profiles',
  TAX_SETTINGS: 'swarna_tax_settings',
  STORE_SETTINGS: 'swarna_store_settings',
};

// Initial Categories & Subcategories (Configurable by Owner)
const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'cat_gold',
    orgId: 'org_swarna_jewels',
    name: 'Gold',
    slug: 'gold',
    icon: '💛',
    displayOrder: 1,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_g_rings', categoryId: 'cat_gold', name: 'Rings', slug: 'rings', showOnline: true, isActive: true },
      { id: 'sub_g_chains', categoryId: 'cat_gold', name: 'Chains', slug: 'chains', showOnline: true, isActive: true },
      { id: 'sub_g_necklaces', categoryId: 'cat_gold', name: 'Necklaces', slug: 'necklaces', showOnline: true, isActive: true },
      { id: 'sub_g_earrings', categoryId: 'cat_gold', name: 'Earrings', slug: 'earrings', showOnline: true, isActive: true },
      { id: 'sub_g_bangles', categoryId: 'cat_gold', name: 'Bangles', slug: 'bangles', showOnline: true, isActive: true },
      { id: 'sub_g_bracelets', categoryId: 'cat_gold', name: 'Bracelets', slug: 'bracelets', showOnline: true, isActive: true },
      { id: 'sub_g_pendants', categoryId: 'cat_gold', name: 'Pendants', slug: 'pendants', showOnline: true, isActive: true },
      { id: 'sub_g_mangalsutra', categoryId: 'cat_gold', name: 'Mangalsutra', slug: 'mangalsutra', showOnline: true, isActive: true },
      { id: 'sub_g_nosepins', categoryId: 'cat_gold', name: 'Nose Pins', slug: 'nose-pins', showOnline: true, isActive: true },
      { id: 'sub_g_anklets', categoryId: 'cat_gold', name: 'Anklets', slug: 'anklets', showOnline: true, isActive: true },
      { id: 'sub_g_coins', categoryId: 'cat_gold', name: 'Coins', slug: 'coins', showOnline: true, isActive: true },
      { id: 'sub_g_idols', categoryId: 'cat_gold', name: 'Idols', slug: 'idols', showOnline: true, isActive: true },
      { id: 'sub_g_bridal', categoryId: 'cat_gold', name: 'Bridal Sets', slug: 'bridal-sets', showOnline: true, isActive: true },
      { id: 'sub_g_other', categoryId: 'cat_gold', name: 'Other', slug: 'other', showOnline: true, isActive: true },
    ],
  },
  {
    id: 'cat_silver',
    orgId: 'org_swarna_jewels',
    name: 'Silver',
    slug: 'silver',
    icon: '🤍',
    displayOrder: 2,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_s_rings', categoryId: 'cat_silver', name: 'Rings', slug: 'rings', showOnline: true, isActive: true },
      { id: 'sub_s_chains', categoryId: 'cat_silver', name: 'Chains', slug: 'chains', showOnline: true, isActive: true },
      { id: 'sub_s_anklets', categoryId: 'cat_silver', name: 'Anklets', slug: 'anklets', showOnline: true, isActive: true },
      { id: 'sub_s_bracelets', categoryId: 'cat_silver', name: 'Bracelets', slug: 'bracelets', showOnline: true, isActive: true },
      { id: 'sub_s_utensils', categoryId: 'cat_silver', name: 'Utensils', slug: 'utensils', showOnline: true, isActive: true },
      { id: 'sub_s_coins', categoryId: 'cat_silver', name: 'Coins', slug: 'coins', showOnline: true, isActive: true },
      { id: 'sub_s_idols', categoryId: 'cat_silver', name: 'Idols', slug: 'idols', showOnline: true, isActive: true },
      { id: 'sub_s_pooja', categoryId: 'cat_silver', name: 'Pooja Items', slug: 'pooja-items', showOnline: true, isActive: true },
      { id: 'sub_s_gifts', categoryId: 'cat_silver', name: 'Gifts', slug: 'gifts', showOnline: true, isActive: true },
      { id: 'sub_s_other', categoryId: 'cat_silver', name: 'Other', slug: 'other', showOnline: true, isActive: true },
    ],
  },
  {
    id: 'cat_diamond',
    orgId: 'org_swarna_jewels',
    name: 'Diamond',
    slug: 'diamond',
    icon: '💎',
    displayOrder: 3,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_d_rings', categoryId: 'cat_diamond', name: 'Rings', slug: 'rings', showOnline: true, isActive: true },
      { id: 'sub_d_earrings', categoryId: 'cat_diamond', name: 'Earrings', slug: 'earrings', showOnline: true, isActive: true },
      { id: 'sub_d_pendants', categoryId: 'cat_diamond', name: 'Pendants', slug: 'pendants', showOnline: true, isActive: true },
      { id: 'sub_d_necklaces', categoryId: 'cat_diamond', name: 'Necklaces', slug: 'necklaces', showOnline: true, isActive: true },
      { id: 'sub_d_bracelets', categoryId: 'cat_diamond', name: 'Bracelets', slug: 'bracelets', showOnline: true, isActive: true },
      { id: 'sub_d_bangles', categoryId: 'cat_diamond', name: 'Bangles', slug: 'bangles', showOnline: true, isActive: true },
      { id: 'sub_d_bridal', categoryId: 'cat_diamond', name: 'Bridal Sets', slug: 'bridal-sets', showOnline: true, isActive: true },
      { id: 'sub_d_other', categoryId: 'cat_diamond', name: 'Other', slug: 'other', showOnline: true, isActive: true },
    ],
  },
  {
    id: 'cat_platinum',
    orgId: 'org_swarna_jewels',
    name: 'Platinum',
    slug: 'platinum',
    icon: '⚪',
    displayOrder: 4,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_p_rings', categoryId: 'cat_platinum', name: 'Rings', slug: 'rings', showOnline: true, isActive: true },
      { id: 'sub_p_chains', categoryId: 'cat_platinum', name: 'Chains', slug: 'chains', showOnline: true, isActive: true },
      { id: 'sub_p_earrings', categoryId: 'cat_platinum', name: 'Earrings', slug: 'earrings', showOnline: true, isActive: true },
      { id: 'sub_p_pendants', categoryId: 'cat_platinum', name: 'Pendants', slug: 'pendants', showOnline: true, isActive: true },
      { id: 'sub_p_bracelets', categoryId: 'cat_platinum', name: 'Bracelets', slug: 'bracelets', showOnline: true, isActive: true },
      { id: 'sub_p_other', categoryId: 'cat_platinum', name: 'Other', slug: 'other', showOnline: true, isActive: true },
    ],
  },
  {
    id: 'cat_gemstones',
    orgId: 'org_swarna_jewels',
    name: 'Gemstones',
    slug: 'gemstones',
    icon: '💠',
    displayOrder: 5,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_g_ruby', categoryId: 'cat_gemstones', name: 'Ruby', slug: 'ruby', showOnline: true, isActive: true },
      { id: 'sub_g_emerald', categoryId: 'cat_gemstones', name: 'Emerald', slug: 'emerald', showOnline: true, isActive: true },
      { id: 'sub_g_sapphire', categoryId: 'cat_gemstones', name: 'Sapphire', slug: 'sapphire', showOnline: true, isActive: true },
      { id: 'sub_g_pearl', categoryId: 'cat_gemstones', name: 'Pearl', slug: 'pearl', showOnline: true, isActive: true },
      { id: 'sub_g_other_stones', categoryId: 'cat_gemstones', name: 'Other Stones', slug: 'other-stones', showOnline: true, isActive: true },
    ],
  },
  {
    id: 'cat_imitation',
    orgId: 'org_swarna_jewels',
    name: '1 Gram / Imitation',
    slug: '1-gram-imitation',
    icon: '✨',
    displayOrder: 6,
    showOnline: true,
    isActive: true,
    subcategories: [
      { id: 'sub_i_necklace', categoryId: 'cat_imitation', name: 'Necklace', slug: 'necklace', showOnline: true, isActive: true },
      { id: 'sub_i_earrings', categoryId: 'cat_imitation', name: 'Earrings', slug: 'earrings', showOnline: true, isActive: true },
      { id: 'sub_i_bangles', categoryId: 'cat_imitation', name: 'Bangles', slug: 'bangles', showOnline: true, isActive: true },
      { id: 'sub_i_rings', categoryId: 'cat_imitation', name: 'Rings', slug: 'rings', showOnline: true, isActive: true },
      { id: 'sub_i_bridal', categoryId: 'cat_imitation', name: 'Bridal Sets', slug: 'bridal-sets', showOnline: true, isActive: true },
      { id: 'sub_i_accessories', categoryId: 'cat_imitation', name: 'Accessories', slug: 'accessories', showOnline: true, isActive: true },
      { id: 'sub_i_other', categoryId: 'cat_imitation', name: 'Other', slug: 'other', showOnline: true, isActive: true },
    ],
  },
];

// Initial Karigar Profiles (Owner Managed, NO login required)
const INITIAL_KARIGAR_PROFILES: KarigarProfile[] = [
  {
    id: 'kprofile_bablu',
    orgId: 'org_swarna_jewels',
    name: 'Bablu Pal',
    phone: '+91 98207 77665',
    specialization: ['Bridal Jewellery', 'Heavy Gold Work', 'Temple Jewellery'],
    workTypes: ['Handmade Nakshi', 'Antique Finish'],
    experienceYears: 22,
    currentWorkload: 1,
    isActive: true,
    notes: 'Master goldsmith for high-value bridal waistbands and heritage temple chokers.',
  },
  {
    id: 'kprofile_ramesh',
    orgId: 'org_swarna_jewels',
    name: 'Ramesh Soni',
    phone: '+91 98208 88990',
    specialization: ['Gold Chains', 'Gold Bangles', 'Daily Wear Chains'],
    workTypes: ['Machine Link', 'Hollow Bangles'],
    experienceYears: 14,
    currentWorkload: 2,
    isActive: true,
    notes: 'Fast turnaround on rope chains and traditional Maharashtrian patly bangles.',
  },
  {
    id: 'kprofile_nirmal',
    orgId: 'org_swarna_jewels',
    name: 'Nirmal Da',
    phone: '+91 98208 44331',
    specialization: ['Stone Setting', 'Diamond Solitaire Mountings', '18K Castings'],
    workTypes: ['Micro Prong', 'Bezel Setting'],
    experienceYears: 18,
    currentWorkload: 1,
    isActive: true,
    notes: 'Specialist for VVS solitaire rings, illusion settings, and diamond chokers.',
  },
  {
    id: 'kprofile_gopinath',
    orgId: 'org_swarna_jewels',
    name: 'Gopinath Artisan',
    phone: '+91 98209 11223',
    specialization: ['Silver Jewellery', 'Filigree Work', 'Pooja Utensils'],
    workTypes: ['Tarakasi', 'Silver Engraving'],
    experienceYears: 12,
    currentWorkload: 0,
    isActive: true,
    notes: 'Authentic Cuttack filigree silver bangles, payals, and pooja thalis.',
  },
  {
    id: 'kprofile_sanjay',
    orgId: 'org_swarna_jewels',
    name: 'Sanjay Mistry',
    phone: '+91 98204 33221',
    specialization: ['Repair Work', 'Ring Sizing', 'Laser Soldering'],
    workTypes: ['Laser Polish', 'Antique Restoration'],
    experienceYears: 9,
    currentWorkload: 1,
    isActive: true,
    notes: 'Same-day chain soldering, ring resizing, and ultrasonic cleaning.',
  },
];

// Initial Customer Online Bookings (Book Online. Collect From Store)
const INITIAL_BOOKINGS: CustomerBooking[] = [
  {
    id: 'bk_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    bookingNumber: 'BK-2026-9041',
    productId: 'prod_gld_001',
    productName: 'Aadrika Royal Polki & Emerald Bridal Necklace',
    productSku: 'GLD-NK-22K-801',
    productImageUrl: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
    productPrice: 412500,
    productPurity: '22K',
    productWeight: 46.65,
    customerName: 'Priya Mukherjee',
    customerPhone: '+91 98190 23456',
    customerEmail: 'priya.m@gmail.com',
    visitDate: '2024-03-12',
    visitTimeSlot: '16:00 - 17:30',
    status: 'reserved',
    notes: 'Reserved for in-store physical inspection. Family bridal wedding viewing.',
    createdAt: '2024-03-05T11:30:00.000Z',
  },
  {
    id: 'bk_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    bookingNumber: 'BK-2026-9042',
    productId: 'prod_dia_003',
    productName: 'Celeste 1.5ct Solitaire Platinum & 18K Diamond Ring',
    productSku: 'DIA-RNG-18K-105',
    productImageUrl: '/src/assets/images/diamond_bridal_rings_1791279291364.jpg',
    productPrice: 338000,
    productPurity: '18K / Platinum',
    productWeight: 5.5,
    customerName: 'Sunita Singhania',
    customerPhone: '+91 98333 44556',
    visitDate: '2024-03-14',
    visitTimeSlot: '12:00 - 13:00',
    status: 'requested',
    notes: 'Customer wants to verify GIA certificate in person before payment.',
    createdAt: '2024-03-06T09:15:00.000Z',
  },
];

// Initial Shop Tax Settings
const INITIAL_TAX_SETTINGS: ShopTaxSettings = {
  isGstRegistered: true,
  gstin: '27AABCS1429B1Z8',
  pan: 'AABCS1429B',
  defaultGstPercent: 3,
  pricingType: 'tax_inclusive',
  allowNonGstSales: true,
  taxNotes: 'Standard 3% GST applicable on precious metals. Non-GST billing permitted for qualifying small crafts / unregistered turnover where permitted by law.',
};

// Initial Online Storefront Settings
const INITIAL_STORE_SETTINGS: StorefrontSettings = {
  storeName: 'New Tehare Jewellers',
  tagline: 'Book Online • Collect From Shop',
  phone: '+91 98765 43210',
  address: 'Shop 12, Main Market Road, Sarafa Bazaar, Jaipur 302001',
  openingHours: 'Mon - Sun: 10:30 AM - 8:30 PM',
  isEnabled: true,
  allowOnlineBookings: true,
  reservationDurationHours: 48,
  bookingNotice: 'No home delivery or courier. Visit New Tehare Jewellers to inspect jewellery, pay and collect your booked article.',
};

// Seed Organization & Branch
const INITIAL_ORG: Organization = {
  id: 'org_new_tehare',
  name: 'New Tehare Jewellers',
  slug: 'new-tehare-jewellers',
  gstin: '27AABCS1429B1Z8',
  pan: 'AABCS1429B',
  currency: 'INR',
  plan: 'pro',
  createdAt: '2024-01-15T09:00:00.000Z',
};

const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'branch_main_tehare',
    orgId: 'org_new_tehare',
    name: 'New Tehare Jewellers (Main Shop)',
    code: 'NTJ-01',
    address: 'Shop 12, Main Market Road, Sarafa Bazaar',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302001',
    phone: '+91 98765 43210',
    isMain: true,
  },
  {
    id: 'branch_city_tehare',
    orgId: 'org_new_tehare',
    name: 'New Tehare Jewellers (City Branch)',
    code: 'NTJ-02',
    address: '45 Palace Road, Near Clock Tower',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302002',
    phone: '+91 98765 43211',
    isMain: false,
  },
];

const INITIAL_RATES: MetalRates = {
  id: 'rate_today',
  date: new Date().toISOString().split('T')[0],
  gold24k: 7480,
  gold22k: 6857,
  gold18k: 5610,
  gold14k: 4363,
  silver999: 93,
  silver925: 86,
  platinum950: 3150,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Sayali Tehare (Owner)',
};

const INITIAL_USERS: User[] = [
  {
    id: 'user_owner',
    name: 'Sayali Tehare (Owner)',
    email: 'sayali@teharejewellers.com',
    phone: '+91 98765 43210',
    role: 'owner',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
  {
    id: 'user_salesperson',
    name: 'Ananya Sharma (Sales)',
    email: 'ananya@teharejewellers.com',
    phone: '+91 98204 55667',
    role: 'salesperson',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
  {
    id: 'user_accountant',
    name: 'Mahesh Joshi (CA / Tax)',
    email: 'mahesh.ca@taxfirm.in',
    phone: '+91 98206 44332',
    role: 'accountant',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
  {
    id: 'user_karigar',
    name: 'Bablu Pal (Master Goldsmith)',
    email: 'bablu@goldsmiths.in',
    phone: '+91 98207 77665',
    role: 'karigar',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
  {
    id: 'user_customer',
    name: 'Priya Mukherjee (Customer)',
    email: 'priya.m@gmail.com',
    phone: '+91 98190 23456',
    role: 'customer',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
  {
    id: 'user_super_admin',
    name: 'SONAR Administrator',
    email: 'admin@sonarjewels.com',
    phone: '+91 99000 00000',
    role: 'super_admin',
    orgId: 'org_new_tehare',
    branchId: 'branch_main_tehare',
  },
];

// Initial Realistic Product Catalog
const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod_gld_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'GLD-NK-22K-801',
    barcode: '890124801123',
    huid: 'HUID-7A89X2',
    name: 'Aadrika Royal Polki & Emerald Bridal Necklace',
    category: 'gold',
    subcategory: 'necklace',
    collection: 'Bridal',
    description: 'Handcrafted 22K yellow gold choker set with Colombian emeralds and heritage uncut polki stones.',
    imageUrl: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
    grossWeight: 54.85,
    stoneWeight: 8.2,
    netWeight: 46.65,
    metalType: 'gold',
    purity: '22K',
    fineWeight: 42.73,
    makingChargeType: 'percentage',
    makingChargeValue: 14,
    wastagePercent: 1.5,
    stoneCharges: 48000,
    purchaseCost: 315000,
    sellingPrice: 412500,
    gemstones: [
      {
        type: 'Emerald',
        weightCarat: 14.5,
        color: 'Deep Green',
        pieces: 18,
        treatment: 'Natural minor oil',
        estimatedValue: 48000,
      },
    ],
    status: 'available',
    location: 'display_window',
    stockCount: 1,
    supplierId: 'sup_jaipur_gems',
    createdAt: '2024-03-01T10:00:00.000Z',
    updatedAt: '2024-03-01T10:00:00.000Z',
    lastMovedAt: '2024-03-01T10:00:00.000Z',
  },
  {
    id: 'prod_gld_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'GLD-TMP-22K-412',
    barcode: '890124801124',
    huid: 'HUID-9B22M4',
    name: 'Padmavathi Nakshi Antique Temple Gold Necklace',
    category: 'gold',
    subcategory: 'necklace',
    collection: 'Temple',
    description: 'Sacred Nakshi work depicting Goddess Lakshmi in 22K antique gold with ruby stone drops.',
    imageUrl: '/src/assets/images/temple_gold_necklace_1791279275685.jpg',
    grossWeight: 68.4,
    stoneWeight: 3.1,
    netWeight: 65.3,
    metalType: 'gold',
    purity: '22K',
    fineWeight: 59.81,
    makingChargeType: 'per_gram',
    makingChargeValue: 850,
    wastagePercent: 2.0,
    stoneCharges: 18500,
    purchaseCost: 420000,
    sellingPrice: 535200,
    gemstones: [
      {
        type: 'Ruby',
        weightCarat: 6.2,
        color: 'Pigeon Blood Red',
        pieces: 24,
        estimatedValue: 18500,
      },
    ],
    status: 'available',
    location: 'main_counter',
    stockCount: 1,
    supplierId: 'sup_coimbatore_chains',
    createdAt: '2024-01-10T10:00:00.000Z',
    updatedAt: '2024-01-10T10:00:00.000Z',
    lastMovedAt: '2024-01-10T10:00:00.000Z',
  },
  {
    id: 'prod_dia_003',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'DIA-RNG-18K-105',
    barcode: '890124801125',
    huid: 'HUID-3C44K8',
    name: 'Celeste 1.5ct Solitaire Platinum & 18K Diamond Ring',
    category: 'diamond',
    subcategory: 'ring',
    collection: 'Solitaire',
    description: 'GIA certified 1.50 carat round brilliant solitaire in four-prong platinum and 18K white gold band.',
    imageUrl: '/src/assets/images/diamond_bridal_rings_1791279291364.jpg',
    grossWeight: 5.8,
    stoneWeight: 0.3,
    netWeight: 5.5,
    metalType: 'diamond',
    purity: '18K',
    fineWeight: 4.12,
    makingChargeType: 'fixed',
    makingChargeValue: 12500,
    wastagePercent: 0,
    stoneCharges: 285000,
    purchaseCost: 260000,
    sellingPrice: 338000,
    diamonds: [
      {
        carat: 1.5,
        cut: 'Round',
        color: 'E',
        clarity: 'VVS1',
        pieces: 1,
        certificateLab: 'GIA',
        certificateNumber: 'GIA-6429188402',
        estimatedValue: 285000,
      },
    ],
    status: 'available',
    location: 'safe_locker',
    stockCount: 1,
    supplierId: 'sup_surat_diamonds',
    createdAt: '2024-02-14T11:00:00.000Z',
    updatedAt: '2024-02-14T11:00:00.000Z',
    lastMovedAt: '2024-02-14T11:00:00.000Z',
  },
  {
    id: 'prod_slv_004',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'SLV-BNG-925-220',
    barcode: '890124801126',
    name: 'Tarangini Handcrafted 925 Silver Filigree Bangles (Pair)',
    category: 'silver',
    subcategory: 'bangle',
    collection: 'Heritage',
    description: 'Authentic Cuttack Tarakasi filigree work in 925 sterling silver with oxidized antique patina.',
    imageUrl: '/src/assets/images/silver_filigree_bangles_1791279305599.jpg',
    grossWeight: 48.0,
    stoneWeight: 0,
    netWeight: 48.0,
    metalType: 'silver',
    purity: '925',
    fineWeight: 44.4,
    makingChargeType: 'per_gram',
    makingChargeValue: 45,
    wastagePercent: 3.0,
    stoneCharges: 0,
    purchaseCost: 4800,
    sellingPrice: 6600,
    status: 'available',
    location: 'main_counter',
    stockCount: 4,
    supplierId: 'sup_cuttack_artisans',
    createdAt: '2024-02-20T10:00:00.000Z',
    updatedAt: '2024-02-20T10:00:00.000Z',
    lastMovedAt: '2024-02-20T10:00:00.000Z',
  },
  {
    id: 'prod_gld_005',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'GLD-JHK-22K-319',
    barcode: '890124801127',
    huid: 'HUID-4F11Q9',
    name: 'Mayur 22K Peacock Chandelier Jhumkas',
    category: 'gold',
    subcategory: 'jhumka',
    collection: 'Festive',
    description: 'Traditional bell-shaped jhumkas with hand-carved peacock motifs and seed pearl droplets.',
    imageUrl: '/src/assets/images/temple_gold_necklace_1791279275685.jpg',
    grossWeight: 22.5,
    stoneWeight: 1.5,
    netWeight: 21.0,
    metalType: 'gold',
    purity: '22K',
    fineWeight: 19.23,
    makingChargeType: 'percentage',
    makingChargeValue: 12,
    wastagePercent: 1.0,
    stoneCharges: 4500,
    purchaseCost: 135000,
    sellingPrice: 168400,
    status: 'available',
    location: 'main_counter',
    stockCount: 2,
    supplierId: 'sup_rajkot_goldsmiths',
    createdAt: '2023-11-05T10:00:00.000Z', // Dead stock candidate (>90 days)
    updatedAt: '2023-11-05T10:00:00.000Z',
    lastMovedAt: '2023-11-05T10:00:00.000Z',
  },
  {
    id: 'prod_plt_006',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'PLT-BND-950-088',
    barcode: '890124801128',
    name: 'Aeterna Platinum 950 Couple Wedding Bands',
    category: 'platinum',
    subcategory: 'ring',
    collection: 'Modern Minimal',
    description: 'Satin finish 950 pure platinum wedding rings with comfort-fit curved edges.',
    imageUrl: '/src/assets/images/diamond_bridal_rings_1791279291364.jpg',
    grossWeight: 14.2,
    stoneWeight: 0,
    netWeight: 14.2,
    metalType: 'platinum',
    purity: '950',
    fineWeight: 13.49,
    makingChargeType: 'per_gram',
    makingChargeValue: 650,
    wastagePercent: 1.0,
    stoneCharges: 0,
    purchaseCost: 46000,
    sellingPrice: 56900,
    status: 'available',
    location: 'safe_locker',
    stockCount: 1,
    supplierId: 'sup_platinum_guild',
    createdAt: '2024-02-01T10:00:00.000Z',
    updatedAt: '2024-02-01T10:00:00.000Z',
    lastMovedAt: '2024-02-01T10:00:00.000Z',
  },
  {
    id: 'prod_1gm_007',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: '1GM-MNG-GLD-019',
    barcode: '890124801129',
    name: 'Shree 1-Gram Gold Micro-Plated Daily Mangalsutra',
    category: 'one_gram',
    subcategory: 'mangalsutra',
    collection: 'Daily Wear',
    description: 'Micro-gold plated brass core mangalsutra with black onyx beads and CZ diamond pendant. 1-year color warranty.',
    imageUrl: '/src/assets/images/hero_bridal_jewellery_1791279259716.jpg',
    grossWeight: 16.0,
    stoneWeight: 2.0,
    netWeight: 14.0,
    metalType: 'one_gram',
    purity: '1-Gram Plated',
    fineWeight: 0,
    makingChargeType: 'fixed',
    makingChargeValue: 0,
    wastagePercent: 0,
    stoneCharges: 0,
    purchaseCost: 1100,
    sellingPrice: 2499,
    status: 'available',
    location: 'main_counter',
    stockCount: 15,
    supplierId: 'sup_bombay_imitation',
    createdAt: '2024-03-05T10:00:00.000Z',
    updatedAt: '2024-03-05T10:00:00.000Z',
    lastMovedAt: '2024-03-05T10:00:00.000Z',
  },
  {
    id: 'prod_gem_008',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    sku: 'GEM-RUB-BUR-044',
    barcode: '890124801130',
    name: 'Manikya 4.25 Carat Natural Burmese Ruby Ring in 18K Gold',
    category: 'gemstone',
    subcategory: 'ring',
    collection: 'Heritage',
    description: 'Unheated royal pigeon-blood Burmese ruby certified by IGI, set in sacred Vedic design 18K yellow gold.',
    imageUrl: '/src/assets/images/temple_gold_necklace_1791279275685.jpg',
    grossWeight: 8.4,
    stoneWeight: 0.85,
    netWeight: 7.55,
    metalType: 'gemstone',
    purity: '18K',
    fineWeight: 5.66,
    makingChargeType: 'fixed',
    makingChargeValue: 8000,
    wastagePercent: 0,
    stoneCharges: 145000,
    purchaseCost: 130000,
    sellingPrice: 198000,
    gemstones: [
      {
        type: 'Ruby',
        weightCarat: 4.25,
        color: 'Deep Vivid Red',
        pieces: 1,
        treatment: 'Unheated Natural',
        certificateNumber: 'IGI-G398201',
        estimatedValue: 145000,
      },
    ],
    status: 'available',
    location: 'safe_locker',
    stockCount: 1,
    supplierId: 'sup_jaipur_gems',
    createdAt: '2024-01-25T10:00:00.000Z',
    updatedAt: '2024-01-25T10:00:00.000Z',
    lastMovedAt: '2024-01-25T10:00:00.000Z',
  },
];

// Initial Customers
const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust_001',
    orgId: 'org_swarna_jewels',
    name: 'Priya Mukherjee',
    phone: '+91 98190 23456',
    email: 'priya.m@gmail.com',
    address: 'Flat 702, Sea Green Apts, Worli Sea Face',
    city: 'Mumbai',
    pincode: '400030',
    panNumber: 'ABCDE1234F',
    budgetRange: '₹1,50,000 - ₹5,00,000',
    preferredCategory: 'gold',
    totalPurchases: 485000,
    orderCount: 7,
    loyaltyPoints: 4850,
    lastPurchaseDate: '2024-02-10T14:30:00.000Z',
    notes: 'Prefers antique temple jewellery and 22K bridal designs for family weddings.',
    createdAt: '2023-08-12T10:00:00.000Z',
  },
  {
    id: 'cust_002',
    orgId: 'org_swarna_jewels',
    name: 'Rajesh Kulkarni',
    phone: '+91 98200 98765',
    email: 'rajesh.k@rediffmail.com',
    address: '14, Prabhat Colony, Santacruz East',
    city: 'Mumbai',
    pincode: '400055',
    budgetRange: '₹50,000 - ₹1,50,000',
    preferredCategory: 'silver',
    totalPurchases: 112000,
    orderCount: 4,
    loyaltyPoints: 1120,
    lastPurchaseDate: '2024-02-28T16:00:00.000Z',
    notes: 'Buys silver coins for Diwali and silver utensils for puja ceremonies.',
    createdAt: '2023-10-02T10:00:00.000Z',
  },
  {
    id: 'cust_003',
    orgId: 'org_swarna_jewels',
    name: 'Sunita Singhania',
    phone: '+91 98333 44556',
    email: 'sunita.singhania@yahoo.co.in',
    address: 'Villa 9, Juhu Tara Road',
    city: 'Mumbai',
    pincode: '400049',
    panNumber: 'XYZPS9988G',
    budgetRange: '₹5,00,000 - ₹20,00,000',
    preferredCategory: 'diamond',
    totalPurchases: 1240000,
    orderCount: 5,
    loyaltyPoints: 12400,
    lastPurchaseDate: '2024-01-18T12:00:00.000Z',
    notes: 'High net worth client. Prefers D/E color VVS diamonds and emerald necklace suites.',
    createdAt: '2023-06-20T10:00:00.000Z',
  },
  {
    id: 'cust_004',
    orgId: 'org_swarna_jewels',
    name: 'Meera & Amit Verma',
    phone: '+91 98701 12345',
    email: 'verma.wedding24@gmail.com',
    city: 'Mumbai',
    budgetRange: '₹3,00,000 - ₹6,00,000',
    preferredCategory: 'gold',
    totalPurchases: 0,
    orderCount: 0,
    loyaltyPoints: 0,
    notes: 'Bridal consultation completed on Feb 22. Quotation of ₹4.2L sent. Pending follow-up.',
    createdAt: '2024-02-22T10:00:00.000Z',
  },
];

// Initial Suppliers
const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'sup_jaipur_gems',
    orgId: 'org_swarna_jewels',
    name: 'Kothari Gem Palace',
    companyName: 'Kothari Precious Gems & Polki Ltd',
    phone: '+91 94140 12345',
    email: 'orders@kotharigems.in',
    address: 'Johari Bazaar, Jaipur, Rajasthan',
    gstin: '08AAFCK1122D1ZP',
    categoriesSupplied: ['gemstone', 'diamond', 'gold'],
    totalPurchased: 1850000,
    outstandingBalance: 120000,
    createdAt: '2023-01-10T10:00:00.000Z',
  },
  {
    id: 'sup_coimbatore_chains',
    orgId: 'org_swarna_jewels',
    name: 'Sri Krishna Bullion & Chains',
    companyName: 'Sri Krishna Gold Jewellery Works',
    phone: '+91 94420 54321',
    address: 'Cross-cut Road, Coimbatore, Tamil Nadu',
    gstin: '33AAECS5544K1ZR',
    categoriesSupplied: ['gold'],
    totalPurchased: 2450000,
    outstandingBalance: 340000,
    createdAt: '2023-02-15T10:00:00.000Z',
  },
  {
    id: 'sup_surat_diamonds',
    orgId: 'org_swarna_jewels',
    name: 'Dharmanandan Diamond Crafts',
    companyName: 'Dharmanandan Exports LLP',
    phone: '+91 98251 77889',
    email: 'sales@dharmanandan.com',
    address: 'Surat Diamond Bourse, Khajod, Surat',
    gstin: '24AABFD8899M1ZQ',
    categoriesSupplied: ['diamond', 'platinum'],
    totalPurchased: 3100000,
    outstandingBalance: 0,
    createdAt: '2023-03-01T10:00:00.000Z',
  },
];

// Initial Karigar Jobs
const INITIAL_KARIGAR_JOBS: KarigarJob[] = [
  {
    id: 'kj_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    jobOrderNumber: 'JOB-2024-019',
    karigarName: 'Bablu Pal',
    karigarPhone: '+91 98207 77665',
    customerName: 'Priya Mukherjee',
    designName: 'Custom 22K Peacock Waistband (Kamarbandh)',
    category: 'gold',
    purity: '22K',
    description: 'Traditional South Indian kamarbandh with fine ghungroo balls and ruby accents.',
    issuedMetalWeight: 85.0, // 85 grams of 22K gold
    expectedFinishedWeight: 83.3, // 2% normal wastage allowed = 1.7g
    actualFinishedWeight: 83.1,
    wastageAllowedPercent: 2.0,
    scrapReturnedWeight: 0.15,
    weightVariance: -0.05,
    hasAnomaly: false,
    labourCharges: 28000,
    dueDate: '2024-03-20',
    status: 'in_production',
    startedAt: '2024-03-02T10:00:00.000Z',
  },
  {
    id: 'kj_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    jobOrderNumber: 'JOB-2024-014',
    karigarName: 'Nirmal Da (Calcutta Karigar)',
    karigarPhone: '+91 98208 44331',
    customerName: 'Sunita Singhania',
    designName: '18K White Gold Choker Base for Solitaire Drops',
    category: 'diamond',
    purity: '18K',
    description: 'Precision cast articulated choker links for prong-set diamonds.',
    issuedMetalWeight: 42.0,
    expectedFinishedWeight: 41.16, // allowed 2% wastage
    actualFinishedWeight: 39.8, // 1.36g missing beyond expected tolerance!
    wastageAllowedPercent: 2.0,
    scrapReturnedWeight: 0.2,
    weightVariance: -1.16,
    hasAnomaly: true,
    anomalyNotes: 'Unusual variance detected: Finished weight is 1.16g below tolerance threshold. Karigar reported crucible spillage during secondary casting.',
    labourCharges: 14500,
    dueDate: '2024-03-08',
    status: 'qc_check',
    startedAt: '2024-02-25T10:00:00.000Z',
  },
];

// Initial Repairs
const INITIAL_REPAIRS: RepairJob[] = [
  {
    id: 'rep_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    repairNumber: 'REP-2024-082',
    customerName: 'Priya Mukherjee',
    customerPhone: '+91 98190 23456',
    itemDescription: '22K Gold Rope Chain (24 inches)',
    category: 'gold',
    issueDescription: 'Clasp lock broken and 2 links snapped near the pendant hook.',
    grossWeight: 18.4,
    estimatedCost: 1850,
    actualCost: 1850,
    assignedTo: 'Bablu Pal',
    status: 'ready',
    receivedDate: '2024-03-01T11:00:00.000Z',
    expectedDeliveryDate: '2024-03-06T18:00:00.000Z',
    notes: 'Laser soldering completed. Polished and sonic cleaned.',
  },
  {
    id: 'rep_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    repairNumber: 'REP-2024-085',
    customerName: 'Rajesh Kulkarni',
    customerPhone: '+91 98200 98765',
    itemDescription: 'Silver Pooja Thali (925 Silver)',
    category: 'silver',
    issueDescription: 'Dent repair and deep anti-tarnish restoration.',
    grossWeight: 385.0,
    estimatedCost: 1200,
    actualCost: 0,
    assignedTo: 'Ketan Mistry',
    status: 'repairing',
    receivedDate: '2024-03-04T15:00:00.000Z',
    expectedDeliveryDate: '2024-03-10T17:00:00.000Z',
  },
];

// Initial Old Gold Exchange
const INITIAL_EXCHANGES: OldGoldExchange[] = [
  {
    id: 'ex_001',
    customerId: 'cust_001',
    customerName: 'Priya Mukherjee',
    date: '2024-02-10T14:00:00.000Z',
    itemDescription: 'Old Family 20K Hollow Bangles (2 pcs)',
    grossWeight: 24.5,
    stoneDeductionWeight: 1.2, // wax/lac inside hollow bangles
    netWeight: 23.3,
    testedPurity: '87.5% (21 Karat equivalent via XRF)',
    fineMetalWeight: 20.38,
    currentRatePerGram: 6857,
    meltingLossPercent: 2.0,
    calculatedValue: 136950,
    approvedValue: 136950,
    status: 'settled',
    testedBy: 'Vikram Seth (Manager)',
  },
];

// Initial Sales
const INITIAL_SALES: Sale[] = [
  {
    id: 'sale_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    invoiceNumber: 'INV-2024-0418',
    date: '2024-02-10T14:30:00.000Z',
    customerId: 'cust_001',
    customerName: 'Priya Mukherjee',
    customerPhone: '+91 98190 23456',
    items: [
      {
        productId: 'prod_gld_002',
        productName: 'Padmavathi Nakshi Antique Temple Gold Necklace',
        sku: 'GLD-TMP-22K-412',
        category: 'gold',
        purity: '22K',
        grossWeight: 68.4,
        netWeight: 65.3,
        metalRate: 6857,
        metalValue: 447762,
        makingCharges: 55505,
        stoneCharges: 18500,
        taxableAmount: 521767,
        gstPercent: 3,
        gstAmount: 15653,
        totalAmount: 537420,
        huid: 'HUID-9B22M4',
      },
    ],
    subtotal: 521767,
    makingChargesTotal: 55505,
    discountAmount: 10000,
    gstTotal: 15353,
    exchangeValueDeduction: 136950,
    grandTotal: 390170, // 527120 - 136950 exchange
    amountPaid: 390170,
    balanceDue: 0,
    paymentStatus: 'paid',
    payments: [
      {
        id: 'pay_001_a',
        method: 'exchange_adjustment',
        amount: 136950,
        date: '2024-02-10T14:30:00.000Z',
        referenceNumber: 'EX-001',
      },
      {
        id: 'pay_001_b',
        method: 'upi',
        amount: 200000,
        date: '2024-02-10T14:30:00.000Z',
        referenceNumber: 'UPI/HDFC/4041289',
      },
      {
        id: 'pay_001_c',
        method: 'card',
        amount: 190170,
        date: '2024-02-10T14:30:00.000Z',
        referenceNumber: 'HDFC-POS-8991',
      },
    ],
    salespersonId: 'user_salesperson',
    salespersonName: 'Ananya Sharma',
  },
];

// Initial Digital Jewellery Passport
const INITIAL_PASSPORTS: DigitalPassport[] = [
  {
    jewelleryId: 'PASSPORT-SWARNA-2024-TMP-9B22M4',
    productId: 'prod_gld_002',
    productName: 'Padmavathi Nakshi Antique Temple Gold Necklace',
    category: 'gold',
    purity: '22K (916 BIS Hallmark)',
    grossWeight: 68.4,
    netWeight: 65.3,
    huid: 'HUID-9B22M4',
    hallmarkCenter: 'Mumbai Zaveri BIS Hallmarking Center #12',
    purchaseDate: '2024-02-10',
    invoiceNumber: 'INV-2024-0418',
    storeName: 'Swarna Heritage Jewellers, Zaveri Bazaar',
    warrantyValidUntil: '2029-02-10 (5-Year Free Polishing & Lifetime Buyback)',
    serviceHistory: [
      {
        date: '2024-02-10',
        type: 'Original Purchase & Hallmarking Verification',
        notes: 'Sold to registered patron. XRF purity 91.68% verified.',
      },
    ],
  },
];

// Initial Appointments
const INITIAL_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    customerName: 'Meera & Amit Verma',
    customerPhone: '+91 98701 12345',
    customerEmail: 'verma.wedding24@gmail.com',
    type: 'bridal_consultation',
    date: '2024-03-08',
    timeSlot: '15:00 - 16:30',
    status: 'confirmed',
    notes: 'Bridal trousseau selection. Looking for matching choker and jhumkas in 22K gold.',
    assignedStaff: 'Ananya Sharma',
  },
  {
    id: 'apt_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    customerName: 'Kunal Singhal',
    customerPhone: '+91 98200 44551',
    type: 'exchange_evaluation',
    date: '2024-03-09',
    timeSlot: '11:30 - 12:30',
    status: 'pending',
    notes: 'Wants to melt grandmother ancestral gold necklace for new diamond solitaire pendant.',
  },
];

// Initial Expenses
const INITIAL_EXPENSES: Expense[] = [
  {
    id: 'exp_001',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    date: '2024-03-01',
    category: 'rent',
    title: 'Showroom Lease - March 2024',
    amount: 145000,
    paymentMode: 'bank_transfer',
    paidTo: 'Zaveri Properties Trust',
    receiptNumber: 'RENT-ZB-0324',
  },
  {
    id: 'exp_002',
    orgId: 'org_swarna_jewels',
    branchId: 'branch_flagship_zaveri',
    date: '2024-03-02',
    category: 'electricity',
    title: 'Showroom Air Conditioning & Spotlights Power Bill',
    amount: 28400,
    paymentMode: 'upi',
    paidTo: 'Adani Electricity Mumbai Ltd',
  },
];

// Initial Audit Logs
const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud_001',
    orgId: 'org_swarna_jewels',
    timestamp: '2024-03-01T09:30:00.000Z',
    userId: 'user_owner',
    userName: 'Ramesh Zaveri',
    userRole: 'owner',
    action: 'RATE_UPDATE',
    entityType: 'rate',
    entityId: 'rate_today',
    previousValue: 'Gold 22K: ₹6,820/g',
    newValue: 'Gold 22K: ₹6,857/g',
    details: 'Daily market bullion rate updated in alignment with IBJA opening quote.',
  },
  {
    id: 'aud_002',
    orgId: 'org_swarna_jewels',
    timestamp: '2024-02-10T14:30:00.000Z',
    userId: 'user_salesperson',
    userName: 'Ananya Sharma',
    userRole: 'salesperson',
    action: 'SALE_COMPLETED',
    entityType: 'sale',
    entityId: 'sale_001',
    newValue: 'Invoice INV-2024-0418 generated for ₹3,90,170',
    details: 'Sale completed with Old Gold exchange deduction of ₹1,36,950.',
  },
];

// Helper to safely read from localStorage
function getStored<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

function setStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event('storage-updated'));
  } catch (err) {
    console.error('Storage save error:', err);
  }
}

// Ensure default data exists
export function initializeStorage(): void {
  if (!localStorage.getItem(STORAGE_KEYS.ORGS)) {
    setStored(STORAGE_KEYS.ORGS, [INITIAL_ORG]);
  }
  if (!localStorage.getItem(STORAGE_KEYS.BRANCHES)) {
    setStored(STORAGE_KEYS.BRANCHES, INITIAL_BRANCHES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
    setStored(STORAGE_KEYS.USERS, INITIAL_USERS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.RATES)) {
    setStored(STORAGE_KEYS.RATES, INITIAL_RATES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.PRODUCTS)) {
    setStored(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
  } else {
    // Backfill any products that lack storefront visibility or tax flags
    const prods = getStored<Product[]>(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
    let changed = false;
    prods.forEach((p) => {
      if (p.showOnline === undefined) {
        p.showOnline = true;
        p.allowBooking = true;
        p.isFeatured = p.collection === 'Bridal' || p.collection === 'Solitaire';
        p.showPriceOnline = true;
        p.showWeightOnline = true;
        p.taxApplicable = true;
        changed = true;
      }
    });
    if (changed) setStored(STORAGE_KEYS.PRODUCTS, prods);
  }
  if (!localStorage.getItem(STORAGE_KEYS.CUSTOMERS)) {
    setStored(STORAGE_KEYS.CUSTOMERS, INITIAL_CUSTOMERS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.SALES)) {
    setStored(STORAGE_KEYS.SALES, INITIAL_SALES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.SUPPLIERS)) {
    setStored(STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.EXCHANGES)) {
    setStored(STORAGE_KEYS.EXCHANGES, INITIAL_EXCHANGES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.KARIGAR_JOBS)) {
    setStored(STORAGE_KEYS.KARIGAR_JOBS, INITIAL_KARIGAR_JOBS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.REPAIRS)) {
    setStored(STORAGE_KEYS.REPAIRS, INITIAL_REPAIRS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.APPOINTMENTS)) {
    setStored(STORAGE_KEYS.APPOINTMENTS, INITIAL_APPOINTMENTS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.EXPENSES)) {
    setStored(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.PASSPORTS)) {
    setStored(STORAGE_KEYS.PASSPORTS, INITIAL_PASSPORTS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS)) {
    setStored(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.CATEGORIES)) {
    setStored(STORAGE_KEYS.CATEGORIES, INITIAL_CATEGORIES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.BOOKINGS)) {
    setStored(STORAGE_KEYS.BOOKINGS, INITIAL_BOOKINGS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.KARIGAR_PROFILES)) {
    setStored(STORAGE_KEYS.KARIGAR_PROFILES, INITIAL_KARIGAR_PROFILES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.TAX_SETTINGS)) {
    setStored(STORAGE_KEYS.TAX_SETTINGS, INITIAL_TAX_SETTINGS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.STORE_SETTINGS)) {
    setStored(STORAGE_KEYS.STORE_SETTINGS, INITIAL_STORE_SETTINGS);
  }

  // Ensure current organization & store settings match New Tehare Jewellers
  const orgs = getStored<Organization[]>(STORAGE_KEYS.ORGS, [INITIAL_ORG]);
  if (orgs.length > 0 && (orgs[0].name.includes('Swarna') || orgs[0].name.includes('Ramesh'))) {
    orgs[0].name = 'New Tehare Jewellers';
    setStored(STORAGE_KEYS.ORGS, orgs);
  }
  const storeSettings = getStored<StorefrontSettings>(STORAGE_KEYS.STORE_SETTINGS, INITIAL_STORE_SETTINGS);
  if (storeSettings && (storeSettings.storeName.includes('Swarna') || storeSettings.storeName.includes('Ramesh'))) {
    storeSettings.storeName = 'New Tehare Jewellers';
    storeSettings.tagline = 'Book Online • Collect From Shop';
    setStored(STORAGE_KEYS.STORE_SETTINGS, storeSettings);
  }
}

// Reset data to pristine demo state
export function resetDemoData(): void {
  setStored(STORAGE_KEYS.ORGS, [INITIAL_ORG]);
  setStored(STORAGE_KEYS.BRANCHES, INITIAL_BRANCHES);
  setStored(STORAGE_KEYS.USERS, INITIAL_USERS);
  setStored(STORAGE_KEYS.RATES, INITIAL_RATES);
  setStored(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
  setStored(STORAGE_KEYS.CUSTOMERS, INITIAL_CUSTOMERS);
  setStored(STORAGE_KEYS.SALES, INITIAL_SALES);
  setStored(STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS);
  setStored(STORAGE_KEYS.EXCHANGES, INITIAL_EXCHANGES);
  setStored(STORAGE_KEYS.KARIGAR_JOBS, INITIAL_KARIGAR_JOBS);
  setStored(STORAGE_KEYS.REPAIRS, INITIAL_REPAIRS);
  setStored(STORAGE_KEYS.APPOINTMENTS, INITIAL_APPOINTMENTS);
  setStored(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
  setStored(STORAGE_KEYS.PASSPORTS, INITIAL_PASSPORTS);
  setStored(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  setStored(STORAGE_KEYS.CATEGORIES, INITIAL_CATEGORIES);
  setStored(STORAGE_KEYS.BOOKINGS, INITIAL_BOOKINGS);
  setStored(STORAGE_KEYS.KARIGAR_PROFILES, INITIAL_KARIGAR_PROFILES);
  setStored(STORAGE_KEYS.TAX_SETTINGS, INITIAL_TAX_SETTINGS);
  setStored(STORAGE_KEYS.STORE_SETTINGS, INITIAL_STORE_SETTINGS);
  setStored(STORAGE_KEYS.PURCHASES, []);
  setStored(STORAGE_KEYS.MOVEMENTS, []);
}

// Organization & Branches
export function getOrganizations(): Organization[] {
  return getStored(STORAGE_KEYS.ORGS, [INITIAL_ORG]);
}

export function getBranches(orgId?: string): Branch[] {
  const branches = getStored<Branch[]>(STORAGE_KEYS.BRANCHES, INITIAL_BRANCHES);
  return orgId ? branches.filter((b) => b.orgId === orgId) : branches;
}

export function saveBranch(branch: Branch): void {
  const list = getBranches();
  const idx = list.findIndex((b) => b.id === branch.id);
  if (idx >= 0) list[idx] = branch;
  else list.push(branch);
  setStored(STORAGE_KEYS.BRANCHES, list);
}

// Metal Rates
export function getMetalRates(): MetalRates {
  return getStored<MetalRates>(STORAGE_KEYS.RATES, INITIAL_RATES);
}

export function updateMetalRates(newRates: MetalRates, userName = 'Admin'): void {
  const current = getMetalRates();
  setStored(STORAGE_KEYS.RATES, newRates);
  addAuditLog({
    orgId: INITIAL_ORG.id,
    userId: 'current_user',
    userName,
    userRole: 'owner',
    action: 'RATE_UPDATE',
    entityType: 'rate',
    entityId: newRates.id || newRates.shopId || 'rates',
    previousValue: `Gold 22k: ₹${current.gold22k}/g, Silver 925: ₹${current.silver925}/g`,
    newValue: `Gold 22k: ₹${newRates.gold22k}/g, Silver 925: ₹${newRates.silver925}/g`,
    details: 'Daily metal rates updated.',
  });
}

// Products
export function getProducts(branchId?: string): Product[] {
  const products = getStored<Product[]>(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
  return branchId ? products.filter((p) => p.branchId === branchId) : products;
}

export function saveProduct(product: Product): void {
  const list = getProducts();
  const idx = list.findIndex((p) => p.id === product.id);
  if (idx >= 0) {
    list[idx] = product;
  } else {
    list.unshift(product);
  }
  setStored(STORAGE_KEYS.PRODUCTS, list);
}

export function updateProductStock(
  productId: string,
  status: Product['status'],
  location: Product['location'],
  reason: string,
  user: User
): void {
  const list = getProducts();
  const prod = list.find((p) => p.id === productId);
  if (!prod) return;

  const movement: InventoryMovement = {
    id: `mov_${Date.now()}`,
    orgId: prod.orgId,
    productId: prod.id,
    productName: prod.name,
    sku: prod.sku,
    fromLocation: prod.location,
    toLocation: location,
    fromStatus: prod.status,
    toStatus: status,
    reason,
    performedBy: user.name,
    timestamp: new Date().toISOString(),
  };

  prod.status = status;
  prod.location = location;
  prod.lastMovedAt = new Date().toISOString();
  setStored(STORAGE_KEYS.PRODUCTS, list);

  const movements = getInventoryMovements();
  movements.unshift(movement);
  setStored(STORAGE_KEYS.MOVEMENTS, movements);

  addAuditLog({
    orgId: prod.orgId || prod.shopId || 'shop_tehare',
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'STOCK_MOVEMENT',
    entityType: 'inventory',
    entityId: prod.id,
    previousValue: `${movement.fromLocation} (${movement.fromStatus})`,
    newValue: `${movement.toLocation} (${movement.toStatus})`,
    details: `Stock movement: ${reason}`,
  });
}

export function getInventoryMovements(): InventoryMovement[] {
  return getStored<InventoryMovement[]>(STORAGE_KEYS.MOVEMENTS, []);
}

// Customers
export function getCustomers(): Customer[] {
  return getStored<Customer[]>(STORAGE_KEYS.CUSTOMERS, INITIAL_CUSTOMERS);
}

export function saveCustomer(customer: Customer): void {
  const list = getCustomers();
  const idx = list.findIndex((c) => c.id === customer.id);
  if (idx >= 0) list[idx] = customer;
  else list.unshift(customer);
  setStored(STORAGE_KEYS.CUSTOMERS, list);
}

// Sales & POS
export function getSales(branchId?: string): Sale[] {
  const sales = getStored<Sale[]>(STORAGE_KEYS.SALES, INITIAL_SALES);
  return branchId ? sales.filter((s) => s.branchId === branchId) : sales;
}

export function completeSale(sale: Sale, user: User): void {
  const sales = getSales();
  sales.unshift(sale);
  setStored(STORAGE_KEYS.SALES, sales);

  // Mark purchased products as 'sold'
  const products = getProducts();
  sale.items.forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (prod) {
      prod.status = 'sold';
      prod.stockCount = Math.max(0, prod.stockCount - 1);
      prod.lastMovedAt = new Date().toISOString();
    }
  });
  setStored(STORAGE_KEYS.PRODUCTS, products);

  // Update customer purchase metrics
  const customers = getCustomers();
  const cust = customers.find((c) => c.id === sale.customerId);
  if (cust) {
    cust.totalPurchases += sale.grandTotal;
    cust.orderCount += 1;
    cust.loyaltyPoints += Math.floor(sale.grandTotal / 100);
    cust.lastPurchaseDate = sale.date;
    setStored(STORAGE_KEYS.CUSTOMERS, customers);
  }

  // Create Digital Passport for each hallmarked item
  const passports = getDigitalPassports();
  sale.items.forEach((item) => {
    if (item.huid) {
      passports.unshift({
        jewelleryId: `PASSPORT-${item.huid}`,
        productId: item.productId,
        productName: item.productName,
        category: (item.category as any),
        purity: `${item.purity} BIS Hallmark`,
        grossWeight: item.grossWeight,
        netWeight: item.netWeight,
        huid: item.huid,
        hallmarkCenter: 'BIS Approved Assaying Bureau',
        purchaseDate: sale.date.split('T')[0],
        invoiceNumber: sale.invoiceNumber,
        storeName: 'New Tehare Jewellers',
        warrantyValidUntil: '5 Years Free Care & Lifetime Exchange Guarantee',
        serviceHistory: [
          {
            date: sale.date.split('T')[0],
            type: 'Initial Purchase',
            notes: `Purchased under Invoice ${sale.invoiceNumber}`,
          },
        ],
      });
    }
  });
  setStored(STORAGE_KEYS.PASSPORTS, passports);

  // If old gold exchange was deducted, automatically persist to exchanges ledger
  if (sale.exchangeValueDeduction && sale.exchangeValueDeduction > 0) {
    const exchanges = getExchanges();
    exchanges.unshift({
      id: `ex_${Date.now()}`,
      saleId: sale.id,
      customerId: sale.customerId,
      customerName: sale.customerName,
      date: sale.date.split('T')[0],
      itemDescription: 'Old Gold Ornaments (Exchange credited in POS billing)',
      grossWeight: 10,
      stoneDeductionWeight: 0,
      netWeight: 10,
      testedPurity: '91.6% (22K)',
      fineMetalWeight: 9.16,
      currentRatePerGram: 6857,
      meltingLossPercent: 2.0,
      calculatedValue: sale.exchangeValueDeduction,
      approvedValue: sale.exchangeValueDeduction,
      status: 'settled',
      testedBy: user.name,
    });
    setStored(STORAGE_KEYS.EXCHANGES, exchanges);
  }

  addAuditLog({
    orgId: sale.orgId || sale.shopId || 'shop_tehare',
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'SALE_COMPLETED',
    entityType: 'sale',
    entityId: sale.id,
    newValue: `Invoice: ${sale.invoiceNumber}, Amount: ₹${sale.grandTotal}`,
    details: `Sale to ${sale.customerName} via ${sale.payments.map((p) => p.method).join(', ')}`,
  });
}

// Purchases & Suppliers
export function getSuppliers(): Supplier[] {
  return getStored<Supplier[]>(STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS);
}

export function saveSupplier(supplier: Supplier): void {
  const list = getSuppliers();
  const idx = list.findIndex((s) => s.id === supplier.id);
  if (idx >= 0) list[idx] = supplier;
  else list.push(supplier);
  setStored(STORAGE_KEYS.SUPPLIERS, list);
}

export function getPurchases(): Purchase[] {
  return getStored<Purchase[]>(STORAGE_KEYS.PURCHASES, []);
}

export function savePurchase(purchase: Purchase): void {
  const list = getPurchases();
  list.unshift(purchase);
  setStored(STORAGE_KEYS.PURCHASES, list);

  // Update supplier outstanding
  const suppliers = getSuppliers();
  const sup = suppliers.find((s) => s.id === purchase.supplierId);
  if (sup) {
    sup.totalPurchased += purchase.totalAmount;
    sup.outstandingBalance += purchase.balanceDue;
    setStored(STORAGE_KEYS.SUPPLIERS, suppliers);
  }
}

// Old Gold Exchanges
export function getExchanges(): OldGoldExchange[] {
  return getStored<OldGoldExchange[]>(STORAGE_KEYS.EXCHANGES, INITIAL_EXCHANGES);
}

export function saveExchange(exchange: OldGoldExchange): void {
  const list = getExchanges();
  const idx = list.findIndex((e) => e.id === exchange.id);
  if (idx >= 0) list[idx] = exchange;
  else list.unshift(exchange);
  setStored(STORAGE_KEYS.EXCHANGES, list);
}

// Karigar Jobs
export function getKarigarJobs(): KarigarJob[] {
  return getStored<KarigarJob[]>(STORAGE_KEYS.KARIGAR_JOBS, INITIAL_KARIGAR_JOBS);
}

export function saveKarigarJob(job: KarigarJob): void {
  const list = getKarigarJobs();
  const idx = list.findIndex((j) => j.id === job.id);
  if (idx >= 0) list[idx] = job;
  else list.unshift(job);
  setStored(STORAGE_KEYS.KARIGAR_JOBS, list);
}

// Repairs
export function getRepairs(): RepairJob[] {
  return getStored<RepairJob[]>(STORAGE_KEYS.REPAIRS, INITIAL_REPAIRS);
}

export function saveRepair(repair: RepairJob): void {
  const list = getRepairs();
  const idx = list.findIndex((r) => r.id === repair.id);
  if (idx >= 0) list[idx] = repair;
  else list.unshift(repair);
  setStored(STORAGE_KEYS.REPAIRS, list);
}

// Appointments
export function getAppointments(): Appointment[] {
  return getStored<Appointment[]>(STORAGE_KEYS.APPOINTMENTS, INITIAL_APPOINTMENTS);
}

export function saveAppointment(appointment: Appointment): void {
  const list = getAppointments();
  const idx = list.findIndex((a) => a.id === appointment.id);
  if (idx >= 0) list[idx] = appointment;
  else list.unshift(appointment);
  setStored(STORAGE_KEYS.APPOINTMENTS, list);
}

// Expenses
export function getExpenses(): Expense[] {
  return getStored<Expense[]>(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
}

export function saveExpense(expense: Expense): void {
  const list = getExpenses();
  list.unshift(expense);
  setStored(STORAGE_KEYS.EXPENSES, list);
}

// Digital Passports
export function getDigitalPassports(): DigitalPassport[] {
  return getStored<DigitalPassport[]>(STORAGE_KEYS.PASSPORTS, INITIAL_PASSPORTS);
}

// Audit Logs
export function getAuditLogs(): AuditLog[] {
  return getStored<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
}

export function addAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): void {
  const logs = getAuditLogs();
  const newLog: AuditLog = {
    ...log,
    id: `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
  };
  logs.unshift(newLog);
  setStored(STORAGE_KEYS.AUDIT_LOGS, logs);
}

// Seed extra demo transactions if requested
export function generateSyntheticHistory(): void {
  const products = getProducts();
  const customers = getCustomers();
  const sales = getSales();
  const rates = getMetalRates();

  // Create a realistic spread of historical sales over past 60 days
  const now = new Date();
  for (let i = 1; i <= 24; i++) {
    const dayOffset = Math.floor(Math.random() * 60) + 1;
    const saleDate = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    const prod = products[Math.floor(Math.random() * products.length)];
    const cust = customers[Math.floor(Math.random() * customers.length)];

    const taxableAmount = prod.sellingPrice / 1.03;
    const gst = prod.sellingPrice - taxableAmount;

    const synthSale: Sale = {
      id: `synth_sale_${Date.now()}_${i}`,
      orgId: INITIAL_ORG.id,
      branchId: INITIAL_BRANCHES[0].id,
      invoiceNumber: `INV-SYNTH-${2024000 + i}`,
      date: saleDate.toISOString(),
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      items: [
        {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          category: prod.category as MetalCategory,
          purity: prod.purity,
          grossWeight: prod.grossWeight,
          netWeight: prod.netWeight,
          metalRate: rates.gold22k,
          metalValue: Math.round(prod.netWeight * rates.gold22k),
          makingCharges: 4500,
          stoneCharges: prod.stoneCharges,
          taxableAmount: Math.round(taxableAmount),
          gstPercent: 3,
          gstAmount: Math.round(gst),
          totalAmount: prod.sellingPrice,
          huid: prod.huid,
        },
      ],
      subtotal: Math.round(taxableAmount),
      makingChargesTotal: 4500,
      discountAmount: 0,
      gstTotal: Math.round(gst),
      exchangeValueDeduction: 0,
      grandTotal: prod.sellingPrice,
      amountPaid: prod.sellingPrice,
      balanceDue: 0,
      paymentStatus: 'paid',
      payments: [
        {
          id: `pay_synth_${i}`,
          method: i % 2 === 0 ? 'upi' : 'card',
          amount: prod.sellingPrice,
          date: saleDate.toISOString(),
          referenceNumber: `SYNTH-PAY-${1000 + i}`,
        },
      ],
      salespersonId: 'user_salesperson',
      salespersonName: 'Ananya Sharma',
      notes: 'SYNTHETIC DEMO DATA - Generated for historical trend analysis',
    };

    sales.push(synthSale);
  }

  setStored(STORAGE_KEYS.SALES, sales);
}

// ==========================================
// CATEGORIES & SUBCATEGORIES MANAGEMENT
// ==========================================
export function getCategories(): Category[] {
  return getStored<Category[]>(STORAGE_KEYS.CATEGORIES, INITIAL_CATEGORIES);
}

export function saveCategory(category: Category): void {
  const list = getCategories();
  const idx = list.findIndex((c) => c.id === category.id);
  if (idx >= 0) list[idx] = category;
  else list.push(category);
  setStored(STORAGE_KEYS.CATEGORIES, list);
}

export function deleteCategory(categoryId: string): void {
  const list = getCategories().filter((c) => c.id !== categoryId);
  setStored(STORAGE_KEYS.CATEGORIES, list);
}

export function addSubcategory(categoryId: string, subcategoryName: string): void {
  const list = getCategories();
  const cat = list.find((c) => c.id === categoryId);
  if (!cat) return;
  const newSub = {
    id: `sub_${Date.now()}`,
    categoryId,
    name: subcategoryName,
    slug: subcategoryName.toLowerCase().replace(/\s+/g, '-'),
    showOnline: true,
    isActive: true,
  };
  cat.subcategories.push(newSub);
  setStored(STORAGE_KEYS.CATEGORIES, list);
}

export function deleteSubcategory(categoryId: string, subId: string): void {
  const list = getCategories();
  const cat = list.find((c) => c.id === categoryId);
  if (!cat) return;
  cat.subcategories = cat.subcategories.filter((s: any) => s.id !== subId);
  setStored(STORAGE_KEYS.CATEGORIES, list);
}

// ==========================================
// KARIGAR PROFILES (Owner Managed, NO login)
// ==========================================
export function getKarigarProfiles(): KarigarProfile[] {
  return getStored<KarigarProfile[]>(STORAGE_KEYS.KARIGAR_PROFILES, INITIAL_KARIGAR_PROFILES);
}

export function saveKarigarProfile(profile: KarigarProfile): void {
  const list = getKarigarProfiles();
  const idx = list.findIndex((k) => k.id === profile.id);
  if (idx >= 0) list[idx] = profile;
  else list.push(profile);
  setStored(STORAGE_KEYS.KARIGAR_PROFILES, list);
}

// ==========================================
// CUSTOMER ONLINE BOOKINGS (Store Pickup)
// ==========================================
export function getBookings(): CustomerBooking[] {
  return getStored<CustomerBooking[]>(STORAGE_KEYS.BOOKINGS, INITIAL_BOOKINGS);
}

export function saveBooking(booking: CustomerBooking): void {
  const list = getBookings();
  const idx = list.findIndex((b) => b.id === booking.id);
  if (idx >= 0) list[idx] = booking;
  else list.unshift(booking);
  setStored(STORAGE_KEYS.BOOKINGS, list);
}

export function updateBookingStatus(bookingId: string, status: CustomerBooking['status']): void {
  const list = getBookings();
  const booking = list.find((b) => b.id === bookingId);
  if (booking) {
    booking.status = status;
    setStored(STORAGE_KEYS.BOOKINGS, list);
  }
}

// ==========================================
// TAX SETTINGS & STOREFRONT SETTINGS
// ==========================================
export function getTaxSettings(): ShopTaxSettings {
  return getStored<ShopTaxSettings>(STORAGE_KEYS.TAX_SETTINGS, INITIAL_TAX_SETTINGS);
}

export function updateTaxSettings(settings: ShopTaxSettings): void {
  setStored(STORAGE_KEYS.TAX_SETTINGS, settings);
}

export function getStorefrontSettings(): StorefrontSettings {
  return getStored<StorefrontSettings>(STORAGE_KEYS.STORE_SETTINGS, INITIAL_STORE_SETTINGS);
}

export function updateStorefrontSettings(settings: StorefrontSettings): void {
  setStored(STORAGE_KEYS.STORE_SETTINGS, settings);
}

