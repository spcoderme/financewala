import { useState } from 'react';
import { ShieldCheck, Lock, LogIn, AlertCircle, KeyRound } from 'lucide-react';
import { User } from 'firebase/auth';
import { AppUserRecord, InviteRecord, TenantRecord } from '../types';
import { getPlanLabelMr, isTenantExpired, formatTimestampMr, toDevanagariDigits } from '../utils/marathi';
import { verifyPin } from '../utils/pinHash';

interface AuthGateProps {
  firebaseUser: User | null;
  authLoading: boolean;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  pendingInvite: InviteRecord | null;
  onAcceptInvite: () => void;
  blockedTenant: TenantRecord | null;
  pinCheckUser: AppUserRecord | null;
  onPinVerified: () => void;
  onSwitchToSuperAdmin?: () => void;
  authError: string | null;
}

export function AuthGate({
  firebaseUser,
  authLoading,
  signingIn,
  onGoogleSignIn,
  onSignOut,
  pendingInvite,
  onAcceptInvite,
  blockedTenant,
  pinCheckUser,
  onPinVerified,
  onSwitchToSuperAdmin,
  authError,
}: AuthGateProps) {
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinCheckUser) return;
    setPinError('');
    setVerifying(true);
    try {
      const ok = await verifyPin(pin, pinCheckUser.pinHash);
      if (!ok) {
        setPinError('चुकीचा PIN टाकला आहे. कृपया पुन्हा प्रयत्न करा.');
        return;
      }
      setPin('');
      onPinVerified();
    } catch {
      setPinError('PIN तपासताना अडचण आली.');
    } finally {
      setVerifying(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-4 border-[#0B5D46]/20 border-t-[#0B5D46] rounded-full animate-spin mx-auto" />
          <p className="text-[15px] font-medium text-[#52645F]">लोड होत आहे...</p>
        </div>
      </div>
    );
  }

  // Case 1: Blocked or Expired Tenant Account
  if (blockedTenant) {
    const expired = isTenantExpired(blockedTenant.expiresAt);
    return (
      <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-7 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0F1F1B]">
              {expired ? 'प्लॅनची मुदत संपली आहे' : 'खाते तात्पुरते बंद आहे'}
            </h1>
            <p className="text-[15px] text-[#52645F] mt-2 leading-relaxed">
              <strong className="text-[#0F1F1B]">{blockedTenant.financeName}</strong> या खात्याचा लॉगिन बंद केला आहे.
              आपला सर्व डेटा सुरक्षित आहे (काहीही डिलीट केलेले नाही).
            </p>
          </div>
          <div className="bg-[#F6F8F7] rounded-2xl p-4 text-[14px] text-[#334842] space-y-1.5 text-left">
            <div className="flex justify-between gap-2">
              <span className="text-[#52645F]">सध्याचा प्लॅन</span>
              <span className="font-semibold">{getPlanLabelMr(blockedTenant.plan)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#52645F]">मुदत संपण्याची तारीख</span>
              <span className="font-semibold num-tabular">{formatTimestampMr(blockedTenant.expiresAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#52645F]">खाते स्थिती</span>
              <span className="font-semibold text-[#B91C1C]">
                {expired ? 'मुदत संपली' : 'बंद (Blocked)'}
              </span>
            </div>
          </div>
          <p className="text-[13px] text-[#52645F]">
            खाते पुन्हा सुरू करण्यासाठी कृपया <strong>Super Admin</strong> शी संपर्क साधा.
          </p>
          <div className="space-y-2.5">
            {onSwitchToSuperAdmin && (
              <button
                type="button"
                onClick={onSwitchToSuperAdmin}
                className="w-full h-12 rounded-xl bg-[#0B5D46] text-white font-semibold text-[15px] hover:bg-[#084735] cursor-pointer"
              >
                Super Admin पॅनेलवर परत जा
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-12 rounded-xl border border-[#D8E0DD] text-[#0F1F1B] font-semibold text-[15px] hover:bg-[#F3F6F5] cursor-pointer"
            >
              लॉग आउट करा
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Pending Email Invite for Owner or Collector
  if (firebaseUser && pendingInvite) {
    return (
      <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-7 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F3EF] text-[#0B5D46] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0F1F1B]">खाते आमंत्रण मिळाले</h1>
            <p className="text-[15px] text-[#52645F] mt-2 leading-relaxed">
              <strong className="text-[#0F1F1B]">{pendingInvite.name}</strong> ({toDevanagariDigits(pendingInvite.mobile)})
              यांच्यासाठी <strong>{pendingInvite.role === 'owner' ? 'Finance Owner' : 'Collection Boy'}</strong> खाते तयार आहे.
            </p>
          </div>
          <button
            type="button"
            onClick={onAcceptInvite}
            className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] cursor-pointer"
          >
            खाते सुरू करा
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full h-11 rounded-xl text-[#52645F] font-semibold text-[14px] hover:bg-[#F3F6F5] cursor-pointer"
          >
            दुसरे खाते निवडा
          </button>
        </div>
      </div>
    );
  }

  // Case 3: PIN Verification for Owner / Collector
  if (firebaseUser && pinCheckUser) {
    return (
      <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-4">
        <form
          onSubmit={handleVerifyPin}
          className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-7 space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#E8F3EF] text-[#0B5D46] flex items-center justify-center mx-auto">
              <KeyRound className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#0F1F1B]">PIN टाकून लॉगिन करा</h1>
            <p className="text-[14px] text-[#52645F]">
              {pinCheckUser.name} · {toDevanagariDigits(pinCheckUser.mobile)}
            </p>
          </div>

          <div>
            <label htmlFor="login-pin" className="block text-[14px] font-semibold text-[#334842] mb-2">
              तुमचा ४ ते ६ अंकी PIN
            </label>
            <input
              id="login-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full h-14 text-center text-2xl tracking-[0.45em] font-bold bg-[#F6F8F7] border border-[#D8E0DD] rounded-2xl focus:outline-none focus:border-[#0B5D46] focus:bg-white num-tabular"
            />
            {pinError && (
              <p className="text-[13px] font-semibold text-[#B91C1C] mt-2 text-center">
                {pinError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={verifying || pin.length < 4}
            className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[17px] hover:bg-[#084735] disabled:opacity-45 cursor-pointer"
          >
            {verifying ? 'तपासत आहे...' : 'लॉगिन करा'}
          </button>

          <div className="flex flex-col gap-2 pt-1">
            {onSwitchToSuperAdmin && (
              <button
                type="button"
                onClick={onSwitchToSuperAdmin}
                className="w-full h-11 rounded-xl text-[#0B5D46] font-semibold text-[14px] hover:bg-[#E8F3EF] cursor-pointer"
              >
                Super Admin पॅनेलवर जा
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-11 rounded-xl text-[#52645F] font-semibold text-[14px] hover:bg-[#F3F6F5] cursor-pointer"
            >
              लॉग आउट
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Case 4: Not Signed In Yet
  return (
    <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#0B5D46] text-white flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-[26px] font-bold text-[#0F1F1B] leading-tight">
            फायनान्स वसुली प्लॅटफॉर्म
          </h1>
          <p className="text-[15px] text-[#52645F] leading-relaxed">
            प्रत्येक फायनान्सचा डेटा पूर्णपणे वेगळा व सुरक्षित. सुरू करण्यासाठी Google खात्याने लॉगिन करा.
          </p>
        </div>

        <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-2xl p-4 space-y-2 text-[14px] text-[#334842]">
          <div className="font-semibold text-[#0F1F1B]">३ सुरक्षित भूमिका:</div>
          <p>१. <strong>Super Admin</strong> — सर्व फायनान्स खाती, प्लॅन व PIN रिसेट</p>
          <p>२. <strong>Finance Owner</strong> — फक्त स्वतःचे ग्राहक, वसुली व अहवाल</p>
          <p>३. <strong>Collection Boy</strong> — फक्त नेमून दिलेल्या ग्राहकांची वसुली</p>
        </div>

        {authError && (
          <div className="p-3.5 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-[13px] font-semibold">
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={signingIn}
          onClick={onGoogleSignIn}
          className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[17px] flex items-center justify-center gap-2.5 hover:bg-[#084735] active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
        >
          <LogIn className="w-5 h-5 shrink-0" />
          <span>{signingIn ? 'लॉगिन होत आहे...' : 'Google ने लॉगिन करा'}</span>
        </button>

        {firebaseUser && !pendingInvite && (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full h-11 rounded-xl text-[#52645F] font-semibold text-[14px] hover:bg-[#F3F6F5] cursor-pointer"
          >
            लॉग आउट ({firebaseUser.email})
          </button>
        )}
      </div>
    </div>
  );
}
