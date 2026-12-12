import { isFirebaseConfigured, registerFcmDevice } from './firebaseSync';

export interface AlertResult {
  ok: boolean;
  msg: string;
}

export async function initSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export function playAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay restrictions
  }
}

export async function localNotify(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  playAlertChime();
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = await navigator.serviceWorker?.getRegistration('/sw.js');
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        requireInteraction: true,
      });
      return true;
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, {
      body,
      icon: '/icon-192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function enableAlerts(shopId: string): Promise<AlertResult> {
  await initSW();

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      msg: 'Browser notifications unavailable here. In-app freshness alerts remain active.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return {
        ok: false,
        msg: 'Could not request notification permission. In-app alerts remain active.',
      };
    }
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      msg: 'Notification permission blocked in browser settings. In-app alerts remain active.',
    };
  }

  if (isFirebaseConfigured) {
    const fcm = await registerFcmDevice(shopId);
    if (fcm.ok) {
      return {
        ok: true,
        msg: 'Phone push (FCM) and local shelf-life alerts are enabled.',
      };
    }
    return {
      ok: true,
      msg: `Local alerts enabled. (${fcm.reason})`,
    };
  }

  return {
    ok: true,
    msg: 'Local alerts enabled for 75% Flash Discount and 95% Expired batches.',
  };
}

export async function sendTestAlert(): Promise<AlertResult> {
  const title = 'TaazaOps Test Alert';
  const body = 'Shelf-life alert check: Rasgulla batch hit 75% — tap to make a clearance poster!';
  const delivered = await localNotify(title, body, `test-${Date.now()}`);

  if (delivered) {
    return {
      ok: true,
      msg: 'Test notification sent to your device!',
    };
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    return {
      ok: false,
      msg: 'Tap "Enable Alerts" first to allow OS notifications (in-app alert banner triggered).',
    };
  }

  return {
    ok: true,
    msg: 'Test alert triggered in-app (OS popup blocked or unsupported in this browser).',
  };
}

export async function keepAwake(): Promise<void> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<unknown> };
    };
    if (nav.wakeLock && document.visibilityState === 'visible') {
      await nav.wakeLock.request('screen');
    }
  } catch {
    // Wake lock is optional and only works in visible secure contexts
  }
}
