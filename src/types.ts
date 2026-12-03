export type UnitType = string;

export interface SupplyItem {
  id: string;
  name: string;
  unitLabel: string; // e.g., "1 kg", "1 piece", "1 unit"
  unitShort: string; // e.g., "kg", "piece", "unit"
  unitType: UnitType;
  defaultPrice: number;
  defaultStep: number;
  isActive?: boolean;
}

export interface PromoCode {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  description: string;
}

export type OrderStatus = 'Active' | 'Accepted' | 'Ready' | 'Delivered' | 'Cancelled';

export interface OrderItem {
  id: string;
  orderNumber: string;
  subjectId: string;
  subjectName: string;
  unitLabel: string;
  unitShort: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  discount: number;
  totalAmount: number;
  promoCode?: string;
  orderLocation: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  secretKey?: string;
  supplierId: string;
  supplierOwnerUid?: string;
  customerUid?: string;
  supplierName: string;
  supplierPhone: string;
  supplierAddress: string;
  supplierVillage: string;
  supplierGps?: string;
  placedAt: string;
  deliveryDateTimeText?: string;
  status: OrderStatus;
  cancelledFrom?: 'Active' | 'Accepted' | 'Ready';
  hiddenForCustomer?: boolean;
  hiddenForSupplier?: boolean;
}

export type LocationTree = Record<string, Record<string, Record<string, string[]>>>;

export interface CustomerProfile {
  name: string;
  phone: string;
  address: string;
  state: string;
  district: string;
  mandal: string;
  village: string;
}

export type SupplierRequestStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled';

export interface SupplierRequest {
  id: string;
  ownerUid?: string;
  ownerEmail?: string;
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
  submittedAt: string;
  status: SupplierRequestStatus;
}

export type ItemScheduleMode = 'always' | 'date-range' | 'daily';
export type DeliveryScheduleMode = 'single' | 'date-range' | 'daily';

export interface SupplierItemConfig {
  itemId: string;
  itemName: string;
  price: number;
  unitType: UnitType;
  unitLabel: string;
  unitShort: string;
  step: number;
  isActive: boolean;
  scheduleMode?: ItemScheduleMode;
  fromDateTime?: string;
  endDateTime?: string;
  dailyFromTime?: string;
  dailyEndTime?: string;
  deliveryEnabled?: boolean;
  deliveryShowTime?: boolean;
  deliveryMode?: DeliveryScheduleMode;
  deliveryDateTime?: string;
  deliveryFromDateTime?: string;
  deliveryEndDateTime?: string;
  deliveryDailyFromTime?: string;
  deliveryDailyEndTime?: string;
  stockLimit?: number | null;
  stockResetQty?: number;
  bookedQty?: number;
}

export interface Supplier {
  id: string;
  ownerUid?: string;
  requestId?: string;
  name: string;
  phone: string;
  materialId: string;
  materialName: string;
  price: number;
  unitType: UnitType;
  unitLabel: string;
  unitShort: string;
  step: number; // 0.5 or 1
  suppliedItems?: SupplierItemConfig[];
  locationKey: string;
  village: string;
  mandal: string;
  district: string;
  state: string;
  address: string;
  gpsLocation: string;
  isActive?: boolean;
}

export type AdminPostType = 'update' | 'announcement' | 'home';
export type PostImageFit = 'cover' | 'contain';
export type PostImageAspect = 'auto' | '16:9' | '4:3' | '1:1';
export type PostImagePosition = 'center' | 'top' | 'bottom' | 'left' | 'right';

export interface AdminPost {
  id: string;
  postType: AdminPostType;
  title: string;
  textContent?: string;
  imageUrl?: string;
  imageFit?: PostImageFit;
  imageAspect?: PostImageAspect;
  imagePosition?: PostImagePosition;
  imageZoom?: number;
  isActive: boolean;
  allLocations: boolean;
  targetLocationKeys: string[];
  createdAtLabel: string;
  createdByUid?: string;
  supplierId?: string;
  authorName?: string;
}


