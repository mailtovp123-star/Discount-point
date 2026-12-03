import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { makeLocationKey, parseLocationKey } from '../data/locations';
import {
  CustomerProfile,
  OrderItem,
  Supplier,
  SupplierItemConfig,
  SupplyItem,
} from '../types';
import {
  findActiveSupplierItemConfig,
  findConfiguredSupplierItem,
  formatDeliveryScheduleDisplay,
  formatQtyNumber,
  getQuantityInBaseUnits,
  getSupplierItems,
  getSupplierItemStockStatus,
  isSupplierItemAvailableNow,
} from '../utils/suppliers';

interface OrderMakerProps {
  items: SupplyItem[];
  activatedKeys: string[];
  suppliers: Supplier[];
  orders: OrderItem[];
  profile: CustomerProfile;
  onGoToProfile: () => void;
  onPlaceOrder: (
    order: Omit<OrderItem, 'id' | 'orderNumber' | 'placedAt' | 'status'>
  ) => Promise<void> | void;
}

const SUBJECT_GRADIENTS: Record<string, string> = {
  mutton: 'from-[#FF0F39] to-[#FF511A]',
  chicken: 'from-[#F97316] to-[#EA580C]',
  fish: 'from-[#0284C7] to-[#2563EB]',
  prawns: 'from-[#EC4899] to-[#E11D48]',
  eggs: 'from-[#D97706] to-[#F59E0B]',
};

export function OrderMaker({
  items,
  activatedKeys,
  suppliers,
  orders,
  profile,
  onGoToProfile,
  onPlaceOrder,
}: OrderMakerProps) {
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const profileLocationKey =
    profile.state && profile.district && profile.mandal && profile.village
      ? makeLocationKey(profile.state, profile.district, profile.mandal, profile.village)
      : '';

  const hasActiveProfileLocation = Boolean(
    profileLocationKey && activatedKeys.includes(profileLocationKey)
  );

  const activeItems = useMemo(
    () => items.filter((it) => it.isActive !== false),
    [items]
  );

  // Only show items that have an active, in-window supplier in the selected location
  // (includes both active Admin items and supplier-created custom items)
  const sortedItems = useMemo(() => {
    const now = new Date(nowTick);
    if (!hasActiveProfileLocation) return [] as SupplyItem[];

    const locationSuppliers = suppliers.filter(
      (s) => s.locationKey === profileLocationKey && s.isActive !== false
    );

    const adminMatched = activeItems.filter((it) =>
      locationSuppliers.some((s) => Boolean(findActiveSupplierItemConfig(s, it, now)))
    );

    const knownAdminKeys = new Set(
      items.flatMap((it) => [it.id.trim().toLowerCase(), it.name.trim().toLowerCase()])
    );
    const customSeen = new Set<string>();
    const customMatched: SupplyItem[] = [];

    for (const sup of locationSuppliers) {
      for (const cfg of getSupplierItems(sup)) {
        const nameKey = cfg.itemName.trim().toLowerCase();
        const idKey = cfg.itemId.trim().toLowerCase();
        if (!nameKey) continue;
        if (knownAdminKeys.has(idKey) || knownAdminKeys.has(nameKey)) continue;
        if (!isSupplierItemAvailableNow(cfg, now).available) continue;
        if (customSeen.has(nameKey)) continue;
        customSeen.add(nameKey);
        customMatched.push({
          id: cfg.itemId,
          name: cfg.itemName,
          unitLabel: cfg.unitLabel,
          unitShort: cfg.unitShort,
          unitType: cfg.unitType,
          defaultPrice: cfg.price,
          defaultStep: cfg.step,
          isActive: true,
        });
      }
    }

    return [...adminMatched, ...customMatched];
  }, [activeItems, items, suppliers, hasActiveProfileLocation, profileLocationKey, nowTick]);

  const [selectedItemId, setSelectedItemId] = useState<string>('');

  useEffect(() => {
    setSelectedItemId((prev) => {
      if (prev && sortedItems.some((it) => it.id === prev)) {
        return prev;
      }
      return sortedItems[0]?.id || '';
    });
  }, [sortedItems]);

  useEffect(() => {
    setOrderNotice(null);
  }, [profileLocationKey]);

  const foundIndex = selectedItemId
    ? sortedItems.findIndex((it) => it.id === selectedItemId)
    : -1;
  const safeIndex = foundIndex >= 0 ? foundIndex : 0;
  const item: SupplyItem | undefined = sortedItems[safeIndex];

  const { matchingSuppliers, offScheduleSuppliers } = useMemo(() => {
    const now = new Date(nowTick);
    if (!item || !hasActiveProfileLocation) {
      return {
        matchingSuppliers: [] as { supplier: Supplier; itemConfig: SupplierItemConfig }[],
        offScheduleSuppliers: [] as { supplierName: string; scheduleLabel: string }[],
      };
    }

    const matched: { supplier: Supplier; itemConfig: SupplierItemConfig }[] = [];
    const closed: { supplierName: string; scheduleLabel: string }[] = [];

    for (const s of suppliers) {
      if (s.locationKey !== profileLocationKey) continue;
      const cfg = findConfiguredSupplierItem(s, item);
      if (!cfg) continue;

      const status = isSupplierItemAvailableNow(cfg, now);
      if (status.available) {
        matched.push({ supplier: s, itemConfig: cfg });
      } else if (status.scheduleLabel) {
        closed.push({ supplierName: s.name, scheduleLabel: status.scheduleLabel });
      }
    }

    return { matchingSuppliers: matched, offScheduleSuppliers: closed };
  }, [suppliers, hasActiveProfileLocation, profileLocationKey, item, nowTick]);

  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');

  useEffect(() => {
    if (matchingSuppliers.length === 0) {
      setSelectedSupplierId('');
      return;
    }
    if (!matchingSuppliers.some((entry) => entry.supplier.id === selectedSupplierId)) {
      setSelectedSupplierId(matchingSuppliers[0].supplier.id);
    }
  }, [matchingSuppliers, selectedSupplierId]);

  const selectedEntry = matchingSuppliers.find(
    (entry) => entry.supplier.id === selectedSupplierId
  );
  const selectedSupplier = selectedEntry?.supplier;
  const selectedItemConfig = selectedEntry?.itemConfig;

  const activePrice = selectedItemConfig ? selectedItemConfig.price : item?.defaultPrice ?? 0;
  const activeUnitLabel = selectedItemConfig
    ? selectedItemConfig.unitLabel
    : item?.unitLabel ?? '1 kg';
  const activeUnitShort = selectedItemConfig
    ? selectedItemConfig.unitShort
    : item?.unitShort ?? 'kg';
  const activeStep = selectedItemConfig ? selectedItemConfig.step : item?.defaultStep ?? 1;
  const minQty = activeStep;

  const [quantity, setQuantity] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [orderNotice, setOrderNotice] = useState<{ text: string; needsProfile?: boolean } | null>(
    null
  );

  useEffect(() => {
    setOrderNotice(null);
  }, [item?.id, selectedSupplierId]);

  useEffect(() => {
    setQuantity((prev) => {
      if (activeStep === 1) {
        return Math.max(1, Math.round(prev));
      }
      return prev >= minQty ? Math.round(prev * 2) / 2 : minQty;
    });
  }, [activeStep, minQty, item?.id]);

  if (!hasActiveProfileLocation) {
    return (
      <section className="max-w-md mx-auto bg-white rounded-3xl border-2 border-slate-300/90 shadow-md p-6 text-center space-y-2.5">
        <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-[#FF1F2D] flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Select Location</h2>
        <p className="text-xs font-medium text-slate-600">
          Please select your location at the top to view available items.
        </p>
      </section>
    );
  }

  if (!item) {
    return (
      <section className="max-w-md mx-auto bg-white rounded-3xl border-2 border-slate-300/90 shadow-md p-7 text-center space-y-2.5">
        <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <Clock className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Item available soon</h2>
        <p className="text-xs text-slate-500">
          No suppliers are available in {profile.village} right now.
        </p>
      </section>
    );
  }

  const stockStatus =
    selectedSupplier && selectedItemConfig
      ? getSupplierItemStockStatus(selectedSupplier.id, selectedItemConfig, orders)
      : null;

  const requestedBaseQty = getQuantityInBaseUnits(quantity, activeUnitLabel, activeUnitShort);
  const exceedsStock =
    Boolean(stockStatus?.hasLimit) && requestedBaseQty > (stockStatus?.remainingQty ?? 0);
  const isOutOfStock = Boolean(stockStatus?.hasLimit) && (stockStatus?.remainingQty ?? 0) <= 0;

  // Calculate max orderable `quantity` steps for the "Use X" suggestion button
  const suggestedMaxQtyInput = (() => {
    if (!stockStatus?.hasLimit || stockStatus.remainingQty <= 0) return 0;
    const perStepBase = getQuantityInBaseUnits(1, activeUnitLabel, activeUnitShort) || 1;
    const rawUnits = stockStatus.remainingQty / perStepBase;
    const stepped = Math.floor((rawUnits + 1e-9) / activeStep) * activeStep;
    return Number(stepped.toFixed(2));
  })();

  const handlePrevItem = () => {
    setOrderNotice(null);
    const prevIdx = (safeIndex - 1 + sortedItems.length) % sortedItems.length;
    setSelectedItemId(sortedItems[prevIdx]?.id || '');
  };

  const handleNextItem = () => {
    setOrderNotice(null);
    const nextIdx = (safeIndex + 1) % sortedItems.length;
    setSelectedItemId(sortedItems[nextIdx]?.id || '');
  };

  const handleDecrement = () => {
    setOrderNotice(null);
    setQuantity((prev) => {
      const next = Number((prev - activeStep).toFixed(2));
      return next >= minQty ? next : minQty;
    });
  };

  const handleIncrement = () => {
    setOrderNotice(null);
    setQuantity((prev) => Number((prev + activeStep).toFixed(2)));
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setOrderNotice(null);
    const raw = parseFloat(e.target.value);
    if (Number.isNaN(raw)) {
      setQuantity(minQty);
      return;
    }
    setQuantity(Math.max(minQty, raw));
  };

  const subtotal = Math.round(quantity * activePrice);
  const totalAmount = Math.max(0, subtotal);

  const isProfileComplete = Boolean(profile.name.trim() && profile.phone.trim());

  const handleOrderNow = async () => {
    if (submitting) return;
    setOrderNotice(null);

    if (!isProfileComplete) {
      setOrderNotice({
        text: 'Please complete your User Name and Phone Number in Profile before placing your first order.',
        needsProfile: true,
      });
      return;
    }

    if (!hasActiveProfileLocation) {
      setOrderNotice({
        text: 'Please select your location at the top before placing your order.',
      });
      return;
    }

    if (!selectedSupplier || !selectedItemConfig) {
      setOrderNotice({
        text: `No Supply in Your village for ${item.name}.`,
      });
      return;
    }

    // Re-verify schedule right at order submission
    const currentAvail = isSupplierItemAvailableNow(selectedItemConfig, new Date());
    if (!currentAvail.available) {
      setOrderNotice({
        text: currentAvail.scheduleLabel
          ? `${selectedSupplier.name} is currently closed for ${item.name} (${currentAvail.scheduleLabel}).`
          : `${selectedSupplier.name} is currently unavailable for ${item.name}.`,
      });
      return;
    }

    if (stockStatus?.hasLimit) {
      if (stockStatus.remainingQty <= 0) {
        setOrderNotice({
          text: `Out of stock: 0 ${activeUnitShort} ${item.name} is available from ${selectedSupplier.name}.`,
        });
        return;
      }
      if (requestedBaseQty > stockStatus.remainingQty) {
        setOrderNotice({
          text: `Only ${formatQtyNumber(stockStatus.remainingQty)} ${activeUnitShort} ${item.name} is available.`,
        });
        return;
      }
    }

    const parsedLoc = parseLocationKey(profileLocationKey);
    const orderLocation = parsedLoc
      ? `${parsedLoc.village}, ${parsedLoc.mandal}, ${parsedLoc.district}`
      : selectedSupplier.village;

    setSubmitting(true);
    try {
      await onPlaceOrder({
        subjectId: selectedItemConfig.itemId || item.id,
        subjectName: item.name,
        unitLabel: activeUnitLabel,
        unitShort: activeUnitShort,
        unitPrice: activePrice,
        quantity,
        subtotal,
        discount: 0,
        totalAmount,
        orderLocation,
        customerName: profile.name.trim(),
        customerPhone: profile.phone.trim(),
        customerAddress: profile.address?.trim() || orderLocation,
        supplierId: selectedSupplier.id,
        supplierOwnerUid: selectedSupplier.ownerUid,
        supplierName: selectedSupplier.name,
        supplierPhone: selectedSupplier.phone.trim() || profile.phone.trim(),
        supplierAddress: selectedSupplier.address,
        supplierVillage: `${selectedSupplier.village}, ${selectedSupplier.mandal}, ${selectedSupplier.district}`,
        supplierGps: selectedSupplier.gpsLocation || undefined,
        deliveryDateTimeText: deliveryDisplay || undefined,
      });
    } catch (err) {
      setOrderNotice({
        text: err instanceof Error ? err.message : 'Unable to place order right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formattedQtyDisplay = Number.isInteger(quantity) ? quantity.toString() : quantity.toFixed(1);
  const unitUpper = activeUnitShort.toUpperCase();
  const unitLabelUpper = activeUnitLabel.toUpperCase();
  const activeGradient = SUBJECT_GRADIENTS[item.id] ?? 'from-[#FF0F39] to-[#FF511A]';
  const deliveryDisplay = selectedItemConfig
    ? formatDeliveryScheduleDisplay(selectedItemConfig)
    : null;

  return (
    <section aria-label="Order Maker" className="max-w-md mx-auto">
      <div className="bg-gradient-to-b from-[#FFFDF9] via-[#FFF8F0] to-[#FFF2E8] rounded-3xl border-2 border-orange-200/90 shadow-lg shadow-slate-900/8 p-4 space-y-3">
        {/* Subject Slide Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 bg-white/90 border border-rose-200/80 rounded-2xl p-1.5 shadow-xs">
            <button
              type="button"
              onClick={handlePrevItem}
              aria-label="Previous item"
              className="h-10 w-10 flex items-center justify-center rounded-xl bg-white border border-slate-200/80 text-rose-600 shadow-xs hover:bg-slate-50 active:scale-95 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex-1 flex justify-center">
              <div
                className={`min-w-[132px] text-center px-6 py-2 rounded-xl bg-gradient-to-r ${activeGradient} text-white font-semibold text-sm shadow-sm whitespace-nowrap transition-all`}
              >
                {item.name}
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextItem}
              aria-label="Next item"
              className="h-10 w-10 flex items-center justify-center rounded-xl bg-white border border-slate-200/80 text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5">
            {sortedItems.map((it, idx) => (
              <button
                key={it.id}
                type="button"
                aria-label={`Select ${it.name}`}
                onClick={() => {
                  setOrderNotice(null);
                  setSelectedItemId(it.id);
                }}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === safeIndex
                    ? 'w-6 bg-gradient-to-r from-[#FF0F39] to-[#FF511A]'
                    : 'w-2 bg-rose-200 hover:bg-rose-300'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Supplier Selector (for customer's Profile location + selected material) */}
        <div className="space-y-1.5">
          <label htmlFor="order-supplier" className="block text-[11px] font-semibold text-slate-700">
            Select Supplier
          </label>
          <div className="relative">
            <Store className="w-3.5 h-3.5 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="order-supplier"
              value={selectedSupplierId}
              onChange={(e) => {
                setOrderNotice(null);
                setSelectedSupplierId(e.target.value);
              }}
              disabled={matchingSuppliers.length === 0}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
            >
              {matchingSuppliers.length === 0 ? (
                <option value="">No supplier</option>
              ) : (
                matchingSuppliers.map(({ supplier: sup, itemConfig }) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} (₹{itemConfig.price}/{itemConfig.unitShort})
                  </option>
                ))
              )}
            </select>
          </div>

          {deliveryDisplay && (
            <div className="rounded-xl border border-indigo-200/80 bg-white/95 px-3 py-2 flex items-start gap-2 shadow-xs">
              <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div className="min-w-0 leading-snug">
                <div className="text-[11px] font-semibold text-slate-500">
                  Delivery Date &amp; Time
                </div>
                <div className="text-xs font-bold text-slate-900">
                  {deliveryDisplay}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Quantity & Amount Bar */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-amber-100/80 to-orange-100/70 border border-amber-300/80 rounded-2xl px-4 py-3 shadow-xs">
          <span className="tabular-nums text-sm font-semibold text-slate-900">
            {formattedQtyDisplay} {unitUpper} {item.name} Price
          </span>
          <span className="tabular-nums text-base font-bold text-[#FF1F2D] whitespace-nowrap">
            {totalAmount} Rs
          </span>
        </div>

        {matchingSuppliers.length === 0 && (
          hasActiveProfileLocation ? (
            <div className="rounded-2xl border-2 border-red-500 bg-red-50/90 px-4 py-2.5 text-center space-y-1">
              <div className="text-xs font-bold text-red-700">No Supply in Your village</div>
              {offScheduleSuppliers.length > 0 && (
                <div className="text-[11px] font-medium text-red-700/90 space-y-0.5">
                  {offScheduleSuppliers.map((entry) => (
                    <div key={entry.supplierName} className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {entry.supplierName}: {entry.scheduleLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-red-500 bg-red-50/90 px-4 py-2.5 text-center text-xs font-bold text-red-700">
              Please select your location at the top
            </div>
          )
        )}

        {/* Quantity Stepper */}
        <div className="rounded-2xl border border-indigo-200/80 bg-white/90 p-3 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="quantity-input" className="font-semibold text-slate-900">
              Enter Quantity
            </label>
            <span className="font-semibold text-indigo-600">
              Min {minQty} × {unitLabelUpper}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDecrement}
              aria-label="Decrease quantity"
              disabled={quantity <= minQty}
              className="h-10 w-11 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-indigo-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl border border-slate-200 bg-white px-3">
              <input
                id="quantity-input"
                type="number"
                min={minQty}
                step={activeStep}
                value={quantity}
                onChange={handleQuantityChange}
                className="w-12 text-center tabular-nums text-base font-bold text-slate-900 bg-transparent focus:outline-none"
              />
              <span className="text-xs font-semibold text-indigo-600 whitespace-nowrap">
                {unitLabelUpper}
              </span>
            </div>

            <button
              type="button"
              onClick={handleIncrement}
              aria-label="Increase quantity"
              className="h-10 w-11 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-indigo-600 hover:bg-slate-50 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Stock Limit Suggestion */}
        {stockStatus?.hasLimit && exceedsStock && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 flex items-center justify-between gap-2">
            <div className="flex items-start gap-2 text-xs font-semibold text-amber-900">
              <Boxes className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {isOutOfStock
                  ? `Out of stock: 0 ${activeUnitShort} ${item.name} is available.`
                  : `Only ${formatQtyNumber(stockStatus.remainingQty)} ${activeUnitShort} ${item.name} is available.`}
              </span>
            </div>
            {!isOutOfStock && suggestedMaxQtyInput >= minQty && (
              <button
                type="button"
                onClick={() => setQuantity(suggestedMaxQtyInput)}
                className="h-8 px-2.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-[11px] font-bold whitespace-nowrap shrink-0 transition"
              >
                Set {formatQtyNumber(suggestedMaxQtyInput)} {activeUnitShort}
              </button>
            )}
          </div>
        )}

        {/* Profile completion or validation alert */}
        {orderNotice && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs font-medium text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{orderNotice.text}</span>
            </div>
            {orderNotice.needsProfile && (
              <button
                type="button"
                onClick={onGoToProfile}
                className="h-8 px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
              >
                Complete Profile
              </button>
            )}
          </div>
        )}

        {/* Order Now CTA */}
        <button
          type="button"
          onClick={handleOrderNow}
          disabled={submitting}
          className="w-full h-11 px-5 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF4B1F] hover:brightness-105 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-rose-500/20 disabled:opacity-60 active:scale-[0.98] transition"
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="tabular-nums">
            {submitting ? 'Placing Order...' : `Order Now · ₹${totalAmount}`}
          </span>
        </button>
      </div>
    </section>
  );
}
