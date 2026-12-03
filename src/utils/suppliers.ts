import { OrderItem, Supplier, SupplierItemConfig, SupplyItem } from '../types';

/**
 * Returns the supplier's configured supply items, falling back to the legacy
 * single-item fields if `suppliedItems` has not been initialized yet.
 */
export function getSupplierItems(supplier: Supplier): SupplierItemConfig[] {
  if (Array.isArray(supplier.suppliedItems)) {
    return supplier.suppliedItems;
  }

  return [
    {
      itemId: supplier.materialId,
      itemName: supplier.materialName,
      price: supplier.price,
      unitType: supplier.unitType,
      unitLabel: supplier.unitLabel,
      unitShort: supplier.unitShort,
      step: supplier.step,
      isActive: supplier.isActive !== false,
    },
  ];
}

export function formatQtyNumber(value: number): string {
  const rounded = Number(value.toFixed(2));
  return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
}

function formatShortTime(hhmm: string): string {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return hhmm;
  const h = Number(match[1]);
  const m = Number(match[2]);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatShortDateTime(isoLocal: string): string {
  const d = new Date(isoLocal);
  if (Number.isNaN(d.getTime())) return isoLocal;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function parseMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Checks whether a supplier item configuration is currently within its
 * enabled schedule window (always, date-range, or daily time window).
 */
export function isSupplierItemAvailableNow(
  cfg: SupplierItemConfig,
  now: Date = new Date()
): { available: boolean; scheduleLabel?: string } {
  if (cfg.isActive === false) {
    return { available: false };
  }

  const mode = cfg.scheduleMode || 'always';

  if (mode === 'date-range') {
    const fromMs = cfg.fromDateTime ? new Date(cfg.fromDateTime).getTime() : null;
    const endMs = cfg.endDateTime ? new Date(cfg.endDateTime).getTime() : null;
    const nowMs = now.getTime();

    const fromValid = fromMs !== null && !Number.isNaN(fromMs);
    const endValid = endMs !== null && !Number.isNaN(endMs);

    const parts: string[] = [];
    if (fromValid && cfg.fromDateTime) parts.push(formatShortDateTime(cfg.fromDateTime));
    if (endValid && cfg.endDateTime) parts.push(formatShortDateTime(cfg.endDateTime));
    const scheduleLabel = parts.length > 0 ? parts.join(' – ') : undefined;

    if (fromValid && nowMs < fromMs!) {
      return { available: false, scheduleLabel };
    }
    if (endValid && nowMs > endMs!) {
      return { available: false, scheduleLabel };
    }
    return { available: true, scheduleLabel };
  }

  if (mode === 'daily') {
    const startMin = parseMinutes(cfg.dailyFromTime);
    const endMin = parseMinutes(cfg.dailyEndTime);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const scheduleLabel =
      cfg.dailyFromTime && cfg.dailyEndTime
        ? `Daily ${formatShortTime(cfg.dailyFromTime)} – ${formatShortTime(cfg.dailyEndTime)}`
        : cfg.dailyFromTime
        ? `Daily from ${formatShortTime(cfg.dailyFromTime)}`
        : cfg.dailyEndTime
        ? `Daily until ${formatShortTime(cfg.dailyEndTime)}`
        : undefined;

    if (startMin !== null && endMin !== null) {
      const inWindow =
        startMin <= endMin
          ? nowMin >= startMin && nowMin <= endMin
          : nowMin >= startMin || nowMin <= endMin;
      return { available: inWindow, scheduleLabel };
    }
    if (startMin !== null) {
      return { available: nowMin >= startMin, scheduleLabel };
    }
    if (endMin !== null) {
      return { available: nowMin <= endMin, scheduleLabel };
    }
    return { available: true, scheduleLabel };
  }

  return { available: true };
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function formatLower12hTime(hhmm: string): string {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return hhmm;
  const h = Number(match[1]);
  const m = Number(match[2]);
  const period = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Formats a `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm` string as:
 * `06-Dec-2026 (Sunday)` (without time)
 */
export function formatDeliveryDateOnlyValue(isoOrDate: string): string {
  const trimmed = isoOrDate.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, monthIdx, day);
  if (Number.isNaN(d.getTime())) return trimmed;

  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = SHORT_MONTHS[d.getMonth()] || '';
  const yyyy = d.getFullYear();
  const weekday = WEEKDAYS[d.getDay()] || '';
  return `${dd}-${mmm}-${yyyy} (${weekday})`;
}

/**
 * Formats a `datetime-local` string (`YYYY-MM-DDTHH:mm`) as:
 * `06-Dec-2026 (Sunday) & 08:30 am`
 */
export function formatDeliveryDateTimeValue(isoLocal: string): string {
  const trimmed = isoLocal.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return formatDeliveryDateOnlyValue(trimmed);
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const d = new Date(year, monthIdx, day, hour, minute);
  if (Number.isNaN(d.getTime())) return trimmed;

  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = SHORT_MONTHS[d.getMonth()] || '';
  const yyyy = d.getFullYear();
  const weekday = WEEKDAYS[d.getDay()] || '';
  const timeStr = formatLower12hTime(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  return `${dd}-${mmm}-${yyyy} (${weekday}) & ${timeStr}`;
}

/**
 * Returns formatted Delivery Date & Time text for a supplier item config if enabled and configured.
 */
export function formatDeliveryScheduleDisplay(cfg: SupplierItemConfig): string | null {
  if (!cfg.deliveryEnabled) return null;

  const mode = cfg.deliveryMode || 'single';
  const showTime = cfg.deliveryShowTime !== false;

  if (mode === 'single') {
    const val = cfg.deliveryDateTime?.trim();
    if (!val) return null;
    return showTime ? formatDeliveryDateTimeValue(val) : formatDeliveryDateOnlyValue(val);
  }

  if (mode === 'date-range') {
    const fromVal = cfg.deliveryFromDateTime?.trim();
    const endVal = cfg.deliveryEndDateTime?.trim();
    if (!fromVal && !endVal) return null;

    if (!showTime) {
      if (fromVal && endVal) {
        const fromDatePart = fromVal.split('T')[0];
        const endDatePart = endVal.split('T')[0];
        if (fromDatePart && fromDatePart === endDatePart) {
          return formatDeliveryDateOnlyValue(fromVal);
        }
        return `${formatDeliveryDateOnlyValue(fromVal)} – ${formatDeliveryDateOnlyValue(endVal)}`;
      }
      if (fromVal) return `From ${formatDeliveryDateOnlyValue(fromVal)}`;
      return `Until ${formatDeliveryDateOnlyValue(endVal!)}`;
    }

    if (fromVal && endVal) {
      const fromDatePart = fromVal.split('T')[0];
      const endDatePart = endVal.split('T')[0];
      const endTimePart = endVal.split('T')[1];
      if (fromDatePart && fromDatePart === endDatePart && endTimePart) {
        return `${formatDeliveryDateTimeValue(fromVal)} – ${formatLower12hTime(endTimePart.slice(0, 5))}`;
      }
      return `${formatDeliveryDateTimeValue(fromVal)} – ${formatDeliveryDateTimeValue(endVal)}`;
    }

    if (fromVal) return `From ${formatDeliveryDateTimeValue(fromVal)}`;
    return `Until ${formatDeliveryDateTimeValue(endVal!)}`;
  }

  if (mode === 'daily') {
    if (!showTime) {
      return 'All Dates';
    }
    const fromTime = cfg.deliveryDailyFromTime?.trim();
    const endTime = cfg.deliveryDailyEndTime?.trim();
    if (!fromTime && !endTime) return null;
    if (fromTime && endTime) {
      return `All Dates & ${formatLower12hTime(fromTime)} – ${formatLower12hTime(endTime)}`;
    }
    if (fromTime) {
      return `All Dates & From ${formatLower12hTime(fromTime)}`;
    }
    return `All Dates & Until ${formatLower12hTime(endTime!)}`;
  }

  return null;
}

function isSameSupplyItem(
  cfg: Pick<SupplierItemConfig, 'itemId' | 'itemName'>,
  targetId?: string,
  targetName?: string
): boolean {
  const cfgId = cfg.itemId?.trim();
  const id = targetId?.trim();
  if (cfgId && id && cfgId === id) {
    return true;
  }
  const cfgName = cfg.itemName?.trim().toLowerCase();
  const name = targetName?.trim().toLowerCase();
  return Boolean(cfgName && name && cfgName === name);
}

/**
 * Finds the active item configuration for a given supply item on a supplier
 * (verifying both active flag and configured availability time period).
 */
export function findActiveSupplierItemConfig(
  supplier: Supplier,
  item: Pick<SupplyItem, 'id' | 'name'>,
  now: Date = new Date()
): SupplierItemConfig | undefined {
  if (supplier.isActive === false) return undefined;
  return getSupplierItems(supplier).find(
    (cfg) =>
      isSameSupplyItem(cfg, item.id, item.name) &&
      isSupplierItemAvailableNow(cfg, now).available
  );
}

/**
 * Finds an enabled item configuration on a supplier even if currently outside its time window,
 * so OrderMaker can inform the customer when the item will be available.
 */
export function findConfiguredSupplierItem(
  supplier: Supplier,
  item: Pick<SupplyItem, 'id' | 'name'>
): SupplierItemConfig | undefined {
  if (supplier.isActive === false) return undefined;
  return getSupplierItems(supplier).find(
    (cfg) => cfg.isActive !== false && isSameSupplyItem(cfg, item.id, item.name)
  );
}

/**
 * Converts an order quantity + unitLabel into the base unit (e.g. kg if unit is kg or g).
 */
export function getQuantityInBaseUnits(
  quantity: number,
  unitLabel: string,
  unitShort: string
): number {
  const unitMatch = unitLabel.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (unitMatch) {
    const baseVal = Number(unitMatch[1]);
    const unitText = (unitMatch[2] || unitShort || '').trim().toLowerCase();
    const rawTotal = baseVal * quantity;
    if (unitText === 'g' || unitText === 'gm' || unitText === 'gram' || unitText === 'grams') {
      return Number((rawTotal / 1000).toFixed(2));
    }
    return Number(rawTotal.toFixed(2));
  }
  return Number(quantity.toFixed(2));
}

/**
 * Computes non-cancelled customer order stock used and remaining stock for a specific supplier item.
 */
export function getSupplierItemStockStatus(
  supplierId: string,
  cfg: SupplierItemConfig,
  orders: OrderItem[]
): {
  hasLimit: boolean;
  stockLimit: number;
  rawCommittedQty: number;
  usedQty: number;
  remainingQty: number;
} {
  const rawCommittedQty = orders.reduce((sum, order) => {
    if (order.supplierId !== supplierId) return sum;
    if (order.status === 'Cancelled') {
      return sum;
    }
    if (!isSameSupplyItem(cfg, order.subjectId, order.subjectName)) {
      return sum;
    }
    return sum + getQuantityInBaseUnits(order.quantity, order.unitLabel, order.unitShort);
  }, 0);

  const resetOffset = cfg.stockResetQty ?? 0;
  const usedQty =
    typeof cfg.bookedQty === 'number'
      ? Math.max(0, Number(cfg.bookedQty.toFixed(2)))
      : Math.max(0, Number((rawCommittedQty - resetOffset).toFixed(2)));
  const limit = typeof cfg.stockLimit === 'number' && cfg.stockLimit > 0 ? cfg.stockLimit : 0;
  const hasLimit = limit > 0;
  const remainingQty = hasLimit ? Math.max(0, Number((limit - usedQty).toFixed(2))) : 0;

  return {
    hasLimit,
    stockLimit: limit,
    rawCommittedQty: Number(rawCommittedQty.toFixed(2)),
    usedQty,
    remainingQty,
  };
}

/**
 * Computes total quantity in kgs (converting grams to kg when labeled "g")
 * for displaying order counts and total kgs on Supplier view tab buttons.
 */
export function computeOrdersMetrics(orders: OrderItem[]): {
  count: number;
  totalKgsText: string;
} {
  let totalKg = 0;

  for (const order of orders) {
    totalKg += getQuantityInBaseUnits(order.quantity, order.unitLabel, order.unitShort);
  }

  return {
    count: orders.length,
    totalKgsText: formatQtyNumber(totalKg),
  };
}

export interface ItemOrderQtyBucket {
  qtyKey: string;
  qtyValue: number;
  qtyLabel: string;
  orderCount: number;
}

export interface ItemOrderSummary {
  itemKey: string;
  itemName: string;
  unitSingular: string;
  unitPlural: string;
  totalOrders: number;
  totalQtyText: string;
  buckets: ItemOrderQtyBucket[];
}

export function buildItemOrderSummaries(orders: OrderItem[]): ItemOrderSummary[] {
  const grouped = new Map<
    string,
    {
      itemName: string;
      unitSingular: string;
      unitPlural: string;
      totalQty: number;
      totalOrders: number;
      bucketMap: Map<string, { qtyValue: number; qtyLabel: string; orderCount: number }>;
    }
  >();

  for (const order of orders) {
    const itemName = order.subjectName.trim() || 'Item';
    const itemKey = itemName.toLowerCase();

    const unitMatch = order.unitLabel.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    const unitWord = (unitMatch?.[2] || order.unitShort || '').trim().toLowerCase();
    const isWeight =
      unitWord === 'g' ||
      unitWord === 'gm' ||
      unitWord === 'gram' ||
      unitWord === 'grams' ||
      unitWord === 'kg' ||
      unitWord === 'kgs';

    const unitSingular = isWeight ? 'kg' : (order.unitShort || 'unit').trim();
    const unitPlural = isWeight
      ? 'kgs'
      : unitSingular.toLowerCase() === 'piece'
      ? 'pieces'
      : unitSingular.toLowerCase() === 'unit'
      ? 'units'
      : unitSingular;

    const qtyValue = getQuantityInBaseUnits(order.quantity, order.unitLabel, order.unitShort);
    const qtyKey = qtyValue.toFixed(2);
    const qtyLabel = `${formatQtyNumber(qtyValue)} ${unitSingular}`;

    let entry = grouped.get(itemKey);
    if (!entry) {
      entry = {
        itemName,
        unitSingular,
        unitPlural,
        totalQty: 0,
        totalOrders: 0,
        bucketMap: new Map(),
      };
      grouped.set(itemKey, entry);
    }

    entry.totalOrders += 1;
    entry.totalQty = Number((entry.totalQty + qtyValue).toFixed(2));

    const existingBucket = entry.bucketMap.get(qtyKey);
    if (existingBucket) {
      existingBucket.orderCount += 1;
    } else {
      entry.bucketMap.set(qtyKey, {
        qtyValue,
        qtyLabel,
        orderCount: 1,
      });
    }
  }

  return Array.from(grouped.entries()).map(([itemKey, entry]) => ({
    itemKey,
    itemName: entry.itemName,
    unitSingular: entry.unitSingular,
    unitPlural: entry.unitPlural,
    totalOrders: entry.totalOrders,
    totalQtyText: formatQtyNumber(entry.totalQty),
    buckets: Array.from(entry.bucketMap.entries())
      .map(([qtyKey, b]) => ({
        qtyKey,
        qtyValue: b.qtyValue,
        qtyLabel: b.qtyLabel,
        orderCount: b.orderCount,
      }))
      .sort((a, b) => a.qtyValue - b.qtyValue),
  }));
}

