import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Phone,
  Store,
  User,
} from 'lucide-react';
import {
  CustomerProfile,
  SupplierRequest,
  SupplyItem,
} from '../types';
import { LocationSelectorButton } from './LocationSelectorButton';
import { PWAInstallButton } from './PWAInstallButton';
import { SupplierRequestModal } from './SupplierRequestModal';

function GoogleMarkIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

interface ProfileTabProps {
  profile: CustomerProfile;
  activatedKeys: string[];
  items: SupplyItem[];
  isSupplierAccepted: boolean;
  latestSupplierRequest?: SupplierRequest | null;
  authUser: FirebaseUser | null;
  authSigningIn: boolean;
  authError: string;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onGoToSupplierTab: () => void;
  onSaveProfile: (updated: CustomerProfile) => void;
  onChangeLocation: (loc: {
    state: string;
    district: string;
    mandal: string;
    village: string;
  }) => void;
  onSubmitSupplierRequest: (payload: {
    supplierName: string;
    contactNumber: string;
    supplyItemId: string;
    supplyItemName: string;
    locationKey: string;
    village: string;
    mandal: string;
    district: string;
    state: string;
    address: string;
    gpsLocation: string;
  }) => void;
}

export function ProfileTab({
  profile,
  activatedKeys,
  items,
  isSupplierAccepted,
  latestSupplierRequest,
  authUser,
  authSigningIn,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
  onGoToSupplierTab,
  onSaveProfile,
  onChangeLocation,
  onSubmitSupplierRequest,
}: ProfileTabProps) {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address || '');
  const [savedNotice, setSavedNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [requestModalOpen, setRequestModalOpen] = useState(false);

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
    setAddress(profile.address || '');
  }, [profile.name, profile.phone, profile.address]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim()) {
      setErrorMsg('Please enter your user name.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Please enter your phone number.');
      return;
    }

    onSaveProfile({
      ...profile,
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
    });
    setSavedNotice('Profile saved successfully');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleAutoLocationChange = (loc: {
    state: string;
    district: string;
    mandal: string;
    village: string;
  }) => {
    onChangeLocation(loc);
    setSavedNotice(`Location updated: ${loc.village}`);
    setTimeout(() => setSavedNotice(''), 2200);
  };

  return (
    <section aria-label="User Profile" className="max-w-md mx-auto space-y-4">
      {/* Google Account Card */}
      <div className="bg-white rounded-3xl border-2 border-slate-300/90 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.14),0_2px_8px_-2px_rgba(15,23,42,0.06)] p-4 space-y-3">
        {authUser ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Google account'}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full border-2 border-indigo-200 object-cover shrink-0 shadow-xs"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-indigo-50 border-2 border-indigo-200 text-indigo-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                  {(authUser.displayName || authUser.email || 'G')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {authUser.displayName || 'Google Account'}
                </div>
                {authUser.email && (
                  <div className="text-[11px] font-medium text-slate-600 truncate">
                    {authUser.email}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onGoogleSignOut}
              className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">Google Account</h2>
              <p className="text-[11px] text-slate-500">
                Sign in with Google to sync your profile details.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={authSigningIn}
              className="h-10 px-3.5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-2 shadow-xs shrink-0 disabled:opacity-60 active:scale-[0.98] transition"
            >
              <GoogleMarkIcon className="w-4 h-4 shrink-0" />
              <span>{authSigningIn ? 'Signing in...' : 'Login with Google'}</span>
            </button>
          </div>
        )}
        {authError && <p className="text-xs font-medium text-rose-600">{authError}</p>}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border-2 border-slate-300/90 border-t-4 border-t-[#FF1F2D] shadow-[0_12px_28px_-6px_rgba(15,23,42,0.16),0_3px_10px_-2px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-3 border-b-2 border-slate-200/80 pb-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border-2 border-rose-200 text-[#FF1F2D] flex items-center justify-center shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">User Profile</h1>
            <p className="text-xs text-slate-600">
              Location saves automatically when selected.
            </p>
          </div>
        </div>

        {/* User Name */}
        <div className="space-y-1.5">
          <label htmlFor="profile-name" className="block text-xs font-bold text-slate-800">
            User Name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter user name"
              className="w-full h-10 pl-10 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition"
            />
          </div>
        </div>

        {/* Phone Number */}
        <div className="space-y-1.5">
          <label htmlFor="profile-phone" className="block text-xs font-bold text-slate-800">
            Phone Number
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter phone number"
              className="w-full h-10 pl-10 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition"
            />
          </div>
        </div>

        {/* Address */}
        <div className="space-y-1.5">
          <label htmlFor="profile-address" className="block text-xs font-bold text-slate-800">
            Address
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="profile-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="eg : H. No. 123/2, Ashok Nagar, Choutuppal, PIN code : 508252"
              className="w-full h-10 pl-10 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            eg : H. No. 123/2, Ashok Nagar, Choutuppal, PIN code : 508252
          </p>
        </div>

        {/* Auto-saving Location Selector */}
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-slate-800">Location</span>
          <LocationSelectorButton
            profile={profile}
            activatedKeys={activatedKeys}
            onChangeLocation={handleAutoLocationChange}
          />
        </div>

        {errorMsg && (
          <p className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700">
            {errorMsg}
          </p>
        )}

        {savedNotice && (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <button
          type="submit"
          className="w-full h-10.5 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF4B1F] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-rose-600/20 active:scale-[0.98] transition"
        >
          Save Profile
        </button>
      </form>

      {/* Supplier Request / Accepted Supplier Card Under Profile */}
      <div
        className={`rounded-3xl border-2 p-4 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.14),0_2px_8px_-2px_rgba(15,23,42,0.06)] ${
          isSupplierAccepted
            ? 'bg-gradient-to-br from-white to-emerald-50/70 border-emerald-300'
            : latestSupplierRequest?.status === 'Pending'
            ? 'bg-gradient-to-br from-white to-amber-50/70 border-amber-300'
            : 'bg-gradient-to-br from-white to-indigo-50/60 border-indigo-200'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-extrabold text-slate-900">Become a Supplier</h2>
            <p className="text-xs text-slate-600">
              {isSupplierAccepted
                ? 'Your supplier account is active.'
                : latestSupplierRequest?.status === 'Pending'
                ? `Request pending Admin approval (${latestSupplierRequest.supplierName} · ${latestSupplierRequest.village}).`
                : latestSupplierRequest?.status === 'Rejected'
                ? 'Previous supplier request was declined. You can submit a new request.'
                : 'Apply to supply items in an active village.'}
            </p>
          </div>
          {isSupplierAccepted ? (
            <button
              type="button"
              onClick={onGoToSupplierTab}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition"
            >
              <span>Supplier</span>
              <CheckCircle2 className="w-4 h-4" />
            </button>
          ) : latestSupplierRequest?.status === 'Pending' ? (
            <span className="h-10 px-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Approval</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setRequestModalOpen(true)}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Supplier Request</span>
            </button>
          )}
        </div>
      </div>

      <PWAInstallButton variant="profile" />

      <SupplierRequestModal
        isOpen={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        items={items}
        activatedKeys={activatedKeys}
        profile={profile}
        onSubmitRequest={onSubmitSupplierRequest}
      />
    </section>
  );
}
