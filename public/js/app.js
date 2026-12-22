import { FIREBASE_DATABASE_URL, FIREBASE_ROOT_PATH } from './data-config.js';

const STORAGE_KEYS = {
  selectedMonth: 'saleflight_selected_month_v2',
};

const PARTNER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CALENDAR_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MONTHLY_QUOTA_DEFAULT = 250;

const AIRLINE_BOOKING_URLS = {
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
};

const PARTNER_DIRECTORY = {
  'trip.com': { domain: 'trip.com', url: 'https://vn.trip.com/flights/' },
  agoda: { domain: 'agoda.com', url: 'https://www.agoda.com/vi-vn/flights' },
  traveloka: { domain: 'traveloka.com', url: 'https://www.traveloka.com/vi-vn/flight' },
  gotogate: { domain: 'gotogate.com', url: 'https://www.gotogate.com/' },
  mytrip: { domain: 'mytrip.com', url: 'https://www.mytrip.com/' },
  'booking.com': { domain: 'booking.com', url: 'https://www.booking.com/flights/' },
  'kiwi.com': { domain: 'kiwi.com', url: 'https://www.kiwi.com/vn/' },
  kiwi: { domain: 'kiwi.com', url: 'https://www.kiwi.com/vn/' },
  expedia: { domain: 'expedia.com', url: 'https://www.expedia.com/Flights' },
  priceline: { domain: 'priceline.com', url: 'https://www.priceline.com/flights/' },
  kayak: { domain: 'kayak.com', url: 'https://www.kayak.com.vn/flights' },
  skyscanner: { domain: 'skyscanner.com.vn', url: 'https://www.skyscanner.com.vn/' },
  edreams: { domain: 'edreams.com', url: 'https://www.edreams.com/' },
  opodo: { domain: 'opodo.com', url: 'https://www.opodo.com/' },
  flightnetwork: { domain: 'flightnetwork.com', url: 'https://www.flightnetwork.com/' },
  lastminute: { domain: 'lastminute.com', url: 'https://www.lastminute.com/' },
  cleartrip: { domain: 'cleartrip.com', url: 'https://www.cleartrip.com/' },
  cheapoair: { domain: 'cheapoair.com', url: 'https://www.cheapoair.com/' },
  easemytrip: { domain: 'easemytrip.com', url: 'https://www.easemytrip.com/' },
  makemytrip: { domain: 'makemytrip.com', url: 'https://www.makemytrip.com/flights/' },
  goibibo: { domain: 'goibibo.com', url: 'https://www.goibibo.com/flights/' },
  budgetair: { domain: 'budgetair.com', url: 'https://www.budgetair.com/' },
  airpaz: { domain: 'airpaz.com', url: 'https://www.airpaz.com/vi/flight' },
  'tiket.com': { domain: 'tiket.com', url: 'https://www.tiket.com/pesawat' },
  ivivu: { domain: 'ivivu.com', url: 'https://www.ivivu.com/ve-may-bay' },
  bestprice: { domain: 'bestprice.vn', url: 'https://www.bestprice.vn/ve-may-bay' },
  abay: { domain: 'abay.vn', url: 'https://www.abay.vn/' },
  vntrip: { domain: 'vntrip.vn', url: 'https://www.vntrip.vn/ve-may-bay' },
  supersaver: { domain: 'supersavertravel.se', url: 'https://www.supersavertravel.se/' },
  myholidays: { domain: 'myholidays.com', url: 'https://www.myholidays.com/' },
  esky: { domain: 'esky.com', url: 'https://www.esky.com/' },
  wego: { domain: 'wego.com', url: 'https://www.wego.vn/flights' },
  momondo: { domain: 'momondo.com', url: 'https://www.momondo.com/flights' },
};

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const FIREBASE_BASE_URL = String(FIREBASE_DATABASE_URL || '').trim().replace(/\/+$/, '');
const FIREBASE_ROOT =
  String(FIREBASE_ROOT_PATH || 'saleflight')
    .trim()
    .replace(/^\/+|\/+$/g, '') || 'saleflight';

const state = {
  index: { defaultMonth: null, quota: null, months: {} },
  selectableMonths: [],
  selectedMonth: null,
  bundle: null, // { meta, deals, oneWay, calendar }
  history: null, // { monthKey, points }
  partnerPrices: {}, // { [flightKey]: { fetchedAt, expiresAt, options } }
  quota: null,
  serverConfigured: true,
  cacheStatus: null,

  // UI filters (chỉ lấy chuyến bay thẳng — không còn toggle Chỉ bay thẳng)
  ticketMode: 'combo', // 'combo' | 'oneway'
  comboKind: 'all', // 'all' | 'same_airline' | 'mixed'
  oneWayDirection: 'outbound', // 'outbound' | 'return'
  weekendId: 'ALL',
  maxPriceVnd: 0,
  airport: 'ALL',
  idealOnly: true,
  airline: 'ALL',
  sortBy: 'price',

  // One-way manual builder
  selectedOutboundKey: null,
  selectedReturnKey: null,
  matchSelectedOutbound: true,

  // Runtime flags
  isSyncing: false,
  isFetchingPartners: false,
  activePartnerLeg: null,
  pendingConfirmAction: null,
  deferredInstallPrompt: null,
  toastTimer: null,
};

const els = {
  offlineBadge: document.getElementById('offlineBadge'),
  quotaBadge: document.getElementById('quotaBadge'),
  quotaBadgeText: document.getElementById('quotaBadgeText'),
  installBtn: document.getElementById('installBtn'),
  demoBanner: document.getElementById('demoBanner'),

  prevMonthBtn: document.getElementById('prevMonthBtn'),
  monthSelect: document.getElementById('monthSelect'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  lastUpdatedText: document.getElementById('lastUpdatedText'),
  dataCoverageText: document.getElementById('dataCoverageText'),
  syncFlightsBtn: document.getElementById('syncFlightsBtn'),
  syncBtnLabel: document.getElementById('syncBtnLabel'),

  ticketModeFilters: document.getElementById('ticketModeFilters'),
  emptyMonthPanel: document.getElementById('emptyMonthPanel'),
  emptyMonthTitle: document.getElementById('emptyMonthTitle'),
  emptyMonthDesc: document.getElementById('emptyMonthDesc'),
  fetchEmptyMonthBtn: document.getElementById('fetchEmptyMonthBtn'),

  heroSection: document.getElementById('heroSection'),
  oneWayBuilder: document.getElementById('oneWayBuilder'),
  builderOutboundSlot: document.getElementById('builderOutboundSlot'),
  builderReturnSlot: document.getElementById('builderReturnSlot'),
  builderSummary: document.getElementById('builderSummary'),
  clearBuilderBtn: document.getElementById('clearBuilderBtn'),

  calendarSection: document.getElementById('calendarSection'),
  calendarHeading: document.getElementById('calendarHeading'),
  calendarSub: document.getElementById('calendarSub'),
  clearWeekendBtn: document.getElementById('clearWeekendBtn'),
  refreshCalendarBtn: document.getElementById('refreshCalendarBtn'),
  calendarGrid: document.getElementById('calendarGrid'),
  calendarFooter: document.getElementById('calendarFooter'),

  filterPanel: document.getElementById('filterPanel'),
  oneWayDirectionGroup: document.getElementById('oneWayDirectionGroup'),
  oneWayDirectionFilters: document.getElementById('oneWayDirectionFilters'),
  matchSelectedOutboundWrap: document.getElementById('matchSelectedOutboundWrap'),
  matchSelectedOutboundToggle: document.getElementById('matchSelectedOutboundToggle'),
  matchSelectedOutboundText: document.getElementById('matchSelectedOutboundText'),
  weekendFilterGroup: document.getElementById('weekendFilterGroup'),
  weekendFilters: document.getElementById('weekendFilters'),
  comboKindGroup: document.getElementById('comboKindGroup'),
  comboKindFilters: document.getElementById('comboKindFilters'),
  maxPriceGroup: document.getElementById('maxPriceGroup'),
  maxPriceFilters: document.getElementById('maxPriceFilters'),
  airportFilters: document.getElementById('airportFilters'),
  idealTimeToggle: document.getElementById('idealTimeToggle'),
  idealTimeLabel: document.getElementById('idealTimeLabel'),
  airlineSelect: document.getElementById('airlineSelect'),
  sortSelect: document.getElementById('sortSelect'),

  dealsSection: document.getElementById('dealsSection'),
  dealsHeading: document.getElementById('dealsHeading'),
  dealsCountBadge: document.getElementById('dealsCountBadge'),
  dealsList: document.getElementById('dealsList'),

  historySection: document.getElementById('historySection'),
  historyHeading: document.getElementById('historyHeading'),
  historyChart: document.getElementById('historyChart'),

  // Confirm Quota Modal
  confirmQuotaModal: document.getElementById('confirmQuotaModal'),
  confirmModalTitle: document.getElementById('confirmModalTitle'),
  confirmModalSub: document.getElementById('confirmModalSub'),
  confirmQuotaInfo: document.getElementById('confirmQuotaInfo'),
  confirmWarnBox: document.getElementById('confirmWarnBox'),
  confirmExtraOptionWrap: document.getElementById('confirmExtraOptionWrap'),
  confirmExtraCheckbox: document.getElementById('confirmExtraCheckbox'),
  confirmExtraLabel: document.getElementById('confirmExtraLabel'),
  confirmProceedBtn: document.getElementById('confirmProceedBtn'),

  // Partner Prices Modal
  partnerModal: document.getElementById('partnerModal'),
  partnerModalTitle: document.getElementById('partnerModalTitle'),
  partnerModalSub: document.getElementById('partnerModalSub'),
  partnerModalMeta: document.getElementById('partnerModalMeta'),
  partnerList: document.getElementById('partnerList'),

  appToast: document.getElementById('appToast'),
};

// ============================================================
// Helpers
// ============================================================

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isValidMonthKey(str) {
  return typeof str === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(str.trim());
}

function getVietnamToday() {
  const shifted = new Date(Date.now() + 7 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  return {
    year: y,
    month: m,
    day: d,
    todayIso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    monthKey: `${y}-${String(m).padStart(2, '0')}`,
  };
}

function addMonthsKey(monthKey, offset) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function buildSelectableMonths() {
  const { monthKey } = getVietnamToday();
  const list = [];
  for (let i = 0; i < 12; i++) {
    list.push(addMonthsKey(monthKey, i));
  }
  return list;
}

function formatMonthVi(monthKey) {
  if (!isValidMonthKey(monthKey)) return monthKey || '';
  const [y, m] = monthKey.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

function formatVnd(amount) {
  if (!Number.isFinite(Number(amount))) return '—';
  return `${Math.round(Number(amount)).toLocaleString('vi-VN')}đ`;
}

function formatRoundedMillion(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '—';
  const rounded = Math.round(num / 100000) / 10;
  return `${rounded.toFixed(1)}tr`;
}

function formatDateVi(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  const dow = WEEKDAYS_VI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dow}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

function formatShortDM(isoDate) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return isoDate || '';
  return `${parts[2]}/${parts[1]}`;
}

function formatRelativeTimeVi(isoString) {
  if (!isoString) return 'Chưa cập nhật';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return isoString;
  const dt = new Date(ts);
  const diffMin = Math.round((Date.now() - ts) / 60000);
  const clock = dt.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
  if (diffMin < 1) return `vừa xong (${clock})`;
  if (diffMin < 60) return `${diffMin} phút trước (${clock})`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước (${clock})`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} ngày trước (${clock})`;
}

function getAirlineOfficialUrl(code, airlineName = '', fallback = '') {
  const upper = String(code || '').trim().toUpperCase();
  if (upper && AIRLINE_BOOKING_URLS[upper]) return AIRLINE_BOOKING_URLS[upper];
  if (fallback && /^https?:\/\//i.test(fallback)) return fallback;
  const q = `${airlineName || upper || 'airline'} official booking`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

function getAirlineLogoUrl(code, existingUrl = '') {
  if (existingUrl && /^https?:\/\//i.test(existingUrl)) return existingUrl;
  const upper = String(code || '').trim().toUpperCase();
  if (!upper || upper === 'XX') return '';
  return `https://www.gstatic.com/flights/airline_logos/70px/${encodeURIComponent(upper)}.png`;
}

function renderAirlineLogoHtml(leg) {
  const code = String(leg?.airlineCode || '').trim().toUpperCase();
  const logoUrl = getAirlineLogoUrl(code, leg?.airlineLogo);
  const initials = (code || leg?.airlineName || '✈').slice(0, 2).toUpperCase();
  if (!logoUrl) {
    return `<span class="logo-fallback" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }
  return `
    <img
      class="airline-logo"
      src="${escapeHtml(logoUrl)}"
      alt=""
      loading="lazy"
      decoding="async"
      onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';"
    /><span class="logo-fallback" style="display:none" aria-hidden="true">${escapeHtml(initials)}</span>
  `;
}

function extractDomain(rawUrl) {
  try {
    return new URL(String(rawUrl || '').trim()).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isGoogleDomain(domain) {
  return (
    !domain ||
    domain === 'google.com' ||
    domain.endsWith('.google.com') ||
    domain.startsWith('google.') ||
    domain.includes('.google.')
  );
}

function resolvePartnerDisplay(opt) {
  const name = String(opt?.bookWith || '').trim();
  const lower = name.toLowerCase();
  let matched = PARTNER_DIRECTORY[lower] || null;
  if (!matched && lower) {
    for (const [key, entry] of Object.entries(PARTNER_DIRECTORY)) {
      if (lower.includes(key) || key.includes(lower)) {
        matched = entry;
        break;
      }
    }
  }

  const rawUrl = String(opt?.url || '').trim();
  const rawDomain = extractDomain(rawUrl);
  const validDirectUrl = rawUrl && !isGoogleDomain(rawDomain) ? rawUrl : '';
  const domain =
    (!isGoogleDomain(rawDomain) && rawDomain) ||
    opt?.domain ||
    matched?.domain ||
    (/^[a-z0-9-]+(\.[a-z]{2,})+$/i.test(lower) ? lower : '');

  const url =
    validDirectUrl ||
    matched?.url ||
    (domain
      ? `https://${domain}/`
      : `https://www.google.com/search?q=${encodeURIComponent(`${name} flight booking`)}`);

  const logoUrl =
    (opt?.logoUrl && /^https?:\/\//i.test(opt.logoUrl) ? opt.logoUrl : '') ||
    (domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64` : '');

  return { name, domain, url, logoUrl };
}

function renderPartnerLogoHtml(name, logoUrl) {
  const initials = String(name || '?')
    .trim()
    .slice(0, 2)
    .toUpperCase();
  if (!logoUrl) {
    return `<span class="partner-logo-fallback" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }
  return `
    <img
      class="partner-logo"
      src="${escapeHtml(logoUrl)}"
      alt=""
      loading="lazy"
      decoding="async"
      onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';"
    /><span class="partner-logo-fallback" style="display:none" aria-hidden="true">${escapeHtml(initials)}</span>
  `;
}

function isDirectLeg(leg) {
  return Boolean(leg && (leg.stops === 0 || leg.stops === undefined) && leg.isDirect !== false);
}

function isDirectDeal(deal) {
  return Boolean(
    deal &&
      deal.isDirect !== false &&
      isDirectLeg(deal.outboundLeg) &&
      isDirectLeg(deal.returnLeg)
  );
}

function getFreshPartnerCache(flightKey) {
  if (!flightKey) return null;
  const entry = state.partnerPrices?.[flightKey];
  if (!entry || !entry.fetchedAt) return null;
  const ts = Date.parse(entry.fetchedAt);
  if (!Number.isFinite(ts)) return null;
  if (Date.now() - ts >= PARTNER_CACHE_TTL_MS) return null;
  return entry;
}

function getFridaysInMonth(monthKey) {
  if (!isValidMonthKey(monthKey)) return [];
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const list = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    if (new Date(`${iso}T00:00:00Z`).getUTCDay() !== 5) continue;
    const ret = addDaysIso(iso, 2);
    list.push({
      weekendId: `${iso}_${ret}`,
      departDate: iso,
      returnDate: ret,
      label: `${formatShortDM(iso)} → ${formatShortDM(ret)}`,
    });
  }
  return list;
}

function showToast(message, variant = 'info', durationMs = 4500) {
  if (!els.appToast || !message) return;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  els.appToast.textContent = message;
  els.appToast.className = `app-toast toast-${variant}`;
  els.appToast.classList.remove('hidden');
  state.toastTimer = setTimeout(() => {
    els.appToast.classList.add('hidden');
    state.toastTimer = null;
  }, durationMs);
}

// ============================================================
// Data Loading (Firebase RTDB + Static JSON Fallback)
// ============================================================

function firebaseNodeUrl(subPath, bustCache = false) {
  const clean = String(subPath || '').trim().replace(/^\/+|\/+$/g, '');
  const base = `${FIREBASE_BASE_URL}/${FIREBASE_ROOT}/${clean}.json`;
  return bustCache ? `${base}?t=${Date.now()}` : base;
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function loadInitialIndexAndPartners(bustCache = false) {
  let indexData = null;
  let partnerData = null;

  if (FIREBASE_BASE_URL) {
    const [fbIndex, fbPartners] = await Promise.all([
      fetchJsonSafe(firebaseNodeUrl('index', bustCache)),
      fetchJsonSafe(firebaseNodeUrl('partnerPrices', bustCache)),
    ]);
    indexData = fbIndex;
    partnerData = fbPartners;
  }

  if (!indexData || !indexData.months || Object.keys(indexData.months).length === 0) {
    const [localIndex, localPartners] = await Promise.all([
      fetchJsonSafe('./data/index.json'),
      fetchJsonSafe('./data/partner-prices.json'),
    ]);
    if (localIndex) indexData = localIndex;
    if (!partnerData && localPartners) partnerData = localPartners;
  }

  state.index = {
    defaultMonth: indexData?.defaultMonth || null,
    updatedAt: indexData?.updatedAt || null,
    quota: indexData?.quota || null,
    months: indexData?.months && typeof indexData.months === 'object' ? indexData.months : {},
  };

  if (partnerData && typeof partnerData === 'object') {
    state.partnerPrices = partnerData;
  }

  if (state.index.quota && !state.quota) {
    state.quota = state.index.quota;
  }
}

async function loadMonthData(monthKey, bustCache = false) {
  let bundle = null;
  let history = null;

  if (FIREBASE_BASE_URL) {
    const [fbBundle, fbHistory] = await Promise.all([
      fetchJsonSafe(firebaseNodeUrl(`months/${monthKey}`, bustCache)),
      fetchJsonSafe(firebaseNodeUrl(`history/${monthKey}`, bustCache)),
    ]);
    if (fbBundle && fbBundle.meta) bundle = fbBundle;
    if (fbHistory && Array.isArray(fbHistory.points)) history = fbHistory;
  }

  if (!bundle) {
    const localBundle = await fetchJsonSafe('./data/flights.json');
    if (localBundle?.meta?.monthKey === monthKey) {
      bundle = localBundle;
    }
  }
  if (!history) {
    const localHistoryMap = await fetchJsonSafe('./data/history.json');
    if (localHistoryMap?.[monthKey]?.points) {
      history = localHistoryMap[monthKey];
    }
  }

  state.bundle = bundle
    ? {
        meta: bundle.meta,
        deals: Array.isArray(bundle.deals) ? bundle.deals.filter(isDirectDeal) : [],
        oneWay: {
          outbound: Array.isArray(bundle.oneWay?.outbound)
            ? bundle.oneWay.outbound.filter(isDirectLeg)
            : [],
          return: Array.isArray(bundle.oneWay?.return)
            ? bundle.oneWay.return.filter(isDirectLeg)
            : [],
        },
        calendar: bundle.calendar || null,
      }
    : null;
  state.history = history || null;
}

async function refreshServerStatus(monthKey = state.selectedMonth, showToastOnClick = false) {
  if (!navigator.onLine) return null;
  try {
    const res = await fetch(`/api/sync-flights?month=${encodeURIComponent(monthKey || '')}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    state.serverConfigured = Boolean(data.configured);
    if (data.quota) state.quota = data.quota;
    if (data.cacheStatus) state.cacheStatus = data.cacheStatus;
    if (data.cachedMonths && Object.keys(data.cachedMonths).length > 0) {
      state.index.months = { ...state.index.months, ...data.cachedMonths };
    }
    if (data.defaultMonth && !state.index.defaultMonth) {
      state.index.defaultMonth = data.defaultMonth;
    }
    renderQuotaBadge();
    renderMonthSelector();
    renderCalendarMetaButtons();

    if (showToastOnClick) {
      if (state.quota) {
        showToast(
          `⚡ SerpApi (${state.quota.planName}): còn ${state.quota.totalSearchesLeft}/${state.quota.searchesPerMonth} lượt (đã dùng ${state.quota.thisMonthUsage}).`,
          'info',
          4000
        );
      } else {
        showToast('Chưa kết nối SERPAPI_API_KEY trên server.', 'warn', 3500);
      }
    }
    return data;
  } catch {
    return null;
  }
}

// ============================================================
// Filtering & Builders (chỉ chuyến bay thẳng)
// ============================================================

function getFilteredCombos() {
  const deals = state.bundle?.deals || [];
  const filtered = deals.filter((d) => {
    if (!isDirectDeal(d)) return false;
    if (state.weekendId !== 'ALL' && d.weekendId !== state.weekendId) return false;
    if (state.comboKind !== 'all' && d.comboKind !== state.comboKind) return false;
    if (state.maxPriceVnd > 0 && d.priceVnd > state.maxPriceVnd) return false;
    if (state.airport !== 'ALL') {
      if (d.destinationAirport !== state.airport && d.returnAirport !== state.airport) return false;
    }
    if (state.idealOnly && !d.isIdealTime) return false;
    if (state.airline !== 'ALL') {
      if (
        d.outboundLeg?.airlineCode !== state.airline &&
        d.returnLeg?.airlineCode !== state.airline
      ) {
        return false;
      }
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'date') {
      const cmp = String(a.departDate).localeCompare(String(b.departDate));
      if (cmp !== 0) return cmp;
      return a.priceVnd - b.priceVnd;
    }
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return String(a.departDate).localeCompare(String(b.departDate));
  });

  return filtered;
}

function getSelectedOutboundLeg() {
  if (!state.selectedOutboundKey) return null;
  return (
    (state.bundle?.oneWay?.outbound || []).find((l) => l.flightKey === state.selectedOutboundKey) ||
    null
  );
}

function getSelectedReturnLeg() {
  if (!state.selectedReturnKey) return null;
  return (
    (state.bundle?.oneWay?.return || []).find((l) => l.flightKey === state.selectedReturnKey) ||
    null
  );
}

function getFilteredOneWayLegs() {
  const list =
    state.oneWayDirection === 'outbound'
      ? state.bundle?.oneWay?.outbound || []
      : state.bundle?.oneWay?.return || [];

  const selectedOut = getSelectedOutboundLeg();
  const expectedReturnDate =
    state.oneWayDirection === 'return' && selectedOut && state.matchSelectedOutbound
      ? addDaysIso(selectedOut.departDate, 2)
      : null;

  const filtered = list.filter((leg) => {
    if (!isDirectLeg(leg)) return false;
    if (state.weekendId !== 'ALL') {
      const [wkOut, wkRet] = state.weekendId.split('_');
      if (state.oneWayDirection === 'outbound' && leg.departDate !== wkOut) return false;
      if (state.oneWayDirection === 'return' && leg.departDate !== wkRet) return false;
    }
    if (expectedReturnDate && leg.departDate !== expectedReturnDate) return false;
    if (state.airport !== 'ALL' && leg.bangkokAirport !== state.airport) return false;
    if (state.idealOnly && !leg.isIdealTime) return false;
    if (state.airline !== 'ALL' && leg.airlineCode !== state.airline) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'date') {
      const cmp = String(a.departDate).localeCompare(String(b.departDate));
      if (cmp !== 0) return cmp;
      return a.priceVnd - b.priceVnd;
    }
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return String(a.departDate).localeCompare(String(b.departDate));
  });

  return filtered;
}

function findLegByKey(flightKey) {
  if (!flightKey || !state.bundle) return null;
  return (
    (state.bundle.oneWay?.outbound || []).find((l) => l.flightKey === flightKey) ||
    (state.bundle.oneWay?.return || []).find((l) => l.flightKey === flightKey) ||
    null
  );
}

// ============================================================
// Rendering
// ============================================================

function renderQuotaBadge() {
  if (!els.quotaBadge || !els.quotaBadgeText) return;
  const q = state.quota;
  els.quotaBadge.classList.remove('quota-ok', 'quota-warn', 'quota-low');

  if (!q || !Number.isFinite(Number(q.totalSearchesLeft))) {
    els.quotaBadgeText.textContent = `Quota: --/${MONTHLY_QUOTA_DEFAULT}`;
    return;
  }

  const left = Number(q.totalSearchesLeft);
  const total = Number(q.searchesPerMonth) || MONTHLY_QUOTA_DEFAULT;
  els.quotaBadgeText.textContent = `Quota: ${left}/${total}`;
  els.quotaBadge.title = `${q.planName || 'SerpApi'}: đã dùng ${q.thisMonthUsage}/${total}, còn ${left} lượt trong tháng (bấm để làm mới miễn phí)`;

  if (left <= 20) els.quotaBadge.classList.add('quota-low');
  else if (left <= 50) els.quotaBadge.classList.add('quota-warn');
  else els.quotaBadge.classList.add('quota-ok');
}

function renderMonthSelector() {
  const months = state.selectableMonths;
  const cachedMap = state.index?.months || {};

  els.monthSelect.innerHTML = months
    .map((mKey) => {
      const info = cachedMap[mKey];
      const priceNote = info?.bestPriceVnd ? ` · từ ${formatRoundedMillion(info.bestPriceVnd)}` : '';
      const mark = info ? ` ✓${priceNote}` : '';
      return `<option value="${escapeHtml(mKey)}" ${mKey === state.selectedMonth ? 'selected' : ''}>${escapeHtml(
        formatMonthVi(mKey)
      )}${escapeHtml(mark)}</option>`;
    })
    .join('');

  const idx = months.indexOf(state.selectedMonth);
  els.prevMonthBtn.disabled = idx <= 0;
  els.nextMonthBtn.disabled = idx < 0 || idx >= months.length - 1;
}

function renderMetaBar() {
  const meta = state.bundle?.meta;
  const isDemo = Boolean(meta?.isDemo);
  els.demoBanner.classList.toggle('hidden', !isDemo);

  if (!meta) {
    els.lastUpdatedText.textContent = `${formatMonthVi(state.selectedMonth)}: Chưa có dữ liệu`;
    els.dataCoverageText.textContent = '';
    return;
  }

  els.lastUpdatedText.textContent = `Cập nhật: ${formatRelativeTimeVi(meta.updatedAt)}`;
  const stats = meta.stats || {};
  els.dataCoverageText.textContent = `${stats.weekendCount || 0} cuối tuần T6→CN · ${state.bundle.deals.length} combo`;
}

function renderCalendarMetaButtons() {
  if (!els.refreshCalendarBtn) return;
  const calFetched =
    state.bundle?.calendar?.fetchedAt || state.cacheStatus?.calendarFetchedAt || null;
  const isFresh = Boolean(calFetched && Date.now() - Date.parse(calFetched) < CALENDAR_CACHE_TTL_MS);
  els.refreshCalendarBtn.textContent = '↻ Lịch giá';
  els.refreshCalendarBtn.classList.toggle('btn-partner-cached', isFresh);
  els.refreshCalendarBtn.classList.toggle('btn-partner-quota', !isFresh);
  els.refreshCalendarBtn.title = isFresh
    ? 'Lịch giá tháng đang trong thời hạn lưu 7 ngày — bấm nếu muốn tải lại'
    : 'Chưa có hoặc đã hết hạn lịch giá — bấm để tải lịch giá tháng';
}

/**
 * Nút Đại lý: KHÔNG ghi text "1q", "0q" hay số lượng giá.
 * Phân biệt trạng thái đã cache (miễn phí) vs chưa cache (tốn quota) bằng màu sắc nút.
 */
function renderPartnerButtonHtml(leg, label = 'Đại lý', heroStyle = false) {
  if (!leg) return '';
  const cached = Boolean(getFreshPartnerCache(leg.flightKey));
  const cls = heroStyle
    ? `btn btn-hero-partner ${cached ? 'btn-hero-partner-cached' : 'btn-hero-partner-quota'}`
    : `btn btn-partner ${cached ? 'btn-partner-cached' : 'btn-partner-quota'}`;
  const tooltip = cached
    ? 'Đã lưu cache 24h — mở xem miễn phí (không tốn quota)'
    : 'Chưa lưu cache — tra cứu đại lý từ SerpApi (tốn 1 quota, lưu 24h)';

  return `
    <button
      type="button"
      class="${cls}"
      data-compare-partner="${escapeHtml(leg.flightKey)}"
      title="${escapeHtml(tooltip)}"
    >
      🏪 ${escapeHtml(label)}
    </button>
  `;
}

/**
 * Mỗi chặng chỉ giữ duy nhất logo + tên hãng bay (ẩn mã chuyến bay, thời lượng, bay thẳng).
 */
function renderLegRowHtml(leg, tagLabel, tagClass) {
  return `
    <div class="deal-leg">
      <span class="leg-tag ${tagClass}">${tagLabel}</span>
      <div class="leg-main">
        <span class="leg-date">${escapeHtml(formatDateVi(leg.departDate))}</span>
        <span class="leg-airline">
          ${renderAirlineLogoHtml(leg)}
          <span class="leg-airline-name">${escapeHtml(leg.airlineName)}</span>
        </span>
      </div>
      <div class="leg-right">
        <span class="leg-time ${leg.isIdealTime ? 'good' : ''}">
          ${escapeHtml(leg.departureTime)}–${escapeHtml(leg.arrivalTime || '--:--')} · ${escapeHtml(
            leg.originAirport
          )}→${escapeHtml(leg.destinationAirport)}
        </span>
        <span class="leg-price">${formatVnd(leg.priceVnd)}</span>
      </div>
    </div>
  `;
}

function renderHero(combos) {
  if (!state.bundle || state.ticketMode !== 'combo') {
    els.heroSection.classList.add('hidden');
    return;
  }
  els.heroSection.classList.remove('hidden');

  if (combos.length === 0) {
    els.heroSection.innerHTML = `
      <div class="hero-top">
        <span class="hero-kicker">Không có combo khớp bộ lọc</span>
        <span class="hero-badge">${escapeHtml(formatMonthVi(state.selectedMonth))}</span>
      </div>
      <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.92;">
        Thử nới lỏng bộ lọc (tắt <strong>Giờ đẹp</strong>, tăng <strong>Mức giá tối đa</strong> hoặc chọn <strong>Tất cả tuần</strong>).
      </p>
    `;
    return;
  }

  const best = combos[0];
  const out = best.outboundLeg;
  const ret = best.returnLeg;
  const airportBadge = best.sameAirport
    ? best.destinationAirport
    : `${best.destinationAirport}/${best.returnAirport}`;
  const kindBadge = best.sameAirline ? 'Cùng hãng' : 'Ghép 2 hãng';

  const outUrl = getAirlineOfficialUrl(out.airlineCode, out.airlineName, out.bookingUrl);
  const retUrl = getAirlineOfficialUrl(ret.airlineCode, ret.airlineName, ret.bookingUrl);

  const bookingButtons = best.sameAirline
    ? `<a class="btn btn-hero-main" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
         <span class="btn-text">Đặt tại ${escapeHtml(out.airlineName)}</span>
         <span class="btn-arrow">↗</span>
       </a>`
    : `<a class="btn btn-hero-main" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
         <span class="btn-text">Đi · ${escapeHtml(out.airlineName)}</span>
         <span class="btn-arrow">↗</span>
       </a>
       <a class="btn btn-hero-sub" href="${escapeHtml(retUrl)}" target="_blank" rel="noopener noreferrer">
         <span class="btn-text">Về · ${escapeHtml(ret.airlineName)}</span>
         <span class="btn-arrow">↗</span>
       </a>`;

  els.heroSection.innerHTML = `
    <div class="hero-top">
      <span class="hero-kicker">★ Rẻ nhất ${escapeHtml(formatMonthVi(state.selectedMonth))}</span>
      <span class="hero-badge">${escapeHtml(best.weekendLabel)} · ${escapeHtml(airportBadge)} · ${kindBadge}</span>
    </div>
    <div class="hero-price-row">
      <span class="hero-price">${formatVnd(best.priceVnd)}</span>
      <span class="hero-per">Khứ hồi T6 → CN · 1 người lớn</span>
    </div>
    <div class="hero-legs">
      ${renderLegRowHtml(out, 'Đi', 'leg-tag-out')}
      ${renderLegRowHtml(ret, 'Về', 'leg-tag-ret')}
    </div>
    <div class="hero-partner-row">
      ${renderPartnerButtonHtml(out, 'Đại lý chiều đi', true)}
      ${renderPartnerButtonHtml(ret, 'Đại lý chiều về', true)}
    </div>
    <div class="hero-actions">
      ${bookingButtons}
    </div>
  `;
}

function renderCalendar() {
  const monthKey = state.selectedMonth;
  els.calendarHeading.textContent = `Lịch giá ${formatMonthVi(monthKey)}`;
  renderCalendarMetaButtons();

  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingBlanks = (firstDow + 6) % 7;

  const { todayIso } = getVietnamToday();
  const calendarDays = state.bundle?.calendar?.days || [];
  const priceByDate = new Map(calendarDays.map((d) => [d.outboundDate, d]));

  const fridayDealsMin = new Map();
  for (const deal of state.bundle?.deals || []) {
    if (!isDirectDeal(deal)) continue;
    if (state.idealOnly && !deal.isIdealTime) continue;
    const prev = fridayDealsMin.get(deal.departDate);
    if (!prev || deal.priceVnd < prev) {
      fridayDealsMin.set(deal.departDate, deal.priceVnd);
    }
  }

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push('<div class="cal-cell cal-empty" aria-hidden="true"></div>');
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
    const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
    const isFriday = dow === 5;
    const isPast = iso < todayIso;
    const retIso = addDaysIso(iso, 2);
    const wkId = `${iso}_${retIso}`;
    const isActive = isFriday && state.weekendId === wkId;

    const calInfo = priceByDate.get(iso);
    const hasDetailedDeals = fridayDealsMin.has(iso);
    const displayPrice = calInfo?.priceVnd ?? (isFriday ? fridayDealsMin.get(iso) : null);

    const classes = ['cal-cell'];
    if (isPast) classes.push('cal-past');
    if (calInfo?.lowPrice) classes.push('cal-low');
    if (isFriday) classes.push('cal-friday');
    if (isActive) classes.push('cal-active');

    const priceHtml = displayPrice
      ? `<span class="cal-price">${formatRoundedMillion(displayPrice)}</span>`
      : `<span class="cal-price-empty">—</span>`;

    const titleParts = [`${formatDateVi(iso)} → ${formatDateVi(retIso)} (2 đêm)`];
    if (displayPrice) titleParts.push(`Từ ${formatVnd(displayPrice)}`);
    if (isFriday) titleParts.push('Bấm để lọc vé T6 → CN tuần này');

    if (isFriday) {
      cells.push(`
        <button
          type="button"
          class="${classes.join(' ')}"
          data-cal-weekend="${escapeHtml(wkId)}"
          title="${escapeHtml(titleParts.join(' · '))}"
        >
          <div class="cal-day-row">
            <span class="cal-day-num">${day}</span>
            ${hasDetailedDeals ? '<span class="cal-fri-dot" title="Có dữ liệu chi tiết"></span>' : ''}
          </div>
          ${priceHtml}
        </button>
      `);
    } else {
      cells.push(`
        <div class="${classes.join(' ')}" title="${escapeHtml(titleParts.join(' · '))}">
          <div class="cal-day-row">
            <span class="cal-day-num">${day}</span>
          </div>
          ${priceHtml}
        </div>
      `);
    }
  }

  els.calendarGrid.innerHTML = cells.join('');
  els.clearWeekendBtn.classList.toggle('hidden', state.weekendId === 'ALL');

  const calFetchedAt = state.bundle?.calendar?.fetchedAt;
  const calAgeText = calFetchedAt
    ? `Lịch giá cập nhật: ${formatRelativeTimeVi(calFetchedAt)}`
    : 'Chưa có dữ liệu lịch giá tháng này · Bấm "↻ Lịch giá" để tải';

  els.calendarFooter.innerHTML = `
    <div class="cal-legend">
      <span class="cal-legend-item"><span class="cal-swatch cal-swatch-low"></span>Giá đáy tháng</span>
      <span class="cal-legend-item"><span class="cal-swatch cal-swatch-fri"></span>Thứ 6 (bấm lọc T6→CN)</span>
    </div>
    <span>${escapeHtml(calAgeText)}</span>
  `;
}

function renderWeekendFilterPills() {
  const weekends = state.bundle?.meta?.weekends?.length
    ? state.bundle.meta.weekends
    : getFridaysInMonth(state.selectedMonth);

  const buttons = [
    `<button type="button" class="pill ${state.weekendId === 'ALL' ? 'active' : ''}" data-weekend="ALL">Tất cả (${weekends.length} tuần)</button>`,
    ...weekends.map(
      (wk) =>
        `<button type="button" class="pill ${state.weekendId === wk.weekendId ? 'active' : ''}" data-weekend="${escapeHtml(
          wk.weekendId
        )}">${escapeHtml(wk.label)}</button>`
    ),
  ];

  els.weekendFilters.innerHTML = buttons.join('');
}

function populateAirlineSelect() {
  const map = new Map();
  for (const leg of [
    ...(state.bundle?.oneWay?.outbound || []),
    ...(state.bundle?.oneWay?.return || []),
  ]) {
    if (leg.airlineCode) {
      map.set(leg.airlineCode, leg.airlineName || leg.airlineCode);
    }
  }

  const sorted = Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  if (state.airline !== 'ALL' && !map.has(state.airline)) {
    state.airline = 'ALL';
  }

  els.airlineSelect.innerHTML =
    '<option value="ALL">Tất cả hãng</option>' +
    sorted
      .map(
        ([code, name]) =>
          `<option value="${escapeHtml(code)}">${escapeHtml(name)} (${escapeHtml(code)})</option>`
      )
      .join('');
  els.airlineSelect.value = state.airline;
}

function renderOneWayBuilder() {
  const isOneWay = state.ticketMode === 'oneway' && Boolean(state.bundle);
  els.oneWayBuilder.classList.toggle('hidden', !isOneWay);
  if (!isOneWay) return;

  const out = getSelectedOutboundLeg();
  const ret = getSelectedReturnLeg();

  els.clearBuilderBtn.classList.toggle('hidden', !out && !ret);

  if (out) {
    els.builderOutboundSlot.className = 'builder-slot filled';
    els.builderOutboundSlot.innerHTML = `
      <div class="builder-slot-head">
        <span>✈ Chiều đi (Thứ 6)</span>
        <button type="button" class="btn-link" data-clear-slot="outbound">Đổi</button>
      </div>
      <div class="builder-slot-main">${escapeHtml(formatDateVi(out.departDate))} · ${escapeHtml(
        out.departureTime
      )} (${escapeHtml(out.originAirport)}→${escapeHtml(out.destinationAirport)})</div>
      <div class="builder-slot-sub" style="display:flex;align-items:center;gap:6px;margin-top:4px;">
        ${renderAirlineLogoHtml(out)}
        <span>${escapeHtml(out.airlineName)} · <strong>${formatVnd(out.priceVnd)}</strong></span>
      </div>
    `;
  } else {
    els.builderOutboundSlot.className = 'builder-slot';
    els.builderOutboundSlot.innerHTML = `
      <div class="builder-slot-head"><span>✈ Chiều đi (Thứ 6)</span></div>
      <div class="builder-slot-sub">Chọn 1 chuyến chiều đi ở danh sách bên dưới</div>
    `;
  }

  if (ret) {
    els.builderReturnSlot.className = 'builder-slot filled';
    els.builderReturnSlot.innerHTML = `
      <div class="builder-slot-head">
        <span>↩ Chiều về (Chủ Nhật)</span>
        <button type="button" class="btn-link" data-clear-slot="return">Đổi</button>
      </div>
      <div class="builder-slot-main">${escapeHtml(formatDateVi(ret.departDate))} · ${escapeHtml(
        ret.departureTime
      )} (${escapeHtml(ret.originAirport)}→${escapeHtml(ret.destinationAirport)})</div>
      <div class="builder-slot-sub" style="display:flex;align-items:center;gap:6px;margin-top:4px;">
        ${renderAirlineLogoHtml(ret)}
        <span>${escapeHtml(ret.airlineName)} · <strong>${formatVnd(ret.priceVnd)}</strong></span>
      </div>
    `;
  } else {
    els.builderReturnSlot.className = 'builder-slot';
    els.builderReturnSlot.innerHTML = `
      <div class="builder-slot-head"><span>↩ Chiều về (Chủ Nhật)</span></div>
      <div class="builder-slot-sub">Chọn 1 chuyến chiều về ở danh sách bên dưới</div>
    `;
  }

  if (out && ret) {
    const validOrder = ret.departDate > out.departDate;
    const total = out.priceVnd + ret.priceVnd;
    els.builderSummary.classList.remove('hidden');
    els.builderSummary.classList.toggle('invalid', !validOrder);

    if (!validOrder) {
      els.builderSummary.innerHTML =
        '<strong>Ngày về phải sau ngày đi!</strong> Vui lòng chọn lại chuyến chiều về phù hợp.';
    } else {
      const outUrl = getAirlineOfficialUrl(out.airlineCode, out.airlineName, out.bookingUrl);
      const retUrl = getAirlineOfficialUrl(ret.airlineCode, ret.airlineName, ret.bookingUrl);
      els.builderSummary.innerHTML = `
        <div class="builder-summary-top">
          <span>Tổng combo tự ghép (${escapeHtml(formatShortDM(out.departDate))} → ${escapeHtml(
            formatShortDM(ret.departDate)
          )})</span>
          <span class="builder-total-price">${formatVnd(total)}</span>
        </div>
        <div class="partner-btn-row">
          ${renderPartnerButtonHtml(out, 'Đại lý chiều đi')}
          ${renderPartnerButtonHtml(ret, 'Đại lý chiều về')}
        </div>
        <div class="deal-actions">
          <a class="btn btn-primary" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
            <span class="btn-text">Đặt đi · ${escapeHtml(out.airlineName)}</span>
            <span class="btn-arrow">↗</span>
          </a>
          <a class="btn btn-ghost" href="${escapeHtml(retUrl)}" target="_blank" rel="noopener noreferrer">
            <span class="btn-text">Đặt về · ${escapeHtml(ret.airlineName)}</span>
            <span class="btn-arrow">↗</span>
          </a>
        </div>
      `;
    }
  } else {
    els.builderSummary.classList.add('hidden');
  }

  const showMatch = Boolean(out && state.oneWayDirection === 'return');
  els.matchSelectedOutboundWrap.classList.toggle('hidden', !showMatch);
  if (showMatch) {
    const expectedSun = addDaysIso(out.departDate, 2);
    els.matchSelectedOutboundText.textContent = `Chỉ hiện Chủ Nhật ${formatShortDM(
      expectedSun
    )} khớp T6 ${formatShortDM(out.departDate)}`;
  }
}

function renderDealsList(combos) {
  if (!state.bundle) {
    els.dealsSection.classList.add('hidden');
    return;
  }
  els.dealsSection.classList.remove('hidden');

  if (state.ticketMode === 'oneway') {
    const legs = getFilteredOneWayLegs();
    els.dealsHeading.textContent =
      state.oneWayDirection === 'outbound'
        ? 'Chuyến 1 chiều đi Thứ 6 (SGN → BKK/DMK)'
        : 'Chuyến 1 chiều về Chủ Nhật (BKK/DMK → SGN)';
    els.dealsCountBadge.textContent = `${legs.length} chuyến`;

    if (legs.length === 0) {
      els.dealsList.innerHTML = `
        <div class="empty-state">
          <p>Không có chuyến bay 1 chiều nào khớp bộ lọc hiện tại.</p>
          <button type="button" class="btn btn-ghost" id="resetFiltersBtn">Mở lại bộ lọc</button>
        </div>
      `;
      return;
    }

    const selectedKey =
      state.oneWayDirection === 'outbound' ? state.selectedOutboundKey : state.selectedReturnKey;

    els.dealsList.innerHTML = legs
      .slice(0, 60)
      .map((leg) => {
        const isSelected = leg.flightKey === selectedKey;
        const apClass = leg.bangkokAirport === 'DMK' ? 'badge-dmk' : 'badge-bkk';
        const url = getAirlineOfficialUrl(leg.airlineCode, leg.airlineName, leg.bookingUrl);
        return `
          <article class="deal-card ${isSelected ? 'selected-leg' : ''}">
            <div class="deal-head">
              <div class="deal-price">${formatVnd(leg.priceVnd)}</div>
              <div class="deal-badges">
                <span class="badge ${apClass}">${escapeHtml(leg.bangkokAirport)}</span>
                ${leg.isIdealTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
              </div>
            </div>
            <div class="deal-legs">
              ${renderLegRowHtml(
                leg,
                leg.direction === 'outbound' ? 'Đi' : 'Về',
                leg.direction === 'outbound' ? 'leg-tag-out' : 'leg-tag-ret'
              )}
            </div>
            <div class="partner-btn-row">
              ${renderPartnerButtonHtml(leg, 'Đại lý')}
            </div>
            <div class="deal-actions">
              <button
                type="button"
                class="btn ${isSelected ? 'btn-primary' : 'btn-ghost'}"
                data-pick-leg="${escapeHtml(leg.flightKey)}"
                data-pick-dir="${escapeHtml(leg.direction)}"
              >
                ${isSelected ? '✓ Đang chọn ghép' : '+ Chọn để ghép'}
              </button>
              <a class="btn btn-ghost" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
                <span class="btn-text">Hãng · ${escapeHtml(leg.airlineName)}</span>
                <span class="btn-arrow">↗</span>
              </a>
            </div>
          </article>
        `;
      })
      .join('');
    return;
  }

  // Combo T6 → CN mode
  els.dealsHeading.textContent =
    state.weekendId === 'ALL'
      ? `Top combo T6 → CN · ${formatMonthVi(state.selectedMonth)}`
      : `Combo cuối tuần ${state.weekendId.split('_').map(formatShortDM).join(' → ')}`;
  els.dealsCountBadge.textContent = `${combos.length} deal`;

  if (combos.length === 0) {
    els.dealsList.innerHTML = `
      <div class="empty-state">
        <p>Không tìm thấy combo nào khớp bộ lọc hiện tại.</p>
        <button type="button" class="btn btn-ghost" id="resetFiltersBtn">Đặt lại bộ lọc</button>
      </div>
    `;
    return;
  }

  els.dealsList.innerHTML = combos
    .slice(0, 50)
    .map((deal) => {
      const out = deal.outboundLeg;
      const ret = deal.returnLeg;
      const underTarget = deal.priceVnd <= 2500000;
      const airportLabel = deal.sameAirport
        ? deal.destinationAirport
        : `${deal.destinationAirport}/${deal.returnAirport}`;
      const apClass =
        airportLabel === 'DMK' ? 'badge-dmk' : airportLabel === 'BKK' ? 'badge-bkk' : 'badge-mix';

      const outUrl = getAirlineOfficialUrl(out.airlineCode, out.airlineName, out.bookingUrl);
      const retUrl = getAirlineOfficialUrl(ret.airlineCode, ret.airlineName, ret.bookingUrl);

      const bookBtns = deal.sameAirline
        ? `<a class="btn btn-primary" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
             <span class="btn-text">Đặt tại ${escapeHtml(out.airlineName)}</span>
             <span class="btn-arrow">↗</span>
           </a>`
        : `<a class="btn btn-primary" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
             <span class="btn-text">Đi · ${escapeHtml(out.airlineName)}</span>
             <span class="btn-arrow">↗</span>
           </a>
           <a class="btn btn-ghost" href="${escapeHtml(retUrl)}" target="_blank" rel="noopener noreferrer">
             <span class="btn-text">Về · ${escapeHtml(ret.airlineName)}</span>
             <span class="btn-arrow">↗</span>
           </a>`;

      return `
        <article class="deal-card ${underTarget ? 'under-target' : ''}">
          <div class="deal-head">
            <div class="deal-price">${formatVnd(deal.priceVnd)}</div>
            <div class="deal-badges">
              <span class="badge">${escapeHtml(deal.weekendLabel)}</span>
              <span class="badge ${apClass}">${escapeHtml(airportLabel)}</span>
              ${
                deal.sameAirline
                  ? '<span class="badge">Cùng hãng</span>'
                  : '<span class="badge badge-mix">Ghép 2 hãng</span>'
              }
              ${deal.isIdealTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
            </div>
          </div>

          <div class="deal-legs">
            ${renderLegRowHtml(out, 'Đi', 'leg-tag-out')}
            ${renderLegRowHtml(ret, 'Về', 'leg-tag-ret')}
          </div>

          <div class="partner-btn-row">
            ${renderPartnerButtonHtml(out, 'Đại lý chiều đi')}
            ${renderPartnerButtonHtml(ret, 'Đại lý chiều về')}
          </div>

          <div class="deal-actions">
            ${bookBtns}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderHistory() {
  const points = state.history?.points || [];
  if (points.length < 2) {
    els.historySection.classList.add('hidden');
    return;
  }

  els.historySection.classList.remove('hidden');
  els.historyHeading.textContent = `Xu hướng giá đáy · ${formatMonthVi(state.selectedMonth)}`;

  const normalized = points.map((p) => {
    const raw = Number(p.minPriceVnd ?? p.minIdealPriceVnd ?? 0);
    const roundedVnd = Math.round(raw / 100000) * 100000;
    return {
      date: p.date,
      rawVnd: raw,
      roundedVnd,
      label: formatRoundedMillion(raw),
    };
  });

  const values = normalized.map((p) => p.roundedVnd);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(100000, maxVal - minVal);

  const w = 600;
  const h = 152;
  const padX = 34;
  const padTop = 30;
  const padBottom = 28;
  const plotH = h - padTop - padBottom;

  const coords = normalized.map((p, i) => {
    const x =
      normalized.length === 1
        ? w / 2
        : padX + (i / (normalized.length - 1)) * (w - padX * 2);
    const y = padTop + plotH - ((p.roundedVnd - minVal) / span) * plotH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), point: p };
  });

  const step = Math.max(1, Math.ceil(coords.length / 7));
  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = (padTop + plotH * ratio).toFixed(1);
      return `<line class="chart-grid-line" x1="${padX}" y1="${y}" x2="${w - padX}" y2="${y}" />`;
    })
    .join('');

  const dotsAndLabels = coords
    .map((c, idx) => {
      const showLabel =
        idx === 0 ||
        idx === coords.length - 1 ||
        idx % step === 0 ||
        c.point.roundedVnd === minVal;
      const isLowest = c.point.roundedVnd === minVal;
      const fill = isLowest ? '#059669' : '#0284c7';
      const labelY = Math.max(16, c.y - 10);
      return `
        <g>
          <circle cx="${c.x}" cy="${c.y}" r="${isLowest ? 5 : 4}" fill="${fill}">
            <title>${escapeHtml(c.point.date)}: ${c.point.label} (${formatVnd(c.point.rawVnd)})</title>
          </circle>
          ${
            showLabel
              ? `<text x="${c.x}" y="${labelY}" text-anchor="middle" class="chart-value-label">${escapeHtml(
                  c.point.label
                )}</text>`
              : ''
          }
          ${
            idx === 0 || idx === coords.length - 1
              ? `<text x="${c.x}" y="${h - 8}" text-anchor="middle" class="chart-date-label">${escapeHtml(
                  formatShortDM(c.point.date)
                )}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  const first = normalized[0];
  const last = normalized[normalized.length - 1];

  els.historyChart.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ xu hướng giá đáy làm tròn">
      ${gridLines}
      <polyline fill="none" stroke="#0284c7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />
      ${dotsAndLabels}
    </svg>
    <div class="history-labels">
      <span>Đầu kỳ (${escapeHtml(formatShortDM(first.date))}): ${escapeHtml(first.label)}</span>
      <span>Đáy tháng: <strong>${escapeHtml(formatRoundedMillion(minVal))}</strong></span>
      <span>Gần nhất (${escapeHtml(formatShortDM(last.date))}): ${escapeHtml(last.label)}</span>
    </div>
  `;
}

function syncFilterControlVisibility() {
  const hasData = Boolean(state.bundle);
  els.emptyMonthPanel.classList.toggle('hidden', hasData);
  els.filterPanel.classList.toggle('hidden', !hasData);

  if (!hasData) {
    els.emptyMonthTitle.textContent = `Chưa có dữ liệu ${formatMonthVi(state.selectedMonth)}`;
    els.fetchEmptyMonthBtn.textContent = `↻ Tải dữ liệu ${formatMonthVi(state.selectedMonth)}`;
  }

  const isOneWay = state.ticketMode === 'oneway';
  els.oneWayDirectionGroup.classList.toggle('hidden', !isOneWay);
  els.comboKindGroup.classList.toggle('hidden', isOneWay);
  els.maxPriceGroup.classList.toggle('hidden', isOneWay);

  els.idealTimeLabel.textContent = isOneWay
    ? state.oneWayDirection === 'outbound'
      ? 'Giờ đẹp chiều đi (05–14h)'
      : 'Giờ đẹp chiều về (15–24h)'
    : 'Giờ đẹp (Đi 05–14h · Về 15–24h)';
}

function renderAll() {
  renderQuotaBadge();
  renderMonthSelector();
  renderMetaBar();
  syncFilterControlVisibility();
  renderCalendar();

  if (!state.bundle) {
    els.heroSection.classList.add('hidden');
    els.oneWayBuilder.classList.add('hidden');
    els.dealsSection.classList.add('hidden');
    els.historySection.classList.add('hidden');
    return;
  }

  renderWeekendFilterPills();
  populateAirlineSelect();

  const combos = getFilteredCombos();
  renderHero(combos);
  renderOneWayBuilder();
  renderDealsList(combos);
  renderHistory();
}

// ============================================================
// Modals: Confirm Quota & Partner Comparison (Third-party ONLY)
// ============================================================

function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.add('hidden');
  const anyOpen =
    !els.confirmQuotaModal.classList.contains('hidden') ||
    !els.partnerModal.classList.contains('hidden');
  if (!anyOpen) {
    document.body.style.overflow = '';
  }
}

function openConfirmQuotaModal({
  title,
  subtitle,
  estimatedQuota,
  warningText = '',
  extraCheckboxLabel = '',
  extraCheckboxChecked = false,
  extraQuotaDelta = 0,
  proceedLabel = 'Xác nhận chạy',
  onConfirm,
}) {
  els.confirmModalTitle.textContent = title;
  els.confirmModalSub.textContent = subtitle || '';

  const left = state.quota?.totalSearchesLeft;
  const total = state.quota?.searchesPerMonth || MONTHLY_QUOTA_DEFAULT;

  const renderQuotaBox = (est) => {
    const insufficient = Number.isFinite(left) && est > left;
    els.confirmQuotaInfo.innerHTML = `
      <div class="quota-stat">
        <span class="quota-stat-label">Dự kiến tiêu tốn</span>
        <span class="quota-stat-val">${est} quota</span>
      </div>
      <div class="quota-stat">
        <span class="quota-stat-label">SerpApi còn lại</span>
        <span class="quota-stat-val" style="color: ${
          insufficient ? 'var(--rose)' : 'var(--emerald)'
        };">${Number.isFinite(left) ? `${left}/${total}` : `--/${total}`}</span>
      </div>
    `;
    els.confirmProceedBtn.disabled = insufficient;
    els.confirmProceedBtn.textContent = insufficient ? 'Không đủ quota' : proceedLabel;
  };

  if (warningText) {
    els.confirmWarnBox.textContent = warningText;
    els.confirmWarnBox.classList.remove('hidden');
  } else {
    els.confirmWarnBox.classList.add('hidden');
  }

  if (extraCheckboxLabel) {
    els.confirmExtraLabel.textContent = extraCheckboxLabel;
    els.confirmExtraCheckbox.checked = Boolean(extraCheckboxChecked);
    els.confirmExtraOptionWrap.classList.remove('hidden');
    els.confirmExtraCheckbox.onchange = () => {
      const nextEst = estimatedQuota + (els.confirmExtraCheckbox.checked ? extraQuotaDelta : 0);
      renderQuotaBox(nextEst);
    };
  } else {
    els.confirmExtraCheckbox.checked = false;
    els.confirmExtraCheckbox.onchange = null;
    els.confirmExtraOptionWrap.classList.add('hidden');
  }

  const initialEst =
    estimatedQuota + (extraCheckboxLabel && extraCheckboxChecked ? extraQuotaDelta : 0);
  renderQuotaBox(initialEst);

  state.pendingConfirmAction = () => {
    const extraChecked = Boolean(extraCheckboxLabel && els.confirmExtraCheckbox.checked);
    closeModal(els.confirmQuotaModal);
    onConfirm({ extraChecked });
  };

  openModal(els.confirmQuotaModal);
}

// ============================================================
// Sync Actions (Flights & Calendar)
// ============================================================

function setSyncButtonLoading(loading, label = 'Đồng bộ') {
  state.isSyncing = loading;
  els.syncFlightsBtn.disabled = loading;
  els.syncFlightsBtn.classList.toggle('is-syncing', loading);
  els.syncBtnLabel.textContent = loading ? 'Đang đồng bộ...' : label;
  els.refreshCalendarBtn.disabled = loading;
  els.fetchEmptyMonthBtn.disabled = loading;
}

async function promptSyncMonth({ mode = 'both' } = {}) {
  if (state.isSyncing) return;
  if (!navigator.onLine) {
    showToast('Bạn đang ngoại tuyến (Offline), chưa thể gọi SerpApi.', 'warn');
    return;
  }

  const status = await refreshServerStatus(state.selectedMonth, false);
  if (status && !status.configured) {
    showToast('Server chưa cấu hình SERPAPI_API_KEY để đồng bộ dữ liệu thật.', 'error', 5000);
    return;
  }

  const cs = status?.cacheStatus || state.cacheStatus;
  const monthLabel = formatMonthVi(state.selectedMonth);

  if (mode === 'calendar') {
    const calFresh = Boolean(cs?.calendarCacheFresh);
    const calTime = cs?.calendarFetchedAt ? formatRelativeTimeVi(cs.calendarFetchedAt) : null;
    openConfirmQuotaModal({
      title: `Cập nhật Lịch giá ${monthLabel}`,
      subtitle: 'Gọi Google Flights Calendar API lấy giá khứ hồi 2 đêm theo từng ngày (cache 7 ngày).',
      estimatedQuota: 1,
      warningText:
        calFresh && calTime
          ? `Lịch giá tháng này vừa được cập nhật ${calTime} (còn hạn cache 7 ngày). Bạn có chắc muốn dùng 1 quota để tải lại?`
          : '',
      proceedLabel: 'Cập nhật lịch (1 quota)',
      onConfirm: () => executeSyncMonth({ mode: 'calendar', forceCalendar: true }),
    });
    return;
  }

  const baseFlightEst = cs ? cs.estimatedFlightQuota : 8;
  const allFreshIn1h = Boolean(cs && cs.totalFlightQueries > 0 && cs.estimatedFlightQuota === 0);
  const calFresh = Boolean(cs?.calendarCacheFresh);

  let warningText = '';
  if (allFreshIn1h) {
    warningText =
      'Tất cả các ngày T6 → CN của tháng này vừa được lưu cache dưới 1 giờ (khớp cache 1h của SerpApi). Đồng bộ lại lúc này dùng bản backup cache với 0 quota.';
  } else if (cs?.syncedToday && cs.lastSyncedAt) {
    warningText = `Tháng ${monthLabel} đã được đồng bộ hôm nay lúc ${formatRelativeTimeVi(
      cs.lastSyncedAt
    )}. Tiếp tục sẽ gọi lại SerpApi cho các ngày đã hết cache 1 giờ.`;
  }

  const extraLabel = calFresh
    ? 'Cập nhật lại cả Lịch giá Calendar tháng (+1 quota · hiện đang còn cache 7 ngày)'
    : 'Tải kèm Lịch giá Calendar tháng (+1 quota · cache 7 ngày)';

  openConfirmQuotaModal({
    title: `Đồng bộ vé T6 → CN · ${monthLabel}`,
    subtitle: `Quét ${cs?.weekendCount || 4} cuối tuần T6 → CN (chỉ bay thẳng, gộp BKK & DMK).`,
    estimatedQuota: baseFlightEst,
    warningText,
    extraCheckboxLabel: extraLabel,
    extraCheckboxChecked: !calFresh,
    extraQuotaDelta: 1,
    proceedLabel: allFreshIn1h && calFresh ? 'Làm mới từ cache (0 quota)' : 'Đồng bộ ngay',
    onConfirm: ({ extraChecked }) =>
      executeSyncMonth({
        mode: extraChecked ? 'both' : 'flights',
        includeCalendar: extraChecked,
        forceFlights: false,
        forceCalendar: extraChecked && calFresh,
      }),
  });
}

async function executeSyncMonth({
  mode = 'both',
  includeCalendar = true,
  forceFlights = false,
  forceCalendar = false,
}) {
  setSyncButtonLoading(true);
  showToast(`Đang đồng bộ ${formatMonthVi(state.selectedMonth)} từ SerpApi...`, 'info', 15000);

  try {
    const res = await fetch('/api/sync-flights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        monthKey: state.selectedMonth,
        mode,
        includeCalendar,
        forceFlights,
        forceCalendar,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (data.quota) state.quota = data.quota;

    if (!res.ok || !data.ok) {
      renderQuotaBadge();
      showToast(data.error || 'Đồng bộ dữ liệu SerpApi thất bại.', 'error', 6000);
      return;
    }

    if (data.bundle) state.bundle = data.bundle;
    if (data.history) state.history = data.history;
    if (data.index) state.index = data.index;

    await refreshServerStatus(state.selectedMonth, false);
    renderAll();

    const errNote = data.errors?.length ? ` (${data.errors.length} ngày gặp lỗi tạm)` : '';
    showToast(
      `✅ Đồng bộ xong ${formatMonthVi(state.selectedMonth)}! Đã dùng ${data.quotaUsed} quota (cache: ${
        data.cacheHits
      })${errNote}.`,
      data.errors?.length ? 'warn' : 'success',
      5500
    );
  } catch (err) {
    showToast(`Lỗi kết nối khi đồng bộ: ${err.message}`, 'error', 5500);
  } finally {
    setSyncButtonLoading(false);
  }
}

// ============================================================
// Partner Prices Comparison (Third-party agencies ONLY, direct links + logos)
// ============================================================

function filterThirdPartyOptions(rawOptions, airlineName = '') {
  const airlineLower = String(airlineName || '').trim().toLowerCase();
  return (Array.isArray(rawOptions) ? rawOptions : [])
    .filter((opt) => {
      if (!opt || opt.isAirline) return false;
      const seller = String(opt.bookWith || '').trim().toLowerCase();
      if (!seller) return false;
      if (airlineLower && (seller === airlineLower || seller.includes(airlineLower))) return false;
      return Number(opt.priceVnd) > 0;
    })
    .sort((a, b) => a.priceVnd - b.priceVnd);
}

function openPartnerModalForLeg(leg, partnerData, fromCache) {
  state.activePartnerLeg = leg;
  const dirLabel = leg.direction === 'outbound' ? '✈ Chiều đi' : '↩ Chiều về';
  els.partnerModalTitle.textContent = `🏪 Giá đại lý thứ 3 · ${leg.airlineName}`;
  els.partnerModalSub.textContent = `${dirLabel} · ${formatDateVi(leg.departDate)} · ${
    leg.originAirport
  } → ${leg.destinationAirport} · ${leg.departureTime}–${leg.arrivalTime || '--:--'}`;

  const cacheText = fromCache
    ? `Đọc từ cache 24h · Cập nhật ${formatRelativeTimeVi(partnerData.fetchedAt)}`
    : `Vừa tải từ SerpApi · Cập nhật ${formatRelativeTimeVi(partnerData.fetchedAt)}`;

  els.partnerModalMeta.innerHTML = `
    <span>${escapeHtml(cacheText)}</span>
    <button type="button" class="btn btn-xs btn-ghost" id="forceRefreshPartnerBtn">
      ↻ Tải lại
    </button>
  `;

  const options = filterThirdPartyOptions(partnerData?.options, leg.airlineName);

  if (options.length === 0) {
    els.partnerList.innerHTML = `
      <div class="empty-state">
        <p style="margin:0;">Chuyến bay này hiện chưa có giá bán từ các bên đại lý thứ 3 (chỉ mở bán trực tiếp tại hãng bay).</p>
      </div>
    `;
  } else {
    const cheapest = options[0].priceVnd;
    els.partnerList.innerHTML = options
      .map((opt, idx) => {
        const isBest = idx === 0;
        const diff = opt.priceVnd - cheapest;
        const resolved = resolvePartnerDisplay(opt);
        const baggageNote = opt.baggagePrices?.length ? opt.baggagePrices.join(' · ') : '';
        const subText = [resolved.domain, opt.optionTitle, baggageNote].filter(Boolean).join(' · ');

        return `
          <div class="partner-row ${isBest ? 'partner-best' : ''}">
            <div class="partner-left">
              ${renderPartnerLogoHtml(resolved.name, resolved.logoUrl)}
              <div class="partner-info">
                <div class="partner-name-row">
                  <span class="partner-name">${escapeHtml(resolved.name)}</span>
                  ${isBest ? '<span class="badge badge-ideal">Rẻ nhất</span>' : ''}
                </div>
                ${subText ? `<span class="partner-sub">${escapeHtml(subText)}</span>` : ''}
              </div>
            </div>
            <div class="partner-right">
              <div class="partner-price-col">
                <div class="partner-price">${formatVnd(opt.priceVnd)}</div>
                <div class="partner-diff">${diff > 0 ? `+${formatVnd(diff)}` : 'Thấp nhất'}</div>
              </div>
              <a
                class="btn btn-sm ${isBest ? 'btn-primary' : 'btn-ghost'}"
                href="${escapeHtml(resolved.url)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                Đặt ↗
              </a>
            </div>
          </div>
        `;
      })
      .join('');
  }

  const forceBtn = document.getElementById('forceRefreshPartnerBtn');
  if (forceBtn) {
    forceBtn.addEventListener('click', () => {
      closeModal(els.partnerModal);
      handleComparePartnerClick(leg.flightKey, true);
    });
  }

  openModal(els.partnerModal);
}

async function handleComparePartnerClick(flightKey, forceRefresh = false) {
  if (state.isFetchingPartners) return;
  const leg = findLegByKey(flightKey);
  if (!leg) {
    showToast('Không tìm thấy thông tin chuyến bay.', 'error');
    return;
  }

  if (!forceRefresh) {
    const cached = getFreshPartnerCache(leg.flightKey);
    if (cached) {
      openPartnerModalForLeg(leg, cached, true);
      return;
    }
  }

  if (!navigator.onLine) {
    showToast('Bạn đang ngoại tuyến (Offline), chưa thể tra cứu đại lý.', 'warn');
    return;
  }

  if (!leg.bookingToken) {
    showToast('Chuyến bay này không có booking_token để tra cứu đại lý.', 'warn');
    return;
  }

  const isDemoTok = leg.bookingToken.startsWith('DEMO_TOKEN_');
  const dirText = leg.direction === 'outbound' ? 'Chiều đi' : 'Chiều về';

  openConfirmQuotaModal({
    title: 'Tra cứu giá đại lý thứ 3',
    subtitle: `${dirText} · ${formatDateVi(leg.departDate)} · ${leg.originAirport}→${
      leg.destinationAirport
    } · ${leg.airlineName} (${leg.departureTime})`,
    estimatedQuota: isDemoTok ? 0 : 1,
    warningText:
      'Kết quả giá các đại lý (Trip.com, Agoda, Traveloka...) sẽ được lưu cache 24 giờ trên Firebase; những lần mở lại trong 24h sẽ không tốn quota.',
    proceedLabel: 'Tra cứu',
    onConfirm: () => fetchPartnersFromServer(leg, forceRefresh),
  });
}

async function fetchPartnersFromServer(leg, forceRefresh = false) {
  state.isFetchingPartners = true;
  showToast('Đang tải bảng giá các bên đại lý...', 'info', 10000);

  try {
    const res = await fetch('/api/flight-partners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flightKey: leg.flightKey,
        bookingToken: leg.bookingToken,
        departureId: leg.originAirport,
        arrivalId: leg.destinationAirport,
        outboundDate: leg.departDate,
        airlineName: leg.airlineName,
        priceVnd: leg.priceVnd,
        bookingUrl: leg.bookingUrl,
        forceRefresh,
      }),
    });

    const payload = await res.json().catch(() => ({}));
    if (payload.quota) state.quota = payload.quota;
    renderQuotaBadge();

    if (!res.ok || !payload.ok) {
      showToast(payload.error || 'Không tra cứu được giá đại lý.', 'error', 5500);
      return;
    }

    if (payload.data) {
      state.partnerPrices[leg.flightKey] = payload.data;
      renderAll();
      openPartnerModalForLeg(leg, payload.data, Boolean(payload.fromCache));
      showToast(
        payload.fromCache
          ? 'Đã mở từ cache 24h (0 quota).'
          : `✅ Đã tải bảng giá đại lý (tốn ${payload.quotaUsed} quota).`,
        'success',
        3500
      );
    }
  } catch (err) {
    showToast(`Lỗi kết nối khi tra cứu đại lý: ${err.message}`, 'error', 5000);
  } finally {
    state.isFetchingPartners = false;
  }
}

// ============================================================
// Switching Month & Event Binding
// ============================================================

async function selectMonth(monthKey) {
  if (!isValidMonthKey(monthKey)) return;
  state.selectedMonth = monthKey;
  state.weekendId = 'ALL';
  state.selectedOutboundKey = null;
  state.selectedReturnKey = null;
  state.cacheStatus = null;

  try {
    localStorage.setItem(STORAGE_KEYS.selectedMonth, monthKey);
  } catch {
    // ignore storage errors
  }

  await loadMonthData(monthKey, false);
  renderAll();
  refreshServerStatus(monthKey, false);
}

function bindEvents() {
  els.monthSelect.addEventListener('change', (e) => selectMonth(e.target.value));
  els.prevMonthBtn.addEventListener('click', () => {
    const idx = state.selectableMonths.indexOf(state.selectedMonth);
    if (idx > 0) selectMonth(state.selectableMonths[idx - 1]);
  });
  els.nextMonthBtn.addEventListener('click', () => {
    const idx = state.selectableMonths.indexOf(state.selectedMonth);
    if (idx >= 0 && idx < state.selectableMonths.length - 1) {
      selectMonth(state.selectableMonths[idx + 1]);
    }
  });

  els.quotaBadge.addEventListener('click', () => refreshServerStatus(state.selectedMonth, true));

  els.syncFlightsBtn.addEventListener('click', () => promptSyncMonth({ mode: 'both' }));
  els.fetchEmptyMonthBtn.addEventListener('click', () => promptSyncMonth({ mode: 'both' }));
  els.refreshCalendarBtn.addEventListener('click', () => promptSyncMonth({ mode: 'calendar' }));

  els.ticketModeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    state.ticketMode = btn.dataset.mode;
    els.ticketModeFilters
      .querySelectorAll('[data-mode]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });

  els.oneWayDirectionFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-direction]');
    if (!btn) return;
    state.oneWayDirection = btn.dataset.direction;
    els.oneWayDirectionFilters
      .querySelectorAll('[data-direction]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });

  els.matchSelectedOutboundToggle.addEventListener('change', (e) => {
    state.matchSelectedOutbound = e.target.checked;
    renderAll();
  });

  els.clearBuilderBtn.addEventListener('click', () => {
    state.selectedOutboundKey = null;
    state.selectedReturnKey = null;
    renderAll();
  });

  els.calendarGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cal-weekend]');
    if (!btn) return;
    const wkId = btn.dataset.calWeekend;
    state.weekendId = state.weekendId === wkId ? 'ALL' : wkId;
    renderAll();
    if (state.weekendId !== 'ALL') {
      els.dealsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  els.clearWeekendBtn.addEventListener('click', () => {
    state.weekendId = 'ALL';
    renderAll();
  });

  els.weekendFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-weekend]');
    if (!btn) return;
    state.weekendId = btn.dataset.weekend;
    renderAll();
  });

  els.comboKindFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-kind]');
    if (!btn) return;
    state.comboKind = btn.dataset.kind;
    els.comboKindFilters
      .querySelectorAll('[data-kind]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });

  els.maxPriceFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-max-price]');
    if (!btn) return;
    state.maxPriceVnd = Number(btn.dataset.maxPrice) || 0;
    els.maxPriceFilters
      .querySelectorAll('[data-max-price]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });

  els.airportFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-airport]');
    if (!btn) return;
    state.airport = btn.dataset.airport;
    els.airportFilters
      .querySelectorAll('[data-airport]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });

  els.idealTimeToggle.addEventListener('change', (e) => {
    state.idealOnly = e.target.checked;
    renderAll();
  });

  els.airlineSelect.addEventListener('change', (e) => {
    state.airline = e.target.value;
    renderAll();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderAll();
  });

  document.querySelector('main').addEventListener('click', (e) => {
    const partnerBtn = e.target.closest('[data-compare-partner]');
    if (partnerBtn) {
      handleComparePartnerClick(partnerBtn.dataset.comparePartner, false);
      return;
    }

    const pickBtn = e.target.closest('[data-pick-leg]');
    if (pickBtn) {
      const key = pickBtn.dataset.pickLeg;
      const dir = pickBtn.dataset.pickDir;
      if (dir === 'outbound') {
        state.selectedOutboundKey = state.selectedOutboundKey === key ? null : key;
        if (state.selectedOutboundKey) {
          state.oneWayDirection = 'return';
          els.oneWayDirectionFilters
            .querySelectorAll('[data-direction]')
            .forEach((b) => b.classList.toggle('active', b.dataset.direction === 'return'));
        }
      } else {
        state.selectedReturnKey = state.selectedReturnKey === key ? null : key;
      }
      renderAll();
      return;
    }

    const clearSlotBtn = e.target.closest('[data-clear-slot]');
    if (clearSlotBtn) {
      if (clearSlotBtn.dataset.clearSlot === 'outbound') {
        state.selectedOutboundKey = null;
        state.oneWayDirection = 'outbound';
      } else {
        state.selectedReturnKey = null;
        state.oneWayDirection = 'return';
      }
      els.oneWayDirectionFilters
        .querySelectorAll('[data-direction]')
        .forEach((b) => b.classList.toggle('active', b.dataset.direction === state.oneWayDirection));
      renderAll();
      return;
    }

    if (e.target.closest('#resetFiltersBtn')) {
      state.weekendId = 'ALL';
      state.comboKind = 'all';
      state.maxPriceVnd = 0;
      state.airport = 'ALL';
      state.idealOnly = false;
      state.airline = 'ALL';
      els.idealTimeToggle.checked = false;
      els.comboKindFilters
        .querySelectorAll('[data-kind]')
        .forEach((b) => b.classList.toggle('active', b.dataset.kind === 'all'));
      els.maxPriceFilters
        .querySelectorAll('[data-max-price]')
        .forEach((b) => b.classList.toggle('active', b.dataset.maxPrice === '0'));
      els.airportFilters
        .querySelectorAll('[data-airport]')
        .forEach((b) => b.classList.toggle('active', b.dataset.airport === 'ALL'));
      renderAll();
    }
  });

  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close-modal]');
    if (!closer) return;
    const modal = document.getElementById(closer.dataset.closeModal);
    closeModal(modal);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(els.confirmQuotaModal);
      closeModal(els.partnerModal);
    }
  });

  els.confirmProceedBtn.addEventListener('click', () => {
    if (typeof state.pendingConfirmAction === 'function') {
      const fn = state.pendingConfirmAction;
      state.pendingConfirmAction = null;
      fn();
    }
  });

  els.appToast.addEventListener('click', () => {
    els.appToast.classList.add('hidden');
  });

  const syncOnlineBadge = () => {
    els.offlineBadge.classList.toggle('hidden', navigator.onLine);
  };
  window.addEventListener('online', () => {
    syncOnlineBadge();
    refreshServerStatus(state.selectedMonth, false);
  });
  window.addEventListener('offline', syncOnlineBadge);
  syncOnlineBadge();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    els.installBtn.classList.remove('hidden');
  });
  els.installBtn.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installBtn.classList.add('hidden');
  });
}

// ============================================================
// Init
// ============================================================

async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  state.selectableMonths = buildSelectableMonths();
  bindEvents();

  await loadInitialIndexAndPartners(false);

  let savedMonth = null;
  try {
    savedMonth = localStorage.getItem(STORAGE_KEYS.selectedMonth);
  } catch {
    savedMonth = null;
  }

  const cachedKeys = Object.keys(state.index.months || {}).sort();
  const initialMonth =
    (isValidMonthKey(savedMonth) && state.selectableMonths.includes(savedMonth) && savedMonth) ||
    (isValidMonthKey(state.index.defaultMonth) &&
      state.selectableMonths.includes(state.index.defaultMonth) &&
      state.index.defaultMonth) ||
    (cachedKeys.find((k) => state.selectableMonths.includes(k)) || null) ||
    state.selectableMonths[1] ||
    state.selectableMonths[0];

  state.selectedMonth = initialMonth;
  await loadMonthData(initialMonth, false);
  renderAll();

  const serverInfo = await refreshServerStatus(initialMonth, false);
  if (
    !savedMonth &&
    !state.bundle &&
    serverInfo?.defaultMonth &&
    state.selectableMonths.includes(serverInfo.defaultMonth) &&
    serverInfo.defaultMonth !== state.selectedMonth
  ) {
    await selectMonth(serverInfo.defaultMonth);
  }
}

init();
