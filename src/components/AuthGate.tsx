import { useState } from 'react';
import {
  AlertCircle,
  KeyRound,
  UserCheck,
  Users,
  Phone,
  LogOut,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppUserRecord, InviteRecord, TenantRecord } from '../types';
import {
  getPlanLabelMr,
  isTenantExpired,
  formatTimestampMr,
  toDevanagariDigits,
} from '../utils/marathi';
import { verifyPin } from '../utils/pinHash';
import { BrandLogo, LOGIN_BANNER_SRC } from './BrandLogo';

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

function GoogleMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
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
  const [bannerFailed, setBannerFailed] = useState(false);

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
        <div className="text-center space-y-4">
          <BrandLogo size="lg" className="mx-auto shadow-md" />
          <div className="w-7 h-7 border-[3px] border-[#0B5D46]/20 border-t-[#0B5D46] rounded-full animate-spin mx-auto" />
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
        <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-7 space-y-5 text-center shadow-sm">
          <div className="flex flex-col items-center gap-3">
            <BrandLogo size="md" />
            <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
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
          <div className="bg-[#F6F8F7] rounded-2xl p-4 text-[14px] text-[#334842] space-y-2 text-left">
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
            खाते पुन्हा सुरू करण्यासाठी कृपया व्यवस्थापनाशी संपर्क साधा.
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
        <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-8 space-y-5 text-center shadow-sm">
          <BrandLogo size="lg" className="mx-auto" />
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
            className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] cursor-pointer"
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
          className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm"
        >
          <div className="text-center space-y-3">
            <BrandLogo size="lg" className="mx-auto" />
            <div>
              <h1 className="text-2xl font-bold text-[#0F1F1B]">PIN टाकून लॉगिन करा</h1>
              <p className="text-[14px] text-[#52645F] mt-1">
                {pinCheckUser.name} · {toDevanagariDigits(pinCheckUser.mobile)}
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="login-pin"
              className="flex items-center justify-center gap-1.5 text-[14px] font-semibold text-[#334842] mb-2.5"
            >
              <KeyRound className="w-4 h-4 text-[#0B5D46]" />
              <span>तुमचा ४ ते ६ अंकी PIN</span>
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
              className="w-full h-14 text-center text-2xl tracking-[0.5em] font-bold bg-[#F6F8F7] border border-[#D8E0DD] rounded-2xl focus:outline-none focus:border-[#0B5D46] focus:ring-2 focus:ring-[#0B5D46]/15 focus:bg-white num-tabular transition-colors"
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
            className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[17px] hover:bg-[#084735] active:scale-[0.99] transition-all disabled:opacity-45 cursor-pointer"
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
              className="w-full h-11 rounded-xl text-[#52645F] font-semibold text-[14px] hover:bg-[#F3F6F5] cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>लॉग आउट</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Case 4: Main Branded Login Page (Desktop Split + Crisp Mobile Layout)
  return (
    <div className="min-h-dvh bg-[#F6F8F7] text-[#0F1F1B] flex items-stretch justify-center lg:p-6">
      <div className="w-full lg:max-w-5xl bg-white lg:rounded-[32px] lg:border lg:border-[#E2E8E5] lg:shadow-[0_24px_60px_-24px_rgba(11,93,70,0.16)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-dvh lg:min-h-[650px]">
        {/* Left Visual Brand Showcase (Desktop Full Height / Mobile Header Banner) */}
        <div className="lg:col-span-6 relative bg-[#083F30] text-white flex flex-col justify-between p-6 sm:p-8 lg:p-10 min-h-[260px] lg:min-h-full overflow-hidden">
          {!bannerFailed && (
            <img
              src={LOGIN_BANNER_SRC}
              alt="सुरज पवार फायनान्स नोंदवही"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
            />
          )}
          {/* Measured dark emerald contrast scrim */}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#062C21] via-[#084131]/75 to-[#0B5D46]/55"
            aria-hidden="true"
          />

          {/* Top Brand Lockup */}
          <div className="relative z-10 flex items-center gap-3.5">
            <BrandLogo size="md" className="ring-1 ring-white/25" />
            <div>
              <div className="text-[20px] sm:text-[22px] font-bold leading-tight tracking-tight text-white">
                सुरज पवार फायनान्स
              </div>
              <div className="text-[13px] text-white/80 mt-0.5">
                हप्ता वसुली व हिशेब व्यवस्थापन
              </div>
            </div>
          </div>

          {/* Bottom Editorial Statement */}
          <div className="relative z-10 mt-8 lg:mt-0 space-y-5">
            <div className="space-y-2.5 max-w-md">
              <h1 className="text-[26px] sm:text-[32px] font-bold leading-[1.2] text-white [text-wrap:balance]">
                रोज व आठवडा वसुलीचा सोपा आणि सुरक्षित हिशेब.
              </h1>
              <p className="text-[15px] text-white/85 leading-relaxed">
                प्रत्येक फायनान्सचा डेटा पूर्णपणे वेगळा — मालक आणि कलेक्शन बॉयसाठी स्वतंत्र व सुरक्षित प्रवेश.
              </p>
            </div>

            <div className="hidden lg:block pt-5 border-t border-white/20 space-y-2.5 text-[14px] text-white/90">
              <div className="flex items-center justify-between">
                <span className="text-white/75">हप्ता नोंद</span>
                <span className="font-semibold">फक्त ४ टचमध्ये पूर्ण</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/75">पावती व आठवण</span>
                <span className="font-semibold">थेट व्हॉट्सॲपवर</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/75">डेटा सुरक्षा</span>
                <span className="font-semibold">स्वतंत्र tenant_id संरक्षण</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-6 p-6 sm:p-8 lg:p-12 flex flex-col justify-between bg-white">
          <div className="my-auto max-w-md w-full mx-auto space-y-7">
            {/* Heading */}
            <div className="space-y-2">
              <h2 className="text-[26px] font-bold text-[#0F1F1B] leading-tight">
                खात्यात लॉगिन करा
              </h2>
              <p className="text-[15px] text-[#52645F] leading-relaxed">
                सुरू करण्यासाठी तुमच्या नोंदणीकृत Google खात्याने साइन इन करा.
              </p>
            </div>

            {/* Error Notice */}
            {authError && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#FEE2E2] text-[#991B1B] text-[14px] font-medium leading-relaxed"
              >
                {authError}
              </div>
            )}

            {/* Primary Google Sign-In Button */}
            <div className="space-y-3">
              <button
                type="button"
                disabled={signingIn}
                onClick={onGoogleSignIn}
                className="w-full h-14 px-5 rounded-2xl bg-white border border-[#CBD5D1] text-[#0F1F1B] font-bold text-[16px] flex items-center justify-center gap-3 shadow-xs hover:bg-[#F6F8F7] hover:border-[#0B5D46]/50 active:scale-[0.99] transition-all disabled:opacity-55 cursor-pointer"
              >
                <GoogleMark />
                <span>{signingIn ? 'लॉगिन होत आहे...' : 'Google ने लॉगिन करा'}</span>
              </button>

              {firebaseUser && !pendingInvite && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full h-11 rounded-xl text-[#52645F] font-semibold text-[14px] hover:bg-[#F3F6F5] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>लॉग आउट ({firebaseUser.email})</span>
                </button>
              )}
            </div>

            {/* Clean Unboxed 3-Role Overview */}
            <div className="pt-6 border-t border-[#E8ECEB] space-y-4">
              <div className="text-[13px] font-semibold text-[#52645F]">
                या प्लॅटफॉर्मवरील भूमिका
              </div>

              <div className="divide-y divide-[#F0F3F2]">
                <div className="py-3 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#E8F3EF] text-[#0B5D46] flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#0F1F1B]">Finance Owner</div>
                    <div className="text-[13px] text-[#52645F]">
                      फक्त स्वतःचे ग्राहक, वसुली, खर्च आणि व्हॉट्सॲप पावती
                    </div>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EEF2F1] text-[#1F332E] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#0F1F1B]">Collection Boy</div>
                    <div className="text-[13px] text-[#52645F]">
                      फक्त नेमून दिलेल्या ग्राहकांची हप्ता वसुली नोंद
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quiet Footer Contact */}
          <div className="pt-8 mt-6 border-t border-[#F0F3F2] flex items-center justify-between flex-wrap gap-2 text-[13px] text-[#52645F]">
            <span>मालक: सुरज पवार</span>
            <a
              href="tel:9403030164"
              className="inline-flex items-center gap-1.5 font-semibold text-[#0B5D46] hover:underline num-tabular"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>९४०३०३०१६४</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
