import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Bell, ClipboardList, Home, Store, User } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import {
  CustomerAnnouncementPosts,
  CustomerHomePosts,
} from './components/CustomerPostsBanner';
import { LocationSelectorButton } from './components/LocationSelectorButton';
import { LoginPage } from './components/LoginPage';
import { MyOrders } from './components/MyOrders';
import { NotificationToasts } from './components/NotificationToasts';
import {
  isProfileSetupComplete,
  OnboardingProfilePage,
} from './components/OnboardingProfilePage';
import { OrderMaker } from './components/OrderMaker';
import { ProfileTab } from './components/ProfileTab';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SupplierTab, SupplierViewTab } from './components/SupplierTab';
import { UpdatesTab } from './components/UpdatesTab';
import {
  INITIAL_LOCATIONS,
  makeLocationKey,
  mergeLocationTrees,
  parseLocationKey,
} from './data/locations';
import { DEFAULT_SUPPLY_ITEMS } from './data/subjects';
import {
  acceptOrderRemote,
  acceptSupplierRequestRemote,
  auth,
  cancelOrderBySupplierRemote,
  cancelOrderWithStockRemote,
  createAdminPostRemote,
  createOrderWithStockRemote,
  createSupplierRequestRemote,
  createSupplyItemRemote,
  deleteAdminPostRemote,
  deleteOrHideCustomerOrderRemote,
  deleteOrHideSupplierOrderRemote,
  deleteSupplierAndItemsRemote,
  deleteSupplyItemRemote,
  isAdminFirebaseUser,
  loadUserPrivateProfile,
  markOrderDeliveredRemote,
  markOrderReadyRemote,
  rejectSupplierRequestRemote,
  sanitizeFirestoreId,
  saveLocationsConfig,
  saveUserPrivateProfile,
  seedDefaultSupplyItemsIfEmpty,
  setSupplierActiveRemote,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  subscribeAdminPosts,
  subscribeLocationsConfig,
  subscribeOrders,
  subscribeSupplierItemsForIds,
  subscribeSupplierRequests,
  subscribeSuppliers,
  subscribeSupplyItems,
  syncSupplierItemsRemote,
  updateAdminPostRemote,
  updateSupplierProfileRemote,
  updateSupplyItemRemote,
} from './firebase';
import {
  AdminPost,
  CustomerProfile,
  LocationTree,
  OrderItem,
  OrderStatus,
  Supplier,
  SupplierItemConfig,
  SupplierRequest,
  SupplyItem,
} from './types';
import {
  AppToastNotification,
  bindNotificationAudioUnlock,
  playNotificationSound,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from './utils/notifications';
import { doesPostMatchCustomerLocation } from './utils/posts';
import { getQuantityInBaseUnits, getSupplierItems } from './utils/suppliers';

type ActiveTab = 'order' | 'my-orders' | 'updates' | 'supplier' | 'profile' | 'admin';

const PROFILE_STORAGE_KEY = 'dp_profile_v1';
const SEEN_ORDERS_STORAGE_PREFIX = 'dp_seen_order_states_v1';
const SEEN_UPDATES_STORAGE_PREFIX = 'dp_seen_update_ids_v1';
const LEGACY_STORAGE_KEYS = [
  'dp_orders_v1',
  'dp_locations_v1',
  'dp_activated_villages_v1',
  'dp_profile_v1',
  'dp_items_v1',
  'dp_supplier_requests_v1',
  'dp_suppliers_v1',
];

const DEFAULT_PROFILE: CustomerProfile = {
  name: '',
  phone: '',
  address: '',
  state: '',
  district: '',
  mandal: '',
  village: '',
};

function generateOrderNumber(): string {
  const chars = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ORD-${suffix}`;
}

function formatOrderDateTime(date: Date): string {
  const day = date.toLocaleString('en-GB', { day: '2-digit' });
  const month = date.toLocaleString('en-GB', { month: 'short' });
  const year = date.getFullYear();
  const time = date
    .toLocaleString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .toLowerCase();
  return `${day} ${month} ${year}, ${time}`;
}

function applyCustomLocationKeys(base: LocationTree, customKeys: string[]): LocationTree {
  const customTree: LocationTree = {};
  for (const key of customKeys) {
    const parsed = parseLocationKey(key);
    if (!parsed) continue;
    if (!customTree[parsed.state]) customTree[parsed.state] = {};
    if (!customTree[parsed.state][parsed.district]) {
      customTree[parsed.state][parsed.district] = {};
    }
    const existing = customTree[parsed.state][parsed.district][parsed.mandal] || [];
    if (!existing.includes(parsed.village)) {
      customTree[parsed.state][parsed.district][parsed.mandal] = [...existing, parsed.village];
    }
  }
  return mergeLocationTrees(base, customTree);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('order');
  const [supplierSubTab, setSupplierSubTab] = useState<SupplierViewTab>('home');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [customLocationKeys, setCustomLocationKeys] = useState<string[]>([]);
  const [localLocations, setLocalLocations] = useState<LocationTree>(INITIAL_LOCATIONS);
  const [activatedKeys, setActivatedKeys] = useState<string[]>([]);
  const [profile, setProfile] = useState<CustomerProfile>(DEFAULT_PROFILE);
  const [items, setItems] = useState<SupplyItem[]>([]);
  const [supplierRequests, setSupplierRequests] = useState<SupplierRequest[]>([]);
  const [rawSuppliers, setRawSuppliers] = useState<Supplier[]>([]);
  const [adminPosts, setAdminPosts] = useState<AdminPost[]>([]);
  const [supplierItemsMap, setSupplierItemsMap] = useState<Record<string, SupplierItemConfig[]>>(
    {}
  );
  const [toasts, setToasts] = useState<AppToastNotification[]>([]);
  const [seenOrderStates, setSeenOrderStates] = useState<Record<string, OrderStatus>>({});
  const [seenUpdateIds, setSeenUpdateIds] = useState<string[]>([]);
  const [seenLoadedForUid, setSeenLoadedForUid] = useState<string | null>(null);

  const hasSeededItemsRef = useRef(false);
  const latestSupplierItemsRef = useRef<Record<string, SupplierItemConfig[]>>({});
  const ordersInitializedRef = useRef(false);
  const prevOrdersByIdRef = useRef<Map<string, OrderItem>>(new Map());
  const mySupplierIdSetRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    latestSupplierItemsRef.current = supplierItemsMap;
  }, [supplierItemsMap]);

  useEffect(() => bindNotificationAudioUnlock(), []);

  const dismissToast = (toastId: string) => {
    const timer = toastTimersRef.current[toastId];
    if (timer) {
      window.clearTimeout(timer);
      delete toastTimersRef.current[toastId];
    }
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  };

  const pushToastNotification = (
    draft: Omit<AppToastNotification, 'id' | 'createdAt'>,
    onBrowserClick?: () => void
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextToast: AppToastNotification = {
      ...draft,
      id,
      createdAt: Date.now(),
    };
    setToasts((prev) => [nextToast, ...prev].slice(0, 4));
    playNotificationSound(draft.kind);
    void showBrowserNotification(
      draft.title,
      draft.message,
      `${draft.kind}-${draft.orderId || id}`,
      onBrowserClick
    );
    const timer = window.setTimeout(() => {
      dismissToast(id);
    }, 8000);
    toastTimersRef.current[id] = timer;
  };

  useEffect(() => {
    return () => {
      Object.values(toastTimersRef.current).forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current = {};
    };
  }, []);

  // Clear legacy shared localStorage permissions/data so each Google account uses Firestore RBAC
  useEffect(() => {
    try {
      for (const key of LEGACY_STORAGE_KEYS) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage cleanup errors
    }
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    if (!authUser || !profileReady) return;
    try {
      localStorage.setItem(`${PROFILE_STORAGE_KEY}_${authUser.uid}`, JSON.stringify(profile));
    } catch {
      // Ignore
    }
  }, [profile, authUser, profileReady]);

  // Firebase Auth & Private Profile Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(DEFAULT_PROFILE);
        setOrders([]);
        setActivatedKeys([]);
        setCustomLocationKeys([]);
        setLocalLocations(INITIAL_LOCATIONS);
        setItems([]);
        setSupplierRequests([]);
        setRawSuppliers([]);
        setAdminPosts([]);
        setSupplierItemsMap({});
        hasSeededItemsRef.current = false;
        setProfileReady(true);
        setActiveTab('order');
        return;
      }

      if (!isAdminFirebaseUser(user)) {
        setActiveTab((prev) => (prev === 'admin' ? 'order' : prev));
      }

      setProfileReady(false);

      let localForUser: CustomerProfile = {
        ...DEFAULT_PROFILE,
        name: user.displayName || '',
      };
      try {
        const savedUserProfile = localStorage.getItem(`${PROFILE_STORAGE_KEY}_${user.uid}`);
        if (savedUserProfile) {
          localForUser = {
            ...DEFAULT_PROFILE,
            ...(JSON.parse(savedUserProfile) as Partial<CustomerProfile>),
          };
        }
      } catch {
        // Ignore storage read errors
      }

      setProfile(localForUser);

      if (user.emailVerified) {
        try {
          const remote = await loadUserPrivateProfile(user.uid);
          if (remote) {
            setProfile({
              ...localForUser,
              name: remote.name || localForUser.name || user.displayName || '',
              phone: remote.phone || localForUser.phone,
              address: remote.address || localForUser.address,
              state: remote.state || localForUser.state,
              district: remote.district || localForUser.district,
              mandal: remote.mandal || localForUser.mandal,
              village: remote.village || localForUser.village,
            });
          }
        } catch (err) {
          console.error('Failed to load remote profile:', err);
        }
      }

      setProfileReady(true);
    });

    return () => unsubscribe();
  }, []);

  const isAdminUser = isAdminFirebaseUser(authUser);

  // Load per-user seen tracking for My Orders & Updates badges
  useEffect(() => {
    if (!authUser) {
      setSeenOrderStates({});
      setSeenUpdateIds([]);
      setSeenLoadedForUid(null);
      return;
    }

    try {
      const rawOrders = localStorage.getItem(`${SEEN_ORDERS_STORAGE_PREFIX}_${authUser.uid}`);
      if (rawOrders) {
        const parsed = JSON.parse(rawOrders) as Record<string, OrderStatus>;
        setSeenOrderStates(parsed && typeof parsed === 'object' ? parsed : {});
      } else {
        setSeenOrderStates({});
      }
    } catch {
      setSeenOrderStates({});
    }

    try {
      const rawUpdates = localStorage.getItem(`${SEEN_UPDATES_STORAGE_PREFIX}_${authUser.uid}`);
      if (rawUpdates) {
        const parsed = JSON.parse(rawUpdates) as unknown;
        setSeenUpdateIds(
          Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === 'string')
            : []
        );
      } else {
        setSeenUpdateIds([]);
      }
    } catch {
      setSeenUpdateIds([]);
    }

    setSeenLoadedForUid(authUser.uid);
  }, [authUser?.uid]);

  // Real-time Firestore subscriptions scoped to verified user role
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;

    ordersInitializedRef.current = false;
    prevOrdersByIdRef.current = new Map();

    const unsubLocations = subscribeLocationsConfig(({ activatedKeys: nextActivated, customKeys }) => {
      setActivatedKeys(nextActivated);
      setCustomLocationKeys(customKeys);
      setLocalLocations(applyCustomLocationKeys(INITIAL_LOCATIONS, customKeys));
    });

    const unsubItems = subscribeSupplyItems(authUser, isAdminUser, (remoteItems, isEmptySnap) => {
      if (isAdminUser && isEmptySnap && !hasSeededItemsRef.current) {
        hasSeededItemsRef.current = true;
        void seedDefaultSupplyItemsIfEmpty(authUser, DEFAULT_SUPPLY_ITEMS).catch((err) => {
          console.error('Failed to seed default supply items:', err);
        });
        return;
      }
      setItems(remoteItems);
    });

    const unsubRequests = subscribeSupplierRequests(authUser, isAdminUser, (reqs) => {
      setSupplierRequests(reqs);
    });

    const unsubSuppliers = subscribeSuppliers(authUser, isAdminUser, (sups) => {
      setRawSuppliers(sups);
    });

    const unsubOrders = subscribeOrders(authUser, isAdminUser, (ords) => {
      if (!ordersInitializedRef.current) {
        prevOrdersByIdRef.current = new Map(ords.map((o) => [o.id, o]));
        ordersInitializedRef.current = true;
        setOrders(ords);
        return;
      }

      const prevMap = prevOrdersByIdRef.current;

      for (const order of ords) {
        const prev = prevMap.get(order.id);
        const isMySupplierOrder =
          !order.hiddenForSupplier &&
          (order.supplierOwnerUid === authUser.uid ||
            mySupplierIdSetRef.current.has(order.supplierId));

        if (!prev && isMySupplierOrder && order.status === 'Active') {
          const qtyText = Number.isInteger(order.quantity)
            ? order.quantity.toString()
            : order.quantity.toFixed(1);
          pushToastNotification(
            {
              kind: 'supplier-new-order',
              title: 'New Customer Order',
              message: `${order.customerName?.trim() || 'Customer'} ordered ${qtyText} × ${order.unitLabel} ${order.subjectName} (${order.orderNumber}).`,
              orderId: order.id,
            },
            () => {
              setSupplierSubTab('customer-orders');
              setActiveTab('supplier');
            }
          );
        }

        const isMyCustomerOrder =
          (!order.customerUid || order.customerUid === authUser.uid) && !order.hiddenForCustomer;

        if (isMyCustomerOrder && prev && prev.status !== order.status) {
          if (order.status === 'Accepted') {
            pushToastNotification(
              {
                kind: 'customer-received',
                title: 'Order Received',
                message: `${order.supplierName || 'Supplier'} received your order for ${order.subjectName} (${order.orderNumber}).`,
                orderId: order.id,
              },
              () => {
                setActiveTab('my-orders');
              }
            );
          } else if (order.status === 'Ready') {
            pushToastNotification(
              {
                kind: 'customer-ready',
                title: 'Order Ready',
                message: `${order.supplierName || 'Supplier'} marked your ${order.subjectName} (${order.orderNumber}) order as ready!`,
                orderId: order.id,
                secretKey: order.secretKey,
              },
              () => {
                setActiveTab('my-orders');
              }
            );
          }
        }
      }

      prevOrdersByIdRef.current = new Map(ords.map((o) => [o.id, o]));
      setOrders(ords);
    });

    const unsubPosts = subscribeAdminPosts(authUser, isAdminUser, (postsList) => {
      setAdminPosts(postsList);
    });

    return () => {
      unsubLocations();
      unsubItems();
      unsubRequests();
      unsubSuppliers();
      unsubOrders();
      unsubPosts();
    };
  }, [authUser, isAdminUser]);

  const rawSupplierIdsKey = useMemo(
    () =>
      rawSuppliers
        .map((s) => s.id)
        .sort()
        .join('|'),
    [rawSuppliers]
  );

  // Subscribe to per-supplier item configs in `/suppliers/{supplierId}/items`
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    const ids = rawSupplierIdsKey ? rawSupplierIdsKey.split('|') : [];
    const unsub = subscribeSupplierItemsForIds(ids, (map) => {
      setSupplierItemsMap(map);
    });
    return () => unsub();
  }, [authUser, rawSupplierIdsKey]);

  const suppliers: Supplier[] = useMemo(
    () =>
      rawSuppliers.map((sup) => ({
        ...sup,
        suppliedItems: supplierItemsMap[sup.id] ?? sup.suppliedItems,
      })),
    [rawSuppliers, supplierItemsMap]
  );

  // Strict per-Google-account isolation: ONLY suppliers whose ownerUid === authUser.uid
  const mySuppliers = useMemo(
    () => (authUser ? suppliers.filter((s) => s.ownerUid === authUser.uid) : []),
    [suppliers, authUser]
  );
  const canUseSupplierView = mySuppliers.length > 0;

  const mySupplierRequests = useMemo(
    () => (authUser ? supplierRequests.filter((r) => r.ownerUid === authUser.uid) : []),
    [supplierRequests, authUser]
  );

  useEffect(() => {
    if (!canUseSupplierView && activeTab === 'supplier') {
      setActiveTab('order');
    }
  }, [canUseSupplierView, activeTab]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthSigningIn(true);
    try {
      await signInWithGoogleAccount();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User dismissed the popup intentionally
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Please allow popups to sign in with Google.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setAuthSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthError('');
    try {
      await signOutGoogleAccount();
      setActiveTab('order');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  // Orders handlers (Firestore transactional & role-checked)
  const handlePlaceOrder = async (
    draft: Omit<OrderItem, 'id' | 'orderNumber' | 'placedAt' | 'status'>
  ) => {
    if (!authUser) return;
    const now = new Date();
    const newOrder: OrderItem = {
      ...draft,
      id: sanitizeFirestoreId(`ord-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`),
      orderNumber: generateOrderNumber(),
      customerUid: authUser.uid,
      placedAt: formatOrderDateTime(now),
      status: 'Active',
    };

    requestBrowserNotificationPermission();
    const baseQty = getQuantityInBaseUnits(draft.quantity, draft.unitLabel, draft.unitShort);
    await createOrderWithStockRemote(authUser, newOrder, draft.subjectId, baseQty);
    setActiveTab('my-orders');
  };

  const handleCancelOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target || target.status !== 'Active') return;
    const baseQty = getQuantityInBaseUnits(target.quantity, target.unitLabel, target.unitShort);
    void cancelOrderWithStockRemote(target, target.subjectId, baseQty).catch((err) => {
      console.error('Failed to cancel order:', err);
    });
  };

  const handleAcceptOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target || target.status !== 'Active') return;
    void acceptOrderRemote(id).catch((err) => {
      console.error('Failed to accept order:', err);
    });
  };

  const handleMarkOrderReady = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target || target.status !== 'Accepted') return;
    const generatedKey = target.secretKey || String(Math.floor(1000 + Math.random() * 9000));
    void markOrderReadyRemote(id, generatedKey).catch((err) => {
      console.error('Failed to mark order ready:', err);
    });
  };

  const handleMarkOrderDelivered = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target || target.status !== 'Ready') return;
    void markOrderDeliveredRemote(id).catch((err) => {
      console.error('Failed to mark order delivered:', err);
    });
  };

  const handleDeleteCustomerOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target) return;
    void deleteOrHideCustomerOrderRemote(target).catch((err) => {
      console.error('Failed to remove customer order:', err);
    });
  };

  const handleDeleteSupplierOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (!target) return;
    void deleteOrHideSupplierOrderRemote(target).catch((err) => {
      console.error('Failed to remove supplier order:', err);
    });
  };

  const handleCancelOrderBySupplier = (id: string) => {
    const target = orders.find((o) => o.id === id);
    if (
      !target ||
      (target.status !== 'Active' && target.status !== 'Accepted' && target.status !== 'Ready')
    ) {
      return;
    }
    const baseQty = getQuantityInBaseUnits(target.quantity, target.unitLabel, target.unitShort);
    void cancelOrderBySupplierRemote(target, target.subjectId, baseQty).catch((err) => {
      console.error('Failed to cancel order by supplier:', err);
    });
  };

  const syncLocationsWithFirestore = (nextActivated: string[], nextCustom: string[]) => {
    if (authUser && isAdminFirebaseUser(authUser)) {
      void saveLocationsConfig(authUser, nextActivated, nextCustom).catch((err) => {
        console.error('Failed to sync locations:', err);
      });
    }
  };

  // Location handlers (Admin)
  const handleToggleVillageActivation = (
    state: string,
    district: string,
    mandal: string,
    village: string
  ) => {
    const key = makeLocationKey(state, district, mandal, village);
    const nextActivated = activatedKeys.includes(key)
      ? activatedKeys.filter((k) => k !== key)
      : [...activatedKeys, key];
    setActivatedKeys(nextActivated);
    syncLocationsWithFirestore(nextActivated, customLocationKeys);
  };

  const handleAddState = (stateName: string): boolean => {
    const exists = Object.keys(localLocations).some(
      (s) => s.toLowerCase() === stateName.toLowerCase()
    );
    if (exists) return false;
    setLocalLocations((prev) => ({
      ...prev,
      [stateName]: {},
    }));
    return true;
  };

  const handleDeleteState = (stateName: string) => {
    setLocalLocations((prev) => {
      const next = { ...prev };
      delete next[stateName];
      return next;
    });
    const nextActivated = activatedKeys.filter((key) => !key.startsWith(`${stateName}|||`));
    const nextCustom = customLocationKeys.filter((key) => !key.startsWith(`${stateName}|||`));
    setActivatedKeys(nextActivated);
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(nextActivated, nextCustom);
  };

  const handleAddDistrict = (stateName: string, districtName: string): boolean => {
    const stateObj = localLocations[stateName] || {};
    const exists = Object.keys(stateObj).some(
      (d) => d.toLowerCase() === districtName.toLowerCase()
    );
    if (exists) return false;
    setLocalLocations((prev) => ({
      ...prev,
      [stateName]: {
        ...(prev[stateName] || {}),
        [districtName]: {
          [districtName]: [districtName],
        },
      },
    }));
    const customKey = makeLocationKey(stateName, districtName, districtName, districtName);
    const nextCustom = Array.from(new Set([...customLocationKeys, customKey]));
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(activatedKeys, nextCustom);
    return true;
  };

  const handleDeleteDistrict = (stateName: string, districtName: string) => {
    setLocalLocations((prev) => {
      const stateCopy = { ...(prev[stateName] || {}) };
      delete stateCopy[districtName];
      return {
        ...prev,
        [stateName]: stateCopy,
      };
    });
    const prefix = `${stateName}|||${districtName}|||`;
    const nextActivated = activatedKeys.filter((key) => !key.startsWith(prefix));
    const nextCustom = customLocationKeys.filter((key) => !key.startsWith(prefix));
    setActivatedKeys(nextActivated);
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(nextActivated, nextCustom);
  };

  const handleAddMandal = (
    stateName: string,
    districtName: string,
    mandalName: string
  ): boolean => {
    const districtObj = localLocations[stateName]?.[districtName] || {};
    const exists = Object.keys(districtObj).some(
      (m) => m.toLowerCase() === mandalName.toLowerCase()
    );
    if (exists) return false;
    setLocalLocations((prev) => ({
      ...prev,
      [stateName]: {
        ...(prev[stateName] || {}),
        [districtName]: {
          ...(prev[stateName]?.[districtName] || {}),
          [mandalName]: [mandalName],
        },
      },
    }));
    const customKey = makeLocationKey(stateName, districtName, mandalName, mandalName);
    const nextCustom = Array.from(new Set([...customLocationKeys, customKey]));
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(activatedKeys, nextCustom);
    return true;
  };

  const handleDeleteMandal = (
    stateName: string,
    districtName: string,
    mandalName: string
  ) => {
    setLocalLocations((prev) => {
      const distCopy = { ...(prev[stateName]?.[districtName] || {}) };
      delete distCopy[mandalName];
      return {
        ...prev,
        [stateName]: {
          ...(prev[stateName] || {}),
          [districtName]: distCopy,
        },
      };
    });
    const prefix = `${stateName}|||${districtName}|||${mandalName}|||`;
    const nextActivated = activatedKeys.filter((key) => !key.startsWith(prefix));
    const nextCustom = customLocationKeys.filter((key) => !key.startsWith(prefix));
    setActivatedKeys(nextActivated);
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(nextActivated, nextCustom);
  };

  const handleAddVillage = (
    stateName: string,
    districtName: string,
    mandalName: string,
    villageName: string
  ): boolean => {
    const villageList = localLocations[stateName]?.[districtName]?.[mandalName] || [];
    const exists = villageList.some((v) => v.toLowerCase() === villageName.toLowerCase());
    if (exists) return false;
    setLocalLocations((prev) => ({
      ...prev,
      [stateName]: {
        ...(prev[stateName] || {}),
        [districtName]: {
          ...(prev[stateName]?.[districtName] || {}),
          [mandalName]: [...(prev[stateName]?.[districtName]?.[mandalName] || []), villageName],
        },
      },
    }));
    const customKey = makeLocationKey(stateName, districtName, mandalName, villageName);
    const nextCustom = Array.from(new Set([...customLocationKeys, customKey]));
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(activatedKeys, nextCustom);
    return true;
  };

  const handleDeleteVillage = (
    stateName: string,
    districtName: string,
    mandalName: string,
    villageName: string
  ) => {
    setLocalLocations((prev) => {
      const list = prev[stateName]?.[districtName]?.[mandalName] || [];
      return {
        ...prev,
        [stateName]: {
          ...(prev[stateName] || {}),
          [districtName]: {
            ...(prev[stateName]?.[districtName] || {}),
            [mandalName]: list.filter((v) => v !== villageName),
          },
        },
      };
    });
    const key = makeLocationKey(stateName, districtName, mandalName, villageName);
    const nextActivated = activatedKeys.filter((k) => k !== key);
    const nextCustom = customLocationKeys.filter((k) => k !== key);
    setActivatedKeys(nextActivated);
    setCustomLocationKeys(nextCustom);
    syncLocationsWithFirestore(nextActivated, nextCustom);
  };

  // Supply Items handlers (Admin -> Firestore)
  const handleAddItem = (draft: Omit<SupplyItem, 'id'>): boolean => {
    if (!authUser || !isAdminUser) return false;
    const exists = items.some((it) => it.name.toLowerCase() === draft.name.toLowerCase());
    if (exists) return false;
    const id = sanitizeFirestoreId(
      `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`
    );
    const newItem: SupplyItem = { ...draft, id, isActive: draft.isActive ?? true };
    void createSupplyItemRemote(authUser, newItem).catch((err) => {
      console.error('Failed to add item:', err);
    });
    return true;
  };

  const handleUpdateItem = (itemId: string, updates: Omit<SupplyItem, 'id'>): boolean => {
    if (!authUser || !isAdminUser) return false;
    const duplicate = items.some(
      (it) => it.id !== itemId && it.name.toLowerCase() === updates.name.toLowerCase()
    );
    if (duplicate) return false;
    void updateSupplyItemRemote(authUser, itemId, updates).catch((err) => {
      console.error('Failed to update item:', err);
    });
    return true;
  };

  const handleToggleItemActive = (itemId: string, isActive?: boolean) => {
    if (!authUser || !isAdminUser) return;
    const target = items.find((it) => it.id === itemId);
    if (!target) return;
    const nextActive = typeof isActive === 'boolean' ? isActive : target.isActive === false;
    void updateSupplyItemRemote(authUser, itemId, { isActive: nextActive }).catch((err) => {
      console.error('Failed to toggle item active:', err);
    });
  };

  const handleDeleteItem = (itemId: string) => {
    if (!authUser || !isAdminUser) return;
    void deleteSupplyItemRemote(authUser, itemId).catch((err) => {
      console.error('Failed to delete item:', err);
    });
  };

  // Admin Posts handlers (Update, Announcement, Home)
  const handleCreatePost = (draft: Omit<AdminPost, 'id' | 'createdAtLabel'>) => {
    if (!authUser || !isAdminUser) return;
    const now = new Date();
    const id = sanitizeFirestoreId(
      `post-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`
    );
    const post: AdminPost = {
      ...draft,
      id,
      createdAtLabel: formatOrderDateTime(now),
    };
    void createAdminPostRemote(authUser, post).catch((err) => {
      console.error('Failed to create post:', err);
    });
  };

  const handleCreateSupplierUpdatePost = (
    supplier: Supplier,
    draft: Omit<AdminPost, 'id' | 'createdAtLabel'>
  ) => {
    if (!authUser || supplier.ownerUid !== authUser.uid) return;
    const now = new Date();
    const id = sanitizeFirestoreId(
      `suppost-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`
    );
    const post: AdminPost = {
      ...draft,
      id,
      postType: 'update',
      allLocations: false,
      createdByUid: authUser.uid,
      supplierId: supplier.id,
      authorName: supplier.name,
      createdAtLabel: formatOrderDateTime(now),
    };
    void createAdminPostRemote(authUser, post).catch((err) => {
      console.error('Failed to create supplier update post:', err);
    });
  };

  const handleUpdatePost = (
    postId: string,
    updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
  ) => {
    if (!authUser) return;
    const target = adminPosts.find((p) => p.id === postId);
    const isOwnerSupplier = Boolean(target && target.createdByUid === authUser.uid);
    if (!isAdminUser && !isOwnerSupplier) return;
    void updateAdminPostRemote(authUser, postId, updates).catch((err) => {
      console.error('Failed to update post:', err);
    });
  };

  const handleDeletePost = (postId: string) => {
    if (!authUser) return;
    const target = adminPosts.find((p) => p.id === postId);
    const isOwnerSupplier = Boolean(target && target.createdByUid === authUser.uid);
    if (!isAdminUser && !isOwnerSupplier) return;
    void deleteAdminPostRemote(authUser, postId).catch((err) => {
      console.error('Failed to delete post:', err);
    });
  };

  // Supplier Request & Supplier handlers (Firestore)
  const handleSubmitSupplierRequest = (payload: {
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
  }) => {
    if (!authUser) return;
    const id = sanitizeFirestoreId(
      `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    );
    void createSupplierRequestRemote(authUser, {
      id,
      ...payload,
      submittedAt: formatOrderDateTime(new Date()),
      status: 'Pending',
    }).catch((err) => {
      console.error('Failed to submit supplier request:', err);
    });
  };

  const handleAcceptSupplierRequest = (requestId: string) => {
    if (!authUser || !isAdminUser) return;
    const target = supplierRequests.find((r) => r.id === requestId);
    if (!target || target.status !== 'Pending') return;

    const itemMatch = items.find(
      (it) =>
        it.id === target.supplyItemId ||
        it.name.toLowerCase() === target.supplyItemName.toLowerCase()
    );

    const initialItem = {
      itemId: itemMatch?.id || target.supplyItemId,
      itemName: itemMatch?.name || target.supplyItemName,
      price: itemMatch?.defaultPrice ?? 500,
      unitType: itemMatch?.unitType ?? '1 kg',
      unitLabel: itemMatch?.unitLabel ?? '1 kg',
      unitShort: itemMatch?.unitShort ?? 'kg',
      step: itemMatch?.defaultStep ?? 0.5,
    };

    void acceptSupplierRequestRemote(authUser, target, initialItem).catch((err) => {
      console.error('Failed to accept supplier request:', err);
    });
  };

  const handleRejectSupplierRequest = (requestId: string) => {
    if (!authUser || !isAdminUser) return;
    void rejectSupplierRequestRemote(authUser, requestId).catch((err) => {
      console.error('Failed to reject supplier request:', err);
    });
  };

  const handleUpdateSupplierProfile = (
    supplierId: string,
    updates: {
      name: string;
      phone: string;
      address: string;
      gpsLocation: string;
    }
  ) => {
    const targetSupplier = mySuppliers.find((s) => s.id === supplierId);
    const resolvedPhone = updates.phone.trim() || profile.phone.trim();
    const activeOrderIds = orders
      .filter(
        (o) =>
          o.supplierId === supplierId &&
          (o.status === 'Active' || o.status === 'Accepted' || o.status === 'Ready')
      )
      .map((o) => o.id);

    void updateSupplierProfileRemote(
      supplierId,
      {
        ...updates,
        requestId: targetSupplier?.requestId,
      },
      resolvedPhone,
      activeOrderIds
    ).catch((err) => {
      console.error('Failed to update supplier profile:', err);
    });
  };

  const handleUpdateSupplierItems = (
    supplierId: string,
    suppliedItems: SupplierItemConfig[]
  ) => {
    const targetSupplier = suppliers.find((s) => s.id === supplierId);
    const prevConfigs =
      latestSupplierItemsRef.current[supplierId] ||
      (targetSupplier ? getSupplierItems(targetSupplier) : []);

    latestSupplierItemsRef.current = {
      ...latestSupplierItemsRef.current,
      [supplierId]: suppliedItems,
    };
    setSupplierItemsMap((prev) => ({
      ...prev,
      [supplierId]: suppliedItems,
    }));

    void syncSupplierItemsRemote(supplierId, prevConfigs, suppliedItems).catch((err) => {
      console.error('Failed to update supplier items:', err);
    });
  };

  const handleSetSupplierActive = (supplierId: string, isActive: boolean) => {
    void setSupplierActiveRemote(supplierId, isActive).catch((err) => {
      console.error('Failed to set supplier active state:', err);
    });
  };

  const handleCancelSupplierActivation = (supplierId: string) => {
    const target = mySuppliers.find((s) => s.id === supplierId);
    if (!target) return;
    void deleteSupplierAndItemsRemote(target, true).catch((err) => {
      console.error('Failed to cancel supplier activation:', err);
    });
    if (activeTab === 'supplier' && mySuppliers.length <= 1) {
      setActiveTab('profile');
    }
  };

  const handleRemoveSupplier = (supplierId: string) => {
    if (!isAdminUser) return;
    const target = suppliers.find((s) => s.id === supplierId);
    if (!target) return;
    void deleteSupplierAndItemsRemote(target, true).catch((err) => {
      console.error('Failed to remove supplier:', err);
    });
  };

  const handleSaveProfile = (updated: CustomerProfile) => {
    setProfile(updated);
    if (authUser) {
      void saveUserPrivateProfile(authUser, updated).catch((err) => {
        console.error('Failed to sync profile:', err);
      });
    }
  };

  const handleChangeLocation = (loc: {
    state: string;
    district: string;
    mandal: string;
    village: string;
  }) => {
    setProfile((prev) => {
      const next = {
        ...prev,
        ...loc,
      };
      if (authUser) {
        void saveUserPrivateProfile(authUser, next).catch((err) => {
          console.error('Failed to sync location:', err);
        });
      }
      return next;
    });
  };

  const customerVisibleOrders = useMemo(
    () =>
      orders.filter(
        (o) => (!authUser || !o.customerUid || o.customerUid === authUser.uid) && !o.hiddenForCustomer
      ),
    [orders, authUser]
  );

  const mySupplierIdSet = useMemo(
    () => new Set(mySuppliers.map((s) => s.id)),
    [mySuppliers]
  );

  useEffect(() => {
    mySupplierIdSetRef.current = mySupplierIdSet;
  }, [mySupplierIdSet]);

  const supplierPendingOrderCount = orders.filter(
    (o) =>
      !o.hiddenForSupplier &&
      o.status === 'Active' &&
      mySupplierIdSet.has(o.supplierId)
  ).length;

  const pendingRequestCount = supplierRequests.filter(
    (r) => r.status === 'Pending'
  ).length;

  const matchingCustomerPosts = useMemo(
    () =>
      adminPosts.filter(
        (post) => post.isActive && doesPostMatchCustomerLocation(post, profile)
      ),
    [adminPosts, profile]
  );

  const matchingHomePosts = useMemo(
    () => matchingCustomerPosts.filter((p) => p.postType === 'home'),
    [matchingCustomerPosts]
  );

  const matchingAnnouncementPosts = useMemo(
    () => matchingCustomerPosts.filter((p) => p.postType === 'announcement'),
    [matchingCustomerPosts]
  );

  const matchingUpdatePosts = useMemo(
    () => matchingCustomerPosts.filter((p) => p.postType === 'update'),
    [matchingCustomerPosts]
  );

  const openSupplierView = () => {
    if (!canUseSupplierView) return;
    requestBrowserNotificationPermission();
    setSupplierSubTab('home');
    setActiveTab('supplier');
  };

  const handleOpenToast = (toast: AppToastNotification) => {
    dismissToast(toast.id);
    if (toast.kind === 'supplier-new-order') {
      if (canUseSupplierView) {
        setSupplierSubTab('customer-orders');
        setActiveTab('supplier');
      }
    } else {
      setActiveTab('my-orders');
    }
  };

  const onboardingComplete = Boolean(authUser) && isProfileSetupComplete(profile, activatedKeys);

  const effectiveTab: ActiveTab =
    activeTab === 'admin' && !isAdminUser
      ? 'order'
      : activeTab === 'supplier' && !canUseSupplierView
      ? 'order'
      : activeTab;

  // Mark all visible orders as seen once customer opens My Orders
  useEffect(() => {
    if (!authUser || !onboardingComplete || seenLoadedForUid !== authUser.uid) return;
    if (effectiveTab !== 'my-orders') return;

    setSeenOrderStates((prev) => {
      let changed = false;
      const next: Record<string, OrderStatus> = { ...prev };
      for (const order of customerVisibleOrders) {
        if (next[order.id] !== order.status) {
          next[order.id] = order.status;
          changed = true;
        }
      }
      if (!changed) return prev;
      try {
        localStorage.setItem(`${SEEN_ORDERS_STORAGE_PREFIX}_${authUser.uid}`, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, [authUser, onboardingComplete, seenLoadedForUid, effectiveTab, customerVisibleOrders]);

  // Mark all matching update posts as seen once customer opens Updates
  useEffect(() => {
    if (!authUser || !onboardingComplete || seenLoadedForUid !== authUser.uid) return;
    if (effectiveTab !== 'updates') return;

    setSeenUpdateIds((prev) => {
      const prevSet = new Set(prev);
      const added: string[] = [];
      for (const post of matchingUpdatePosts) {
        if (!prevSet.has(post.id)) {
          prevSet.add(post.id);
          added.push(post.id);
        }
      }
      if (added.length === 0) return prev;
      const next = [...added, ...prev].slice(0, 300);
      try {
        localStorage.setItem(`${SEEN_UPDATES_STORAGE_PREFIX}_${authUser.uid}`, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, [authUser, onboardingComplete, seenLoadedForUid, effectiveTab, matchingUpdatePosts]);

  const unseenMyOrdersCount = useMemo(() => {
    if (effectiveTab === 'my-orders') return 0;
    return customerVisibleOrders.filter((order) => {
      const seenStatus = seenOrderStates[order.id];
      if (seenStatus === undefined) {
        return order.status === 'Active' || order.status === 'Accepted' || order.status === 'Ready';
      }
      return seenStatus !== order.status;
    }).length;
  }, [effectiveTab, customerVisibleOrders, seenOrderStates]);

  const seenUpdateIdSet = useMemo(() => new Set(seenUpdateIds), [seenUpdateIds]);

  const unseenUpdatesCount = useMemo(() => {
    if (effectiveTab === 'updates') return 0;
    return matchingUpdatePosts.filter((post) => !seenUpdateIdSet.has(post.id)).length;
  }, [effectiveTab, matchingUpdatePosts, seenUpdateIdSet]);

  if (!authReady || (authUser && !profileReady)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#E5EBF3] via-[#E2E8F0] to-[#DAE2EE] px-4">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/assets/aistudio/IMG_20261130_163133_6a5f22b5.png"
            alt="VILLAGE ORDERS .COM"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl shadow-md bg-white object-contain p-0.5"
          />
          <div className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] shadow-md">
            <span className="text-xl font-extrabold tracking-tight text-white">
              VILLAGE ORDERS .COM
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginPage
        signingIn={authSigningIn}
        errorMessage={authError}
        onGoogleLogin={handleGoogleSignIn}
      />
    );
  }

  if (!onboardingComplete && !(isAdminUser && activeTab === 'admin')) {
    return (
      <OnboardingProfilePage
        profile={profile}
        activatedKeys={activatedKeys}
        userEmail={authUser.email}
        isAdminUser={isAdminUser}
        onComplete={(updated) => {
          handleSaveProfile(updated);
          setActiveTab('order');
        }}
        onOpenAdmin={() => setActiveTab('admin')}
        onSignOut={handleGoogleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#E5EBF3] via-[#E2E8F0] to-[#DAE2EE] text-slate-900">
      <NotificationToasts
        toasts={toasts}
        onDismiss={dismissToast}
        onOpenToast={handleOpenToast}
      />
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Compact Top Bar with White Curved Brand Box */}
      <header className="sticky top-0 z-30 h-14 bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs">
        <div className="max-w-4xl mx-auto h-full px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('order')}
            className="px-2 sm:px-3 py-1 rounded-xl bg-white text-[#FF1F2D] text-xs sm:text-lg font-extrabold tracking-tight shadow-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 focus:outline-none"
          >
            <img
              src="/assets/aistudio/IMG_20261130_163133_6a5f22b5.png"
              alt=""
              referrerPolicy="no-referrer"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white object-contain shrink-0"
            />
            <span>VILLAGE ORDERS .COM</span>
          </button>

          {/* Desktop Navigation */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('order')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                effectiveTab === 'order'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              Order
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my-orders')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                effectiveTab === 'my-orders'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              <span>My Orders</span>
              {unseenMyOrdersCount > 0 && (
                <span
                  className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                    effectiveTab === 'my-orders'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {unseenMyOrdersCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('updates')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                effectiveTab === 'updates'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              <span>Updates</span>
              {unseenUpdatesCount > 0 && (
                <span
                  className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                    effectiveTab === 'updates'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {unseenUpdatesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                effectiveTab === 'profile'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              Profile
            </button>
            {canUseSupplierView && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveTab === 'supplier') {
                    setActiveTab('order');
                  } else {
                    openSupplierView();
                  }
                }}
                className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                  effectiveTab === 'supplier'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-white shadow-xs'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>{effectiveTab === 'supplier' ? 'Customer view' : 'Supplier view'}</span>
                {effectiveTab !== 'supplier' && supplierPendingOrderCount > 0 && (
                  <span className="tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                    {supplierPendingOrderCount}
                  </span>
                )}
              </button>
            )}
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                  effectiveTab === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/90 hover:bg-white/15'
                }`}
              >
                <span>Admin</span>
                {pendingRequestCount > 0 && (
                  <span
                    className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                      effectiveTab === 'admin'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {pendingRequestCount}
                  </span>
                )}
              </button>
            )}
            <PWAInstallButton variant="header" />
          </nav>

          {/* Mobile Top-Side Switchers (Supplier view + Admin + Install) */}
          <div className="md:hidden flex items-center gap-1.5 shrink-0">
            {canUseSupplierView && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveTab === 'supplier') {
                    setActiveTab('order');
                  } else {
                    openSupplierView();
                  }
                }}
                className={`h-8 px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 shadow-xs transition ${
                  effectiveTab === 'supplier'
                    ? 'bg-white text-emerald-700'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-white'
                }`}
              >
                <Store className="w-3 h-3" />
                <span>{effectiveTab === 'supplier' ? 'Customer' : 'Supplier'}</span>
                {effectiveTab !== 'supplier' && supplierPendingOrderCount > 0 && (
                  <span className="tabular-nums px-1 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold leading-none">
                    {supplierPendingOrderCount}
                  </span>
                )}
              </button>
            )}
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setActiveTab(effectiveTab === 'admin' ? 'order' : 'admin')}
                className="h-8 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition"
              >
                <span>{effectiveTab === 'admin' ? 'Customer' : 'Admin'}</span>
                {effectiveTab !== 'admin' && pendingRequestCount > 0 && (
                  <span className="tabular-nums px-1.5 py-0.5 rounded bg-white text-[#FF1F2D] text-[10px] font-bold">
                    {pendingRequestCount}
                  </span>
                )}
              </button>
            )}
            <PWAInstallButton variant="header" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-4xl mx-auto px-4 pt-4 ${
          effectiveTab === 'supplier' ? 'pb-24' : 'pb-20 md:pb-8'
        }`}
      >
        {authError && effectiveTab !== 'profile' && (
          <div className="max-w-md mx-auto mb-3 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-rose-700">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError('')}
              className="text-rose-700 hover:text-rose-900 font-bold shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {effectiveTab === 'order' && (
          <div className="space-y-3">
            <div className="max-w-md mx-auto">
              <LocationSelectorButton
                profile={profile}
                activatedKeys={activatedKeys}
                onChangeLocation={handleChangeLocation}
              />
            </div>
            <CustomerHomePosts posts={matchingHomePosts} />
            <OrderMaker
              items={items}
              activatedKeys={activatedKeys}
              suppliers={suppliers}
              orders={orders}
              profile={profile}
              onGoToProfile={() => setActiveTab('profile')}
              onPlaceOrder={handlePlaceOrder}
            />
            <CustomerAnnouncementPosts posts={matchingAnnouncementPosts} />
          </div>
        )}

        {effectiveTab === 'my-orders' && (
          <MyOrders
            orders={customerVisibleOrders}
            profilePhone={profile.phone}
            onCancelOrder={handleCancelOrder}
            onMarkDelivered={handleMarkOrderDelivered}
            onDeleteOrder={handleDeleteCustomerOrder}
            onGoToOrderMaker={() => setActiveTab('order')}
          />
        )}

        {effectiveTab === 'updates' && (
          <UpdatesTab
            posts={matchingUpdatePosts}
            locationLabel={[profile.village, profile.mandal, profile.district]
              .filter(Boolean)
              .join(', ')}
          />
        )}

        {effectiveTab === 'supplier' && canUseSupplierView && (
          <SupplierTab
            suppliers={mySuppliers}
            items={items}
            orders={orders}
            activatedKeys={activatedKeys}
            posts={adminPosts}
            profilePhone={profile.phone}
            activeSubTab={supplierSubTab}
            onChangeSubTab={setSupplierSubTab}
            onUpdateSupplierProfile={handleUpdateSupplierProfile}
            onUpdateSupplierItems={handleUpdateSupplierItems}
            onSetSupplierActive={handleSetSupplierActive}
            onCancelSupplierActivation={handleCancelSupplierActivation}
            onAcceptOrder={handleAcceptOrder}
            onMarkOrderReady={handleMarkOrderReady}
            onMarkOrderDelivered={handleMarkOrderDelivered}
            onCancelOrder={handleCancelOrderBySupplier}
            onDeleteOrder={handleDeleteSupplierOrder}
            onCreateUpdatePost={handleCreateSupplierUpdatePost}
            onUpdatePost={handleUpdatePost}
            onDeletePost={handleDeletePost}
          />
        )}

        {effectiveTab === 'profile' && (
          <ProfileTab
            profile={profile}
            activatedKeys={activatedKeys}
            items={items}
            isSupplierAccepted={canUseSupplierView}
            latestSupplierRequest={mySupplierRequests[0] || null}
            authUser={authUser}
            authSigningIn={authSigningIn}
            authError={authError}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            onGoToSupplierTab={openSupplierView}
            onSaveProfile={handleSaveProfile}
            onChangeLocation={handleChangeLocation}
            onSubmitSupplierRequest={handleSubmitSupplierRequest}
          />
        )}

        {effectiveTab === 'admin' && isAdminUser && (
          <div className="space-y-3">
            {!onboardingComplete && (
              <div className="max-w-3xl mx-auto rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-indigo-900">
                <span className="font-medium">
                  Activate villages below, then finish your profile setup.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('order')}
                  className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 transition"
                >
                  Back to Setup
                </button>
              </div>
            )}
            <AdminPanel
              locations={localLocations}
              activatedKeys={activatedKeys}
              items={items}
              supplierRequests={supplierRequests}
              suppliers={suppliers}
              posts={adminPosts}
              profilePhone={profile.phone}
              onToggleVillageActivation={handleToggleVillageActivation}
              onAddState={handleAddState}
              onDeleteState={handleDeleteState}
              onAddDistrict={handleAddDistrict}
              onDeleteDistrict={handleDeleteDistrict}
              onAddMandal={handleAddMandal}
              onDeleteMandal={handleDeleteMandal}
              onAddVillage={handleAddVillage}
              onDeleteVillage={handleDeleteVillage}
              onAddItem={handleAddItem}
              onUpdateItem={handleUpdateItem}
              onToggleItemActive={handleToggleItemActive}
              onDeleteItem={handleDeleteItem}
              onAcceptSupplierRequest={handleAcceptSupplierRequest}
              onRejectSupplierRequest={handleRejectSupplierRequest}
              onSetSupplierActive={handleSetSupplierActive}
              onRemoveSupplier={handleRemoveSupplier}
              onCreatePost={handleCreatePost}
              onUpdatePost={handleUpdatePost}
              onDeletePost={handleDeletePost}
            />
          </div>
        )}
      </main>

      {/* Compact Mobile Bottom Tab Bar (Customer Tabs, hidden when inside Supplier view) */}
      {effectiveTab !== 'supplier' && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4"
        >
          <button
            type="button"
            onClick={() => setActiveTab('order')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
              effectiveTab === 'order' ? 'text-[#FF1F2D]' : 'text-slate-500'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Order</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('my-orders')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
              effectiveTab === 'my-orders' ? 'text-[#FF1F2D]' : 'text-slate-500'
            }`}
          >
            <div className="relative">
              <ClipboardList className="w-4 h-4" />
              {unseenMyOrdersCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF1F2D] text-white text-[10px] font-bold flex items-center justify-center">
                  {unseenMyOrdersCount}
                </span>
              )}
            </div>
            <span>My Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('updates')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
              effectiveTab === 'updates' ? 'text-[#FF1F2D]' : 'text-slate-500'
            }`}
          >
            <div className="relative">
              <Bell className="w-4 h-4" />
              {unseenUpdatesCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF1F2D] text-white text-[10px] font-bold flex items-center justify-center">
                  {unseenUpdatesCount}
                </span>
              )}
            </div>
            <span>Updates</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
              effectiveTab === 'profile' ? 'text-[#FF1F2D]' : 'text-slate-500'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Profile</span>
          </button>
        </nav>
      )}
    </div>
  );
}
