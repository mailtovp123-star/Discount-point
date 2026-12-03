import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Boxes,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Hash,
  Home,
  IndianRupee,
  KeyRound,
  Map as MapIcon,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Power,
  RotateCcw,
  Save,
  Scale,
  Search,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
  Truck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminPost,
  DeliveryScheduleMode,
  ItemScheduleMode,
  OrderItem,
  Supplier,
  SupplierItemConfig,
  SupplyItem,
} from '../types';
import { buildGoogleMapsDirectionsUrl } from '../utils/maps';
import {
  buildItemOrderSummaries,
  formatDeliveryScheduleDisplay,
  formatQtyNumber,
  getSupplierItems,
  getSupplierItemStockStatus,
  isSupplierItemAvailableNow,
} from '../utils/suppliers';
import { GoogleMapPicker } from './SupplierMapComponents';
import { SupplierUpdatesManager } from './SupplierUpdatesManager';

export type SupplierViewTab =
  | 'home'
  | 'profile'
  | 'updates'
  | 'items'
  | 'item-orders'
  | 'customer-orders'
  | 'accepted-orders'
  | 'order-ready'
  | 'delivered-orders';

interface SupplierTabProps {
  suppliers: Supplier[];
  items: SupplyItem[];
  orders: OrderItem[];
  activatedKeys: string[];
  posts: AdminPost[];
  profilePhone: string;
  activeSubTab: SupplierViewTab;
  onChangeSubTab: (tab: SupplierViewTab) => void;
  onUpdateSupplierProfile: (
    supplierId: string,
    updates: {
      name: string;
      phone: string;
      address: string;
      gpsLocation: string;
    }
  ) => void;
  onUpdateSupplierItems: (supplierId: string, suppliedItems: SupplierItemConfig[]) => void;
  onSetSupplierActive: (supplierId: string, isActive: boolean) => void;
  onCancelSupplierActivation: (supplierId: string) => void;
  onAcceptOrder: (orderId: string) => void;
  onMarkOrderReady: (orderId: string) => void;
  onMarkOrderDelivered: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onDeleteOrder: (orderId: string) => void;
  onCreateUpdatePost: (
    supplier: Supplier,
    draft: Omit<AdminPost, 'id' | 'createdAtLabel'>
  ) => void;
  onUpdatePost: (
    postId: string,
    updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
  ) => void;
  onDeletePost: (postId: string) => void;
}

export function SupplierTab({
  suppliers,
  items,
  orders,
  activatedKeys,
  posts,
  profilePhone,
  activeSubTab,
  onChangeSubTab,
  onUpdateSupplierProfile,
  onUpdateSupplierItems,
  onSetSupplierActive,
  onCancelSupplierActivation,
  onAcceptOrder,
  onMarkOrderReady,
  onMarkOrderDelivered,
  onCancelOrder,
  onDeleteOrder,
  onCreateUpdatePost,
  onUpdatePost,
  onDeletePost,
}: SupplierTabProps) {
  const [savedId, setSavedId] = useState<string | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [expandedSummaryKeys, setExpandedSummaryKeys] = useState<Record<string, boolean>>({});
  const [selectedHomeItemKey, setSelectedHomeItemKey] = useState<string | null>(null);
  const [itemOrdersStage, setItemOrdersStage] = useState<
    'customer' | 'accepted' | 'ready' | 'delivered'
  >('customer');
  const [selectedItemByStage, setSelectedItemByStage] = useState<
    Record<'customer' | 'accepted' | 'ready' | 'delivered', string | null>
  >({
    customer: null,
    accepted: null,
    ready: null,
    delivered: null,
  });
  const [searchByStage, setSearchByStage] = useState<
    Record<'customer' | 'accepted' | 'ready' | 'delivered', string>
  >({
    customer: '',
    accepted: '',
    ready: '',
    delivered: '',
  });

  const toggleOrderExpand = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const handleSelectItemSummary = (
    stage: 'customer' | 'accepted' | 'ready' | 'delivered',
    itemKey: string
  ) => {
    const summaryStateKey = `${stage}-${itemKey}`;
    const isCurrentlySelected = selectedItemByStage[stage] === itemKey;

    if (isCurrentlySelected) {
      setSelectedItemByStage((prev) => ({ ...prev, [stage]: null }));
      setExpandedSummaryKeys((prev) => ({ ...prev, [summaryStateKey]: false }));
    } else {
      setSelectedItemByStage((prev) => ({ ...prev, [stage]: itemKey }));
      setExpandedSummaryKeys((prev) => ({ ...prev, [summaryStateKey]: true }));
    }
  };

  const rankAndFilterOrders = (list: OrderItem[], rawQuery: string): OrderItem[] => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return list;

    const scored: { order: OrderItem; score: number; index: number }[] = [];
    list.forEach((order, index) => {
      const fields = [
        { value: order.orderNumber || '', weight: 10 },
        { value: order.customerName || '', weight: 9 },
        { value: order.customerPhone || '', weight: 9 },
        { value: order.secretKey || '', weight: 8 },
        { value: order.subjectName || '', weight: 7 },
        { value: order.customerAddress || '', weight: 4 },
        { value: order.orderLocation || '', weight: 4 },
        { value: order.placedAt || '', weight: 3 },
        { value: String(order.totalAmount ?? ''), weight: 2 },
        { value: String(order.quantity ?? ''), weight: 2 },
      ];

      let bestScore = 0;
      for (const field of fields) {
        const text = field.value.toLowerCase();
        if (!text) continue;
        if (text === q) {
          bestScore = Math.max(bestScore, field.weight * 3);
        } else if (text.startsWith(q)) {
          bestScore = Math.max(bestScore, field.weight * 2);
        } else if (text.includes(q)) {
          bestScore = Math.max(bestScore, field.weight);
        }
      }

      if (bestScore > 0) {
        scored.push({ order, score: bestScore, index });
      }
    });

    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
    return scored.map((entry) => entry.order);
  };

  const selectedHomeItems = useMemo(() => {
    const seen = new Map<string, { itemKey: string; itemId: string; itemName: string }>();
    for (const sup of suppliers) {
      for (const cfg of getSupplierItems(sup)) {
        const itemName = cfg.itemName.trim() || 'Item';
        const itemKey = itemName.toLowerCase();
        if (!seen.has(itemKey)) {
          seen.set(itemKey, {
            itemKey,
            itemId: cfg.itemId,
            itemName,
          });
        }
      }
    }
    return Array.from(seen.values());
  }, [suppliers]);

  if (suppliers.length === 0) {
    return (
      <section aria-label="Supplier Panel" className="max-w-lg mx-auto">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Store className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">No active supplier account</h2>
          <p className="text-xs text-slate-500">
            Submit a Supplier Request in Profile and have Admin accept it to manage supplies here.
          </p>
        </div>
      </section>
    );
  }

  const supplierIdSet = new Set(suppliers.map((s) => s.id));
  const mySupplierOrders = orders.filter(
    (o) => !o.hiddenForSupplier && supplierIdSet.has(o.supplierId)
  );

  const customerOrders = mySupplierOrders.filter((o) => o.status === 'Active');
  const acceptedOrders = mySupplierOrders.filter((o) => o.status === 'Accepted');
  const readyOrders = mySupplierOrders.filter((o) => o.status === 'Ready');
  const deliveredOrders = mySupplierOrders.filter((o) => o.status === 'Delivered');

  const cancelledCustomerOrders = mySupplierOrders.filter(
    (o) => o.status === 'Cancelled' && (!o.cancelledFrom || o.cancelledFrom === 'Active')
  );
  const cancelledAcceptedOrders = mySupplierOrders.filter(
    (o) => o.status === 'Cancelled' && o.cancelledFrom === 'Accepted'
  );
  const cancelledReadyOrders = mySupplierOrders.filter(
    (o) => o.status === 'Cancelled' && o.cancelledFrom === 'Ready'
  );

  const doesOrderMatchItem = (
    order: OrderItem,
    item: { itemKey: string; itemId: string }
  ): boolean => {
    const orderNameKey = (order.subjectName || '').trim().toLowerCase();
    return (
      orderNameKey === item.itemKey || (Boolean(item.itemId) && order.subjectId === item.itemId)
    );
  };

  const openItemOrdersView = (
    itemKey: string,
    stage: 'customer' | 'accepted' | 'ready' | 'delivered' = 'customer'
  ) => {
    setSelectedHomeItemKey(itemKey);
    setItemOrdersStage(stage);
    onChangeSubTab('item-orders');
  };

  const totalSelectedItems = suppliers.reduce(
    (sum, s) => sum + getSupplierItems(s).length,
    0
  );

  const tabItems: {
    id: SupplierViewTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home className="w-4 h-4" />,
    },
    {
      id: 'customer-orders',
      label: 'Orders',
      count: customerOrders.length,
      icon: <ShoppingBag className="w-4 h-4" />,
    },
    {
      id: 'accepted-orders',
      label: 'Received',
      count: acceptedOrders.length,
      icon: <CheckCircle2 className="w-4 h-4" />,
    },
    {
      id: 'order-ready',
      label: 'Ready',
      count: readyOrders.length,
      icon: <PackageCheck className="w-4 h-4" />,
    },
    {
      id: 'delivered-orders',
      label: 'Delivered',
      count: deliveredOrders.length,
      icon: <Check className="w-4 h-4" />,
    },
  ];

  const renderOrdersSection = (
    title: string,
    emptyText: string,
    list: OrderItem[],
    stage: 'customer' | 'accepted' | 'ready' | 'delivered',
    cancelledList: OrderItem[] = [],
    isLockedItemView = false
  ) => {
    const itemSummaries = buildItemOrderSummaries(list);
    const rawSelectedItemKey = selectedItemByStage[stage];
    const selectedItemSummary =
      !isLockedItemView && rawSelectedItemKey
        ? itemSummaries.find((s) => s.itemKey === rawSelectedItemKey) || null
        : null;
    const effectiveSelectedItemKey = selectedItemSummary ? selectedItemSummary.itemKey : null;

    const itemFilteredList = effectiveSelectedItemKey
      ? list.filter(
          (order) => (order.subjectName.trim() || 'Item').toLowerCase() === effectiveSelectedItemKey
        )
      : list;

    const searchQuery = searchByStage[stage];
    const hasSearchQuery = searchQuery.trim().length > 0;
    const filteredList = rankAndFilterOrders(itemFilteredList, searchQuery);

    const itemFilteredCancelledList = effectiveSelectedItemKey
      ? cancelledList.filter(
          (order) => (order.subjectName.trim() || 'Item').toLowerCase() === effectiveSelectedItemKey
        )
      : cancelledList;
    const filteredCancelledList = rankAndFilterOrders(itemFilteredCancelledList, searchQuery);

    const cardSurfaceClass =
      stage === 'customer'
        ? 'bg-gradient-to-b from-white via-white to-sky-50/45 border-2 border-slate-300 border-t-4 border-t-sky-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.18),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
        : stage === 'accepted'
        ? 'bg-gradient-to-b from-white via-white to-indigo-50/45 border-2 border-indigo-200 border-t-4 border-t-indigo-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.18),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
        : stage === 'ready'
        ? 'bg-gradient-to-b from-white via-white to-emerald-50/55 border-2 border-emerald-300 border-t-4 border-t-emerald-500 shadow-[0_10px_24px_-6px_rgba(6,95,70,0.16),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
        : 'bg-gradient-to-b from-white via-white to-teal-50/45 border-2 border-teal-200 border-t-4 border-t-teal-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.16),0_3px_8px_-2px_rgba(15,23,42,0.08)]';

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">{title}</h2>
          <div className="flex items-center gap-2">
            {selectedItemSummary && (
              <button
                type="button"
                onClick={() => setSelectedItemByStage((prev) => ({ ...prev, [stage]: null }))}
                className="h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 transition"
              >
                <span>All Items ({list.length})</span>
                <X className="w-3 h-3" />
              </button>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-white border-2 border-slate-300/80 text-xs font-semibold text-slate-700 tabular-nums shadow-xs">
              {selectedItemSummary
                ? `${itemFilteredList.length} ${selectedItemSummary.itemName}`
                : `${list.length} ${list.length === 1 ? 'order' : 'orders'}`}
            </span>
          </div>
        </div>

        {/* Item Summary Boxes at Top of Each Tab (Tap to Select & Filter + Expand Breakdown) */}
        {itemSummaries.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {itemSummaries.map((summary) => {
              const summaryStateKey = `${stage}-${summary.itemKey}`;
              const isSelected = effectiveSelectedItemKey === summary.itemKey;
              const isSummaryExpanded = Boolean(expandedSummaryKeys[summaryStateKey]) || isSelected;
              return (
                <div
                  key={summary.itemKey}
                  className={`rounded-2xl overflow-hidden transition ${
                    isSelected
                      ? 'bg-white border-2 border-rose-500 ring-2 ring-rose-500/15 shadow-[0_10px_24px_-6px_rgba(225,29,72,0.22),0_2px_6px_-1px_rgba(15,23,42,0.08)]'
                      : 'bg-white border-2 border-slate-300/90 shadow-md shadow-slate-900/8 hover:border-slate-400'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isSummaryExpanded}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectItemSummary(stage, summary.itemKey)}
                    className={`w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition ${
                      isSelected ? 'bg-rose-50/55' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 truncate">
                          {summary.itemName}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold leading-none shrink-0">
                            Showing
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-600 tabular-nums">
                        {summary.totalOrders}{' '}
                        {summary.totalOrders === 1 ? 'order' : 'orders'} ·{' '}
                        {summary.totalQtyText} {summary.unitPlural}
                      </div>
                    </div>
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isSummaryExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {isSummaryExpanded && (
                    <div className="border-t border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 space-y-2 text-xs">
                      <div className="font-bold text-slate-800">
                        {summary.itemName} item :
                      </div>
                      <div className="space-y-1 tabular-nums">
                        {summary.buckets.map((bucket) => (
                          <div
                            key={bucket.qtyKey}
                            className="flex items-center justify-between text-slate-700"
                          >
                            <span>{bucket.qtyLabel} orders :</span>
                            <span className="font-bold text-slate-900">
                              {String(bucket.orderCount).padStart(2, '0')}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-1.5 border-t border-slate-200/90 space-y-1 tabular-nums">
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="font-semibold">Total number of orders :</span>
                          <span className="font-bold text-slate-900">
                            {summary.totalOrders}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="font-semibold">
                            Total {summary.unitPlural} of orders :
                          </span>
                          <span className="font-bold text-emerald-700">
                            {summary.totalQtyText} {summary.unitPlural}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Per-tab Search Control with Search Symbol */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) =>
              setSearchByStage((prev) => ({ ...prev, [stage]: e.target.value }))
            }
            placeholder={
              selectedItemSummary
                ? `Search ${selectedItemSummary.itemName} orders by name, phone, order #...`
                : 'Search order by name, phone, order #, item...'
            }
            aria-label={`Search ${title}`}
            className="w-full h-11 pl-10 pr-10 rounded-xl border-2 border-slate-300/90 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-sm"
          />
          {hasSearchQuery && (
            <button
              type="button"
              onClick={() => setSearchByStage((prev) => ({ ...prev, [stage]: '' }))}
              aria-label="Clear search"
              className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {list.length === 0 && cancelledList.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-slate-300/85 shadow-sm p-8 text-center text-xs text-slate-500">
            {emptyText}
          </div>
        ) : filteredList.length === 0 && filteredCancelledList.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-slate-300/85 shadow-sm p-8 text-center space-y-2">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Search className="w-4 h-4" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Order not found</p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {hasSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchByStage((prev) => ({ ...prev, [stage]: '' }))}
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
                >
                  Clear search
                </button>
              )}
              {selectedItemSummary && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedItemByStage((prev) => ({ ...prev, [stage]: null }))
                  }
                  className="h-8 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition"
                >
                  Show all items
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredList.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredList.map((order) => {
                  const qtyText = Number.isInteger(order.quantity)
                    ? order.quantity.toString()
                    : order.quantity.toFixed(1);
                  const unitMatch = order.unitLabel.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
                  let totalQtyDisplay = `${qtyText} × ${order.unitLabel}`;
                  if (unitMatch) {
                    const baseVal = Number(unitMatch[1]);
                    const unitSuffix = (unitMatch[2] || order.unitShort || '').trim();
                    const totalVal = Number((baseVal * order.quantity).toFixed(2));
                    const totalValText = Number.isInteger(totalVal)
                      ? totalVal.toString()
                      : totalVal.toFixed(1);
                    totalQtyDisplay = `${unitMatch[1]} × ${qtyText}${unitSuffix} = ${totalValText}${unitSuffix}`;
                  }

                  const isExpanded = Boolean(expandedOrderIds[order.id]);
                  const isConfirmingCancel = confirmCancelOrderId === order.id;

                  return (
                    <article
                      key={order.id}
                      className={`rounded-2xl p-4 space-y-3 transition ${cardSurfaceClass}`}
                    >
                      {/* Header: Item Name + Clean Action Buttons */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                          {order.subjectName}
                        </h3>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                          {stage === 'customer' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onAcceptOrder(order.id)}
                                className="h-8 px-3 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Receive</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOrderId(order.id)}
                                className="h-8 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                            </>
                          )}

                          {stage === 'accepted' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMarkOrderReady(order.id)}
                                className="h-8 px-3 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>Order Ready</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOrderId(order.id)}
                                className="h-8 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                            </>
                          )}

                          {stage === 'ready' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMarkOrderDelivered(order.id)}
                                className="h-8 px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Deliver</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOrderId(order.id)}
                                className="h-8 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 shadow-xs active:scale-[0.98] transition"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                            </>
                          )}

                          {stage === 'delivered' && (
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order.id)}
                              aria-label="Delete delivered order"
                              className="h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 active:scale-[0.98] transition"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirmingCancel && (
                        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-rose-800">
                            Cancel this order?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmCancelOrderId(null)}
                              className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-50 transition"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onCancelOrder(order.id);
                                setConfirmCancelOrderId(null);
                              }}
                              className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition"
                            >
                              Confirm Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Warm Highlighted Qty & Amount Summary */}
                      <div className="rounded-xl bg-[#FFF8EB] border border-amber-200/90 px-3.5 py-2.5 space-y-1.5 shadow-xs">
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span className="text-xs sm:text-sm font-bold text-slate-700">
                            Total Qty :
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-slate-900">
                            {totalQtyDisplay}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span className="text-xs sm:text-sm font-bold text-slate-700">
                            Total Amount :
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-rose-700">
                            {order.unitPrice} × {qtyText} = {order.totalAmount} Rs
                          </span>
                        </div>
                      </div>

                      {/* Secret Key shown directly on Order Ready; hidden behind Show More on Delivered */}
                      {stage === 'ready' && order.secretKey && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <KeyRound className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Secret Key :</span>
                          </span>
                          <span className="tabular-nums text-sm font-bold tracking-widest text-emerald-900 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200/80">
                            {order.secretKey}
                          </span>
                        </div>
                      )}

                      {/* Customer Name, Phone + Show More */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-xs">
                            <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="font-semibold text-slate-900 truncate">
                              {order.customerName || 'Customer'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            {order.customerPhone ? (
                              <a
                                href={`tel:${order.customerPhone}`}
                                className="tabular-nums font-medium text-emerald-700 hover:underline"
                              >
                                {order.customerPhone}
                              </a>
                            ) : (
                              <span className="text-slate-500">Not provided</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleOrderExpand(order.id)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition"
                        >
                          <span>{isExpanded ? 'Show Less' : 'Show More'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {/* Show More: Order Number, Customer Address, Order Time & Date (+ Secret Key for Delivered) */}
                      {isExpanded && (
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2 text-xs">
                          {stage === 'delivered' && order.secretKey && (
                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                              <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                                <KeyRound className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Secret Key</span>
                              </span>
                              <span className="tabular-nums font-bold tracking-wider text-emerald-800 bg-emerald-50/70 px-2 py-0.5 rounded border border-emerald-200/80">
                                {order.secretKey}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>Order Number</span>
                            </span>
                            <span className="tabular-nums font-semibold text-slate-900">
                              {order.orderNumber}
                            </span>
                          </div>

                          <div className="flex items-start justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>Customer Address</span>
                            </span>
                            <span className="font-medium text-slate-900 text-right">
                              {order.customerAddress || order.orderLocation || 'Not provided'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <CalendarClock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span>Order Time & Date</span>
                            </span>
                            <span className="tabular-nums font-medium text-slate-900 text-right">
                              {order.placedAt}
                            </span>
                          </div>

                          {order.deliveryDateTimeText && (
                            <div className="flex items-start justify-between gap-3">
                              <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                                <Truck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span>Delivery Date &amp; Time</span>
                              </span>
                              <span className="font-medium text-slate-900 text-right">
                                {order.deliveryDateTimeText}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 text-center text-xs text-slate-500">
                {emptyText}
              </div>
            )}

            {filteredCancelledList.length > 0 && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-rose-800">
                    Cancelled Orders ({filteredCancelledList.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCancelledList.map((order) => {
                    const qtyText = Number.isInteger(order.quantity)
                      ? order.quantity.toString()
                      : order.quantity.toFixed(1);
                    const unitMatch = order.unitLabel.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
                    let totalQtyDisplay = `${qtyText} × ${order.unitLabel}`;
                    if (unitMatch) {
                      const baseVal = Number(unitMatch[1]);
                      const unitSuffix = (unitMatch[2] || order.unitShort || '').trim();
                      const totalVal = Number((baseVal * order.quantity).toFixed(2));
                      const totalValText = Number.isInteger(totalVal)
                        ? totalVal.toString()
                        : totalVal.toFixed(1);
                      totalQtyDisplay = `${unitMatch[1]} × ${qtyText}${unitSuffix} = ${totalValText}${unitSuffix}`;
                    }

                    return (
                      <article
                        key={order.id}
                        className="rounded-2xl p-4 space-y-3 bg-gradient-to-b from-rose-50/90 to-rose-50/55 border-2 border-rose-300 border-t-4 border-t-rose-500 shadow-[0_8px_20px_-6px_rgba(225,29,72,0.16)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-base font-extrabold text-slate-900 truncate">
                            {order.subjectName}
                          </h4>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-100 text-rose-800 text-[11px] font-bold inline-flex items-center gap-1">
                              <XCircle className="w-3 h-3" />
                              <span>Cancelled</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order.id)}
                              aria-label="Delete cancelled order"
                              className="h-7 px-2.5 rounded-lg border border-rose-400 bg-white hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 active:scale-[0.98] transition"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>

                        <div className="rounded-xl bg-white/90 border border-rose-200/80 px-3 py-2 space-y-1 text-xs tabular-nums">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-600">Total Qty :</span>
                            <span className="font-bold text-slate-900">{totalQtyDisplay}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-600">Total Amount :</span>
                            <span className="font-bold text-rose-700">{order.totalAmount} Rs</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
                          <span className="font-semibold truncate">
                            {order.customerName || 'Customer'}
                            {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                          </span>
                          <span className="tabular-nums text-[11px] text-slate-500 shrink-0">
                            {order.orderNumber}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Supplier View" className="max-w-3xl mx-auto space-y-4 pb-6">
      {activeSubTab === 'home' && (
        <div className="max-w-lg mx-auto">
          <div className="bg-white rounded-3xl border-2 border-slate-300/90 border-t-4 border-t-[#FF1F2D] shadow-[0_14px_30px_-8px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-2.5">
            <button
              type="button"
              onClick={() => onChangeSubTab('profile')}
              className="group w-full px-4 py-3.5 rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-white hover:border-emerald-300 hover:bg-emerald-50 flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Store className="w-5 h-5" />
                </span>
                <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  Supplier details
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => onChangeSubTab('updates')}
              className="group w-full px-4 py-3.5 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-50/90 via-white to-white hover:border-amber-300 hover:bg-amber-50 flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Bell className="w-5 h-5" />
                </span>
                <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  Create Updates
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-600 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => onChangeSubTab('items')}
              className="group w-full px-4 py-3.5 rounded-2xl border-2 border-rose-200 bg-gradient-to-r from-rose-50/90 via-white to-white hover:border-rose-300 hover:bg-rose-50 flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF0F39] to-[#FF4B1F] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Package className="w-5 h-5" />
                </span>
                <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  Select Business Items
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-rose-600 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          {/* Separate Background Container for Selected Business Items */}
          {selectedHomeItems.length > 0 && (
            <div className="mt-4 rounded-3xl border-2 border-indigo-200/90 border-t-4 border-t-indigo-600 bg-gradient-to-br from-[#EEF2FF] via-[#E8EEFF] to-[#E0EAFF] shadow-[0_14px_30px_-8px_rgba(30,41,59,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Selected Item Orders
                </h2>
                <span className="text-xs font-semibold text-indigo-800 tabular-nums">
                  {selectedHomeItems.length}{' '}
                  {selectedHomeItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="space-y-3">
                {selectedHomeItems.map((item) => {
                  const itemActiveCount = customerOrders.filter((o) =>
                    doesOrderMatchItem(o, item)
                  ).length;
                  const itemReceivedCount = acceptedOrders.filter((o) =>
                    doesOrderMatchItem(o, item)
                  ).length;
                  const itemReadyCount = readyOrders.filter((o) =>
                    doesOrderMatchItem(o, item)
                  ).length;
                  const itemDeliveredCount = deliveredOrders.filter((o) =>
                    doesOrderMatchItem(o, item)
                  ).length;

                  return (
                    <div
                      key={item.itemKey}
                      className="rounded-2xl border-2 border-indigo-200/90 bg-white/95 shadow-xs overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => openItemOrdersView(item.itemKey, 'customer')}
                        className="group w-full px-3.5 py-3 bg-gradient-to-r from-white via-white to-indigo-50/70 hover:bg-indigo-50/70 flex items-center justify-between gap-2 text-left transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                            <Package className="w-4 h-4" />
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                            {item.itemName}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-indigo-600 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </button>

                      <div className="border-t border-indigo-100 bg-slate-50/75 p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        <button
                          type="button"
                          onClick={() => openItemOrdersView(item.itemKey, 'customer')}
                          className="min-h-[40px] px-2 py-1.5 rounded-xl border border-sky-200 bg-sky-50/90 hover:bg-sky-100 text-sky-900 text-[11px] font-bold flex items-center justify-between gap-1.5 transition active:scale-[0.98]"
                        >
                          <span className="truncate">Customer orders</span>
                          <span className="tabular-nums px-1.5 py-0.5 rounded-md bg-sky-600 text-white text-[10px] font-extrabold shrink-0">
                            {itemActiveCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openItemOrdersView(item.itemKey, 'accepted')}
                          className="min-h-[40px] px-2 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/90 hover:bg-indigo-100 text-indigo-900 text-[11px] font-bold flex items-center justify-between gap-1.5 transition active:scale-[0.98]"
                        >
                          <span className="truncate">Received orders</span>
                          <span className="tabular-nums px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-extrabold shrink-0">
                            {itemReceivedCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openItemOrdersView(item.itemKey, 'ready')}
                          className="min-h-[40px] px-2 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold flex items-center justify-between gap-1.5 transition active:scale-[0.98]"
                        >
                          <span className="truncate">Order Ready</span>
                          <span className="tabular-nums px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold shrink-0">
                            {itemReadyCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openItemOrdersView(item.itemKey, 'delivered')}
                          className="min-h-[40px] px-2 py-1.5 rounded-xl border border-teal-200 bg-teal-50/90 hover:bg-teal-100 text-teal-900 text-[11px] font-bold flex items-center justify-between gap-1.5 transition active:scale-[0.98]"
                        >
                          <span className="truncate">Delivered</span>
                          <span className="tabular-nums px-1.5 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-extrabold shrink-0">
                            {itemDeliveredCount}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'profile' && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                Supplier Details
              </h1>
              <p className="text-xs text-slate-500">
                Manage availability, location, contact number, address, and map pin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeSubTab('home')}
              className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          </div>
          {suppliers.map((sup) => (
            <SupplierProfileCard
              key={sup.id}
              supplier={sup}
              profilePhone={profilePhone}
              saved={savedId === sup.id}
              onSave={(updates) => {
                onUpdateSupplierProfile(sup.id, updates);
                setSavedId(sup.id);
                setTimeout(() => setSavedId(null), 2200);
              }}
              onSetActive={(active) => onSetSupplierActive(sup.id, active)}
              onCancelActivation={() => onCancelSupplierActivation(sup.id)}
            />
          ))}
        </div>
      )}

      {activeSubTab === 'updates' && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                Create Updates
              </h1>
              <p className="text-xs text-slate-500">
                Post updates for customers in your mandal or selected villages.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeSubTab('home')}
              className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          </div>
          <SupplierUpdatesManager
            suppliers={suppliers}
            activatedKeys={activatedKeys}
            posts={posts}
            onCreatePost={onCreateUpdatePost}
            onUpdatePost={onUpdatePost}
            onDeletePost={onDeletePost}
          />
        </div>
      )}

      {activeSubTab === 'items' && (
        <div className="max-w-xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                Select Business Items
              </h1>
              <p className="text-xs text-slate-500">
                Select items you supply and configure price, unit, step, or visibility.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeSubTab('home')}
              className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          </div>
          {suppliers.map((sup) => (
            <SupplierItemsManager
              key={sup.id}
              supplier={sup}
              adminItems={items}
              orders={orders}
              onUpdateSuppliedItems={(nextList) => onUpdateSupplierItems(sup.id, nextList)}
            />
          ))}
        </div>
      )}

      {activeSubTab === 'item-orders' && (() => {
        const activeHomeItem =
          selectedHomeItems.find((it) => it.itemKey === selectedHomeItemKey) ||
          selectedHomeItems[0] ||
          null;

        if (!activeHomeItem) {
          return (
            <div className="max-w-lg mx-auto bg-white rounded-3xl border-2 border-slate-300/90 p-6 text-center space-y-3 shadow-sm">
              <p className="text-sm font-semibold text-slate-800">
                No selected business item found.
              </p>
              <button
                type="button"
                onClick={() => onChangeSubTab('home')}
                className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Home</span>
              </button>
            </div>
          );
        }

        const itemCustomerList = customerOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );
        const itemAcceptedList = acceptedOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );
        const itemReadyList = readyOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );
        const itemDeliveredList = deliveredOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );

        const itemCancelledCustomerList = cancelledCustomerOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );
        const itemCancelledAcceptedList = cancelledAcceptedOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );
        const itemCancelledReadyList = cancelledReadyOrders.filter((o) =>
          doesOrderMatchItem(o, activeHomeItem)
        );

        const stageButtons: {
          id: 'customer' | 'accepted' | 'ready' | 'delivered';
          label: string;
          count: number;
          activeClass: string;
          idleClass: string;
          badgeClass: string;
        }[] = [
          {
            id: 'customer',
            label: 'Customer orders list',
            count: itemCustomerList.length,
            activeClass: 'bg-sky-600 border-sky-600 text-white shadow-sm',
            idleClass: 'bg-white border-sky-200 text-sky-900 hover:bg-sky-50',
            badgeClass: 'bg-white/20 text-white',
          },
          {
            id: 'accepted',
            label: 'Received orders list',
            count: itemAcceptedList.length,
            activeClass: 'bg-indigo-600 border-indigo-600 text-white shadow-sm',
            idleClass: 'bg-white border-indigo-200 text-indigo-900 hover:bg-indigo-50',
            badgeClass: 'bg-white/20 text-white',
          },
          {
            id: 'ready',
            label: 'Order ready list',
            count: itemReadyList.length,
            activeClass: 'bg-emerald-600 border-emerald-600 text-white shadow-sm',
            idleClass: 'bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-50',
            badgeClass: 'bg-white/20 text-white',
          },
          {
            id: 'delivered',
            label: 'Delivered list',
            count: itemDeliveredList.length,
            activeClass: 'bg-teal-600 border-teal-600 text-white shadow-sm',
            idleClass: 'bg-white border-teal-200 text-teal-900 hover:bg-teal-50',
            badgeClass: 'bg-white/20 text-white',
          },
        ];

        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Package className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-xl font-extrabold tracking-tight text-slate-900 truncate">
                    {activeHomeItem.itemName}
                  </h1>
                  <p className="text-xs text-slate-500">
                    Manage {activeHomeItem.itemName} orders stage by stage
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChangeSubTab('home')}
                className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
            </div>

            <div className="rounded-2xl border-2 border-indigo-200/90 bg-indigo-50/75 p-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {stageButtons.map((btn) => {
                const isSelected = itemOrdersStage === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setItemOrdersStage(btn.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border-2 text-xs font-bold flex items-center justify-between gap-1.5 transition active:scale-[0.98] ${
                      isSelected ? btn.activeClass : btn.idleClass
                    }`}
                  >
                    <span className="text-left leading-tight">{btn.label}</span>
                    <span
                      className={`tabular-nums px-1.5 py-0.5 rounded-md text-[11px] font-extrabold shrink-0 ${
                        isSelected
                          ? btn.badgeClass
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {btn.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {itemOrdersStage === 'customer' &&
              renderOrdersSection(
                `${activeHomeItem.itemName} · Customer Orders List`,
                `No customer orders for ${activeHomeItem.itemName} right now.`,
                itemCustomerList,
                'customer',
                itemCancelledCustomerList,
                true
              )}

            {itemOrdersStage === 'accepted' &&
              renderOrdersSection(
                `${activeHomeItem.itemName} · Received Orders List`,
                `No received orders for ${activeHomeItem.itemName} waiting to be prepared.`,
                itemAcceptedList,
                'accepted',
                itemCancelledAcceptedList,
                true
              )}

            {itemOrdersStage === 'ready' &&
              renderOrdersSection(
                `${activeHomeItem.itemName} · Order Ready List`,
                `No ${activeHomeItem.itemName} orders marked ready for pickup yet.`,
                itemReadyList,
                'ready',
                itemCancelledReadyList,
                true
              )}

            {itemOrdersStage === 'delivered' &&
              renderOrdersSection(
                `${activeHomeItem.itemName} · Delivered List`,
                `No delivered orders for ${activeHomeItem.itemName} yet.`,
                itemDeliveredList,
                'delivered',
                [],
                true
              )}
          </div>
        );
      })()}

      {activeSubTab === 'customer-orders' &&
        renderOrdersSection(
          'Customer Orders List',
          'No new customer orders right now.',
          customerOrders,
          'customer',
          cancelledCustomerOrders
        )}

      {activeSubTab === 'accepted-orders' &&
        renderOrdersSection(
          'Received Orders List',
          'No received orders waiting to be prepared.',
          acceptedOrders,
          'accepted',
          cancelledAcceptedOrders
        )}

      {activeSubTab === 'order-ready' &&
        renderOrdersSection(
          'Order Ready List',
          'No orders marked ready for pickup yet.',
          readyOrders,
          'ready',
          cancelledReadyOrders
        )}

      {activeSubTab === 'delivered-orders' &&
        renderOrdersSection(
          'Delivered Orders List',
          'No delivered orders yet.',
          deliveredOrders,
          'delivered'
        )}

      {/* Compressed Fixed Bottom Navigation Dock for Supplier View (Home + Order stages) */}
      <nav
        aria-label="Supplier Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-sm"
      >
        <div className="max-w-4xl mx-auto px-1.5 py-1.5 grid grid-cols-5 gap-1">
          {tabItems.map((tab) => {
            const isSelected = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`relative px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-center transition ${
                  isSelected
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-white hover:bg-slate-50 text-slate-600 border border-transparent'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  {tab.icon}
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span
                      className={`tabular-nums ml-1 px-1 min-w-[16px] h-4 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                        isSelected
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </div>
                <span className="text-[9.5px] sm:text-[10px] font-semibold leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </section>
  );
}

interface SupplierItemsManagerProps {
  supplier: Supplier;
  adminItems: SupplyItem[];
  orders: OrderItem[];
  onUpdateSuppliedItems: (suppliedItems: SupplierItemConfig[]) => void;
}

function SupplierItemsManager({
  supplier,
  adminItems,
  orders,
  onUpdateSuppliedItems,
}: SupplierItemsManagerProps) {
  const [showSelectList, setShowSelectList] = useState(false);
  const [showCreateOwnForm, setShowCreateOwnForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customUnit, setCustomUnit] = useState('1 kg');
  const [customStep, setCustomStep] = useState('0.5');
  const [customError, setCustomError] = useState('');
  const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});
  const [draftsByItemId, setDraftsByItemId] = useState<
    Record<string, { price?: string; unit?: string; step?: string }>
  >({});
  const selectedConfigs = getSupplierItems(supplier);
  const availableAdminItems = adminItems.filter((it) => it.isActive !== false);

  const toggleExpand = (itemId: string) => {
    setExpandedItemIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const handleSelectAdminItem = (adminItem: SupplyItem) => {
    const alreadySelected = selectedConfigs.some(
      (cfg) =>
        cfg.itemId === adminItem.id ||
        cfg.itemName.toLowerCase() === adminItem.name.toLowerCase()
    );
    if (!alreadySelected) {
      const newConfig: SupplierItemConfig = {
        itemId: adminItem.id,
        itemName: adminItem.name,
        price: adminItem.defaultPrice,
        unitType: adminItem.unitLabel,
        unitLabel: adminItem.unitLabel,
        unitShort: adminItem.unitShort,
        step: adminItem.defaultStep,
        isActive: true,
        scheduleMode: 'always',
      };
      onUpdateSuppliedItems([...selectedConfigs, newConfig]);
    }
    setShowSelectList(false);
  };

  const handleCreateCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError('');

    const trimmedName = customName.trim();
    if (!trimmedName) {
      setCustomError('Please enter an item name.');
      return;
    }

    const duplicateSelected = selectedConfigs.some(
      (cfg) => cfg.itemName.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateSelected) {
      setCustomError(`"${trimmedName}" is already in your Selected Items.`);
      return;
    }

    const parsedPrice = Math.round(Number(customPrice));
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setCustomError('Please enter a valid price greater than 0.');
      return;
    }

    const trimmedUnit = customUnit.trim() || '1 kg';
    const unitLabel = trimmedUnit.slice(0, 40);
    const unitShort =
      trimmedUnit.replace(/^1\s+/i, '').trim().slice(0, 20) ||
      unitLabel.slice(0, 20) ||
      'unit';

    const parsedStep = Number(customStep);
    const step = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 1;

    const slug =
      trimmedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'item';
    const customId = `custom-${slug}-${Date.now().toString(36)}`;

    const newConfig: SupplierItemConfig = {
      itemId: customId,
      itemName: trimmedName.slice(0, 100),
      price: parsedPrice,
      unitType: unitLabel,
      unitLabel,
      unitShort,
      step,
      isActive: true,
      scheduleMode: 'always',
    };

    onUpdateSuppliedItems([...selectedConfigs, newConfig]);
    setCustomName('');
    setCustomPrice('');
    setCustomUnit('1 kg');
    setCustomStep('0.5');
    setShowCreateOwnForm(false);
    setShowSelectList(false);
  };

  const updateConfig = (itemId: string, patch: Partial<SupplierItemConfig>) => {
    onUpdateSuppliedItems(
      selectedConfigs.map((cfg) => (cfg.itemId === itemId ? { ...cfg, ...patch } : cfg))
    );
  };

  const removeConfig = (itemId: string) => {
    onUpdateSuppliedItems(selectedConfigs.filter((cfg) => cfg.itemId !== itemId));
  };

  return (
    <div className="space-y-3.5">
      {/* Horizontal Select Items Button / Collapsible Picker */}
      {!showSelectList ? (
        <button
          type="button"
          onClick={() => {
            setShowSelectList(true);
            setShowCreateOwnForm(false);
          }}
          className="w-full h-11 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold flex items-center justify-between shadow-xs active:scale-[0.99] transition"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" />
            <span>Select Items</span>
          </span>
          <span className="text-[11px] font-medium text-slate-500">
            {supplier.village}
          </span>
        </button>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Select Items</h2>
              <p className="text-[11px] text-slate-500">
                Tap any item to add it to Selected Items
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSelectList(false)}
              aria-label="Close select items list"
              className="h-8 w-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {availableAdminItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No active items available from Admin.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableAdminItems.map((adminItem) => {
                const isSelected = selectedConfigs.some(
                  (cfg) =>
                    cfg.itemId === adminItem.id ||
                    cfg.itemName.toLowerCase() === adminItem.name.toLowerCase()
                );
                return (
                  <button
                    key={adminItem.id}
                    type="button"
                    onClick={() => handleSelectAdminItem(adminItem)}
                    className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition ${
                      isSelected
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 active:scale-[0.98]'
                    }`}
                  >
                    <span>{adminItem.name}</span>
                    {isSelected ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setShowSelectList(false);
                setShowCreateOwnForm(true);
                setCustomError('');
              }}
              className="w-full h-10 px-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Own Item</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Own Item Button / Form (under Select Items) */}
      {!showCreateOwnForm ? (
        <button
          type="button"
          onClick={() => {
            setShowCreateOwnForm(true);
            setShowSelectList(false);
            setCustomError('');
          }}
          className="w-full h-11 px-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-50 text-indigo-900 text-xs sm:text-sm font-semibold flex items-center justify-between shadow-xs active:scale-[0.99] transition"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-600" />
            <span>Create Own Item</span>
          </span>
          <span className="text-[11px] font-medium text-indigo-700">Custom item</span>
        </button>
      ) : (
        <form
          onSubmit={handleCreateCustomItem}
          className="bg-white rounded-3xl border-2 border-indigo-200 shadow-sm p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Create Own Item</h2>
              <p className="text-[11px] text-slate-500">
                Add your own business item for customers to order
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCreateOwnForm(false);
                setCustomError('');
              }}
              aria-label="Close create own item form"
              className="h-8 w-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">
                Item Name
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="eg : Country Chicken, Paneer, Fresh Milk"
                maxLength={100}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                Price (Rs)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="eg : 350"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                Min / Step Qty
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={customStep}
                onChange={(e) => setCustomStep(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.5 or 1"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">
                Unit
              </label>
              <input
                type="text"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                placeholder="eg : 1 kg, 500 g, 1 piece, 1 litre"
                maxLength={40}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {['1 kg', '500 g', '1 piece', '1 litre', '1 pack', '1 dozen'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCustomUnit(preset)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition ${
                      customUnit === preset
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {customError && (
            <p className="text-xs font-semibold text-rose-600">{customError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowCreateOwnForm(false);
                setCustomError('');
              }}
              className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>
        </form>
      )}

      {/* Selected Items List */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Selected Items ({selectedConfigs.length})
        </h2>

        {selectedConfigs.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No items selected yet. Tap Select Items above to add items.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {selectedConfigs.map((cfg) => {
              const isExpanded = Boolean(expandedItemIds[cfg.itemId]);
              const isEnabled = cfg.isActive !== false;
              const scheduleMode: ItemScheduleMode = cfg.scheduleMode || 'always';
              const deliveryEnabled = cfg.deliveryEnabled === true;
              const deliveryShowTime = cfg.deliveryShowTime !== false;
              const deliveryMode: DeliveryScheduleMode = cfg.deliveryMode || 'single';
              const deliveryPreview = formatDeliveryScheduleDisplay(cfg);
              const availability = isSupplierItemAvailableNow(cfg);
              const stockStatus = getSupplierItemStockStatus(supplier.id, cfg, orders);
              const itemDraft = draftsByItemId[cfg.itemId] || {};
              const priceValue = itemDraft.price ?? String(cfg.price);
              const unitValue = itemDraft.unit ?? cfg.unitLabel;
              const stepValue = itemDraft.step ?? String(cfg.step);

              const handlePriceChange = (raw: string) => {
                const cleaned = raw.replace(/[^\d]/g, '');
                setDraftsByItemId((prev) => ({
                  ...prev,
                  [cfg.itemId]: { ...prev[cfg.itemId], price: cleaned },
                }));
                if (cleaned !== '' && Number(cleaned) > 0) {
                  updateConfig(cfg.itemId, { price: Math.round(Number(cleaned)) });
                }
              };

              const clearPriceDraft = () => {
                setDraftsByItemId((prev) => {
                  const cur = prev[cfg.itemId];
                  if (!cur || cur.price === undefined) return prev;
                  const next = { ...cur };
                  delete next.price;
                  return { ...prev, [cfg.itemId]: next };
                });
              };

              const handleUnitChange = (nextLabel: string) => {
                setDraftsByItemId((prev) => ({
                  ...prev,
                  [cfg.itemId]: { ...prev[cfg.itemId], unit: nextLabel },
                }));
                const trimmed = nextLabel.trim();
                if (trimmed.length > 0) {
                  const short = trimmed.replace(/^1\s+/i, '').trim() || trimmed;
                  updateConfig(cfg.itemId, {
                    unitLabel: nextLabel,
                    unitType: trimmed,
                    unitShort: short,
                  });
                }
              };

              const clearUnitDraft = () => {
                setDraftsByItemId((prev) => {
                  const cur = prev[cfg.itemId];
                  if (!cur || cur.unit === undefined) return prev;
                  const next = { ...cur };
                  delete next.unit;
                  return { ...prev, [cfg.itemId]: next };
                });
              };

              const handleStepChange = (rawInput: string) => {
                const raw = rawInput.replace(/[^\d.]/g, '');
                const parts = raw.split('.');
                const cleaned =
                  parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : raw;
                setDraftsByItemId((prev) => ({
                  ...prev,
                  [cfg.itemId]: { ...prev[cfg.itemId], step: cleaned },
                }));
                const parsed = Number(cleaned);
                if (
                  cleaned !== '' &&
                  !cleaned.endsWith('.') &&
                  Number.isFinite(parsed) &&
                  parsed > 0
                ) {
                  updateConfig(cfg.itemId, { step: parsed });
                }
              };

              const commitAndClearStepDraft = () => {
                const curVal = draftsByItemId[cfg.itemId]?.step;
                if (curVal !== undefined) {
                  const parsed = Number(curVal);
                  if (curVal.trim() !== '' && Number.isFinite(parsed) && parsed > 0) {
                    updateConfig(cfg.itemId, { step: parsed });
                  }
                }
                setDraftsByItemId((prev) => {
                  const cur = prev[cfg.itemId];
                  if (!cur || cur.step === undefined) return prev;
                  const next = { ...cur };
                  delete next.step;
                  return { ...prev, [cfg.itemId]: next };
                });
              };

              return (
                <div key={cfg.itemId} className="py-3 space-y-3">
                  {/* Format: ItemName - Price Box - Show More Button */}
                  <div className="flex items-start justify-between gap-2 flex-wrap sm:flex-nowrap">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {cfg.itemName}
                        </span>
                        {!isEnabled && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold shrink-0">
                            Disabled
                          </span>
                        )}
                      </div>

                      {(availability.scheduleLabel || stockStatus.hasLimit || deliveryPreview) && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {availability.scheduleLabel && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium ${
                                availability.available
                                  ? 'bg-sky-50/70 border-sky-200 text-sky-700'
                                  : 'bg-amber-50/70 border-amber-200 text-amber-700'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{availability.scheduleLabel}</span>
                            </span>
                          )}
                          {stockStatus.hasLimit && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold tabular-nums ${
                                stockStatus.remainingQty > 0
                                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                                  : 'bg-rose-50/70 border-rose-200 text-rose-700'
                              }`}
                            >
                              <Boxes className="w-3 h-3 shrink-0" />
                              <span>
                                {formatQtyNumber(stockStatus.remainingQty)} /{' '}
                                {formatQtyNumber(stockStatus.stockLimit)} {cfg.unitShort} left
                              </span>
                            </span>
                          )}
                          {deliveryPreview && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-indigo-50/70 border-indigo-200 text-indigo-700 text-[10px] font-medium">
                              <Truck className="w-3 h-3 shrink-0" />
                              <span>{deliveryPreview}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-auto">
                      <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 h-9">
                        <span className="text-xs font-bold text-slate-500">₹</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`${cfg.itemName} price`}
                          value={priceValue}
                          placeholder="Price"
                          onChange={(e) => handlePriceChange(e.target.value)}
                          onBlur={clearPriceDraft}
                          className="w-16 text-xs font-bold text-slate-900 tabular-nums bg-transparent placeholder:text-slate-400 focus:outline-none"
                        />
                        <span className="text-[11px] font-medium text-slate-500">
                          /{cfg.unitShort}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpand(cfg.itemId)}
                        aria-label={
                          isExpanded
                            ? `Close ${cfg.itemName} settings`
                            : `Open ${cfg.itemName} settings`
                        }
                        aria-expanded={isExpanded}
                        title="Item settings"
                        className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center shrink-0 transition ${
                          isExpanded
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded: Enable/Disable, Remove, Price/Unit/Step, Stock Limit, Time Period */}
                  {isExpanded && (
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5 space-y-3.5">
                      {/* Enable / Disable + Remove */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5">
                          <button
                            type="button"
                            onClick={() => updateConfig(cfg.itemId, { isActive: true })}
                            className={`h-8 px-3 rounded-md text-xs font-semibold transition ${
                              isEnabled
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConfig(cfg.itemId, { isActive: false })}
                            className={`h-8 px-3 rounded-md text-xs font-semibold transition ${
                              !isEnabled
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Disable
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeConfig(cfg.itemId)}
                          className="h-8 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>

                      {/* Price / Unit / Step with Icons */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                            <IndianRupee className="w-3 h-3 text-slate-500" />
                            <span>Price</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={priceValue}
                            placeholder="e.g. 600"
                            onChange={(e) => handlePriceChange(e.target.value)}
                            onBlur={clearPriceDraft}
                            className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                            <Scale className="w-3 h-3 text-slate-500" />
                            <span>Unit</span>
                          </label>
                          <input
                            type="text"
                            value={unitValue}
                            onChange={(e) => handleUnitChange(e.target.value)}
                            onBlur={clearUnitDraft}
                            placeholder="e.g. 1 kg"
                            className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                            <SlidersHorizontal className="w-3 h-3 text-slate-500" />
                            <span>Step</span>
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={stepValue}
                            placeholder="e.g. 0.5"
                            onChange={(e) => handleStepChange(e.target.value)}
                            onBlur={commitAndClearStepDraft}
                            className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Stock Limit Section */}
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <Boxes className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Stock Limit</span>
                          </label>

                          {stockStatus.hasLimit && (
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums border ${
                                  stockStatus.remainingQty > 0
                                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                                    : 'bg-rose-50/70 border-rose-200 text-rose-700'
                                }`}
                              >
                                Remaining: {formatQtyNumber(stockStatus.remainingQty)}{' '}
                                {cfg.unitShort}
                              </span>
                              {stockStatus.usedQty > 0 && (
                                <button
                                  type="button"
                                  title="Reset accepted stock count"
                                  onClick={() =>
                                    updateConfig(cfg.itemId, {
                                      bookedQty: 0,
                                      stockResetQty: stockStatus.rawCommittedQty,
                                    })
                                  }
                                  className="h-6 px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-[10px] font-semibold inline-flex items-center gap-1 transition"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={
                              typeof cfg.stockLimit === 'number' && cfg.stockLimit > 0
                                ? cfg.stockLimit
                                : ''
                            }
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (!raw) {
                                updateConfig(cfg.itemId, { stockLimit: null });
                                return;
                              }
                              const num = Number(raw);
                              updateConfig(cfg.itemId, {
                                stockLimit: Number.isFinite(num) && num > 0 ? num : null,
                              });
                            }}
                            placeholder={`Enter limit (e.g. 25 ${cfg.unitShort})`}
                            className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-500 shrink-0">
                            {cfg.unitShort}
                          </span>
                        </div>
                        {stockStatus.hasLimit && (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Ordered: {formatQtyNumber(stockStatus.usedQty)} {cfg.unitShort} ·
                            Remaining: {formatQtyNumber(stockStatus.remainingQty)} {cfg.unitShort}
                          </p>
                        )}
                      </div>

                      {/* Time Period / Schedule Availability */}
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                            <span>Available Time</span>
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateConfig(cfg.itemId, { scheduleMode: 'always' })}
                            className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                              scheduleMode === 'always'
                                ? 'bg-sky-50 border-sky-200 text-sky-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Always</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateConfig(cfg.itemId, { scheduleMode: 'date-range' })
                            }
                            className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                              scheduleMode === 'date-range'
                                ? 'bg-sky-50 border-sky-200 text-sky-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>Date & Time</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => updateConfig(cfg.itemId, { scheduleMode: 'daily' })}
                            className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                              scheduleMode === 'daily'
                                ? 'bg-sky-50 border-sky-200 text-sky-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Daily</span>
                          </button>
                        </div>

                        {scheduleMode === 'date-range' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                            <div className="space-y-1">
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                <Calendar className="w-3 h-3 text-emerald-600" />
                                <span>From</span>
                              </label>
                              <input
                                type="datetime-local"
                                value={cfg.fromDateTime || ''}
                                onChange={(e) =>
                                  updateConfig(cfg.itemId, { fromDateTime: e.target.value })
                                }
                                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                <Clock className="w-3 h-3 text-rose-500" />
                                <span>End</span>
                              </label>
                              <input
                                type="datetime-local"
                                value={cfg.endDateTime || ''}
                                onChange={(e) =>
                                  updateConfig(cfg.itemId, { endDateTime: e.target.value })
                                }
                                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                          </div>
                        )}

                        {scheduleMode === 'daily' && (
                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            <div className="space-y-1">
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                <Clock className="w-3 h-3 text-emerald-600" />
                                <span>From</span>
                              </label>
                              <input
                                type="time"
                                value={cfg.dailyFromTime || ''}
                                onChange={(e) =>
                                  updateConfig(cfg.itemId, { dailyFromTime: e.target.value })
                                }
                                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                <Clock className="w-3 h-3 text-rose-500" />
                                <span>End</span>
                              </label>
                              <input
                                type="time"
                                value={cfg.dailyEndTime || ''}
                                onChange={(e) =>
                                  updateConfig(cfg.itemId, { dailyEndTime: e.target.value })
                                }
                                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Delivery Date & Time per Item (Enable / Disable + Date & Time / From–End / All Dates) */}
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <Truck className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Delivery Date &amp; Time</span>
                          </span>

                          <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5">
                            <button
                              type="button"
                              onClick={() => updateConfig(cfg.itemId, { deliveryEnabled: true })}
                              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition ${
                                deliveryEnabled
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Enable
                            </button>
                            <button
                              type="button"
                              onClick={() => updateConfig(cfg.itemId, { deliveryEnabled: false })}
                              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition ${
                                !deliveryEnabled
                                  ? 'bg-slate-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Disable
                            </button>
                          </div>
                        </div>

                        {deliveryEnabled && (
                          <div className="space-y-2.5 pt-0.5">
                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateConfig(cfg.itemId, { deliveryMode: 'single' })}
                                className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                                  deliveryMode === 'single'
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <Calendar className="w-3 h-3 shrink-0" />
                                <span>{deliveryShowTime ? 'Date & Time' : 'Date'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateConfig(cfg.itemId, { deliveryMode: 'date-range' })
                                }
                                className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                                  deliveryMode === 'date-range'
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <CalendarClock className="w-3 h-3 shrink-0" />
                                <span>From – End</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => updateConfig(cfg.itemId, { deliveryMode: 'daily' })}
                                className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                                  deliveryMode === 'daily'
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>All Dates</span>
                              </button>
                            </div>

                            {/* Show or Hide Timing Checkbox */}
                            <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2 cursor-pointer hover:bg-slate-100/70 transition">
                              <span className="inline-flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={deliveryShowTime}
                                  onChange={(e) => {
                                    const show = e.target.checked;
                                    const patch: Partial<SupplierItemConfig> = {
                                      deliveryShowTime: show,
                                    };
                                    if (show) {
                                      if (
                                        cfg.deliveryDateTime &&
                                        /^\d{4}-\d{2}-\d{2}$/.test(cfg.deliveryDateTime)
                                      ) {
                                        patch.deliveryDateTime = `${cfg.deliveryDateTime}T09:00`;
                                      }
                                      if (
                                        cfg.deliveryFromDateTime &&
                                        /^\d{4}-\d{2}-\d{2}$/.test(cfg.deliveryFromDateTime)
                                      ) {
                                        patch.deliveryFromDateTime = `${cfg.deliveryFromDateTime}T09:00`;
                                      }
                                      if (
                                        cfg.deliveryEndDateTime &&
                                        /^\d{4}-\d{2}-\d{2}$/.test(cfg.deliveryEndDateTime)
                                      ) {
                                        patch.deliveryEndDateTime = `${cfg.deliveryEndDateTime}T18:00`;
                                      }
                                    }
                                    updateConfig(cfg.itemId, patch);
                                  }}
                                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                />
                                <span className="text-xs font-semibold text-slate-800">
                                  Show Timing
                                </span>
                              </span>
                              <span className="text-[11px] font-medium text-slate-500">
                                {deliveryShowTime ? 'Date & Time' : 'Date only (no timing)'}
                              </span>
                            </label>

                            {deliveryMode === 'single' && (
                              <div className="space-y-1">
                                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                  <Calendar className="w-3 h-3 text-indigo-600" />
                                  <span>
                                    {deliveryShowTime ? 'Delivery Date & Time' : 'Delivery Date'}
                                  </span>
                                </label>
                                {deliveryShowTime ? (
                                  <input
                                    type="datetime-local"
                                    value={cfg.deliveryDateTime || ''}
                                    onChange={(e) =>
                                      updateConfig(cfg.itemId, { deliveryDateTime: e.target.value })
                                    }
                                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                  />
                                ) : (
                                  <input
                                    type="date"
                                    value={(cfg.deliveryDateTime || '').split('T')[0]}
                                    onChange={(e) => {
                                      const dateVal = e.target.value;
                                      const existingTime =
                                        cfg.deliveryDateTime && cfg.deliveryDateTime.includes('T')
                                          ? cfg.deliveryDateTime.split('T')[1]
                                          : '';
                                      updateConfig(cfg.itemId, {
                                        deliveryDateTime: !dateVal
                                          ? ''
                                          : existingTime
                                          ? `${dateVal}T${existingTime}`
                                          : dateVal,
                                      });
                                    }}
                                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                  />
                                )}
                              </div>
                            )}

                            {deliveryMode === 'date-range' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                    <Calendar className="w-3 h-3 text-emerald-600" />
                                    <span>
                                      {deliveryShowTime ? 'From Date & Time' : 'From Date'}
                                    </span>
                                  </label>
                                  {deliveryShowTime ? (
                                    <input
                                      type="datetime-local"
                                      value={cfg.deliveryFromDateTime || ''}
                                      onChange={(e) =>
                                        updateConfig(cfg.itemId, {
                                          deliveryFromDateTime: e.target.value,
                                        })
                                      }
                                      className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                    />
                                  ) : (
                                    <input
                                      type="date"
                                      value={(cfg.deliveryFromDateTime || '').split('T')[0]}
                                      onChange={(e) => {
                                        const dateVal = e.target.value;
                                        const existingTime =
                                          cfg.deliveryFromDateTime &&
                                          cfg.deliveryFromDateTime.includes('T')
                                            ? cfg.deliveryFromDateTime.split('T')[1]
                                            : '';
                                        updateConfig(cfg.itemId, {
                                          deliveryFromDateTime: !dateVal
                                            ? ''
                                            : existingTime
                                            ? `${dateVal}T${existingTime}`
                                            : dateVal,
                                        });
                                      }}
                                      className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                    />
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                    <Clock className="w-3 h-3 text-rose-500" />
                                    <span>
                                      {deliveryShowTime ? 'End Date & Time' : 'End Date'}
                                    </span>
                                  </label>
                                  {deliveryShowTime ? (
                                    <input
                                      type="datetime-local"
                                      value={cfg.deliveryEndDateTime || ''}
                                      onChange={(e) =>
                                        updateConfig(cfg.itemId, {
                                          deliveryEndDateTime: e.target.value,
                                        })
                                      }
                                      className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                    />
                                  ) : (
                                    <input
                                      type="date"
                                      value={(cfg.deliveryEndDateTime || '').split('T')[0]}
                                      onChange={(e) => {
                                        const dateVal = e.target.value;
                                        const existingTime =
                                          cfg.deliveryEndDateTime &&
                                          cfg.deliveryEndDateTime.includes('T')
                                            ? cfg.deliveryEndDateTime.split('T')[1]
                                            : '';
                                        updateConfig(cfg.itemId, {
                                          deliveryEndDateTime: !dateVal
                                            ? ''
                                            : existingTime
                                            ? `${dateVal}T${existingTime}`
                                            : dateVal,
                                        });
                                      }}
                                      className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                    />
                                  )}
                                </div>
                              </div>
                            )}

                            {deliveryMode === 'daily' && deliveryShowTime && (
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                    <Clock className="w-3 h-3 text-emerald-600" />
                                    <span>From Time</span>
                                  </label>
                                  <input
                                    type="time"
                                    value={cfg.deliveryDailyFromTime || ''}
                                    onChange={(e) =>
                                      updateConfig(cfg.itemId, {
                                        deliveryDailyFromTime: e.target.value,
                                      })
                                    }
                                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                    <Clock className="w-3 h-3 text-rose-500" />
                                    <span>End Time</span>
                                  </label>
                                  <input
                                    type="time"
                                    value={cfg.deliveryDailyEndTime || ''}
                                    onChange={(e) =>
                                      updateConfig(cfg.itemId, {
                                        deliveryDailyEndTime: e.target.value,
                                      })
                                    }
                                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                                  />
                                </div>
                              </div>
                            )}

                            {deliveryPreview && (
                              <div className="rounded-lg bg-indigo-50/70 border border-indigo-200/80 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800">
                                Preview: {deliveryPreview}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface SupplierProfileCardProps {
  supplier: Supplier;
  profilePhone: string;
  saved: boolean;
  onSave: (updates: {
    name: string;
    phone: string;
    address: string;
    gpsLocation: string;
  }) => void;
  onSetActive: (isActive: boolean) => void;
  onCancelActivation: () => void;
}

function SupplierProfileCard({
  supplier,
  profilePhone,
  saved,
  onSave,
  onSetActive,
  onCancelActivation,
}: SupplierProfileCardProps) {
  const [name, setName] = useState(supplier.name || '');
  const [phone, setPhone] = useState(supplier.phone);
  const [address, setAddress] = useState(supplier.address || '');
  const [gpsLocation, setGpsLocation] = useState(supplier.gpsLocation);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setName(supplier.name || '');
    setPhone(supplier.phone);
    setAddress(supplier.address || '');
    setGpsLocation(supplier.gpsLocation);
  }, [supplier.id, supplier.name, supplier.phone, supplier.address, supplier.gpsLocation]);

  const isEnabled = supplier.isActive !== false;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextName = name.trim() || supplier.name;
    setName(nextName);
    onSave({
      name: nextName,
      phone: phone.trim(),
      address: address.trim(),
      gpsLocation: gpsLocation.trim(),
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className={`bg-white rounded-3xl border-2 border-slate-300/90 border-t-4 ${
        isEnabled ? 'border-t-emerald-500' : 'border-t-amber-500'
      } shadow-[0_14px_30px_-8px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4 transition`}
    >
      {/* Header Identity & Activation Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2.5 flex-wrap">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                {name.trim() || supplier.name}
              </h2>
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span className="truncate">
                  Business area : {supplier.village}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                isEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              {isEnabled ? 'Enabled' : 'Disabled'}
            </span>
            {!confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 transition"
              >
                <XCircle className="w-3 h-3" />
                <span>Cancel Activation</span>
              </button>
            )}
          </div>
        </div>

        {confirmCancel && (
          <div className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs font-semibold text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                Cancel supplier activation for {name.trim() || supplier.name}? You will be removed as an active supplier.
              </span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={onCancelActivation}
                className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Enable / Disable Supply Visibility Controls */}
      <div className="rounded-2xl border-2 border-slate-200/90 bg-slate-50/80 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Power className={`w-3.5 h-3.5 ${isEnabled ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>Supply Availability</span>
            </div>
            <p className="text-[11px] text-slate-600">
              {isEnabled
                ? 'Visible to customers in your village when ordering.'
                : 'Hidden from customers in your village when ordering.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-300/80 bg-slate-200/80 p-1 shrink-0">
            <button
              type="button"
              onClick={() => onSetActive(true)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition ${
                isEnabled
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Enable
            </button>
            <button
              type="button"
              onClick={() => onSetActive(false)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition ${
                !isEnabled
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Disable
            </button>
          </div>
        </div>

        {!isEnabled && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
            Disabled: You will not appear as an available supplier for {supplier.village} during ordering.
          </div>
        )}
      </div>

      {/* Supplier Name, Contact Phone & Supplier Address Card */}
      <div className="rounded-2xl border-2 border-slate-200/90 bg-white p-3.5 space-y-3.5">
        <div className="space-y-1.5">
          <label className="block text-xs font-extrabold text-slate-800">
            Supplier Name / Shop Name
          </label>
          <div className="relative">
            <Store className="w-3.5 h-3.5 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter supplier / shop name"
              className="w-full h-10 pl-9 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-extrabold text-slate-800">
            Supplier Phone Number
          </label>
          <div className="relative">
            <Phone className="w-3.5 h-3.5 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={
                profilePhone
                  ? `Leave blank to use User Profile (${profilePhone})`
                  : 'Enter supplier phone number'
              }
              className="w-full h-10 pl-9 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition"
            />
          </div>
          {!phone.trim() && profilePhone && (
            <p className="text-[11px] text-slate-500 tabular-nums">
              Will use User Profile phone: <span className="font-semibold">{profilePhone}</span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-extrabold text-slate-800">Supplier Address</label>
          <div className="relative">
            <MapPin className="w-3.5 h-3.5 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="eg : Shop No. 123/2, Ashok Nagar, Choutuppal, PIN code : 508252"
              className="w-full h-10 pl-9 pr-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            eg : Shop No. 123/2, Ashok Nagar, Choutuppal, PIN code : 508252
          </p>
        </div>
      </div>

      {/* Google Map Location Card */}
      <div className="rounded-2xl border-2 border-slate-200/90 bg-white p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-extrabold text-slate-800">
            Google Map Location
          </label>
          {(gpsLocation.trim() || address.trim()) && (
            <a
              href={buildGoogleMapsDirectionsUrl(
                gpsLocation,
                [address.trim(), supplier.village, supplier.mandal, supplier.district]
                  .filter(Boolean)
                  .join(', ')
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <MapPin className="w-3 h-3" />
              <span>Supplier Location</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
          <input
            type="text"
            value={gpsLocation}
            onChange={(e) => setGpsLocation(e.target.value)}
            placeholder="Paste Google Maps link or lat, lng"
            className="flex-1 min-w-[160px] h-10 px-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-xs text-slate-900 tabular-nums focus:outline-none focus:border-emerald-500 transition"
          />
          <button
            type="button"
            onClick={() => setShowMapPicker((prev) => !prev)}
            className={`h-10 px-3.5 rounded-xl border-2 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
              showMapPicker
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>{showMapPicker ? 'Hide Map' : 'Pick on Map'}</span>
          </button>
        </div>

        {showMapPicker && (
          <GoogleMapPicker
            value={gpsLocation}
            onSelectLocation={(coords) => setGpsLocation(coords)}
          />
        )}
      </div>

      {saved && (
        <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Supplier details updated</span>
        </div>
      )}

      <button
        type="submit"
        className="w-full h-11 rounded-2xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
      >
        <Save className="w-4 h-4" />
        <span>Save Changes</span>
      </button>
    </form>
  );
}
