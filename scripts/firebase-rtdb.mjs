import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');

const DEFAULT_ROOT_PATH = 'saleflight';
const GOOGLE_TOKEN_SCOPES = [
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

let cachedToken = {
  accessToken: null,
  expiresAtMs: 0,
  clientEmail: null,
};

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getFirebaseDatabaseUrl() {
  return (process.env.FIREBASE_DATABASE_URL || '').trim().replace(/\/+$/, '');
}

export function getFirebaseRootPath() {
  return (process.env.FIREBASE_ROOT_PATH || DEFAULT_ROOT_PATH).trim().replace(/^\/+|\/+$/g, '') || DEFAULT_ROOT_PATH;
}

export function isFirebaseConfigured() {
  return Boolean(getFirebaseDatabaseUrl());
}

export function isFirebaseWriteConfigured() {
  return Boolean(getFirebaseDatabaseUrl() && (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim());
}

export async function parseServiceAccountConfig(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) {
    throw new Error('Thiếu biến môi trường FIREBASE_SERVICE_ACCOUNT_JSON.');
  }

  let jsonText = raw;

  // Hỗ trợ 3 định dạng tiện lợi: JSON trực tiếp, Base64 của JSON, hoặc đường dẫn file .json trên máy local
  if (!raw.startsWith('{')) {
    let parsedFromBase64 = false;
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        jsonText = decoded;
        parsedFromBase64 = true;
      }
    } catch {
      // Thử đọc như đường dẫn file bên dưới
    }

    if (!parsedFromBase64) {
      const resolvedPath = path.isAbsolute(raw) ? raw : path.resolve(ROOT_DIR, raw);
      jsonText = await fs.readFile(resolvedPath, 'utf8');
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`FIREBASE_SERVICE_ACCOUNT_JSON không đúng định dạng JSON: ${err.message}`);
  }

  if (!parsed?.client_email || !parsed?.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON thiếu trường client_email hoặc private_key.');
  }

  return {
    clientEmail: String(parsed.client_email),
    privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
    tokenUri: String(parsed.token_uri || 'https://oauth2.googleapis.com/token'),
  };
}

export function createServiceAccountJwt(serviceAccount, nowSec = Math.floor(Date.now() / 1000)) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: serviceAccount.clientEmail,
    scope: GOOGLE_TOKEN_SCOPES,
    aud: serviceAccount.tokenUri,
    iat: nowSec,
    exp: nowSec + 3600,
  };

  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(serviceAccount.privateKey);

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

export async function getGoogleAccessToken() {
  const serviceAccount = await parseServiceAccountConfig(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const nowMs = Date.now();

  if (
    cachedToken.accessToken &&
    cachedToken.clientEmail === serviceAccount.clientEmail &&
    cachedToken.expiresAtMs - 60_000 > nowMs
  ) {
    return cachedToken.accessToken;
  }

  const assertion = createServiceAccountJwt(serviceAccount, Math.floor(nowMs / 1000));
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch(serviceAccount.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    const detail = data?.error_description || data?.error || res.statusText;
    throw new Error(`Không lấy được Google OAuth2 access token (HTTP ${res.status}): ${detail}`);
  }

  const expiresInSec = Number(data.expires_in) || 3600;
  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
    clientEmail: serviceAccount.clientEmail,
  };

  return cachedToken.accessToken;
}

export function resetCachedToken() {
  cachedToken = { accessToken: null, expiresAtMs: 0, clientEmail: null };
}

function buildNodeUrl(subPath) {
  const baseUrl = getFirebaseDatabaseUrl();
  if (!baseUrl) {
    throw new Error('Thiếu biến môi trường FIREBASE_DATABASE_URL.');
  }
  const rootPath = getFirebaseRootPath();
  const cleanSub = String(subPath || '').trim().replace(/^\/+|\/+$/g, '');
  const fullPath = cleanSub ? `${rootPath}/${cleanSub}` : rootPath;
  return `${baseUrl}/${fullPath}.json`;
}

async function rtdbRequest(method, subPath, { body, requireAuth = false, retries = 2 } = {}) {
  const url = buildNodeUrl(subPath);
  const useAuth = requireAuth || Boolean((process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim());

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const headers = {
        Accept: 'application/json',
      };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (useAuth) {
        const token = await getGoogleAccessToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
      });

      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await sleep(700 * (attempt + 1));
        continue;
      }

      const text = await res.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }

      if (!res.ok) {
        const detail = typeof data === 'object' && data?.error ? data.error : text || res.statusText;
        throw new Error(`Firebase RTDB ${method} /${subPath} HTTP ${res.status}: ${detail}`);
      }

      return data;
    } catch (err) {
      if (attempt < retries) {
        await sleep(700 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}

export async function rtdbGet(subPath, options = {}) {
  return rtdbRequest('GET', subPath, options);
}

export async function rtdbPut(subPath, payload) {
  return rtdbRequest('PUT', subPath, { body: payload, requireAuth: true });
}

export async function rtdbDelete(subPath) {
  return rtdbRequest('DELETE', subPath, { requireAuth: true });
}

export async function writeFlightSnapshotToRtdb(snapshot) {
  const { deals = [], oneWay = { outbound: [], return: [] }, ...meta } = snapshot;

  // Ghi deals và oneWay trước, sau đó mới cập nhật meta (updatedAt) để client đọc luôn nhất quán
  await rtdbPut('deals', deals);
  await rtdbPut('oneWay', oneWay);
  await rtdbPut('meta', meta);
}

export async function readFlightSnapshotFromRtdb({ includeOneWay = true } = {}) {
  const reqs = [rtdbGet('meta'), rtdbGet('deals')];
  if (includeOneWay) reqs.push(rtdbGet('oneWay'));

  const [meta, deals, oneWay] = await Promise.all(reqs);
  if (!meta) return null;

  return {
    ...meta,
    deals: Array.isArray(deals) ? deals : [],
    oneWay: includeOneWay
      ? {
          outbound: Array.isArray(oneWay?.outbound) ? oneWay.outbound : [],
          return: Array.isArray(oneWay?.return) ? oneWay.return : [],
        }
      : { outbound: [], return: [] },
  };
}

async function loadEnvFileIfDirect() {
  const envPath = path.join(ROOT_DIR, '.env');
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined || process.env[key] === '') {
        process.env[key] = value;
      }
    }
  } catch {
    // Bỏ qua nếu không có .env
  }
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// CLI hỗ trợ đẩy nhanh dữ liệu hiện có trong public/data/*.json lên Firebase RTDB:
// `npm run firebase:migrate`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv.includes('--migrate')) {
  (async () => {
    await loadEnvFileIfDirect();
    if (!isFirebaseWriteConfigured()) {
      throw new Error(
        'Cần cấu hình FIREBASE_DATABASE_URL và FIREBASE_SERVICE_ACCOUNT_JSON trong .env trước khi migrate.'
      );
    }

    const flights = await readJsonIfExists(path.join(DATA_DIR, 'flights.json'));
    const history = await readJsonIfExists(path.join(DATA_DIR, 'history.json'));
    const notifications = await readJsonIfExists(path.join(DATA_DIR, 'notifications.json'));
    const alertState = await readJsonIfExists(path.join(DATA_DIR, 'alert-state.json'));

    if (flights) {
      await writeFlightSnapshotToRtdb(flights);
      console.log(`[Firebase RTDB] Đã đẩy flights.json -> /${getFirebaseRootPath()}/{meta,deals,oneWay}`);
    }
    if (history) {
      await rtdbPut('history', history);
      console.log(`[Firebase RTDB] Đã đẩy history.json -> /${getFirebaseRootPath()}/history`);
    }
    if (notifications) {
      await rtdbPut('notifications', notifications);
      console.log(`[Firebase RTDB] Đã đẩy notifications.json -> /${getFirebaseRootPath()}/notifications`);
    }
    if (alertState) {
      await rtdbPut('private/alertState', alertState);
      console.log(`[Firebase RTDB] Đã đẩy alert-state.json -> /${getFirebaseRootPath()}/private/alertState`);
    }

    console.log('[Firebase RTDB] Migrate hoàn tất!');
  })().catch((err) => {
    console.error('[Firebase RTDB] Lỗi migrate:', err.message);
    process.exitCode = 1;
  });
}
