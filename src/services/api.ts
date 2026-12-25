/**
 * SONAR Client API Service
 * Real multi-tenant PostgreSQL backend HTTP communication.
 * Session bearer tokens stay in memory (never localStorage), paired with HttpOnly SameSite=None cookies.
 */

const ACTIVE_SHOP_SLUG_KEY = 'sonar_active_shop_slug';

let inMemoryAuthToken: string | null = null;

export interface UserDTO {
  id: string;
  uid?: string | null;
  shopId: string;
  branchId?: string;
  name: string;
  email: string;
  phone: string;
  role: 'platform_admin' | 'owner' | 'manager' | 'salesperson' | 'ca';
  status: 'active' | 'inactive';
  mfaEnabled?: boolean;
  mustChangePassword?: boolean;
}

export interface ShopDTO {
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
  status: 'active' | 'suspended' | 'pending';
  plan: 'starter' | 'growth' | 'pro' | 'enterprise';
  createdAt?: string;
  updatedAt?: string;
  productsCount?: number;
  salesCount?: number;
  bookingsCount?: number;
  staffCount?: number;
  activeStaffCount?: number;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  lastLoginAt?: string | null;
  hasActiveSupportGrant?: boolean;
}

export interface AdminUserDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  shopId: string;
  shopName?: string;
  shopSlug?: string;
  branchId: string;
  status: 'active' | 'inactive';
  mfaEnabled: boolean;
  needsInitialClaim?: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface AdminShopDetailsDTO {
  shop: ShopDTO;
  owner: AdminUserDTO | null;
  users: AdminUserDTO[];
  branches: Array<{
    id: string;
    name: string;
    code: string;
    city: string;
    state: string;
    isMain: boolean;
    createdAt: string;
  }>;
  usageStats: {
    productsCount: number;
    salesCount: number;
    bookingsCount: number;
    customersCount: number;
    employeesCount: number;
    activeEmployeesCount: number;
    branchesCount: number;
    lastActivityAt: string | null;
  };
  registrationHistory: any[];
  recentActivity: any[];
  supportGrants: any[];
}

export interface PublicStoreData {
  shop: {
    id?: string;
    name: string;
    slug: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
  };
  settings: {
    storeName: string;
    tagline: string;
    phone: string;
    address: string;
    openingHours: string;
    isEnabled: boolean;
    allowOnlineBookings: boolean;
    reservationDurationHours?: number;
    bookingNotice?: string;
    showLivePrice?: boolean;
    allowAppointments?: boolean;
    showWeightBreakdown?: boolean;
    enableBudgetOptimizer?: boolean;
    pickupPolicyNotice?: string;
  };
  rates: {
    gold24k: number;
    gold22k: number;
    gold18k: number;
    gold14k: number;
    silver999: number;
    silver925: number;
    platinum950: number;
    updatedAt?: string;
  };
  products: any[];
}

export interface UnclaimedAccountDTO {
  id: string;
  name: string;
  email: string;
  role: string;
  shopId: string;
  shopName?: string;
}

export const api = {
  getToken(): string | null {
    return inMemoryAuthToken;
  },

  setToken(token: string) {
    inMemoryAuthToken = token;
  },

  clearToken() {
    inMemoryAuthToken = null;
  },

  getActiveShopSlug(): string {
    return sessionStorage.getItem(ACTIVE_SHOP_SLUG_KEY) || 'new-tehare';
  },

  setActiveShopSlug(slug: string) {
    sessionStorage.setItem(ACTIVE_SHOP_SLUG_KEY, slug);
  },

  async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'SONAR-SPA',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(endpoint, {
      ...options,
      credentials: 'include',
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMsg = data?.error || data?.message || `HTTP error ${response.status}`;
      const err: any = new Error(errorMsg);
      err.status = response.status;
      err.payload = data;
      throw err;
    }

    return data as T;
  },

  // -------------------------------------------------------------
  // AUTHENTICATION, MFA & ONBOARDING
  // -------------------------------------------------------------
  async getSetupStatus() {
    return this.request<{
      needsInitialClaim: boolean;
      platformAdminExists?: boolean;
      platformAdminClaimed?: boolean;
      bootstrapKeyRequired?: boolean;
      unclaimedAccounts: UnclaimedAccountDTO[];
    }>('/api/auth/setup-status');
  },

  async claimInitialAccess(email: string, password: string, bootstrapKey?: string) {
    const res = await this.request<{ token: string; user: UserDTO; shop?: ShopDTO; branch?: any }>(
      '/api/auth/claim-initial-access',
      {
        method: 'POST',
        body: JSON.stringify({ email, password, bootstrapKey }),
      }
    );
    if (res.token) this.setToken(res.token);
    return res;
  },

  async login(email: string, password: string) {
    const res = await this.request<{
      token: string;
      mfaRequired?: boolean;
      user: UserDTO;
      shop?: ShopDTO;
      branch?: any;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) this.setToken(res.token);
    return res;
  },

  async loginWithFirebase(idToken: string) {
    const res = await this.request<{
      token?: string;
      mfaRequired?: boolean;
      needsOnboarding?: boolean;
      profile?: { uid: string; email: string; name: string };
      user?: UserDTO;
      shop?: ShopDTO;
      branch?: any;
    }>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    if (res.token) this.setToken(res.token);
    return res;
  },

  async setupMfa() {
    return this.request<{ secret: string; otpauthUri: string }>('/api/auth/mfa/setup', { method: 'POST' });
  },

  async enableMfa(secret: string, code: string) {
    return this.request<{ message: string }>('/api/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ secret, code }),
    });
  },

  async verifyMfa(code: string) {
    return this.request<{ verified: boolean; user: UserDTO }>('/api/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  async disableMfa(code: string) {
    return this.request<{ message: string }>('/api/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  async getMe() {
    return this.request<{
      user: UserDTO;
      shop?: ShopDTO;
      branch?: any;
      branches?: any[];
      mfaPending?: boolean;
    }>('/api/auth/me');
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const res = await this.request<{ message: string; token: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (res.token) this.setToken(res.token);
    return res;
  },

  async forgotPassword(email: string) {
    return this.request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(token: string, newPassword: string) {
    return this.request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  },

  async registerShop(shopData: {
    shopName: string;
    shopSlug: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    password: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    gstin?: string;
    pan?: string;
    plan?: 'starter' | 'growth' | 'pro' | 'enterprise';
    defaultGstPercent?: number;
    pricingType?: 'tax_inclusive' | 'tax_exclusive';
    staffInvites?: Array<{ name: string; email: string; phone?: string; role: 'salesperson' | 'ca' | 'manager'; password: string }>;
  }) {
    const res = await this.request<{ message: string; token: string; shop: ShopDTO; branch?: any; user: UserDTO }>(
      '/api/auth/register-shop',
      {
        method: 'POST',
        body: JSON.stringify(shopData),
      }
    );
    if (res.token) this.setToken(res.token);
    return res;
  },

  async logoutServer() {
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if session already expired
    } finally {
      this.clearToken();
    }
  },

  // -------------------------------------------------------------
  // PUBLIC STOREFRONT ENDPOINTS (No auth required)
  // -------------------------------------------------------------
  async getPublicStore(slug: string): Promise<PublicStoreData> {
    return this.request<PublicStoreData>(`/api/public/store/${encodeURIComponent(slug)}`);
  },

  async submitStoreBooking(
    slug: string,
    bookingData: {
      productId: string;
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      visitDate: string;
      visitTimeSlot?: string;
      notes?: string;
    }
  ) {
    return this.request<{ message: string; booking: any; verificationPin: string }>(
      `/api/public/store/${encodeURIComponent(slug)}/book`,
      {
        method: 'POST',
        body: JSON.stringify(bookingData),
      }
    );
  },

  async bookPublicAppointment(
    slug: string,
    payload: {
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      type: string;
      date: string;
      timeSlot: string;
      notes?: string;
    }
  ) {
    return this.request<{ appointment: any }>(`/api/public/store/${encodeURIComponent(slug)}/appointments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async lookupBookingVerified(params: { shopSlug: string; bookingNumber: string; phone: string; pin: string }) {
    return this.request<{ bookings: any[] }>('/api/public/bookings/lookup', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async getPublicPassport(slug: string, jewelleryId: string) {
    return this.request<{ passport: any }>(
      `/api/public/store/${encodeURIComponent(slug)}/passport/${encodeURIComponent(jewelleryId)}`
    );
  },

  async getPublicRepair(slug: string, repairNumber: string, phoneLast4: string) {
    return this.request<{ repair: any }>(
      `/api/public/store/${encodeURIComponent(slug)}/repair/${encodeURIComponent(repairNumber)}?phoneLast4=${encodeURIComponent(phoneLast4)}`
    );
  },

  async askPublicStoreAssistant(slug: string, message: string) {
    return this.request<{ reply: string }>(`/api/public/store/${encodeURIComponent(slug)}/assistant`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },

  // -------------------------------------------------------------
  // MULTI-TENANT SHOP ERP APIs
  // -------------------------------------------------------------
  async getShopProducts(
    shopId: string,
    params?: { includeArchived?: boolean; category?: string; status?: string; search?: string }
  ) {
    const qs = new URLSearchParams();
    if (params?.includeArchived) qs.set('includeArchived', 'true');
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return this.request<{ products: any[] }>(`/api/shops/${shopId}/products${q ? `?${q}` : ''}`);
  },

  async lookupProductByBarcode(shopId: string, code: string) {
    return this.request<{ product: any }>(
      `/api/shops/${shopId}/products/barcode/${encodeURIComponent(code.trim())}`
    );
  },

  async getInventorySummary(shopId: string) {
    return this.request<{
      totalActiveProducts: number;
      totalArchivedProducts: number;
      totalStockQuantity: number;
      lowStockCount: number;
      outOfStockCount: number;
      lowStockProducts: any[];
      outOfStockProducts: any[];
      totalGrossWeight: number;
      totalNetWeight: number;
      totalFineWeight: number;
      actualPurchaseCost: number | null;
      estimatedMetalValue: number | null;
      estimatedInventoryValue: number | null;
      valuationHasLiveRates: boolean;
      ratesUpdatedAt: string | null;
      ratesSnapshot: any;
      categoryBreakdown: Array<{
        category: string;
        productCount: number;
        stockQty: number;
        totalNetWeight: number;
        actualPurchaseCost: number | null;
        estimatedValue: number;
      }>;
      recentlyAddedProducts: any[];
      recentMovements: any[];
    }>(`/api/shops/${shopId}/inventory/summary`);
  },

  async saveShopProduct(shopId: string, product: any) {
    if (product.id && !product.id.startsWith('new_') && !product.id.startsWith('prod_new_')) {
      return this.request<{ product: any }>(`/api/shops/${shopId}/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify(product),
      });
    }
    return this.request<{ product: any }>(`/api/shops/${shopId}/products`, {
      method: 'POST',
      body: JSON.stringify(product),
    });
  },

  async duplicateShopProduct(shopId: string, productId: string, stockCount = 0) {
    return this.request<{ product: any }>(`/api/shops/${shopId}/products/${productId}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ stockCount }),
    });
  },

  async archiveShopProduct(shopId: string, productId: string, reason?: string) {
    return this.request<{ product: any; message: string }>(`/api/shops/${shopId}/products/${productId}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async restoreShopProduct(shopId: string, productId: string) {
    return this.request<{ product: any; message: string }>(`/api/shops/${shopId}/products/${productId}/restore`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async deleteShopProduct(shopId: string, productId: string) {
    return this.request<{ message: string }>(`/api/shops/${shopId}/products/${productId}`, {
      method: 'DELETE',
    });
  },

  async getInventoryMovements(
    shopId: string,
    params?: { productId?: string; movementType?: string; search?: string; limit?: number }
  ) {
    const qs = new URLSearchParams();
    if (params?.productId) qs.set('productId', params.productId);
    if (params?.movementType && params.movementType !== 'all') qs.set('movementType', params.movementType);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return this.request<{ movements: any[] }>(`/api/shops/${shopId}/inventory-movements${q ? `?${q}` : ''}`);
  },

  async adjustInventoryStock(
    shopId: string,
    payload: {
      productId: string;
      movementType: 'stock_in' | 'stock_out' | 'adjustment' | 'transfer';
      quantity?: number;
      newStockCount?: number;
      toLocation?: string;
      toStatus?: string;
      reason: string;
      notes?: string;
      referenceId?: string;
    }
  ) {
    return this.request<{ product: any; movement: any }>(`/api/shops/${shopId}/inventory/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async moveProduct(
    shopId: string,
    productId: string,
    payload: { toLocation: string; toStatus: string; reason: string; notes?: string; stockAdjustment?: number }
  ) {
    return this.request<{ product: any; movement: any }>(`/api/shops/${shopId}/products/${productId}/move`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async downloadInventoryCsv(shopId: string, includeArchived = false) {
    const token = this.getToken();
    const headers: Record<string, string> = { 'X-Requested-With': 'SONAR-SPA' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(
      `/api/shops/${shopId}/inventory/export${includeArchived ? '?includeArchived=true' : ''}`,
      { method: 'GET', credentials: 'include', headers }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to export inventory CSV (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sonar-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async bulkImportProducts(shopId: string, productsList: any[]) {
    return this.request<{ imported: number; skipped?: number; errors?: string[] }>(
      `/api/shops/${shopId}/products/bulk-import`,
      {
        method: 'POST',
        body: JSON.stringify({ products: productsList }),
      }
    );
  },

  async getShopCategories(shopId: string) {
    return this.request<{ categories: any[] }>(`/api/shops/${shopId}/categories`);
  },

  async saveShopCategory(shopId: string, category: any) {
    return this.request<{ category: any }>(`/api/shops/${shopId}/categories`, {
      method: 'POST',
      body: JSON.stringify(category),
    });
  },

  async deleteShopCategory(shopId: string, categoryId: string) {
    return this.request<{ message: string }>(`/api/shops/${shopId}/categories/${categoryId}`, {
      method: 'DELETE',
    });
  },

  async getShopSales(
    shopId: string,
    params?: {
      search?: string;
      from?: string;
      to?: string;
      paymentStatus?: string;
      saleStatus?: string;
      docType?: string;
    }
  ) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.paymentStatus && params.paymentStatus !== 'all') qs.set('paymentStatus', params.paymentStatus);
    if (params?.saleStatus && params.saleStatus !== 'all') qs.set('saleStatus', params.saleStatus);
    if (params?.docType && params.docType !== 'all') qs.set('docType', params.docType);
    const q = qs.toString();
    return this.request<{ sales: any[] }>(`/api/shops/${shopId}/sales${q ? `?${q}` : ''}`);
  },

  async getSaleDetails(shopId: string, saleId: string) {
    return this.request<{ sale: any; returns: any[] }>(`/api/shops/${shopId}/sales/${saleId}`);
  },

  async completeShopSale(shopId: string, salePayload: any) {
    return this.request<{ sale: any; idempotentReplay?: boolean; ratesWarning?: string | null }>(
      `/api/shops/${shopId}/sales`,
      {
        method: 'POST',
        body: JSON.stringify(salePayload),
      }
    );
  },

  async recordSalePayment(
    shopId: string,
    saleId: string,
    payment: { method: string; amount: number; referenceNumber?: string }
  ) {
    return this.request<{ sale: any }>(`/api/shops/${shopId}/sales/${saleId}/payments`, {
      method: 'POST',
      body: JSON.stringify(payment),
    });
  },

  async returnShopSale(
    shopId: string,
    saleId: string,
    payload: {
      returnType: 'cancellation' | 'return';
      reason: string;
      refundAmount?: number;
      refundMethod?: string;
      restockApproved?: boolean;
      returnedItems?: Array<{ productId: string; quantity: number }>;
    }
  ) {
    return this.request<{ sale: any; saleReturn: any }>(`/api/shops/${shopId}/sales/${saleId}/return`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async requestSaleReturn(
    shopId: string,
    saleId: string,
    payload: {
      returnType: 'cancellation' | 'return';
      reason: string;
      refundAmount?: number;
      refundMethod?: string;
      restockApproved?: boolean;
      returnedItems?: Array<{ productId: string; quantity: number }>;
    }
  ) {
    return this.request<{ saleReturn: any }>(`/api/shops/${shopId}/sales/${saleId}/return-request`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getShopReturns(shopId: string) {
    return this.request<{ returns: any[] }>(`/api/shops/${shopId}/returns`);
  },

  async approveSaleReturn(
    shopId: string,
    returnId: string,
    payload?: { restockApproved?: boolean; refundMethod?: string }
  ) {
    return this.request<{ sale: any; saleReturn: any }>(`/api/shops/${shopId}/returns/${returnId}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async rejectSaleReturn(shopId: string, returnId: string, reason?: string) {
    return this.request<{ saleReturn: any }>(`/api/shops/${shopId}/returns/${returnId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async getShopDraftBills(shopId: string) {
    return this.request<{ drafts: any[] }>(`/api/shops/${shopId}/draft-bills`);
  },

  async saveDraftBill(shopId: string, payload: any) {
    return this.request<{ draft: any }>(`/api/shops/${shopId}/draft-bills`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteDraftBill(shopId: string, draftId: string) {
    return this.request<{ message: string }>(`/api/shops/${shopId}/draft-bills/${draftId}`, {
      method: 'DELETE',
    });
  },

  async getShopBookings(shopId: string) {
    return this.request<{ bookings: any[] }>(`/api/shops/${shopId}/bookings`);
  },

  async updateBookingStatus(shopId: string, bookingId: string, status: string, notes?: string) {
    return this.request<{ booking: any }>(`/api/shops/${shopId}/bookings/${bookingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  async getShopAppointments(shopId: string) {
    return this.request<{ appointments: any[] }>(`/api/shops/${shopId}/appointments`);
  },

  async getShopCustomers(shopId: string) {
    return this.request<{ customers: any[] }>(`/api/shops/${shopId}/customers`);
  },

  async saveShopCustomer(shopId: string, customer: any) {
    return this.request<{ customer: any }>(`/api/shops/${shopId}/customers`, {
      method: 'POST',
      body: JSON.stringify(customer),
    });
  },

  async getShopSuppliers(shopId: string) {
    return this.request<{ suppliers: any[] }>(`/api/shops/${shopId}/suppliers`);
  },

  async createShopSupplier(shopId: string, supplier: any) {
    return this.request<{ supplier: any }>(`/api/shops/${shopId}/suppliers`, {
      method: 'POST',
      body: JSON.stringify(supplier),
    });
  },

  async getShopPurchases(shopId: string) {
    return this.request<{ purchases: any[] }>(`/api/shops/${shopId}/purchases`);
  },

  async createShopPurchase(shopId: string, purchase: any) {
    return this.request<{ purchase: any }>(`/api/shops/${shopId}/purchases`, {
      method: 'POST',
      body: JSON.stringify(purchase),
    });
  },

  async getShopExchanges(shopId: string) {
    return this.request<{ exchanges: any[] }>(`/api/shops/${shopId}/exchanges`);
  },

  async createShopExchange(shopId: string, exchange: any) {
    return this.request<{ exchange: any }>(`/api/shops/${shopId}/exchanges`, {
      method: 'POST',
      body: JSON.stringify(exchange),
    });
  },

  async getShopKarigars(shopId: string) {
    return this.request<{ karigars: any[] }>(`/api/shops/${shopId}/karigars`);
  },

  async createShopKarigar(shopId: string, karigar: any) {
    return this.request<{ karigar: any }>(`/api/shops/${shopId}/karigars`, {
      method: 'POST',
      body: JSON.stringify(karigar),
    });
  },

  async getShopKarigarJobs(shopId: string) {
    return this.request<{ jobs: any[] }>(`/api/shops/${shopId}/karigar-jobs`);
  },

  async createShopKarigarJob(shopId: string, job: any) {
    return this.request<{ job: any }>(`/api/shops/${shopId}/karigar-jobs`, {
      method: 'POST',
      body: JSON.stringify(job),
    });
  },

  async updateShopKarigarJob(shopId: string, jobId: string, patch: any) {
    return this.request<{ job: any }>(`/api/shops/${shopId}/karigar-jobs/${jobId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getShopRepairs(shopId: string) {
    return this.request<{ repairs: any[] }>(`/api/shops/${shopId}/repairs`);
  },

  async createShopRepair(shopId: string, repair: any) {
    return this.request<{ repair: any }>(`/api/shops/${shopId}/repairs`, {
      method: 'POST',
      body: JSON.stringify(repair),
    });
  },

  async updateShopRepair(shopId: string, repairId: string, patch: any) {
    return this.request<{ repair: any }>(`/api/shops/${shopId}/repairs/${repairId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getShopExpenses(shopId: string) {
    return this.request<{ expenses: any[] }>(`/api/shops/${shopId}/expenses`);
  },

  async createShopExpense(shopId: string, expense: any) {
    return this.request<{ expense: any }>(`/api/shops/${shopId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(expense),
    });
  },

  async getShopReportsSummary(shopId: string, params?: { from?: string; to?: string }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const q = qs.toString();
    return this.request<{
      totalRevenue: number;
      totalGstCollected: number;
      cgstCollected: number;
      sgstCollected: number;
      igstCollected: number;
      totalGstReversed: number;
      totalItc: number;
      netGstPayable: number;
      totalExpenses: number;
      receivables: number;
      stockValuation: number;
      customerCount: number;
      hsnSummary: Array<{
        hsnCode: string;
        description: string;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
        totalGst: number;
      }>;
      dailySales: Array<{ date: string; bills: number; taxable: number; gst: number; total: number; paid: number }>;
      monthlySales: Array<{ month: string; bills: number; taxable: number; gst: number; total: number }>;
      categorySales: Array<{ category: string; bills: number; qty: number; taxable: number; gst: number; total: number }>;
      paymentMethodSales: Array<{ method: string; count: number; amount: number }>;
      returnsSummary: {
        totalReturns: number;
        approvedCount: number;
        pendingCount: number;
        cancelledCount: number;
        totalRefundAmount: number;
        totalGstReversed: number;
        creditNotes: Array<{
          id: string;
          saleId: string;
          invoiceNumber: string;
          customerName: string;
          creditNoteNumber: string;
          returnType: string;
          status: string;
          refundMethod: string;
          refundAmount: number;
          gstReversed: number;
          restockApproved: boolean;
          reason: string;
          createdAt: string;
        }>;
      };
      outstandingBalances: Array<{
        saleId: string;
        invoiceNumber: string;
        date: string;
        customerName: string;
        customerPhone: string;
        grandTotal: number;
        amountPaid: number;
        balanceDue: number;
        paymentStatus: string;
        ageDays: number;
      }>;
    }>(`/api/shops/${shopId}/reports/summary${q ? `?${q}` : ''}`);
  },

  async getShopMetalRates(shopId: string) {
    return this.request<{ rates: any; history: any[] }>(`/api/shops/${shopId}/metal-rates`);
  },

  async updateShopMetalRates(shopId: string, rates: any) {
    return this.request<{ rates: any }>(`/api/shops/${shopId}/metal-rates`, {
      method: 'POST',
      body: JSON.stringify(rates),
    });
  },

  async getShopPassports(shopId: string) {
    return this.request<{ passports: any[] }>(`/api/shops/${shopId}/passports`);
  },

  async getShopSettings(shopId: string) {
    return this.request<{ shop: ShopDTO; taxSettings: any; storeSettings: any; branches: any[] }>(
      `/api/shops/${shopId}/settings`
    );
  },

  async updateShopSettings(shopId: string, updates: { shopUpdates?: any; taxSettings?: any; storeSettings?: any }) {
    return this.request<{ message: string }>(`/api/shops/${shopId}/settings`, {
      method: 'POST',
      body: JSON.stringify(updates),
    });
  },

  async createShopBranch(shopId: string, branch: any) {
    return this.request<{ branch: any }>(`/api/shops/${shopId}/branches`, {
      method: 'POST',
      body: JSON.stringify(branch),
    });
  },

  async getShopStaff(shopId: string) {
    return this.request<{ staff: any[] }>(`/api/shops/${shopId}/staff`);
  },

  async inviteShopStaff(
    shopId: string,
    staffData: { name: string; email: string; phone: string; role: string; password: string }
  ) {
    return this.request<{ message: string; user: any }>(`/api/shops/${shopId}/staff`, {
      method: 'POST',
      body: JSON.stringify(staffData),
    });
  },

  async updateStaffStatus(shopId: string, userId: string, status: 'active' | 'inactive') {
    return this.request<{ message: string }>(`/api/shops/${shopId}/staff/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async issueStaffReset(shopId: string, userId: string) {
    return this.request<{ resetToken: string; expiresAt: string }>(`/api/shops/${shopId}/staff/${userId}/issue-reset`, {
      method: 'POST',
    });
  },

  async getSupportGrants(shopId: string) {
    return this.request<{ grants: any[] }>(`/api/shops/${shopId}/support-grants`);
  },

  async createSupportGrant(shopId: string, payload: { reason: string; ticketRef?: string; durationHours?: number }) {
    return this.request<{ grant: any }>(`/api/shops/${shopId}/support-grants`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async revokeSupportGrant(shopId: string, grantId: string) {
    return this.request<{ message: string }>(`/api/shops/${shopId}/support-grants/${grantId}`, {
      method: 'DELETE',
    });
  },

  async getShopAuditLogs(shopId: string) {
    return this.request<{ logs: any[] }>(`/api/shops/${shopId}/audit-logs`);
  },

  // -------------------------------------------------------------
  // AUTHENTICATED AI HELPER APIs
  // -------------------------------------------------------------
  async askAiCopilot(query: string) {
    return this.request<{
      answer: string;
      evidence: string;
      recommendation: string;
      confidence: string;
    }>('/api/gemini/copilot', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  },

  async getAiDemandForecast() {
    return this.request<{
      recommendations: Array<{ category: string; reason: string; priority: string }>;
      forecastStatus?: string;
      confidenceLabel?: string;
      aiServiceUsed?: string;
    }>('/api/gemini/demand-forecast', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async getShopAiIntelligence(shopId: string) {
    return this.request<{ intelligence: any }>(`/api/shops/${shopId}/ai/intelligence`);
  },

  async actionShopAiAlert(
    shopId: string,
    alertKey: string,
    payload: {
      action: 'dismiss' | 'review' | 'restore';
      title?: string;
      category?: string;
      severity?: string;
      note?: string;
    }
  ) {
    return this.request<{ alertKey: string; status: string; actionedByName: string; updatedAt: string }>(
      `/api/shops/${shopId}/ai/alerts/${encodeURIComponent(alertKey)}/action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async getShopAiReport(
    shopId: string,
    type: 'daily' | 'weekly' | 'monthly' | 'inventory' | 'sales' | 'customer'
  ) {
    return this.request<{ report: any }>(`/api/shops/${shopId}/ai/reports?type=${encodeURIComponent(type)}`);
  },

  async downloadShopAiReportCsv(
    shopId: string,
    type: 'daily' | 'weekly' | 'monthly' | 'inventory' | 'sales' | 'customer'
  ) {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'X-Requested-With': 'SONAR-SPA',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(
      `/api/shops/${shopId}/ai/reports?type=${encodeURIComponent(type)}&format=csv`,
      { method: 'GET', credentials: 'include', headers }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to download CSV (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sonar-${type}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async askShopAiAssistant(shopId: string, question: string) {
    return this.request<{
      answer: string;
      evidence: string;
      recommendation: string;
      confidence: string;
      aiServiceUsed: 'gemini-4-hydrogen' | 'deterministic_db_only';
      aiFallbackReason?: string;
      supportingData: Array<{ label: string; value: string }>;
    }>(`/api/shops/${shopId}/ai/assistant`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
  },

  // -------------------------------------------------------------
  // PLATFORM ADMIN & BACKUP RECOVERY APIs
  // -------------------------------------------------------------
  async getAdminShops(params?: {
    search?: string;
    status?: string;
    plan?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.plan && params.plan !== 'all') qs.set('plan', params.plan);
    if (params?.sortBy) qs.set('sortBy', params.sortBy);
    if (params?.sortDir) qs.set('sortDir', params.sortDir);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    const q = qs.toString();
    return this.request<{
      shops: ShopDTO[];
      totalCount: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>(`/api/admin/shops${q ? `?${q}` : ''}`);
  },

  async getAdminShopDetails(shopId: string) {
    return this.request<AdminShopDetailsDTO>(`/api/admin/shops/${encodeURIComponent(shopId)}`);
  },

  async updateShopStatus(shopId: string, status: 'active' | 'suspended' | 'pending', reason?: string) {
    return this.request<{ message: string; shop: ShopDTO }>(`/api/admin/shops/${shopId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  },

  async updateShopPlan(shopId: string, plan: string) {
    return this.request<{ message: string; shop: ShopDTO }>(`/api/admin/shops/${shopId}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ plan }),
    });
  },

  async initializeShopOwner(
    shopId: string,
    payload: { name?: string; email?: string; phone?: string; issueResetToken?: boolean }
  ) {
    return this.request<{
      message: string;
      owner: AdminUserDTO;
      setupToken: string | null;
      expiresAt: string | null;
    }>(`/api/admin/shops/${encodeURIComponent(shopId)}/owner/initialize`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getAdminUsers(params?: { shopId?: string; role?: string; status?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.shopId && params.shopId !== 'all') qs.set('shopId', params.shopId);
    if (params?.role && params.role !== 'all') qs.set('role', params.role);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return this.request<{ users: AdminUserDTO[] }>(`/api/admin/users${q ? `?${q}` : ''}`);
  },

  async updateAdminUserStatus(userId: string, status: 'active' | 'inactive') {
    return this.request<{ message: string; user: AdminUserDTO }>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async updateAdminUserRole(userId: string, role: 'manager' | 'salesperson' | 'ca') {
    return this.request<{ message: string; user: AdminUserDTO }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  async getAdminAuditLogs() {
    return this.request<{ logs: any[] }>('/api/admin/audit-logs');
  },

  async getAdminStats() {
    return this.request<{
      totalShops: number;
      activeShops: number;
      pendingShops: number;
      pendingRegistrations: number;
      suspendedShops: number;
      totalShopUsers: number;
      newRegistrationsThisMonth: number;
      totalProducts: number;
      totalSalesCount: number;
      totalGMV: number;
      totalBookings: number;
      totalUsers: number;
    }>('/api/admin/stats');
  },

  async getAdminBackups() {
    return this.request<{ backups: any[] }>('/api/admin/backups');
  },

  async createAdminBackup() {
    return this.request<{ backup: any }>('/api/admin/backups', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async verifyAdminBackup(backupId: string) {
    return this.request<{ valid: boolean; checksumMatch: boolean; checksum: string; rowCounts: Record<string, number> }>(
      `/api/admin/backups/${backupId}/verify`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  async restoreAdminBackup(backupId: string) {
    return this.request<{ message: string; preRestoreBackupId: string; restoredBackupId: string }>(
      `/api/admin/backups/${backupId}/restore`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },
};
