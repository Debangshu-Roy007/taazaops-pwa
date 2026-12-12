// Runs every 15 min on GitHub Actions (free Spark plan). Sends FCM push at 75% and 95% shelf life without duplicates.
const admin = require('firebase-admin');

admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
});
const db = admin.firestore();

async function push(shopId, title, body) {
  const s = await db.collection('devices').where('shopId', '==', shopId).get();
  const tokens = s.docs.map((d) => d.id);
  if (!tokens.length) return;
  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    data: { title, body },
    android: { priority: 'high' },
  });
  await Promise.all(
    res.responses.map((r, i) =>
      !r.success && /not-registered|invalid-registration/.test((r.error && r.error.code) || '')
        ? db.collection('devices').doc(tokens[i]).delete()
        : null
    )
  );
}

(async () => {
  const now = Date.now();
  const snap = await db.collection('batches').where('qty', '>', 0).get();
  for (const doc of snap.docs) {
    const b = doc.data();
    const pct = ((now - b.createdAt) / (b.expiresAt - b.createdAt)) * 100;
    if (pct >= 95 && !b.pushed95) {
      await push(b.shopId, 'EXPIRED: ' + b.name, b.qty + ' units past shelf life. Remove and log waste.');
      await doc.ref.update({ pushed95: true, pushed75: true });
    } else if (pct >= 75 && !b.pushed75) {
      await push(b.shopId, 'Flash discount: ' + b.name, b.qty + ' units left. Make a poster!');
      await doc.ref.update({ pushed75: true });
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
