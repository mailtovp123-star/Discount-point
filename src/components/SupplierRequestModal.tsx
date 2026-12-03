import React, { useState } from 'react';
import { LocateFixed, MapPin, Phone, Store, X } from 'lucide-react';
import { parseLocationKey } from '../data/locations';
import { CustomerProfile, SupplyItem } from '../types';

interface SupplierRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: SupplyItem[];
  activatedKeys: string[];
  profile: CustomerProfile;
  onSubmitRequest: (payload: {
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

export function SupplierRequestModal({
  isOpen,
  onClose,
  items,
  activatedKeys,
  profile,
  onSubmitRequest,
}: SupplierRequestModalProps) {
  const defaultLocKey =
    profile.state && profile.district && profile.mandal && profile.village
      ? `${profile.state}|||${profile.district}|||${profile.mandal}|||${profile.village}`
      : activatedKeys[0] || '';

  const activeItems = items.filter((it) => it.isActive !== false);

  const [supplierName, setSupplierName] = useState(profile.name || '');
  const [contactNumber, setContactNumber] = useState(profile.phone || '');
  const [supplyItemId, setSupplyItemId] = useState(activeItems[0]?.id || '');
  const [locationKey, setLocationKey] = useState(
    activatedKeys.includes(defaultLocKey) ? defaultLocKey : activatedKeys[0] || ''
  );
  const [address, setAddress] = useState('');
  const [gpsLocation, setGpsLocation] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const effectiveSupplyItemId = activeItems.some((i) => i.id === supplyItemId)
    ? supplyItemId
    : activeItems[0]?.id || '';

  if (!isOpen) return null;

  const activeLocations = activatedKeys
    .map((key) => ({ key, parsed: parseLocationKey(key) }))
    .filter(
      (x): x is { key: string; parsed: NonNullable<ReturnType<typeof parseLocationKey>> } =>
        Boolean(x.parsed)
    );

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('GPS is not supported on this device. Please type coordinates manually.');
      return;
    }
    setGpsLoading(true);
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setGpsLocation(`${lat}, ${lng}`);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setErrorMsg('Unable to fetch GPS automatically. You can type your GPS location.');
      },
      { timeout: 8000 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!supplierName.trim()) {
      setErrorMsg('Enter supplier name.');
      return;
    }
    if (!contactNumber.trim()) {
      setErrorMsg('Enter supplier contact number.');
      return;
    }
    const chosenItem = activeItems.find((i) => i.id === effectiveSupplyItemId);
    if (!chosenItem) {
      setErrorMsg('Select a supply item.');
      return;
    }
    const chosenLoc = parseLocationKey(locationKey);
    if (!chosenLoc) {
      setErrorMsg('Select a supplier location / village from active locations.');
      return;
    }

    onSubmitRequest({
      supplierName: supplierName.trim(),
      contactNumber: contactNumber.trim(),
      supplyItemId: chosenItem.id,
      supplyItemName: chosenItem.name,
      locationKey,
      village: chosenLoc.village,
      mandal: chosenLoc.mandal,
      district: chosenLoc.district,
      state: chosenLoc.state,
      address: address.trim(),
      gpsLocation: gpsLocation.trim(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Supplier Request Form"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4" />
            <h2 className="text-sm font-bold">Supplier Request</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          <div className="space-y-1">
            <label htmlFor="sup-name" className="block text-xs font-semibold text-slate-800">
              Supplier Name
            </label>
            <input
              id="sup-name"
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="Enter supplier / shop name"
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sup-phone" className="block text-xs font-semibold text-slate-800">
              Supplier Contact Number
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sup-phone"
                type="tel"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="Enter contact number"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="sup-item" className="block text-xs font-semibold text-slate-800">
              Select Supply Item
            </label>
            <select
              id="sup-item"
              value={effectiveSupplyItemId}
              onChange={(e) => setSupplyItemId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-rose-500"
            >
              {activeItems.length === 0 ? (
                <option value="">No items available</option>
              ) : (
                activeItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.unitLabel})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="sup-loc" className="block text-xs font-semibold text-slate-800">
              Supplier Location / Village
            </label>
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-rose-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="sup-loc"
                value={locationKey}
                onChange={(e) => setLocationKey(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
              >
                {activeLocations.length === 0 ? (
                  <option value="">No active locations (ask Admin)</option>
                ) : (
                  activeLocations.map(({ key, parsed }) => (
                    <option key={key} value={key}>
                      {parsed.village} ({parsed.mandal}, {parsed.district})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="sup-addr" className="block text-xs font-semibold text-slate-800">
              Supplier Address (Optional)
            </label>
            <textarea
              id="sup-addr"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="eg : Shop No. 123/2, Ashok Nagar, Choutuppal, PIN code : 508252"
              className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sup-gps" className="block text-xs font-semibold text-slate-800">
              Supplier GPS Location (Optional)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sup-gps"
                type="text"
                value={gpsLocation}
                onChange={(e) => setGpsLocation(e.target.value)}
                placeholder="e.g. 17.2045, 79.1982"
                className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 tabular-nums focus:outline-none focus:border-rose-500"
              />
              <button
                type="button"
                onClick={handleGetGps}
                disabled={gpsLoading}
                className="h-9 px-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{gpsLoading ? 'Getting...' : 'Get GPS'}</span>
              </button>
            </div>
          </div>

          {errorMsg && <p className="text-xs font-medium text-rose-600">{errorMsg}</p>}

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={activeLocations.length === 0 || activeItems.length === 0}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF4B1F] text-white text-xs font-semibold shadow-sm disabled:opacity-40 transition"
            >
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
