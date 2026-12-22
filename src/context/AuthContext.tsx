import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserRole, UserSummary } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { setStoredToken } from '@/services/apiClient';

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  canInitiateEcr: boolean;
  canViewObsolete: boolean;
  canCloseEcr: boolean;
  canManageUsers: boolean;
  canRejectEcr: boolean;
  canSignSlot: (departmentTitle: string, originatorRole?: UserRole) => boolean;
  updateCurrentUser: (next: UserSummary) => Promise<void>;
}

const USER_KEY = 'pitti_qms_user';
const AuthContext = createContext<AuthContextValue | null>(null);

export const SLOT_ROLE_MAP: Record<string, UserRole[]> = {
  'General Manager': ['GM', 'PLANT_HEAD', 'ADMIN'],
  'Quality Manager': ['HOD_QA', 'QUALITY', 'ADMIN'],
  'Engineering Manager': ['ENGINEERING_MGR', 'ADMIN'],
  'Sales Manager': ['SALES', 'MARKETING', 'ADMIN'],
  'Purchase Manager': ['PURCHASE', 'ADMIN'],
  Other: ['ENGINEERING_MGR', 'HOD_QA', 'PLANT_HEAD', 'GM', 'PRODUCTION', 'HSE', 'ADMIN'],
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);


  const updateCurrentUser = async (next: UserSummary) => {
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
  setUser(next);
};

  useEffect(() => {
    AsyncStorage.getItem(USER_KEY)
      .then((raw) => {
        if (raw) setUser(JSON.parse(raw));
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const res = await qmsApi.login(username, password);
    await setStoredToken(res.token);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
  };

  const logout = async () => {
    await setStoredToken(null);
    await AsyncStorage.removeItem(USER_KEY);
    setUser(null);
  };

  const role = user?.role;

  // Rule B1: Only a person from Marketing or Quality may initiate an ECR.
  // HOD_QA is included as the QA department head; ADMIN is retained as system override.
  const canInitiateEcr =
    !!role && ['MARKETING', 'QUALITY', 'HOD_QA', 'ADMIN'].includes(role);

  // Rule G2: Obsolete / previous revision drawings are visible to Engineering only.
  const canViewObsolete =
    !!role && ['ENGINEERING', 'ENGINEERING_MGR', 'ADMIN'].includes(role);

  // Rule F1: Formal closure is done by Plant Head / HOD QA (GM/ADMIN override).
  const canCloseEcr =
    !!role && ['PLANT_HEAD', 'HOD_QA', 'GM', 'ADMIN'].includes(role);

  const canManageUsers =
    !!role && ['ADMIN', 'PLANT_HEAD', 'GM'].includes(role);

  const canRejectEcr =
    !!role &&
    ['ENGINEERING_MGR', 'HOD_QA', 'PLANT_HEAD', 'GM', 'SALES', 'PURCHASE', 'ADMIN'].includes(
      role
    );

  // Rule D2 + D4: Role must match the slot, AND the initiator must not
  // approve the same functional slot they originated (segregation of duties).
  const canSignSlot = (departmentTitle: string, originatorRole?: UserRole) => {
    if (!role) return false;
    const allowed = SLOT_ROLE_MAP[departmentTitle] || SLOT_ROLE_MAP.Other;
    if (!allowed.includes(role)) return false;

    // D4 segregation checks
    if (originatorRole === 'HOD_QA' && departmentTitle === 'Quality Manager') {
      return false;
    }
    if (originatorRole === 'ENGINEERING_MGR' && departmentTitle === 'Engineering Manager') {
      return false;
    }
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        canInitiateEcr,
        canViewObsolete,
        canCloseEcr,
        canManageUsers,
        canRejectEcr,
        canSignSlot,
        updateCurrentUser 
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}