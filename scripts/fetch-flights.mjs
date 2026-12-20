import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONFIG,
  getAirlineName,
  getIsoWeekday,
  isAllowedOneWayDate,
  matchWeekendSchedule,
} from './config.mjs';
import {
  getFirebaseRootPath,
  isFirebaseConfigured,
  isFirebaseWriteConfigured,
  rtdbGet,
  rtdbPut,
  writeFlightSnapshotToRtdb,
} from './firebase-rtdb.mjs';
import { evaluateAndNotify } from './notify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const FLIGHTS_FILE = path.join(DATA_DIR, 'flights.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

const TRAVELPAYOUTS_ENDPOINT = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';
const SERPAPI_ENDPOINT = 'https://serpapi.com/search.json';

async function loadEnvFile() {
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
    // Không có file .env thì bỏ qua (dùng biến môi trường hệ thống / GitHub Secrets)
  }
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/**
 * Chuyển chuỗi ISO timestamp sang ngày & giờ địa phương UTC+7 (SGN & BKK/DMK đều UTC+7).
 */
function parseLocalUtc7(isoString) {
  if (!isoString || typeof isoString !== 'string') return null;
  const hasTime = /T\d{2}:\d{2}/.test(isoString);

  if (!hasTime && /^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
    return {
      date: isoString,
      time: null,
      minutes: null,
      hasExactTime: false,
      iso: isoString,
    };
  }

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;

  const shifted = new Date(parsed.getTime() + CONFIG.timezoneOffsetHours * 3600 * 1000);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();

  return {
    date: `${year}-${month}-${day}`,
    time: `${pad2(hour)}:${pad2(minute)}`,
    minutes: hour * 60 + minute,
    hasExactTime: true,
    iso: isoString,
  };
}

function calcNights(departDate, returnDate) {
  const [dy, dm, dd] = departDate.split('-').map(Number);
  const [ry, rm, rd] = returnDate.split('-').map(Number);
  const diffMs = Date.UTC(ry, rm - 1, rd) - Date.UTC(dy, dm - 1, dd);
  return Math.round(diffMs / 86400000);
}

function isWithinWindow(minutes, windowCfg) {
  if (minutes === null || minutes === undefined) return false;
  return minutes >= windowCfg.startMinutes && minutes <= windowCfg.endMinutes;
}

function buildGoogleFlightsRoundtripUrl(origin, dest, departDate, returnDate) {
  const q = encodeURIComponent(
    `Flights from ${origin} to ${dest} on ${departDate} through ${returnDate}`
  );
  return `https://www.google.com/travel/flights?q=${q}&curr=VND&hl=vi`;
}

function buildGoogleFlightsOneWayUrl(origin, dest, date) {
  const q = encodeURIComponent(`One way flights from ${origin} to ${dest} on ${date}`);
  return `https://www.google.com/travel/flights?q=${q}&curr=VND&hl=vi`;
}

function buildSkyscannerRoundtripUrl(origin, dest, departDate, returnDate) {
  const dep = departDate.replaceAll('-', '').slice(2);
  const ret = returnDate.replaceAll('-', '').slice(2);
  return `https://www.skyscanner.com.vn/transport/flights/${origin.toLowerCase()}/${dest.toLowerCase()}/${dep}/${ret}/?adultsv2=1&cabinclass=economy&rtn=1&currency=VND`;
}

function buildSkyscannerOneWayUrl(origin, dest, date) {
  const dep = date.replaceAll('-', '').slice(2);
  return `https://www.skyscanner.com.vn/transport/flights/${origin.toLowerCase()}/${dest.toLowerCase()}/${dep}/?adultsv2=1&cabinclass=economy&rtn=0&currency=VND`;
}

function normalizeAviasalesLink(rawLink) {
  if (!rawLink) return null;
  if (rawLink.startsWith('http://') || rawLink.startsWith('https://')) return rawLink;
  return `https://www.aviasales.com${rawLink.startsWith('/') ? '' : '/'}${rawLink}`;
}

function enrichRoundtripDeal(raw) {
  const depart = parseLocalUtc7(raw.departure_at);
  const ret = parseLocalUtc7(raw.return_at);
  if (!depart || !ret) return null;
  if (!depart.date.startsWith(`${CONFIG.year}-`)) return null;

  const nights = calcNights(depart.date, ret.date);
  if (nights < CONFIG.minStoredNights || nights > CONFIG.maxStoredNights) return null;
  const weekendSchedule = matchWeekendSchedule(depart.date, ret.date, nights);

  const destAirport = String(raw.destination_airport || raw.destination || 'BKK').toUpperCase();
  if (!CONFIG.route.destinations.includes(destAirport)) return null;

  const originAirport = String(raw.origin_airport || raw.origin || CONFIG.route.origin).toUpperCase();
  const transfers = Number.isFinite(Number(raw.transfers)) ? Number(raw.transfers) : 0;
  const returnTransfers = Number.isFinite(Number(raw.return_transfers))
    ? Number(raw.return_transfers)
    : transfers;
  const priceVnd = Math.round(Number(raw.price));
  if (!Number.isFinite(priceVnd) || priceVnd <= 0) return null;

  const airlineCode = String(raw.airline || '').toUpperCase();
  const isPreferredDuration = CONFIG.preferredNights.includes(nights);
  const isPreferredOutbound = isWithinWindow(depart.minutes, CONFIG.outboundWindow);
  const isPreferredReturn = isWithinWindow(ret.minutes, CONFIG.returnWindow);
  const isIdealTime = isPreferredOutbound && isPreferredReturn;
  const isDirect = transfers === 0 && returnTransfers === 0;

  const id = [
    'rt',
    originAirport,
    destAirport,
    depart.date,
    depart.time || 'na',
    ret.date,
    ret.time || 'na',
    airlineCode || 'xx',
    transfers,
    returnTransfers,
  ].join('_');

  return {
    id,
    dealType: 'roundtrip',
    origin: originAirport,
    destinationAirport: destAirport,
    returnAirport: destAirport,
    destinationLabel: CONFIG.route.destinationNames[destAirport] || destAirport,
    isMixedAirport: false,
    isMixedAirline: false,
    departDate: depart.date,
    departTime: depart.time,
    departMinutes: depart.minutes,
    returnDate: ret.date,
    returnTime: ret.time,
    returnMinutes: ret.minutes,
    hasExactTime: depart.hasExactTime && ret.hasExactTime,
    month: depart.date.slice(0, 7),
    nights,
    tripLabel: `${nights + 1}N${nights}Đ`,
    isWeekendTrip: Boolean(weekendSchedule),
    weekendScheduleId: weekendSchedule?.id || null,
    weekendScheduleLabel: weekendSchedule?.label || null,
    isPriorityWeekend: Boolean(weekendSchedule?.priority),
    priceVnd,
    airlineCode,
    airlineCodes: airlineCode ? [airlineCode] : [],
    airlineName: getAirlineName(airlineCode),
    flightNumber: raw.flight_number ? `${airlineCode}${raw.flight_number}` : null,
    transfers,
    returnTransfers,
    isDirect,
    durationToMin: raw.duration_to ? Number(raw.duration_to) : null,
    durationBackMin: raw.duration_back ? Number(raw.duration_back) : null,
    isPreferredDuration,
    isPreferredOutbound,
    isPreferredReturn,
    isIdealTime,
    source: raw.source || 'travelpayouts',
    links: {
      googleFlights: buildGoogleFlightsRoundtripUrl(originAirport, destAirport, depart.date, ret.date),
      skyscanner: buildSkyscannerRoundtripUrl(originAirport, destAirport, depart.date, ret.date),
      aviasales: normalizeAviasalesLink(raw.link),
    },
    outboundLeg: null,
    returnLeg: null,
    liveVerification: raw.liveVerification || null,
  };
}

function enrichOneWayLeg(raw, direction) {
  const dep = parseLocalUtc7(raw.departure_at);
  if (!dep) return null;
  // Cho phép chiều về rơi sang đầu tháng 01/2028 nếu khởi hành cuối 12/2027
  if (!dep.date.startsWith(`${CONFIG.year}-`) && !(direction === 'return' && dep.date.startsWith(`${CONFIG.year + 1}-01-0`))) {
    return null;
  }

  const originAirport = String(
    raw.origin_airport || raw.origin || (direction === 'outbound' ? CONFIG.route.origin : 'BKK')
  ).toUpperCase();
  const destAirport = String(
    raw.destination_airport || raw.destination || (direction === 'outbound' ? 'BKK' : CONFIG.route.origin)
  ).toUpperCase();

  const bangkokAirport = direction === 'outbound' ? destAirport : originAirport;
  if (!CONFIG.route.destinations.includes(bangkokAirport)) return null;

  const transfers = Number.isFinite(Number(raw.transfers)) ? Number(raw.transfers) : 0;
  const priceVnd = Math.round(Number(raw.price));
  if (!Number.isFinite(priceVnd) || priceVnd <= 0) return null;

  const airlineCode = String(raw.airline || '').toUpperCase();
  const windowCfg = direction === 'outbound' ? CONFIG.outboundWindow : CONFIG.returnWindow;
  const isPreferredTime = isWithinWindow(dep.minutes, windowCfg);
  const isDirect = transfers === 0;

  const id = [
    'ow',
    direction,
    originAirport,
    destAirport,
    dep.date,
    dep.time || 'na',
    airlineCode || 'xx',
    transfers,
  ].join('_');

  return {
    id,
    direction,
    origin: originAirport,
    destination: destAirport,
    bangkokAirport,
    bangkokLabel: CONFIG.route.destinationNames[bangkokAirport] || bangkokAirport,
    date: dep.date,
    weekday: getIsoWeekday(dep.date),
    isWeekendLeg: isAllowedOneWayDate(dep.date, direction),
    time: dep.time,
    minutes: dep.minutes,
    hasExactTime: dep.hasExactTime,
    month: dep.date.slice(0, 7),
    priceVnd,
    airlineCode,
    airlineName: getAirlineName(airlineCode),
    flightNumber: raw.flight_number ? `${airlineCode}${raw.flight_number}` : null,
    transfers,
    isDirect,
    durationMin: raw.duration_to ? Number(raw.duration_to) : raw.duration ? Number(raw.duration) : null,
    isPreferredTime,
    source: raw.source || 'travelpayouts',
    links: {
      googleFlights: buildGoogleFlightsOneWayUrl(originAirport, destAirport, dep.date),
      skyscanner: buildSkyscannerOneWayUrl(originAirport, destAirport, dep.date),
      aviasales: normalizeAviasalesLink(raw.link),
    },
  };
}

function deduplicateOneWayLegs(legs) {
  const map = new Map();
  for (const leg of legs) {
    const existing = map.get(leg.id);
    if (!existing || leg.priceVnd < existing.priceVnd) {
      map.set(leg.id, leg);
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return a.date.localeCompare(b.date);
  });
}

/**
 * Chọn tối đa 1 vé rẻ nhất theo từng nhóm (sân bay, bay thẳng, giờ đẹp) cho mỗi ngày
 * để ghép combo nhanh, gọn và không bỏ sót vé rẻ nhất của từng tiêu chí lọc.
 */
function pickTopLegsPerDate(legs) {
  const byDate = new Map();
  for (const leg of legs) {
    if (!byDate.has(leg.date)) byDate.set(leg.date, new Map());
    const buckets = byDate.get(leg.date);
    const bucketKey = `${leg.bangkokAirport}_${leg.isDirect ? 1 : 0}_${leg.isPreferredTime ? 1 : 0}`;
    const existing = buckets.get(bucketKey);
    if (!existing || leg.priceVnd < existing.priceVnd) {
      buckets.set(bucketKey, leg);
    }
  }

  const result = new Map();
  for (const [date, buckets] of byDate.entries()) {
    result.set(
      date,
      Array.from(buckets.values()).sort((a, b) => a.priceVnd - b.priceVnd)
    );
  }
  return result;
}

/**
 * Tự động ghép 2 vé 1 chiều (SGN → BKK/DMK + BKK/DMK → SGN) cho mọi ngày (2, 3, 4 đêm),
 * đồng thời gắn nhãn & ưu tiên 4 lịch cuối tuần (T6→CN, T5→CN, T6→T2, T6→T3).
 */
function buildOneWayCombos(outboundLegs, returnLegs) {
  if (!CONFIG.oneWayCombo?.enabled) return [];

  const outboundByDate = pickTopLegsPerDate(outboundLegs);
  const returnByDate = pickTopLegsPerDate(returnLegs);
  const combos = [];

  for (const [depDate, outList] of outboundByDate.entries()) {
    if (!depDate.startsWith(`${CONFIG.year}-`)) continue;

    for (const nights of CONFIG.oneWayCombo.nightsToCombine) {
      const retDate = addDays(depDate, nights);
      const retList = returnByDate.get(retDate);
      if (!retList || retList.length === 0) continue;

      const schedule = matchWeekendSchedule(depDate, retDate, nights);

      for (const out of outList) {
        for (const ret of retList) {
          if (!CONFIG.oneWayCombo.allowMixedAirports && out.bangkokAirport !== ret.bangkokAirport) {
            continue;
          }
          if (!CONFIG.oneWayCombo.allowMixedAirlines && out.airlineCode !== ret.airlineCode) {
            continue;
          }

          const totalPriceVnd = out.priceVnd + ret.priceVnd;
          const isMixedAirport = out.bangkokAirport !== ret.bangkokAirport;
          const isMixedAirline = out.airlineCode !== ret.airlineCode;
          const isDirect = out.isDirect && ret.isDirect;
          const isIdealTime = out.isPreferredTime && ret.isPreferredTime;

          const airlineCode = isMixedAirline
            ? `${out.airlineCode}+${ret.airlineCode}`
            : out.airlineCode;
          const airlineName = isMixedAirline
            ? `${out.airlineName} + ${ret.airlineName}`
            : out.airlineName;
          const airlineCodes = Array.from(new Set([out.airlineCode, ret.airlineCode].filter(Boolean)));

          const destinationLabel = isMixedAirport
            ? `Đi ${out.bangkokAirport} · Về ${ret.bangkokAirport}`
            : CONFIG.route.destinationNames[out.bangkokAirport] || out.bangkokAirport;

          const id = [
            'mix',
            out.bangkokAirport,
            ret.bangkokAirport,
            out.date,
            out.time || 'na',
            ret.date,
            ret.time || 'na',
            airlineCode,
            out.transfers,
            ret.transfers,
          ].join('_');

          combos.push({
            id,
            dealType: 'mixed_oneway',
            origin: CONFIG.route.origin,
            destinationAirport: out.bangkokAirport,
            returnAirport: ret.bangkokAirport,
            destinationLabel,
            isMixedAirport,
            isMixedAirline,
            departDate: out.date,
            departTime: out.time,
            departMinutes: out.minutes,
            returnDate: ret.date,
            returnTime: ret.time,
            returnMinutes: ret.minutes,
            hasExactTime: out.hasExactTime && ret.hasExactTime,
            month: out.date.slice(0, 7),
            nights,
            tripLabel: `${nights + 1}N${nights}Đ`,
            isWeekendTrip: Boolean(schedule),
            weekendScheduleId: schedule?.id || null,
            weekendScheduleLabel: schedule?.label || null,
            isPriorityWeekend: Boolean(schedule?.priority),
            priceVnd: totalPriceVnd,
            airlineCode,
            airlineCodes,
            airlineName,
            flightNumber: [out.flightNumber, ret.flightNumber].filter(Boolean).join(' / ') || null,
            transfers: out.transfers,
            returnTransfers: ret.transfers,
            isDirect,
            durationToMin: out.durationMin,
            durationBackMin: ret.durationMin,
            isPreferredDuration: CONFIG.preferredNights.includes(nights),
            isPreferredOutbound: out.isPreferredTime,
            isPreferredReturn: ret.isPreferredTime,
            isIdealTime,
            source: out.source,
            links: {
              googleFlights: buildGoogleFlightsRoundtripUrl(
                CONFIG.route.origin,
                out.bangkokAirport,
                out.date,
                ret.date
              ),
              skyscanner: buildSkyscannerRoundtripUrl(
                CONFIG.route.origin,
                out.bangkokAirport,
                out.date,
                ret.date
              ),
              aviasales: null,
            },
            outboundLeg: {
              id: out.id,
              origin: out.origin,
              destination: out.destination,
              airport: out.bangkokAirport,
              date: out.date,
              time: out.time,
              priceVnd: out.priceVnd,
              airlineCode: out.airlineCode,
              airlineName: out.airlineName,
              flightNumber: out.flightNumber,
              transfers: out.transfers,
              isDirect: out.isDirect,
              isPreferredTime: out.isPreferredTime,
              links: out.links,
            },
            returnLeg: {
              id: ret.id,
              origin: ret.origin,
              destination: ret.destination,
              airport: ret.bangkokAirport,
              date: ret.date,
              time: ret.time,
              priceVnd: ret.priceVnd,
              airlineCode: ret.airlineCode,
              airlineName: ret.airlineName,
              flightNumber: ret.flightNumber,
              transfers: ret.transfers,
              isDirect: ret.isDirect,
              isPreferredTime: ret.isPreferredTime,
              links: ret.links,
            },
            liveVerification: null,
          });
        }
      }
    }
  }

  // Giữ top combo ưu tiên cuối tuần (T6→CN trước) + giá rẻ nhất cho từng tháng để tháng nào cũng đủ dữ liệu
  combos.sort((a, b) => {
    const priDiff = (b.isPriorityWeekend ? 1 : 0) - (a.isPriorityWeekend ? 1 : 0);
    if (priDiff !== 0) return priDiff;
    const wkDiff = (b.isWeekendTrip ? 1 : 0) - (a.isWeekendTrip ? 1 : 0);
    if (wkDiff !== 0) return wkDiff;
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return a.departDate.localeCompare(b.departDate);
  });

  const perMonthCap = 40;
  const monthCounts = new Map();
  const kept = [];
  for (const c of combos) {
    const cnt = monthCounts.get(c.month) || 0;
    if (cnt >= perMonthCap) continue;
    monthCounts.set(c.month, cnt + 1);
    kept.push(c);
    if (kept.length >= CONFIG.oneWayCombo.maxCombosStored) break;
  }

  return kept;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'Accept-Encoding': 'gzip, deflate',
          'User-Agent': 'Saleflight-SGN-BKK-2027-PWA/2.0',
        },
        signal: AbortSignal.timeout(20000),
      });

      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          await sleep(1000 * (attempt + 1));
          continue;
        }
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${data?.error || res.statusText}`);
      }
      return data;
    } catch (err) {
      if (attempt < retries) {
        await sleep(800 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}

async function fetchTravelpayoutsAll(token) {
  const rawRoundtrip = [];
  const rawOutbound = [];
  const rawReturn = [];
  const errors = [];
  let requestCount = 0;

  async function callApi(paramsObj, targetList, label) {
    const params = new URLSearchParams({
      currency: CONFIG.currency.toLowerCase(),
      sorting: 'price',
      limit: '100',
      unique: 'false',
      token,
      ...paramsObj,
    });
    const url = `${TRAVELPAYOUTS_ENDPOINT}?${params.toString()}`;
    requestCount += 1;
    try {
      const payload = await fetchJsonWithRetry(url);
      if (payload?.success && Array.isArray(payload.data)) {
        for (const item of payload.data) {
          targetList.push({ ...item, source: 'travelpayouts' });
        }
      }
    } catch (err) {
      errors.push(`${label}: ${err.message}`);
    }
    await sleep(100);
  }

  for (let monthNum = 1; monthNum <= 12; monthNum++) {
    const monthStr = `${CONFIG.year}-${pad2(monthNum)}`;

    for (const airport of CONFIG.route.destinations) {
      // 1) Khứ hồi cùng hãng (bay thẳng + có điểm dừng)
      for (const directFlag of [true, false]) {
        await callApi(
          {
            origin: CONFIG.route.origin,
            destination: airport,
            departure_at: monthStr,
            one_way: 'false',
            direct: String(directFlag),
          },
          rawRoundtrip,
          `RT ${monthStr} SGN-${airport} direct=${directFlag}`
        );
      }

      // 2) Vé 1 chiều chiều đi: SGN → BKK/DMK
      for (const directFlag of [true, false]) {
        await callApi(
          {
            origin: CONFIG.route.origin,
            destination: airport,
            departure_at: monthStr,
            one_way: 'true',
            direct: String(directFlag),
          },
          rawOutbound,
          `OW-OUT ${monthStr} SGN-${airport} direct=${directFlag}`
        );
      }

      // 3) Vé 1 chiều chiều về: BKK/DMK → SGN
      for (const directFlag of [true, false]) {
        await callApi(
          {
            origin: airport,
            destination: CONFIG.route.origin,
            departure_at: monthStr,
            one_way: 'true',
            direct: String(directFlag),
          },
          rawReturn,
          `OW-RET ${monthStr} ${airport}-SGN direct=${directFlag}`
        );
      }
    }
  }

  return { rawRoundtrip, rawOutbound, rawReturn, requestCount, errors };
}

function shouldRunSerpApiVerification() {
  if (!process.env.SERPAPI_KEY) return false;
  if (String(process.env.SERPAPI_FORCE || '').toLowerCase() === 'true') return true;
  if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') return true;

  const nowUtc7Hour = (new Date().getUTCHours() + CONFIG.timezoneOffsetHours) % 24;
  return nowUtc7Hour < 12;
}

async function verifyTopDealsWithSerpApi(deals) {
  const apiKey = process.env.SERPAPI_KEY;
  const maxVerify = Math.max(0, Math.min(10, Number(process.env.SERPAPI_MAX_VERIFY ?? 3)));
  if (!apiKey || maxVerify === 0 || !shouldRunSerpApiVerification()) {
    return { verifiedCount: 0, skipped: true };
  }

  // Xác thực Top N deal khứ hồi cùng sân bay rẻ nhất (ưu tiên T6→CN, cuối tuần, giờ đẹp & bay thẳng)
  const candidates = deals
    .filter((d) => !d.isMixedAirport)
    .sort((a, b) => {
      const scoreA =
        (a.isPriorityWeekend ? 0 : 1) * 1000 +
        (a.isWeekendTrip ? 0 : 1) * 100 +
        (a.isIdealTime ? 0 : 1) * 10 +
        (a.isDirect ? 0 : 1);
      const scoreB =
        (b.isPriorityWeekend ? 0 : 1) * 1000 +
        (b.isWeekendTrip ? 0 : 1) * 100 +
        (b.isIdealTime ? 0 : 1) * 10 +
        (b.isDirect ? 0 : 1);
      if (scoreA !== scoreB) return scoreA - scoreB;
      return a.priceVnd - b.priceVnd;
    });

  const seenDatePairs = new Set();
  const targets = [];
  for (const deal of candidates) {
    const key = `${deal.destinationAirport}_${deal.departDate}_${deal.returnDate}`;
    if (seenDatePairs.has(key)) continue;
    seenDatePairs.add(key);
    targets.push(deal);
    if (targets.length >= maxVerify) break;
  }

  let verifiedCount = 0;

  for (const deal of targets) {
    const params = new URLSearchParams({
      engine: 'google_flights',
      departure_id: deal.origin,
      arrival_id: deal.destinationAirport,
      outbound_date: deal.departDate,
      return_date: deal.returnDate,
      type: '1',
      currency: CONFIG.currency,
      hl: 'vi',
      gl: 'vn',
      outbound_times: '5,14',
      return_times: '15,23',
      api_key: apiKey,
    });
    if (deal.isDirect) {
      params.set('stops', '1');
    }

    try {
      const data = await fetchJsonWithRetry(`${SERPAPI_ENDPOINT}?${params.toString()}`, 1);
      const list = [...(data?.best_flights || []), ...(data?.other_flights || [])];
      const cheapest = list
        .filter((f) => Number.isFinite(Number(f.price)))
        .sort((a, b) => Number(a.price) - Number(b.price))[0];

      if (cheapest) {
        const firstLeg = cheapest.flights?.[0];
        deal.liveVerification = {
          provider: 'google_flights_serpapi',
          verifiedPriceVnd: Math.round(Number(cheapest.price)),
          airline: firstLeg?.airline || deal.airlineName,
          outboundDepTime: firstLeg?.departure_airport?.time?.slice(11, 16) || deal.departTime,
          verifiedAt: new Date().toISOString(),
          googleFlightsUrl: data?.search_metadata?.google_flights_url || deal.links.googleFlights,
        };
        verifiedCount += 1;
      }
    } catch (err) {
      console.warn(`[SerpApi] Không thể xác thực ${deal.departDate}→${deal.returnDate}: ${err.message}`);
    }

    await sleep(300);
  }

  return { verifiedCount, skipped: false };
}

function deduplicateAndSortDeals(deals) {
  const map = new Map();
  for (const deal of deals) {
    const existing = map.get(deal.id);
    if (!existing || deal.priceVnd < existing.priceVnd) {
      map.set(deal.id, deal);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const priDiff = (b.isPriorityWeekend ? 1 : 0) - (a.isPriorityWeekend ? 1 : 0);
    if (priDiff !== 0) return priDiff;
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return a.departDate.localeCompare(b.departDate);
  });
}

function buildMonthlySummary(deals) {
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const monthKey = `${CONFIG.year}-${pad2(m)}`;
    const monthDeals = deals.filter((d) => d.month === monthKey);
    const preferredDeals = monthDeals.filter((d) => d.isPreferredDuration);
    const idealDeals = preferredDeals.filter((d) => d.isIdealTime && d.isDirect);

    months.push({
      month: monthKey,
      monthNumber: m,
      available: monthDeals.length > 0,
      dealCount: monthDeals.length,
      preferredCount: preferredDeals.length,
      idealDirectCount: idealDeals.length,
      cheapestAllVnd: monthDeals.length ? Math.min(...monthDeals.map((d) => d.priceVnd)) : null,
      cheapestPreferredVnd: preferredDeals.length
        ? Math.min(...preferredDeals.map((d) => d.priceVnd))
        : null,
      cheapestIdealVnd: idealDeals.length ? Math.min(...idealDeals.map((d) => d.priceVnd)) : null,
    });
  }
  return months;
}

function generateDemoData() {
  const nowIso = new Date().toISOString();

  // 1) Vé khứ hồi cùng hãng mẫu
  const rtSamples = [
    { dest: 'DMK', dep: '2027-01-15T08:40:00+07:00', ret: '2027-01-17T19:15:00+07:00', airline: 'FD', num: '651', price: 2980000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-01-21T11:15:00+07:00', ret: '2027-01-24T17:30:00+07:00', airline: 'VZ', num: '971', price: 3150000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-02-19T09:20:00+07:00', ret: '2027-02-21T20:10:00+07:00', airline: 'SL', num: '219', price: 2490000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-02-25T10:35:00+07:00', ret: '2027-02-28T18:20:00+07:00', airline: 'VJ', num: '803', price: 2620000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-03-12T08:15:00+07:00', ret: '2027-03-14T19:45:00+07:00', airline: 'FD', num: '651', price: 2140000, tr: 0, dur: 95, verified: 2190000 },
    { dest: 'BKK', dep: '2027-03-18T11:15:00+07:00', ret: '2027-03-21T17:15:00+07:00', airline: 'VJ', num: '801', price: 2290000, tr: 0, dur: 90, verified: 2320000 },
    { dest: 'BKK', dep: '2027-03-19T17:50:00+07:00', ret: '2027-03-21T09:10:00+07:00', airline: 'VN', num: '605', price: 2650000, tr: 0, dur: 95 },
    { dest: 'DMK', dep: '2027-04-02T09:05:00+07:00', ret: '2027-04-05T20:30:00+07:00', airline: 'FD', num: '653', price: 2560000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-04-22T12:20:00+07:00', ret: '2027-04-25T18:40:00+07:00', airline: 'VN', num: '601', price: 3290000, tr: 0, dur: 95 },
    { dest: 'DMK', dep: '2027-05-14T08:30:00+07:00', ret: '2027-05-16T19:50:00+07:00', airline: 'FD', num: '651', price: 1960000, tr: 0, dur: 95, verified: 1995000 },
    { dest: 'BKK', dep: '2027-05-20T10:50:00+07:00', ret: '2027-05-23T17:45:00+07:00', airline: 'VJ', num: '803', price: 2080000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-06-11T08:40:00+07:00', ret: '2027-06-13T19:20:00+07:00', airline: 'FD', num: '651', price: 2180000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-06-17T11:30:00+07:00', ret: '2027-06-20T18:10:00+07:00', airline: 'VZ', num: '971', price: 2350000, tr: 0, dur: 90 },
    { dest: 'BKK', dep: '2027-07-09T09:45:00+07:00', ret: '2027-07-11T20:00:00+07:00', airline: 'VJ', num: '801', price: 2420000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-07-22T12:15:00+07:00', ret: '2027-07-25T18:55:00+07:00', airline: 'FD', num: '655', price: 2260000, tr: 0, dur: 95 },
    { dest: 'DMK', dep: '2027-08-13T08:25:00+07:00', ret: '2027-08-15T19:40:00+07:00', airline: 'FD', num: '651', price: 1890000, tr: 0, dur: 95, verified: 1920000 },
    { dest: 'BKK', dep: '2027-08-19T11:05:00+07:00', ret: '2027-08-22T17:50:00+07:00', airline: 'VJ', num: '803', price: 2050000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-09-10T09:10:00+07:00', ret: '2027-09-12T20:15:00+07:00', airline: 'SL', num: '219', price: 1980000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-09-16T11:45:00+07:00', ret: '2027-09-19T19:05:00+07:00', airline: 'VN', num: '601', price: 2890000, tr: 0, dur: 95 },
    { dest: 'DMK', dep: '2027-10-08T08:50:00+07:00', ret: '2027-10-10T19:30:00+07:00', airline: 'FD', num: '651', price: 2340000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-10-15T09:00:00+07:00', ret: '2027-10-19T17:40:00+07:00', airline: 'PG', num: '992', price: 2490000, tr: 0, dur: 95 },
    { dest: 'DMK', dep: '2027-10-15T07:10:00+07:00', ret: '2027-10-18T22:15:00+07:00', airline: 'AK', num: '521', price: 2210000, tr: 1, dur: 295 },
  ];

  // 2) Vé 1 chiều chiều đi (SGN → BKK/DMK) & chiều về (BKK/DMK → SGN) để ghép combo rẻ hơn cả khứ hồi!
  const owOutboundSamples = [
    { dest: 'BKK', dep: '2027-03-12T08:35:00+07:00', airline: 'VJ', num: '801', price: 960000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-03-12T09:10:00+07:00', airline: 'SL', num: '219', price: 1020000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-05-14T08:40:00+07:00', airline: 'VJ', num: '801', price: 890000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-05-14T10:15:00+07:00', airline: 'FD', num: '651', price: 930000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-05-20T11:15:00+07:00', airline: 'VZ', num: '971', price: 940000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-06-11T09:05:00+07:00', airline: 'SL', num: '219', price: 980000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-08-13T08:35:00+07:00', airline: 'VJ', num: '801', price: 860000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-08-13T09:50:00+07:00', airline: 'FD', num: '651', price: 910000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-08-19T11:05:00+07:00', airline: 'VJ', num: '803', price: 920000, tr: 0, dur: 90 },
    { dest: 'DMK', dep: '2027-09-10T08:55:00+07:00', airline: 'DD', num: '3211', price: 940000, tr: 0, dur: 95 },
    { dest: 'BKK', dep: '2027-10-08T09:15:00+07:00', airline: 'VJ', num: '801', price: 1090000, tr: 0, dur: 90 },
  ];

  const owReturnSamples = [
    { orig: 'DMK', dep: '2027-03-14T19:45:00+07:00', airline: 'FD', num: '658', price: 980000, tr: 0, dur: 95 },
    { orig: 'BKK', dep: '2027-03-15T18:20:00+07:00', airline: 'VZ', num: '974', price: 1040000, tr: 0, dur: 90 },
    { orig: 'DMK', dep: '2027-05-16T19:50:00+07:00', airline: 'FD', num: '658', price: 880000, tr: 0, dur: 95 },
    { orig: 'DMK', dep: '2027-05-17T20:25:00+07:00', airline: 'SL', num: '220', price: 910000, tr: 0, dur: 95 },
    { orig: 'BKK', dep: '2027-05-18T18:10:00+07:00', airline: 'VJ', num: '806', price: 870000, tr: 0, dur: 90 },
    { orig: 'DMK', dep: '2027-05-23T18:30:00+07:00', airline: 'FD', num: '656', price: 920000, tr: 0, dur: 95 },
    { orig: 'BKK', dep: '2027-06-13T19:15:00+07:00', airline: 'VJ', num: '806', price: 990000, tr: 0, dur: 90 },
    { orig: 'DMK', dep: '2027-08-15T19:40:00+07:00', airline: 'FD', num: '658', price: 850000, tr: 0, dur: 95 },
    { orig: 'BKK', dep: '2027-08-16T17:55:00+07:00', airline: 'VZ', num: '974', price: 890000, tr: 0, dur: 90 },
    { orig: 'DMK', dep: '2027-08-22T20:10:00+07:00', airline: 'SL', num: '220', price: 900000, tr: 0, dur: 95 },
    { orig: 'BKK', dep: '2027-09-12T18:50:00+07:00', airline: 'VJ', num: '806', price: 950000, tr: 0, dur: 90 },
    { orig: 'DMK', dep: '2027-10-10T20:05:00+07:00', airline: 'FD', num: '658', price: 1050000, tr: 0, dur: 95 },
  ];

  const roundtripDeals = rtSamples
    .map((s) =>
      enrichRoundtripDeal({
        origin: 'SGN',
        origin_airport: 'SGN',
        destination: s.dest,
        destination_airport: s.dest,
        departure_at: s.dep,
        return_at: s.ret,
        airline: s.airline,
        flight_number: s.num,
        price: s.price,
        transfers: s.tr,
        return_transfers: s.tr,
        duration_to: s.dur,
        duration_back: s.dur,
        source: 'demo',
        liveVerification: s.verified
          ? {
              provider: 'google_flights_serpapi',
              verifiedPriceVnd: s.verified,
              airline: getAirlineName(s.airline),
              outboundDepTime: s.dep.slice(11, 16),
              verifiedAt: nowIso,
              googleFlightsUrl: buildGoogleFlightsRoundtripUrl('SGN', s.dest, s.dep.slice(0, 10), s.ret.slice(0, 10)),
            }
          : null,
      })
    )
    .filter(Boolean);

  const outboundLegs = deduplicateOneWayLegs(
    owOutboundSamples
      .map((s) =>
        enrichOneWayLeg(
          {
            origin: 'SGN',
            origin_airport: 'SGN',
            destination: s.dest,
            destination_airport: s.dest,
            departure_at: s.dep,
            airline: s.airline,
            flight_number: s.num,
            price: s.price,
            transfers: s.tr,
            duration_to: s.dur,
            source: 'demo',
          },
          'outbound'
        )
      )
      .filter(Boolean)
  );

  const returnLegs = deduplicateOneWayLegs(
    owReturnSamples
      .map((s) =>
        enrichOneWayLeg(
          {
            origin: s.orig,
            origin_airport: s.orig,
            destination: 'SGN',
            destination_airport: 'SGN',
            departure_at: s.dep,
            airline: s.airline,
            flight_number: s.num,
            price: s.price,
            transfers: s.tr,
            duration_to: s.dur,
            source: 'demo',
          },
          'return'
        )
      )
      .filter(Boolean)
  );

  return { roundtripDeals, outboundLegs, returnLegs };
}

async function updateHistory(deals, mode, { useFirebase = false } = {}) {
  let history = [];
  if (mode === 'live') {
    let existing = null;
    if (useFirebase) {
      try {
        existing = await rtdbGet('history');
      } catch (err) {
        console.warn(`[Saleflight] Không đọc được history từ Firebase, thử fallback file local: ${err.message}`);
      }
    }
    if (!existing) {
      try {
        existing = JSON.parse(await fs.readFile(HISTORY_FILE, 'utf8'));
      } catch {
        existing = null;
      }
    }
    if (Array.isArray(existing?.points)) {
      history = existing.points.filter((p) => p.mode !== 'demo');
    }
  } else {
    const today = new Date();
    const demoPrices = [2280000, 2140000, 1980000, 1940000, 1770000, 1710000];
    history = demoPrices.map((p, idx) => {
      const d = new Date(today.getTime() - (demoPrices.length - 1 - idx) * 86400000);
      const local = new Date(d.getTime() + CONFIG.timezoneOffsetHours * 3600 * 1000);
      const dateStr = `${local.getUTCFullYear()}-${pad2(local.getUTCMonth() + 1)}-${pad2(local.getUTCDate())}`;
      return {
        date: dateStr,
        minIdealPriceVnd: p,
        minAllPriceVnd: p,
        mode: 'demo',
      };
    });
  }

  if (mode === 'live' && deals.length > 0) {
    const nowLocal = new Date(Date.now() + CONFIG.timezoneOffsetHours * 3600 * 1000);
    const todayStr = `${nowLocal.getUTCFullYear()}-${pad2(nowLocal.getUTCMonth() + 1)}-${pad2(nowLocal.getUTCDate())}`;

    const idealDeals = deals.filter((d) => d.isPreferredDuration && d.isIdealTime && d.isDirect);
    const preferredDeals = deals.filter((d) => d.isPreferredDuration);

    const minAll = Math.min(...deals.map((d) => d.priceVnd));
    const minIdeal = idealDeals.length
      ? Math.min(...idealDeals.map((d) => d.priceVnd))
      : preferredDeals.length
        ? Math.min(...preferredDeals.map((d) => d.priceVnd))
        : minAll;

    const point = {
      date: todayStr,
      minIdealPriceVnd: minIdeal,
      minAllPriceVnd: minAll,
      mode: 'live',
    };

    const existingIdx = history.findIndex((p) => p.date === todayStr);
    if (existingIdx >= 0) {
      history[existingIdx] = {
        ...point,
        minIdealPriceVnd: Math.min(history[existingIdx].minIdealPriceVnd, point.minIdealPriceVnd),
        minAllPriceVnd: Math.min(history[existingIdx].minAllPriceVnd, point.minAllPriceVnd),
      };
    } else {
      history.push(point);
    }

    history = history.slice(-180);
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    mode,
    points: history,
  };

  if (mode === 'live' && useFirebase) {
    await rtdbPut('history', payload);
    if (String(process.env.WRITE_LOCAL_JSON || '').toLowerCase() === 'true') {
      await fs.writeFile(HISTORY_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    }
  } else {
    await fs.writeFile(HISTORY_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }
  return payload;
}

async function main() {
  await loadEnvFile();
  const isDemo = process.argv.includes('--demo');
  const token = process.env.TRAVELPAYOUTS_TOKEN;

  if (!isDemo && !token) {
    console.error(
      'Thiếu biến môi trường TRAVELPAYOUTS_TOKEN.\n' +
        '- Để chạy quét giá thật: thêm TRAVELPAYOUTS_TOKEN vào .env (hoặc GitHub Secrets).\n' +
        '- Để tạo dữ liệu mẫu xem giao diện: chạy `npm run fetch:demo`.'
    );
    process.exitCode = 1;
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });

  let roundtripDeals = [];
  let outboundLegs = [];
  let returnLegs = [];
  let mode = 'demo';
  let metaStats = {
    travelpayoutsRequests: 0,
    serpApiVerifiedCount: 0,
    serpApiSkipped: true,
    errors: [],
  };

  if (isDemo) {
    console.log('[Saleflight] Đang tạo snapshot dữ liệu mẫu 2027 (Khứ hồi + Ghép vé 1 chiều)...');
    const demo = generateDemoData();
    roundtripDeals = demo.roundtripDeals;
    outboundLegs = demo.outboundLegs;
    returnLegs = demo.returnLegs;
    metaStats.serpApiVerifiedCount = roundtripDeals.filter((d) => d.liveVerification).length;
  } else {
    mode = 'live';
    console.log('[Saleflight] Đang quét vé khứ hồi & 1 chiều SGN ↔ BKK/DMK năm 2027 từ Travelpayouts v3...');
    const fetched = await fetchTravelpayoutsAll(token);
    metaStats.travelpayoutsRequests = fetched.requestCount;
    metaStats.errors = fetched.errors;

    roundtripDeals = deduplicateAndSortDeals(
      fetched.rawRoundtrip.map(enrichRoundtripDeal).filter(Boolean)
    );
    outboundLegs = deduplicateOneWayLegs(
      fetched.rawOutbound.map((item) => enrichOneWayLeg(item, 'outbound')).filter(Boolean)
    );
    returnLegs = deduplicateOneWayLegs(
      fetched.rawReturn.map((item) => enrichOneWayLeg(item, 'return')).filter(Boolean)
    );

    console.log(
      `[Saleflight] Thu được ${roundtripDeals.length} vé khứ hồi, ${outboundLegs.length} vé 1 chiều đi, ${returnLegs.length} vé 1 chiều về (${fetched.requestCount} requests).`
    );
  }

  const mixedOneWayCombos = buildOneWayCombos(outboundLegs, returnLegs);
  const allDeals = deduplicateAndSortDeals([...roundtripDeals, ...mixedOneWayCombos]);

  if (mode === 'live') {
    const serpRes = await verifyTopDealsWithSerpApi(allDeals);
    metaStats.serpApiVerifiedCount = serpRes.verifiedCount;
    metaStats.serpApiSkipped = serpRes.skipped;
    if (!serpRes.skipped) {
      console.log(`[Saleflight] Đã xác thực giá live qua SerpApi cho ${serpRes.verifiedCount} deal.`);
    }
  }

  const months = buildMonthlySummary(allDeals);
  const idealDeals = allDeals.filter((d) => d.isPreferredDuration && d.isIdealTime && d.isDirect);
  const preferredDeals = allDeals.filter((d) => d.isPreferredDuration);

  const snapshot = {
    schemaVersion: 2,
    mode,
    updatedAt: new Date().toISOString(),
    config: {
      origin: CONFIG.route.origin,
      destinations: CONFIG.route.destinations,
      year: CONFIG.year,
      currency: CONFIG.currency,
      preferredNights: CONFIG.preferredNights,
      weekendSchedules: CONFIG.weekend.schedules,
      outboundWindow: CONFIG.outboundWindow,
      returnWindow: CONFIG.returnWindow,
      defaultTargetPriceVnd: CONFIG.defaultTargetPriceVnd,
    },
    summary: {
      totalDeals: allDeals.length,
      roundtripDeals: roundtripDeals.length,
      mixedOneWayDeals: mixedOneWayCombos.length,
      oneWayOutboundCount: outboundLegs.length,
      oneWayReturnCount: returnLegs.length,
      preferredDurationDeals: preferredDeals.length,
      idealDirectDeals: idealDeals.length,
      cheapestAllVnd: allDeals.length ? Math.min(...allDeals.map((d) => d.priceVnd)) : null,
      cheapestIdealVnd: idealDeals.length ? Math.min(...idealDeals.map((d) => d.priceVnd)) : null,
      availableMonths: months.filter((m) => m.available).length,
      ...metaStats,
    },
    months,
    deals: allDeals,
    oneWay: {
      outbound: outboundLegs.slice(0, 300),
      return: returnLegs.slice(0, 300),
    },
  };

  const useFirebase = mode === 'live' && isFirebaseWriteConfigured();
  if (mode === 'live' && isFirebaseConfigured() && !isFirebaseWriteConfigured()) {
    throw new Error(
      'Đã cấu hình FIREBASE_DATABASE_URL nhưng thiếu FIREBASE_SERVICE_ACCOUNT_JSON để ghi dữ liệu lên Firebase RTDB.'
    );
  }

  if (useFirebase) {
    await writeFlightSnapshotToRtdb(snapshot);
    await updateHistory(allDeals, mode, { useFirebase: true });
    if (String(process.env.WRITE_LOCAL_JSON || '').toLowerCase() === 'true') {
      await fs.writeFile(FLIGHTS_FILE, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    }
    console.log(
      `[Saleflight] Đã ghi dữ liệu lên Firebase RTDB (/${getFirebaseRootPath()}/{meta,deals,oneWay,history}) ` +
        `(${allDeals.length} tổng deal = ${roundtripDeals.length} khứ hồi + ${mixedOneWayCombos.length} ghép 1 chiều; ` +
        `1 chiều: ${outboundLegs.length} đi / ${returnLegs.length} về; mode=${mode}).`
    );
  } else {
    await fs.writeFile(FLIGHTS_FILE, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    await updateHistory(allDeals, mode, { useFirebase: false });
    console.log(
      `[Saleflight] Đã ghi ${path.relative(ROOT_DIR, FLIGHTS_FILE)} ` +
        `(${allDeals.length} tổng deal = ${roundtripDeals.length} khứ hồi + ${mixedOneWayCombos.length} ghép 1 chiều; ` +
        `1 chiều: ${outboundLegs.length} đi / ${returnLegs.length} về; mode=${mode}).`
    );
  }

  // Tự động kiểm tra & gửi thông báo qua Zalo Bot khi chạy chế độ live (hoặc khi ép NOTIFY_FORCE=true)
  if (mode === 'live' || String(process.env.NOTIFY_FORCE || '').toLowerCase() === 'true') {
    const notifyRes = await evaluateAndNotify(snapshot);
    if (notifyRes.sentChannels.length > 0) {
      console.log(
        `[Saleflight] Đã gửi thông báo vé rẻ nhất qua Zalo Bot (${notifyRes.reason}).`
      );
    } else if (notifyRes.skippedReason) {
      console.log(`[Saleflight] Thông báo: ${notifyRes.skippedReason}`);
    }
    if (notifyRes.errors?.length > 0) {
      for (const errMsg of notifyRes.errors) {
        console.warn(`[Saleflight] Lỗi gửi thông báo Zalo Bot: ${errMsg}`);
      }
    }
  }
  if (metaStats.errors.length > 0) {
    console.warn(`[Saleflight] Có ${metaStats.errors.length} cảnh báo nhỏ khi gọi API:`);
    for (const msg of metaStats.errors.slice(0, 5)) {
      console.warn(`  - ${msg}`);
    }
  }
}

main().catch((err) => {
  console.error('[Saleflight] Lỗi không mong đợi:', err);
  process.exitCode = 1;
});
