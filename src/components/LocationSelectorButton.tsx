import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import { parseLocationKey } from '../data/locations';
import { CustomerProfile, LocationTree } from '../types';

interface LocationSelectorButtonProps {
  profile: CustomerProfile;
  activatedKeys: string[];
  onChangeLocation: (loc: {
    state: string;
    district: string;
    mandal: string;
    village: string;
  }) => void;
}

export function LocationSelectorButton({
  profile,
  activatedKeys,
  onChangeLocation,
}: LocationSelectorButtonProps) {
  const [state, setState] = useState(profile.state);
  const [district, setDistrict] = useState(profile.district);
  const [mandal, setMandal] = useState(profile.mandal);
  const [village, setVillage] = useState(profile.village);
  const [pickerOpen, setPickerOpen] = useState(false);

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
      activeTree[profile.state]?.[profile.district]?.[profile.mandal]?.includes(profile.village);

    if (isStillActive) {
      setState(profile.state);
      setDistrict(profile.district);
      setMandal(profile.mandal);
      setVillage(profile.village);
    } else {
      setState('');
      setDistrict('');
      setMandal('');
      setVillage('');
    }
  }, [profile.state, profile.district, profile.mandal, profile.village, activeTree]);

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

  const handleStateChange = (nextState: string) => {
    setState(nextState);
    setDistrict('');
    setMandal('');
    setVillage('');
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    setMandal('');
    setVillage('');
  };

  const handleMandalChange = (nextMandal: string) => {
    setMandal(nextMandal);
    setVillage('');
  };

  const handleVillageChange = (nextVillage: string) => {
    setVillage(nextVillage);
    if (nextVillage) {
      onChangeLocation({
        state,
        district,
        mandal,
        village: nextVillage,
      });
      setPickerOpen(false);
    }
  };

  const hasSelectedLocation = Boolean(state && district && mandal && village);
  const locationDisplayText = hasSelectedLocation
    ? `${village}, ${mandal}, ${district}`
    : 'Select Location';

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setPickerOpen((prev) => !prev)}
        className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl border border-slate-300/90 bg-white hover:bg-amber-50/50 shadow-sm flex items-center justify-between gap-2 text-left transition"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[#FF1F2D] shrink-0" />
          <span
            className={`text-sm truncate ${
              hasSelectedLocation ? 'font-semibold text-slate-900' : 'font-semibold text-slate-500'
            }`}
          >
            {locationDisplayText}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
            pickerOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {pickerOpen && (
        <div className="rounded-2xl border border-slate-300/90 bg-white shadow-md p-3 space-y-2">
          {states.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-2">
              No active locations yet. Activate villages in the Admin panel first.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">State</label>
                <select
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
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
                <label className="block text-[11px] font-semibold text-slate-600">District</label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  disabled={!state}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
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
                <label className="block text-[11px] font-semibold text-slate-600">Mandal</label>
                <select
                  value={mandal}
                  onChange={(e) => handleMandalChange(e.target.value)}
                  disabled={!district}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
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
                <label className="block text-[11px] font-semibold text-slate-600">Village</label>
                <select
                  value={village}
                  onChange={(e) => handleVillageChange(e.target.value)}
                  disabled={!mandal}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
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
      )}
    </div>
  );
}
