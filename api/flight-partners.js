import { CONFIG, resolvePartnerDirectoryInfo } from '../scripts/config.mjs';
import {
  isFirebaseWriteConfigured,
  rtdbGet,
  rtdbPatch,
  rtdbPut,
} from '../scripts/firebase-rtdb.mjs';
import {
  fetchPartnerBookingOptions,
  fetchSerpApiAccount,
  hashTokenKey,
  isSerpApiConfigured,
  sanitizeFirebaseKey,
} from '../scripts/serpapi-client.mjs';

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
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function isPartnerCacheFresh(cached) {
  if (!cached || !cached.fetchedAt) return false;
  const fetchedMs = Date.parse(cached.fetchedAt);
  if (!Number.isFinite(fetchedMs)) return false;
  return Date.now() - fetchedMs < CONFIG.serpapi.partnerCacheTtlMs;
}

/**
 * Chuẩn hóa dữ liệu cache cũ/mới: loại bỏ hãng bay trực tiếp, bảo đảm luôn có logo & link trực tiếp của đối tác.
 */
function normalizeThirdPartyCachePayload(cached, airlineName = '') {
  const airlineLower = String(airlineName || '').trim().toLowerCase();
  const rawOptions = Array.isArray(cached?.options) ? cached.options : [];
  const filtered = rawOptions
    .filter((opt) => {
      if (!opt || opt.isAirline) return false;
      const seller = String(opt.bookWith || '').trim().toLowerCase();
      if (!seller) return false;
      if (airlineLower && (seller === airlineLower || seller.includes(airlineLower))) return false;
      return true;
    })
    .map((opt) => {
      const info = resolvePartnerDirectoryInfo(opt.bookWith, opt.url);
      return {
        bookWith: opt.bookWith,
        isAirline: false,
        priceVnd: Math.round(Number(opt.priceVnd) || 0),
        url: info.url,
        domain: opt.domain || info.domain,
        logoUrl: opt.logoUrl || info.logoUrl,
        optionTitle: opt.optionTitle || '',
        baggagePrices: Array.isArray(opt.baggagePrices) ? opt.baggagePrices : [],
        phone: opt.phone || '',
      };
    })
    .filter((opt) => opt.priceVnd > 0)
    .sort((a, b) => a.priceVnd - b.priceVnd);

  return {
    fetchedAt: cached.fetchedAt,
    expiresAt: cached.expiresAt,
    cachedBySerpApi: Boolean(cached.cachedBySerpApi),
    isDemo: Boolean(cached.isDemo),
    options: filtered,
  };
}

export default async function handler(req, res) {
  const method = (req.method || 'POST').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end();
    return;
  }

  if (method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(res, 405, { ok: false, error: `Method ${method} không được hỗ trợ.` });
    return;
  }

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Payload JSON không hợp lệ.' });
    return;
  }

  const bookingToken = String(body.bookingToken || '').trim();
  const departureId = String(body.departureId || '').trim().toUpperCase();
  const arrivalId = String(body.arrivalId || '').trim().toUpperCase();
  const outboundDate = String(body.outboundDate || '').trim();
  const airlineName = String(body.airlineName || '').trim();
  const forceRefresh = Boolean(body.forceRefresh);
  const safeKey = sanitizeFirebaseKey(body.flightKey || '') || `tok_${hashTokenKey(bookingToken)}`;

  if (!bookingToken) {
    sendJson(res, 400, {
      ok: false,
      error: 'Chuyến bay này không có booking_token từ SerpApi để so sánh đại lý.',
    });
    return;
  }

  const firebaseReady = isFirebaseWriteConfigured();
  const serpConfigured = isSerpApiConfigured();

  // 1. Ưu tiên trả từ cache 24h trên Firebase (0 quota)
  if (!forceRefresh && firebaseReady) {
    const cached = await rtdbGet(`partnerPrices/${safeKey}`).catch(() => null);
    if (isPartnerCacheFresh(cached)) {
      const normalized = normalizeThirdPartyCachePayload(cached, airlineName);
      const quota = serpConfigured ? await fetchSerpApiAccount().catch(() => null) : null;
      sendJson(res, 200, {
        ok: true,
        fromCache: true,
        quotaUsed: 0,
        flightKey: safeKey,
        data: normalized,
        quota,
      });
      return;
    }
  }

  // Hỗ trợ xem thử nếu là token demo (chỉ trả về các đại lý thứ 3 với link trực tiếp + logo)
  if (bookingToken.startsWith('DEMO_TOKEN_')) {
    const nowIso = new Date().toISOString();
    const basePrice = Math.max(850000, Math.round(Number(body.priceVnd) || 1150000));
    const agencies = [
      { bookWith: 'Trip.com', delta: -30000, baggagePrices: ['7kg xách tay'] },
      { bookWith: 'Traveloka', delta: 15000, baggagePrices: ['7kg xách tay'] },
      { bookWith: 'Agoda', delta: 55000, baggagePrices: [] },
      { bookWith: 'Gotogate', delta: 90000, baggagePrices: [] },
    ];
    sendJson(res, 200, {
      ok: true,
      fromCache: false,
      quotaUsed: 0,
      flightKey: safeKey,
      data: {
        fetchedAt: nowIso,
        expiresAt: new Date(Date.now() + CONFIG.serpapi.partnerCacheTtlMs).toISOString(),
        cachedBySerpApi: false,
        isDemo: true,
        options: agencies
          .map((ag) => {
            const info = resolvePartnerDirectoryInfo(ag.bookWith);
            return {
              bookWith: ag.bookWith,
              isAirline: false,
              priceVnd: Math.max(700000, basePrice + ag.delta),
              url: info.url,
              domain: info.domain,
              logoUrl: info.logoUrl,
              optionTitle: '',
              baggagePrices: ag.baggagePrices,
            };
          })
          .sort((a, b) => a.priceVnd - b.priceVnd),
      },
      quota: null,
    });
    return;
  }

  if (!serpConfigured) {
    sendJson(res, 503, {
      ok: false,
      configured: false,
      error: 'Server chưa cấu hình SERPAPI_API_KEY để tra cứu giá các bên đối tác.',
    });
    return;
  }

  // 2. Kiểm tra quota thật trước khi gọi SerpApi (0 quota)
  const accountBefore = await fetchSerpApiAccount().catch(() => null);
  if (
    accountBefore &&
    Number.isFinite(accountBefore.totalSearchesLeft) &&
    accountBefore.totalSearchesLeft < 1
  ) {
    sendJson(res, 429, {
      ok: false,
      code: 'QUOTA_EXCEEDED',
      quota: accountBefore,
      error: `Đã hết quota SerpApi trong tháng (${accountBefore.thisMonthUsage}/${accountBefore.searchesPerMonth}).`,
    });
    return;
  }

  // 3. Gọi SerpApi lấy booking_options, lọc chỉ giữ đại lý thứ 3 & phân giải link trực tiếp
  try {
    const partnerData = await fetchPartnerBookingOptions({
      bookingToken,
      departureId,
      arrivalId,
      outboundDate,
      airlineName,
    });

    const quotaUsed = partnerData.cachedBySerpApi ? 0 : 1;

    if (firebaseReady) {
      await rtdbPut(`partnerPrices/${safeKey}`, partnerData).catch(() => {});
    }

    const accountAfter = await fetchSerpApiAccount().catch(() => accountBefore);
    if (firebaseReady && accountAfter) {
      await rtdbPatch('index', { quota: accountAfter }).catch(() => {});
    }

    sendJson(res, 200, {
      ok: true,
      fromCache: false,
      quotaUsed,
      flightKey: safeKey,
      data: partnerData,
      quota: accountAfter,
    });
  } catch (err) {
    sendJson(res, 502, {
      ok: false,
      error: `Không tra cứu được giá đại lý từ SerpApi: ${err.message}`,
    });
  }
}
