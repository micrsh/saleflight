import { FIREBASE_DATABASE_URL, FIREBASE_ROOT_PATH } from './data-config.js';

const DATA_URL = './data/flights.json';
const HISTORY_URL = './data/history.json';
const NOTIFICATIONS_URL = './data/notifications.json';
const STORAGE_KEY_TARGET = 'saleflight_target_price_vnd';
const STORAGE_KEY_NOTIFY_ENABLED = 'saleflight_browser_notify';
const STORAGE_KEY_LAST_ALERTED = 'saleflight_last_alerted_best';
const STORAGE_KEY_READ_NOTIFS = 'saleflight_read_notifications_v1';
const STORAGE_KEY_DEV_TEST_NOTIFY = 'saleflight_dev_test_notify';

const NORMALIZED_RTDB_URL = String(FIREBASE_DATABASE_URL || '').trim().replace(/\/+$/, '');
const NORMALIZED_RTDB_ROOT =
  String(FIREBASE_ROOT_PATH || 'saleflight').trim().replace(/^\/+|\/+$/g, '') || 'saleflight';
const USE_FIREBASE_RTDB = Boolean(NORMALIZED_RTDB_URL);

function buildRtdbNodeUrl(nodePath, forceNetwork = false) {
  const cleanNode = String(nodePath || '').trim().replace(/^\/+|\/+$/g, '');
  const suffix = forceNetwork ? `?t=${Date.now()}` : '';
  return `${NORMALIZED_RTDB_URL}/${NORMALIZED_RTDB_ROOT}/${cleanNode}.json${suffix}`;
}

// Chỉ cho phép bật nút "Gửi thử trên PWA" khi chạy ở môi trường local/dev
const IS_LOCAL_DEV = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
const DEV_FLAGS = {
  // Đổi thành true (hoặc mở ?devNotifyTest=1 trên localhost) để bật nút gửi thử khi dev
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
  notifyFilter: 'all', // 'all' | 'unread' | 'zalo' | 'target'
  readNotificationIds: loadReadNotificationIds(),
  oneWayDirection: 'outbound', // 'outbound' | 'return'
  matchSelectedOutbound: true,
  selectedOutboundId: null,
  selectedReturnId: null,
  selectedMonth: null,
  duration: '2-3', // '2-3' | '2' | '3' | 'all'
  airport: 'ALL', // 'ALL' | 'DMK' | 'BKK'
  idealTimeOnly: true,
  directOnly: true,
  underTargetOnly: false,
  airline: 'ALL',
  sort: 'price',
  targetPriceVnd: Number(localStorage.getItem(STORAGE_KEY_TARGET)) || 2500000,
  browserNotifyEnabled: localStorage.getItem(STORAGE_KEY_NOTIFY_ENABLED) === '1',
  swRegistration: null,
  deferredPrompt: null,
};

const els = {
  offlineBadge: document.getElementById('offlineBadge'),
  notifyNavBtn: document.getElementById('notifyNavBtn'),
  notifyUnreadBadge: document.getElementById('notifyUnreadBadge'),
  installBtn: document.getElementById('installBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  demoBanner: document.getElementById('demoBanner'),
  lastUpdatedText: document.getElementById('lastUpdatedText'),
  dataCoverageText: document.getElementById('dataCoverageText'),
  ticketModeFilters: document.getElementById('ticketModeFilters'),
  notificationModal: document.getElementById('notificationModal'),
  closeNotifyModalBtn: document.getElementById('closeNotifyModalBtn'),
  markAllReadBtn: document.getElementById('markAllReadBtn'),
  zaloStatusBox: document.getElementById('zaloStatusBox'),
  notifyTargetDisplay: document.getElementById('notifyTargetDisplay'),
  notifyTargetRange: document.getElementById('notifyTargetRange'),
  notifyTargetMatch: document.getElementById('notifyTargetMatch'),
  notifyCountBadge: document.getElementById('notifyCountBadge'),
  notifyFilterPills: document.getElementById('notifyFilterPills'),
  notificationFeedList: document.getElementById('notificationFeedList'),
  heroSection: document.getElementById('heroSection'),
  oneWayBuilder: document.getElementById('oneWayBuilder'),
  clearBuilderBtn: document.getElementById('clearBuilderBtn'),
  builderOutboundSlot: document.getElementById('builderOutboundSlot'),
  builderReturnSlot: document.getElementById('builderReturnSlot'),
  builderSummary: document.getElementById('builderSummary'),
  targetPanel: document.getElementById('targetPanel'),
  targetPriceSub: document.getElementById('targetPriceSub'),
  targetPriceDisplay: document.getElementById('targetPriceDisplay'),
  targetPriceRange: document.getElementById('targetPriceRange'),
  targetMatchSummary: document.getElementById('targetMatchSummary'),
  enableNotifyBtn: document.getElementById('enableNotifyBtn'),
  testNotifyBtn: document.getElementById('testNotifyBtn'),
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
  durationGroup: document.getElementById('durationGroup'),
  durationFilters: document.getElementById('durationFilters'),
  airportFilters: document.getElementById('airportFilters'),
  idealTimeToggle: document.getElementById('idealTimeToggle'),
  idealTimeLabel: document.getElementById('idealTimeLabel'),
  directOnlyToggle: document.getElementById('directOnlyToggle'),
  underTargetWrap: document.getElementById('underTargetWrap'),
  underTargetToggle: document.getElementById('underTargetToggle'),
  airlineSelect: document.getElementById('airlineSelect'),
  sortSelect: document.getElementById('sortSelect'),
  dealsSection: document.getElementById('dealsSection'),
  dealsHeading: document.getElementById('dealsHeading'),
  dealsCountBadge: document.getElementById('dealsCountBadge'),
  dealsList: document.getElementById('dealsList'),
  historySection: document.getElementById('historySection'),
  historyChart: document.getElementById('historyChart'),
};

// Khi deploy (không ở chế độ local/dev bật cờ), gỡ bỏ hẳn nút gửi thử khỏi DOM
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
  return deal.liveVerification?.verifiedPriceVnd || deal.priceVnd;
}

function getOneWayLegById(direction, id) {
  if (!id) return null;
  const list = state.snapshot?.oneWay?.[direction] || [];
  return list.find((l) => l.id === id) || null;
}

function matchesDealFilters(deal, { ignoreMonth = false, ignoreUnderTarget = false } = {}) {
  const dealType = deal.dealType || 'roundtrip';
  if (state.ticketMode === 'roundtrip' && dealType !== 'roundtrip') return false;
  if (state.ticketMode === 'mixed_oneway' && dealType !== 'mixed_oneway') return false;

  if (!ignoreMonth && state.selectedMonth && deal.month !== state.selectedMonth) return false;
  if (state.duration === '2-3' && !deal.isPreferredDuration) return false;
  if (state.duration === '2' && deal.nights !== 2) return false;
  if (state.duration === '3' && deal.nights !== 3) return false;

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

  if (!ignoreUnderTarget && state.underTargetOnly && getEffectivePrice(deal) > state.targetPriceVnd) {
    return false;
  }
  return true;
}

function getFilteredDeals(options = {}) {
  const deals = state.snapshot?.deals || [];
  const filtered = deals.filter((d) => matchesDealFilters(d, options));
  return filtered.sort((a, b) => {
    if (state.sort === 'date') {
      const cmp = a.departDate.localeCompare(b.departDate);
      if (cmp !== 0) return cmp;
    }
    return getEffectivePrice(a) - getEffectivePrice(b);
  });
}

function matchesOneWayFilters(leg, { ignoreMonth = false } = {}) {
  if (!ignoreMonth && state.selectedMonth && leg.month !== state.selectedMonth) return false;
  if (state.airport !== 'ALL' && leg.bangkokAirport !== state.airport) return false;
  if (state.idealTimeOnly && !leg.isPreferredTime) return false;
  if (state.directOnly && !leg.isDirect) return false;
  if (state.airline !== 'ALL' && leg.airlineCode !== state.airline) return false;

  // Nếu đang xem chiều về và đã chọn 1 chuyến đi + bật khớp 3N2Đ/4N3Đ
  if (
    state.oneWayDirection === 'return' &&
    state.matchSelectedOutbound &&
    state.selectedOutboundId
  ) {
    const selectedOut = getOneWayLegById('outbound', state.selectedOutboundId);
    if (selectedOut) {
      const nights = calcNights(selectedOut.date, leg.date);
      if (nights !== 2 && nights !== 3) return false;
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
  const s = snap.summary || {};
  els.dataCoverageText.textContent = `${s.availableMonths ?? 0}/12 tháng · ${s.roundtripDeals ?? 0} khứ hồi · ${s.mixedOneWayDeals ?? 0} ghép 1 chiều`;
}

function renderModeVisibility() {
  const isOneWay = state.ticketMode === 'oneway';

  els.heroSection.classList.toggle('hidden', isOneWay);
  els.oneWayBuilder.classList.toggle('hidden', !isOneWay);
  els.targetPanel.classList.toggle('hidden', isOneWay);
  els.oneWayDirectionGroup.classList.toggle('hidden', !isOneWay);
  els.durationGroup.classList.toggle('hidden', isOneWay);
  els.underTargetWrap.classList.toggle('hidden', isOneWay);

  if (isOneWay) {
    els.idealTimeLabel.textContent =
      state.oneWayDirection === 'outbound'
        ? 'Giờ đẹp chiều đi (05:00 – 14:00)'
        : 'Giờ đẹp chiều về (15:00 – 23:59)';
    els.monthGridSub.textContent =
      state.oneWayDirection === 'outbound'
        ? 'Giá vé 1 chiều SGN → BKK/DMK thấp nhất theo tháng'
        : 'Giá vé 1 chiều BKK/DMK → SGN thấp nhất theo tháng';

    const selectedOut = getOneWayLegById('outbound', state.selectedOutboundId);
    const showMatchToggle = state.oneWayDirection === 'return' && Boolean(selectedOut);
    els.matchSelectedOutboundWrap.classList.toggle('hidden', !showMatchToggle);
    if (selectedOut) {
      els.matchSelectedOutboundText.textContent = `Chỉ hiện chiều về khớp 3N2Đ / 4N3Đ (đi ${formatDateVi(
        selectedOut.date
      )})`;
    }
  } else {
    els.idealTimeLabel.textContent = 'Giờ đẹp (Đi 05–14h · Về 15–24h)';
    els.monthGridSub.textContent = 'Bấm vào tháng để lọc nhanh · Màu xanh là giá thấp nhất';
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
        Thử nới lỏng bộ lọc khung giờ, sân bay hoặc chọn tháng khác để xem thêm vé năm 2027.
      </p>
    `;
    return;
  }

  const price = getEffectivePrice(best);
  const isMixed = best.dealType === 'mixed_oneway';
  const badgeText = best.liveVerification
    ? '✓ Đã xác thực Live Google'
    : isMixed
      ? `🧩 Ghép 2 vé 1 chiều · ${best.tripLabel}`
      : `${best.tripLabel} · ${best.destinationAirport}`;

  const outAirport = best.destinationAirport;
  const retAirport = best.returnAirport || best.destinationAirport;

  let actionsHtml = '';
  if (isMixed && best.outboundLeg && best.returnLeg) {
    actionsHtml = `
      <a class="btn btn-hero-main" href="${escapeHtml(best.outboundLeg.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
        Đặt chiều đi (${formatShortVnd(best.outboundLeg.priceVnd)}) ↗
      </a>
      <a class="btn btn-hero-main" href="${escapeHtml(best.returnLeg.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
        Đặt chiều về (${formatShortVnd(best.returnLeg.priceVnd)}) ↗
      </a>
    `;
  } else {
    const googleUrl = best.liveVerification?.googleFlightsUrl || best.links.googleFlights;
    actionsHtml = `
      <a class="btn btn-hero-main" href="${escapeHtml(googleUrl)}" target="_blank" rel="noopener noreferrer">
        Xem trên Google Flights ↗
      </a>
      <a class="btn btn-hero-sub" href="${escapeHtml(best.links.skyscanner)}" target="_blank" rel="noopener noreferrer">
        Skyscanner ↗
      </a>
      ${
        best.links.aviasales
          ? `<a class="btn btn-hero-sub" href="${escapeHtml(best.links.aviasales)}" target="_blank" rel="noopener noreferrer">Aviasales ↗</a>`
          : ''
      }
    `;
  }

  els.heroSection.innerHTML = `
    <div class="hero-top">
      <span class="hero-kicker">🏆 Vé rẻ nhất khớp bộ lọc</span>
      <span class="hero-badge">${escapeHtml(badgeText)}</span>
    </div>
    <div class="hero-price-row">
      <span class="hero-price">${formatVnd(price)}</span>
      <span class="hero-per">/ tổng 2 chiều · ${escapeHtml(best.airlineName)}</span>
    </div>
    <div class="hero-legs">
      <div class="hero-leg">
        <span><strong>Đi:</strong> ${formatDateVi(best.departDate)}${
          isMixed && best.outboundLeg ? ` · ${escapeHtml(best.outboundLeg.airlineName)} (${formatShortVnd(best.outboundLeg.priceVnd)})` : ''
        }</span>
        <span><strong>${escapeHtml(best.departTime || '—')}</strong> · SGN → ${escapeHtml(outAirport)}</span>
      </div>
      <div class="hero-leg">
        <span><strong>Về:</strong> ${formatDateVi(best.returnDate)}${
          isMixed && best.returnLeg ? ` · ${escapeHtml(best.returnLeg.airlineName)} (${formatShortVnd(best.returnLeg.priceVnd)})` : ''
        }</span>
        <span><strong>${escapeHtml(best.returnTime || '—')}</strong> · ${escapeHtml(retAirport)} → SGN</span>
      </div>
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
      <div class="builder-slot-sub">Bấm <strong>Chọn chiều đi</strong> ở danh sách bên dưới.</div>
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
            ? `<button type="button" class="btn-link" id="jumpToMatchingReturnBtn" style="padding:0;">→ Xem ngay vé chiều về khớp 3N2Đ / 4N3Đ</button>`
            : 'Chuyển sang tab Chiều về để chọn chuyến về.'
        }
      </div>
    `;
  }

  if (out && ret) {
    els.builderSummary.classList.remove('hidden');
    const nights = calcNights(out.date, ret.date);
    const total = out.priceVnd + ret.priceVnd;

    if (nights < 1) {
      els.builderSummary.classList.add('invalid');
      els.builderSummary.innerHTML = `
        <strong>Ngày về (${formatDateVi(ret.date)}) phải sau ngày đi (${formatDateVi(out.date)}).</strong>
        <span>Vui lòng chọn lại ngày về phù hợp.</span>
      `;
    } else {
      els.builderSummary.classList.remove('invalid');
      const tripLabel = `${nights + 1}N${nights}Đ`;
      const isIdeal = out.isPreferredTime && ret.isPreferredTime;
      const mixedAirportNote =
        out.bangkokAirport !== ret.bangkokAirport
          ? ` · Đi ${out.bangkokAirport} / Về ${ret.bangkokAirport}`
          : ` · ${out.bangkokAirport}`;

      els.builderSummary.innerHTML = `
        <div class="builder-summary-top">
          <div>
            <span class="builder-total-price">${formatVnd(total)}</span>
            <span style="font-size: 12px; color: var(--text-muted);">
              (${tripLabel}${mixedAirportNote}${isIdeal ? ' · Giờ đẹp' : ''})
            </span>
          </div>
          <span class="badge badge-mix">Tổng 2 vé 1 chiều</span>
        </div>
        <div class="deal-actions">
          <a class="btn btn-primary" href="${escapeHtml(out.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
            Đặt chiều đi (${formatShortVnd(out.priceVnd)}) ↗
          </a>
          <a class="btn btn-primary" href="${escapeHtml(ret.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
            Đặt chiều về (${formatShortVnd(ret.priceVnd)}) ↗
          </a>
        </div>
      `;
    }
  } else {
    els.builderSummary.classList.add('hidden');
  }
}

function renderTargetSummary(allFilteredIgnoringTarget) {
  els.targetPriceDisplay.textContent = formatVnd(state.targetPriceVnd);
  els.targetPriceRange.value = String(state.targetPriceVnd);

  const hits = allFilteredIgnoringTarget.filter(
    (d) => getEffectivePrice(d) <= state.targetPriceVnd
  );

  if (hits.length > 0) {
    const cheapest = getEffectivePrice(hits[0]);
    els.targetMatchSummary.innerHTML = `🎯 Có <strong>${hits.length} deal</strong> đạt ngưỡng ≤ ${formatVnd(
      state.targetPriceVnd
    )} (thấp nhất <strong>${formatVnd(cheapest)}</strong>).`;
  } else {
    els.targetMatchSummary.textContent = `Chưa có deal nào ≤ ${formatVnd(
      state.targetPriceVnd
    )} theo bộ lọc hiện tại.`;
  }
}

function renderMonthGrid() {
  const isOneWay = state.ticketMode === 'oneway';
  const monthBest = new Map();

  if (isOneWay) {
    const legs = getFilteredOneWayLegs({ ignoreMonth: true });
    for (const leg of legs) {
      if (!leg.month.startsWith('2027-')) continue;
      const prev = monthBest.get(leg.month);
      if (!prev || leg.priceVnd < prev.price) {
        monthBest.set(leg.month, { price: leg.priceVnd, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }
  } else {
    const dealsIgnoringMonth = getFilteredDeals({ ignoreMonth: true, ignoreUnderTarget: true });
    for (const deal of dealsIgnoringMonth) {
      const price = getEffectivePrice(deal);
      const prev = monthBest.get(deal.month);
      if (!prev || price < prev.price) {
        monthBest.set(deal.month, { price, count: (prev?.count || 0) + 1 });
      } else {
        prev.count += 1;
      }
    }
  }

  const prices = Array.from(monthBest.values()).map((v) => v.price);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;

  els.clearMonthBtn.classList.toggle('hidden', !state.selectedMonth);

  const html = [];
  for (let m = 1; m <= 12; m++) {
    const monthKey = `2027-${String(m).padStart(2, '0')}`;
    const rawMonthMeta = state.snapshot?.months?.find((item) => item.month === monthKey);
    const matched = monthBest.get(monthKey);
    const isActive = state.selectedMonth === monthKey;

    if (!rawMonthMeta?.available && !matched) {
      html.push(`
        <button type="button" class="month-tile unavailable" disabled>
          <span class="month-name">Tháng ${m}</span>
          <span class="month-price">—</span>
          <span class="month-note">Chưa mở bán</span>
        </button>
      `);
      continue;
    }

    if (!matched) {
      html.push(`
        <button type="button" class="month-tile ${isActive ? 'active' : ''}" data-month="${monthKey}">
          <span class="month-name">Tháng ${m}</span>
          <span class="month-price">—</span>
          <span class="month-note">Khác bộ lọc</span>
        </button>
      `);
      continue;
    }

    let tierClass = 'tier-mid';
    const lowThreshold = isOneWay ? minPrice * 1.08 : Math.max(minPrice * 1.08, state.targetPriceVnd);
    if (matched.price <= lowThreshold && matched.price <= minPrice * 1.15) {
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
        : 'Top deal rẻ nhất';

  els.dealsHeading.textContent = `${modeTitle} · ${monthLabel}`;
  els.dealsCountBadge.textContent = `${deals.length} deal`;

  if (deals.length === 0) {
    els.dealsList.innerHTML = `
      <div class="empty-state">
        <p>Không tìm thấy cặp vé nào khớp bộ lọc hiện tại.</p>
        <button id="resetFiltersBtn" type="button" class="btn btn-sm btn-primary">
          Đặt lại bộ lọc mặc định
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
      const isUnder = price <= state.targetPriceVnd;
      const isMixed = deal.dealType === 'mixed_oneway';
      const outAirport = deal.destinationAirport;
      const retAirport = deal.returnAirport || deal.destinationAirport;

      const airportBadge = deal.isMixedAirport
        ? `<span class="badge badge-mix">${escapeHtml(outAirport)} / ${escapeHtml(retAirport)}</span>`
        : `<span class="badge ${outAirport === 'DMK' ? 'badge-dmk' : 'badge-bkk'}">${escapeHtml(outAirport)}</span>`;

      let actionsHtml = '';
      if (isMixed && deal.outboundLeg && deal.returnLeg) {
        actionsHtml = `
          <a class="btn btn-primary" href="${escapeHtml(deal.outboundLeg.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
            Đặt chiều đi (${formatShortVnd(deal.outboundLeg.priceVnd)}) ↗
          </a>
          <a class="btn btn-primary" href="${escapeHtml(deal.returnLeg.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
            Đặt chiều về (${formatShortVnd(deal.returnLeg.priceVnd)}) ↗
          </a>
          <a class="btn btn-ghost" href="${escapeHtml(deal.outboundLeg.links.skyscanner)}" target="_blank" rel="noopener noreferrer">
            Skyscanner đi ↗
          </a>
          <a class="btn btn-ghost" href="${escapeHtml(deal.returnLeg.links.skyscanner)}" target="_blank" rel="noopener noreferrer">
            Skyscanner về ↗
          </a>
        `;
      } else {
        const googleUrl = deal.liveVerification?.googleFlightsUrl || deal.links.googleFlights;
        actionsHtml = `
          <a class="btn btn-primary" href="${escapeHtml(googleUrl)}" target="_blank" rel="noopener noreferrer">
            Google Flights ↗
          </a>
          <a class="btn btn-ghost" href="${escapeHtml(deal.links.skyscanner)}" target="_blank" rel="noopener noreferrer">
            Skyscanner ↗
          </a>
          ${
            deal.links.aviasales
              ? `<a class="btn btn-ghost" href="${escapeHtml(deal.links.aviasales)}" target="_blank" rel="noopener noreferrer">Aviasales ↗</a>`
              : ''
          }
        `;
      }

      return `
        <article class="deal-card ${isUnder ? 'under-target' : ''}">
          <div class="deal-head">
            <div class="deal-price-wrap">
              <span class="deal-price">${formatVnd(price)}</span>
              ${
                deal.liveVerification
                  ? `<span class="deal-live-note">✓ Giá live Google Flights (cache: ${formatVnd(deal.priceVnd)})</span>`
                  : isMixed && deal.outboundLeg && deal.returnLeg
                    ? `<span class="deal-live-note">🧩 Đi ${formatVnd(deal.outboundLeg.priceVnd)} + Về ${formatVnd(deal.returnLeg.priceVnd)}</span>`
                    : isUnder
                      ? `<span class="deal-live-note">🎯 Chạm ngưỡng săn vé</span>`
                      : ''
              }
            </div>
            <div class="deal-badges">
              ${isMixed ? '<span class="badge badge-mix">Ghép 2 vé 1 chiều</span>' : ''}
              ${airportBadge}
              <span class="badge">${escapeHtml(deal.tripLabel)}</span>
              ${deal.isIdealTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
              ${deal.isDirect ? '<span class="badge">Bay thẳng</span>' : `<span class="badge">${deal.transfers + deal.returnTransfers} dừng</span>`}
            </div>
          </div>

          <div class="deal-legs">
            <div class="deal-leg">
              <div>
                <div class="leg-dir">Đi: ${formatDateVi(deal.departDate)}</div>
                ${
                  isMixed && deal.outboundLeg
                    ? `<div class="leg-breakdown">${escapeHtml(deal.outboundLeg.airlineName)}${
                        deal.outboundLeg.flightNumber ? ` (${escapeHtml(deal.outboundLeg.flightNumber)})` : ''
                      } · ${formatVnd(deal.outboundLeg.priceVnd)}</div>`
                    : ''
                }
              </div>
              <span class="leg-time ${deal.isPreferredOutbound ? 'good' : ''}">
                ${escapeHtml(deal.departTime || 'Chưa rõ giờ')} · SGN → ${escapeHtml(outAirport)}
              </span>
            </div>
            <div class="deal-leg">
              <div>
                <div class="leg-dir">Về: ${formatDateVi(deal.returnDate)}</div>
                ${
                  isMixed && deal.returnLeg
                    ? `<div class="leg-breakdown">${escapeHtml(deal.returnLeg.airlineName)}${
                        deal.returnLeg.flightNumber ? ` (${escapeHtml(deal.returnLeg.flightNumber)})` : ''
                      } · ${formatVnd(deal.returnLeg.priceVnd)}</div>`
                    : ''
                }
              </div>
              <span class="leg-time ${deal.isPreferredReturn ? 'good' : ''}">
                ${escapeHtml(deal.returnTime || 'Chưa rõ giờ')} · ${escapeHtml(retAirport)} → SGN
              </span>
            </div>
          </div>

          <div class="deal-meta">
            <span><strong>${escapeHtml(deal.airlineName)}</strong>${!isMixed && deal.flightNumber ? ` (${escapeHtml(deal.flightNumber)})` : ''}</span>
            <span>${escapeHtml(deal.destinationLabel)}</span>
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
      const nightsHint =
        state.oneWayDirection === 'return' && selectedOut
          ? (() => {
              const n = calcNights(selectedOut.date, leg.date);
              return n > 0 ? `<span class="badge badge-mix">Ghép thành ${n + 1}N${n}Đ · ${formatVnd(selectedOut.priceVnd + leg.priceVnd)}</span>` : '';
            })()
          : '';

      return `
        <article class="deal-card ${isSelected ? 'selected-leg' : ''}">
          <div class="deal-head">
            <div class="deal-price-wrap">
              <span class="deal-price">${formatVnd(leg.priceVnd)}</span>
              <span class="deal-live-note">1 chiều · ${escapeHtml(leg.origin)} → ${escapeHtml(leg.destination)}</span>
            </div>
            <div class="deal-badges">
              <span class="badge ${airportClass}">${escapeHtml(leg.bangkokAirport)}</span>
              ${leg.isPreferredTime ? '<span class="badge badge-ideal">Giờ đẹp</span>' : ''}
              ${leg.isDirect ? '<span class="badge">Bay thẳng</span>' : `<span class="badge">${leg.transfers} dừng</span>`}
              ${nightsHint}
            </div>
          </div>

          <div class="deal-legs">
            <div class="deal-leg">
              <span class="leg-dir">${formatDateVi(leg.date)}</span>
              <span class="leg-time ${leg.isPreferredTime ? 'good' : ''}">
                ${escapeHtml(leg.time || 'Chưa rõ giờ')} · ${escapeHtml(leg.origin)} → ${escapeHtml(leg.destination)}
              </span>
            </div>
          </div>

          <div class="deal-meta">
            <span><strong>${escapeHtml(leg.airlineName)}</strong>${leg.flightNumber ? ` (${escapeHtml(leg.flightNumber)})` : ''}</span>
            <span>${escapeHtml(leg.bangkokLabel)}</span>
          </div>

          <div class="deal-actions">
            <button
              type="button"
              class="btn ${isSelected ? 'btn-ghost' : 'btn-primary'}"
              data-pick-leg="${escapeHtml(leg.id)}"
              data-pick-dir="${escapeHtml(leg.direction)}"
            >
              ${
                isSelected
                  ? '✓ Đang chọn (Bỏ chọn)'
                  : leg.direction === 'outbound'
                    ? '+ Chọn làm chiều đi'
                    : '+ Chọn làm chiều về'
              }
            </button>
            <a class="btn btn-ghost" href="${escapeHtml(leg.links.googleFlights)}" target="_blank" rel="noopener noreferrer">
              Google Flights ↗
            </a>
            <a class="btn btn-ghost" href="${escapeHtml(leg.links.skyscanner)}" target="_blank" rel="noopener noreferrer">
              Skyscanner ↗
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

function pickBestDealsForAlerts() {
  const deals = state.snapshot?.deals || [];
  if (deals.length === 0) return [];
  const tiers = [
    deals.filter((d) => d.isPreferredDuration && d.isIdealTime && d.isDirect),
    deals.filter((d) => d.isPreferredDuration && d.isDirect),
    deals.filter((d) => d.isPreferredDuration),
    deals,
  ];
  const chosen = tiers.find((list) => list.length > 0) || [];
  return [...chosen].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
}

function serializeDealForUiNotification(deal) {
  const isMixed = deal.dealType === 'mixed_oneway';
  return {
    id: deal.id,
    dealType: deal.dealType || 'roundtrip',
    priceVnd: getEffectivePrice(deal),
    tripLabel: deal.tripLabel,
    airlineName: deal.airlineName,
    departDate: deal.departDate,
    departTime: deal.departTime || null,
    returnDate: deal.returnDate,
    returnTime: deal.returnTime || null,
    destinationAirport: deal.destinationAirport,
    returnAirport: deal.returnAirport || deal.destinationAirport,
    outboundPriceVnd: isMixed && deal.outboundLeg ? deal.outboundLeg.priceVnd : null,
    returnPriceVnd: isMixed && deal.returnLeg ? deal.returnLeg.priceVnd : null,
    googleFlightsUrl: deal.liveVerification?.googleFlightsUrl || deal.links?.googleFlights || null,
    outboundGoogleFlightsUrl: isMixed && deal.outboundLeg ? deal.outboundLeg.links?.googleFlights || null : null,
    returnGoogleFlightsUrl: isMixed && deal.returnLeg ? deal.returnLeg.links?.googleFlights || null : null,
  };
}

function buildUnifiedNotifications() {
  const items = [];
  const serverItems = Array.isArray(state.notificationsFeed?.items) ? state.notificationsFeed.items : [];

  for (const item of serverItems) {
    items.push({
      id: item.id,
      category: 'zalo',
      createdAt: item.createdAt,
      title: item.title || item.reason || 'Thông báo săn vé',
      bestPriceVnd: item.bestPriceVnd,
      zaloStatus: item.zaloStatus || 'not_configured',
      zaloError: item.zaloError || null,
      deals: Array.isArray(item.deals) ? item.deals : [],
      unread: !state.readNotificationIds.has(item.id),
    });
  }

  const candidates = pickBestDealsForAlerts();
  const updatedAt = state.snapshot?.updatedAt || new Date().toISOString();

  // 1) Cảnh báo các deal hiện tại đạt ngưỡng mục tiêu người dùng đặt trên PWA
  const underTargetDeals = candidates
    .filter((d) => getEffectivePrice(d) <= state.targetPriceVnd)
    .slice(0, 8);

  for (const deal of underTargetDeals) {
    const price = getEffectivePrice(deal);
    const id = `live_target_${deal.id}@${price}`;
    items.push({
      id,
      category: 'target',
      createdAt: updatedAt,
      title: `Deal chạm ngưỡng săn vé ≤ ${formatVnd(state.targetPriceVnd)}`,
      bestPriceVnd: price,
      zaloStatus: null,
      zaloError: null,
      deals: [serializeDealForUiNotification(deal)],
      unread: !state.readNotificationIds.has(id),
    });
  }

  // 2) Mốc giá đáy hiện tại của snapshot (tránh lặp nếu bản ghi hệ thống đầu tiên đã trùng deal & giá)
  if (candidates.length > 0) {
    const best = candidates[0];
    const bestPrice = getEffectivePrice(best);
    const topServerDeal = serverItems[0]?.deals?.[0];
    const alreadyInServerFeed =
      topServerDeal && topServerDeal.id === best.id && topServerDeal.priceVnd === bestPrice;

    if (!alreadyInServerFeed && underTargetDeals[0]?.id !== best.id) {
      const id = `live_best_${best.id}@${bestPrice}`;
      items.push({
        id,
        category: 'milestone',
        createdAt: updatedAt,
        title: `Giá đáy giờ đẹp hiện tại (${best.tripLabel})`,
        bestPriceVnd: bestPrice,
        zaloStatus: null,
        zaloError: null,
        deals: [serializeDealForUiNotification(best)],
        unread: !state.readNotificationIds.has(id),
      });
    }
  }

  return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

function renderNotificationBadges(unifiedItems) {
  const unreadCount = unifiedItems.filter((item) => item.unread).length;
  const label = unreadCount > 99 ? '99+' : String(unreadCount);

  els.notifyUnreadBadge.textContent = label;
  els.notifyUnreadBadge.classList.toggle('hidden', unreadCount === 0);
}

function renderZaloStatusCard() {
  const feed = state.notificationsFeed;
  const latestZaloItem = (feed?.items || [])[0];
  const lastSentAt = feed?.lastZaloSentAt;
  const serverTarget = feed?.targetPriceVnd || 2500000;

  let statusClass = 'status-pending';
  let statusBadge = '<span class="badge badge-zalo">🤖 Zalo Bot</span>';
  let title = 'Kênh thông báo đẩy: Zalo Bot';
  let desc = `Tự động gửi tin nhắn qua Zalo khi phát hiện vé phá đáy mới hoặc ≤ <strong>${formatVnd(serverTarget)}</strong>.`;

  if (latestZaloItem?.zaloStatus === 'failed') {
    statusClass = 'status-error';
    statusBadge = '<span class="badge badge-error">⚠️ Tạm gián đoạn</span>';
    title = 'Thông báo Zalo Bot tạm gián đoạn';
    desc = 'Lần gửi tự động gần nhất chưa thành công. Bạn vẫn có thể theo dõi toàn bộ cảnh báo mới nhất ngay tại đây.';
  } else if (lastSentAt || feed?.zaloConfigured) {
    statusClass = 'status-active';
    statusBadge = '<span class="badge badge-ideal">✓ Đang hoạt động</span>';
    title = 'Đang tự động báo vé qua Zalo Bot';
    const parts = [`Ngưỡng tự động: <strong>${formatVnd(serverTarget)}</strong>`];
    if (feed?.lastNotifiedBestPriceVnd) {
      parts.push(`Đáy đã báo: <strong>${formatVnd(feed.lastNotifiedBestPriceVnd)}</strong>`);
    }
    if (lastSentAt) {
      parts.push(`Gửi gần nhất: ${escapeHtml(formatDateTimeVi(lastSentAt))}`);
    }
    desc = parts.join(' · ');
  }

  els.zaloStatusBox.className = `zalo-status-card ${statusClass}`;
  els.zaloStatusBox.innerHTML = `
    <div class="zalo-status-top">
      <span class="zalo-status-title">${title}</span>
      ${statusBadge}
    </div>
    <p class="zalo-status-meta">${desc}</p>
  `;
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
  renderNotificationsCenter(buildUnifiedNotifications());
}

function closeNotificationModal() {
  state.isNotifyModalOpen = false;
  syncNotifyModalVisibility();
}

function renderNotificationsCenter(unifiedItems) {
  renderZaloStatusCard();

  // Đồng bộ thanh trượt ngưỡng cảnh báo trong popup Thông báo
  els.notifyTargetDisplay.textContent = formatVnd(state.targetPriceVnd);
  els.notifyTargetRange.value = String(state.targetPriceVnd);

  const candidates = pickBestDealsForAlerts();
  const hits = candidates.filter((d) => getEffectivePrice(d) <= state.targetPriceVnd);
  if (hits.length > 0) {
    els.notifyTargetMatch.innerHTML = `🎯 Hiện có <strong>${hits.length} deal</strong> giờ đẹp đạt ngưỡng ≤ ${formatVnd(
      state.targetPriceVnd
    )} (thấp nhất <strong>${formatVnd(getEffectivePrice(hits[0]))}</strong>).`;
  } else {
    const lowest = candidates[0] ? formatVnd(getEffectivePrice(candidates[0])) : '—';
    els.notifyTargetMatch.textContent = `Chưa có deal nào ≤ ${formatVnd(
      state.targetPriceVnd
    )}. Giá đáy hiện tại: ${lowest}.`;
  }

  // Đồng bộ pill lọc trong popup Thông báo
  els.notifyFilterPills.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.notifyFilter === state.notifyFilter);
  });

  const filtered = unifiedItems.filter((item) => {
    if (state.notifyFilter === 'unread') return item.unread;
    if (state.notifyFilter === 'zalo') return item.category === 'zalo';
    if (state.notifyFilter === 'target') return item.category === 'target';
    return true;
  });

  const unreadTotal = unifiedItems.filter((i) => i.unread).length;
  els.markAllReadBtn.disabled = unreadTotal === 0;
  els.notifyCountBadge.textContent = `${filtered.length}`;

  if (filtered.length === 0) {
    const emptyMsg =
      state.notifyFilter === 'unread'
        ? 'Bạn đã đọc hết tất cả thông báo ✓'
        : state.notifyFilter === 'zalo'
          ? 'Chưa có lịch sử báo từ Zalo Bot. Khi hệ thống phát hiện mốc giá mới, thông báo sẽ xuất hiện tại đây.'
          : state.notifyFilter === 'target'
            ? `Chưa có deal nào ≤ ${formatVnd(state.targetPriceVnd)}. Hãy điều chỉnh ngưỡng cảnh báo hoặc chờ đợt cập nhật tiếp theo.`
            : 'Chưa có thông báo nào.';

    els.notificationFeedList.innerHTML = `
      <div class="empty-state">
        <p>${escapeHtml(emptyMsg)}</p>
      </div>
    `;
    return;
  }

  els.notificationFeedList.innerHTML = filtered
    .map((item) => {
      let sourceBadge = '';
      if (item.category === 'zalo') {
        if (item.zaloStatus === 'sent') {
          sourceBadge = '<span class="badge badge-ideal">🤖 Zalo Bot · Đã gửi</span>';
        } else if (item.zaloStatus === 'failed') {
          sourceBadge = '<span class="badge badge-error">⚠️ Zalo Bot · Chưa gửi được</span>';
        } else {
          sourceBadge = '<span class="badge badge-zalo">🤖 Zalo Bot</span>';
        }
      } else if (item.category === 'target') {
        sourceBadge = '<span class="badge badge-ideal">🎯 Đạt ngưỡng</span>';
      } else {
        sourceBadge = '<span class="badge badge-bkk">🏆 Giá đáy hiện tại</span>';
      }

      const dealsHtml = (item.deals || [])
        .map((deal) => {
          const isMixed = deal.dealType === 'mixed_oneway';
          const outAirport = deal.destinationAirport;
          const retAirport = deal.returnAirport || deal.destinationAirport;

          const linksHtml =
            isMixed && deal.outboundGoogleFlightsUrl && deal.returnGoogleFlightsUrl
              ? `
                <a class="btn btn-sm btn-primary" href="${escapeHtml(deal.outboundGoogleFlightsUrl)}" target="_blank" rel="noopener noreferrer" data-notif-read="${escapeHtml(item.id)}">
                  Đặt đi (${formatShortVnd(deal.outboundPriceVnd)}) ↗
                </a>
                <a class="btn btn-sm btn-primary" href="${escapeHtml(deal.returnGoogleFlightsUrl)}" target="_blank" rel="noopener noreferrer" data-notif-read="${escapeHtml(item.id)}">
                  Đặt về (${formatShortVnd(deal.returnPriceVnd)}) ↗
                </a>
              `
              : deal.googleFlightsUrl
                ? `
                  <a class="btn btn-sm btn-primary" href="${escapeHtml(deal.googleFlightsUrl)}" target="_blank" rel="noopener noreferrer" data-notif-read="${escapeHtml(item.id)}">
                    Mở Google Flights ↗
                  </a>
                `
                : '';

          return `
            <div class="notif-deal-item">
              <div class="notif-deal-top">
                <strong>${formatVnd(deal.priceVnd)} · ${escapeHtml(deal.tripLabel || '')}</strong>
                <span>${escapeHtml(deal.airlineName || '')}${isMixed ? ' · Ghép 2 vé 1 chiều' : ''}</span>
              </div>
              <div class="notif-deal-legs">
                <span>Đi: <strong>${formatDateVi(deal.departDate)}</strong> ${escapeHtml(deal.departTime || '')} (SGN → ${escapeHtml(outAirport)})</span>
                <span>Về: <strong>${formatDateVi(deal.returnDate)}</strong> ${escapeHtml(deal.returnTime || '')} (${escapeHtml(retAirport)} → SGN)</span>
              </div>
              ${linksHtml ? `<div class="deal-actions" style="margin-top: 4px;">${linksHtml}</div>` : ''}
            </div>
          `;
        })
        .join('');

      return `
        <article class="notif-card ${item.unread ? 'is-unread' : ''}" data-notif-card="${escapeHtml(item.id)}">
          <div class="notif-head">
            <div class="notif-badges">
              ${item.unread ? '<span class="notif-unread-dot" title="Chưa đọc"></span>' : ''}
              ${sourceBadge}
            </div>
            <span class="notif-time">${escapeHtml(formatDateTimeVi(item.createdAt))}</span>
          </div>

          <div class="notif-title-row">
            <h3 class="notif-title">${escapeHtml(item.title)}</h3>
            ${Number.isFinite(item.bestPriceVnd) ? `<span class="notif-price">${formatVnd(item.bestPriceVnd)}</span>` : ''}
          </div>

          ${dealsHtml ? `<div class="notif-deals">${dealsHtml}</div>` : ''}

          <div class="notif-footer">
            <span class="notif-time">${item.unread ? 'Thông báo mới' : 'Đã xem'}</span>
            ${
              item.unread
                ? `<button type="button" class="btn-link" data-notif-read="${escapeHtml(item.id)}">✓ Đánh dấu đã đọc</button>`
                : ''
            }
          </div>
        </article>
      `;
    })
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
    const filteredIgnoringTarget = getFilteredDeals({ ignoreUnderTarget: true });
    const filtered = getFilteredDeals();
    renderHero(filtered);
    renderTargetSummary(filteredIgnoringTarget);
    renderDeals(filtered);
  }

  renderHistory();

  const unifiedNotifications = buildUnifiedNotifications();
  renderNotificationBadges(unifiedNotifications);
  syncNotifyModalVisibility();
  if (state.isNotifyModalOpen) {
    renderNotificationsCenter(unifiedNotifications);
  }
}

function resetFilters() {
  state.selectedMonth = null;
  state.duration = '2-3';
  state.airport = 'ALL';
  state.idealTimeOnly = true;
  state.directOnly = true;
  state.underTargetOnly = false;
  state.matchSelectedOutbound = false;
  state.airline = 'ALL';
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
  els.durationFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.duration === state.duration);
  });
  els.airportFilters.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.airport === state.airport);
  });
  els.idealTimeToggle.checked = state.idealTimeOnly;
  els.directOnlyToggle.checked = state.directOnly;
  els.underTargetToggle.checked = state.underTargetOnly;
  els.matchSelectedOutboundToggle.checked = state.matchSelectedOutbound;
  els.airlineSelect.value = state.airline;
  els.sortSelect.value = state.sort;
}

function updateNotifyUi() {
  if (!('Notification' in window)) {
    els.enableNotifyBtn.textContent = '🔕 Trình duyệt không hỗ trợ thông báo';
    els.enableNotifyBtn.disabled = true;
    els.testNotifyBtn?.classList.add('hidden');
    return;
  }

  const granted = Notification.permission === 'granted';
  const denied = Notification.permission === 'denied';
  const active = granted && state.browserNotifyEnabled;

  if (denied) {
    els.enableNotifyBtn.textContent = '🔕 Đã chặn quyền thông báo';
    els.enableNotifyBtn.classList.remove('btn-primary');
    els.enableNotifyBtn.classList.add('btn-ghost');
    els.testNotifyBtn?.classList.add('hidden');
    return;
  }

  if (active) {
    els.enableNotifyBtn.textContent = '🔔 Đang bật thông báo trình duyệt';
    els.enableNotifyBtn.classList.add('btn-primary');
    els.enableNotifyBtn.classList.remove('btn-ghost');
    if (els.testNotifyBtn) {
      els.testNotifyBtn.classList.toggle('hidden', !TEST_NOTIFY_ENABLED);
    }
  } else {
    els.enableNotifyBtn.textContent = '🔔 Bật thông báo trình duyệt';
    els.enableNotifyBtn.classList.remove('btn-primary');
    els.enableNotifyBtn.classList.add('btn-ghost');
    els.testNotifyBtn?.classList.add('hidden');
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

  const deals = (state.snapshot?.deals || [])
    .filter((d) => d.isPreferredDuration && d.isIdealTime && d.isDirect)
    .sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));

  const best = deals[0] || (state.snapshot?.deals || [])[0];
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
  const isNewUnderTarget = price <= state.targetPriceVnd && lastAlerted?.key !== dealKey;

  if (!isTest && !isRecordLow && !isNewUnderTarget) return;

  const typeText = best.dealType === 'mixed_oneway' ? 'Ghép 2 vé 1 chiều' : 'Khứ hồi';
  const title = isTest
    ? `✈ [Thử nghiệm] Vé rẻ nhất: ${formatVnd(price)}`
    : `🔥 Săn được vé SGN-BKK rẻ nhất: ${formatVnd(price)}!`;
  const body =
    `${best.tripLabel} · ${typeText} · ${best.airlineName}\n` +
    `Đi: ${formatDateVi(best.departDate)} ${best.departTime || ''} (SGN→${outAirport}) | ` +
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
    checkAndTriggerBrowserAlert();
  } catch (err) {
    els.heroSection.innerHTML = `
      <div class="hero-top"><span class="hero-kicker">Không tải được dữ liệu</span></div>
      <p style="margin: 6px 0 0; font-size: 13px;">Kiểm tra kết nối mạng hoặc thử nhấn Làm mới. (${escapeHtml(err.message)})</p>
    `;
  }
}

function bindEvents() {
  els.refreshBtn.addEventListener('click', () => loadData(true));

  els.notifyNavBtn.addEventListener('click', () => {
    if (state.isNotifyModalOpen) {
      closeNotificationModal();
    } else {
      openNotificationModal();
    }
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
    const items = buildUnifiedNotifications();
    for (const item of items) {
      state.readNotificationIds.add(item.id);
    }
    saveReadNotificationIds(state.readNotificationIds);
    renderAll();
  });

  els.notifyFilterPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-notify-filter]');
    if (!btn) return;
    state.notifyFilter = btn.dataset.notifyFilter;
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

  els.notifyTargetRange.addEventListener('input', (e) => {
    state.targetPriceVnd = Number(e.target.value);
    localStorage.setItem(STORAGE_KEY_TARGET, String(state.targetPriceVnd));
    renderAll();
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

  els.targetPriceRange.addEventListener('input', (e) => {
    state.targetPriceVnd = Number(e.target.value);
    localStorage.setItem(STORAGE_KEY_TARGET, String(state.targetPriceVnd));
    renderAll();
  });

  els.enableNotifyBtn.addEventListener('click', async () => {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      state.browserNotifyEnabled = !state.browserNotifyEnabled;
      localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, state.browserNotifyEnabled ? '1' : '0');
      updateNotifyUi();
      if (state.browserNotifyEnabled) {
        checkAndTriggerBrowserAlert({ isTest: false });
      }
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      state.browserNotifyEnabled = true;
      localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, '1');
      updateNotifyUi();
      checkAndTriggerBrowserAlert({ isTest: false });
    } else {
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
    renderAll();
  });

  els.clearMonthBtn.addEventListener('click', () => {
    state.selectedMonth = null;
    renderAll();
  });

  els.durationFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-duration]');
    if (!btn) return;
    state.duration = btn.dataset.duration;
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

  els.underTargetToggle.addEventListener('change', (e) => {
    state.underTargetOnly = e.target.checked;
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
  });
  window.addEventListener('offline', () => {
    els.offlineBadge.classList.remove('hidden');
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
registerServiceWorker();
loadData();
