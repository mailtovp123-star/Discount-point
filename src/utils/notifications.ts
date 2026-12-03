export type AppNotificationKind =
  | 'customer-received'
  | 'customer-ready'
  | 'supplier-new-order';

export interface AppToastNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  message: string;
  orderId?: string;
  secretKey?: string;
  createdAt: number;
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function bindNotificationAudioUnlock(): () => void {
  if (typeof window === 'undefined' || audioUnlockBound) {
    return () => {};
  }
  audioUnlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('keydown', unlock);
    audioUnlockBound = false;
  };
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number,
  wave: OscillatorType = 'sine'
): void {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

export function playNotificationSound(kind: AppNotificationKind): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const triggerTones = () => {
      if (kind === 'customer-received') {
        // Warm two-note confirmation chime (C5 -> E5)
        scheduleTone(ctx, 523.25, 0, 0.22, 0.22, 'triangle');
        scheduleTone(ctx, 659.25, 0.14, 0.3, 0.24, 'triangle');
      } else if (kind === 'customer-ready') {
        // Uplifting three-note ready chime (C5 -> E5 -> G5)
        scheduleTone(ctx, 523.25, 0, 0.18, 0.22, 'triangle');
        scheduleTone(ctx, 659.25, 0.12, 0.2, 0.24, 'triangle');
        scheduleTone(ctx, 783.99, 0.24, 0.36, 0.26, 'triangle');
      } else {
        // Distinct supplier incoming-order double bell (G5 -> C6, twice)
        scheduleTone(ctx, 783.99, 0, 0.16, 0.25, 'sine');
        scheduleTone(ctx, 1046.5, 0.11, 0.22, 0.28, 'sine');
        scheduleTone(ctx, 783.99, 0.38, 0.16, 0.25, 'sine');
        scheduleTone(ctx, 1046.5, 0.49, 0.28, 0.28, 'sine');
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(triggerTones)
        .catch(() => {});
    } else {
      triggerTones();
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'supplier-new-order') {
        navigator.vibrate([150, 70, 150]);
      } else {
        navigator.vibrate([100, 50, 100]);
      }
    }
  } catch {
    // Ignore audio playback errors in restricted environments
  }
}

export function requestBrowserNotificationPermission(): void {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
  } catch {
    // Ignore in environments that block Notification API
  }
}

export async function showBrowserNotification(
  title: string,
  body: string,
  tag: string,
  onClick?: () => void
): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    if ('serviceWorker' in navigator) {
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
        ]);
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag,
          });
          return;
        }
      } catch {
        // Fallback to window.Notification
      }
    }

    const notif = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore
      }
      onClick?.();
      notif.close();
    };
  } catch {
    // Ignore browser notification failures
  }
}
