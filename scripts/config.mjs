export const CONFIG = {
  route: {
    origin: 'SGN',
    originName: 'TP.HCM (Tân Sơn Nhất)',
    destinations: ['BKK', 'DMK'],
    bangkokGroupParam: 'BKK,DMK',
    bangkokKgmid: '/m/0fn2g',
    destinationNames: {
      BKK: 'Bangkok (Suvarnabhumi)',
      DMK: 'Bangkok (Don Mueang)',
    },
  },
  currency: 'VND',
  language: 'vi',
  country: 'vn',
  timezoneOffsetHours: 7, // UTC+7 (Asia/Ho_Chi_Minh & Asia/Bangkok)

  // Chỉ quét duy nhất các cặp T6 → CN (2 đêm) trong tháng mục tiêu
  weekend: {
    departDow: 5, // Thứ 6
    returnDow: 0, // Chủ Nhật
    nights: 2,
    label: 'T6 → CN',
  },

  // Chính sách quản lý quota & cache backup SerpApi (gói Free: 250 quota/tháng)
  serpapi: {
    baseUrl: 'https://serpapi.com',
    monthlyLimit: 250,
    flightCacheTtlMs: 60 * 60 * 1000, // 1 giờ (khớp cache server-side SerpApi)
    calendarCacheTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 ngày cho Calendar API
    partnerCacheTtlMs: 24 * 60 * 60 * 1000, // 24 giờ cho so sánh đại lý thứ 3
    syncLockTtlMs: 90 * 1000, // 90 giây chống bấm đúp song song
    maxConcurrency: 4,
  },

  // Giới hạn ghép combo tối đa mỗi tháng để dữ liệu nhẹ & mượt trên di động
  combo: {
    maxPerWeekendLegs: 24,
    maxCombosStored: 400,
  },

  // Khung giờ bay đẹp mặc định (giờ địa phương UTC+7)
  // Chiều đi: sáng hoặc trưa (05:00 - 14:00)
  outboundWindow: {
    startMinutes: 5 * 60,
    endMinutes: 14 * 60,
    label: '05:00 – 14:00',
  },
  // Chiều về: chiều hoặc tối (15:00 - 23:59)
  returnWindow: {
    startMinutes: 15 * 60,
    endMinutes: 23 * 60 + 59,
    label: '15:00 – 23:59',
  },

  defaultTargetPriceVnd: 2500000,
  selectableMonthCount: 12, // Tháng hiện tại + 11 tháng tới

  // Bảng mã & tên hãng hàng không phổ biến trên chặng SGN ↔ BKK/DMK
  airlines: {
    VJ: 'Vietjet Air',
    VZ: 'Thai Vietjet Air',
    FD: 'Thai AirAsia',
    AK: 'AirAsia',
    SL: 'Thai Lion Air',
    DD: 'Nok Air',
    VN: 'Vietnam Airlines',
    TG: 'Thai Airways',
    PG: 'Bangkok Airways',
    QH: 'Bamboo Airways',
    VU: 'Vietravel Airlines',
    BL: 'Pacific Airlines',
    TR: 'Scoot',
    SQ: 'Singapore Airlines',
    MH: 'Malaysia Airlines',
    OD: 'Batik Air Malaysia',
    WE: 'Thai Airways',
    '5J': 'Cebu Pacific',
    FZ: 'flydubai',
    PR: 'Philippine Airlines',
    CX: 'Cathay Pacific',
    CI: 'China Airlines',
    BR: 'EVA Air',
    KE: 'Korean Air',
    OZ: 'Asiana Airlines',
    QR: 'Qatar Airways',
    EK: 'Emirates',
    EY: 'Etihad Airways',
    '6E': 'IndiGo',
    K6: 'Air Cambodia',
    QV: 'Lao Airlines',
    '8M': 'Myanmar Airways',
  },

  // Ánh xạ tên hãng từ Google Flights (tiếng Anh / tiếng Việt) về mã IATA
  airlineNameToCode: {
    'vietjet': 'VJ',
    'vietjet air': 'VJ',
    'vietjetair': 'VJ',
    'thai vietjet': 'VZ',
    'thai vietjet air': 'VZ',
    'thai airasia': 'FD',
    'airasia': 'AK',
    'thai lion air': 'SL',
    'thai lion mentari': 'SL',
    'nok air': 'DD',
    'vietnam airlines': 'VN',
    'thai airways': 'TG',
    'thai airways international': 'TG',
    'bangkok airways': 'PG',
    'bamboo airways': 'QH',
    'vietravel airlines': 'VU',
    'pacific airlines': 'BL',
    'scoot': 'TR',
    'singapore airlines': 'SQ',
    'malaysia airlines': 'MH',
    'batik air': 'OD',
    'batik air malaysia': 'OD',
    'air cambodia': 'K6',
    'cambodia angkor air': 'K6',
    'lao airlines': 'QV',
    'cathay pacific': 'CX',
    'china airlines': 'CI',
    'eva air': 'BR',
    'qatar airways': 'QR',
    'emirates': 'EK',
  },

  // Trang đặt vé chính thức của từng hãng hàng không
  airlineBookingUrls: {
    VJ: 'https://www.vietjetair.com/vi',
    VZ: 'https://www.vietjetair.com/vi',
    FD: 'https://www.airasia.com/vi/vn',
    AK: 'https://www.airasia.com/vi/vn',
    SL: 'https://www.lionairthai.com/en/',
    DD: 'https://www.nokair.com/',
    VN: 'https://www.vietnamairlines.com/vn/vi/home',
    TG: 'https://www.thaiairways.com/en_VN/index.page',
    PG: 'https://www.bangkokair.com/',
    QH: 'https://www.bambooairways.com/vn/vi/home',
    VU: 'https://www.vietravelairlines.com/vn/vi',
    BL: 'https://www.pacificairlines.com/vn/vi/',
    TR: 'https://www.flyscoot.com/vi',
    SQ: 'https://www.singaporeair.com/vi_VN/vn/home',
    MH: 'https://www.malaysiaairlines.com/vn/en/home.html',
    OD: 'https://www.batikair.com.my/',
    WE: 'https://www.thaiairways.com/en_VN/index.page',
    '5J': 'https://www.cebupacificair.com/en-VN/',
    FZ: 'https://www.flydubai.com/en/',
    PR: 'https://www.philippineairlines.com/',
    CX: 'https://www.cathaypacific.com/cx/vi_VN.html',
    CI: 'https://www.china-airlines.com/vn/vi',
    BR: 'https://www.evaair.com/vi-vn/index.html',
    KE: 'https://www.koreanair.com/',
    OZ: 'https://flyasiana.com/',
    QR: 'https://www.qatarairways.com/vi-vn/homepage.html',
    EK: 'https://www.emirates.com/vn/vietnamese/',
    EY: 'https://www.etihad.com/en-vn/',
    '6E': 'https://www.goindigo.in/',
    K6: 'https://www.cambodiaangkorair.com/',
    QV: 'https://laoairlines.com/',
    '8M': 'https://maiair.com/',
  },
};

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function isValidMonthKey(monthKey) {
  return typeof monthKey === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey.trim());
}

export function getVietnamNowParts(nowMs = Date.now()) {
  const shifted = new Date(nowMs + CONFIG.timezoneOffsetHours * 3600 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const todayIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  return { year, month, day, todayIso, monthKey };
}

export function addMonthsToKey(monthKey, offsetMonths) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + offsetMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getSelectableMonths(count = CONFIG.selectableMonthCount, nowMs = Date.now()) {
  const { monthKey } = getVietnamNowParts(nowMs);
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push(addMonthsToKey(monthKey, i));
  }
  return result;
}

export function getDefaultTargetMonth(nowMs = Date.now()) {
  const envMonth = String(process.env.TARGET_MONTH || '').trim();
  if (isValidMonthKey(envMonth)) return envMonth;
  const { monthKey } = getVietnamNowParts(nowMs);
  return addMonthsToKey(monthKey, 1);
}

export function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getIsoWeekday(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getMonthDateBounds(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    year: y,
    month: m,
    daysInMonth,
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(daysInMonth).padStart(2, '0')}`,
  };
}

export function formatShortDayMonth(isoDate) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function formatMonthLabelVi(monthKey) {
  if (!isValidMonthKey(monthKey)) return monthKey || '';
  const [y, m] = monthKey.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

export function formatDateWithWeekdayVi(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  const dow = WEEKDAYS_VI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dow}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

/**
 * Liệt kê tất cả các cặp cuối tuần T6 → CN có ngày đi (Thứ 6) nằm trong tháng `monthKey`.
 * Nếu `includePast = false`, tự động bỏ qua các ngày Thứ 6 đã qua so với ngày hiện tại (giờ VN) để tiết kiệm quota.
 */
export function getFridaysInMonth(monthKey, { includePast = true, nowMs = Date.now() } = {}) {
  if (!isValidMonthKey(monthKey)) return [];
  const { daysInMonth } = getMonthDateBounds(monthKey);
  const { todayIso } = getVietnamNowParts(nowMs);
  const pairs = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const departDate = `${monthKey}-${String(day).padStart(2, '0')}`;
    if (getIsoWeekday(departDate) !== CONFIG.weekend.departDow) continue;
    if (!includePast && departDate < todayIso) continue;
    const returnDate = addDaysIso(departDate, CONFIG.weekend.nights);
    pairs.push({
      weekendId: `${departDate}_${returnDate}`,
      departDate,
      returnDate,
      nights: CONFIG.weekend.nights,
      label: `${formatShortDayMonth(departDate)} → ${formatShortDayMonth(returnDate)}`,
      shortLabel: `T6 ${formatShortDayMonth(departDate)} → CN ${formatShortDayMonth(returnDate)}`,
    });
  }

  return pairs;
}

export function inferAirlineCode(flightNumber = '', airlineName = '') {
  const fnMatch = String(flightNumber || '')
    .trim()
    .toUpperCase()
    .match(/^([A-Z0-9]{2})\s*\d+/);
  if (fnMatch) return fnMatch[1];

  const normalized = String(airlineName || '')
    .trim()
    .toLowerCase();
  if (normalized && CONFIG.airlineNameToCode[normalized]) {
    return CONFIG.airlineNameToCode[normalized];
  }

  // Khớp gần đúng tên hãng
  if (normalized) {
    for (const [key, code] of Object.entries(CONFIG.airlineNameToCode)) {
      if (normalized.includes(key)) return code;
    }
  }

  return normalized ? normalized.slice(0, 2).toUpperCase() : 'XX';
}

export function getAirlineName(code, fallbackName = '') {
  const upper = String(code || '').trim().toUpperCase();
  if (upper && CONFIG.airlines[upper]) return CONFIG.airlines[upper];
  return String(fallbackName || '').trim() || upper || 'Hãng bay';
}

export function getAirlineBookingUrl(code, fallbackName = '') {
  const upper = String(code || '').trim().toUpperCase();
  if (upper && CONFIG.airlineBookingUrls[upper]) {
    return CONFIG.airlineBookingUrls[upper];
  }
  const query = `${fallbackName || getAirlineName(upper)} official website booking`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export function getAirlineLogoUrl(code) {
  const upper = String(code || '').trim().toUpperCase();
  if (!upper || upper === 'XX') return '';
  return `https://www.gstatic.com/flights/airline_logos/70px/${encodeURIComponent(upper)}.png`;
}

// Danh mục tên miền & trang đặt vé trực tiếp của các đối tác OTA phổ biến trên Google Flights
export const PARTNER_DIRECTORY = {
  'trip.com': { domain: 'trip.com', url: 'https://vn.trip.com/flights/' },
  'agoda': { domain: 'agoda.com', url: 'https://www.agoda.com/vi-vn/flights' },
  'traveloka': { domain: 'traveloka.com', url: 'https://www.traveloka.com/vi-vn/flight' },
  'gotogate': { domain: 'gotogate.com', url: 'https://www.gotogate.com/' },
  'mytrip': { domain: 'mytrip.com', url: 'https://www.mytrip.com/' },
  'booking.com': { domain: 'booking.com', url: 'https://www.booking.com/flights/' },
  'kiwi.com': { domain: 'kiwi.com', url: 'https://www.kiwi.com/vn/' },
  'kiwi': { domain: 'kiwi.com', url: 'https://www.kiwi.com/vn/' },
  'expedia': { domain: 'expedia.com', url: 'https://www.expedia.com/Flights' },
  'priceline': { domain: 'priceline.com', url: 'https://www.priceline.com/flights/' },
  'kayak': { domain: 'kayak.com', url: 'https://www.kayak.com.vn/flights' },
  'skyscanner': { domain: 'skyscanner.com.vn', url: 'https://www.skyscanner.com.vn/' },
  'edreams': { domain: 'edreams.com', url: 'https://www.edreams.com/' },
  'opodo': { domain: 'opodo.com', url: 'https://www.opodo.com/' },
  'flightnetwork': { domain: 'flightnetwork.com', url: 'https://www.flightnetwork.com/' },
  'lastminute': { domain: 'lastminute.com', url: 'https://www.lastminute.com/' },
  'lastminute.com': { domain: 'lastminute.com', url: 'https://www.lastminute.com/' },
  'cleartrip': { domain: 'cleartrip.com', url: 'https://www.cleartrip.com/' },
  'cheapoair': { domain: 'cheapoair.com', url: 'https://www.cheapoair.com/' },
  'easemytrip': { domain: 'easemytrip.com', url: 'https://www.easemytrip.com/' },
  'makemytrip': { domain: 'makemytrip.com', url: 'https://www.makemytrip.com/flights/' },
  'goibibo': { domain: 'goibibo.com', url: 'https://www.goibibo.com/flights/' },
  'budgetair': { domain: 'budgetair.com', url: 'https://www.budgetair.com/' },
  'cheaptickets': { domain: 'cheaptickets.com', url: 'https://www.cheaptickets.com/' },
  'orbitz': { domain: 'orbitz.com', url: 'https://www.orbitz.com/Flights' },
  'travelocity': { domain: 'travelocity.com', url: 'https://www.travelocity.com/Flights' },
  'airpaz': { domain: 'airpaz.com', url: 'https://www.airpaz.com/vi/flight' },
  'tiket.com': { domain: 'tiket.com', url: 'https://www.tiket.com/pesawat' },
  'ivivu': { domain: 'ivivu.com', url: 'https://www.ivivu.com/ve-may-bay' },
  'bestprice': { domain: 'bestprice.vn', url: 'https://www.bestprice.vn/ve-may-bay' },
  'abay': { domain: 'abay.vn', url: 'https://www.abay.vn/' },
  'vntrip': { domain: 'vntrip.vn', url: 'https://www.vntrip.vn/ve-may-bay' },
  'supersaver': { domain: 'supersavertravel.se', url: 'https://www.supersavertravel.se/' },
  'kissandfly': { domain: 'kissandfly.com', url: 'https://kissandfly.com/' },
  'myholidays': { domain: 'myholidays.com', url: 'https://www.myholidays.com/' },
  'bravofly': { domain: 'bravofly.com', url: 'https://www.bravofly.com/' },
  'esky': { domain: 'esky.com', url: 'https://www.esky.com/' },
  'wego': { domain: 'wego.com', url: 'https://www.wego.vn/flights' },
  'momondo': { domain: 'momondo.com', url: 'https://www.momondo.com/flights' },
  'travelgenio': { domain: 'travelgenio.com', url: 'https://www.travelgenio.com/' },
  'onetravel': { domain: 'onetravel.com', url: 'https://www.onetravel.com/' },
  'hopper': { domain: 'hopper.com', url: 'https://www.hopper.com/' },
};

export function extractDomainFromUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

export function getPartnerLogoUrl(domain) {
  const clean = String(domain || '').trim().toLowerCase().replace(/^www\./, '');
  if (!clean) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=64`;
}

export function resolvePartnerDirectoryInfo(bookWith = '', directUrl = '') {
  const normalized = String(bookWith || '').trim().toLowerCase();
  let matched = PARTNER_DIRECTORY[normalized] || null;

  if (!matched && normalized) {
    for (const [key, entry] of Object.entries(PARTNER_DIRECTORY)) {
      if (normalized.includes(key) || key.includes(normalized)) {
        matched = entry;
        break;
      }
    }
  }

  const urlDomain = extractDomainFromUrl(directUrl);
  const isGoogleDomain =
    urlDomain === 'google.com' ||
    urlDomain.endsWith('.google.com') ||
    urlDomain === 'gstatic.com' ||
    urlDomain.endsWith('.gstatic.com');

  let domain = (!isGoogleDomain && urlDomain) || matched?.domain || '';
  if (!domain && /^[a-z0-9-]+(\.[a-z]{2,})+$/i.test(normalized)) {
    domain = normalized;
  }

  const fallbackUrl =
    matched?.url ||
    (domain ? `https://${domain}/` : `https://www.google.com/search?q=${encodeURIComponent(`${bookWith} flight booking`)}`);

  return {
    domain,
    url: (!isGoogleDomain && directUrl) || fallbackUrl,
    logoUrl: getPartnerLogoUrl(domain),
  };
}

export function extractTimeHHMM(rawTime) {
  const str = String(rawTime || '').trim();
  const match = str.match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`;
}

export function timeHHMMToMinutes(hhmm) {
  const match = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isIdealTime(hhmm, direction) {
  const mins = timeHHMMToMinutes(hhmm);
  if (mins === null) return false;
  const win = direction === 'outbound' ? CONFIG.outboundWindow : CONFIG.returnWindow;
  return mins >= win.startMinutes && mins <= win.endMinutes;
}

export function formatRoundedMillionVi(vnd) {
  const num = Number(vnd);
  if (!Number.isFinite(num) || num <= 0) return '—';
  const rounded = Math.round(num / 100000) / 10;
  return `${rounded.toFixed(1)}tr`;
}
