import crypto from 'node:crypto';
import { isFirebaseWriteConfigured, rtdbDelete, rtdbPut } from '../scripts/firebase-rtdb.mjs';

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 32 * 1024) {
      throw new Error('Payload quá lớn.');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function hashEndpoint(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 32);
}

function validateSubscription(sub) {
  if (!sub || typeof sub !== 'object') return 'Thiếu thông tin subscription.';
  const endpoint = String(sub.endpoint || '').trim();
  const p256dh = String(sub.keys?.p256dh || '').trim();
  const auth = String(sub.keys?.auth || '').trim();

  if (!endpoint || endpoint.length > 2048) return 'Endpoint push không hợp lệ.';
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return 'Endpoint push phải dùng HTTPS.';
  } catch {
    return 'Endpoint push không đúng định dạng URL.';
  }
  if (!p256dh || !auth || p256dh.length > 512 || auth.length > 256) {
    return 'Thiếu khóa mã hóa Web Push (p256dh / auth).';
  }

  return null;
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'GET, POST, DELETE, OPTIONS');
    res.end();
    return;
  }

  const vapidPublicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const firebaseReady = isFirebaseWriteConfigured();

  if (method === 'GET') {
    sendJson(res, 200, {
      configured: Boolean(vapidPublicKey && firebaseReady),
      publicKey: vapidPublicKey || null,
    });
    return;
  }

  if (!vapidPublicKey || !firebaseReady) {
    sendJson(res, 503, {
      ok: false,
      error:
        'Server chưa cấu hình đủ VAPID_PUBLIC_KEY, FIREBASE_DATABASE_URL và FIREBASE_SERVICE_ACCOUNT_JSON trên Vercel.',
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: `JSON không hợp lệ: ${err.message}` });
    return;
  }

  if (method === 'POST') {
    const sub = body?.subscription;
    const validationErr = validateSubscription(sub);
    if (validationErr) {
      sendJson(res, 400, { ok: false, error: validationErr });
      return;
    }

    const endpoint = String(sub.endpoint).trim();
    const id = hashEndpoint(endpoint);
    const nowIso = new Date().toISOString();

    const record = {
      id,
      endpoint,
      expirationTime: sub.expirationTime ?? null,
      keys: {
        p256dh: String(sub.keys.p256dh).trim(),
        auth: String(sub.keys.auth).trim(),
      },
      userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
      updatedAt: nowIso,
    };

    try {
      await rtdbPut(`private/pushSubscriptions/${id}`, record);
      sendJson(res, 200, { ok: true, id });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: `Không lưu được subscription: ${err.message}` });
    }
    return;
  }

  if (method === 'DELETE') {
    const endpoint = String(body?.endpoint || body?.subscription?.endpoint || '').trim();
    if (!endpoint) {
      sendJson(res, 400, { ok: false, error: 'Thiếu endpoint cần hủy đăng ký.' });
      return;
    }

    const id = hashEndpoint(endpoint);
    try {
      await rtdbDelete(`private/pushSubscriptions/${id}`);
      sendJson(res, 200, { ok: true, id });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: `Không xóa được subscription: ${err.message}` });
    }
    return;
  }

  res.setHeader('Allow', 'GET, POST, DELETE, OPTIONS');
  sendJson(res, 405, { ok: false, error: `Method ${method} không được hỗ trợ.` });
}
