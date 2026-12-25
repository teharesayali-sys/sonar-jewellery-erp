import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { User, UserRole, Organization, Branch } from '../types';
import { api, ShopDTO } from '../services/api';

interface GoogleProfile {
  uid: string;
  email: string;
  name: string;
}

interface AuthContextType {
  currentUser: User;
  currentOrg: Organization;
  currentShop: ShopDTO | null;
  currentBranch: Branch;
  branches: Branch[];
  activeShopSlug: string;
  setActiveShopSlug: (slug: string) => void;
  activeMode: 'erp' | 'storefront' | 'admin';
  setActiveMode: (mode: 'erp' | 'storefront' | 'admin') => void;
  switchBranch: (branchId: string) => void;
  hasPermission: (module: string) => boolean;
  isAuthenticated: boolean;
  mfaPending: boolean;
  authLoading: boolean;
  canViewCosts: boolean;
  canManageStaff: boolean;
  canEditSettings: boolean;
  canAccessReports: boolean;
  canProcessSales: boolean;
  canManageStock: boolean;
  isPlatformAdmin: boolean;
  login: (email: string, pass: string) => Promise<{ mfaRequired?: boolean }>;
  loginWithGoogle: () => Promise<{ mfaRequired?: boolean; needsOnboarding?: boolean }>;
  claimInitialAccess: (email: string, pass: string, bootstrapKey?: string) => Promise<void>;
  completeMfa: (code: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  registerShop: (data: any) => Promise<void>;
  googleOnboardingProfile: GoogleProfile | null;
  clearGoogleOnboardingProfile: () => void;
  isLoginModalOpen: boolean;
  setIsLoginModalOpen: (open: boolean) => void;
  isOnboardingModalOpen: boolean;
  setIsOnboardingModalOpen: (open: boolean) => void;
  authError: string | null;
  clearAuthError: () => void;
}

const ROLE_PERMISSIONS: Record<string, string[]> = {
  platform_admin: ['all'],
  owner: ['all'],
  manager: ['all'],
  salesperson: [
    'dashboard',
    'home',
    'pos',
    'sales',
    'products',
    'inventory',
    'stock',
    'exchange',
    'repairs',
    'customers',
    'people',
    'rates',
    'ai_helper',
    'copilot',
  ],
  ca: [
    'dashboard',
    'home',
    'accounting',
    'money',
    'ca_tax',
    'reports',
    'suppliers',
    'rates',
    'audit',
    'ai_helper',
  ],
  customer: ['storefront', 'digital_passport', 'repairs', 'appointments', 'bookings'],
};

const DEFAULT_SHOP: ShopDTO = {
  id: 'shop_tehare',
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
};

const DEFAULT_BRANCH: Branch = {
  id: 'branch_tehare_flagship',
  orgId: 'shop_tehare',
  name: 'Zaveri Bazaar Flagship',
  code: 'NTJ-01',
  address: 'Shop No. 12, Gold Souk Market, Zaveri Bazaar',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400002',
  phone: '+91 98200 12345',
  isMain: true,
};

const GUEST_USER: User = {
  id: 'guest',
  name: 'Showroom Visitor',
  email: '',
  phone: '',
  role: 'customer',
  orgId: 'shop_tehare',
  branchId: 'branch_tehare_flagship',
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeShopSlug, setActiveShopSlugState] = useState<string>(() => api.getActiveShopSlug());
  const [currentShop, setCurrentShop] = useState<ShopDTO | null>(DEFAULT_SHOP);
  const [currentOrg, setCurrentOrg] = useState<Organization>({
    id: DEFAULT_SHOP.id,
    name: DEFAULT_SHOP.name,
    slug: DEFAULT_SHOP.slug,
    gstin: DEFAULT_SHOP.gstin,
    pan: DEFAULT_SHOP.pan,
    currency: 'INR',
    plan: 'pro',
    createdAt: new Date().toISOString(),
  });
  const [branches, setBranches] = useState<Branch[]>([DEFAULT_BRANCH]);
  const [currentBranch, setCurrentBranch] = useState<Branch>(DEFAULT_BRANCH);
  const [currentUser, setCurrentUser] = useState<User>(GUEST_USER);

  // Unauthenticated visitors always land safely on the public storefront
  const [activeMode, setActiveModeState] = useState<'erp' | 'storefront' | 'admin'>('storefront');
  const [mfaPending, setMfaPending] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [googleOnboardingProfile, setGoogleOnboardingProfile] = useState<GoogleProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const setActiveShopSlug = useCallback((slug: string) => {
    const clean = (slug || 'new-tehare').toLowerCase().trim();
    api.setActiveShopSlug(clean);
    setActiveShopSlugState(clean);
  }, []);

  const applyAuthenticatedPayload = useCallback(
    (res: { user?: any; shop?: any; branch?: any; branches?: any[]; mfaPending?: boolean; mfaRequired?: boolean }) => {
      if (!res.user) return;
      const u = res.user;
      setCurrentUser({
        id: u.id,
        uid: u.uid,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        role: u.role as UserRole,
        orgId: u.shopId,
        branchId: u.branchId || res.branch?.id || 'main',
        mfaEnabled: Boolean(u.mfaEnabled),
        mustChangePassword: Boolean(u.mustChangePassword),
      });

      if (res.shop) {
        setCurrentShop(res.shop);
        setCurrentOrg({
          id: res.shop.id,
          name: res.shop.name,
          slug: res.shop.slug,
          gstin: res.shop.gstin || '',
          pan: res.shop.pan || '',
          currency: 'INR',
          plan: res.shop.plan || 'pro',
          createdAt: res.shop.createdAt || new Date().toISOString(),
        });
        setActiveShopSlug(res.shop.slug);
      }

      if (Array.isArray(res.branches) && res.branches.length > 0) {
        setBranches(res.branches);
        setCurrentBranch(res.branch || res.branches[0]);
      } else if (res.branch) {
        setBranches([res.branch]);
        setCurrentBranch(res.branch);
      }

      const pendingMfa = Boolean(res.mfaPending || res.mfaRequired);
      setMfaPending(pendingMfa);

      if (!pendingMfa) {
        if (u.role === 'platform_admin') {
          setActiveModeState('admin');
        } else if (u.role !== 'customer') {
          setActiveModeState('erp');
        }
      }
    },
    [setActiveShopSlug]
  );

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.getMe();
      if (res.user) {
        applyAuthenticatedPayload(res);
      }
    } catch {
      api.clearToken();
      setCurrentUser(GUEST_USER);
      setMfaPending(false);
    } finally {
      setAuthLoading(false);
    }
  }, [applyAuthenticatedPayload]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const setActiveMode = useCallback(
    (mode: 'erp' | 'storefront' | 'admin') => {
      if (mode === 'admin' && currentUser.role !== 'platform_admin') {
        setIsLoginModalOpen(true);
        return;
      }
      if (mode === 'erp' && (currentUser.role === 'customer' || mfaPending)) {
        setIsLoginModalOpen(true);
        return;
      }
      setActiveModeState(mode);
    },
    [currentUser.role, mfaPending]
  );

  const clearAuthError = () => setAuthError(null);
  const clearGoogleOnboardingProfile = () => setGoogleOnboardingProfile(null);

  const login = async (email: string, pass: string) => {
    try {
      setAuthError(null);
      const res = await api.login(email, pass);
      applyAuthenticatedPayload(res);
      if (!res.mfaRequired) {
        setIsLoginModalOpen(false);
      }
      return { mfaRequired: Boolean(res.mfaRequired) };
    } catch (err: any) {
      setAuthError(err.message || 'Sign in failed');
      throw err;
    }
  };

  const loginWithGoogle = async () => {
    try {
      setAuthError(null);
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      const res = await api.loginWithFirebase(idToken);
      if (res.needsOnboarding && res.profile) {
        setGoogleOnboardingProfile(res.profile);
        setIsLoginModalOpen(false);
        setIsOnboardingModalOpen(true);
        return { needsOnboarding: true };
      }
      applyAuthenticatedPayload(res);
      if (!res.mfaRequired) {
        setIsLoginModalOpen(false);
      }
      return { mfaRequired: Boolean(res.mfaRequired) };
    } catch (err: any) {
      setAuthError(err.message || 'Google sign-in failed');
      throw err;
    }
  };

  const claimInitialAccess = async (email: string, pass: string, bootstrapKey?: string) => {
    try {
      setAuthError(null);
      const res = await api.claimInitialAccess(email, pass, bootstrapKey);
      applyAuthenticatedPayload(res);
      setIsLoginModalOpen(false);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to configure initial password');
      throw err;
    }
  };

  const completeMfa = async (code: string) => {
    try {
      setAuthError(null);
      await api.verifyMfa(code);
      setMfaPending(false);
      await refreshSession();
      setIsLoginModalOpen(false);
    } catch (err: any) {
      setAuthError(err.message || 'Invalid verification code');
      throw err;
    }
  };

  const logout = async () => {
    await api.logoutServer();
    setCurrentUser({
      ...GUEST_USER,
      orgId: currentShop?.id || 'shop_tehare',
    });
    setMfaPending(false);
    setActiveModeState('storefront');
  };

  const registerShop = async (data: any) => {
    try {
      setAuthError(null);
      const res = await api.registerShop(data);
      applyAuthenticatedPayload(res);
      setGoogleOnboardingProfile(null);
      setIsOnboardingModalOpen(false);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to register jewellery shop');
      throw err;
    }
  };

  const switchBranch = (branchId: string) => {
    const found = branches.find((b) => b.id === branchId);
    if (found) {
      setCurrentBranch(found);
      setCurrentUser((prev) => ({ ...prev, branchId: found.id }));
    }
  };

  const hasPermission = (module: string): boolean => {
    const r = currentUser.role;
    if (r === 'platform_admin' || r === 'owner' || r === 'manager') return true;
    const allowed = ROLE_PERMISSIONS[r] || [];
    return allowed.includes('all') || allowed.includes(module);
  };

  const isAuthenticated = currentUser.role !== 'customer' && !mfaPending;
  const isPlatformAdmin = currentUser.role === 'platform_admin';
  const canViewCosts = isPlatformAdmin || currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'ca';
  const canManageStaff = currentUser.role === 'owner';
  const canEditSettings = currentUser.role === 'owner';
  const canAccessReports = isPlatformAdmin || currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'ca';
  const canProcessSales = isPlatformAdmin || currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'salesperson';
  const canManageStock = isPlatformAdmin || currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'salesperson';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        currentOrg,
        currentShop,
        currentBranch,
        branches,
        activeShopSlug,
        setActiveShopSlug,
        activeMode,
        setActiveMode,
        switchBranch,
        hasPermission,
        isAuthenticated,
        mfaPending,
        authLoading,
        canViewCosts,
        canManageStaff,
        canEditSettings,
        canAccessReports,
        canProcessSales,
        canManageStock,
        isPlatformAdmin,
        login,
        loginWithGoogle,
        claimInitialAccess,
        completeMfa,
        refreshSession,
        logout,
        registerShop,
        googleOnboardingProfile,
        clearGoogleOnboardingProfile,
        isLoginModalOpen,
        setIsLoginModalOpen,
        isOnboardingModalOpen,
        setIsOnboardingModalOpen,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
