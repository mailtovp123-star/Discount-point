import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AdminPost,
  AdminPostType,
  CustomerProfile,
  OrderItem,
  Supplier,
  SupplierItemConfig,
  SupplierRequest,
  SupplyItem,
} from './types';

export const ADMIN_EMAIL = 'mailtovp123@gmail.com';

export function isAdminFirebaseUser(user: User | null): boolean {
  return Boolean(
    user?.emailVerified && user.email?.trim().toLowerCase() === ADMIN_EMAIL
  );
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogleAccount(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  await signOut(auth);
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNonEmpty(val: unknown, maxLen: number, fallback: string): string {
  const cleaned = clampString(val, maxLen);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, maxLen);
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  return cleaned || `id-${Date.now()}`;
}

export async function loadUserPrivateProfile(
  uid: string
): Promise<Partial<CustomerProfile> | null> {
  const profilePath = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      name: clampString(data.name, 100),
      phone: clampString(data.phone, 20),
      address: clampString(data.address, 300),
      state: clampString(data.state, 100),
      district: clampString(data.district, 100),
      mandal: clampString(data.mandal, 100),
      village: clampString(data.village, 100),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function saveUserPrivateProfile(
  user: User,
  profile: CustomerProfile
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const profilePath = `users/${uid}/private/profile`;
  const docRef = doc(db, 'users', uid, 'private', 'profile');

  const basePayload = {
    name: clampString(profile.name, 100),
    phone: clampString(profile.phone, 20),
    address: clampString(profile.address, 300),
    state: clampString(profile.state, 100),
    district: clampString(profile.district, 100),
    mandal: clampString(profile.mandal, 100),
    village: clampString(profile.village, 100),
    ...(user.email ? { email: clampString(user.email, 200) } : {}),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }
  } else {
    try {
      await setDoc(docRef, {
        uid,
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, profilePath);
    }
  }
}

function sanitizeKeyList(keys: unknown): string[] {
  if (!Array.isArray(keys)) return [];
  return Array.from(
    new Set(
      keys
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim().slice(0, 200))
    )
  ).slice(0, 500);
}

export function subscribeLocationsConfig(
  onUpdate: (config: { activatedKeys: string[]; customKeys: string[] }) => void
): Unsubscribe {
  const path = 'appConfig/locations';
  return onSnapshot(
    doc(db, 'appConfig', 'locations'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ activatedKeys: [], customKeys: [] });
        return;
      }
      const data = snap.data();
      onUpdate({
        activatedKeys: sanitizeKeyList(data?.activatedKeys),
        customKeys: sanitizeKeyList(data?.customKeys),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveLocationsConfig(
  user: User,
  activatedKeys: string[],
  customKeys?: string[]
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const path = 'appConfig/locations';
  const docRef = doc(db, 'appConfig', 'locations');
  const sanitizedActivated = sanitizeKeyList(activatedKeys);
  const sanitizedCustom = customKeys ? sanitizeKeyList(customKeys) : undefined;

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        activatedKeys: sanitizedActivated,
        ...(sanitizedCustom !== undefined ? { customKeys: sanitizedCustom } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        activatedKeys: sanitizedActivated,
        customKeys: sanitizedCustom ?? [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export function subscribeSupplyItems(
  user: User,
  isAdmin: boolean,
  onUpdate: (items: SupplyItem[], isEmptySnapshot: boolean) => void
): Unsubscribe {
  const path = 'supplyItems';
  const q = isAdmin
    ? query(collection(db, 'supplyItems'))
    : query(collection(db, 'supplyItems'), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const mapped: SupplyItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: clampNonEmpty(data.id || d.id, 128, d.id),
          name: clampNonEmpty(data.name, 100, 'Item'),
          unitLabel: clampNonEmpty(data.unitLabel, 40, '1 kg'),
          unitShort: clampNonEmpty(data.unitShort, 20, 'kg'),
          unitType: clampNonEmpty(data.unitType, 40, 'kg'),
          defaultPrice:
            typeof data.defaultPrice === 'number' && data.defaultPrice > 0
              ? data.defaultPrice
              : 100,
          defaultStep:
            typeof data.defaultStep === 'number' && data.defaultStep > 0
              ? data.defaultStep
              : 1,
          isActive: data.isActive !== false,
        };
      });
      mapped.sort((a, b) => a.name.localeCompare(b.name));
      onUpdate(mapped, snapshot.empty);
    },
    (error) => {
      if (!user.emailVerified) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function seedDefaultSupplyItemsIfEmpty(
  user: User,
  defaults: SupplyItem[]
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const path = 'supplyItems';
  try {
    const existing = await getDocs(collection(db, 'supplyItems'));
    if (!existing.empty) return;
    const batch = writeBatch(db);
    for (const item of defaults) {
      const id = sanitizeFirestoreId(item.id);
      const ref = doc(db, 'supplyItems', id);
      batch.set(ref, {
        id,
        name: clampNonEmpty(item.name, 100, 'Item'),
        unitLabel: clampNonEmpty(item.unitLabel, 40, '1 kg'),
        unitShort: clampNonEmpty(item.unitShort, 20, 'kg'),
        unitType: clampNonEmpty(item.unitType, 40, 'kg'),
        defaultPrice: Math.max(1, Number(item.defaultPrice) || 100),
        defaultStep: Number(item.defaultStep) > 0 ? Number(item.defaultStep) : 1,
        isActive: item.isActive !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createSupplyItemRemote(
  user: User,
  item: SupplyItem
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const id = sanitizeFirestoreId(item.id);
  const path = `supplyItems/${id}`;
  try {
    await setDoc(doc(db, 'supplyItems', id), {
      id,
      name: clampNonEmpty(item.name, 100, 'Item'),
      unitLabel: clampNonEmpty(item.unitLabel, 40, '1 kg'),
      unitShort: clampNonEmpty(item.unitShort, 20, 'kg'),
      unitType: clampNonEmpty(item.unitType, 40, 'kg'),
      defaultPrice: Math.max(1, Number(item.defaultPrice) || 100),
      defaultStep: Number(item.defaultStep) > 0 ? Number(item.defaultStep) : 1,
      isActive: item.isActive !== false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSupplyItemRemote(
  user: User,
  itemId: string,
  updates: Partial<Omit<SupplyItem, 'id'>>
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const id = sanitizeFirestoreId(itemId);
  const path = `supplyItems/${id}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.name === 'string') {
    payload.name = clampNonEmpty(updates.name, 100, 'Item');
  }
  if (typeof updates.unitLabel === 'string') {
    payload.unitLabel = clampNonEmpty(updates.unitLabel, 40, '1 kg');
  }
  if (typeof updates.unitShort === 'string') {
    payload.unitShort = clampNonEmpty(updates.unitShort, 20, 'kg');
  }
  if (typeof updates.unitType === 'string') {
    payload.unitType = clampNonEmpty(updates.unitType, 40, 'kg');
  }
  if (typeof updates.defaultPrice === 'number') {
    payload.defaultPrice = Math.max(1, Number(updates.defaultPrice) || 100);
  }
  if (typeof updates.defaultStep === 'number') {
    payload.defaultStep = Number(updates.defaultStep) > 0 ? Number(updates.defaultStep) : 1;
  }
  if (typeof updates.isActive === 'boolean') {
    payload.isActive = updates.isActive;
  }

  try {
    await updateDoc(doc(db, 'supplyItems', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupplyItemRemote(
  user: User,
  itemId: string
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const id = sanitizeFirestoreId(itemId);
  const path = `supplyItems/${id}`;
  try {
    await deleteDoc(doc(db, 'supplyItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSupplierRequests(
  user: User,
  isAdmin: boolean,
  onUpdate: (requests: SupplierRequest[]) => void
): Unsubscribe {
  const path = 'supplierRequests';
  const q = isAdmin
    ? query(collection(db, 'supplierRequests'))
    : query(collection(db, 'supplierRequests'), where('ownerUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data();
        const ts =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0;
        const req: SupplierRequest = {
          id: clampNonEmpty(data.id || d.id, 128, d.id),
          ownerUid: clampString(data.ownerUid, 128),
          ownerEmail: clampString(data.ownerEmail, 200) || undefined,
          supplierName: clampString(data.supplierName, 100),
          contactNumber: clampString(data.contactNumber, 20),
          supplyItemId: clampString(data.supplyItemId, 128),
          supplyItemName: clampString(data.supplyItemName, 100),
          locationKey: clampString(data.locationKey, 200),
          village: clampString(data.village, 100),
          mandal: clampString(data.mandal, 100),
          district: clampString(data.district, 100),
          state: clampString(data.state, 100),
          address: clampString(data.address, 300),
          gpsLocation: clampString(data.gpsLocation, 200),
          submittedAt: clampString(data.submittedAt, 60),
          status:
            data.status === 'Accepted' ||
            data.status === 'Rejected' ||
            data.status === 'Cancelled'
              ? data.status
              : 'Pending',
        };
        return { req, ts };
      });
      rows.sort((a, b) => b.ts - a.ts);
      onUpdate(rows.map((r) => r.req));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createSupplierRequestRemote(
  user: User,
  request: Omit<SupplierRequest, 'ownerUid' | 'ownerEmail'>
): Promise<void> {
  if (!user.emailVerified) return;
  const id = sanitizeFirestoreId(request.id);
  const path = `supplierRequests/${id}`;
  try {
    await setDoc(doc(db, 'supplierRequests', id), {
      id,
      ownerUid: user.uid,
      ...(user.email ? { ownerEmail: clampString(user.email, 200) } : {}),
      supplierName: clampNonEmpty(request.supplierName, 100, 'Supplier'),
      contactNumber: clampNonEmpty(request.contactNumber, 20, '0000000000'),
      supplyItemId: clampNonEmpty(request.supplyItemId, 128, 'mutton'),
      supplyItemName: clampNonEmpty(request.supplyItemName, 100, 'Mutton'),
      locationKey: clampNonEmpty(request.locationKey, 200, request.village),
      village: clampNonEmpty(request.village, 100, 'Village'),
      mandal: clampNonEmpty(request.mandal, 100, 'Mandal'),
      district: clampNonEmpty(request.district, 100, 'District'),
      state: clampNonEmpty(request.state, 100, 'Telangana'),
      address: clampString(request.address, 300),
      gpsLocation: clampString(request.gpsLocation, 200),
      submittedAt: clampNonEmpty(request.submittedAt, 60, new Date().toISOString()),
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptSupplierRequestRemote(
  user: User,
  target: SupplierRequest,
  initialItem: {
    itemId: string;
    itemName: string;
    price: number;
    unitType: string;
    unitLabel: string;
    unitShort: string;
    step: number;
  }
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  if (!target.ownerUid) return;

  const supplierId = sanitizeFirestoreId(
    `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const itemId = sanitizeFirestoreId(initialItem.itemId);
  const path = `suppliers/${supplierId}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'supplierRequests', target.id), {
      status: 'Accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'suppliers', supplierId), {
      id: supplierId,
      ownerUid: target.ownerUid,
      requestId: target.id,
      name: clampNonEmpty(target.supplierName, 100, 'Supplier'),
      phone: clampString(target.contactNumber, 20),
      materialId: itemId,
      materialName: clampNonEmpty(initialItem.itemName, 100, 'Item'),
      price: Math.max(1, Number(initialItem.price) || 100),
      unitType: clampNonEmpty(initialItem.unitType, 40, '1 kg'),
      unitLabel: clampNonEmpty(initialItem.unitLabel, 40, '1 kg'),
      unitShort: clampNonEmpty(initialItem.unitShort, 20, 'kg'),
      step: Number(initialItem.step) > 0 ? Number(initialItem.step) : 1,
      locationKey: clampNonEmpty(target.locationKey, 200, target.village),
      village: clampNonEmpty(target.village, 100, 'Village'),
      mandal: clampNonEmpty(target.mandal, 100, 'Mandal'),
      district: clampNonEmpty(target.district, 100, 'District'),
      state: clampNonEmpty(target.state, 100, 'Telangana'),
      address: clampString(target.address, 300),
      gpsLocation: clampString(target.gpsLocation, 200),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'suppliers', supplierId, 'items', itemId), {
      supplierId,
      itemId,
      itemName: clampNonEmpty(initialItem.itemName, 100, 'Item'),
      price: Math.max(1, Number(initialItem.price) || 100),
      unitType: clampNonEmpty(initialItem.unitType, 40, '1 kg'),
      unitLabel: clampNonEmpty(initialItem.unitLabel, 40, '1 kg'),
      unitShort: clampNonEmpty(initialItem.unitShort, 20, 'kg'),
      step: Number(initialItem.step) > 0 ? Number(initialItem.step) : 1,
      isActive: true,
      scheduleMode: 'always',
      bookedQty: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectSupplierRequestRemote(
  user: User,
  requestId: string
): Promise<void> {
  if (!isAdminFirebaseUser(user)) return;
  const path = `supplierRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'supplierRequests', requestId), {
      status: 'Rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapSupplierDoc(id: string, data: Record<string, unknown>): Supplier {
  return {
    id: clampNonEmpty(data.id || id, 128, id),
    ownerUid: clampString(data.ownerUid, 128),
    requestId: clampString(data.requestId, 128) || undefined,
    name: clampNonEmpty(data.name, 100, 'Supplier'),
    phone: clampString(data.phone, 20),
    materialId: clampNonEmpty(data.materialId, 128, 'mutton'),
    materialName: clampNonEmpty(data.materialName, 100, 'Item'),
    price: typeof data.price === 'number' && data.price > 0 ? data.price : 100,
    unitType: clampNonEmpty(data.unitType, 40, '1 kg'),
    unitLabel: clampNonEmpty(data.unitLabel, 40, '1 kg'),
    unitShort: clampNonEmpty(data.unitShort, 20, 'kg'),
    step: typeof data.step === 'number' && data.step > 0 ? data.step : 1,
    locationKey: clampNonEmpty(data.locationKey, 200, ''),
    village: clampNonEmpty(data.village, 100, ''),
    mandal: clampNonEmpty(data.mandal, 100, ''),
    district: clampNonEmpty(data.district, 100, ''),
    state: clampNonEmpty(data.state, 100, ''),
    address: clampString(data.address, 300),
    gpsLocation: clampString(data.gpsLocation, 200),
    isActive: data.isActive !== false,
  };
}

export function subscribeSuppliers(
  user: User,
  isAdmin: boolean,
  onUpdate: (suppliers: Supplier[]) => void
): Unsubscribe {
  const path = 'suppliers';

  if (isAdmin) {
    return onSnapshot(
      query(collection(db, 'suppliers')),
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapSupplierDoc(d.id, d.data() as Record<string, unknown>)
        );
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }

  let activeMap = new Map<string, Supplier>();
  let ownMap = new Map<string, Supplier>();

  const emitMerged = () => {
    const merged = new Map<string, Supplier>(activeMap);
    ownMap.forEach((sup, id) => {
      merged.set(id, sup);
    });
    onUpdate(Array.from(merged.values()));
  };

  const unsubActive = onSnapshot(
    query(collection(db, 'suppliers'), where('isActive', '==', true)),
    (snapshot) => {
      activeMap = new Map(
        snapshot.docs.map((d) => [
          d.id,
          mapSupplierDoc(d.id, d.data() as Record<string, unknown>),
        ])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  const unsubOwn = onSnapshot(
    query(collection(db, 'suppliers'), where('ownerUid', '==', user.uid)),
    (snapshot) => {
      ownMap = new Map(
        snapshot.docs.map((d) => [
          d.id,
          mapSupplierDoc(d.id, d.data() as Record<string, unknown>),
        ])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubActive();
    unsubOwn();
  };
}

function mapSupplierItemConfigDoc(
  dId: string,
  data: Record<string, unknown>
): SupplierItemConfig {
  return {
    itemId: clampNonEmpty(data.itemId || dId, 128, dId),
    itemName: clampNonEmpty(data.itemName, 100, 'Item'),
    price: typeof data.price === 'number' && data.price > 0 ? data.price : 100,
    unitType: clampNonEmpty(data.unitType, 40, '1 kg'),
    unitLabel: clampNonEmpty(data.unitLabel, 40, '1 kg'),
    unitShort: clampNonEmpty(data.unitShort, 20, 'kg'),
    step: typeof data.step === 'number' && data.step > 0 ? data.step : 1,
    isActive: data.isActive !== false,
    scheduleMode:
      data.scheduleMode === 'date-range' || data.scheduleMode === 'daily'
        ? data.scheduleMode
        : 'always',
    fromDateTime: clampString(data.fromDateTime, 40) || undefined,
    endDateTime: clampString(data.endDateTime, 40) || undefined,
    dailyFromTime: clampString(data.dailyFromTime, 20) || undefined,
    dailyEndTime: clampString(data.dailyEndTime, 20) || undefined,
    deliveryEnabled: data.deliveryEnabled === true,
    deliveryShowTime: data.deliveryShowTime !== false,
    deliveryMode:
      data.deliveryMode === 'date-range' || data.deliveryMode === 'daily'
        ? data.deliveryMode
        : 'single',
    deliveryDateTime: clampString(data.deliveryDateTime, 40) || undefined,
    deliveryFromDateTime: clampString(data.deliveryFromDateTime, 40) || undefined,
    deliveryEndDateTime: clampString(data.deliveryEndDateTime, 40) || undefined,
    deliveryDailyFromTime: clampString(data.deliveryDailyFromTime, 20) || undefined,
    deliveryDailyEndTime: clampString(data.deliveryDailyEndTime, 20) || undefined,
    stockLimit:
      typeof data.stockLimit === 'number' && data.stockLimit > 0 ? data.stockLimit : null,
    stockResetQty: typeof data.stockResetQty === 'number' ? data.stockResetQty : 0,
    bookedQty: typeof data.bookedQty === 'number' && data.bookedQty >= 0 ? data.bookedQty : 0,
  };
}

export function subscribeSupplierItemsForIds(
  supplierIds: string[],
  onUpdate: (itemsBySupplierId: Record<string, SupplierItemConfig[]>) => void
): Unsubscribe {
  const uniqueIds = Array.from(new Set(supplierIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    onUpdate({});
    return () => undefined;
  }

  const state: Record<string, SupplierItemConfig[]> = {};
  const unsubs = uniqueIds.map((supId) => {
    const path = `suppliers/${supId}/items`;
    return onSnapshot(
      query(collection(db, 'suppliers', supId, 'items'), where('supplierId', '==', supId)),
      (snapshot) => {
        state[supId] = snapshot.docs.map((d) =>
          mapSupplierItemConfigDoc(d.id, d.data() as Record<string, unknown>)
        );
        onUpdate({ ...state });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  });

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}

function serializeSupplierItemConfigFields(
  supplierId: string,
  cfg: SupplierItemConfig
): Record<string, unknown> {
  const itemId = sanitizeFirestoreId(cfg.itemId);
  const unitLabel = clampNonEmpty(cfg.unitLabel, 40, '1 kg');
  const unitShort = clampNonEmpty(cfg.unitShort, 20, 'kg');
  const unitType = clampNonEmpty(cfg.unitType || unitLabel, 40, unitLabel);

  const payload: Record<string, unknown> = {
    supplierId,
    itemId,
    itemName: clampNonEmpty(cfg.itemName, 100, 'Item'),
    price: Math.max(1, Number(cfg.price) || 100),
    unitType,
    unitLabel,
    unitShort,
    step: Number(cfg.step) > 0 ? Number(cfg.step) : 0.5,
    isActive: cfg.isActive !== false,
    scheduleMode: cfg.scheduleMode || 'always',
    deliveryEnabled: cfg.deliveryEnabled === true,
    deliveryShowTime: cfg.deliveryShowTime !== false,
    deliveryMode: cfg.deliveryMode || 'single',
    stockLimit:
      typeof cfg.stockLimit === 'number' && cfg.stockLimit > 0 ? cfg.stockLimit : null,
    stockResetQty: typeof cfg.stockResetQty === 'number' && cfg.stockResetQty >= 0 ? cfg.stockResetQty : 0,
    bookedQty: typeof cfg.bookedQty === 'number' && cfg.bookedQty >= 0 ? cfg.bookedQty : 0,
  };

  if (cfg.fromDateTime) payload.fromDateTime = clampString(cfg.fromDateTime, 40);
  if (cfg.endDateTime) payload.endDateTime = clampString(cfg.endDateTime, 40);
  if (cfg.dailyFromTime) payload.dailyFromTime = clampString(cfg.dailyFromTime, 20);
  if (cfg.dailyEndTime) payload.dailyEndTime = clampString(cfg.dailyEndTime, 20);
  if (cfg.deliveryDateTime) payload.deliveryDateTime = clampString(cfg.deliveryDateTime, 40);
  if (cfg.deliveryFromDateTime)
    payload.deliveryFromDateTime = clampString(cfg.deliveryFromDateTime, 40);
  if (cfg.deliveryEndDateTime)
    payload.deliveryEndDateTime = clampString(cfg.deliveryEndDateTime, 40);
  if (cfg.deliveryDailyFromTime)
    payload.deliveryDailyFromTime = clampString(cfg.deliveryDailyFromTime, 20);
  if (cfg.deliveryDailyEndTime)
    payload.deliveryDailyEndTime = clampString(cfg.deliveryDailyEndTime, 20);

  return payload;
}

export async function syncSupplierItemsRemote(
  supplierId: string,
  prevConfigs: SupplierItemConfig[],
  nextConfigs: SupplierItemConfig[]
): Promise<void> {
  const path = `suppliers/${supplierId}/items`;
  try {
    const batch = writeBatch(db);
    const prevById = new Map(prevConfigs.map((c) => [c.itemId, c]));
    const nextIds = new Set(nextConfigs.map((c) => c.itemId));

    for (const prev of prevConfigs) {
      if (!nextIds.has(prev.itemId)) {
        const docId = sanitizeFirestoreId(prev.itemId);
        batch.delete(doc(db, 'suppliers', supplierId, 'items', docId));
      }
    }

    for (const cfg of nextConfigs) {
      const docId = sanitizeFirestoreId(cfg.itemId);
      const ref = doc(db, 'suppliers', supplierId, 'items', docId);
      const serialized = serializeSupplierItemConfigFields(supplierId, cfg);
      if (!prevById.has(cfg.itemId)) {
        batch.set(ref, {
          ...serialized,
          bookedQty: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(ref, {
          ...serialized,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const primary = nextConfigs.find((c) => c.isActive !== false) || nextConfigs[0];
    if (primary) {
      const unitLabel = clampNonEmpty(primary.unitLabel, 40, '1 kg');
      batch.update(doc(db, 'suppliers', supplierId), {
        materialId: sanitizeFirestoreId(primary.itemId),
        materialName: clampNonEmpty(primary.itemName, 100, 'Item'),
        price: Math.max(1, Number(primary.price) || 100),
        unitType: clampNonEmpty(primary.unitType || unitLabel, 40, unitLabel),
        unitLabel,
        unitShort: clampNonEmpty(primary.unitShort, 20, 'kg'),
        step: Number(primary.step) > 0 ? Number(primary.step) : 0.5,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSupplierProfileRemote(
  supplierId: string,
  updates: {
    name?: string;
    phone: string;
    address: string;
    gpsLocation: string;
    requestId?: string;
  },
  resolvedPhoneForOrders: string,
  activeSupplierOrderIds: string[]
): Promise<void> {
  const path = `suppliers/${supplierId}`;
  try {
    const batch = writeBatch(db);
    const trimmedName = updates.name?.trim() || '';

    batch.update(doc(db, 'suppliers', supplierId), {
      ...(trimmedName ? { name: clampNonEmpty(trimmedName, 100, 'Supplier') } : {}),
      phone: clampString(updates.phone, 20),
      address: clampString(updates.address, 300),
      gpsLocation: clampString(updates.gpsLocation, 200),
      updatedAt: serverTimestamp(),
    });

    for (const orderId of activeSupplierOrderIds) {
      batch.update(doc(db, 'orders', orderId), {
        ...(trimmedName ? { supplierName: clampNonEmpty(trimmedName, 100, 'Supplier') } : {}),
        supplierPhone: clampString(resolvedPhoneForOrders, 20),
        supplierAddress: clampString(updates.address, 300),
        ...(updates.gpsLocation
          ? { supplierGps: clampString(updates.gpsLocation, 200) }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    if (trimmedName && updates.requestId) {
      try {
        await updateDoc(doc(db, 'supplierRequests', updates.requestId), {
          supplierName: clampNonEmpty(trimmedName, 100, 'Supplier'),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Request document may have been deleted; supplier record is already updated
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setSupplierActiveRemote(
  supplierId: string,
  isActive: boolean
): Promise<void> {
  const path = `suppliers/${supplierId}`;
  try {
    await updateDoc(doc(db, 'suppliers', supplierId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupplierAndItemsRemote(
  supplier: Supplier,
  markRequestCancelled: boolean
): Promise<void> {
  const path = `suppliers/${supplier.id}`;
  try {
    const itemsSnap = await getDocs(
      query(
        collection(db, 'suppliers', supplier.id, 'items'),
        where('supplierId', '==', supplier.id)
      )
    );
    const batch = writeBatch(db);
    for (const d of itemsSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'suppliers', supplier.id));
    if (markRequestCancelled && supplier.requestId) {
      batch.update(doc(db, 'supplierRequests', supplier.requestId), {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapOrderDoc(id: string, data: Record<string, unknown>): {
  order: OrderItem;
  ts: number;
} {
  const ts =
    typeof (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
      ? (data.createdAt as { toMillis: () => number }).toMillis()
      : 0;
  const order: OrderItem = {
    id: clampNonEmpty(data.id || id, 128, id),
    orderNumber: clampNonEmpty(data.orderNumber, 40, 'ORD-000000'),
    customerUid: clampString(data.customerUid, 128),
    supplierId: clampNonEmpty(data.supplierId, 128, ''),
    supplierOwnerUid: clampString(data.supplierOwnerUid, 128),
    subjectId: clampNonEmpty(data.subjectId, 128, ''),
    subjectName: clampNonEmpty(data.subjectName, 100, ''),
    unitLabel: clampNonEmpty(data.unitLabel, 40, '1 kg'),
    unitShort: clampNonEmpty(data.unitShort, 20, 'kg'),
    unitPrice: typeof data.unitPrice === 'number' ? data.unitPrice : 0,
    quantity: typeof data.quantity === 'number' ? data.quantity : 1,
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    discount: typeof data.discount === 'number' ? data.discount : 0,
    totalAmount: typeof data.totalAmount === 'number' ? data.totalAmount : 0,
    promoCode: clampString(data.promoCode, 40) || undefined,
    orderLocation: clampString(data.orderLocation, 200),
    customerName: clampString(data.customerName, 100) || undefined,
    customerPhone: clampString(data.customerPhone, 20) || undefined,
    customerAddress: clampString(data.customerAddress, 300) || undefined,
    secretKey: clampString(data.secretKey, 16) || undefined,
    supplierName: clampString(data.supplierName, 100),
    supplierPhone: clampString(data.supplierPhone, 20),
    supplierAddress: clampString(data.supplierAddress, 300),
    supplierVillage: clampString(data.supplierVillage, 200),
    supplierGps: clampString(data.supplierGps, 200) || undefined,
    placedAt: clampString(data.placedAt, 60),
    deliveryDateTimeText: clampString(data.deliveryDateTimeText, 160) || undefined,
    status:
      data.status === 'Accepted' ||
      data.status === 'Ready' ||
      data.status === 'Delivered' ||
      data.status === 'Cancelled'
        ? data.status
        : 'Active',
    cancelledFrom:
      data.cancelledFrom === 'Active' ||
      data.cancelledFrom === 'Accepted' ||
      data.cancelledFrom === 'Ready'
        ? data.cancelledFrom
        : undefined,
    hiddenForCustomer: data.hiddenForCustomer === true,
    hiddenForSupplier: data.hiddenForSupplier === true,
  };
  return { order, ts };
}

export function subscribeOrders(
  user: User,
  isAdmin: boolean,
  onUpdate: (orders: OrderItem[]) => void
): Unsubscribe {
  const path = 'orders';

  if (isAdmin) {
    return onSnapshot(
      query(collection(db, 'orders')),
      (snapshot) => {
        const mapped = snapshot.docs.map((d) =>
          mapOrderDoc(d.id, d.data() as Record<string, unknown>)
        );
        mapped.sort((a, b) => b.ts - a.ts);
        onUpdate(mapped.map((m) => m.order));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }

  let customerMap = new Map<string, { order: OrderItem; ts: number }>();
  let supplierMap = new Map<string, { order: OrderItem; ts: number }>();
  let customerLoaded = false;
  let supplierLoaded = false;

  const emitMerged = () => {
    if (!customerLoaded || !supplierLoaded) return;
    const merged = new Map<string, { order: OrderItem; ts: number }>(customerMap);
    supplierMap.forEach((entry, id) => {
      merged.set(id, entry);
    });
    const list = Array.from(merged.values());
    list.sort((a, b) => b.ts - a.ts);
    onUpdate(list.map((m) => m.order));
  };

  const unsubCustomer = onSnapshot(
    query(collection(db, 'orders'), where('customerUid', '==', user.uid)),
    (snapshot) => {
      customerLoaded = true;
      customerMap = new Map(
        snapshot.docs.map((d) => [d.id, mapOrderDoc(d.id, d.data() as Record<string, unknown>)])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  const unsubSupplier = onSnapshot(
    query(collection(db, 'orders'), where('supplierOwnerUid', '==', user.uid)),
    (snapshot) => {
      supplierLoaded = true;
      supplierMap = new Map(
        snapshot.docs.map((d) => [d.id, mapOrderDoc(d.id, d.data() as Record<string, unknown>)])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubCustomer();
    unsubSupplier();
  };
}

export async function createOrderWithStockRemote(
  user: User,
  order: OrderItem,
  supplierItemDocId: string,
  baseQty: number
): Promise<void> {
  if (!user.emailVerified) return;
  const orderId = sanitizeFirestoreId(order.id);
  const path = `orders/${orderId}`;
  const itemDocId = sanitizeFirestoreId(supplierItemDocId);

  try {
    await runTransaction(db, async (tx) => {
      const supplierRef = doc(db, 'suppliers', order.supplierId);
      const supplierSnap = await tx.get(supplierRef);
      if (!supplierSnap.exists()) {
        throw new Error('This supplier is no longer available.');
      }
      const supplierData = supplierSnap.data();
      if (supplierData.isActive === false) {
        throw new Error('This supplier is currently unavailable.');
      }
      const supplierOwnerUid = clampNonEmpty(supplierData.ownerUid, 128, '');
      if (!supplierOwnerUid) {
        throw new Error('Supplier account owner missing.');
      }

      const itemRef = doc(db, 'suppliers', order.supplierId, 'items', itemDocId);
      const itemSnap = await tx.get(itemRef);
      if (itemSnap.exists()) {
        const itemData = itemSnap.data();
        const currentBooked =
          typeof itemData.bookedQty === 'number' && itemData.bookedQty >= 0
            ? itemData.bookedQty
            : 0;
        const limit =
          typeof itemData.stockLimit === 'number' && itemData.stockLimit > 0
            ? itemData.stockLimit
            : 0;
        const nextBooked = Number((currentBooked + baseQty).toFixed(2));
        if (limit > 0 && nextBooked > limit) {
          const remaining = Math.max(0, Number((limit - currentBooked).toFixed(2)));
          throw new Error(
            `Only ${remaining} ${order.unitShort} ${order.subjectName} is available.`
          );
        }
        tx.update(itemRef, {
          bookedQty: nextBooked,
          updatedAt: serverTimestamp(),
        });
      }

      const orderPayload: Record<string, unknown> = {
        id: orderId,
        orderNumber: clampNonEmpty(order.orderNumber, 40, 'ORD-000000'),
        customerUid: user.uid,
        supplierId: clampNonEmpty(order.supplierId, 128, ''),
        supplierOwnerUid,
        subjectId: clampNonEmpty(order.subjectId, 128, ''),
        subjectName: clampNonEmpty(order.subjectName, 100, 'Item'),
        unitLabel: clampNonEmpty(order.unitLabel, 40, '1 kg'),
        unitShort: clampNonEmpty(order.unitShort, 20, 'kg'),
        unitPrice: Math.max(1, Number(order.unitPrice) || 1),
        quantity: Math.max(0.1, Number(order.quantity) || 1),
        subtotal: Math.max(0, Number(order.subtotal) || 0),
        discount: Math.max(0, Number(order.discount) || 0),
        totalAmount: Math.max(0, Number(order.totalAmount) || 0),
        orderLocation: clampNonEmpty(order.orderLocation, 200, 'Village'),
        supplierName: clampNonEmpty(order.supplierName, 100, 'Supplier'),
        supplierPhone: clampString(order.supplierPhone, 20),
        supplierAddress: clampString(order.supplierAddress, 300),
        supplierVillage: clampString(order.supplierVillage, 200),
        placedAt: clampNonEmpty(order.placedAt, 60, new Date().toISOString()),
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (order.customerName) orderPayload.customerName = clampString(order.customerName, 100);
      if (order.customerPhone) orderPayload.customerPhone = clampString(order.customerPhone, 20);
      if (order.customerAddress)
        orderPayload.customerAddress = clampString(order.customerAddress, 300);
      if (order.supplierGps) orderPayload.supplierGps = clampString(order.supplierGps, 200);
      if (order.deliveryDateTimeText)
        orderPayload.deliveryDateTimeText = clampString(order.deliveryDateTimeText, 160);

      tx.set(doc(db, 'orders', orderId), orderPayload);
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('available')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelOrderWithStockRemote(
  order: OrderItem,
  supplierItemDocId: string,
  baseQty: number
): Promise<void> {
  const path = `orders/${order.id}`;
  const itemDocId = sanitizeFirestoreId(supplierItemDocId);

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) return;
      if (orderSnap.data().status !== 'Active') return;

      const itemRef = doc(db, 'suppliers', order.supplierId, 'items', itemDocId);
      const itemSnap = await tx.get(itemRef);
      if (itemSnap.exists()) {
        const currentBooked =
          typeof itemSnap.data().bookedQty === 'number' ? itemSnap.data().bookedQty : 0;
        const nextBooked = Math.max(0, Number((currentBooked - baseQty).toFixed(2)));
        tx.update(itemRef, {
          bookedQty: nextBooked,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acceptOrderRemote(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrderReadyRemote(
  orderId: string,
  secretKey: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Ready',
      secretKey: clampNonEmpty(secretKey, 16, '1234'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrderDeliveredRemote(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Delivered',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrHideCustomerOrderRemote(order: OrderItem): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    if (order.status === 'Cancelled' || order.hiddenForSupplier) {
      await deleteDoc(doc(db, 'orders', order.id));
    } else {
      await updateDoc(doc(db, 'orders', order.id), {
        hiddenForCustomer: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOrHideSupplierOrderRemote(order: OrderItem): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    if (order.hiddenForCustomer) {
      await deleteDoc(doc(db, 'orders', order.id));
    } else {
      await updateDoc(doc(db, 'orders', order.id), {
        hiddenForSupplier: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cancelOrderBySupplierRemote(
  order: OrderItem,
  supplierItemDocId: string,
  baseQty: number
): Promise<void> {
  const path = `orders/${order.id}`;
  const itemDocId = sanitizeFirestoreId(supplierItemDocId);

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) return;
      const currentStatus = orderSnap.data().status;
      if (
        currentStatus !== 'Active' &&
        currentStatus !== 'Accepted' &&
        currentStatus !== 'Ready'
      ) {
        return;
      }

      const itemRef = doc(db, 'suppliers', order.supplierId, 'items', itemDocId);
      const itemSnap = await tx.get(itemRef);
      if (itemSnap.exists()) {
        const currentBooked =
          typeof itemSnap.data().bookedQty === 'number' ? itemSnap.data().bookedQty : 0;
        const nextBooked = Math.max(0, Number((currentBooked - baseQty).toFixed(2)));
        tx.update(itemRef, {
          bookedQty: nextBooked,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: 'Cancelled',
        cancelledFrom: currentStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapAdminPostDoc(
  id: string,
  data: Record<string, unknown>
): { post: AdminPost; ts: number } {
  const ts =
    typeof (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
      ? (data.createdAt as { toMillis: () => number }).toMillis()
      : 0;
  const rawType = data.postType;
  const postType: AdminPostType =
    rawType === 'announcement' || rawType === 'home' ? rawType : 'update';
  const targetLocationKeys = Array.isArray(data.targetLocationKeys)
    ? data.targetLocationKeys.filter((k): k is string => typeof k === 'string')
    : [];

  return {
    ts,
    post: {
      id: clampNonEmpty(data.id || id, 128, id),
      postType,
      title: clampString(data.title, 150),
      textContent: clampString(data.textContent, 3000) || undefined,
      imageUrl: clampString(data.imageUrl, 350000) || undefined,
      imageFit: data.imageFit === 'contain' ? 'contain' : 'cover',
      imageAspect:
        data.imageAspect === '16:9' ||
        data.imageAspect === '4:3' ||
        data.imageAspect === '1:1'
          ? data.imageAspect
          : 'auto',
      imagePosition:
        data.imagePosition === 'top' ||
        data.imagePosition === 'bottom' ||
        data.imagePosition === 'left' ||
        data.imagePosition === 'right'
          ? data.imagePosition
          : 'center',
      imageZoom:
        typeof data.imageZoom === 'number' && data.imageZoom >= 1 && data.imageZoom <= 2
          ? data.imageZoom
          : 1,
      isActive: data.isActive !== false,
      allLocations: data.allLocations === true,
      targetLocationKeys,
      createdAtLabel: clampNonEmpty(data.createdAtLabel, 60, ''),
      createdByUid: clampString(data.createdByUid, 128) || undefined,
      supplierId: clampString(data.supplierId, 128) || undefined,
      authorName: clampString(data.authorName, 100) || undefined,
    },
  };
}

export function subscribeAdminPosts(
  user: User,
  isAdmin: boolean,
  onUpdate: (posts: AdminPost[]) => void
): Unsubscribe {
  const path = 'adminPosts';
  if (!user.emailVerified) {
    onUpdate([]);
    return () => undefined;
  }

  if (isAdmin) {
    return onSnapshot(
      query(collection(db, 'adminPosts')),
      (snapshot) => {
        const mapped = snapshot.docs.map((d) =>
          mapAdminPostDoc(d.id, d.data() as Record<string, unknown>)
        );
        mapped.sort((a, b) => b.ts - a.ts);
        onUpdate(mapped.map((m) => m.post));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }

  let activeMap = new Map<string, { post: AdminPost; ts: number }>();
  let ownMap = new Map<string, { post: AdminPost; ts: number }>();

  const emitMerged = () => {
    const merged = new Map<string, { post: AdminPost; ts: number }>(activeMap);
    ownMap.forEach((entry, id) => {
      merged.set(id, entry);
    });
    const list = Array.from(merged.values());
    list.sort((a, b) => b.ts - a.ts);
    onUpdate(list.map((m) => m.post));
  };

  const unsubActive = onSnapshot(
    query(collection(db, 'adminPosts'), where('isActive', '==', true)),
    (snapshot) => {
      activeMap = new Map(
        snapshot.docs.map((d) => [d.id, mapAdminPostDoc(d.id, d.data() as Record<string, unknown>)])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  const unsubOwn = onSnapshot(
    query(collection(db, 'adminPosts'), where('createdByUid', '==', user.uid)),
    (snapshot) => {
      ownMap = new Map(
        snapshot.docs.map((d) => [d.id, mapAdminPostDoc(d.id, d.data() as Record<string, unknown>)])
      );
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubActive();
    unsubOwn();
  };
}

export async function createAdminPostRemote(user: User, post: AdminPost): Promise<void> {
  if (!user.emailVerified) return;
  const isAdmin = isAdminFirebaseUser(user);
  if (!isAdmin && (post.postType !== 'update' || !post.supplierId)) {
    return;
  }
  const postId = sanitizeFirestoreId(post.id);
  const path = `adminPosts/${postId}`;

  try {
    const payload: Record<string, unknown> = {
      id: postId,
      postType: post.postType,
      title: clampString(post.title, 150),
      isActive: post.isActive !== false,
      allLocations: isAdmin ? post.allLocations === true : false,
      targetLocationKeys: post.targetLocationKeys.slice(0, 100),
      createdAtLabel: clampNonEmpty(post.createdAtLabel, 60, new Date().toISOString()),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (post.textContent?.trim()) {
      payload.textContent = clampString(post.textContent.trim(), 3000);
    }
    if (post.imageUrl?.trim()) {
      payload.imageUrl = clampString(post.imageUrl.trim(), 350000);
      if (post.imageFit) payload.imageFit = post.imageFit;
      if (post.imageAspect) payload.imageAspect = post.imageAspect;
      if (post.imagePosition) payload.imagePosition = post.imagePosition;
      if (typeof post.imageZoom === 'number') {
        payload.imageZoom = Math.min(2, Math.max(1, post.imageZoom));
      }
    }
    if (post.createdByUid || !isAdmin) {
      payload.createdByUid = sanitizeFirestoreId(post.createdByUid || user.uid);
    }
    if (post.supplierId) {
      payload.supplierId = sanitizeFirestoreId(post.supplierId);
    }
    if (post.authorName?.trim()) {
      payload.authorName = clampString(post.authorName, 100);
    }
    await setDoc(doc(db, 'adminPosts', postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminPostRemote(
  user: User,
  postId: string,
  updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
): Promise<void> {
  if (!user.emailVerified) return;
  const isAdmin = isAdminFirebaseUser(user);
  const path = `adminPosts/${postId}`;

  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.postType !== undefined) {
      payload.postType = isAdmin ? updates.postType : 'update';
    }
    if (updates.title !== undefined) payload.title = clampString(updates.title, 150);
    if (updates.textContent !== undefined)
      payload.textContent = clampString(updates.textContent.trim(), 3000);
    if (updates.imageUrl !== undefined)
      payload.imageUrl = clampString(updates.imageUrl.trim(), 350000);
    if (updates.imageFit !== undefined) payload.imageFit = updates.imageFit;
    if (updates.imageAspect !== undefined) payload.imageAspect = updates.imageAspect;
    if (updates.imagePosition !== undefined) payload.imagePosition = updates.imagePosition;
    if (updates.imageZoom !== undefined)
      payload.imageZoom = Math.min(2, Math.max(1, updates.imageZoom));
    if (updates.isActive !== undefined) payload.isActive = updates.isActive;
    if (updates.allLocations !== undefined) {
      payload.allLocations = isAdmin ? updates.allLocations : false;
    }
    if (updates.targetLocationKeys !== undefined)
      payload.targetLocationKeys = updates.targetLocationKeys.slice(0, 100);

    await updateDoc(doc(db, 'adminPosts', postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminPostRemote(user: User, postId: string): Promise<void> {
  if (!user.emailVerified) return;
  const path = `adminPosts/${postId}`;
  try {
    await deleteDoc(doc(db, 'adminPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


