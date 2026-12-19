import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.mjs';
import {
  isFirebaseConfigured,
  isFirebaseWriteConfigured,
  readFlightSnapshotFromRtdb,
  rtdbGet,
  rtdbPut,
} from './firebase-rtdb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const FLIGHTS_FILE = path.join(DATA_DIR, 'flights.json');
const ALERT_STATE_FILE = path.join(DATA_DIR, 'alert-state.json');
const NOTIFICATIONS_FILE = path.join(DATA_DIR, 'notifications.json');

const ZALO_MAX_TEXT_LENGTH = 1980;

function formatVnd(amount) {
  if (!Number.isFinite(amount)) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}đ`;
}

function formatDateShort(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function getEffectivePrice(deal) {
  return deal.liveVerification?.verifiedPriceVnd || deal.priceVnd;
}

function getDealNotifyKey(deal) {
  return `${deal.id}@${getEffectivePrice(deal)}`;
}

function getZaloApiBase() {
  return (process.env.ZALO_BOT_API_BASE || CONFIG.notifications.defaultZaloApiBase || 'https://bot-api.zaloplatforms.com')
    .trim()
    .replace(/\/+$/, '');
}

function getZaloChatIds() {
  return (process.env.ZALO_CHAT_ID || '')
    .split(/[\s,;]+/)
    .map((id) => id.trim())
    .filter(Boolean);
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

function normalizeAlertState(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return {
      lastNotifiedBestPriceVnd: null,
      lastNotifiedDealId: null,
      notifiedDealKeys: [],
      lastSentAt: null,
      lastReason: null,
    };
  }
  return {
    lastNotifiedBestPriceVnd: Number.isFinite(parsed.lastNotifiedBestPriceVnd)
      ? parsed.lastNotifiedBestPriceVnd
      : null,
    lastNotifiedDealId: parsed.lastNotifiedDealId || null,
    notifiedDealKeys: Array.isArray(parsed.notifiedDealKeys) ? parsed.notifiedDealKeys : [],
    lastSentAt: parsed.lastSentAt || null,
    lastReason: parsed.lastReason || null,
  };
}

export async function readAlertState() {
  if (isFirebaseWriteConfigured()) {
    try {
      const remote = await rtdbGet('private/alertState', { requireAuth: true });
      if (remote) return normalizeAlertState(remote);
    } catch (err) {
      console.warn(`[Zalo Notify] Không đọc được private/alertState từ Firebase: ${err.message}`);
    }
  }

  try {
    const raw = await fs.readFile(ALERT_STATE_FILE, 'utf8');
    return normalizeAlertState(JSON.parse(raw));
  } catch {
    return normalizeAlertState(null);
  }
}

async function writeAlertState(state) {
  if (isFirebaseWriteConfigured()) {
    await rtdbPut('private/alertState', state);
    if (String(process.env.WRITE_LOCAL_JSON || '').toLowerCase() !== 'true') {
      return;
    }
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(ALERT_STATE_FILE, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function normalizeNotificationFeed(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return {
      schemaVersion: 1,
      updatedAt: null,
      channel: 'zalo',
      zaloConfigured: false,
      targetPriceVnd: CONFIG.notifications.defaultAlertTargetPriceVnd,
      lastNotifiedBestPriceVnd: null,
      lastZaloSentAt: null,
      items: [],
    };
  }
  return {
    schemaVersion: 1,
    updatedAt: parsed.updatedAt || null,
    channel: 'zalo',
    zaloConfigured: Boolean(parsed.zaloConfigured),
    targetPriceVnd: Number.isFinite(parsed.targetPriceVnd)
      ? parsed.targetPriceVnd
      : CONFIG.notifications.defaultAlertTargetPriceVnd,
    lastNotifiedBestPriceVnd: Number.isFinite(parsed.lastNotifiedBestPriceVnd)
      ? parsed.lastNotifiedBestPriceVnd
      : null,
    lastZaloSentAt: parsed.lastZaloSentAt || null,
    items: Array.isArray(parsed.items) ? parsed.items : [],
  };
}

export async function readNotificationFeed() {
  if (isFirebaseConfigured()) {
    try {
      const remote = await rtdbGet('notifications');
      if (remote) return normalizeNotificationFeed(remote);
    } catch (err) {
      console.warn(`[Zalo Notify] Không đọc được notifications từ Firebase: ${err.message}`);
    }
  }

  try {
    const raw = await fs.readFile(NOTIFICATIONS_FILE, 'utf8');
    return normalizeNotificationFeed(JSON.parse(raw));
  } catch {
    return normalizeNotificationFeed(null);
  }
}

async function writeNotificationFeed(feed) {
  if (isFirebaseWriteConfigured()) {
    await rtdbPut('notifications', feed);
    if (String(process.env.WRITE_LOCAL_JSON || '').toLowerCase() !== 'true') {
      return;
    }
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(NOTIFICATIONS_FILE, `${JSON.stringify(feed, null, 2)}\n`, 'utf8');
}

function serializeDealForFeed(deal) {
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
    isIdealTime: Boolean(deal.isIdealTime),
    isDirect: Boolean(deal.isDirect),
    outboundPriceVnd: isMixed && deal.outboundLeg ? deal.outboundLeg.priceVnd : null,
    returnPriceVnd: isMixed && deal.returnLeg ? deal.returnLeg.priceVnd : null,
    googleFlightsUrl: deal.liveVerification?.googleFlightsUrl || deal.links?.googleFlights || null,
    outboundGoogleFlightsUrl: isMixed && deal.outboundLeg ? deal.outboundLeg.links?.googleFlights || null : null,
    returnGoogleFlightsUrl: isMixed && deal.returnLeg ? deal.returnLeg.links?.googleFlights || null : null,
  };
}

export function pickBestCandidates(deals) {
  if (!Array.isArray(deals) || deals.length === 0) return [];

  const tiers = [
    deals.filter((d) => d.isPreferredDuration && d.isIdealTime && d.isDirect),
    deals.filter((d) => d.isPreferredDuration && d.isDirect),
    deals.filter((d) => d.isPreferredDuration),
    deals,
  ];

  const chosen = tiers.find((list) => list.length > 0) || [];
  return [...chosen].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
}

export function evaluateTrigger(snapshot, alertState, options = {}) {
  const candidates = pickBestCandidates(snapshot?.deals || []);
  if (candidates.length === 0) {
    return {
      shouldNotify: false,
      triggerType: null,
      reason: null,
      skippedReason: 'Không có deal nào trong snapshot để đánh giá.',
      bestDeal: null,
      bestPrice: null,
      targetPriceVnd: Number(
        options.targetPriceVnd ||
          process.env.ALERT_TARGET_PRICE_VND ||
          CONFIG.notifications.defaultAlertTargetPriceVnd
      ),
      featuredDeals: [],
    };
  }

  const targetPriceVnd = Number(
    options.targetPriceVnd ||
      process.env.ALERT_TARGET_PRICE_VND ||
      CONFIG.notifications.defaultAlertTargetPriceVnd
  );
  const minDropVnd = Number(options.minDropVnd ?? CONFIG.notifications.minPriceDropVnd);
  const force = Boolean(options.force);

  const bestDeal = candidates[0];
  const bestPrice = getEffectivePrice(bestDeal);
  const seenKeys = new Set(alertState.notifiedDealKeys || []);

  const isFirstAlert = alertState.lastNotifiedBestPriceVnd === null;
  const isNewRecordLow =
    !isFirstAlert && bestPrice <= alertState.lastNotifiedBestPriceVnd - minDropVnd;

  const newUnderTarget = candidates.filter(
    (d) => getEffectivePrice(d) <= targetPriceVnd && !seenKeys.has(getDealNotifyKey(d))
  );

  let reason = null;
  let triggerType = null;

  if (force) {
    triggerType = 'manual_test';
    reason = 'Kiểm tra thông báo thủ công';
  } else if (isNewRecordLow) {
    triggerType = 'record_low';
    const saved = alertState.lastNotifiedBestPriceVnd - bestPrice;
    reason = `Phá kỷ lục giá đáy mới (rẻ hơn ${formatVnd(saved)} so với mốc ${formatVnd(
      alertState.lastNotifiedBestPriceVnd
    )})`;
  } else if (isFirstAlert && bestPrice <= targetPriceVnd) {
    triggerType = 'under_target';
    reason = `Phát hiện vé rẻ nhất đạt ngưỡng ≤ ${formatVnd(targetPriceVnd)}`;
  } else if (isFirstAlert) {
    triggerType = 'first_milestone';
    reason = 'Mốc giá rẻ nhất đầu tiên năm 2027';
  } else if (newUnderTarget.length > 0) {
    triggerType = 'under_target';
    reason = `Có ${newUnderTarget.length} deal mới chạm ngưỡng ≤ ${formatVnd(targetPriceVnd)}`;
  }

  if (!reason) {
    return {
      shouldNotify: false,
      triggerType: null,
      reason: null,
      skippedReason: `Giá rẻ nhất hiện tại (${formatVnd(bestPrice)}) chưa phá kỷ lục cũ (${formatVnd(
        alertState.lastNotifiedBestPriceVnd
      )}) và chưa có deal mới ≤ ${formatVnd(targetPriceVnd)}.`,
      bestDeal,
      bestPrice,
      targetPriceVnd,
      featuredDeals: [],
    };
  }

  // Chọn top N deal nổi bật (ưu tiên deal mới đạt ngưỡng + deal rẻ nhất)
  const maxDeals = CONFIG.notifications.maxDealsInMessage;
  const featured = [];
  const addedIds = new Set();
  for (const deal of [bestDeal, ...newUnderTarget, ...candidates]) {
    if (addedIds.has(deal.id)) continue;
    addedIds.add(deal.id);
    featured.push(deal);
    if (featured.length >= maxDeals) break;
  }

  return {
    shouldNotify: true,
    triggerType,
    reason,
    skippedReason: null,
    bestDeal,
    bestPrice,
    targetPriceVnd,
    featuredDeals: featured,
  };
}

function formatDealBlockForZalo(deal, idx) {
  const price = formatVnd(getEffectivePrice(deal));
  const outAirport = deal.destinationAirport;
  const retAirport = deal.returnAirport || deal.destinationAirport;
  const isMixed = deal.dealType === 'mixed_oneway';
  const typeTag = isMixed ? '🧩 Ghép 2 vé 1 chiều' : '🎫 Khứ hồi';

  const lines = [
    `#${idx + 1} · ${price} (${deal.tripLabel} · ${typeTag})`,
    `• Đi: ${formatDateShort(deal.departDate)} ${deal.departTime || ''} (SGN → ${outAirport})`,
    `• Về: ${formatDateShort(deal.returnDate)} ${deal.returnTime || ''} (${retAirport} → SGN)`,
    `• Hãng: ${deal.airlineName}`,
  ];

  if (isMixed && deal.outboundLeg && deal.returnLeg) {
    lines.push(
      `• Giá tách: Đi ${formatVnd(deal.outboundLeg.priceVnd)} + Về ${formatVnd(
        deal.returnLeg.priceVnd
      )}`
    );
    lines.push(`• Đặt đi: ${deal.outboundLeg.links.googleFlights}`);
    lines.push(`• Đặt về: ${deal.returnLeg.links.googleFlights}`);
  } else {
    const url = deal.liveVerification?.googleFlightsUrl || deal.links.googleFlights;
    lines.push(`• Đặt vé: ${url}`);
  }

  return lines.join('\n');
}

export function buildZaloMessage(evalResult, snapshot) {
  const appUrl = (process.env.APP_URL || '').trim();
  const demoTag = snapshot.mode === 'demo' ? ' [DEMO]' : '';
  const best = evalResult.bestDeal;
  const bestPrice = formatVnd(evalResult.bestPrice);

  const header = [
    `✈️ Saleflight 2027${demoTag} — Săn được vé rẻ nhất!`,
    `🔥 ${evalResult.reason}`,
    `💰 Giá tốt nhất hiện tại: ${bestPrice} (${best.tripLabel})`,
  ].join('\n');

  const footer = appUrl ? `\n\n📱 Mở PWA Saleflight 2027:\n${appUrl}` : '';

  const blocks = [];
  for (let idx = 0; idx < evalResult.featuredDeals.length; idx++) {
    const block = formatDealBlockForZalo(evalResult.featuredDeals[idx], idx);
    const candidate = `${header}\n\n${[...blocks, block].join('\n\n')}${footer}`;
    if (candidate.length <= ZALO_MAX_TEXT_LENGTH) {
      blocks.push(block);
    } else if (blocks.length === 0) {
      // Đảm bảo luôn gửi ít nhất deal #1 dù URL dài
      return `${candidate.slice(0, ZALO_MAX_TEXT_LENGTH - 3)}...`;
    } else {
      break;
    }
  }

  return `${header}\n\n${blocks.join('\n\n')}${footer}`.trim();
}

async function sendZaloBot(text) {
  const token = (process.env.ZALO_BOT_TOKEN || '').trim();
  const chatIds = getZaloChatIds();
  if (!token || chatIds.length === 0) return false;

  const apiBase = getZaloApiBase();
  const endpoint = `${apiBase}/bot${token}/sendMessage`;
  const safeText = text.length > ZALO_MAX_TEXT_LENGTH ? `${text.slice(0, ZALO_MAX_TEXT_LENGTH - 3)}...` : text;

  const failedChats = [];

  for (const chatId of chatIds) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: safeText,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || data?.ok === false) {
      const detail =
        data?.description || data?.message || (data ? JSON.stringify(data) : res.statusText);
      const code = data?.error_code ? ` (code ${data.error_code})` : '';
      failedChats.push(`chat_id=${chatId}: HTTP ${res.status}${code} - ${detail}`);
    }
  }

  if (failedChats.length > 0) {
    throw new Error(failedChats.join('; '));
  }

  return true;
}

export async function fetchZaloChatIdsFromUpdates() {
  const token = (process.env.ZALO_BOT_TOKEN || '').trim();
  if (!token) {
    throw new Error('Thiếu ZALO_BOT_TOKEN trong .env hoặc biến môi trường.');
  }

  const apiBase = getZaloApiBase();
  const endpoint = `${apiBase}/bot${token}/getUpdates`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeout: 30 }),
    signal: AbortSignal.timeout(20000),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || data?.ok === false) {
    const detail =
      data?.description || data?.message || (data ? JSON.stringify(data) : res.statusText);
    throw new Error(`Zalo getUpdates HTTP ${res.status}: ${detail}`);
  }

  const rawResult = data?.result;
  const list = Array.isArray(rawResult) ? rawResult : rawResult ? [rawResult] : [];
  const found = new Map();

  for (const item of list) {
    const msg = item?.message || item?.edited_message || item;
    const chatId = msg?.chat?.id || msg?.chat_id || msg?.from?.id || item?.chat_id;
    if (!chatId) continue;
    const name =
      msg?.from?.display_name ||
      msg?.from?.name ||
      msg?.chat?.title ||
      msg?.from?.username ||
      'Người dùng Zalo';
    found.set(String(chatId), {
      chatId: String(chatId),
      name,
      lastText: msg?.text || '',
    });
  }

  return { raw: data, chats: Array.from(found.values()) };
}

export function getConfiguredChannels() {
  const token = (process.env.ZALO_BOT_TOKEN || '').trim();
  const chatIds = getZaloChatIds();
  return token && chatIds.length > 0 ? ['zalo'] : [];
}

async function appendNotificationFeed({ evalResult, snapshot, zaloConfigured, zaloStatus, zaloError }) {
  const feed = await readNotificationFeed();
  const nowIso = new Date().toISOString();
  const dedupeKey = `${evalResult.triggerType}|${evalResult.bestDeal.id}|${evalResult.bestPrice}|${zaloStatus}`;

  const entry = {
    id: `notif_${Date.now()}_${evalResult.bestDeal.id.slice(0, 24)}`,
    dedupeKey,
    createdAt: nowIso,
    type: evalResult.triggerType || 'first_milestone',
    title: evalResult.reason,
    reason: evalResult.reason,
    bestPriceVnd: evalResult.bestPrice,
    targetPriceVnd: evalResult.targetPriceVnd,
    mode: snapshot.mode || 'live',
    zaloStatus, // 'sent' | 'not_configured' | 'failed'
    zaloError: zaloError || null,
    deals: evalResult.featuredDeals.map(serializeDealForFeed),
  };

  let items = [...feed.items];
  // Tránh lặp lại liên tiếp cùng một thông báo giống hệt nhau (ví dụ khi chưa cấu hình Zalo Bot)
  if (evalResult.triggerType !== 'manual_test' && items[0]?.dedupeKey === dedupeKey) {
    items[0] = { ...entry, id: items[0].id };
  } else {
    items = [entry, ...items].slice(0, CONFIG.notifications.maxStoredNotifications || 50);
  }

  const nextBest =
    feed.lastNotifiedBestPriceVnd === null
      ? evalResult.bestPrice
      : Math.min(feed.lastNotifiedBestPriceVnd, evalResult.bestPrice);

  const nextFeed = {
    schemaVersion: 1,
    updatedAt: nowIso,
    channel: 'zalo',
    zaloConfigured,
    targetPriceVnd: evalResult.targetPriceVnd,
    lastNotifiedBestPriceVnd: nextBest,
    lastZaloSentAt: zaloStatus === 'sent' ? nowIso : feed.lastZaloSentAt,
    items,
  };

  await writeNotificationFeed(nextFeed);
  return nextFeed;
}

export async function evaluateAndNotify(snapshot, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const force =
    Boolean(options.force) || String(process.env.NOTIFY_FORCE || '').toLowerCase() === 'true';

  const channels = getConfiguredChannels();
  const zaloConfigured = channels.includes('zalo');
  const alertState = await readAlertState();
  const evalResult = evaluateTrigger(snapshot, alertState, { force });

  if (!evalResult.shouldNotify) {
    // Vẫn đồng bộ metadata cơ bản trong notifications.json (không thêm item mới) nếu không phải dryRun
    if (!dryRun && snapshot.mode === 'live') {
      const feed = await readNotificationFeed();
      await writeNotificationFeed({
        ...feed,
        updatedAt: new Date().toISOString(),
        channel: 'zalo',
        zaloConfigured,
        targetPriceVnd: evalResult.targetPriceVnd,
      });
    }

    return {
      ...evalResult,
      configuredChannels: channels,
      sentChannels: [],
      errors: [],
    };
  }

  const zaloMessage = buildZaloMessage(evalResult, snapshot);

  if (dryRun) {
    return {
      ...evalResult,
      configuredChannels: channels,
      sentChannels: [],
      errors: [],
      previewZalo: zaloMessage,
      dryRun: true,
    };
  }

  const sentChannels = [];
  const errors = [];
  let zaloStatus = 'not_configured';
  let zaloError = null;

  if (zaloConfigured) {
    try {
      const ok = await sendZaloBot(zaloMessage);
      if (ok) {
        sentChannels.push('zalo');
        zaloStatus = 'sent';
      }
    } catch (err) {
      zaloStatus = 'failed';
      zaloError = err.message;
      errors.push(`zalo: ${err.message}`);
    }
  }

  // Ghi nhận vào public/data/notifications.json để hiển thị trên mục Thông báo của PWA
  if (snapshot.mode === 'live' || force) {
    await appendNotificationFeed({
      evalResult,
      snapshot,
      zaloConfigured,
      zaloStatus,
      zaloError,
    });
  }

  // Chỉ cập nhật alert-state.json khi chạy dữ liệu live và đã gửi Zalo Bot thành công
  if (sentChannels.includes('zalo') && snapshot.mode === 'live') {
    const mergedKeys = Array.from(
      new Set([
        ...(alertState.notifiedDealKeys || []),
        ...evalResult.featuredDeals.map(getDealNotifyKey),
      ])
    ).slice(-120);

    const nextBest =
      alertState.lastNotifiedBestPriceVnd === null
        ? evalResult.bestPrice
        : Math.min(alertState.lastNotifiedBestPriceVnd, evalResult.bestPrice);

    await writeAlertState({
      lastNotifiedBestPriceVnd: nextBest,
      lastNotifiedDealId: evalResult.bestDeal.id,
      notifiedDealKeys: mergedKeys,
      lastSentAt: new Date().toISOString(),
      lastReason: evalResult.reason,
    });
  }

  const skippedReason = !zaloConfigured
    ? 'Đã ghi nhận thông báo cho PWA nhưng chưa cấu hình Zalo Bot (ZALO_BOT_TOKEN & ZALO_CHAT_ID).'
    : null;

  return {
    ...evalResult,
    configuredChannels: channels,
    sentChannels,
    skippedReason,
    errors,
  };
}

// Cho phép chạy trực tiếp từ CLI:
// - `node scripts/notify.mjs --dry-run --test` (xem trước tin nhắn Zalo Bot)
// - `node scripts/notify.mjs --test` (gửi thử thật qua Zalo Bot)
// - `node scripts/notify.mjs --get-chat-id` (lấy ZALO_CHAT_ID sau khi nhắn tin cho Bot)
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    await loadEnvFileIfDirect();

    if (process.argv.includes('--get-chat-id')) {
      console.log('[Zalo Bot] Đang gọi getUpdates để tìm ZALO_CHAT_ID...');
      const { chats, raw } = await fetchZaloChatIdsFromUpdates();
      if (chats.length === 0) {
        console.log(
          '[Zalo Bot] Chưa thấy tin nhắn mới nào. Hãy mở Zalo, nhắn 1 tin bất kỳ tới Bot của bạn rồi chạy lại lệnh này.'
        );
        console.log('Phản hồi thô:', JSON.stringify(raw));
        return;
      }
      console.log('[Zalo Bot] Tìm thấy danh sách Chat ID:');
      for (const c of chats) {
        console.log(`  - ZALO_CHAT_ID=${c.chatId} (${c.name}${c.lastText ? `: "${c.lastText}"` : ''})`);
      }
      return;
    }

    const dryRun = process.argv.includes('--dry-run');
    const force = process.argv.includes('--test') || process.argv.includes('--force');

    let snapshot = null;
    if (isFirebaseConfigured()) {
      snapshot = await readFlightSnapshotFromRtdb({ includeOneWay: false }).catch(() => null);
    }
    if (!snapshot) {
      snapshot = JSON.parse(await fs.readFile(FLIGHTS_FILE, 'utf8'));
    }
    const res = await evaluateAndNotify(snapshot, { dryRun, force });

    if (dryRun) {
      console.log(
        '[Zalo Notify Dry-Run] Trigger:',
        res.shouldNotify,
        '| Reason:',
        res.reason || res.skippedReason
      );
      if (res.previewZalo) {
        console.log(
          '\n--- NỘI DUNG TIN NHẮN ZALO BOT XEM TRƯỚC ---\n' +
            res.previewZalo +
            '\n--------------------------------------------'
        );
      }
      return;
    }

    if (res.sentChannels.length > 0) {
      console.log(`[Zalo Notify] Đã gửi thông báo qua Zalo Bot (${res.reason}).`);
    } else {
      console.log(`[Zalo Notify] Chưa gửi Zalo Bot: ${res.skippedReason || 'Không thành công.'}`);
    }
    if (res.errors.length > 0) {
      for (const e of res.errors) console.error(`[Zalo Notify Error] ${e}`);
      process.exitCode = 1;
    }
  })().catch((err) => {
    console.error('[Zalo Notify] Lỗi:', err);
    process.exitCode = 1;
  });
}
