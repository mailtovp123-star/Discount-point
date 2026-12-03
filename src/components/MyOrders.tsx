import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Hash,
  KeyRound,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  ShoppingBag,
  Store,
  Trash2,
  XCircle,
} from 'lucide-react';
import { OrderItem, OrderStatus } from '../types';
import { buildGoogleMapsDirectionsUrl } from '../utils/maps';

interface MyOrdersProps {
  orders: OrderItem[];
  profilePhone: string;
  onCancelOrder: (id: string) => void;
  onMarkDelivered: (id: string) => void;
  onDeleteOrder: (id: string) => void;
  onGoToOrderMaker: () => void;
}

type OrderFilter =
  | 'All orders'
  | 'Item wise'
  | 'Received orders'
  | 'Orders Ready'
  | 'Delivered orders'
  | 'Cancelled';

interface ItemOrderGroup {
  key: string;
  itemName: string;
  orders: OrderItem[];
  pendingCount: number;
  receivedCount: number;
  readyCount: number;
  deliveredCount: number;
  cancelledCount: number;
}

function getStatusBadgeInfo(status: OrderStatus): {
  label: string;
  className: string;
  icon: 'clock' | 'accepted' | 'ready' | 'delivered' | 'cancelled';
} {
  switch (status) {
    case 'Accepted':
      return {
        label: 'Received',
        className: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
        icon: 'accepted',
      };
    case 'Ready':
      return {
        label: 'Order Ready',
        className: 'bg-emerald-50 text-emerald-700 border border-emerald-300',
        icon: 'ready',
      };
    case 'Delivered':
      return {
        label: 'Delivered',
        className: 'bg-teal-50 text-teal-700 border border-teal-200',
        icon: 'delivered',
      };
    case 'Cancelled':
      return {
        label: 'Cancelled',
        className: 'bg-rose-100 text-rose-700 border border-rose-200',
        icon: 'cancelled',
      };
    case 'Active':
    default:
      return {
        label: 'Pending',
        className: 'bg-sky-50 text-sky-700 border border-sky-200',
        icon: 'clock',
      };
  }
}

export function MyOrders({
  orders,
  profilePhone,
  onCancelOrder,
  onMarkDelivered,
  onDeleteOrder,
  onGoToOrderMaker,
}: MyOrdersProps) {
  const [filter, setFilter] = useState<OrderFilter>('All orders');
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (orderId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const itemGroups = useMemo<ItemOrderGroup[]>(() => {
    const map = new Map<string, ItemOrderGroup>();

    for (const order of orders) {
      const displayName = (order.subjectName || 'Item').trim() || 'Item';
      const key = displayName.toLowerCase();
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          itemName: displayName,
          orders: [],
          pendingCount: 0,
          receivedCount: 0,
          readyCount: 0,
          deliveredCount: 0,
          cancelledCount: 0,
        };
        map.set(key, group);
      }

      group.orders.push(order);
      if (order.status === 'Active') group.pendingCount += 1;
      else if (order.status === 'Accepted') group.receivedCount += 1;
      else if (order.status === 'Ready') group.readyCount += 1;
      else if (order.status === 'Delivered') group.deliveredCount += 1;
      else if (order.status === 'Cancelled') group.cancelledCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => a.itemName.localeCompare(b.itemName));
  }, [orders]);

  const activeItemGroup = useMemo(() => {
    if (!selectedItemKey) return null;
    return itemGroups.find((group) => group.key === selectedItemKey) || null;
  }, [itemGroups, selectedItemKey]);

  const filteredOrders = useMemo(() => {
    if (filter === 'Item wise') {
      return activeItemGroup ? activeItemGroup.orders : [];
    }
    return orders.filter((order) => {
      if (filter === 'All orders') return true;
      if (filter === 'Received orders') return order.status === 'Accepted';
      if (filter === 'Orders Ready') return order.status === 'Ready';
      if (filter === 'Delivered orders') return order.status === 'Delivered';
      if (filter === 'Cancelled') return order.status === 'Cancelled';
      return true;
    });
  }, [orders, filter, activeItemGroup]);

  const receivedCount = orders.filter((o) => o.status === 'Accepted').length;
  const readyCount = orders.filter((o) => o.status === 'Ready').length;
  const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
  const cancelledCount = orders.filter((o) => o.status === 'Cancelled').length;

  const filterTabs: { key: OrderFilter; count: number }[] = [
    { key: 'All orders', count: orders.length },
    { key: 'Item wise', count: itemGroups.length },
    { key: 'Received orders', count: receivedCount },
    { key: 'Orders Ready', count: readyCount },
    { key: 'Delivered orders', count: deliveredCount },
    ...(cancelledCount > 0 ? [{ key: 'Cancelled' as const, count: cancelledCount }] : []),
  ];

  const handleSelectTab = (tabKey: OrderFilter) => {
    setFilter(tabKey);
    if (tabKey === 'Item wise') {
      setSelectedItemKey(null);
    }
  };

  return (
    <section aria-label="My Orders" className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">My Orders</h1>
            <p className="text-xs text-slate-500">
              {orders.length} {orders.length === 1 ? 'order' : 'orders'} placed
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-300/80 rounded-xl self-start flex-wrap shadow-xs">
          {filterTabs.map(({ key, count }) => {
            const isActive = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTab(key)}
                className={`h-8 px-2.5 sm:px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums transition ${
                  isActive
                    ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {key} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filter === 'Item wise' && activeItemGroup && (
        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-rose-50 text-[#FF1F2D] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                {activeItemGroup.itemName}
              </h2>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {activeItemGroup.orders.length}{' '}
                {activeItemGroup.orders.length === 1 ? 'order' : 'orders'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedItemKey(null)}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Items</span>
          </button>
        </div>
      )}

      {filter === 'Item wise' && !activeItemGroup ? (
        itemGroups.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-3 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#FF1F2D] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-slate-900">No items ordered yet</h2>
              <p className="text-xs text-slate-500">
                Place an order from the Order tab to view orders item wise.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToOrderMaker}
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white text-xs font-semibold shadow-xs transition"
            >
              Make an Order
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {itemGroups.map((group) => {
              const summaryParts: string[] = [];
              if (group.pendingCount > 0) summaryParts.push(`${group.pendingCount} Pending`);
              if (group.receivedCount > 0) summaryParts.push(`${group.receivedCount} Received`);
              if (group.readyCount > 0) summaryParts.push(`${group.readyCount} Ready`);
              if (group.deliveredCount > 0) summaryParts.push(`${group.deliveredCount} Delivered`);
              if (group.cancelledCount > 0) summaryParts.push(`${group.cancelledCount} Cancelled`);

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setSelectedItemKey(group.key)}
                  className="bg-white rounded-2xl border border-slate-200/90 hover:border-rose-300 p-4 text-left flex items-center justify-between gap-3 shadow-xs hover:shadow-sm transition active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-rose-50 text-[#FF1F2D] flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="text-sm font-extrabold text-slate-900 truncate">
                        {group.itemName}
                      </h2>
                      <p className="text-xs text-slate-500 tabular-nums truncate">
                        {summaryParts.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums text-xs font-extrabold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
                      {group.orders.length}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#FF1F2D] flex items-center justify-center mx-auto">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900">
              {filter === 'All orders'
                ? 'No orders placed yet'
                : `No ${filter.toLowerCase()} found`}
            </h2>
            <p className="text-xs text-slate-500">
              Place an order from the Order tab to view it here.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToOrderMaker}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white text-xs font-semibold shadow-xs transition"
          >
            Make an Order
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const qtyText = Number.isInteger(order.quantity)
              ? order.quantity.toString()
              : order.quantity.toFixed(1);
            const isPending = order.status === 'Active';
            const isReady = order.status === 'Ready';
            const isDelivered = order.status === 'Delivered';
            const isCancelled = order.status === 'Cancelled';
            const canDelete = isCancelled || isDelivered;
            const isExpanded = Boolean(expandedIds[order.id]);
            const badge = getStatusBadgeInfo(order.status);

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

            const isAccepted = order.status === 'Accepted';

            return (
              <article
                key={order.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition ${
                  isCancelled
                    ? 'bg-gradient-to-b from-rose-50/90 to-rose-50/55 border-2 border-rose-300 border-t-4 border-t-rose-500 shadow-[0_8px_22px_-6px_rgba(225,29,72,0.16),0_2px_6px_-1px_rgba(15,23,42,0.06)]'
                    : isReady
                    ? 'bg-gradient-to-b from-white via-white to-emerald-50/55 border-2 border-emerald-300 border-t-4 border-t-emerald-500 shadow-[0_10px_24px_-6px_rgba(6,95,70,0.18),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
                    : isDelivered
                    ? 'bg-gradient-to-b from-white via-white to-teal-50/45 border-2 border-teal-200 border-t-4 border-t-teal-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.16),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
                    : isAccepted
                    ? 'bg-gradient-to-b from-white via-white to-indigo-50/45 border-2 border-indigo-200 border-t-4 border-t-indigo-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.16),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
                    : 'bg-gradient-to-b from-white via-white to-sky-50/45 border-2 border-slate-300 border-t-4 border-t-sky-500 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.18),0_3px_8px_-2px_rgba(15,23,42,0.08)]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {order.subjectName}
                    </h2>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => onCancelOrder(order.id)}
                          className="h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap active:scale-[0.98] transition"
                        >
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Cancel Order</span>
                        </button>
                      )}

                      <div
                        className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold shrink-0 ${badge.className}`}
                      >
                        {badge.icon === 'clock' && <Clock className="w-3 h-3" />}
                        {badge.icon === 'accepted' && <CheckCircle2 className="w-3 h-3" />}
                        {badge.icon === 'ready' && <PackageCheck className="w-3 h-3" />}
                        {badge.icon === 'delivered' && <CheckCircle2 className="w-3 h-3" />}
                        {badge.icon === 'cancelled' && <XCircle className="w-3 h-3" />}
                        <span>{badge.label}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#FFF8EB] border border-amber-200/90 px-3.5 py-3 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className="text-sm font-bold text-slate-700">Total Qty :</span>
                      <span className="text-base font-extrabold text-slate-900">
                        {totalQtyDisplay}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className="text-sm font-bold text-slate-700">Total Amount :</span>
                      <span className="text-base sm:text-[17px] font-extrabold text-rose-700">
                        {order.unitPrice} × {qtyText} = {order.totalAmount} Rs
                      </span>
                    </div>
                  </div>

                  {/* Secret Key generated when Order Ready */}
                  {(isReady || isDelivered) && order.secretKey && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Secret Key :</span>
                      </span>
                      <span className="tabular-nums text-base font-extrabold tracking-widest text-emerald-900 bg-white px-3 py-0.5 rounded-lg border border-emerald-200/80">
                        {order.secretKey}
                      </span>
                    </div>
                  )}

                  {/* Supplier Name + Order Date & Time + Show More Button */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0 text-xs">
                        <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-slate-500 shrink-0">Supplier:</span>
                        <span className="font-semibold text-slate-900 truncate">
                          {order.supplierName || 'N/A'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{order.placedAt}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpand(order.id)}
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

                  {/* Expanded Details: Order number, Supplier name, Supplier address */}
                  {isExpanded && (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2 text-xs">
                      {order.deliveryDateTimeText && (
                        <div className="flex items-start justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                            <CalendarClock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span>Delivery Date &amp; Time</span>
                          </span>
                          <span className="font-semibold text-slate-900 text-right">
                            {order.deliveryDateTimeText}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>Order Number</span>
                        </span>
                        <span className="tabular-nums font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Supplier Name</span>
                        </span>
                        <span className="font-semibold text-slate-900 text-right">
                          {order.supplierName || 'N/A'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Supplier Phone</span>
                        </span>
                        {(order.supplierPhone?.trim() || profilePhone.trim()) ? (
                          <a
                            href={`tel:${order.supplierPhone?.trim() || profilePhone.trim()}`}
                            className="tabular-nums font-semibold text-emerald-700 hover:underline text-right"
                          >
                            {order.supplierPhone?.trim() || profilePhone.trim()}
                          </a>
                        ) : (
                          <span className="text-slate-500 text-right">Not provided</span>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>Supplier Address</span>
                        </span>
                        <span className="font-medium text-slate-900 text-right">
                          {order.supplierAddress || 'Not provided'}
                        </span>
                      </div>

                      <div className="pt-1">
                        <a
                          href={buildGoogleMapsDirectionsUrl(
                            order.supplierGps,
                            [order.supplierAddress, order.supplierVillage]
                              .filter(Boolean)
                              .join(', ')
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full h-9 px-3 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Supplier Location</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {(isReady || canDelete) && (
                  <div className="border-t border-slate-200/80 pt-3 flex items-center justify-end gap-2">
                    {isReady && (
                      <button
                        type="button"
                        onClick={() => onMarkDelivered(order.id)}
                        className="h-9 px-4 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Delivered</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order.id)}
                        className="h-9 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Order</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
