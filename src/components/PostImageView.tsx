import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  PostImageAspect,
  PostImageFit,
  PostImagePosition,
} from '../types';

export interface PostImageAdjustment {
  imageFit: PostImageFit;
  imageAspect: PostImageAspect;
  imagePosition: PostImagePosition;
  imageZoom: number;
}

export const DEFAULT_IMAGE_ADJUSTMENT: PostImageAdjustment = {
  imageFit: 'cover',
  imageAspect: 'auto',
  imagePosition: 'center',
  imageZoom: 1,
};

const ASPECT_CLASS_MAP: Record<PostImageAspect, string> = {
  auto: 'max-h-72',
  '16:9': 'aspect-video',
  '4:3': 'aspect-[4/3]',
  '1:1': 'aspect-square',
};

const FIT_CLASS_MAP: Record<PostImageFit, string> = {
  cover: 'object-cover',
  contain: 'object-contain',
};

const POSITION_CLASS_MAP: Record<PostImagePosition, string> = {
  center: 'object-center',
  top: 'object-top',
  bottom: 'object-bottom',
  left: 'object-left',
  right: 'object-right',
};

const ORIGIN_CLASS_MAP: Record<PostImagePosition, string> = {
  center: 'origin-center',
  top: 'origin-top',
  bottom: 'origin-bottom',
  left: 'origin-left',
  right: 'origin-right',
};

export const IMAGE_ZOOM_OPTIONS = [1, 1.1, 1.25, 1.5, 1.75, 2] as const;

function getZoomClass(zoom?: number): string {
  const z = typeof zoom === 'number' ? zoom : 1;
  if (z >= 1.9) return 'scale-200';
  if (z >= 1.65) return 'scale-[1.75]';
  if (z >= 1.4) return 'scale-150';
  if (z >= 1.2) return 'scale-125';
  if (z >= 1.05) return 'scale-110';
  return 'scale-100';
}

interface PostImageDisplayProps {
  src: string;
  alt: string;
  imageFit?: PostImageFit;
  imageAspect?: PostImageAspect;
  imagePosition?: PostImagePosition;
  imageZoom?: number;
  containerClassName?: string;
}

export function PostImageDisplay({
  src,
  alt,
  imageFit = 'cover',
  imageAspect = 'auto',
  imagePosition = 'center',
  imageZoom = 1,
  containerClassName = 'bg-slate-100',
}: PostImageDisplayProps) {
  const aspectClass = ASPECT_CLASS_MAP[imageAspect] || ASPECT_CLASS_MAP.auto;
  const fitClass = FIT_CLASS_MAP[imageFit] || FIT_CLASS_MAP.cover;
  const posClass = POSITION_CLASS_MAP[imagePosition] || POSITION_CLASS_MAP.center;
  const originClass = ORIGIN_CLASS_MAP[imagePosition] || ORIGIN_CLASS_MAP.center;
  const zoomClass = getZoomClass(imageZoom);

  return (
    <div className={`w-full overflow-hidden ${aspectClass} ${containerClassName}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`w-full ${
          imageAspect === 'auto' ? 'max-h-72' : 'h-full'
        } ${fitClass} ${posClass} ${originClass} ${zoomClass} transition-transform duration-200`}
      />
    </div>
  );
}

interface PostImageAdjustControlsProps {
  imageUrl: string;
  value: PostImageAdjustment;
  onChange: (next: PostImageAdjustment) => void;
}

export function PostImageAdjustControls({
  imageUrl,
  value,
  onChange,
}: PostImageAdjustControlsProps) {
  if (!imageUrl) return null;

  const isDefault =
    value.imageFit === 'cover' &&
    value.imageAspect === 'auto' &&
    value.imagePosition === 'center' &&
    value.imageZoom === 1;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <SlidersHorizontal className="w-3.5 h-3.5 text-rose-600" />
          <span>Adjust Image</span>
        </span>
        {!isDefault && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_IMAGE_ADJUSTMENT })}
            className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Live Preview */}
      <div className="max-w-sm mx-auto rounded-xl border border-slate-200 overflow-hidden bg-slate-900/5 shadow-xs">
        <PostImageDisplay
          src={imageUrl}
          alt="Adjusted preview"
          imageFit={value.imageFit}
          imageAspect={value.imageAspect}
          imagePosition={value.imagePosition}
          imageZoom={value.imageZoom}
        />
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Frame Size / Aspect */}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-600">Frame Size</div>
          <div className="grid grid-cols-4 gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: '16:9', label: '16:9' },
                { id: '4:3', label: '4:3' },
                { id: '1:1', label: '1:1' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...value, imageAspect: opt.id })}
                className={`h-7 rounded-lg text-[11px] font-semibold transition ${
                  value.imageAspect === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fit Mode */}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-600">Image Fit</div>
          <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'cover', label: 'Fill (Crop)' },
                { id: 'contain', label: 'Full Image' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...value, imageFit: opt.id })}
                className={`h-7 rounded-lg text-[11px] font-semibold transition ${
                  value.imageFit === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Position / Alignment */}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-600">Focus Position</div>
          <div className="grid grid-cols-5 gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'center', label: 'Center' },
                { id: 'top', label: 'Top' },
                { id: 'bottom', label: 'Bottom' },
                { id: 'left', label: 'Left' },
                { id: 'right', label: 'Right' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...value, imagePosition: opt.id })}
                className={`h-7 rounded-lg text-[10px] font-semibold transition ${
                  value.imagePosition === opt.id
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoom Level */}
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-600">
            Zoom ({value.imageZoom}x)
          </div>
          <div className="grid grid-cols-6 gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {IMAGE_ZOOM_OPTIONS.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => onChange({ ...value, imageZoom: z })}
                className={`h-7 rounded-lg text-[10px] font-semibold tabular-nums transition ${
                  value.imageZoom === z
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
