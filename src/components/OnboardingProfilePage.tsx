import React, { useEffect, useMemo, useState } from 'react';
import { LogOut, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { makeLocationKey, parseLocationKey } from '../data/locations';
import { CustomerProfile, LocationTree } from '../types';

export function isValidOnboardingPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '').replace(/^\+/, '');
  return /^\d{10,13}$/.test(cleaned);
}

export function isProfileSetupComplete(
  profile: CustomerProfile,
  activatedKeys: string[]
): boolean {
  if (profile.name.trim().length < 2) return false;
  if (!isValidOnboardingPhone(profile.phone)) return false;
  if (!profile.state || !profile.district || !profile.mandal || !profile.village) {
    return false;
  }
  const locKey = makeLocationKey(
    profile.state,
    profile.district,
    profile.mandal,
    profile.village
  );
  return activatedKeys.includes(locKey);
}

interface OnboardingProfilePageProps {
  profile: CustomerProfile;
  activatedKeys: string[];
  userEmail?: string | null;
  isAdminUser: boolean;
  onComplete: (updated: CustomerProfile) => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
}

export function OnboardingProfilePage({
  profile,
  activatedKeys,
  userEmail,
  isAdminUser,
  onComplete,
  onOpenAdmin,
  onSignOut,
}: OnboardingProfilePageProps) {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [state, setState] = useState(profile.state);
  const [district, setDistrict] = useState(profile.district);
  const [mandal, setMandal] = useState(profile.mandal);
  const [village, setVillage] = useState(profile.village);
  const [errorMsg, setErrorMsg] = useState('');

  const activeTree = useMemo<LocationTree>(() => {
    const tree: LocationTree = {};
    for (const key of activatedKeys) {
      const parsed = parseLocationKey(key);
      if (!parsed) continue;
      const { state: st, district: dist, mandal: man, village: vil } = parsed;
      if (!tree[st]) tree[st] = {};
      if (!tree[st][dist]) tree[st][dist] = {};
      if (!tree[st][dist][man]) tree[st][dist][man] = [];
      if (!tree[st][dist][man].includes(vil)) {
        tree[st][dist][man].push(vil);
      }
    }
    return tree;
  }, [activatedKeys]);

  useEffect(() => {
    const isStillActive =
      profile.state &&
      profile.district &&
      profile.mandal &&
      profile.village &&
      activeTree[profile.state]?.[profile.district]?.[profile.mandal]?.includes(
        profile.village
      );

    if (isStillActive) {
      setState(profile.state);
      setDistrict(profile.district);
      setMandal(profile.mandal);
      setVillage(profile.village);
    }
  }, [profile.state, profile.district, profile.mandal, profile.village, activeTree]);

  useEffect(() => {
    if (!name.trim() && profile.name.trim()) {
      setName(profile.name);
    }
  }, [profile.name, name]);

  const states = Object.keys(activeTree).sort((a, b) => a.localeCompare(b));
  const districts =
    state && activeTree[state]
      ? Object.keys(activeTree[state]).sort((a, b) => a.localeCompare(b))
      : [];
  const mandals =
    state && district && activeTree[state]?.[district]
      ? Object.keys(activeTree[state][district]).sort((a, b) => a.localeCompare(b))
      : [];
  const villages =
    state && district && mandal && activeTree[state]?.[district]?.[mandal]
      ? [...activeTree[state][district][mandal]].sort((a, b) => a.localeCompare(b))
      : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your User Name.');
      return;
    }
    if (!isValidOnboardingPhone(trimmedPhone)) {
      setErrorMsg('Please enter a valid 10-digit Phone Number.');
      return;
    }
    if (!state || !district || !mandal || !village) {
      setErrorMsg('Please select State, District, Mandal, and Village.');
      return;
    }
    const locKey = makeLocationKey(state, district, mandal, village);
    if (!activatedKeys.includes(locKey)) {
      setErrorMsg('Please select an active location.');
      return;
    }

    onComplete({
      ...profile,
      name: trimmedName,
      phone: trimmedPhone,
      state,
      district,
      mandal,
      village,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#E5EBF3] via-[#E2E8F0] to-[#DAE2EE] text-slate-900">
      <header className="h-14 bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs">
        <div className="max-w-4xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="px-2.5 sm:px-3 py-1 rounded-xl bg-white text-[#FF1F2D] text-xs sm:text-lg font-extrabold tracking-tight shadow-xs whitespace-nowrap inline-flex items-center gap-1.5">
            <img
              src="/assets/aistudio/IMG_20261130_163133_6a5f22b5.png"
              alt=""
              referrerPolicy="no-referrer"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white object-contain shrink-0"
            />
            <span>VILLAGE ORDERS .COM</span>
          </div>

          <div className="flex items-center gap-1.5">
            {isAdminUser && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="h-8 px-3 rounded-lg bg-white text-slate-900 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 shadow-xs transition"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md bg-white rounded-3xl border border-slate-200/90 shadow-lg shadow-slate-900/8 p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">Complete Your Details</h1>
            {userEmail && (
              <p className="text-xs text-slate-500 truncate">{userEmail}</p>
            )}
          </div>

          {/* User Name */}
          <div className="space-y-1">
            <label htmlFor="onboard-name" className="block text-xs font-semibold text-slate-800">
              User Name <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="onboard-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter user name"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>
          </div>

          {/* Valid Phone Number */}
          <div className="space-y-1">
            <label htmlFor="onboard-phone" className="block text-xs font-semibold text-slate-800">
              Phone Number <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="onboard-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter valid 10-digit phone number"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>
          </div>

          {/* Select Location: State - District - Mandal - Village */}
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <MapPin className="w-4 h-4 text-[#FF1F2D] shrink-0" />
              <span>
                Select Location <span className="text-rose-600">*</span>
              </span>
            </div>

            {states.length === 0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-2.5 text-xs text-amber-900">
                <p className="font-medium">
                  No locations are activated yet. Locations must be activated from the Admin panel.
                </p>
                {isAdminUser && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Open Admin to Activate Locations</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="onboard-state" className="block text-[11px] font-semibold text-slate-600">
                    State
                  </label>
                  <select
                    id="onboard-state"
                    value={state}
                    onChange={(e) => {
                      setState(e.target.value);
                      setDistrict('');
                      setMandal('');
                      setVillage('');
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select State</option>
                    {states.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="onboard-district" className="block text-[11px] font-semibold text-slate-600">
                    District
                  </label>
                  <select
                    id="onboard-district"
                    value={district}
                    onChange={(e) => {
                      setDistrict(e.target.value);
                      setMandal('');
                      setVillage('');
                    }}
                    disabled={!state}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select District</option>
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="onboard-mandal" className="block text-[11px] font-semibold text-slate-600">
                    Mandal
                  </label>
                  <select
                    id="onboard-mandal"
                    value={mandal}
                    onChange={(e) => {
                      setMandal(e.target.value);
                      setVillage('');
                    }}
                    disabled={!district}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select Mandal</option>
                    {mandals.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="onboard-village" className="block text-[11px] font-semibold text-slate-600">
                    Village
                  </label>
                  <select
                    id="onboard-village"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    disabled={!mandal}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">Select Village</option>
                    {villages.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={states.length === 0}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF4B1F] hover:brightness-105 disabled:opacity-50 text-white text-sm font-semibold shadow-sm active:scale-[0.98] transition"
          >
            Continue
          </button>
        </form>
      </main>
    </div>
  );
}
