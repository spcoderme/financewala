import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { CheckCircle2 } from 'lucide-react';
import { auth, googleProvider, SUPER_ADMIN_EMAIL } from './firebase';
import {
  AppUserRecord,
  AuthProfileRecord,
  CustomerRecord,
  ExpenseRecord,
  InviteRecord,
  LoanRecord,
  TenantRecord,
} from './types';
import {
  claimInviteProfile,
  getAuthProfile,
  getInviteByEmail,
  getTenantById,
  listAllTenants,
  listAllUsersAdmin,
  listTenantCustomers,
  listTenantExpenses,
  listTenantLoans,
  listTenantUsers,
  SUPER_ADMIN_DEFAULT_PROFILE,
  switchSuperAdminPersona,
} from './services/firestoreService';
import { isTenantExpired } from './utils/marathi';
import { AuthGate } from './components/AuthGate';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { TenantDashboard } from './components/TenantDashboard';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<AuthProfileRecord | null>(null);
  const [pendingInvite, setPendingInvite] = useState<InviteRecord | null>(null);
  const [blockedTenant, setBlockedTenant] = useState<TenantRecord | null>(null);
  const [pinCheckUser, setPinCheckUser] = useState<AppUserRecord | null>(null);
  const pinVerifiedRef = useRef(false);

  // Super Admin state
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [allUsers, setAllUsers] = useState<AppUserRecord[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  // Tenant Workspace state
  const [activeTenant, setActiveTenant] = useState<TenantRecord | null>(null);
  const [tenantCustomers, setTenantCustomers] = useState<CustomerRecord[]>([]);
  const [tenantLoans, setTenantLoans] = useState<LoanRecord[]>([]);
  const [tenantTeam, setTenantTeam] = useState<AppUserRecord[]>([]);
  const [tenantExpenses, setTenantExpenses] = useState<ExpenseRecord[]>([]);
  const [tenantLoading, setTenantLoading] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isSuperAdminEmail =
    !!firebaseUser?.email &&
    firebaseUser.emailVerified &&
    firebaseUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const loadAdminData = useCallback(async () => {
    setAdminLoading(true);
    try {
      const [tList, uList] = await Promise.all([listAllTenants(), listAllUsersAdmin()]);
      setTenants(tList);
      setAllUsers(uList);
    } finally {
      setAdminLoading(false);
    }
  }, []);

  const loadTenantWorkspace = useCallback(async (prof: AuthProfileRecord) => {
    setTenantLoading(true);
    setBlockedTenant(null);
    try {
      const tDoc = await getTenantById(prof.tenant_id);
      if (!tDoc) {
        setAuthError('तुमचे फायनान्स खाते सापडले नाही.');
        return;
      }
      if (tDoc.status === 'blocked' || isTenantExpired(tDoc.expiresAt)) {
        setBlockedTenant(tDoc);
        return;
      }
      setActiveTenant(tDoc);

      const colFilter = prof.role === 'collector' ? prof.appUserId : undefined;
      const [custList, loanList, teamList, expList] = await Promise.all([
        listTenantCustomers(prof.tenant_id, colFilter),
        listTenantLoans(prof.tenant_id, colFilter),
        listTenantUsers(prof.tenant_id),
        prof.role === 'owner' ? listTenantExpenses(prof.tenant_id) : Promise.resolve([]),
      ]);

      setTenantCustomers(custList);
      setTenantLoans(loanList);
      setTenantTeam(teamList);
      setTenantExpenses(expList);
    } finally {
      setTenantLoading(false);
    }
  }, []);

  const hydrateUserSession = useCallback(
    async (user: User | null) => {
      setProfile(null);
      setPendingInvite(null);
      setBlockedTenant(null);
      setPinCheckUser(null);
      setActiveTenant(null);
      setAuthError(null);

      if (!user) {
        setAuthLoading(false);
        return;
      }

      if (!user.emailVerified || !user.email) {
        setAuthError('कृपया सत्यापित Google ईमेल खात्याने लॉगिन करा.');
        setAuthLoading(false);
        return;
      }

      try {
        let existingProfile = await getAuthProfile(user.uid);
        const isAdmin = user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

        if (!existingProfile && isAdmin) {
          await switchSuperAdminPersona({
            ...SUPER_ADMIN_DEFAULT_PROFILE,
            hasExistingProfile: false,
          });
          existingProfile = await getAuthProfile(user.uid);
        }

        if (!existingProfile) {
          const invite = await getInviteByEmail(user.email);
          if (invite) {
            setPendingInvite(invite);
          } else {
            setAuthError(
              'या ईमेलसाठी कोणतेही फायनान्स खाते तयार नाही. कृपया Super Admin किंवा तुमच्या मालकाशी संपर्क साधा.'
            );
          }
          setAuthLoading(false);
          return;
        }

        setProfile(existingProfile);

        if (existingProfile.role === 'super_admin' && isAdmin) {
          pinVerifiedRef.current = true;
          await loadAdminData();
        } else {
          // Load tenant user record to check PIN hash (unless just switched by Super Admin)
          const tDoc = await getTenantById(existingProfile.tenant_id);
          if (!tDoc || tDoc.status === 'blocked' || isTenantExpired(tDoc.expiresAt)) {
            if (tDoc) setBlockedTenant(tDoc);
            setAuthLoading(false);
            return;
          }
          const tUsers = await listTenantUsers(existingProfile.tenant_id);
          const myAppUser = tUsers.find((u) => u.id === existingProfile.appUserId) ?? null;

          if (!pinVerifiedRef.current && myAppUser && !isAdmin) {
            setPinCheckUser(myAppUser);
          } else {
            pinVerifiedRef.current = true;
            await loadTenantWorkspace(existingProfile);
          }
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'माहिती लोड करताना अडचण आली.'
        );
      } finally {
        setAuthLoading(false);
      }
    },
    [loadAdminData, loadTenantWorkspace]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(true);
      void hydrateUserSession(user);
    });
    return unsub;
  }, [hydrateUserSession]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('Google लॉगिन रद्द झाले किंवा अडचण आली.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    pinVerifiedRef.current = false;
    setProfile(null);
    setActiveTenant(null);
    setBlockedTenant(null);
    setPinCheckUser(null);
    setTenants([]);
    setTenantCustomers([]);
    setTenantLoans([]);
    setTenantTeam([]);
    setTenantExpenses([]);
    await signOut(auth);
  };

  const handleAcceptInvite = async () => {
    if (!pendingInvite || !firebaseUser) return;
    setAuthLoading(true);
    try {
      await claimInviteProfile(pendingInvite);
      setPendingInvite(null);
      await hydrateUserSession(firebaseUser);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'आमंत्रण स्वीकारताना अडचण आली.');
      setAuthLoading(false);
    }
  };

  const handleSwitchToRole = async (
    tenant: TenantRecord,
    userRec: AppUserRecord
  ) => {
    if (!firebaseUser || !isSuperAdminEmail) return;
    setAuthLoading(true);
    try {
      await switchSuperAdminPersona({
        tenant_id: tenant.id,
        appUserId: userRec.id,
        role: userRec.role,
        name: userRec.name,
        mobile: userRec.mobile,
        hasExistingProfile: !!profile,
      });
      pinVerifiedRef.current = true;
      await hydrateUserSession(firebaseUser);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'भूमिका बदलता आली नाही.');
      setAuthLoading(false);
    }
  };

  const handleReturnToSuperAdmin = async () => {
    if (!firebaseUser || !isSuperAdminEmail) return;
    setAuthLoading(true);
    try {
      await switchSuperAdminPersona({
        ...SUPER_ADMIN_DEFAULT_PROFILE,
        hasExistingProfile: !!profile,
      });
      setBlockedTenant(null);
      setActiveTenant(null);
      await hydrateUserSession(firebaseUser);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Admin पॅनेल उघडता आले नाही.');
      setAuthLoading(false);
    }
  };

  const showToast = (msg: string) => setToastMessage(msg);

  // Render Gate if not fully authenticated / blocked / invite / PIN required
  if (
    authLoading ||
    !firebaseUser ||
    !profile ||
    blockedTenant ||
    pendingInvite ||
    pinCheckUser
  ) {
    return (
      <AuthGate
        firebaseUser={firebaseUser}
        authLoading={authLoading}
        signingIn={signingIn}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        pendingInvite={pendingInvite}
        onAcceptInvite={handleAcceptInvite}
        blockedTenant={blockedTenant}
        pinCheckUser={pinCheckUser}
        onPinVerified={async () => {
          pinVerifiedRef.current = true;
          setPinCheckUser(null);
          if (profile) {
            await loadTenantWorkspace(profile);
          }
        }}
        onSwitchToSuperAdmin={isSuperAdminEmail ? handleReturnToSuperAdmin : undefined}
        authError={authError}
      />
    );
  }

  return (
    <>
      {profile.role === 'super_admin' && isSuperAdminEmail ? (
        <SuperAdminPanel
          tenants={tenants}
          allUsers={allUsers}
          loading={adminLoading}
          onRefresh={loadAdminData}
          onOpenAsOwner={handleSwitchToRole}
          onOpenAsCollector={handleSwitchToRole}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
      ) : activeTenant ? (
        <TenantDashboard
          tenant={activeTenant}
          profile={profile}
          customers={tenantCustomers}
          loans={tenantLoans}
          teamUsers={tenantTeam}
          expenses={tenantExpenses}
          loading={tenantLoading}
          canReturnToSuperAdmin={isSuperAdminEmail}
          onReturnToSuperAdmin={handleReturnToSuperAdmin}
          onRefresh={() => loadTenantWorkspace(profile)}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
      ) : (
        <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-6 text-[#52645F]">
          डेटा लोड होत आहे...
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] bg-[#0F1F1B] text-white px-5 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-[14px] font-semibold animate-toast-in"
        >
          <CheckCircle2 className="w-5 h-5 text-[#6EE7B7] shrink-0" aria-hidden="true" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
    </>
  );
}
