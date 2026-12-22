import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONFIG,
  addDaysIso,
  extractDomainFromUrl,
  extractTimeHHMM,
  formatMonthLabelVi,
  getAirlineBookingUrl,
  getAirlineLogoUrl,
  getAirlineName,
  getDefaultTargetMonth,
  getFridaysInMonth,
  getMonthDateBounds,
  getVietnamNowParts,
  inferAirlineCode,
  isIdealTime,
  isValidMonthKey,
  resolvePartnerDirectoryInfo,
} from './config.mjs';
import {
  isFirebaseWriteConfigured,
  readIndexFromRtdb,
  readMonthBundleFromRtdb,
  rtdbGet,
  rtdbPut,
  updateMonthIndexInRtdb,
  writeMonthBundleToRtdb,
} from './firebase-rtdb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'public', 'data');

export function getSerpApiKey() {
  return String(process.env.SERPAPI_API_KEY || '').trim();
}

export function isSerpApiConfigured() {
  return Boolean(getSerpApiKey());
}

export function sanitizeFirebaseKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

export function buildFlightKey({
  direction,
  departDate,
  originAirport,
  destinationAirport,
  departureTime,
  flightNumber,
  airlineCode,
}) {
  const base = [
    direction === 'outbound' ? 'out' : 'ret',
    departDate,
    originAirport,
    destinationAirport,
    String(departureTime || '').replace(':', ''),
    String(flightNumber || airlineCode || 'XX').replace(/\s+/g, ''),
  ].join('_');
  return sanitizeFirebaseKey(base);
}

function buildGoogleFlightsFallbackUrl({ origin, destination, date }) {
  const q = `Flights from ${origin} to ${destination} on ${date} one way`;
  return `https://www.google.com/travel/flights?hl=vi&curr=VND&q=${encodeURIComponent(q)}`;
}

async function serpApiRequest(endpointPath, params = {}, timeoutMs = 25000) {
  const url = new URL(endpointPath, CONFIG.serpapi.baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.error || res.statusText || `HTTP ${res.status}`;
    const err = new Error(`SerpApi HTTP ${res.status}: ${detail}`);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }

  if (data?.error) {
    const err = new Error(`SerpApi: ${data.error}`);
    err.status = 400;
    err.detail = data.error;
    throw err;
  }

  return data;
}

/**
 * Kiểm tra hạn mức quota SerpApi miễn phí (0 quota).
 */
export async function fetchSerpApiAccount(apiKey = getSerpApiKey()) {
  if (!apiKey) return null;
  const data = await serpApiRequest('/account.json', { api_key: apiKey }, 12000);
  const searchesPerMonth = Number(data.searches_per_month) || CONFIG.serpapi.monthlyLimit;
  const thisMonthUsage = Number(data.this_month_usage) || 0;
  const totalSearchesLeft = Number.isFinite(Number(data.total_searches_left))
    ? Number(data.total_searches_left)
    : Math.max(0, searchesPerMonth - thisMonthUsage);

  return {
    planName: String(data.plan_name || 'Free Plan'),
    searchesPerMonth,
    thisMonthUsage,
    totalSearchesLeft,
    planSearchesLeft: Number.isFinite(Number(data.plan_searches_left))
      ? Number(data.plan_searches_left)
      : totalSearchesLeft,
    checkedAt: new Date().toISOString(),
  };
}

function normalizeOneWayItem(rawItem, { direction, departDate, googleFlightsUrl }) {
  const segments = Array.isArray(rawItem?.flights) ? rawItem.flights : [];
  if (segments.length === 0) return null;

  const priceVnd = Math.round(Number(rawItem.price));
  if (!Number.isFinite(priceVnd) || priceVnd <= 0) return null;

  const firstSeg = segments[0];
  const lastSeg = segments[segments.length - 1];
  const originAirport = String(firstSeg?.departure_airport?.id || '').toUpperCase();
  const destinationAirport = String(lastSeg?.arrival_airport?.id || '').toUpperCase();

  // Kiểm tra đúng chặng SGN ↔ BKK/DMK
  if (direction === 'outbound') {
    if (originAirport !== CONFIG.route.origin) return null;
    if (!CONFIG.route.destinations.includes(destinationAirport)) return null;
  } else {
    if (!CONFIG.route.destinations.includes(originAirport)) return null;
    if (destinationAirport !== CONFIG.route.origin) return null;
  }

  const departureAt = String(firstSeg?.departure_airport?.time || '');
  const arrivalAt = String(lastSeg?.arrival_airport?.time || '');
  const departureTime = extractTimeHHMM(departureAt);
  const arrivalTime = extractTimeHHMM(arrivalAt);
  if (!departureTime) return null;

  const flightNumbers = segments.map((s) => String(s?.flight_number || '').trim()).filter(Boolean);
  const primaryFlightNumber = flightNumbers[0] || '';
  const rawAirlineName = String(firstSeg?.airline || '').trim();
  const airlineCode = inferAirlineCode(primaryFlightNumber, rawAirlineName);
  const airlineName = getAirlineName(airlineCode, rawAirlineName);

  const layovers = Array.isArray(rawItem?.layovers) ? rawItem.layovers : [];
  const stops = Math.max(0, segments.length - 1, layovers.length);
  // Chỉ giữ duy nhất chuyến bay thẳng (0 điểm dừng)
  if (stops !== 0) return null;

  const durationMinutes =
    Number(rawItem.total_duration) ||
    segments.reduce((acc, s) => acc + (Number(s?.duration) || 0), 0) ||
    null;

  const flightKey = buildFlightKey({
    direction,
    departDate,
    originAirport,
    destinationAirport,
    departureTime,
    flightNumber: primaryFlightNumber,
    airlineCode,
  });

  const fallbackUrl = buildGoogleFlightsFallbackUrl({
    origin: originAirport,
    destination: destinationAirport,
    date: departDate,
  });

  return {
    flightKey,
    direction,
    departDate,
    originAirport,
    destinationAirport,
    bangkokAirport: direction === 'outbound' ? destinationAirport : originAirport,
    departureAt,
    arrivalAt,
    departureTime,
    arrivalTime,
    durationMinutes,
    stops: 0,
    isDirect: true,
    isIdealTime: isIdealTime(departureTime, direction),
    airlineCode,
    airlineName,
    airlineLogo: String(
      rawItem.airline_logo || firstSeg?.airline_logo || getAirlineLogoUrl(airlineCode)
    ),
    flightNumber: flightNumbers.join(' / '),
    priceVnd,
    bookingToken: String(rawItem.booking_token || ''),
    bookingUrl: getAirlineBookingUrl(airlineCode, airlineName),
    googleFlightsUrl: googleFlightsUrl || fallbackUrl,
    legroom: String(firstSeg?.legroom || ''),
    layoverAirports: [],
  };
}

/**
 * Quét toàn bộ vé 1 chiều BAY THẲNG (stops=1) cho 1 ngày cụ thể (tốn 1 quota SerpApi nếu không trúng cache 1h).
 */
export async function fetchOneWayFlights({ apiKey = getSerpApiKey(), direction, date }) {
  const departureId =
    direction === 'outbound' ? CONFIG.route.origin : CONFIG.route.bangkokGroupParam;
  const arrivalId =
    direction === 'outbound' ? CONFIG.route.bangkokGroupParam : CONFIG.route.origin;

  const data = await serpApiRequest('/search.json', {
    engine: 'google_flights',
    type: '2',
    stops: '1', // Chỉ lấy chuyến bay thẳng (Nonstop only)
    departure_id: departureId,
    arrival_id: arrivalId,
    outbound_date: date,
    currency: CONFIG.currency,
    hl: CONFIG.language,
    gl: CONFIG.country,
    no_cache: 'false',
    api_key: apiKey,
  });

  const googleFlightsUrl = String(data?.search_metadata?.google_flights_url || '');
  const rawList = [
    ...(Array.isArray(data?.best_flights) ? data.best_flights : []),
    ...(Array.isArray(data?.other_flights) ? data.other_flights : []),
  ];

  const byKey = new Map();
  for (const rawItem of rawList) {
    const normalized = normalizeOneWayItem(rawItem, {
      direction,
      departDate: date,
      googleFlightsUrl,
    });
    if (!normalized) continue;
    const prev = byKey.get(normalized.flightKey);
    if (!prev || normalized.priceVnd < prev.priceVnd) {
      byKey.set(normalized.flightKey, normalized);
    }
  }

  const items = Array.from(byKey.values()).sort((a, b) => a.priceVnd - b.priceVnd);

  return {
    direction,
    date,
    fetchedAt: new Date().toISOString(),
    cachedBySerpApi: Boolean(data?.search_metadata?.cached),
    googleFlightsUrl,
    items,
  };
}

/**
 * Quét lịch giá khứ hồi 2 đêm theo tháng bằng Google Flights Calendar API (1 quota).
 * Tự động fallback sang KGMID Bangkok (/m/0fn2g) nếu arrival_id=BKK,DMK không được chấp nhận.
 */
export async function fetchMonthCalendar({ apiKey = getSerpApiKey(), monthKey }) {
  const { startDate, endDate } = getMonthDateBounds(monthKey);
  const { todayIso } = getVietnamNowParts();
  const effectiveStart = startDate < todayIso ? todayIso : startDate;

  if (effectiveStart > endDate) {
    return {
      monthKey,
      roundTripDays: CONFIG.weekend.nights,
      arrivalParam: CONFIG.route.bangkokGroupParam,
      fetchedAt: new Date().toISOString(),
      cachedBySerpApi: false,
      days: [],
    };
  }

  const baseParams = {
    engine: 'google_flights_calendar',
    type: '1',
    round_trip_days: String(CONFIG.weekend.nights),
    departure_id: CONFIG.route.origin,
    date_range_start: effectiveStart,
    date_range_end: endDate,
    currency: CONFIG.currency,
    hl: CONFIG.language,
    gl: CONFIG.country,
    no_cache: 'false',
    api_key: apiKey,
  };

  let data;
  let usedArrival = CONFIG.route.bangkokGroupParam;
  try {
    data = await serpApiRequest('/search.json', {
      ...baseParams,
      arrival_id: usedArrival,
    });
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    // Nếu SerpApi từ chối danh sách phân tách dấu phẩy cho calendar (lỗi 400 không trừ quota), fallback sang KGMID Bangkok
    if (err.status === 400 || msg.includes('arrival_id') || msg.includes('airport')) {
      usedArrival = CONFIG.route.bangkokKgmid;
      data = await serpApiRequest('/search.json', {
        ...baseParams,
        arrival_id: usedArrival,
      });
    } else {
      throw err;
    }
  }

  const rawPrices = Array.isArray(data?.prices)
    ? data.prices
    : Array.isArray(data?.calendar_prices)
      ? data.calendar_prices
      : [];

  const byDate = new Map();
  for (const row of rawPrices) {
    const outboundDate = String(row?.outbound_date || '').trim();
    if (!outboundDate || !outboundDate.startsWith(monthKey)) continue;
    const priceVnd = Math.round(Number(row?.price));
    if (!Number.isFinite(priceVnd) || priceVnd <= 0) continue;

    const returnDate =
      String(row?.return_date || '').trim() || addDaysIso(outboundDate, CONFIG.weekend.nights);
    const prev = byDate.get(outboundDate);
    if (!prev || priceVnd < prev.priceVnd) {
      byDate.set(outboundDate, {
        outboundDate,
        returnDate,
        priceVnd,
        lowPrice: Boolean(row?.low_price),
      });
    }
  }

  const days = Array.from(byDate.values()).sort((a, b) =>
    a.outboundDate.localeCompare(b.outboundDate)
  );

  // Nếu API không đánh dấu low_price, tự đánh dấu các ngày nằm trong ngưỡng +5% của giá thấp nhất tháng
  if (days.length > 0 && !days.some((d) => d.lowPrice)) {
    const minP = Math.min(...days.map((d) => d.priceVnd));
    for (const d of days) {
      if (d.priceVnd <= minP * 1.05) d.lowPrice = true;
    }
  }

  return {
    monthKey,
    roundTripDays: CONFIG.weekend.nights,
    arrivalParam: usedArrival,
    fetchedAt: new Date().toISOString(),
    cachedBySerpApi: Boolean(data?.search_metadata?.cached),
    days,
  };
}

function isGoogleUrl(rawUrl) {
  const domain = extractDomainFromUrl(rawUrl);
  if (!domain) return true;
  return (
    domain === 'google.com' ||
    domain.endsWith('.google.com') ||
    domain.startsWith('google.') ||
    domain.includes('.google.')
  );
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function extractRedirectUrlFromHtml(html) {
  const text = String(html || '');
  if (!text) return '';

  // 1. <meta http-equiv="refresh" content="0;url=https://...">
  const metaMatch = text.match(/url\s*=\s*['"]?(https?:\/\/[^'"\s>]+)/i);
  if (metaMatch && !isGoogleUrl(metaMatch[1])) {
    return decodeHtmlEntities(metaMatch[1]);
  }

  // 2. window.location / location.replace("https://...")
  const jsMatch = text.match(/location(?:\.href|\.replace)?\s*(?:=|\()\s*['"](https?:\/\/[^'"]+)['"]/i);
  if (jsMatch && !isGoogleUrl(jsMatch[1])) {
    return decodeHtmlEntities(jsMatch[1]);
  }

  // 3. Fallback anchor <a href="https://..."> trỏ ra ngoài Google
  const hrefRegex = /href\s*=\s*['"](https?:\/\/[^'"]+)['"]/gi;
  let m;
  while ((m = hrefRegex.exec(text)) !== null) {
    const candidate = decodeHtmlEntities(m[1]);
    if (!isGoogleUrl(candidate)) return candidate;
  }

  return '';
}

/**
 * Phân giải booking_request từ SerpApi (POST nguyên bản post_data không encode lại)
 * để lấy URL trực tiếp sang trang đối tác thứ 3 (Trip.com, Agoda, Traveloka...).
 */
async function resolveDirectPartnerUrl({ rawUrl, postData, bookWith }) {
  const trimmedUrl = String(rawUrl || '').trim();
  const trimmedPost = String(postData || '').trim();

  if (trimmedUrl && !isGoogleUrl(trimmedUrl) && !trimmedPost) {
    return trimmedUrl;
  }

  if (trimmedUrl) {
    try {
      const fetchOpts = {
        method: trimmedPost ? 'POST' : 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          ...(trimmedPost ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: trimmedPost || undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(6500),
      };

      const res = await fetch(trimmedUrl, fetchOpts);
      const locationHeader = res.headers.get('location') || '';
      if (locationHeader) {
        const resolvedLoc = new URL(locationHeader, trimmedUrl).toString();
        if (!isGoogleUrl(resolvedLoc)) {
          return resolvedLoc;
        }
      }

      if (res.status >= 200 && res.status < 300) {
        const html = await res.text().catch(() => '');
        const extracted = extractRedirectUrlFromHtml(html);
        if (extracted && !isGoogleUrl(extracted)) {
          return extracted;
        }
      }
    } catch {
      // Fallback sang danh mục URL đối tác chính thức bên dưới
    }
  }

  return resolvePartnerDirectoryInfo(bookWith, '').url;
}

function isSameAsOperatingAirline(bookWith, airlineName) {
  const seller = String(bookWith || '').trim().toLowerCase();
  const operating = String(airlineName || '').trim().toLowerCase();
  if (!seller || !operating) return false;
  if (seller === operating) return true;
  if (seller.includes(operating) || operating.includes(seller)) return true;
  // Kiểm tra thêm bảng tên hãng bay đã biết
  return Boolean(CONFIG.airlineNameToCode[seller]);
}

/**
 * Lấy bảng so sánh giá CHỈ gồm các bên đại lý thứ 3 (OTA), phân giải link trực tiếp sang trang đối tác + logo (1 quota SerpApi).
 */
export async function fetchPartnerBookingOptions({
  apiKey = getSerpApiKey(),
  bookingToken,
  departureId,
  arrivalId,
  outboundDate,
  airlineName = '',
}) {
  if (!bookingToken) {
    throw new Error('Thiếu booking_token để tra cứu giá các bên đối tác.');
  }

  const data = await serpApiRequest('/search.json', {
    engine: 'google_flights',
    type: '2',
    departure_id: departureId || CONFIG.route.origin,
    arrival_id: arrivalId || CONFIG.route.bangkokGroupParam,
    outbound_date: outboundDate || undefined,
    booking_token: bookingToken,
    currency: CONFIG.currency,
    hl: CONFIG.language,
    gl: CONFIG.country,
    no_cache: 'false',
    api_key: apiKey,
  });

  const rawOptions = Array.isArray(data?.booking_options) ? data.booking_options : [];
  const rawThirdParty = [];

  for (const entry of rawOptions) {
    const bucket = entry?.together || entry?.departing || entry;
    if (!bucket || typeof bucket !== 'object') continue;
    const priceVnd = Math.round(Number(bucket.price));
    if (!Number.isFinite(priceVnd) || priceVnd <= 0) continue;

    const bookWith = String(bucket.book_with || '').trim();
    if (!bookWith) continue;

    // Chỉ giữ các bên đại lý thứ 3 — loại bỏ hãng bay trực tiếp
    if (Boolean(bucket.airline) || isSameAsOperatingAirline(bookWith, airlineName)) {
      continue;
    }

    rawThirdParty.push({
      bookWith,
      isAirline: false,
      priceVnd,
      rawUrl: String(bucket.booking_request?.url || bucket.url || '').trim(),
      postData: String(bucket.booking_request?.post_data || '').trim(),
      optionTitle: String(bucket.option_title || '').trim(),
      baggagePrices: Array.isArray(bucket.baggage_prices)
        ? bucket.baggage_prices.map(String)
        : [],
      phone: String(bucket.booking_phone || '').trim(),
    });
  }

  // Khử trùng lặp theo (bookWith + priceVnd) trước khi phân giải redirect
  const dedup = new Map();
  for (const opt of rawThirdParty) {
    const key = `${opt.bookWith.toLowerCase()}_${opt.priceVnd}`;
    if (!dedup.has(key) || (opt.rawUrl && !dedup.get(key).rawUrl)) {
      dedup.set(key, opt);
    }
  }

  const uniqueThirdParty = Array.from(dedup.values()).sort((a, b) => a.priceVnd - b.priceVnd);

  // Phân giải link trực tiếp sang trang đối tác song song & gắn logo đối tác
  const options = await Promise.all(
    uniqueThirdParty.map(async (opt) => {
      const directUrl = await resolveDirectPartnerUrl({
        rawUrl: opt.rawUrl,
        postData: opt.postData,
        bookWith: opt.bookWith,
      });
      const partnerInfo = resolvePartnerDirectoryInfo(opt.bookWith, directUrl);
      return {
        bookWith: opt.bookWith,
        isAirline: false,
        priceVnd: opt.priceVnd,
        url: partnerInfo.url,
        domain: partnerInfo.domain,
        logoUrl: partnerInfo.logoUrl,
        optionTitle: opt.optionTitle,
        baggagePrices: opt.baggagePrices,
        phone: opt.phone,
      };
    })
  );

  return {
    fetchedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + CONFIG.serpapi.partnerCacheTtlMs).toISOString(),
    cachedBySerpApi: Boolean(data?.search_metadata?.cached),
    options,
  };
}

/**
 * Ghép tự động toàn bộ cặp cuối tuần T6 → CN từ danh sách vé 1 chiều Đi (T6) & Về (CN).
 */
export function buildWeekendCombos({ monthKey, weekends, outboundLegs, returnLegs }) {
  const outByDate = new Map();
  for (const leg of outboundLegs) {
    if (!outByDate.has(leg.departDate)) outByDate.set(leg.departDate, []);
    outByDate.get(leg.departDate).push(leg);
  }

  const retByDate = new Map();
  for (const leg of returnLegs) {
    if (!retByDate.has(leg.departDate)) retByDate.set(leg.departDate, []);
    retByDate.get(leg.departDate).push(leg);
  }

  const pickBestSlice = (legs) => {
    const sorted = [...legs].sort((a, b) => {
      if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
      return Number(b.isDirect) - Number(a.isDirect);
    });
    return sorted.slice(0, CONFIG.combo.maxPerWeekendLegs);
  };

  const combos = [];

  for (const wk of weekends) {
    const outs = pickBestSlice(outByDate.get(wk.departDate) || []);
    const rets = pickBestSlice(retByDate.get(wk.returnDate) || []);
    if (outs.length === 0 || rets.length === 0) continue;

    for (const out of outs) {
      for (const ret of rets) {
        const sameAirline = out.airlineCode === ret.airlineCode;
        const sameAirport = out.destinationAirport === ret.originAirport;
        const priceVnd = out.priceVnd + ret.priceVnd;
        const id = sanitizeFirebaseKey(`wk_${out.flightKey}__${ret.flightKey}`);

        combos.push({
          id,
          monthKey,
          weekendId: wk.weekendId,
          weekendLabel: wk.label,
          departDate: wk.departDate,
          returnDate: wk.returnDate,
          nights: wk.nights,
          priceVnd,
          comboKind: sameAirline ? 'same_airline' : 'mixed',
          sameAirline,
          sameAirport,
          isDirect: out.isDirect && ret.isDirect,
          isIdealTime: out.isIdealTime && ret.isIdealTime,
          destinationAirport: out.destinationAirport,
          returnAirport: ret.originAirport,
          airlineCode: out.airlineCode,
          airlineName: sameAirline
            ? out.airlineName
            : `${out.airlineName} + ${ret.airlineName}`,
          outboundLeg: out,
          returnLeg: ret,
        });
      }
    }
  }

  combos.sort((a, b) => {
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    if (a.isDirect !== b.isDirect) return Number(b.isDirect) - Number(a.isDirect);
    return Number(b.isIdealTime) - Number(a.isIdealTime);
  });

  return combos.slice(0, CONFIG.combo.maxCombosStored);
}

function isFreshCache(fetchedAtIso, ttlMs, nowMs = Date.now()) {
  if (!fetchedAtIso) return false;
  const ts = Date.parse(fetchedAtIso);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts < ttlMs;
}

async function runWithConcurrency(tasks, concurrency) {
  const results = new Array(tasks.length);
  let idx = 0;

  async function worker() {
    while (idx < tasks.length) {
      const current = idx++;
      results[current] = await tasks[current]();
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * Kiểm tra nhanh trạng thái cache & dự toán quota cho 1 tháng (0 quota SerpApi).
 */
export async function inspectMonthCacheStatus(monthKey) {
  const weekends = getFridaysInMonth(monthKey, { includePast: false });
  const nowMs = Date.now();
  const { todayIso } = getVietnamNowParts(nowMs);
  const firebaseReady = isFirebaseWriteConfigured();

  let serpCache = {};
  let existingMeta = null;
  if (firebaseReady) {
    const [cacheNode, metaNode] = await Promise.all([
      rtdbGet('private/serpCache', { requireAuth: true }).catch(() => null),
      rtdbGet(`months/${monthKey}/meta`).catch(() => null),
    ]);
    if (cacheNode && typeof cacheNode === 'object') serpCache = cacheNode;
    existingMeta = metaNode || null;
  }

  const queries = [];
  for (const wk of weekends) {
    queries.push({
      cacheKey: `flights_outbound_${wk.departDate}`,
      direction: 'outbound',
      date: wk.departDate,
    });
    queries.push({
      cacheKey: `flights_return_${wk.returnDate}`,
      direction: 'return',
      date: wk.returnDate,
    });
  }

  let freshFlightQueries = 0;
  let staleFlightQueries = 0;
  for (const q of queries) {
    const entry = serpCache[q.cacheKey];
    if (entry && isFreshCache(entry.fetchedAt, CONFIG.serpapi.flightCacheTtlMs, nowMs)) {
      freshFlightQueries++;
    } else {
      staleFlightQueries++;
    }
  }

  const calCache = serpCache[`calendar_${monthKey}`] || null;
  const calendarCacheFresh = Boolean(
    calCache && isFreshCache(calCache.fetchedAt, CONFIG.serpapi.calendarCacheTtlMs, nowMs)
  );

  const lastSyncedAt = existingMeta?.updatedAt || null;
  const syncedToday = Boolean(
    lastSyncedAt && getVietnamNowParts(Date.parse(lastSyncedAt)).todayIso === todayIso
  );

  return {
    monthKey,
    weekendCount: weekends.length,
    totalFlightQueries: queries.length,
    freshFlightQueries,
    estimatedFlightQuota: staleFlightQueries,
    estimatedForceFlightQuota: queries.length,
    calendarFetchedAt: calCache?.fetchedAt || existingMeta?.calendarUpdatedAt || null,
    calendarCacheFresh,
    estimatedCalendarQuota: calendarCacheFresh ? 0 : 1,
    lastSyncedAt,
    syncedToday,
    serpCache,
  };
}

function computeMonthStats({ monthKey, weekends, deals, outboundLegs, returnLegs, calendar }) {
  const idealDirectDeals = deals.filter((d) => d.isIdealTime && d.isDirect);
  const directDeals = deals.filter((d) => d.isDirect);
  const minIdealDirectVnd =
    idealDirectDeals.length > 0 ? Math.min(...idealDirectDeals.map((d) => d.priceVnd)) : null;
  const minDirectVnd =
    directDeals.length > 0 ? Math.min(...directDeals.map((d) => d.priceVnd)) : null;
  const minAnyVnd = deals.length > 0 ? Math.min(...deals.map((d) => d.priceVnd)) : null;

  const calendarDays = Array.isArray(calendar?.days) ? calendar.days : [];
  const minCalendarVnd =
    calendarDays.length > 0 ? Math.min(...calendarDays.map((d) => d.priceVnd)) : null;

  return {
    monthKey,
    monthLabel: formatMonthLabelVi(monthKey),
    weekendCount: weekends.length,
    dealsCount: deals.length,
    outboundCount: outboundLegs.length,
    returnCount: returnLegs.length,
    minIdealDirectVnd,
    minDirectVnd,
    minAnyVnd,
    minCalendarVnd,
    bestPriceVnd: minIdealDirectVnd ?? minDirectVnd ?? minAnyVnd ?? minCalendarVnd ?? null,
  };
}

async function updateMonthHistory({ monthKey, minPriceVnd, source, writeToFirebase, writeLocal }) {
  if (!Number.isFinite(minPriceVnd) || minPriceVnd <= 0) return null;
  const { todayIso } = getVietnamNowParts();

  let current = null;
  if (writeToFirebase) {
    current = await rtdbGet(`history/${monthKey}`).catch(() => null);
  } else if (writeLocal) {
    try {
      const allHist = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'history.json'), 'utf8'));
      current = allHist?.[monthKey] || null;
    } catch {
      current = null;
    }
  }

  const points = Array.isArray(current?.points) ? [...current.points] : [];
  const nextPoint = {
    date: todayIso,
    minPriceVnd: Math.round(minPriceVnd),
    updatedAt: new Date().toISOString(),
    source,
  };

  const existingIdx = points.findIndex((p) => p.date === todayIso);
  if (existingIdx >= 0) {
    // Giữ mức đáy thấp nhất ghi nhận trong ngày hoặc giá mới nhất
    points[existingIdx] = {
      ...nextPoint,
      minPriceVnd: Math.min(points[existingIdx].minPriceVnd, nextPoint.minPriceVnd),
    };
  } else {
    points.push(nextPoint);
  }

  points.sort((a, b) => a.date.localeCompare(b.date));
  const trimmed = points.slice(-60);
  const payload = {
    monthKey,
    updatedAt: new Date().toISOString(),
    points: trimmed,
  };

  if (writeToFirebase) {
    await rtdbPut(`history/${monthKey}`, payload);
  }
  if (writeLocal) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    let allHist = {};
    try {
      allHist = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'history.json'), 'utf8'));
    } catch {
      allHist = {};
    }
    allHist[monthKey] = payload;
    await fs.writeFile(path.join(DATA_DIR, 'history.json'), JSON.stringify(allHist, null, 2));
  }

  return payload;
}

/**
 * Tạo dữ liệu mẫu hoàn chỉnh (0 quota) cho chế độ demo / local UI testing.
 */
export function generateDemoMonthBundle(monthKey = getDefaultTargetMonth()) {
  const weekends = getFridaysInMonth(monthKey, { includePast: true });
  const outboundLegs = [];
  const returnLegs = [];

  const demoOutTemplates = [
    { airlineCode: 'FD', flightNumber: 'FD 651', airport: 'DMK', dep: '08:15', arr: '09:50', dur: 95, stops: 0, base: 1120000 },
    { airlineCode: 'VJ', flightNumber: 'VJ 801', airport: 'BKK', dep: '11:15', arr: '12:50', dur: 95, stops: 0, base: 1190000 },
    { airlineCode: 'VZ', flightNumber: 'VZ 971', airport: 'BKK', dep: '13:30', arr: '15:05', dur: 95, stops: 0, base: 1080000 },
    { airlineCode: 'SL', flightNumber: 'SL 031', airport: 'DMK', dep: '10:05', arr: '11:40', dur: 95, stops: 0, base: 1240000 },
    { airlineCode: 'VN', flightNumber: 'VN 601', airport: 'BKK', dep: '08:40', arr: '10:20', dur: 100, stops: 0, base: 1790000 },
    { airlineCode: 'FD', flightNumber: 'FD 659', airport: 'DMK', dep: '21:10', arr: '22:45', dur: 95, stops: 0, base: 990000 },
  ];

  const demoRetTemplates = [
    { airlineCode: 'FD', flightNumber: 'FD 658', airport: 'DMK', dep: '19:45', arr: '21:20', dur: 95, stops: 0, base: 1150000 },
    { airlineCode: 'VJ', flightNumber: 'VJ 806', airport: 'BKK', dep: '17:55', arr: '19:30', dur: 95, stops: 0, base: 1260000 },
    { airlineCode: 'VZ', flightNumber: 'VZ 970', airport: 'BKK', dep: '16:15', arr: '17:50', dur: 95, stops: 0, base: 1180000 },
    { airlineCode: 'SL', flightNumber: 'SL 030', airport: 'DMK', dep: '18:30', arr: '20:05', dur: 95, stops: 0, base: 1290000 },
    { airlineCode: 'VN', flightNumber: 'VN 602', airport: 'BKK', dep: '19:05', arr: '20:45', dur: 100, stops: 0, base: 1850000 },
    { airlineCode: 'VJ', flightNumber: 'VJ 802', airport: 'BKK', dep: '11:30', arr: '13:05', dur: 95, stops: 0, base: 1050000 },
  ];

  weekends.forEach((wk, wkIdx) => {
    const wave = (wkIdx % 3) * 90000 - 60000;
    for (const t of demoOutTemplates) {
      const priceVnd = Math.max(850000, t.base + wave);
      const flightKey = buildFlightKey({
        direction: 'outbound',
        departDate: wk.departDate,
        originAirport: 'SGN',
        destinationAirport: t.airport,
        departureTime: t.dep,
        flightNumber: t.flightNumber,
        airlineCode: t.airlineCode,
      });
      outboundLegs.push({
        flightKey,
        direction: 'outbound',
        departDate: wk.departDate,
        originAirport: 'SGN',
        destinationAirport: t.airport,
        bangkokAirport: t.airport,
        departureAt: `${wk.departDate} ${t.dep}`,
        arrivalAt: `${wk.departDate} ${t.arr}`,
        departureTime: t.dep,
        arrivalTime: t.arr,
        durationMinutes: t.dur,
        stops: t.stops,
        isDirect: t.stops === 0,
        isIdealTime: isIdealTime(t.dep, 'outbound'),
        airlineCode: t.airlineCode,
        airlineName: getAirlineName(t.airlineCode),
        airlineLogo: getAirlineLogoUrl(t.airlineCode),
        flightNumber: t.flightNumber,
        priceVnd,
        bookingToken: `DEMO_TOKEN_${flightKey}`,
        bookingUrl: getAirlineBookingUrl(t.airlineCode),
        googleFlightsUrl: buildGoogleFlightsFallbackUrl({
          origin: 'SGN',
          destination: t.airport,
          date: wk.departDate,
        }),
        legroom: '',
        layoverAirports: [],
      });
    }

    for (const t of demoRetTemplates) {
      const priceVnd = Math.max(890000, t.base + wave);
      const flightKey = buildFlightKey({
        direction: 'return',
        departDate: wk.returnDate,
        originAirport: t.airport,
        destinationAirport: 'SGN',
        departureTime: t.dep,
        flightNumber: t.flightNumber,
        airlineCode: t.airlineCode,
      });
      returnLegs.push({
        flightKey,
        direction: 'return',
        departDate: wk.returnDate,
        originAirport: t.airport,
        destinationAirport: 'SGN',
        bangkokAirport: t.airport,
        departureAt: `${wk.returnDate} ${t.dep}`,
        arrivalAt: `${wk.returnDate} ${t.arr}`,
        departureTime: t.dep,
        arrivalTime: t.arr,
        durationMinutes: t.dur,
        stops: t.stops,
        isDirect: t.stops === 0,
        isIdealTime: isIdealTime(t.dep, 'return'),
        airlineCode: t.airlineCode,
        airlineName: getAirlineName(t.airlineCode),
        airlineLogo: getAirlineLogoUrl(t.airlineCode),
        flightNumber: t.flightNumber,
        priceVnd,
        bookingToken: `DEMO_TOKEN_${flightKey}`,
        bookingUrl: getAirlineBookingUrl(t.airlineCode),
        googleFlightsUrl: buildGoogleFlightsFallbackUrl({
          origin: t.airport,
          destination: 'SGN',
          date: wk.returnDate,
        }),
        legroom: '',
        layoverAirports: [],
      });
    }
  });

  const deals = buildWeekendCombos({ monthKey, weekends, outboundLegs, returnLegs });
  const { daysInMonth } = getMonthDateBounds(monthKey);
  const calendarDays = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
    const base = dow === 5 ? 2290000 : dow === 6 ? 2590000 : dow === 0 ? 2450000 : 2150000;
    const delta = ((d * 37) % 5) * 95000;
    const priceVnd = base + delta;
    calendarDays.push({
      outboundDate: iso,
      returnDate: addDaysIso(iso, 2),
      priceVnd,
      lowPrice: priceVnd <= 2280000,
    });
  }

  const nowIso = new Date().toISOString();
  const calendar = {
    monthKey,
    roundTripDays: 2,
    arrivalParam: 'BKK,DMK',
    fetchedAt: nowIso,
    cachedBySerpApi: false,
    days: calendarDays,
  };

  const stats = computeMonthStats({
    monthKey,
    weekends,
    deals,
    outboundLegs,
    returnLegs,
    calendar,
  });

  const meta = {
    schemaVersion: 2,
    source: 'demo',
    isDemo: true,
    monthKey,
    monthLabel: formatMonthLabelVi(monthKey),
    updatedAt: nowIso,
    calendarUpdatedAt: nowIso,
    weekends,
    stats,
  };

  // Tạo sẵn mẫu partner prices (CHỈ đại lý thứ 3, link trực tiếp & logo) cho top 2 chuyến đầu
  const demoPartners = {};
  const sampleLegs = [outboundLegs[0], returnLegs[0]].filter(Boolean);
  for (const leg of sampleLegs) {
    const agencies = [
      { bookWith: 'Trip.com', delta: -28000, baggagePrices: ['7kg xách tay'] },
      { bookWith: 'Traveloka', delta: 15000, baggagePrices: ['7kg xách tay'] },
      { bookWith: 'Agoda', delta: 45000, baggagePrices: [] },
      { bookWith: 'Gotogate', delta: 85000, baggagePrices: [] },
    ];
    demoPartners[leg.flightKey] = {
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
            priceVnd: Math.max(700000, leg.priceVnd + ag.delta),
            url: info.url,
            domain: info.domain,
            logoUrl: info.logoUrl,
            optionTitle: '',
            baggagePrices: ag.baggagePrices,
          };
        })
        .sort((a, b) => a.priceVnd - b.priceVnd),
    };
  }

  // Tạo 5 ngày lịch sử mẫu để biểu đồ xu hướng hiển thị ngay khi chạy demo
  const { todayIso } = getVietnamNowParts();
  const baseMin = stats.minIdealDirectVnd || 2260000;
  const demoHistoryPoints = [4, 3, 2, 1, 0].map((daysAgo, i) => ({
    date: addDaysIso(todayIso, -daysAgo),
    minPriceVnd: baseMin + [260000, 180000, 310000, 95000, 0][i],
    updatedAt: nowIso,
    source: 'demo',
  }));

  return {
    bundle: {
      meta,
      deals,
      oneWay: { outbound: outboundLegs, return: returnLegs },
      calendar,
    },
    history: {
      monthKey,
      updatedAt: nowIso,
      points: demoHistoryPoints,
    },
    partnerPrices: demoPartners,
    index: {
      defaultMonth: monthKey,
      updatedAt: nowIso,
      quota: {
        planName: 'Demo Mode',
        searchesPerMonth: 250,
        thisMonthUsage: 12,
        totalSearchesLeft: 238,
        checkedAt: nowIso,
      },
      months: {
        [monthKey]: {
          monthKey,
          monthLabel: meta.monthLabel,
          updatedAt: nowIso,
          calendarUpdatedAt: nowIso,
          bestPriceVnd: stats.bestPriceVnd,
          minIdealDirectVnd: stats.minIdealDirectVnd,
          dealsCount: stats.dealsCount,
          weekendCount: stats.weekendCount,
          isDemo: true,
        },
      },
    },
  };
}

/**
 * Orchestrator đồng bộ 1 tháng mục tiêu:
 * - mode: 'flights' (mặc định), 'calendar', hoặc 'both'
 * - Tự động tận dụng backup cache 1h (vé) & 7 ngày (calendar) trên Firebase RTDB.
 * - Tự động kiểm tra quota SerpApi trước khi chạy để không vượt trần 250/tháng.
 */
export async function syncMonthData({
  monthKey = getDefaultTargetMonth(),
  mode = 'both',
  includeCalendar = true,
  forceFlights = false,
  forceCalendar = false,
  demoMode = false,
  writeLocal = false,
} = {}) {
  if (!isValidMonthKey(monthKey)) {
    throw new Error(`Tháng không hợp lệ (${monthKey}). Cần định dạng YYYY-MM.`);
  }

  const firebaseReady = isFirebaseWriteConfigured();
  const shouldWriteLocal = writeLocal || !firebaseReady || process.env.WRITE_LOCAL_JSON === 'true';

  if (demoMode) {
    const demo = generateDemoMonthBundle(monthKey);
    if (shouldWriteLocal) {
      await fs.mkdir(DATA_DIR, { recursive: true });
      await Promise.all([
        fs.writeFile(path.join(DATA_DIR, 'flights.json'), JSON.stringify(demo.bundle, null, 2)),
        fs.writeFile(
          path.join(DATA_DIR, 'history.json'),
          JSON.stringify({ [monthKey]: demo.history }, null, 2)
        ),
        fs.writeFile(path.join(DATA_DIR, 'index.json'), JSON.stringify(demo.index, null, 2)),
        fs.writeFile(
          path.join(DATA_DIR, 'partner-prices.json'),
          JSON.stringify(demo.partnerPrices, null, 2)
        ),
      ]);
    }
    return {
      ok: true,
      monthKey,
      isDemo: true,
      quotaUsed: 0,
      cacheHits: 0,
      quota: demo.index.quota,
      bundle: demo.bundle,
      history: demo.history,
      index: demo.index,
    };
  }

  const apiKey = getSerpApiKey();
  if (!apiKey) {
    throw new Error('Chưa cấu hình SERPAPI_API_KEY trên server.');
  }

  const doFlights = mode === 'flights' || mode === 'both';
  const doCalendar = mode === 'calendar' || (mode === 'both' && includeCalendar);

  const [accountBefore, cacheStatus, existingBundle] = await Promise.all([
    fetchSerpApiAccount(apiKey),
    inspectMonthCacheStatus(monthKey),
    firebaseReady ? readMonthBundleFromRtdb(monthKey).catch(() => null) : Promise.resolve(null),
  ]);

  const weekends = getFridaysInMonth(monthKey, { includePast: false });
  if (doFlights && weekends.length === 0) {
    throw new Error(`Tháng ${monthKey} không còn ngày Thứ 6 nào ở tương lai để quét vé.`);
  }

  const serpCache = cacheStatus.serpCache || {};
  const nowMs = Date.now();

  // Xác định chính xác những ngày cần gọi SerpApi thật vs lấy từ backup cache 1h
  const flightTasksPlan = [];
  if (doFlights) {
    for (const wk of weekends) {
      for (const legSpec of [
        { direction: 'outbound', date: wk.departDate },
        { direction: 'return', date: wk.returnDate },
      ]) {
        const cacheKey = `flights_${legSpec.direction}_${legSpec.date}`;
        const cachedEntry = serpCache[cacheKey] || null;
        const canReuseCache =
          !forceFlights &&
          cachedEntry &&
          isFreshCache(cachedEntry.fetchedAt, CONFIG.serpapi.flightCacheTtlMs, nowMs);

        flightTasksPlan.push({
          ...legSpec,
          cacheKey,
          cachedEntry,
          canReuseCache,
        });
      }
    }
  }

  const calCacheKey = `calendar_${monthKey}`;
  const cachedCalendar = serpCache[calCacheKey] || existingBundle?.calendar || null;
  const needCalendarFetch =
    doCalendar &&
    (forceCalendar ||
      !cachedCalendar ||
      !isFreshCache(cachedCalendar.fetchedAt, CONFIG.serpapi.calendarCacheTtlMs, nowMs));

  const neededFlightCalls = flightTasksPlan.filter((t) => !t.canReuseCache).length;
  const neededCalendarCalls = needCalendarFetch ? 1 : 0;
  const totalEstimatedQuota = neededFlightCalls + neededCalendarCalls;

  if (
    accountBefore &&
    Number.isFinite(accountBefore.totalSearchesLeft) &&
    totalEstimatedQuota > accountBefore.totalSearchesLeft
  ) {
    const err = new Error(
      `Không đủ quota SerpApi: cần ${totalEstimatedQuota} lượt nhưng chỉ còn ${accountBefore.totalSearchesLeft}/${accountBefore.searchesPerMonth} lượt trong tháng này.`
    );
    err.code = 'QUOTA_EXCEEDED';
    err.quota = accountBefore;
    throw err;
  }

  let liveQuotaUsed = 0;
  let cacheHits = 0;
  const errors = [];

  // 1. Quét hoặc tái sử dụng dữ liệu chuyến bay 1 chiều
  let outboundLegs = existingBundle?.oneWay?.outbound || [];
  let returnLegs = existingBundle?.oneWay?.return || [];

  if (doFlights) {
    const freshOutbound = [];
    const freshReturn = [];

    const tasks = flightTasksPlan.map((plan) => async () => {
      if (plan.canReuseCache) {
        cacheHits++;
        return { plan, result: plan.cachedEntry, fromCache: true };
      }

      try {
        const result = await fetchOneWayFlights({
          apiKey,
          direction: plan.direction,
          date: plan.date,
        });
        if (!result.cachedBySerpApi) liveQuotaUsed++;

        // Lưu backup ngay lập tức cho từng ngày để nếu ngày khác lỗi vẫn không mất quota ngày này
        if (firebaseReady) {
          await rtdbPut(`private/serpCache/${plan.cacheKey}`, result).catch(() => {});
        }
        return { plan, result, fromCache: false };
      } catch (err) {
        errors.push(`${plan.direction} ${plan.date}: ${err.message}`);
        // Nếu gọi mới lỗi nhưng đã có bản backup cũ trong Firebase, tạm giữ bản backup cũ
        if (plan.cachedEntry) {
          return { plan, result: plan.cachedEntry, fromCache: true, staleFallback: true };
        }
        return { plan, result: null, fromCache: false };
      }
    });

    const settled = await runWithConcurrency(tasks, CONFIG.serpapi.maxConcurrency);
    for (const item of settled) {
      const rows = Array.isArray(item?.result?.items) ? item.result.items : [];
      if (item.plan.direction === 'outbound') {
        freshOutbound.push(...rows);
      } else {
        freshReturn.push(...rows);
      }
    }

    outboundLegs = freshOutbound.sort((a, b) => a.priceVnd - b.priceVnd);
    returnLegs = freshReturn.sort((a, b) => a.priceVnd - b.priceVnd);
  }

  // 2. Quét hoặc tái sử dụng Google Flights Calendar
  let calendar = existingBundle?.calendar || cachedCalendar || null;
  if (needCalendarFetch) {
    try {
      const freshCalendar = await fetchMonthCalendar({ apiKey, monthKey });
      if (!freshCalendar.cachedBySerpApi) liveQuotaUsed++;
      calendar = freshCalendar;
      if (firebaseReady) {
        await rtdbPut(`private/serpCache/${calCacheKey}`, freshCalendar).catch(() => {});
      }
    } catch (err) {
      errors.push(`calendar ${monthKey}: ${err.message}`);
    }
  } else if (doCalendar && cachedCalendar) {
    cacheHits++;
    calendar = cachedCalendar;
  }

  // 3. Ghép combo T6 → CN & tính thống kê
  const allMonthWeekends = getFridaysInMonth(monthKey, { includePast: true });
  const activeWeekends = weekends.length > 0 ? weekends : allMonthWeekends;
  const deals = buildWeekendCombos({
    monthKey,
    weekends: activeWeekends,
    outboundLegs,
    returnLegs,
  });

  const stats = computeMonthStats({
    monthKey,
    weekends: activeWeekends,
    deals,
    outboundLegs,
    returnLegs,
    calendar,
  });

  const nowIso = new Date().toISOString();
  const meta = {
    schemaVersion: 2,
    source: 'serpapi',
    isDemo: false,
    monthKey,
    monthLabel: formatMonthLabelVi(monthKey),
    updatedAt: doFlights ? nowIso : existingBundle?.meta?.updatedAt || nowIso,
    calendarUpdatedAt: calendar?.fetchedAt || existingBundle?.meta?.calendarUpdatedAt || null,
    weekends: activeWeekends,
    stats,
    partialErrors: errors.length > 0 ? errors : null,
  };

  const bundle = {
    meta,
    deals,
    oneWay: { outbound: outboundLegs, return: returnLegs },
    calendar,
  };

  // 4. Lấy quota mới nhất miễn phí sau khi chạy xong
  const accountAfter = await fetchSerpApiAccount(apiKey).catch(() => accountBefore);

  // 5. Ghi Firebase RTDB & lịch sử giá đáy riêng cho tháng này
  if (firebaseReady) {
    await writeMonthBundleToRtdb(monthKey, bundle);
  }

  const history = await updateMonthHistory({
    monthKey,
    minPriceVnd: stats.minIdealDirectVnd ?? stats.minDirectVnd ?? stats.minAnyVnd,
    source: 'serpapi',
    writeToFirebase: firebaseReady,
    writeLocal: shouldWriteLocal,
  });

  const monthSummary = {
    monthKey,
    monthLabel: meta.monthLabel,
    updatedAt: meta.updatedAt,
    calendarUpdatedAt: meta.calendarUpdatedAt,
    bestPriceVnd: stats.bestPriceVnd,
    minIdealDirectVnd: stats.minIdealDirectVnd,
    dealsCount: stats.dealsCount,
    weekendCount: stats.weekendCount,
    isDemo: false,
  };

  let indexData = null;
  if (firebaseReady) {
    indexData = await updateMonthIndexInRtdb({
      monthKey,
      summary: monthSummary,
      defaultMonth: getDefaultTargetMonth(),
      quota: accountAfter,
    });
  }

  if (shouldWriteLocal) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(path.join(DATA_DIR, 'flights.json'), JSON.stringify(bundle, null, 2));
    const localIndex = indexData || {
      defaultMonth: monthKey,
      updatedAt: nowIso,
      quota: accountAfter,
      months: { [monthKey]: monthSummary },
    };
    await fs.writeFile(path.join(DATA_DIR, 'index.json'), JSON.stringify(localIndex, null, 2));
  }

  return {
    ok: true,
    monthKey,
    isDemo: false,
    quotaUsed: liveQuotaUsed,
    cacheHits,
    errors,
    quota: accountAfter,
    bundle,
    history,
    index: indexData,
  };
}

/**
 * Hash ngắn gọn khi cần fallback key nếu flightKey rỗng.
 */
export function hashTokenKey(token) {
  return crypto.createHash('sha1').update(String(token || '')).digest('hex').slice(0, 16);
}
