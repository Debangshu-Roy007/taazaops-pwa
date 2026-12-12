import type { Batch } from './types';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const vapidKey = import.meta.env.VITE_VAPID_KEY || '';

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let cachedApp: import('firebase/app').FirebaseApp | null = null;

async function getFirebaseApp() {
  if (!isFirebaseConfigured) return null;
  if (cachedApp) return cachedApp;
  const { initializeApp, getApps } = await import('firebase/app');
  cachedApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return cachedApp;
}

export async function syncBatchToCloud(batch: Batch, shopId: string): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    const app = await getFirebaseApp();
    if (!app) return;
    const { getFirestore, doc, setDoc } = await import('firebase/firestore');
    const db = getFirestore(app);
    await setDoc(
      doc(db, 'batches', batch.id),
      {
        ...batch,
        shopId,
        pushed75: batch.pushed75 ?? batch.alerted75,
        pushed95: batch.pushed95 ?? batch.alerted95,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // Offline or unconfigured: localStorage remains authoritative
  }
}

export async function syncAllBatchesToCloud(
  batches: Batch[],
  shopId: string
): Promise<void> {
  if (!isFirebaseConfigured || !batches.length) return;
  await Promise.all(batches.map((b) => syncBatchToCloud(b, shopId)));
}

export async function registerFcmDevice(shopId: string): Promise<{
  ok: boolean;
  token?: string;
  reason?: string;
}> {
  if (!isFirebaseConfigured || !vapidKey) {
    return { ok: false, reason: 'Firebase FCM keys not configured (offline local alerts active).' };
  }
  try {
    const app = await getFirebaseApp();
    if (!app) return { ok: false, reason: 'Firebase app unavailable.' };
    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    if (!(await isSupported())) {
      return { ok: false, reason: 'Push messaging is not supported in this browser.' };
    }
    const swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });
    if (!token) {
      return { ok: false, reason: 'Could not retrieve FCM token.' };
    }
    const { getFirestore, doc, setDoc } = await import('firebase/firestore');
    const db = getFirestore(app);
    await setDoc(
      doc(db, 'devices', token),
      { shopId, updatedAt: Date.now(), platform: navigator.userAgent },
      { merge: true }
    );
    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'FCM registration failed.',
    };
  }
}
