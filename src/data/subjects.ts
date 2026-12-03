import { PromoCode, SupplyItem } from '../types';

export const DEFAULT_SUPPLY_ITEMS: SupplyItem[] = [
  {
    id: 'mutton',
    name: 'Mutton',
    unitLabel: '1 kg',
    unitShort: 'kg',
    unitType: 'kg',
    defaultPrice: 600,
    defaultStep: 0.5,
  },
  {
    id: 'chicken',
    name: 'Chicken',
    unitLabel: '1 kg',
    unitShort: 'kg',
    unitType: 'kg',
    defaultPrice: 260,
    defaultStep: 0.5,
  },
  {
    id: 'fish',
    name: 'Fish',
    unitLabel: '1 kg',
    unitShort: 'kg',
    unitType: 'kg',
    defaultPrice: 380,
    defaultStep: 0.5,
  },
  {
    id: 'prawns',
    name: 'Prawns',
    unitLabel: '1 unit',
    unitShort: 'unit',
    unitType: 'unit',
    defaultPrice: 450,
    defaultStep: 1,
  },
  {
    id: 'eggs',
    name: 'Eggs',
    unitLabel: '1 piece',
    unitShort: 'piece',
    unitType: 'piece',
    defaultPrice: 8,
    defaultStep: 1,
  },
];

export const PROMO_CODES: PromoCode[] = [
  {
    code: 'SAVE10',
    type: 'percent',
    value: 10,
    description: '10% off on order',
  },
  {
    code: 'FLAT50',
    type: 'flat',
    value: 50,
    description: '50 Rs off on order',
  },
  {
    code: 'FRESH100',
    type: 'flat',
    value: 100,
    description: '100 Rs off on order',
  },
];
