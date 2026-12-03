import { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  DEFAULT_MAP_CENTER,
  LatLngPoint,
  parseCoordinates,
} from '../utils/maps';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function MapStatusNotice() {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="p-3 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl">
        Interactive map preview could not load right now. You can still paste a Google Maps link above.
      </div>
    );
  }
  return null;
}

interface GoogleMapPickerProps {
  value: string;
  onSelectLocation: (coordsText: string) => void;
}

export function GoogleMapPicker({ value, onSelectLocation }: GoogleMapPickerProps) {
  const parsed = parseCoordinates(value);
  const [pinPos, setPinPos] = useState<LatLngPoint>(parsed || DEFAULT_MAP_CENTER);
  const [centerPos, setCenterPos] = useState<LatLngPoint>(parsed || DEFAULT_MAP_CENTER);

  useEffect(() => {
    if (parsed) {
      setPinPos(parsed);
      setCenterPos(parsed);
    }
  }, [parsed?.lat, parsed?.lng]);

  const handleMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail.latLng;
    if (!latLng) return;
    const next = { lat: latLng.lat, lng: latLng.lng };
    setPinPos(next);
    onSelectLocation(`${next.lat.toFixed(6)}, ${next.lng.toFixed(6)}`);
  };

  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800">
        <p className="font-semibold">
          Google Maps key is not configured yet. You can paste a Google Maps link or coordinates above.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
      <div className="text-[11px] font-semibold text-slate-700">
        Tap anywhere on the Google Map to drop your shop pin
      </div>

      <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="IN">
        <MapStatusNotice />
        <div className="w-full h-56 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={centerPos}
            center={centerPos}
            defaultZoom={parsed ? 15 : 8}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            onClick={handleMapClick}
            onCameraChanged={(ev) => setCenterPos(ev.detail.center)}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={pinPos} title="Supplier Location">
              <Pin background="#FF1F2D" borderColor="#B91C1C" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          </GoogleMap>
        </div>
      </APIProvider>
    </div>
  );
}
