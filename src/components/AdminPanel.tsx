import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  Navigation,
  Package,
  Pencil,
  Phone,
  Plus,
  PlusCircle,
  Power,
  Save,
  Store,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { makeLocationKey, parseLocationKey } from '../data/locations';
import {
  AdminPost,
  LocationTree,
  Supplier,
  SupplierRequest,
  SupplyItem,
} from '../types';
import { buildGoogleMapsDirectionsUrl } from '../utils/maps';
import { getSupplierItems } from '../utils/suppliers';
import { AdminPostsManager } from './AdminPostsManager';

type AdminMenuTab = 'locations' | 'items' | 'requests' | 'suppliers' | 'create';

interface AdminPanelProps {
  locations: LocationTree;
  activatedKeys: string[];
  items: SupplyItem[];
  supplierRequests: SupplierRequest[];
  suppliers: Supplier[];
  posts: AdminPost[];
  profilePhone: string;
  onToggleVillageActivation: (
    state: string,
    district: string,
    mandal: string,
    village: string
  ) => void;
  onAddState: (stateName: string) => boolean;
  onDeleteState: (stateName: string) => void;
  onAddDistrict: (stateName: string, districtName: string) => boolean;
  onDeleteDistrict: (stateName: string, districtName: string) => void;
  onAddMandal: (stateName: string, districtName: string, mandalName: string) => boolean;
  onDeleteMandal: (stateName: string, districtName: string, mandalName: string) => void;
  onAddVillage: (
    stateName: string,
    districtName: string,
    mandalName: string,
    villageName: string
  ) => boolean;
  onDeleteVillage: (
    stateName: string,
    districtName: string,
    mandalName: string,
    villageName: string
  ) => void;
  onAddItem: (item: Omit<SupplyItem, 'id'>) => boolean;
  onUpdateItem: (itemId: string, updates: Omit<SupplyItem, 'id'>) => boolean;
  onToggleItemActive: (itemId: string, isActive?: boolean) => void;
  onDeleteItem: (itemId: string) => void;
  onAcceptSupplierRequest: (requestId: string) => void;
  onRejectSupplierRequest: (requestId: string) => void;
  onSetSupplierActive: (supplierId: string, isActive: boolean) => void;
  onRemoveSupplier: (supplierId: string) => void;
  onCreatePost: (draft: Omit<AdminPost, 'id' | 'createdAtLabel'>) => void;
  onUpdatePost: (
    postId: string,
    updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
  ) => void;
  onDeletePost: (postId: string) => void;
}

export function AdminPanel({
  locations,
  activatedKeys,
  items,
  supplierRequests,
  suppliers,
  posts,
  profilePhone,
  onToggleVillageActivation,
  onAddState,
  onDeleteState,
  onAddDistrict,
  onDeleteDistrict,
  onAddMandal,
  onDeleteMandal,
  onAddVillage,
  onDeleteVillage,
  onAddItem,
  onUpdateItem,
  onToggleItemActive,
  onDeleteItem,
  onAcceptSupplierRequest,
  onRejectSupplierRequest,
  onSetSupplierActive,
  onRemoveSupplier,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
}: AdminPanelProps) {
  const [menuTab, setMenuTab] = useState<AdminMenuTab>('locations');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Locations state
  const states = Object.keys(locations).sort((a, b) => a.localeCompare(b));
  const [selectedState, setSelectedState] = useState<string>(
    states.includes('Telangana') ? 'Telangana' : states[0] || ''
  );

  const districts =
    selectedState && locations[selectedState]
      ? Object.keys(locations[selectedState]).sort((a, b) => a.localeCompare(b))
      : [];
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    districts.includes('Yadadri Bhuvanagiri') ? 'Yadadri Bhuvanagiri' : districts[0] || ''
  );

  const mandals =
    selectedState && selectedDistrict && locations[selectedState]?.[selectedDistrict]
      ? Object.keys(locations[selectedState][selectedDistrict]).sort((a, b) => a.localeCompare(b))
      : [];
  const [selectedMandal, setSelectedMandal] = useState<string>(
    mandals.includes('Ramannapeta') ? 'Ramannapeta' : mandals[0] || ''
  );

  const villages =
    selectedState &&
    selectedDistrict &&
    selectedMandal &&
    locations[selectedState]?.[selectedDistrict]?.[selectedMandal]
      ? [...locations[selectedState][selectedDistrict][selectedMandal]].sort((a, b) =>
          a.localeCompare(b)
        )
      : [];
  const [selectedVillage, setSelectedVillage] = useState<string>(villages[0] || '');

  const [newState, setNewState] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newMandal, setNewMandal] = useState('');
  const [newVillage, setNewVillage] = useState('');

  // Items state
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState<string>('1 kg');
  const [newItemPrice, setNewItemPrice] = useState('500');
  const [newItemStep, setNewItemStep] = useState<string>('0.5');

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemUnit, setEditItemUnit] = useState('');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemStep, setEditItemStep] = useState<string>('0.5');
  const [expandedSupplierIds, setExpandedSupplierIds] = useState<Record<string, boolean>>({});

  const toggleSupplierExpanded = (supplierId: string) => {
    setExpandedSupplierIds((prev) => ({
      ...prev,
      [supplierId]: !prev[supplierId],
    }));
  };

  const activatedSet = new Set(activatedKeys);
  const pendingRequestCount = supplierRequests.filter((r) => r.status === 'Pending').length;

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleStateSelect = (nextState: string) => {
    setSelectedState(nextState);
    const nextDistricts =
      nextState && locations[nextState] ? Object.keys(locations[nextState]).sort() : [];
    const firstDist = nextDistricts[0] || '';
    setSelectedDistrict(firstDist);
    const nextMandals =
      nextState && firstDist && locations[nextState]?.[firstDist]
        ? Object.keys(locations[nextState][firstDist]).sort()
        : [];
    const firstMandal = nextMandals[0] || '';
    setSelectedMandal(firstMandal);
    const nextVillages =
      nextState && firstDist && firstMandal
        ? [...(locations[nextState][firstDist][firstMandal] || [])].sort()
        : [];
    setSelectedVillage(nextVillages[0] || '');
  };

  const handleDistrictSelect = (nextDistrict: string) => {
    setSelectedDistrict(nextDistrict);
    const nextMandals =
      selectedState && nextDistrict && locations[selectedState]?.[nextDistrict]
        ? Object.keys(locations[selectedState][nextDistrict]).sort()
        : [];
    const firstMandal = nextMandals[0] || '';
    setSelectedMandal(firstMandal);
    const nextVillages =
      selectedState && nextDistrict && firstMandal
        ? [...(locations[selectedState][nextDistrict][firstMandal] || [])].sort()
        : [];
    setSelectedVillage(nextVillages[0] || '');
  };

  const handleMandalSelect = (nextMandal: string) => {
    setSelectedMandal(nextMandal);
    const nextVillages =
      selectedState && selectedDistrict && nextMandal
        ? [...(locations[selectedState][selectedDistrict][nextMandal] || [])].sort()
        : [];
    setSelectedVillage(nextVillages[0] || '');
  };

  const handleAddState = () => {
    const trimmed = newState.trim();
    if (!trimmed) return showNotice('error', 'Enter a state name.');
    const added = onAddState(trimmed);
    setSelectedState(trimmed);
    setSelectedDistrict('');
    setSelectedMandal('');
    setSelectedVillage('');
    setNewState('');
    showNotice(added ? 'success' : 'error', added ? `Added state: ${trimmed}` : `${trimmed} already exists.`);
  };

  const handleAddDistrict = () => {
    if (!selectedState) return showNotice('error', 'Select or add a State first.');
    const trimmed = newDistrict.trim();
    if (!trimmed) return showNotice('error', 'Enter a district name.');
    const added = onAddDistrict(selectedState, trimmed);
    setSelectedDistrict(trimmed);
    setSelectedMandal('');
    setSelectedVillage('');
    setNewDistrict('');
    showNotice(added ? 'success' : 'error', added ? `Added district: ${trimmed}` : `${trimmed} already exists.`);
  };

  const handleAddMandal = () => {
    if (!selectedState || !selectedDistrict) return showNotice('error', 'Select or add a District first.');
    const trimmed = newMandal.trim();
    if (!trimmed) return showNotice('error', 'Enter a mandal name.');
    const added = onAddMandal(selectedState, selectedDistrict, trimmed);
    setSelectedMandal(trimmed);
    setSelectedVillage('');
    setNewMandal('');
    showNotice(added ? 'success' : 'error', added ? `Added mandal: ${trimmed}` : `${trimmed} already exists.`);
  };

  const handleAddVillage = () => {
    if (!selectedState || !selectedDistrict || !selectedMandal) {
      return showNotice('error', 'Select or add a Mandal first.');
    }
    const trimmed = newVillage.trim();
    if (!trimmed) return showNotice('error', 'Enter a village name.');
    const added = onAddVillage(selectedState, selectedDistrict, selectedMandal, trimmed);
    setSelectedVillage(trimmed);
    setNewVillage('');
    showNotice(added ? 'success' : 'error', added ? `Added village: ${trimmed}` : `${trimmed} already exists.`);
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemName.trim();
    if (!trimmed) return showNotice('error', 'Enter item / material name.');
    const parsedPrice = Number(newItemPrice);
    if (!newItemPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return showNotice('error', 'Enter a valid Price.');
    }
    const unitLabel = newItemUnit.trim();
    if (!unitLabel) {
      return showNotice('error', 'Enter a Unit (e.g. 1 kg, piece).');
    }
    const parsedStep = Number(newItemStep);
    if (!newItemStep.trim() || !Number.isFinite(parsedStep) || parsedStep <= 0) {
      return showNotice('error', 'Enter a valid Step number.');
    }
    const priceNum = Math.round(parsedPrice);
    const unitShort = unitLabel.replace(/^1\s+/i, '').trim() || unitLabel;
    const added = onAddItem({
      name: trimmed,
      unitType: unitLabel,
      unitLabel,
      unitShort,
      defaultPrice: priceNum,
      defaultStep: parsedStep,
      isActive: true,
    });
    if (added) {
      setNewItemName('');
      showNotice('success', `Added item: ${trimmed}`);
    } else {
      showNotice('error', `${trimmed} already exists.`);
    }
  };

  const handleStartEditItem = (item: SupplyItem) => {
    setEditingItemId(item.id);
    setEditItemName(item.name);
    setEditItemPrice(String(item.defaultPrice));
    setEditItemUnit(item.unitLabel);
    setEditItemStep(String(item.defaultStep));
  };

  const handleSaveEditItem = (e: React.FormEvent, item: SupplyItem) => {
    e.preventDefault();
    const trimmed = editItemName.trim();
    if (!trimmed) return showNotice('error', 'Enter item / material name.');
    const parsedPrice = Number(editItemPrice);
    if (!editItemPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return showNotice('error', 'Enter a valid Price.');
    }
    const unitLabel = editItemUnit.trim();
    if (!unitLabel) {
      return showNotice('error', 'Enter a Unit (e.g. 1 kg, piece).');
    }
    const parsedStep = Number(editItemStep);
    if (!editItemStep.trim() || !Number.isFinite(parsedStep) || parsedStep <= 0) {
      return showNotice('error', 'Enter a valid Step number.');
    }
    const priceNum = Math.round(parsedPrice);
    const unitShort = unitLabel.replace(/^1\s+/i, '').trim() || unitLabel;
    const updated = onUpdateItem(item.id, {
      name: trimmed,
      unitType: unitLabel,
      unitLabel,
      unitShort,
      defaultPrice: priceNum,
      defaultStep: parsedStep,
      isActive: item.isActive !== false,
    });
    if (updated) {
      setEditingItemId(null);
      showNotice('success', `Updated item: ${trimmed}`);
    } else {
      showNotice('error', `${trimmed} already exists.`);
    }
  };

  const selectedVillageKey =
    selectedState && selectedDistrict && selectedMandal && selectedVillage
      ? makeLocationKey(selectedState, selectedDistrict, selectedMandal, selectedVillage)
      : '';
  const isSelectedVillageActive = selectedVillageKey ? activatedSet.has(selectedVillageKey) : false;

  const parsedActivated = activatedKeys
    .map((key) => ({ key, parsed: parseLocationKey(key) }))
    .filter((item): item is { key: string; parsed: NonNullable<ReturnType<typeof parseLocationKey>> } =>
      Boolean(item.parsed)
    );

  return (
    <section aria-label="Admin Panel" className="max-w-2xl mx-auto space-y-4">
      {/* Admin Header + Menu Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Admin Panel</h1>
            <p className="text-xs text-slate-500">
              Manage locations, supply items, supplier requests & suppliers
            </p>
          </div>
        </div>

        {/* Admin Menu Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 bg-slate-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setMenuTab('locations')}
            className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              menuTab === 'locations'
                ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Locations</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuTab('items')}
            className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              menuTab === 'items'
                ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Items ({items.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuTab('requests')}
            className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              menuTab === 'requests'
                ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Requests</span>
            {pendingRequestCount > 0 && (
              <span
                className={`tabular-nums px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  menuTab === 'requests'
                    ? 'bg-white/25 text-white'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {pendingRequestCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuTab('suppliers')}
            className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              menuTab === 'suppliers'
                ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>Suppliers ({suppliers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuTab('create')}
            className={`col-span-2 sm:col-span-1 h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              menuTab === 'create'
                ? 'bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Create ({posts.length})</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* TAB 1: LOCATIONS (Activate, Add, Delete) */}
      {menuTab === 'locations' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
            {/* 1. State */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-state" className="text-xs font-bold text-slate-800">
                  1. State ({states.length})
                </label>
                {selectedState && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedState;
                      onDeleteState(target);
                      setSelectedState('');
                      setSelectedDistrict('');
                      setSelectedMandal('');
                      setSelectedVillage('');
                      showNotice('success', `Deleted state: ${target}`);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete State
                  </button>
                )}
              </div>
              <select
                id="admin-state"
                value={selectedState}
                onChange={(e) => handleStateSelect(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-rose-500"
              >
                <option value="">Select State</option>
                {states.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newState}
                  onChange={(e) => setNewState(e.target.value)}
                  placeholder="Enter new State"
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                />
                <button
                  type="button"
                  onClick={handleAddState}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* 2. District */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-district" className="text-xs font-bold text-slate-800">
                  2. District ({districts.length})
                </label>
                {selectedDistrict && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedDistrict;
                      onDeleteDistrict(selectedState, target);
                      setSelectedDistrict('');
                      setSelectedMandal('');
                      setSelectedVillage('');
                      showNotice('success', `Deleted district: ${target}`);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete District
                  </button>
                )}
              </div>
              <select
                id="admin-district"
                value={selectedDistrict}
                onChange={(e) => handleDistrictSelect(e.target.value)}
                disabled={!selectedState}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
              >
                <option value="">Select District</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDistrict}
                  onChange={(e) => setNewDistrict(e.target.value)}
                  placeholder="Enter new District"
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                />
                <button
                  type="button"
                  onClick={handleAddDistrict}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* 3. Mandal */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-mandal" className="text-xs font-bold text-slate-800">
                  3. Mandal ({mandals.length})
                </label>
                {selectedMandal && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedMandal;
                      onDeleteMandal(selectedState, selectedDistrict, target);
                      setSelectedMandal('');
                      setSelectedVillage('');
                      showNotice('success', `Deleted mandal: ${target}`);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Mandal
                  </button>
                )}
              </div>
              <select
                id="admin-mandal"
                value={selectedMandal}
                onChange={(e) => handleMandalSelect(e.target.value)}
                disabled={!selectedDistrict}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
              >
                <option value="">Select Mandal</option>
                {mandals.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newMandal}
                  onChange={(e) => setNewMandal(e.target.value)}
                  placeholder="Enter new Mandal"
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                />
                <button
                  type="button"
                  onClick={handleAddMandal}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* 4. Village (Activate, Add, Delete) */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-village" className="text-xs font-bold text-slate-800">
                  4. Village ({villages.length})
                </label>
                {selectedVillage && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedVillage;
                      onDeleteVillage(selectedState, selectedDistrict, selectedMandal, target);
                      setSelectedVillage('');
                      showNotice('success', `Deleted village: ${target}`);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Village
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  id="admin-village"
                  value={selectedVillage}
                  onChange={(e) => setSelectedVillage(e.target.value)}
                  disabled={!selectedMandal}
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
                >
                  <option value="">Select Village</option>
                  {villages.map((v) => {
                    const key = makeLocationKey(selectedState, selectedDistrict, selectedMandal, v);
                    const active = activatedSet.has(key);
                    return (
                      <option key={v} value={v}>
                        {active ? `${v} (Active)` : v}
                      </option>
                    );
                  })}
                </select>

                <button
                  type="button"
                  disabled={!selectedVillage}
                  onClick={() => {
                    if (!selectedVillage) return;
                    onToggleVillageActivation(
                      selectedState,
                      selectedDistrict,
                      selectedMandal,
                      selectedVillage
                    );
                    showNotice(
                      'success',
                      isSelectedVillageActive
                        ? `Deactivated ${selectedVillage}`
                        : `Activated ${selectedVillage}`
                    );
                  }}
                  className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelectedVillageActive
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{isSelectedVillageActive ? 'Activated' : 'Activate'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newVillage}
                  onChange={(e) => setNewVillage(e.target.value)}
                  placeholder="Enter new Village"
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-600"
                />
                <button
                  type="button"
                  onClick={handleAddVillage}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Activated Villages List */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Activated Locations ({parsedActivated.length})
              </h2>
              <span className="text-[11px] text-slate-500">Selectable by customers</span>
            </div>

            {parsedActivated.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No locations activated yet. Select a village above and tap Activate.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {parsedActivated.map(({ key, parsed }) => (
                  <div key={key} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {parsed.village}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {parsed.state} · {parsed.district} · {parsed.mandal}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleVillageActivation(
                          parsed.state,
                          parsed.district,
                          parsed.mandal,
                          parsed.village
                        );
                        showNotice('success', `Deactivated ${parsed.village}`);
                      }}
                      className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Deactivate</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ITEMS (Add/Delete supply material like Mutton, Chicken, Fish) */}
      {menuTab === 'items' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateItem}
            className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900">Add Supply Material / Item</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="new-item-name" className="block text-[11px] font-semibold text-slate-600">
                  Item Name (e.g. Mutton, Chicken)
                </label>
                <input
                  id="new-item-name"
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Enter item name"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-item-price" className="block text-[11px] font-semibold text-slate-600">
                  Default Price (Rs)
                </label>
                <input
                  id="new-item-price"
                  type="text"
                  inputMode="numeric"
                  value={newItemPrice}
                  placeholder="Enter price"
                  onChange={(e) => setNewItemPrice(e.target.value.replace(/[^\d]/g, ''))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-item-unit" className="block text-[11px] font-semibold text-slate-600">
                  Default Unit
                </label>
                <input
                  id="new-item-unit"
                  type="text"
                  value={newItemUnit}
                  onChange={(e) => setNewItemUnit(e.target.value)}
                  placeholder="e.g. 1 kg, 1 piece, 500 g"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-item-step" className="block text-[11px] font-semibold text-slate-600">
                  Default Step
                </label>
                <input
                  id="new-item-step"
                  type="text"
                  inputMode="decimal"
                  value={newItemStep}
                  placeholder="e.g. 0.5 or 1"
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d.]/g, '');
                    const parts = raw.split('.');
                    setNewItemStep(
                      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : raw
                    );
                  }}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Available Supply Items ({items.length})
            </h2>

            {items.length === 0 ? (
              <p className="text-xs text-slate-500">No items added yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isEnabled = item.isActive !== false;
                  const isEditing = editingItemId === item.id;

                  if (isEditing) {
                    return (
                      <form
                        key={item.id}
                        onSubmit={(e) => handleSaveEditItem(e, item)}
                        className="py-3 space-y-2.5 bg-slate-50/80 rounded-2xl px-3 my-1 border border-slate-200/80"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label
                              htmlFor={`edit-item-name-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600"
                            >
                              Item Name
                            </label>
                            <input
                              id={`edit-item-name-${item.id}`}
                              type="text"
                              value={editItemName}
                              onChange={(e) => setEditItemName(e.target.value)}
                              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-rose-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`edit-item-price-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600"
                            >
                              Default Price (Rs)
                            </label>
                            <input
                              id={`edit-item-price-${item.id}`}
                              type="text"
                              inputMode="numeric"
                              value={editItemPrice}
                              placeholder="Enter price"
                              onChange={(e) =>
                                setEditItemPrice(e.target.value.replace(/[^\d]/g, ''))
                              }
                              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`edit-item-unit-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600"
                            >
                              Default Unit
                            </label>
                            <input
                              id={`edit-item-unit-${item.id}`}
                              type="text"
                              value={editItemUnit}
                              onChange={(e) => setEditItemUnit(e.target.value)}
                              placeholder="e.g. 1 kg, 1 piece, 500 g"
                              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`edit-item-step-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600"
                            >
                              Default Step
                            </label>
                            <input
                              id={`edit-item-step-${item.id}`}
                              type="text"
                              inputMode="decimal"
                              value={editItemStep}
                              placeholder="e.g. 0.5 or 1"
                              onChange={(e) => {
                                const raw = e.target.value.replace(/[^\d.]/g, '');
                                const parts = raw.split('.');
                                setEditItemStep(
                                  parts.length > 2
                                    ? `${parts[0]}.${parts.slice(1).join('')}`
                                    : raw
                                );
                              }}
                              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingItemId(null)}
                            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="submit"
                            className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        !isEnabled ? 'opacity-85' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">{item.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              isEnabled
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-amber-50 border-amber-200 text-amber-700'
                            }`}
                          >
                            {isEnabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {item.unitLabel} · Default ₹{item.defaultPrice} · Step {item.defaultStep}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditItem(item)}
                          className="h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                          <button
                            type="button"
                            onClick={() => {
                              if (!isEnabled) {
                                onToggleItemActive(item.id, true);
                                showNotice('success', `Enabled item: ${item.name}`);
                              }
                            }}
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
                              isEnabled
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEnabled) {
                                onToggleItemActive(item.id, false);
                                showNotice('success', `Disabled item: ${item.name}`);
                              }
                            }}
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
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
                          onClick={() => {
                            if (editingItemId === item.id) {
                              setEditingItemId(null);
                            }
                            onDeleteItem(item.id);
                            showNotice('success', `Deleted item: ${item.name}`);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIER REQUESTS (Accept / Reject) */}
      {menuTab === 'requests' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Supplier Requests ({supplierRequests.length})
          </h2>

          {supplierRequests.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No supplier requests yet. Customers can apply from the Profile tab.
            </p>
          ) : (
            <div className="space-y-3">
              {supplierRequests.map((req) => (
                <article
                  key={req.id}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{req.supplierName}</h3>
                      <div className="text-xs font-semibold text-indigo-600">
                        Item: {req.supplyItemName}
                      </div>
                      {req.ownerEmail && (
                        <div className="text-[11px] text-slate-500">
                          Google: {req.ownerEmail}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                        req.status === 'Accepted'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : req.status === 'Rejected' || req.status === 'Cancelled'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="tabular-nums font-medium">{req.contactNumber}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>
                        {req.village}, {req.mandal}, {req.district}
                      </span>
                    </div>
                    <div className="text-slate-700">Address: {req.address}</div>
                    {req.gpsLocation && (
                      <div className="flex items-center gap-1.5 text-sky-700 font-medium tabular-nums">
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                        <span>GPS: {req.gpsLocation}</span>
                      </div>
                    )}
                  </div>

                  {req.status === 'Pending' && (
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onRejectSupplierRequest(req.id);
                          showNotice('success', `Rejected ${req.supplierName}`);
                        }}
                        className="h-8 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onAcceptSupplierRequest(req.id);
                          showNotice('success', `Accepted ${req.supplierName} as supplier`);
                        }}
                        className="h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SUPPLIERS (Approved Suppliers) */}
      {menuTab === 'suppliers' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Approved Suppliers ({suppliers.length})
            </h2>
            <span className="text-[11px] text-slate-500">Tap supplier for details</span>
          </div>

          {suppliers.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No approved suppliers yet. Accept a request in the Requests tab.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {suppliers.map((sup) => {
                const isEnabled = sup.isActive !== false;
                const isExpanded = Boolean(expandedSupplierIds[sup.id]);
                const resolvedPhone = sup.phone?.trim() || profilePhone.trim();

                return (
                  <article key={sup.id} className="py-2.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSupplierExpanded(sup.id)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 text-left flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-50 transition"
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isEnabled ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {sup.village} - {sup.name}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 ml-auto sm:ml-1" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-auto sm:ml-1" />
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0 pl-2 sm:pl-0">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                          <button
                            type="button"
                            onClick={() => {
                              if (!isEnabled) {
                                onSetSupplierActive(sup.id, true);
                                showNotice('success', `Enabled supplier: ${sup.name}`);
                              }
                            }}
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
                              isEnabled
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEnabled) {
                                onSetSupplierActive(sup.id, false);
                                showNotice('success', `Disabled supplier: ${sup.name}`);
                              }
                            }}
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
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
                          onClick={() => {
                            onRemoveSupplier(sup.id);
                            showNotice('success', `Deleted supplier: ${sup.name}`);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Supplier Name</span>
                          <span className="font-bold text-slate-900 text-right">{sup.name}</span>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <span className="text-slate-500 shrink-0">Supply Items</span>
                          <div className="text-right space-y-0.5">
                            {getSupplierItems(sup).length === 0 ? (
                              <span className="text-slate-400">No items selected</span>
                            ) : (
                              getSupplierItems(sup).map((cfg) => (
                                <div
                                  key={cfg.itemId}
                                  className={`font-semibold tabular-nums ${
                                    cfg.isActive !== false ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {cfg.itemName} · ₹{cfg.price} / {cfg.unitLabel} (step {cfg.step})
                                  {cfg.isActive === false ? ' [Disabled]' : ''}
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Phone Number</span>
                          </span>
                          {resolvedPhone ? (
                            <a
                              href={`tel:${resolvedPhone}`}
                              className="tabular-nums font-semibold text-emerald-700 hover:underline text-right"
                            >
                              {resolvedPhone}
                            </a>
                          ) : (
                            <span className="text-slate-500 text-right">Not provided</span>
                          )}
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Supplier Address</span>
                          </span>
                          <span className="font-medium text-slate-900 text-right">
                            {sup.address || 'Not provided'} ({sup.village}, {sup.mandal}, {sup.district})
                          </span>
                        </div>

                        <div className="pt-1">
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              sup.gpsLocation,
                              [sup.address, sup.village, sup.mandal, sup.district, sup.state]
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
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CREATE (Customer Update, Announcement & Home Posts) */}
      {menuTab === 'create' && (
        <AdminPostsManager
          posts={posts}
          activatedKeys={activatedKeys}
          onCreatePost={onCreatePost}
          onUpdatePost={onUpdatePost}
          onDeletePost={onDeletePost}
          onNotice={showNotice}
        />
      )}
    </section>
  );
}
