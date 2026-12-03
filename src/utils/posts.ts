import { parseLocationKey } from '../data/locations';
import { AdminPost, CustomerProfile } from '../types';

export interface ActivatedLocationEntry {
  key: string;
  state: string;
  district: string;
  mandal: string;
  village: string;
}

export interface ActivatedLocationHierarchy {
  entries: ActivatedLocationEntry[];
  states: string[];
  districtsByState: Record<string, string[]>;
  mandalsByStateDistrict: Record<string, string[]>;
  villagesByStateDistrictMandal: Record<string, string[]>;
}

export function encodePostLocationKey(
  state: string,
  district: string,
  mandal?: string,
  village?: string
): string {
  const s = state.trim();
  const d = district.trim();
  const m = mandal?.trim() || '';
  const v = village?.trim() || '';
  if (m && v) return `${s}|||${d}|||${m}|||${v}`;
  if (m) return `${s}|||${d}|||${m}`;
  return `${s}|||${d}`;
}

export function decodePostLocationKey(key: string): {
  state: string;
  district: string;
  mandal?: string;
  village?: string;
} | null {
  const parts = key.split('|||').map((p) => p.trim());
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  if (parts.length >= 4 && parts[2] && parts[3]) {
    return { state: parts[0], district: parts[1], mandal: parts[2], village: parts[3] };
  }
  if (parts.length >= 3 && parts[2]) {
    return { state: parts[0], district: parts[1], mandal: parts[2] };
  }
  return { state: parts[0], district: parts[1] };
}

export function formatPostLocationLabel(key: string): string {
  const parsed = decodePostLocationKey(key);
  if (!parsed) return key;
  if (parsed.village && parsed.mandal) {
    return `${parsed.village} (${parsed.mandal}, ${parsed.district})`;
  }
  if (parsed.mandal) {
    return `${parsed.mandal} Mandal (Entire Mandal · ${parsed.district})`;
  }
  return `${parsed.district} (Entire District)`;
}

export function buildActivatedLocationHierarchy(
  activatedKeys: string[]
): ActivatedLocationHierarchy {
  const entries: ActivatedLocationEntry[] = [];
  const stateSet = new Set<string>();
  const districtsMap: Record<string, Set<string>> = {};
  const mandalsMap: Record<string, Set<string>> = {};
  const villagesMap: Record<string, Set<string>> = {};

  for (const key of activatedKeys) {
    const parsed = parseLocationKey(key);
    if (!parsed) continue;
    entries.push({ key, ...parsed });
    stateSet.add(parsed.state);

    if (!districtsMap[parsed.state]) districtsMap[parsed.state] = new Set();
    districtsMap[parsed.state].add(parsed.district);

    const sdKey = `${parsed.state}|||${parsed.district}`;
    if (!mandalsMap[sdKey]) mandalsMap[sdKey] = new Set();
    mandalsMap[sdKey].add(parsed.mandal);

    const sdmKey = `${parsed.state}|||${parsed.district}|||${parsed.mandal}`;
    if (!villagesMap[sdmKey]) villagesMap[sdmKey] = new Set();
    villagesMap[sdmKey].add(parsed.village);
  }

  const sortAlpha = (vals: Iterable<string>) =>
    Array.from(vals).sort((a, b) => a.localeCompare(b));

  const districtsByState: Record<string, string[]> = {};
  for (const [k, set] of Object.entries(districtsMap)) {
    districtsByState[k] = sortAlpha(set);
  }

  const mandalsByStateDistrict: Record<string, string[]> = {};
  for (const [k, set] of Object.entries(mandalsMap)) {
    mandalsByStateDistrict[k] = sortAlpha(set);
  }

  const villagesByStateDistrictMandal: Record<string, string[]> = {};
  for (const [k, set] of Object.entries(villagesMap)) {
    villagesByStateDistrictMandal[k] = sortAlpha(set);
  }

  entries.sort((a, b) => a.village.localeCompare(b.village));

  return {
    entries,
    states: sortAlpha(stateSet),
    districtsByState,
    mandalsByStateDistrict,
    villagesByStateDistrictMandal,
  };
}

export function doesPostMatchCustomerLocation(
  post: AdminPost,
  profile: CustomerProfile
): boolean {
  if (post.isActive === false) return false;
  if (post.allLocations) return true;

  const pState = profile.state.trim().toLowerCase();
  const pDistrict = profile.district.trim().toLowerCase();
  const pMandal = profile.mandal.trim().toLowerCase();
  const pVillage = profile.village.trim().toLowerCase();

  if (!pDistrict) return false;

  for (const key of post.targetLocationKeys) {
    const target = decodePostLocationKey(key);
    if (!target) continue;

    const tState = target.state.trim().toLowerCase();
    const tDistrict = target.district.trim().toLowerCase();
    const tMandal = target.mandal?.trim().toLowerCase() || '';
    const tVillage = target.village?.trim().toLowerCase() || '';

    if (tState && pState && tState !== pState) continue;
    if (tDistrict !== pDistrict) continue;

    // District only -> entire district
    if (!tMandal) return true;

    if (tMandal !== pMandal) continue;

    // District + Mandal -> entire mandal
    if (!tVillage) return true;

    // District + Mandal + Village -> specific village
    if (tVillage === pVillage) return true;
  }

  return false;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxBytes = 280000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    const attempts: { maxDim: number; quality: number }[] = [
      { maxDim: 1080, quality: 0.82 },
      { maxDim: 900, quality: 0.72 },
      { maxDim: 720, quality: 0.65 },
      { maxDim: 560, quality: 0.55 },
    ];

    for (const { maxDim, quality } of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= maxBytes) {
        return dataUrl;
      }
    }

    throw new Error('Image is too large even after compression. Please pick a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
