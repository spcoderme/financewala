import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { CheckCircle2 } from 'lucide-react';
import { auth, authPersistenceReady, googleProvider, SUPER_ADMIN_EMAIL } from './firebase';
import {
  AppUserRecord,
  AuthProfileRecord,
  CustomerRecord,
  ExpenseRecord,
  InviteRecord,
  LoanRecord,
  SawkarLoanRecord,
  SawkarPaymentRecord,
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
  listTenantSawkarLoans,
  listTenantSawkarPayments,
  listTenantUsers,
  SUPER_ADMIN_DEFAULT_PROFILE,
  switchSuperAdminPersona,
} from './services/firestoreService';
import { isTenantExpired } from './utils/marathi';
import { AuthGate } from './components/AuthGate';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { TenantDashboard } from './components/TenantDashboard';
import { OfflineIndicator } from './components/OfflineIndicator';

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

  const PIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
  const getPinSessionKey = (uid: string, appUserId: string) =>
    `sp_pin_verified_${uid}_${appUserId}`;

  const isPinSessionValid = (uid: string, appUserId: string): boolean => {
    try {
      const raw = window.localStorage.getItem(getPinSessionKey(uid, appUserId));
      if (!raw) return false;
      const ts = Number(raw);
      return Number.isFinite(ts) && Date.now() - ts < PIN_SESSION_TTL_MS;
    } catch {
      return false;
    }
  };

  const markPinSessionVerified = (uid: string, appUserId: string): void => {
    try {
      window.localStorage.setItem(getPinSessionKey(uid, appUserId), String(Date.now()));
    } catch {
      // Ignore storage restrictions
    }
  };

  const clearPinSessions = (): void => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sp_pin_verified_')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage restrictions
    }
  };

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
  const [tenantSawkarLoans, setTenantSawkarLoans] = useState<SawkarLoanRecord[]>([]);
  const [tenantSawkarPayments, setTenantSawkarPayments] = useState<SawkarPaymentRecord[]>([]);
  const [tenantLoading, setTenantLoading] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isSuperAdminEmail =
    !!firebaseUser?.email &&
    firebaseUser.emailVerified &&
    firebaseUser.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

  const formatFriendlyError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.error === 'string') {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return 'परवानगी नाकारली गेली. कृपया योग्य Google खात्याने पुन्हा लॉगिन करा.';
        }
        if (
          parsed.error.includes('client is offline') ||
          parsed.error.includes('Could not reach Cloud Firestore') ||
          parsed.error.includes('unavailable')
        ) {
          return 'डेटाबेसशी संपर्क होत नाहीये. कृपया इंटरनेट कनेक्शन तपासून पुन्हा प्रयत्न करा.';
        }
        return parsed.error;
      }
    } catch {
      // Plain error text
    }
    if (
      raw.includes('client is offline') ||
      raw.includes('Could not reach Cloud Firestore')
    ) {
      return 'डेटाबेसशी संपर्क होत नाहीये. कृपया इंटरनेट कनेक्शन तपासून पुन्हा प्रयत्न करा.';
    }
    return raw || 'माहिती लोड करताना अडचण आली.';
  };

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
    } catch (err) {
      setToastMessage(formatFriendlyError(err));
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
      const [custList, loanList, teamList, expList, sawkarLoanList, sawkarPayList] =
        await Promise.all([
          listTenantCustomers(prof.tenant_id, colFilter),
          listTenantLoans(prof.tenant_id, colFilter),
          listTenantUsers(prof.tenant_id),
          prof.role === 'owner' ? listTenantExpenses(prof.tenant_id) : Promise.resolve([]),
          prof.role === 'owner' ? listTenantSawkarLoans(prof.tenant_id) : Promise.resolve([]),
          prof.role === 'owner' ? listTenantSawkarPayments(prof.tenant_id) : Promise.resolve([]),
        ]);

      setTenantCustomers(custList);
      setTenantLoans(loanList);
      setTenantTeam(teamList);
      setTenantExpenses(expList);
      setTenantSawkarLoans(sawkarLoanList);
      setTenantSawkarPayments(sawkarPayList);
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
        const normalizedEmail = user.email.trim().toLowerCase();
        const isAdmin = normalizedEmail === SUPER_ADMIN_EMAIL.toLowerCase();
        let existingProfile = await getAuthProfile(user.uid);

        if (isAdmin) {
          // Always ensure Super Admin profile exists cleanly and opens Super Admin panel
          if (!existingProfile) {
            const fallbackProfile: AuthProfileRecord = {
              uid: user.uid,
              ...SUPER_ADMIN_DEFAULT_PROFILE,
              email: normalizedEmail,
            };
            try {
              await switchSuperAdminPersona({
                ...SUPER_ADMIN_DEFAULT_PROFILE,
                hasExistingProfile: false,
              });
              existingProfile = (await getAuthProfile(user.uid)) ?? fallbackProfile;
            } catch {
              existingProfile = fallbackProfile;
            }
          }

          // If Super Admin previously switched to a tenant that no longer exists, auto-reset back to super_admin
          if (existingProfile.role !== 'super_admin') {
            const tCheck = await getTenantById(existingProfile.tenant_id).catch(() => null);
            if (!tCheck) {
              await switchSuperAdminPersona({
                ...SUPER_ADMIN_DEFAULT_PROFILE,
                hasExistingProfile: true,
              }).catch(() => {});
              existingProfile = {
                uid: user.uid,
                ...SUPER_ADMIN_DEFAULT_PROFILE,
                email: normalizedEmail,
              };
            }
          }

          setProfile(existingProfile);

          if (existingProfile.role === 'super_admin') {
            pinVerifiedRef.current = true;
            await loadAdminData();
            setAuthLoading(false);
            return;
          }
        }

        if (!existingProfile) {
          const invite = await getInviteByEmail(normalizedEmail);
          if (invite) {
            setPendingInvite(invite);
          } else {
            setAuthError(
              `या ईमेलसाठी (${normalizedEmail}) कोणतेही फायनान्स खाते तयार नाही. कृपया तुमच्या मालकाशी किंवा व्यवस्थापनाशी संपर्क साधा.`
            );
          }
          setAuthLoading(false);
          return;
        }

        setProfile(existingProfile);

        // Load tenant user record to check PIN hash (unless just switched by Super Admin)
        const tDoc = await getTenantById(existingProfile.tenant_id);
        if (!tDoc || tDoc.status === 'blocked' || isTenantExpired(tDoc.expiresAt)) {
          if (tDoc) setBlockedTenant(tDoc);
          setAuthLoading(false);
          return;
        }
        const tUsers = await listTenantUsers(existingProfile.tenant_id);
        const myAppUser = tUsers.find((u) => u.id === existingProfile.appUserId) ?? null;

        const hasValidPinSession =
          pinVerifiedRef.current || isPinSessionValid(user.uid, existingProfile.appUserId);

        if (!hasValidPinSession && myAppUser && !isAdmin) {
          setPinCheckUser(myAppUser);
        } else {
          pinVerifiedRef.current = true;
          await loadTenantWorkspace(existingProfile);
        }
      } catch (err) {
        setAuthError(formatFriendlyError(err));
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
      await authPersistenceReady;
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: string }).code) : '';
      if (code === 'auth/popup-blocked') {
        setAuthError('ब्राउझरने लॉगिन पॉप-अप ब्लॉक केले आहे. कृपया पॉप-अप Allow करून पुन्हा प्रयत्न करा.');
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google लॉगिन विंडो बंद केली गेली. पुन्हा प्रयत्न करा.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('या वेब पत्त्यासाठी Firebase मध्ये लॉगिन परवानगी सुरू नाही (Unauthorized domain).');
      } else {
        setAuthError('Google लॉगिन रद्द झाले किंवा अडचण आली. कृपया पुन्हा प्रयत्न करा.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    pinVerifiedRef.current = false;
    clearPinSessions();
    setProfile(null);
    setActiveTenant(null);
    setBlockedTenant(null);
    setPinCheckUser(null);
    setTenants([]);
    setTenantCustomers([]);
    setTenantLoans([]);
    setTenantTeam([]);
    setTenantExpenses([]);
    setTenantSawkarLoans([]);
    setTenantSawkarPayments([]);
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
          if (firebaseUser && profile) {
            markPinSessionVerified(firebaseUser.uid, profile.appUserId);
          }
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
          sawkarLoans={tenantSawkarLoans}
          sawkarPayments={tenantSawkarPayments}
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

      <OfflineIndicator />
    </>
  );
}
