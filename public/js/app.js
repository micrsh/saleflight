import { FIREBASE_DATABASE_URL, FIREBASE_ROOT_PATH } from './data-config.js';

const DATA_URL = './data/flights.json';
const HISTORY_URL = './data/history.json';
const NOTIFICATIONS_URL = './data/notifications.json';
const PUSH_SUBSCRIBE_API = '/api/push-subscribe';
const SYNC_FLIGHTS_API = '/api/sync-flights';
const SYNC_POLL_INTERVAL_MS = 6000;
const SYNC_MAX_WAIT_MS = 240000;
const STORAGE_KEY_NOTIFY_ENABLED = 'saleflight_browser_notify';
const STORAGE_KEY_LAST_ALERTED = 'saleflight_last_alerted_best';
const STORAGE_KEY_LAST_ALERTED_NOTIF_ID = 'saleflight_last_alerted_notif_id';
const STORAGE_KEY_READ_NOTIFS = 'saleflight_read_notifications_v1';
const STORAGE_KEY_DEV_TEST_NOTIFY = 'saleflight_dev_test_notify';

const NORMALIZED_RTDB_URL = String(FIREBASE_DATABASE_URL || '').trim().replace(/\/+$/, '');
const NORMALIZED_RTDB_ROOT =
  String(FIREBASE_ROOT_PATH || 'saleflight').trim().replace(/^\/+|\/+$/g, '') || 'saleflight';
const USE_FIREBASE_RTDB = Boolean(NORMALIZED_RTDB_URL);

// Đúng 4 lịch bay cuối tuần (JS UTC day-of-week: 0=CN, 1=T2, 2=T3, 4=T5, 5=T6)
const WEEKEND_SCHEDULES = [
  { id: 'fri-sun', label: 'T6 → CN', departDow: 5, returnDow: 0, nights: 2, priority: true },
  { id: 'thu-sun', label: 'T5 → CN', departDow: 4, returnDow: 0, nights: 3, priority: false },
  { id: 'fri-mon', label: 'T6 → T2', departDow: 5, returnDow: 1, nights: 3, priority: false },
  { id: 'fri-tue', label: 'T6 → T3', departDow: 5, returnDow: 2, nights: 4, priority: false },
];
const ALLOWED_OUTBOUND_DAYS = [4, 5]; // Thứ 5, Thứ 6
const ALLOWED_RETURN_DAYS = [0, 1, 2]; // Chủ Nhật, Thứ 2, Thứ 3

// Trang đặt vé chính thức của từng hãng hàng không (fallback client cho dữ liệu cũ trên Firebase)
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
};

function getAirlineBookingUrl(code, airlineName = '', precomputedUrl = null) {
  if (precomputedUrl && typeof precomputedUrl === 'string' && /^https?:\/\//i.test(precomputedUrl)) {
    return precomputedUrl;
  }
  const upper = String(code || '').trim().toUpperCase();
  if (upper && AIRLINE_BOOKING_URLS[upper]) {
    return AIRLINE_BOOKING_URLS[upper];
  }
  const query = `${airlineName || upper || 'airline'} official website booking`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function buildRtdbNodeUrl(nodePath, forceNetwork = false) {
  const cleanNode = String(nodePath || '').trim().replace(/^\/+|\/+$/g, '');
  const suffix = forceNetwork ? `?t=${Date.now()}` : '';
  return `${NORMALIZED_RTDB_URL}/${NORMALIZED_RTDB_ROOT}/${cleanNode}.json${suffix}`;
}

// Chỉ cho phép bật nút "Gửi thử trên PWA" khi chạy ở môi trường local/dev
const IS_LOCAL_DEV = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
const DEV_FLAGS = {
  enableTestNotifyButton: false,
};

function isTestNotifyFeatureEnabled() {
  if (!IS_LOCAL_DEV) return false;
  const params = new URLSearchParams(window.location.search);
  const flagParam = params.get('devNotifyTest');
  if (flagParam === '1' || flagParam === 'true') {
    localStorage.setItem(STORAGE_KEY_DEV_TEST_NOTIFY, '1');
    return true;
  }
  if (flagParam === '0' || flagParam === 'false') {
    localStorage.removeItem(STORAGE_KEY_DEV_TEST_NOTIFY);
    return false;
  }
  return DEV_FLAGS.enableTestNotifyButton || localStorage.getItem(STORAGE_KEY_DEV_TEST_NOTIFY) === '1';
}

const TEST_NOTIFY_ENABLED = isTestNotifyFeatureEnabled();

function loadReadNotificationIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_READ_NOTIFS) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function saveReadNotificationIds(idSet) {
  const arr = Array.from(idSet).slice(-200);
  localStorage.setItem(STORAGE_KEY_READ_NOTIFS, JSON.stringify(arr));
}

const initialUrlParams = new URLSearchParams(window.location.search);
const initialOpenNotifyModal =
  initialUrlParams.get('openNotifications') === '1' ||
  initialUrlParams.get('tab') === 'notifications';

const state = {
  snapshot: null,
  history: null,
  notificationsFeed: null,
  oneWayLoaded: false,
  oneWayLoading: false,
  ticketMode: 'all', // 'all' | 'mixed_oneway' | 'roundtrip' | 'oneway'
  isNotifyModalOpen: initialOpenNotifyModal,
  readNotificationIds: loadReadNotificationIds(),
  oneWayDirection: 'outbound', // 'outbound' | 'return'
  matchSelectedOutbound: true,
  selectedOutboundId: null,
  selectedReturnId: null,
  selectedMonth: null,
  weekendSchedule: 'weekend', // 'all' | 'weekend' | 'fri-sun' | 'thu-sun' | 'fri-mon' | 'fri-tue'
  maxPriceVnd: 0, // 0 = Tất cả
  airport: 'ALL', // 'ALL' | 'DMK' | 'BKK'
  idealTimeOnly: true,
  directOnly: true,
  airline: 'ALL',
  sort: 'price',
  browserNotifyEnabled: localStorage.getItem(STORAGE_KEY_NOTIFY_ENABLED) === '1',
  webPushServerConfigured: false,
  vapidPublicKey: null,
  webPushSubscribed: false,
  webPushInitialized: false,
  webPushBusy: false,
  webPushStatusMessage: '',
  syncConfigured: true,
  syncInitialized: false,
  syncInProgress: false,
  syncNextAllowedAtMs: 0,
  syncPollTimer: null,
  syncCooldownTimer: null,
  syncStartedAtMs: 0,
  syncBaselineUpdatedAt: null,
  toastTimer: null,
  swRegistration: null,
  deferredPrompt: null,
};

const els = {
  offlineBadge: document.getElementById('offlineBadge'),
  notifyNavBtn: document.getElementById('notifyNavBtn'),
  notifyUnreadBadge: document.getElementById('notifyUnreadBadge'),
  installBtn: document.getElementById('installBtn'),
  demoBanner: document.getElementById('demoBanner'),
  lastUpdatedText: document.getElementById('lastUpdatedText'),
  dataCoverageText: document.getElementById('dataCoverageText'),
  syncFlightsBtn: document.getElementById('syncFlightsBtn'),
  syncBtnLabel: document.getElementById('syncBtnLabel'),
  appToast: document.getElementById('appToast'),
  ticketModeFilters: document.getElementById('ticketModeFilters'),
  notificationModal: document.getElementById('notificationModal'),
  closeNotifyModalBtn: document.getElementById('closeNotifyModalBtn'),
  markAllReadBtn: document.getElementById('markAllReadBtn'),
  notifyCountBadge: document.getElementById('notifyCountBadge'),
  notificationFeedList: document.getElementById('notificationFeedList'),
  heroSection: document.getElementById('heroSection'),
  oneWayBuilder: document.getElementById('oneWayBuilder'),
  clearBuilderBtn: document.getElementById('clearBuilderBtn'),
  builderOutboundSlot: document.getElementById('builderOutboundSlot'),
  builderReturnSlot: document.getElementById('builderReturnSlot'),
  builderSummary: document.getElementById('builderSummary'),
  enableNotifyBtn: document.getElementById('enableNotifyBtn'),
  testNotifyBtn: document.getElementById('testNotifyBtn'),
  notifyStatusHint: document.getElementById('notifyStatusHint'),
  monthSection: document.getElementById('monthSection'),
  monthGridSub: document.getElementById('monthGridSub'),
  monthGrid: document.getElementById('monthGrid'),
  clearMonthBtn: document.getElementById('clearMonthBtn'),
  filterPanel: document.getElementById('filterPanel'),
  oneWayDirectionGroup: document.getElementById('oneWayDirectionGroup'),
  oneWayDirectionFilters: document.getElementById('oneWayDirectionFilters'),
  matchSelectedOutboundWrap: document.getElementById('matchSelectedOutboundWrap'),
  matchSelectedOutboundToggle: document.getElementById('matchSelectedOutboundToggle'),
  matchSelectedOutboundText: document.getElementById('matchSelectedOutboundText'),
  weekendScheduleGroup: document.getElementById('weekendScheduleGroup'),
  weekendScheduleFilters: document.getElementById('weekendScheduleFilters'),
  maxPriceGroup: document.getElementById('maxPriceGroup'),
  maxPriceFilters: document.getElementById('maxPriceFilters'),
  airportFilters: document.getElementById('airportFilters'),
  idealTimeToggle: document.getElementById('idealTimeToggle'),
  idealTimeLabel: document.getElementById('idealTimeLabel'),
  directOnlyToggle: document.getElementById('directOnlyToggle'),
  airlineSelect: document.getElementById('airlineSelect'),
  sortSelect: document.getElementById('sortSelect'),
  dealsSection: document.getElementById('dealsSection'),
  dealsHeading: document.getElementById('dealsHeading'),
  dealsCountBadge: document.getElementById('dealsCountBadge'),
  dealsList: document.getElementById('dealsList'),
  historySection: document.getElementById('historySection'),
  historyChart: document.getElementById('historyChart'),
};

if (!TEST_NOTIFY_ENABLED && els.testNotifyBtn) {
  els.testNotifyBtn.remove();
  els.testNotifyBtn = null;
}

function formatVnd(amount) {
  if (!Number.isFinite(amount)) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}đ`;
}

function formatShortVnd(amount) {
  if (!Number.isFinite(amount)) return '—';
  if (amount < 1000000) return `${Math.round(amount / 1000)}k`;
  return `${(amount / 1000000).toFixed(2).replace(/\.?0+$/, '')}tr`;
}

function getIsoWeekday(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function formatDateVi(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const dow = weekdays[dt.getUTCDay()];
  return `${dow}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function calcNights(departDate, returnDate) {
  const [dy, dm, dd] = departDate.split('-').map(Number);
  const [ry, rm, rd] = returnDate.split('-').map(Number);
  return Math.round((Date.UTC(ry, rm - 1, rd) - Date.UTC(dy, dm - 1, dd)) / 86400000);
}

function matchWeekendSchedule(departDate, returnDate, nights) {
  const depDow = getIsoWeekday(departDate);
  const retDow = getIsoWeekday(returnDate);
  if (depDow === null || retDow === null) return null;
  const n = Number.isFinite(nights) ? nights : calcNights(departDate, returnDate);
  return (
    WEEKEND_SCHEDULES.find((s) => s.departDow === depDow && s.returnDow === retDow && s.nights === n) ||
    null
  );
}

function getDealWeekendSchedule(deal) {
  if (!deal) return null;
  if (deal.weekendScheduleId) {
    const found = WEEKEND_SCHEDULES.find((s) => s.id === deal.weekendScheduleId);
    if (found) return found;
  }
  return matchWeekendSchedule(deal.departDate, deal.returnDate, deal.nights);
}

function isAllowedOneWayDate(isoDate, direction) {
  const dow = getIsoWeekday(isoDate);
  if (dow === null) return false;
  const allowed = direction === 'outbound' ? ALLOWED_OUTBOUND_DAYS : ALLOWED_RETURN_DAYS;
  return allowed.includes(dow);
}

function formatDateTimeVi(isoTimestamp) {
  if (!isoTimestamp) return 'Chưa có dữ liệu';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(dt);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getEffectivePrice(deal) {
  return deal.priceVnd;
}

function buildBookingActionsHtml(deal, { variant = 'card' } = {}) {
  const isMixed = deal.dealType === 'mixed_oneway' && deal.outboundLeg && deal.returnLeg;
  const btnClass = variant === 'hero' ? 'btn btn-hero-main' : 'btn btn-primary';
  const btnAltClass = variant === 'hero' ? 'btn btn-hero-sub' : 'btn btn-primary';

  if (isMixed) {
    const out = deal.outboundLeg;
    const ret = deal.returnLeg;
    const outUrl = getAirlineBookingUrl(out.airlineCode, out.airlineName, out.links?.airline);
    const retUrl = getAirlineBookingUrl(ret.airlineCode, ret.airlineName, ret.links?.airline);

    if (out.airlineCode && ret.airlineCode && out.airlineCode !== ret.airlineCode) {
      return `
        <a class="${btnClass}" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
          <span class="btn-text">Đặt chiều đi · ${escapeHtml(out.airlineName)}</span>
          <span class="btn-arrow" aria-hidden="true">↗</span>
        </a>
        <a class="${btnAltClass}" href="${escapeHtml(retUrl)}" target="_blank" rel="noopener noreferrer">
          <span class="btn-text">Đặt chiều về · ${escapeHtml(ret.airlineName)}</span>
          <span class="btn-arrow" aria-hidden="true">↗</span>
        </a>
      `;
    }

    const singleName = out.airlineName || deal.airlineName;
    return `
      <a class="${btnClass}" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
        <span class="btn-text">Đặt tại ${escapeHtml(singleName)}</span>
        <span class="btn-arrow" aria-hidden="true">↗</span>
      </a>
    `;
  }

  const airlineUrl = getAirlineBookingUrl(deal.airlineCode, deal.airlineName, deal.links?.airline);
  return `
    <a class="${btnClass}" href="${escapeHtml(airlineUrl)}" target="_blank" rel="noopener noreferrer">
      <span class="btn-text">Đặt tại ${escapeHtml(deal.airlineName)}</span>
      <span class="btn-arrow" aria-hidden="true">↗</span>
    </a>
  `;
}

function renderFlightLegRow({
  tag,
  tagType,
  date,
  airlineName,
  time,
  routeText,
  isGoodTime,
  legPriceVnd = null,
}) {
  const hasPrice = Number.isFinite(legPriceVnd);
  return `
    <div class="deal-leg ${hasPrice ? 'has-price' : ''}">
      <span class="leg-tag leg-tag-${tagType}">${tag}</span>
      <div class="leg-main">
        <span class="leg-date">${formatDateVi(date)}</span>
        <span class="leg-airline" title="${escapeHtml(airlineName)}">${escapeHtml(airlineName)}</span>
      </div>
      <div class="leg-right">
        <span class="leg-time ${isGoodTime ? 'good' : ''}">${escapeHtml(time || '—')} · ${escapeHtml(routeText)}</span>
        ${hasPrice ? `<span class="leg-price">${formatVnd(legPriceVnd)}</span>` : ''}
      </div>
    </div>
  `;
}

function getOneWayLegById(direction, id) {
  if (!id) return null;
  const list = state.snapshot?.oneWay?.[direction] || [];
  return list.find((l) => l.id === id) || null;
}

function matchesDealFilters(deal, { ignoreMonth = false } = {}) {
  const dealType = deal.dealType || 'roundtrip';
  if (state.ticketMode === 'roundtrip' && dealType !== 'roundtrip') return false;
  if (state.ticketMode === 'mixed_oneway' && dealType !== 'mixed_oneway') return false;

  if (!ignoreMonth && state.selectedMonth && deal.month !== state.selectedMonth) return false;

  const schedule = getDealWeekendSchedule(deal);
  if (state.weekendSchedule === 'weekend' && !schedule) return false;
  if (
    state.weekendSchedule !== 'all' &&
    state.weekendSchedule !== 'weekend' &&
    schedule?.id !== state.weekendSchedule
  ) {
    return false;
  }

  if (state.maxPriceVnd > 0 && getEffectivePrice(deal) > state.maxPriceVnd) return false;

  if (state.airport !== 'ALL') {
    const retAirport = deal.returnAirport || deal.destinationAirport;
    if (deal.destinationAirport !== state.airport || retAirport !== state.airport) return false;
  }

  if (state.idealTimeOnly && !deal.isIdealTime) return false;
  if (state.directOnly && !deal.isDirect) return false;

  if (state.airline !== 'ALL') {
    const codes = deal.airlineCodes || [deal.airlineCode];
    if (!codes.includes(state.airline)) return false;
  }

  return true;
}

function getFilteredDeals(options = {}) {
  const deals = state.snapshot?.deals || [];
  const filtered = deals.filter((d) => matchesDealFilters(d, options));
  return filtered.sort((a, b) => {
    const priA = getDealWeekendSchedule(a)?.priority ? 1 : 0;
    const priB = getDealWeekendSchedule(b)?.priority ? 1 : 0;

    if (state.sort === 'date') {
      const cmp = a.departDate.localeCompare(b.departDate);
      if (cmp !== 0) return cmp;
      if (priA !== priB) return priB - priA;
      return getEffectivePrice(a) - getEffectivePrice(b);
    }

    // Mặc định: ưu tiên T6 → CN lên đầu, sau đó mới sắp theo giá rẻ nhất
    if (priA !== priB) return priB - priA;
    const priceDiff = getEffectivePrice(a) - getEffectivePrice(b);
    if (priceDiff !== 0) return priceDiff;
    return a.departDate.localeCompare(b.departDate);
  });
}

function matchesOneWayFilters(leg, { ignoreMonth = false } = {}) {
  if (!ignoreMonth && state.selectedMonth && leg.month !== state.selectedMonth) return false;
  if (state.airport !== 'ALL' && leg.bangkokAirport !== state.airport) return false;
  if (state.idealTimeOnly && !leg.isPreferredTime) return false;
  if (state.directOnly && !leg.isDirect) return false;
  if (state.airline !== 'ALL' && leg.airlineCode !== state.airline) return false;

  if (
    state.oneWayDirection === 'return' &&
    state.matchSelectedOutbound &&
    state.selectedOutboundId
  ) {
    const selectedOut = getOneWayLegById('outbound', state.selectedOutboundId);
    if (selectedOut) {
      const nights = calcNights(selectedOut.date, leg.date);
      if (nights < 2 || nights > 4) return false;
    }
  }

  return true;
}

function getFilteredOneWayLegs(options = {}) {
  const legs = state.snapshot?.oneWay?.[state.oneWayDirection] || [];
  const filtered = legs.filter((l) => matchesOneWayFilters(l, options));
  return filtered.sort((a, b) => {
    if (state.sort === 'date') {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
    }
    return a.priceVnd - b.priceVnd;
  });
}

function renderMeta() {
  const snap = state.snapshot;
  if (!snap) return;

  els.demoBanner.classList.toggle('hidden', snap.mode !== 'demo');
  els.lastUpdatedText.textContent = `Cập nhật: ${formatDateTimeVi(snap.updatedAt)} (UTC+7)`;
  const allDeals = snap.deals || [];
  const rtCount = allDeals.filter((d) => (d.dealType || 'roundtrip') === 'roundtrip').length;
  const mixCount = allDeals.filter((d) => d.dealType === 'mixed_oneway').length;
  const monthsWithDeals = new Set(allDeals.map((d) => d.month)).size;
  els.dataCoverageText.textContent = `${monthsWithDeals}/12 tháng · ${rtCount} khứ hồi · ${mixCount} ghép 1 chiều`;
}

function renderModeVisibility() {
  const isOneWay = state.ticketMode === 'oneway';

  els.heroSection.classList.toggle('hidden', isOneWay);
  els.oneWayBuilder.classList.toggle('hidden', !isOneWay);
  els.oneWayDirectionGroup.classList.toggle('hidden', !isOneWay);
  els.weekendScheduleGroup.classList.toggle('hidden', isOneWay);
  els.maxPriceGroup.classList.toggle('hidden', isOneWay);

  if (isOneWay) {
    els.idealTimeLabel.textContent =
      state.oneWayDirection === 'outbound'
        ? 'Giờ đẹp chiều đi (05:00 – 14:00)'
        : 'Giờ đẹp chiều về (15:00 – 23:59)';
    els.monthGridSub.textContent =
      state.oneWayDirection === 'outbound'
        ? 'Giá vé 1 chiều đi SGN → BKK/DMK thấp nhất theo tháng · Bấm tháng để xem toàn bộ'
        : 'Giá vé 1 chiều về BKK/DMK → SGN thấp nhất theo tháng · Bấm tháng để xem toàn bộ';

    const selectedOut = getOneWayLegById('outbound', state.selectedOutboundId);
    const showMatchToggle = state.oneWayDirection === 'return' && Boolean(selectedOut);
    els.matchSelectedOutboundWrap.classList.toggle('hidden', !showMatchToggle);
    if (selectedOut) {
      els.matchSelectedOutboundText.textContent = `Chỉ hiện chiều về 2–4 đêm (đi ${formatDateVi(
        selectedOut.date
      )})`;
    }
  } else {
    els.idealTimeLabel.textContent = 'Giờ đẹp (Đi 05–14h · Về 15–24h)';
    els.monthGridSub.textContent =
      state.maxPriceVnd > 0
        ? `Đang lọc mức giá ≤ ${formatVnd(state.maxPriceVnd)} · Bấm vào tháng bất kỳ để xem toàn bộ vé tháng đó`
        : 'Bấm vào tháng để xem toàn bộ vé tháng đó · Tháng sáng màu là khớp bộ lọc hiện tại';
  }
}

function renderHero(filteredDeals) {
  const best = filteredDeals[0];
  if (!best) {
    els.heroSection.innerHTML = `
      <div class="hero-top">
        <span class="hero-kicker">Chưa có deal khớp bộ lọc hiện tại</span>
      </div>
      <p style="margin: 6px 0 0; font-size: 14px; opacity: 0.92;">
        Thử đổi mức giá tối đa, lịch cuối tuần, sân bay hoặc chọn tháng khác để xem thêm vé năm 2027.
      </p>
    `;
    return;
  }

  const price = getEffectivePrice(best);
  const isMixed = best.dealType === 'mixed_oneway' && best.outboundLeg && best.returnLeg;
  const schedule = getDealWeekendSchedule(best);
  const scheduleTag = schedule
    ? schedule.priority
      ? `★ ${schedule.label}`
      : schedule.label
    : best.tripLabel;

  const outAirport = best.destinationAirport;
  const retAirport = best.returnAirport || best.destinationAirport;
  const outAirlineName = isMixed ? best.outboundLeg.airlineName : best.airlineName;
  const retAirlineName = isMixed ? best.returnLeg.airlineName : best.airlineName;

  const badgeText = isMixed
    ? `Ghép 1 chiều · ${scheduleTag}`
    : `${scheduleTag} · ${outAirport}`;

  const actionsHtml = buildBookingActionsHtml(best, { variant: 'hero' });

  els.heroSection.innerHTML = `
    <div class="hero-top">
      <span class="hero-kicker">${
        schedule?.priority
          ? '🏆 Ưu tiên T6 → CN rẻ nhất'
          : state.weekendSchedule === 'all'
            ? '🏆 Vé rẻ nhất khớp bộ lọc'
            : '🏆 Vé cuối tuần rẻ nhất khớp bộ lọc'
      }</span>
      <span class="hero-badge">${escapeHtml(badgeText)}</span>
    </div>
    <div class="hero-price-row">
      <span class="hero-price">${formatVnd(price)}</span>
      <span class="hero-per">/ khứ hồi 1 người</span>
    </div>
    <div class="hero-legs">
      ${renderFlightLegRow({
        tag: 'Đi',
        tagType: 'out',
        date: best.departDate,
        airlineName: outAirlineName,
        time: best.departTime,
        routeText: `SGN→${outAirport}`,
        isGoodTime: best.isPreferredOutbound,
        legPriceVnd: isMixed ? best.outboundLeg.priceVnd : null,
      })}
      ${renderFlightLegRow({
        tag: 'Về',
        tagType: 'ret',
        date: best.returnDate,
        airlineName: retAirlineName,
        time: best.returnTime,
        routeText: `${retAirport}→SGN`,
        isGoodTime: best.isPreferredReturn,
        legPriceVnd: isMixed ? best.returnLeg.priceVnd : null,
      })}
    </div>
    <div class="hero-actions">${actionsHtml}</div>
  `;
}

function renderOneWayBuilder() {
  const out = getOneWayLegById('outbound', state.selectedOutboundId);
  const ret = getOneWayLegById('return', state.selectedReturnId);

  els.clearBuilderBtn.classList.toggle('hidden', !out && !ret);

  if (out) {
    els.builderOutboundSlot.classList.add('filled');
    els.builderOutboundSlot.innerHTML = `
      <div class="builder-slot-head">
        <span>✈ Chiều đi (SGN → ${escapeHtml(out.bangkokAirport)})</span>
        <button type="button" class="btn-link" data-clear-slot="outbound">Bỏ chọn</button>
      </div>
      <div class="builder-slot-main">${formatDateVi(out.date)} · ${escapeHtml(out.time || '—')} · ${formatVnd(out.priceVnd)}</div>
      <div class="builder-slot-sub">${escapeHtml(out.airlineName)} ${out.isDirect ? '· Bay thẳng' : `· ${out.transfers} dừng`}</div>
    `;
  } else {
    els.builderOutboundSlot.classList.remove('filled');
    els.builderOutboundSlot.innerHTML = `
      <div class="builder-slot-head"><span>✈ Chiều đi (SGN → BKK/DMK)</span></div>
      <div class="builder-slot-sub">Bấm <strong>Chọn làm chiều đi</strong> ở danh sách bên dưới.</div>
    `;
  }

  if (ret) {
    els.builderReturnSlot.classList.add('filled');
    els.builderReturnSlot.innerHTML = `
      <div class="builder-slot-head">
        <span>↩ Chiều về (${escapeHtml(ret.bangkokAirport)} → SGN)</span>
        <button type="button" class="btn-link" data-clear-slot="return">Bỏ chọn</button>
      </div>
      <div class="builder-slot-main">${formatDateVi(ret.date)} · ${escapeHtml(ret.time || '—')} · ${formatVnd(ret.priceVnd)}</div>
      <div class="builder-slot-sub">${escapeHtml(ret.airlineName)} ${ret.isDirect ? '· Bay thẳng' : `· ${ret.transfers} dừng`}</div>
    `;
  } else {
    els.builderReturnSlot.classList.remove('filled');
    els.builderReturnSlot.innerHTML = `
      <div class="builder-slot-head"><span>↩ Chiều về (BKK/DMK → SGN)</span></div>
      <div class="builder-slot-sub">
        ${
          out
            ? `<button type="button" class="btn-link" id="jumpToMatchingReturnBtn" style="padding:0;">→ Xem ngay vé chiều về 2–4 đêm</button>`
            : 'Chuyển sang tab Chiều về để chọn chuyến về.'
        }
      </div>
    `;
  }

  if (out && ret) {
    els.builderSummary.classList.remove('hidden');
    const nights = calcNights(out.date, ret.date);
    const total = out.priceVnd + ret.priceVnd;
    const schedule = matchWeekendSchedule(out.date, ret.date, nights);

    if (nights < 1) {
      els.builderSummary.classList.add('invalid');
      els.builderSummary.innerHTML = `
        <strong>Ngày về (${formatDateVi(ret.date)}) phải sau ngày đi (${formatDateVi(out.date)}).</strong>
        <span>Vui lòng chọn lại ngày về phù hợp.</span>
      `;
    } else {
      els.builderSummary.classList.remove('invalid');
      const label = schedule ? schedule.label : `${nights + 1}N${nights}Đ`;
      const isIdeal = out.isPreferredTime && ret.isPreferredTime;
      const mixedAirportNote =
        out.bangkokAirport !== ret.bangkokAirport
          ? ` · Đi ${out.bangkokAirport} / Về ${ret.bangkokAirport}`
          : ` · ${out.bangkokAirport}`;

      const outUrl = getAirlineBookingUrl(out.airlineCode, out.airlineName, out.links?.airline);
      const retUrl = getAirlineBookingUrl(ret.airlineCode, ret.airlineName, ret.links?.airline);
      const builderActionsHtml =
        out.airlineCode && ret.airlineCode && out.airlineCode !== ret.airlineCode
          ? `
            <a class="btn btn-primary" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
              <span class="btn-text">Đặt chiều đi · ${escapeHtml(out.airlineName)}</span>
              <span class="btn-arrow" aria-hidden="true">↗</span>
            </a>
            <a class="btn btn-primary" href="${escapeHtml(retUrl)}" target="_blank" rel="noopener noreferrer">
              <span class="btn-text">Đặt chiều về · ${escapeHtml(ret.airlineName)}</span>
              <span class="btn-arrow" aria-hidden="true">↗</span>
            </a>
          `
          : `
            <a class="btn btn-primary" href="${escapeHtml(outUrl)}" target="_blank" rel="noopener noreferrer">
              <span class="btn-text">Đặt tại ${escapeHtml(out.airlineName)}</span>
              <span class="btn-arrow" aria-hidden="true">↗</span>
            </a>
          `;

      els.builderSummary.innerHTML = `
        <div class="builder-summary-top">
          <div>
            <span class="builder-total-price">${formatVnd(total)}</span>
            <span style="font-size: 12px; color: var(--text-muted);">
              (${escapeHtml(label)}${mixedAirportNote}${isIdeal ? ' · Giờ đẹp' : ''})
            </span>
          </div>
          <span class="badge badge-mix">Tổng 2 chiều</span>
        </div>
        <div class="deal-actions">${builderActionsHtml}</div>
      `;
    }
  } else {
    els.builderSummary.classList.add('hidden');
  }
}

function hasAnyActiveFilter() {
  return (
    state.weekendSchedule !== 'all' ||
    state.maxPriceVnd > 0 ||
    state.airport !== 'ALL' ||
    state.idealTimeOnly ||
    state.directOnly ||
    state.airline !== 'ALL'
  );
}

function renderMonthGrid() {
  const isOneWay = state.ticketMode === 'oneway';
  const monthMatched = new Map();
  const monthAll = new Map();

  if (isOneWay) {
    const allLegs = state.snapshot?.oneWay?.[state.oneWayDirection] || [];
    for (const leg of allLegs) {
      if (!leg.month?.startsWith('2027-')) continue;
      const prev = monthAll.get(leg.month);
      if (!prev || leg.priceVnd < prev.price) {
        monthAll.set(leg.month, { price: leg.priceVnd, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }

    const filteredLegs = getFilteredOneWayLegs({ ignoreMonth: true });
    for (const leg of filteredLegs) {
      if (!leg.month?.startsWith('2027-')) continue;
      const prev = monthMatched.get(leg.month);
      if (!prev || leg.priceVnd < prev.price) {
        monthMatched.set(leg.month, { price: leg.priceVnd, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }
  } else {
    const modeDeals = (state.snapshot?.deals || []).filter((d) => {
      const dealType = d.dealType || 'roundtrip';
      if (state.ticketMode === 'roundtrip' && dealType !== 'roundtrip') return false;
      if (state.ticketMode === 'mixed_oneway' && dealType !== 'mixed_oneway') return false;
      return true;
    });

    for (const deal of modeDeals) {
      const price = getEffectivePrice(deal);
      const prev = monthAll.get(deal.month);
      if (!prev || price < prev.price) {
        monthAll.set(deal.month, { price, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }

    const dealsIgnoringMonth = getFilteredDeals({ ignoreMonth: true });
    for (const deal of dealsIgnoringMonth) {
      const price = getEffectivePrice(deal);
      const prev = monthMatched.get(deal.month);
      if (!prev || price < prev.price) {
        monthMatched.set(deal.month, { price, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }
  }

  const prices = Array.from(monthMatched.values()).map((v) => v.price);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;

  els.clearMonthBtn.classList.toggle('hidden', !state.selectedMonth && !hasAnyActiveFilter());

  const html = [];
  for (let m = 1; m <= 12; m++) {
    const monthKey = `2027-${String(m).padStart(2, '0')}`;
    const matched = monthMatched.get(monthKey);
    const unfiltered = monthAll.get(monthKey);
    const isActive = state.selectedMonth === monthKey;

    if (!unfiltered && !matched) {
      html.push(`
        <button type="button" class="month-tile unavailable" disabled>
          <span class="month-name">Tháng ${m}</span>
          <span class="month-price">—</span>
          <span class="month-note">Chưa mở bán</span>
        </button>
      `);
      continue;
    }

    if (!matched && unfiltered) {
      const note = state.maxPriceVnd > 0 ? `${unfiltered.count} vé · ngoài giá` : `${unfiltered.count} vé · khác lọc`;
      html.push(`
        <button type="button" class="month-tile tier-muted ${isActive ? 'active' : ''}" data-month="${monthKey}">
          <span class="month-name">Tháng ${m}</span>
          <span class="month-price">${formatShortVnd(unfiltered.price)}</span>
          <span class="month-note">${note}</span>
        </button>
      `);
      continue;
    }

    let tierClass = 'tier-mid';
    if (!isOneWay && state.maxPriceVnd > 0) {
      tierClass = 'tier-low';
    } else if (matched.price <= minPrice * 1.12) {
      tierClass = 'tier-low';
    } else if (maxPrice > minPrice && matched.price >= maxPrice * 0.9) {
      tierClass = 'tier-high';
    }

    html.push(`
      <button type="button" class="month-tile ${tierClass} ${isActive ? 'active' : ''}" data-month="${monthKey}">
        <span class="month-name">Tháng ${m}</span>
        <span class="month-price">${formatShortVnd(matched.price)}</span>
        <span class="month-note">${matched.count} ${isOneWay ? 'vé' : 'deal'}</span>
      </button>
    `);
  }

  els.monthGrid.innerHTML = html.join('');
}

function renderDeals(deals) {
  const monthLabel = state.selectedMonth
    ? `Tháng ${Number(state.selectedMonth.slice(5))}/2027`
    : 'Cả năm 2027';
  const modeTitle =
    state.ticketMode === 'mixed_oneway'
      ? 'Ghép 2 vé 1 chiều'
      : state.ticketMode === 'roundtrip'
        ? 'Khứ hồi cùng hãng'
        : state.weekendSchedule === 'all'
          ? 'Tất cả vé'
          : 'Top deal cuối tuần';
  const priceTag = state.maxPriceVnd > 0 ? ` · ≤ ${formatShortVnd(state.maxPriceVnd)}` : '';

  els.dealsHeading.textContent = `${modeTitle} · ${monthLabel}${priceTag}`;
  els.dealsCountBadge.textContent = `${deals.length} deal`;

  if (deals.length === 0) {
    els.dealsList.innerHTML = `
      <div class="empty-state">
        <p>Không tìm thấy cặp vé nào khớp bộ lọc hiện tại.</p>
        <button id="resetFiltersBtn" type="button" class="btn btn-sm btn-primary">
          Hiện tất cả vé${state.selectedMonth ? ` Tháng ${Number(state.selectedMonth.slice(5))}` : ''}
        </button>
      </div>
    `;
    document.getElementById('resetFiltersBtn')?.addEventListener('click', resetFilters);
    return;
  }

  const limited = deals.slice(0, 60);
  els.dealsList.innerHTML = limited
    .map((deal) => {
      const price = getEffectivePrice(deal);
      const isUnderMax = state.maxPriceVnd > 0 && price <= state.maxPriceVnd;
      const isMixed = deal.dealType === 'mixed_oneway' && deal.outboundLeg && deal.returnLeg;
      const outAirport = deal.destinationAirport;
      const retAirport = deal.returnAirport || deal.destinationAirport;
      const outAirlineName = isMixed ? deal.outboundLeg.airlineName : deal.airlineName;
      const retAirlineName = isMixed ? deal.returnLeg.airlineName : deal.airlineName;
      const schedule = getDealWeekendSchedule(deal);

      const scheduleBadge = schedule
        ? schedule.priority
          ? `<span class="badge badge-priority">★ ${escapeHtml(schedule.label)}</span>`
          : `<span class="badge">${escapeHtml(schedule.label)}</span>`
        : `<span class="badge">${escapeHtml(deal.tripLabel)}</span>`;

      const airportBadge = deal.isMixedAirport
        ? `<span class="badge badge-mix">${escapeHtml(outAirport)}/${escapeHtml(retAirport)}</span>`
        : `<span class="badge ${outAirport === 'DMK' ? 'badge-dmk' : 'badge-bkk'}">${escapeHtml(outAirport)}</span>`;

      const actionsHtml = buildBookingActionsHtml(deal, { variant: 'card' });

      return `
        <article class="deal-card ${isUnderMax ? 'under-target' : ''}">
          <div class="deal-head">
            <span class="deal-price">${formatVnd(price)}</span>
            <div class="deal-badges">
              ${scheduleBadge}
              ${airportBadge}
              ${isMixed ? '<span class="badge badge-mix">Ghép 1 chiều</span>' : ''}
              ${deal.isIdealTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
              ${deal.isDirect ? '<span class="badge">Bay thẳng</span>' : `<span class="badge">${deal.transfers + deal.returnTransfers} dừng</span>`}
            </div>
          </div>

          <div class="deal-legs ${isMixed ? 'has-leg-price' : ''}">
            ${renderFlightLegRow({
              tag: 'Đi',
              tagType: 'out',
              date: deal.departDate,
              airlineName: outAirlineName,
              time: deal.departTime,
              routeText: `SGN→${outAirport}`,
              isGoodTime: deal.isPreferredOutbound,
              legPriceVnd: isMixed ? deal.outboundLeg.priceVnd : null,
            })}
            ${renderFlightLegRow({
              tag: 'Về',
              tagType: 'ret',
              date: deal.returnDate,
              airlineName: retAirlineName,
              time: deal.returnTime,
              routeText: `${retAirport}→SGN`,
              isGoodTime: deal.isPreferredReturn,
              legPriceVnd: isMixed ? deal.returnLeg.priceVnd : null,
            })}
          </div>

          <div class="deal-actions">${actionsHtml}</div>
        </article>
      `;
    })
    .join('');
}

function renderOneWayList(legs) {
  const dirLabel =
    state.oneWayDirection === 'outbound'
      ? 'Vé 1 chiều đi (SGN → BKK/DMK)'
      : 'Vé 1 chiều về (BKK/DMK → SGN)';
  const monthLabel = state.selectedMonth
    ? `Tháng ${Number(state.selectedMonth.slice(5))}/2027`
    : 'Năm 2027';

  els.dealsHeading.textContent = `${dirLabel} · ${monthLabel}`;

  if (state.oneWayLoading && !state.oneWayLoaded) {
    els.dealsCountBadge.textContent = 'Đang tải...';
    els.dealsList.innerHTML = `
      <div class="empty-state">
        <p>Đang tải danh sách vé 1 chiều năm 2027...</p>
      </div>
    `;
    return;
  }

  els.dealsCountBadge.textContent = `${legs.length} vé`;

  if (legs.length === 0) {
    els.dealsList.innerHTML = `
      <div class="empty-state">
        <p>Không tìm thấy vé 1 chiều nào khớp bộ lọc hiện tại.</p>
        <button id="resetFiltersBtn" type="button" class="btn btn-sm btn-primary">
          Đặt lại bộ lọc
        </button>
      </div>
    `;
    document.getElementById('resetFiltersBtn')?.addEventListener('click', resetFilters);
    return;
  }

  const selectedId =
    state.oneWayDirection === 'outbound' ? state.selectedOutboundId : state.selectedReturnId;
  const selectedOut = getOneWayLegById('outbound', state.selectedOutboundId);

  els.dealsList.innerHTML = legs
    .slice(0, 60)
    .map((leg) => {
      const isSelected = leg.id === selectedId;
      const airportClass = leg.bangkokAirport === 'DMK' ? 'badge-dmk' : 'badge-bkk';
      const scheduleHint =
        state.oneWayDirection === 'return' && selectedOut
          ? (() => {
              const n = calcNights(selectedOut.date, leg.date);
              if (n <= 0) return '';
              const sch = matchWeekendSchedule(selectedOut.date, leg.date, n);
              const label = sch ? sch.label : `${n + 1}N${n}Đ`;
              return `<span class="badge badge-mix">Ghép ${escapeHtml(label)} · ${formatVnd(selectedOut.priceVnd + leg.priceVnd)}</span>`;
            })()
          : '';

      const airlineUrl = getAirlineBookingUrl(leg.airlineCode, leg.airlineName, leg.links?.airline);
      const isOutbound = leg.direction === 'outbound';

      return `
        <article class="deal-card ${isSelected ? 'selected-leg' : ''}">
          <div class="deal-head">
            <span class="deal-price">${formatVnd(leg.priceVnd)}</span>
            <div class="deal-badges">
              <span class="badge ${airportClass}">${escapeHtml(leg.bangkokAirport)}</span>
              ${leg.isPreferredTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
              ${leg.isDirect ? '<span class="badge">Bay thẳng</span>' : `<span class="badge">${leg.transfers} dừng</span>`}
              ${scheduleHint}
            </div>
          </div>

          <div class="deal-legs">
            ${renderFlightLegRow({
              tag: isOutbound ? 'Đi' : 'Về',
              tagType: isOutbound ? 'out' : 'ret',
              date: leg.date,
              airlineName: leg.airlineName,
              time: leg.time,
              routeText: `${leg.origin}→${leg.destination}`,
              isGoodTime: leg.isPreferredTime,
            })}
          </div>

          <div class="deal-actions">
            <button
              type="button"
              class="btn ${isSelected ? 'btn-ghost' : 'btn-primary'}"
              data-pick-leg="${escapeHtml(leg.id)}"
              data-pick-dir="${escapeHtml(leg.direction)}"
            >
              <span class="btn-text">${
                isSelected
                  ? '✓ Đang chọn (Bỏ chọn)'
                  : isOutbound
                    ? '+ Chọn làm chiều đi'
                    : '+ Chọn làm chiều về'
              }</span>
            </button>
            <a class="btn btn-ghost" href="${escapeHtml(airlineUrl)}" target="_blank" rel="noopener noreferrer">
              <span class="btn-text">Đặt tại ${escapeHtml(leg.airlineName)}</span>
              <span class="btn-arrow" aria-hidden="true">↗</span>
            </a>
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
  const values = points.map((p) => p.minIdealPriceVnd);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const w = 600;
  const h = 110;
  const padX = 14;
  const padY = 14;

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (w - padX * 2);
    const y = h - padY - ((p.minIdealPriceVnd - minVal) / span) * (h - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), point: p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const dots = coords
    .map(
      (c) =>
        `<circle cx="${c.x}" cy="${c.y}" r="4" fill="#0284c7"><title>${c.point.date}: ${formatVnd(
          c.point.minIdealPriceVnd
        )}</title></circle>`
    )
    .join('');

  els.historyChart.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ biến động giá đáy">
      <polyline fill="none" stroke="#0284c7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />
      ${dots}
    </svg>
    <div class="history-labels">
      <span>${escapeHtml(points[0].date)} (${formatVnd(points[0].minIdealPriceVnd)})</span>
      <span>Đáy: <strong>${formatVnd(minVal)}</strong></span>
      <span>${escapeHtml(points[points.length - 1].date)} (${formatVnd(points[points.length - 1].minIdealPriceVnd)})</span>
    </div>
  `;
}

function populateAirlines() {
  const map = new Map();
  for (const d of state.snapshot?.deals || []) {
    if (d.dealType === 'mixed_oneway') {
      if (d.outboundLeg?.airlineCode) map.set(d.outboundLeg.airlineCode, d.outboundLeg.airlineName);
      if (d.returnLeg?.airlineCode) map.set(d.returnLeg.airlineCode, d.returnLeg.airlineName);
    } else if (d.airlineCode) {
      map.set(d.airlineCode, d.airlineName);
    }
  }
  for (const leg of [...(state.snapshot?.oneWay?.outbound || []), ...(state.snapshot?.oneWay?.return || [])]) {
    if (leg.airlineCode) map.set(leg.airlineCode, leg.airlineName);
  }

  const sorted = Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  els.airlineSelect.innerHTML =
    '<option value="ALL">Tất cả hãng</option>' +
    sorted
      .map(([code, name]) => `<option value="${escapeHtml(code)}">${escapeHtml(name)} (${escapeHtml(code)})</option>`)
      .join('');
  els.airlineSelect.value = state.airline;
}

function formatZaloFallbackText(item) {
  const lines = [
    `✈️ Saleflight 2027 — Vé rẻ cuối tuần`,
    `🔥 ${item.title || item.reason || 'Thông báo săn vé'}`,
  ];

  const deals = Array.isArray(item.deals) ? item.deals : [];
  for (let idx = 0; idx < deals.length; idx++) {
    const deal = deals[idx];
    const outAirport = deal.destinationAirport || '';
    const retAirport = deal.returnAirport || outAirport;
    const depTime = deal.departTime ? ` · ${deal.departTime}` : '';
    const retTime = deal.returnTime ? ` · ${deal.returnTime}` : '';

    lines.push('');
    lines.push(`#${idx + 1} · ${formatVnd(deal.priceVnd)} · ${deal.airlineName || 'Hãng bay'}`);
    lines.push(`• Đi: ${formatDateVi(deal.departDate)}${depTime} (SGN → ${outAirport})`);
    lines.push(`• Về: ${formatDateVi(deal.returnDate)}${retTime} (${retAirport} → SGN)`);
  }

  return lines.join('\n').trim();
}

function getZaloSentNotifications() {
  const serverItems = Array.isArray(state.notificationsFeed?.items)
    ? state.notificationsFeed.items
    : [];

  return serverItems
    .filter((item) => item && (item.zaloStatus === 'sent' || item.webPushStatus === 'sent'))
    .map((item) => ({
      id: item.id,
      type: item.type || 'first_milestone',
      createdAt: item.createdAt,
      messageText: item.messageText || formatZaloFallbackText(item),
      unread: !state.readNotificationIds.has(item.id),
    }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

function renderNotificationBadges(items) {
  const unreadCount = items.filter((item) => item.unread).length;
  const label = unreadCount > 99 ? '99+' : String(unreadCount);

  els.notifyUnreadBadge.textContent = label;
  els.notifyUnreadBadge.classList.toggle('hidden', unreadCount === 0);
}

function syncNotifyModalVisibility() {
  const open = state.isNotifyModalOpen;
  els.notificationModal.classList.toggle('hidden', !open);
  els.notifyNavBtn.classList.toggle('active', open);
  els.notifyNavBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  document.body.style.overflow = open ? 'hidden' : '';
}

function openNotificationModal() {
  state.isNotifyModalOpen = true;
  syncNotifyModalVisibility();
  renderNotificationsCenter(getZaloSentNotifications());
}

function closeNotificationModal() {
  state.isNotifyModalOpen = false;
  syncNotifyModalVisibility();
}

function renderNotificationsCenter(items) {
  const unreadTotal = items.filter((i) => i.unread).length;
  els.markAllReadBtn.disabled = unreadTotal === 0;
  els.notifyCountBadge.textContent = `${items.length} tin`;

  if (items.length === 0) {
    els.notificationFeedList.innerHTML = `
      <div class="empty-state">
        <p>Chưa có tin nhắn nào được gửi từ Zalo Bot.</p>
      </div>
    `;
    return;
  }

  els.notificationFeedList.innerHTML = items
    .map(
      (item) => {
        const typeBadge =
          item.type === 'cron_update'
            ? '<span class="badge">🔄 Cập nhật giá</span>'
            : '<span class="badge badge-priority">🔥 Deal HOT</span>';
        return `
        <article class="notif-card ${item.unread ? 'is-unread' : ''}" data-notif-card="${escapeHtml(item.id)}">
          <div class="notif-head">
            <div class="notif-badges">
              ${item.unread ? '<span class="notif-unread-dot" title="Chưa đọc"></span>' : ''}
              <span class="badge badge-zalo">🤖 Zalo Bot</span>
              ${typeBadge}
            </div>
            <span class="notif-time">${escapeHtml(formatDateTimeVi(item.createdAt))}</span>
          </div>

          <pre class="notif-message-text">${escapeHtml(item.messageText)}</pre>

          <div class="notif-footer">
            <span class="notif-time">${item.unread ? 'Tin mới' : 'Đã xem'}</span>
            ${
              item.unread
                ? `<button type="button" class="btn-link" data-notif-read="${escapeHtml(item.id)}">✓ Đánh dấu đã đọc</button>`
                : ''
            }
          </div>
        </article>
      `;
      }
    )
    .join('');
}

function renderAll() {
  renderMeta();
  renderModeVisibility();
  renderMonthGrid();

  if (state.ticketMode === 'oneway') {
    renderOneWayBuilder();
    const filteredLegs = getFilteredOneWayLegs();
    renderOneWayList(filteredLegs);
  } else {
    const filtered = getFilteredDeals();
    renderHero(filtered);
    renderDeals(filtered);
  }

  renderHistory();

  const zaloNotifications = getZaloSentNotifications();
  renderNotificationBadges(zaloNotifications);
  syncNotifyModalVisibility();
  if (state.isNotifyModalOpen) {
    renderNotificationsCenter(zaloNotifications);
  }
}

function clearFiltersToAll() {
  state.weekendSchedule = 'all';
  state.maxPriceVnd = 0;
  state.airport = 'ALL';
  state.idealTimeOnly = false;
  state.directOnly = false;
  state.matchSelectedOutbound = false;
  state.airline = 'ALL';
}

function resetFilters() {
  clearFiltersToAll();
  state.sort = 'price';

  syncFilterControls();
  renderAll();
}

function syncFilterControls() {
  els.ticketModeFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.ticketMode);
  });
  els.oneWayDirectionFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.direction === state.oneWayDirection);
  });
  els.weekendScheduleFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.schedule === state.weekendSchedule);
  });
  els.maxPriceFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.maxPrice) === state.maxPriceVnd);
  });
  els.airportFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.airport === state.airport);
  });
  els.idealTimeToggle.checked = state.idealTimeOnly;
  els.directOnlyToggle.checked = state.directOnly;
  els.matchSelectedOutboundToggle.checked = state.matchSelectedOutbound;
  els.airlineSelect.value = state.airline;
  els.sortSelect.value = state.sort;
}

function isIosBrowserWithoutStandalone() {
  const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
  return isIos && !isStandalone;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll('-', '+').replaceAll('_', '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function setNotifyStatusHint(message) {
  state.webPushStatusMessage = message || '';
  if (!els.notifyStatusHint) return;
  els.notifyStatusHint.textContent = state.webPushStatusMessage;
  els.notifyStatusHint.classList.toggle('hidden', !state.webPushStatusMessage);
}

function hideToast() {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  if (!els.appToast) return;
  els.appToast.classList.add('hidden');
}

function showToast(message, { variant = 'info', durationMs = 4500 } = {}) {
  if (!els.appToast || !message) return;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  els.appToast.className = `app-toast toast-${variant}`;
  els.appToast.textContent = message;
  if (durationMs > 0) {
    state.toastTimer = setTimeout(() => {
      hideToast();
    }, durationMs);
  }
}

function formatCooldownCompact(seconds) {
  const sec = Math.max(1, Math.ceil(seconds));
  if (sec >= 60) {
    return `${Math.ceil(sec / 60)}p`;
  }
  return `${sec}s`;
}

function getSyncCooldownRemainingSec() {
  if (!state.syncNextAllowedAtMs) return 0;
  const diffMs = state.syncNextAllowedAtMs - Date.now();
  return diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
}

function stopSyncPolling() {
  if (state.syncPollTimer) {
    clearInterval(state.syncPollTimer);
    state.syncPollTimer = null;
  }
}

function stopCooldownTicker() {
  if (state.syncCooldownTimer) {
    clearInterval(state.syncCooldownTimer);
    state.syncCooldownTimer = null;
  }
}

function startCooldownTicker() {
  stopCooldownTicker();
  if (state.syncInProgress || getSyncCooldownRemainingSec() <= 0) return;

  state.syncCooldownTimer = setInterval(() => {
    const remaining = getSyncCooldownRemainingSec();
    if (remaining <= 0) {
      state.syncNextAllowedAtMs = 0;
      stopCooldownTicker();
    }
    updateSyncButtonUi();
  }, 1000);
}

function updateSyncButtonUi() {
  if (!els.syncFlightsBtn || !els.syncBtnLabel) return;

  if (!navigator.onLine) {
    els.syncFlightsBtn.disabled = true;
    els.syncFlightsBtn.classList.remove('is-syncing');
    els.syncBtnLabel.textContent = 'Ngoại tuyến';
    els.syncFlightsBtn.title = 'Không có kết nối mạng để đồng bộ vé mới nhất';
    return;
  }

  if (state.syncInProgress) {
    els.syncFlightsBtn.disabled = true;
    els.syncFlightsBtn.classList.add('is-syncing');
    els.syncBtnLabel.textContent = 'Đang đồng bộ...';
    els.syncFlightsBtn.title = 'Đang quét giá vé mới nhất (~1 phút)...';
    return;
  }

  els.syncFlightsBtn.classList.remove('is-syncing');

  const cooldownSec = getSyncCooldownRemainingSec();
  if (cooldownSec > 0) {
    els.syncFlightsBtn.disabled = true;
    els.syncBtnLabel.textContent = `Chờ ${formatCooldownCompact(cooldownSec)}`;
    els.syncFlightsBtn.title = `Vừa đồng bộ gần đây. Có thể đồng bộ lại sau ${formatCooldownCompact(
      cooldownSec
    )}.`;
    return;
  }

  els.syncFlightsBtn.disabled = false;
  els.syncBtnLabel.textContent = 'Đồng bộ';
  els.syncFlightsBtn.title = 'Quét và đồng bộ giá vé mới nhất ngay lập tức';
}

function applyCooldownFromPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  const nextMs = payload.nextAllowedAt ? Date.parse(payload.nextAllowedAt) : NaN;
  if (Number.isFinite(nextMs) && nextMs > Date.now()) {
    state.syncNextAllowedAtMs = nextMs;
    startCooldownTicker();
    return;
  }
  const remSec = Number(payload.cooldownRemainingSec);
  if (Number.isFinite(remSec) && remSec > 0) {
    state.syncNextAllowedAtMs = Date.now() + remSec * 1000;
    startCooldownTicker();
  }
}

async function pollManualSyncOnce() {
  if (!state.syncInProgress) {
    stopSyncPolling();
    return;
  }

  const elapsedMs = Date.now() - state.syncStartedAtMs;
  if (elapsedMs > SYNC_MAX_WAIT_MS) {
    stopSyncPolling();
    state.syncInProgress = false;
    updateSyncButtonUi();
    startCooldownTicker();
    showToast('Đồng bộ đang chạy nền lâu hơn dự kiến. Bạn có thể tải lại sau ít phút.', {
      variant: 'warn',
      durationMs: 6000,
    });
    return;
  }

  const [apiRes, metaData] = await Promise.all([
    fetchJsonOrNull(`${SYNC_FLIGHTS_API}?t=${Date.now()}`),
    USE_FIREBASE_RTDB ? fetchJsonOrNull(buildRtdbNodeUrl('meta', true)) : Promise.resolve(null),
  ]);

  const latestMetaUpdatedAt = metaData?.updatedAt || apiRes?.lastUpdatedAt || null;
  const latestMetaMs = latestMetaUpdatedAt ? Date.parse(latestMetaUpdatedAt) : NaN;
  const hasNewerSnapshot =
    Boolean(latestMetaUpdatedAt) &&
    latestMetaUpdatedAt !== state.syncBaselineUpdatedAt &&
    (!Number.isFinite(latestMetaMs) || latestMetaMs >= state.syncStartedAtMs - 15000);

  if (hasNewerSnapshot) {
    stopSyncPolling();
    state.syncInProgress = false;
    applyCooldownFromPayload(apiRes);
    await loadData(true);
    updateSyncButtonUi();
    startCooldownTicker();
    showToast('✅ Đã đồng bộ vé mới nhất thành công!', { variant: 'success', durationMs: 5500 });
    return;
  }

  if (apiRes && !apiRes.inProgress) {
    if (apiRes.status === 'failed') {
      stopSyncPolling();
      state.syncInProgress = false;
      applyCooldownFromPayload(apiRes);
      updateSyncButtonUi();
      startCooldownTicker();
      showToast(`Không thể đồng bộ vé: ${apiRes.lastError || 'Workflow gặp lỗi.'}`, {
        variant: 'error',
        durationMs: 6500,
      });
      return;
    }

    if (apiRes.status === 'completed' && elapsedMs > 20000) {
      stopSyncPolling();
      state.syncInProgress = false;
      applyCooldownFromPayload(apiRes);
      await loadData(true);
      updateSyncButtonUi();
      startCooldownTicker();
      showToast('✅ Đã đồng bộ vé mới nhất thành công!', { variant: 'success', durationMs: 5500 });
    }
  }
}

function startSyncPolling({ baselineUpdatedAt, triggeredAtMs } = {}) {
  stopSyncPolling();
  stopCooldownTicker();
  state.syncInProgress = true;
  state.syncBaselineUpdatedAt = baselineUpdatedAt ?? state.snapshot?.updatedAt ?? null;
  state.syncStartedAtMs = triggeredAtMs || Date.now();
  updateSyncButtonUi();

  state.syncPollTimer = setInterval(() => {
    pollManualSyncOnce().catch(() => {});
  }, SYNC_POLL_INTERVAL_MS);
}

async function initSyncState() {
  try {
    const res = await fetch(SYNC_FLIGHTS_API, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      state.syncConfigured = Boolean(data?.configured);
      if (data?.inProgress) {
        const triggeredMs = data.lastTriggeredAt ? Date.parse(data.lastTriggeredAt) : Date.now();
        startSyncPolling({
          baselineUpdatedAt: state.snapshot?.updatedAt || data.lastUpdatedAt || null,
          triggeredAtMs: Number.isFinite(triggeredMs) ? triggeredMs : Date.now(),
        });
      } else {
        applyCooldownFromPayload(data);
      }
    } else {
      state.syncConfigured = false;
    }
  } catch {
    state.syncConfigured = false;
  } finally {
    state.syncInitialized = true;
    updateSyncButtonUi();
  }
}

async function handleManualSyncClick() {
  if (!navigator.onLine) {
    showToast('Đang mất kết nối mạng, không thể đồng bộ vé mới nhất.', { variant: 'warn' });
    return;
  }
  if (state.syncInProgress) return;

  const baselineUpdatedAt = state.snapshot?.updatedAt || null;
  state.syncInProgress = true;
  updateSyncButtonUi();

  try {
    const res = await fetch(SYNC_FLIGHTS_API, { method: 'POST' });
    const data = await res.json().catch(() => null);

    if (res.status === 202 && data?.ok) {
      applyCooldownFromPayload(data);
      showToast('🔄 Đang đồng bộ vé mới nhất (~1 phút), bảng giá sẽ tự cập nhật khi xong...', {
        variant: 'info',
        durationMs: 6000,
      });
      startSyncPolling({
        baselineUpdatedAt: data.previousUpdatedAt || baselineUpdatedAt,
        triggeredAtMs: Date.now(),
      });
      return;
    }

    if (res.status === 409 && data?.inProgress) {
      showToast('🔄 Hệ thống đang đồng bộ vé, đang theo dõi để tự cập nhật bảng giá...', {
        variant: 'info',
        durationMs: 5000,
      });
      startSyncPolling({
        baselineUpdatedAt: data.lastUpdatedAt || baselineUpdatedAt,
        triggeredAtMs: Date.now(),
      });
      return;
    }

    state.syncInProgress = false;

    if (res.status === 429) {
      applyCooldownFromPayload(data);
      updateSyncButtonUi();
      showToast(data?.message || 'Vừa đồng bộ gần đây, vui lòng đợi thêm ít phút.', {
        variant: 'warn',
        durationMs: 5000,
      });
      return;
    }

    if (res.status === 503 || res.status === 404) {
      updateSyncButtonUi();
      const fallbackMsg = IS_LOCAL_DEV
        ? 'Môi trường local dev không chạy Vercel API. Hãy chạy `npm run fetch` trong terminal để quét vé.'
        : data?.error || 'Chưa cấu hình GITHUB_TOKEN / GITHUB_REPO trên Vercel.';
      showToast(fallbackMsg, { variant: 'warn', durationMs: 6500 });
      return;
    }

    updateSyncButtonUi();
    showToast(data?.error || data?.message || `Đồng bộ thất bại (HTTP ${res.status}).`, {
      variant: 'error',
      durationMs: 6000,
    });
  } catch (err) {
    state.syncInProgress = false;
    updateSyncButtonUi();
    showToast(`Không thể kết nối máy chủ đồng bộ: ${err.message}`, {
      variant: 'error',
      durationMs: 6000,
    });
  }
}

async function syncPushSubscriptionToServer(subscription) {
  const res = await fetch(PUSH_SUBSCRIBE_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

async function removePushSubscriptionFromServer(endpoint) {
  await fetch(PUSH_SUBSCRIBE_API, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  }).catch(() => {});
}

async function initWebPushState() {
  try {
    const res = await fetch(PUSH_SUBSCRIBE_API, { cache: 'no-store' });
    if (res.ok) {
      const cfg = await res.json();
      state.webPushServerConfigured = Boolean(cfg?.configured && cfg?.publicKey);
      state.vapidPublicKey = cfg?.publicKey || null;
    }
  } catch {
    // Local dev server không có Vercel API route /api/push-subscribe
  }

  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = state.swRegistration || (await navigator.serviceWorker.ready);
      state.swRegistration = reg;
      const existingSub = await reg.pushManager.getSubscription();
      if (existingSub && Notification.permission === 'granted') {
        state.webPushSubscribed = true;
        state.browserNotifyEnabled = true;
        localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, '1');
        if (state.webPushServerConfigured) {
          syncPushSubscriptionToServer(existingSub).catch(() => {});
        }
      } else {
        state.webPushSubscribed = false;
      }
    } catch {
      state.webPushSubscribed = false;
    }
  }

  state.webPushInitialized = true;
  updateNotifyUi();
  if (state.snapshot) {
    checkAndTriggerBrowserAlert();
  }
}

function updateNotifyUi() {
  if (isIosBrowserWithoutStandalone()) {
    els.enableNotifyBtn.textContent = '📲 Cần cài PWA ra Màn hình chính';
    els.enableNotifyBtn.disabled = true;
    els.enableNotifyBtn.classList.remove('btn-primary');
    els.enableNotifyBtn.classList.add('btn-ghost');
    els.testNotifyBtn?.classList.add('hidden');
    setNotifyStatusHint(
      'Trên iPhone/iPad: bấm biểu tượng Chia sẻ → "Thêm vào Màn hình chính", rồi mở app từ màn hình chính để bật thông báo đẩy.'
    );
    return;
  }

  if (!('Notification' in window)) {
    els.enableNotifyBtn.textContent = '🔕 Trình duyệt không hỗ trợ thông báo';
    els.enableNotifyBtn.disabled = true;
    els.testNotifyBtn?.classList.add('hidden');
    return;
  }

  els.enableNotifyBtn.disabled = state.webPushBusy;
  const granted = Notification.permission === 'granted';
  const denied = Notification.permission === 'denied';
  const pushActive = granted && state.webPushSubscribed;
  const localActive = granted && state.browserNotifyEnabled;

  if (denied) {
    els.enableNotifyBtn.textContent = '🔕 Đã chặn quyền thông báo';
    els.enableNotifyBtn.classList.remove('btn-primary');
    els.enableNotifyBtn.classList.add('btn-ghost');
    els.testNotifyBtn?.classList.add('hidden');
    setNotifyStatusHint('Hãy mở Cài đặt trình duyệt/điện thoại và cho phép thông báo cho Saleflight.');
    return;
  }

  if (state.webPushBusy) {
    els.enableNotifyBtn.textContent = '⏳ Đang cập nhật...';
    return;
  }

  if (pushActive) {
    els.enableNotifyBtn.textContent = '🔔 Đang bật thông báo đẩy';
    els.enableNotifyBtn.classList.add('btn-primary');
    els.enableNotifyBtn.classList.remove('btn-ghost');
    setNotifyStatusHint('Điện thoại sẽ nhận thông báo ngay cả khi đóng app sau mỗi lần cron job cập nhật.');
    if (els.testNotifyBtn) {
      els.testNotifyBtn.classList.toggle('hidden', !TEST_NOTIFY_ENABLED);
    }
  } else if (localActive) {
    els.enableNotifyBtn.textContent = state.webPushServerConfigured
      ? '🔔 Bật thông báo đẩy (chạy nền)'
      : '🔔 Đang bật thông báo khi mở app';
    els.enableNotifyBtn.classList.toggle('btn-primary', !state.webPushServerConfigured);
    els.enableNotifyBtn.classList.toggle('btn-ghost', state.webPushServerConfigured);
    setNotifyStatusHint(
      state.webPushServerConfigured
        ? 'Bấm lại nút trên để đăng ký nhận thông báo đẩy kể cả khi đóng app.'
        : 'Server chưa cấu hình VAPID Web Push nên tạm dùng thông báo khi mở app.'
    );
    if (els.testNotifyBtn) {
      els.testNotifyBtn.classList.toggle('hidden', !TEST_NOTIFY_ENABLED);
    }
  } else {
    els.enableNotifyBtn.textContent = '🔔 Bật thông báo đẩy';
    els.enableNotifyBtn.classList.remove('btn-primary');
    els.enableNotifyBtn.classList.add('btn-ghost');
    els.testNotifyBtn?.classList.add('hidden');
    if (!state.webPushStatusMessage) {
      setNotifyStatusHint(
        state.webPushServerConfigured
          ? 'Bật để điện thoại nhận thông báo ngay khi cron job cập nhật giá mới nhất.'
          : ''
      );
    }
  }
}

async function showBrowserNotification(title, body, url = '/') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const opts = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'saleflight-best-deal',
    renotify: true,
    data: { url },
  };

  try {
    const reg = state.swRegistration || (await navigator.serviceWorker?.getRegistration());
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, opts);
      return;
    }
  } catch {
    // Fallback sang Notification API trực tiếp
  }

  new Notification(title, opts);
}

async function checkAndTriggerBrowserAlert({ isTest = false } = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!isTest && !state.browserNotifyEnabled) return;
  // Khi đã bật Web Push thật, thiết bị đã nhận thông báo từ server nên không bắn lặp lại khi mở app
  if (!isTest && state.webPushSubscribed) return;

  if (!isTest) {
    const latestNotif = getZaloSentNotifications()[0];
    if (latestNotif) {
      const lastNotifId = localStorage.getItem(STORAGE_KEY_LAST_ALERTED_NOTIF_ID);
      if (lastNotifId === latestNotif.id) return;

      const title =
        latestNotif.type === 'cron_update'
          ? '🔄 Saleflight — Đã cập nhật giá mới nhất'
          : '🔥 Saleflight — Có thông báo vé rẻ mới!';
      const body = String(latestNotif.messageText || '')
        .split('\n')
        .slice(1, 4)
        .join('\n')
        .trim();

      await showBrowserNotification(title, body || 'Mở app để kiểm tra giá mới nhất.', '/?openNotifications=1');
      localStorage.setItem(STORAGE_KEY_LAST_ALERTED_NOTIF_ID, latestNotif.id);
      return;
    }
  }

  const weekendDeals = (state.snapshot?.deals || []).filter((d) =>
    Boolean(getDealWeekendSchedule(d))
  );
  if (weekendDeals.length === 0) return;

  const idealDirect = weekendDeals.filter((d) => d.isIdealTime && d.isDirect);
  const pool = idealDirect.length > 0 ? idealDirect : weekendDeals;
  pool.sort((a, b) => {
    const priA = getDealWeekendSchedule(a)?.priority ? 1 : 0;
    const priB = getDealWeekendSchedule(b)?.priority ? 1 : 0;
    if (priA !== priB) return priB - priA;
    return getEffectivePrice(a) - getEffectivePrice(b);
  });

  const best = pool[0];
  if (!best) return;

  const price = getEffectivePrice(best);
  const outAirport = best.destinationAirport;
  const retAirport = best.returnAirport || best.destinationAirport;
  const dealKey = `${best.id}@${price}`;

  let lastAlerted = null;
  try {
    lastAlerted = JSON.parse(localStorage.getItem(STORAGE_KEY_LAST_ALERTED) || 'null');
  } catch {
    lastAlerted = null;
  }

  const isRecordLow = !lastAlerted || price <= lastAlerted.price - 50000;
  if (!isTest && !isRecordLow) return;

  const title = isTest
    ? `✈ [Thử nghiệm] Vé cuối tuần rẻ nhất: ${formatVnd(price)}`
    : `🔥 Vé cuối tuần SGN-BKK rẻ nhất: ${formatVnd(price)}!`;
  const body =
    `${best.airlineName}\n` +
    `Đi: ${formatDateVi(best.departDate)} ${best.departTime || ''} (SGN→${outAirport})\n` +
    `Về: ${formatDateVi(best.returnDate)} ${best.returnTime || ''} (${retAirport}→SGN)`;

  await showBrowserNotification(title, body, '/?openNotifications=1');

  if (!isTest) {
    localStorage.setItem(
      STORAGE_KEY_LAST_ALERTED,
      JSON.stringify({ key: dealKey, price, at: new Date().toISOString() })
    );
  }
}

async function ensureOneWayLoaded(forceNetwork = false) {
  if (!USE_FIREBASE_RTDB || !state.snapshot) return;
  if (state.oneWayLoading) return;
  if (state.oneWayLoaded && !forceNetwork) return;

  state.oneWayLoading = true;
  if (state.ticketMode === 'oneway') {
    renderAll();
  }

  try {
    const res = await fetch(buildRtdbNodeUrl('oneWay', forceNetwork));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.snapshot.oneWay = {
      outbound: Array.isArray(data?.outbound) ? data.outbound : [],
      return: Array.isArray(data?.return) ? data.return : [],
    };
    state.oneWayLoaded = true;
    populateAirlines();
  } catch (err) {
    console.warn('Không tải được danh sách vé 1 chiều từ Firebase:', err);
  } finally {
    state.oneWayLoading = false;
    if (state.ticketMode === 'oneway') {
      renderAll();
    }
  }
}

async function fetchJsonOrNull(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function loadData(forceNetwork = false) {
  try {
    if (USE_FIREBASE_RTDB) {
      const [metaRes, dealsRes, historyData, notificationsData] = await Promise.all([
        fetch(buildRtdbNodeUrl('meta', forceNetwork)),
        fetch(buildRtdbNodeUrl('deals', forceNetwork)),
        fetchJsonOrNull(buildRtdbNodeUrl('history', forceNetwork)),
        fetchJsonOrNull(buildRtdbNodeUrl('notifications', forceNetwork)),
      ]);

      if (!metaRes.ok) throw new Error(`Firebase meta HTTP ${metaRes.status}`);
      if (!dealsRes.ok) throw new Error(`Firebase deals HTTP ${dealsRes.status}`);

      const meta = await metaRes.json();
      const deals = await dealsRes.json();
      if (!meta || typeof meta !== 'object') {
        throw new Error('Firebase RTDB chưa có dữ liệu (node meta trống).');
      }

      const prevOneWay = state.oneWayLoaded && !forceNetwork ? state.snapshot?.oneWay : null;
      state.snapshot = {
        ...meta,
        deals: Array.isArray(deals) ? deals : [],
        oneWay: prevOneWay || { outbound: [], return: [] },
      };
      if (!prevOneWay) {
        state.oneWayLoaded = false;
      }
      state.history = historyData && typeof historyData === 'object' ? historyData : null;
      state.notificationsFeed =
        notificationsData && typeof notificationsData === 'object' ? notificationsData : null;
    } else {
      const suffix = forceNetwork ? `?t=${Date.now()}` : '';
      const [flightsRes, historyRes, notificationsRes] = await Promise.all([
        fetch(`${DATA_URL}${suffix}`),
        fetch(`${HISTORY_URL}${suffix}`).catch(() => null),
        fetch(`${NOTIFICATIONS_URL}${suffix}`).catch(() => null),
      ]);
      if (!flightsRes.ok) throw new Error(`HTTP ${flightsRes.status}`);
      state.snapshot = await flightsRes.json();
      state.oneWayLoaded = true;
      state.history = historyRes && historyRes.ok ? await historyRes.json() : null;
      state.notificationsFeed =
        notificationsRes && notificationsRes.ok ? await notificationsRes.json() : null;
    }

    populateAirlines();
    renderAll();
    if (state.ticketMode === 'oneway' && USE_FIREBASE_RTDB && !state.oneWayLoaded) {
      ensureOneWayLoaded(forceNetwork);
    }
    if (state.webPushInitialized) {
      checkAndTriggerBrowserAlert();
    }
  } catch (err) {
    els.heroSection.innerHTML = `
      <div class="hero-top"><span class="hero-kicker">Không tải được dữ liệu</span></div>
      <p style="margin: 6px 0 0; font-size: 13px;">Kiểm tra kết nối mạng hoặc thử tải lại trang. (${escapeHtml(err.message)})</p>
    `;
  }
}

function bindEvents() {
  els.notifyNavBtn.addEventListener('click', () => {
    if (state.isNotifyModalOpen) {
      closeNotificationModal();
    } else {
      openNotificationModal();
    }
  });

  els.syncFlightsBtn?.addEventListener('click', () => {
    handleManualSyncClick();
  });

  els.appToast?.addEventListener('click', () => {
    hideToast();
  });

  els.closeNotifyModalBtn.addEventListener('click', () => {
    closeNotificationModal();
  });

  els.notificationModal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-notify-modal]')) {
      closeNotificationModal();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.isNotifyModalOpen) {
      closeNotificationModal();
    }
  });

  els.ticketModeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-mode]');
    if (!btn) return;
    state.ticketMode = btn.dataset.mode;
    syncFilterControls();
    renderAll();
    if (state.ticketMode === 'oneway' && USE_FIREBASE_RTDB && !state.oneWayLoaded) {
      ensureOneWayLoaded(false);
    }
  });

  els.markAllReadBtn.addEventListener('click', () => {
    const items = getZaloSentNotifications();
    for (const item of items) {
      state.readNotificationIds.add(item.id);
    }
    saveReadNotificationIds(state.readNotificationIds);
    renderAll();
  });

  els.notificationFeedList.addEventListener('click', (e) => {
    const readTrigger = e.target.closest('[data-notif-read]');
    if (readTrigger) {
      const id = readTrigger.dataset.notifRead;
      if (id && !state.readNotificationIds.has(id)) {
        state.readNotificationIds.add(id);
        saveReadNotificationIds(state.readNotificationIds);
        renderAll();
      }
      return;
    }

    const card = e.target.closest('[data-notif-card]');
    if (card && !e.target.closest('a, button')) {
      const id = card.dataset.notifCard;
      if (id && !state.readNotificationIds.has(id)) {
        state.readNotificationIds.add(id);
        saveReadNotificationIds(state.readNotificationIds);
        renderAll();
      }
    }
  });

  els.oneWayDirectionFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-direction]');
    if (!btn) return;
    state.oneWayDirection = btn.dataset.direction;
    syncFilterControls();
    renderAll();
  });

  els.matchSelectedOutboundToggle.addEventListener('change', (e) => {
    state.matchSelectedOutbound = e.target.checked;
    renderAll();
  });

  els.clearBuilderBtn.addEventListener('click', () => {
    state.selectedOutboundId = null;
    state.selectedReturnId = null;
    renderAll();
  });

  els.oneWayBuilder.addEventListener('click', (e) => {
    const clearBtn = e.target.closest('[data-clear-slot]');
    if (clearBtn) {
      if (clearBtn.dataset.clearSlot === 'outbound') state.selectedOutboundId = null;
      if (clearBtn.dataset.clearSlot === 'return') state.selectedReturnId = null;
      renderAll();
      return;
    }

    if (e.target.closest('#jumpToMatchingReturnBtn')) {
      state.oneWayDirection = 'return';
      state.matchSelectedOutbound = true;
      state.selectedMonth = null;
      syncFilterControls();
      renderAll();
    }
  });

  els.dealsList.addEventListener('click', (e) => {
    const pickBtn = e.target.closest('[data-pick-leg]');
    if (!pickBtn) return;
    const legId = pickBtn.dataset.pickLeg;
    const dir = pickBtn.dataset.pickDir;

    if (dir === 'outbound') {
      state.selectedOutboundId = state.selectedOutboundId === legId ? null : legId;
    } else {
      state.selectedReturnId = state.selectedReturnId === legId ? null : legId;
    }
    renderAll();
  });

  els.enableNotifyBtn.addEventListener('click', async () => {
    if (!('Notification' in window) || state.webPushBusy || isIosBrowserWithoutStandalone()) return;

    state.webPushBusy = true;
    setNotifyStatusHint('');
    updateNotifyUi();

    try {
      const canUseWebPush =
        state.webPushServerConfigured &&
        Boolean(state.vapidPublicKey) &&
        'serviceWorker' in navigator &&
        'PushManager' in window;

      // Trường hợp đang bật -> tắt thông báo (hủy đăng ký Web Push nếu có)
      const isTurningOff =
        Notification.permission === 'granted' &&
        (state.webPushSubscribed || (!canUseWebPush && state.browserNotifyEnabled));

      if (isTurningOff) {
        if ('serviceWorker' in navigator && 'PushManager' in window) {
          const reg = state.swRegistration || (await navigator.serviceWorker.ready);
          const existingSub = await reg.pushManager.getSubscription();
          if (existingSub) {
            await removePushSubscriptionFromServer(existingSub.endpoint);
            await existingSub.unsubscribe().catch(() => {});
          }
        }
        state.webPushSubscribed = false;
        state.browserNotifyEnabled = false;
        localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, '0');
        setNotifyStatusHint('Đã tắt thông báo đẩy trên thiết bị này.');
        return;
      }

      // Trường hợp bật -> xin quyền Notification
      const permission =
        Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        return;
      }

      state.browserNotifyEnabled = true;
      localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, '1');

      if (canUseWebPush) {
        const reg = state.swRegistration || (await navigator.serviceWorker.ready);
        state.swRegistration = reg;

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(state.vapidPublicKey),
          });
        }

        await syncPushSubscriptionToServer(sub);
        state.webPushSubscribed = true;
        await showBrowserNotification(
          '✅ Đã bật thông báo đẩy Saleflight',
          'Điện thoại sẽ tự nhận thông báo mỗi khi cron job cập nhật giá mới nhất.',
          '/?openNotifications=1'
        );
      } else {
        checkAndTriggerBrowserAlert({ isTest: false });
      }
    } catch (err) {
      setNotifyStatusHint(`Không thể bật thông báo đẩy: ${err.message}`);
    } finally {
      state.webPushBusy = false;
      updateNotifyUi();
    }
  });

  els.testNotifyBtn?.addEventListener('click', () => {
    if (!TEST_NOTIFY_ENABLED) return;
    checkAndTriggerBrowserAlert({ isTest: true });
  });

  els.monthGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.month-tile[data-month]');
    if (!btn) return;
    const month = btn.dataset.month;
    state.selectedMonth = state.selectedMonth === month ? null : month;
    // Khi chọn xem 1 tháng (hoặc bỏ chọn để xem cả 12 tháng), mở bộ lọc về Tất cả để hiện toàn bộ vé
    clearFiltersToAll();
    syncFilterControls();
    renderAll();
  });

  els.clearMonthBtn.addEventListener('click', () => {
    state.selectedMonth = null;
    clearFiltersToAll();
    syncFilterControls();
    renderAll();
  });

  els.weekendScheduleFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-schedule]');
    if (!btn) return;
    state.weekendSchedule = btn.dataset.schedule;
    syncFilterControls();
    renderAll();
  });

  els.maxPriceFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-max-price]');
    if (!btn) return;
    state.maxPriceVnd = Number(btn.dataset.maxPrice) || 0;
    syncFilterControls();
    renderAll();
  });

  els.airportFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-airport]');
    if (!btn) return;
    state.airport = btn.dataset.airport;
    syncFilterControls();
    renderAll();
  });

  els.idealTimeToggle.addEventListener('change', (e) => {
    state.idealTimeOnly = e.target.checked;
    renderAll();
  });

  els.directOnlyToggle.addEventListener('change', (e) => {
    state.directOnly = e.target.checked;
    renderAll();
  });

  els.airlineSelect.addEventListener('change', (e) => {
    state.airline = e.target.value;
    renderAll();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderAll();
  });

  window.addEventListener('online', () => {
    els.offlineBadge.classList.add('hidden');
    updateSyncButtonUi();
  });
  window.addEventListener('offline', () => {
    els.offlineBadge.classList.remove('hidden');
    updateSyncButtonUi();
  });
  if (!navigator.onLine) {
    els.offlineBadge.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    els.installBtn.classList.remove('hidden');
  });

  els.installBtn.addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    els.installBtn.classList.add('hidden');
  });
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    state.swRegistration = await navigator.serviceWorker.register('./sw.js');
  } catch (err) {
    console.warn('Service Worker registration failed:', err);
  }
}

bindEvents();
syncFilterControls();
updateNotifyUi();
updateSyncButtonUi();
registerServiceWorker().finally(() => {
  initWebPushState();
});
loadData().finally(() => {
  initSyncState();
});
