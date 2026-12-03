export interface LatLngPoint {
  lat: number;
  lng: number;
}

// Default center (Telangana, India)
export const DEFAULT_MAP_CENTER: LatLngPoint = {
  lat: 17.385044,
  lng: 78.486671,
};

/**
 * Extracts lat/lng coordinates from raw "lat, lng" text or pasted Google Maps URLs.
 */
export function parseCoordinates(value?: string): LatLngPoint | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Match plain "17.2045, 79.1982"
  const plainMatch = trimmed.match(
    /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/
  );
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Match "@17.2045,79.1982" or "q=17.2045,79.1982" or "ll=17.2045,79.1982" in Google Maps URLs
  const urlCoordMatch = trimmed.match(
    /(?:@|[?&](?:q|ll|destination|center)=)(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/
  );
  if (urlCoordMatch) {
    const lat = Number(urlCoordMatch[1]);
    const lng = Number(urlCoordMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Builds a Google Maps navigation/directions link for customers.
 */
export function buildGoogleMapsDirectionsUrl(
  gpsOrUrl?: string,
  fallbackAddress?: string
): string {
  const trimmed = gpsOrUrl?.trim() || '';
  if (/^https?:\/\/(www\.)?(google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(trimmed)) {
    return trimmed;
  }

  const coords = parseCoordinates(trimmed);
  if (coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
  }

  if (fallbackAddress?.trim()) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      fallbackAddress.trim()
    )}`;
  }

  return 'https://www.google.com/maps';
}
