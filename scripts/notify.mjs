import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';
import { CONFIG, formatDateWithWeekdayVi, matchWeekendSchedule } from './config.mjs';
import {
  isFirebaseConfigured,
  isFirebaseWriteConfigured,
  readFlightSnapshotFromRtdb,
  rtdbDelete,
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

function getEffectivePrice(deal) {
  return deal.priceVnd;
}

function formatDateTimeVi(isoTimestamp) {
  const dt = isoTimestamp ? new Date(isoTimestamp) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(dt);
}

function getAppUrl() {
  return (process.env.APP_URL || '').trim();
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
  const schedule =
    deal.weekendScheduleId && deal.weekendScheduleLabel
      ? {
          id: deal.weekendScheduleId,
          label: deal.weekendScheduleLabel,
          priority: Boolean(deal.isPriorityWeekend),
        }
      : matchWeekendSchedule(deal.departDate, deal.returnDate, deal.nights);

  return {
    id: deal.id,
    dealType: deal.dealType || 'roundtrip',
    priceVnd: getEffectivePrice(deal),
    tripLabel: deal.tripLabel,
    weekendScheduleId: schedule?.id || null,
    weekendScheduleLabel: schedule?.label || null,
    isPriorityWeekend: Boolean(schedule?.priority),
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
  };
}

function getDealWeekendSchedule(deal) {
  if (deal.weekendScheduleId) {
    return {
      id: deal.weekendScheduleId,
      label: deal.weekendScheduleLabel || '',
      priority: Boolean(deal.isPriorityWeekend),
    };
  }
  return matchWeekendSchedule(deal.departDate, deal.returnDate, deal.nights);
}

export function pickBestCandidates(deals) {
  if (!Array.isArray(deals) || deals.length === 0) return [];

  const weekendDeals = deals.filter((d) => Boolean(getDealWeekendSchedule(d)));
  if (weekendDeals.length === 0) return [];

  const tiers = [
    weekendDeals.filter((d) => d.isIdealTime && d.isDirect),
    weekendDeals.filter((d) => d.isDirect),
    weekendDeals,
  ];

  const chosen = tiers.find((list) => list.length > 0) || [];
  return [...chosen].sort((a, b) => {
    const priA = getDealWeekendSchedule(a)?.priority ? 1 : 0;
    const priB = getDealWeekendSchedule(b)?.priority ? 1 : 0;
    if (priA !== priB) return priB - priA;
    return getEffectivePrice(a) - getEffectivePrice(b);
  });
}

export function evaluateTrigger(snapshot, alertState, options = {}) {
  const targetPriceVnd = Number(
    options.targetPriceVnd ||
      process.env.ALERT_TARGET_PRICE_VND ||
      CONFIG.notifications.defaultAlertTargetPriceVnd
  );
  const minDropVnd = Number(options.minDropVnd ?? CONFIG.notifications.minPriceDropVnd);
  const force = Boolean(options.force);
  const notifyOnCronComplete = options.notifyOnCronComplete !== false;

  const candidates = pickBestCandidates(snapshot?.deals || []);
  if (candidates.length === 0) {
    if (notifyOnCronComplete) {
      return {
        shouldNotify: true,
        isDealAlert: false,
        triggerType: 'cron_update',
        reason: 'Đã cập nhật giá vé mới nhất',
        skippedReason: null,
        bestDeal: null,
        bestPrice: null,
        targetPriceVnd,
        featuredDeals: [],
      };
    }

    return {
      shouldNotify: false,
      isDealAlert: false,
      triggerType: null,
      reason: null,
      skippedReason: 'Không có deal nào trong snapshot để đánh giá.',
      bestDeal: null,
      bestPrice: null,
      targetPriceVnd,
      featuredDeals: [],
    };
  }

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
    if (notifyOnCronComplete) {
      return {
        shouldNotify: true,
        isDealAlert: false,
        triggerType: 'cron_update',
        reason: 'Đã cập nhật giá vé mới nhất',
        skippedReason: null,
        bestDeal,
        bestPrice,
        targetPriceVnd,
        featuredDeals: [bestDeal],
      };
    }

    return {
      shouldNotify: false,
      isDealAlert: false,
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
    isDealAlert: true,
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
  const departTimeStr = deal.departTime ? ` · ${deal.departTime}` : '';
  const returnTimeStr = deal.returnTime ? ` · ${deal.returnTime}` : '';
  const prefix = typeof idx === 'number' ? `#${idx + 1} · ` : '';

  return [
    `${prefix}${price} · ${deal.airlineName}`,
    `• Đi: ${formatDateWithWeekdayVi(deal.departDate)}${departTimeStr} (SGN → ${outAirport})`,
    `• Về: ${formatDateWithWeekdayVi(deal.returnDate)}${returnTimeStr} (${retAirport} → SGN)`,
  ].join('\n');
}

export function buildZaloMessage(evalResult, snapshot) {
  const demoTag = snapshot.mode === 'demo' ? ' [DEMO]' : '';
  const updatedAtLabel = formatDateTimeVi(snapshot.updatedAt);
  const appUrl = getAppUrl();
  const footer = appUrl ? `\n\n👉 Vào app kiểm tra giá: ${appUrl}` : '';

  if (evalResult.triggerType === 'cron_update') {
    const lines = [
      `🔄 Saleflight 2027${demoTag} — Đã cập nhật giá mới nhất`,
      `🕒 Thời điểm: ${updatedAtLabel} (giờ VN)`,
    ];

    if (evalResult.bestDeal) {
      lines.push(
        `Chưa có deal mới chạm ngưỡng ≤ ${formatVnd(evalResult.targetPriceVnd)}.`,
        '',
        'Giá cuối tuần rẻ nhất hiện tại:',
        formatDealBlockForZalo(evalResult.bestDeal, null)
      );
    } else {
      lines.push('Hệ thống đã hoàn tất quét dữ liệu mới nhất. Mời bạn mở app để kiểm tra giá vé.');
    }

    const body = `${lines.join('\n')}${footer}`.trim();
    return body.length <= ZALO_MAX_TEXT_LENGTH
      ? body
      : `${body.slice(0, ZALO_MAX_TEXT_LENGTH - 3)}...`;
  }

  const header = [
    `✈️ Saleflight 2027${demoTag} — Vé rẻ cuối tuần`,
    `🔥 ${evalResult.reason}`,
    `🕒 Cập nhật: ${updatedAtLabel} (giờ VN)`,
  ].join('\n');

  const blocks = [];
  for (let idx = 0; idx < evalResult.featuredDeals.length; idx++) {
    const block = formatDealBlockForZalo(evalResult.featuredDeals[idx], idx);
    const candidate = `${header}\n\n${[...blocks, block].join('\n\n')}${footer}`;
    if (candidate.length <= ZALO_MAX_TEXT_LENGTH) {
      blocks.push(block);
    } else if (blocks.length === 0) {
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

export function isWebPushConfigured() {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  return Boolean(pub && priv && isFirebaseWriteConfigured());
}

function getVapidSubject() {
  const custom = (process.env.VAPID_SUBJECT || '').trim();
  if (custom) return custom;
  const appUrl = getAppUrl();
  if (appUrl && /^https:\/\//i.test(appUrl)) return appUrl;
  return 'mailto:saleflight@example.com';
}

export function buildWebPushPayload(evalResult, snapshot) {
  const demoTag = snapshot.mode === 'demo' ? ' [DEMO]' : '';
  const best = evalResult.bestDeal;
  const updatedAtLabel = formatDateTimeVi(snapshot.updatedAt);

  if (evalResult.triggerType === 'cron_update') {
    const title = `🔄 Saleflight${demoTag} — Đã cập nhật giá mới nhất`;
    const body = best
      ? `Rẻ nhất: ${formatVnd(evalResult.bestPrice)} (${best.airlineName}) · Đi ${formatDateWithWeekdayVi(
          best.departDate
        )}\nCập nhật lúc ${updatedAtLabel}`
      : `Hệ thống đã cập nhật giá lúc ${updatedAtLabel}. Nhấn để mở app kiểm tra.`;

    return {
      title,
      body,
      url: '/?openNotifications=1',
      tag: `saleflight-cron-${Date.now()}`,
      type: 'cron_update',
    };
  }

  const title = best
    ? `🔥 Saleflight${demoTag}: ${formatVnd(evalResult.bestPrice)} (${best.airlineName})`
    : `✈️ Saleflight${demoTag} — ${evalResult.reason}`;
  const body = best
    ? `${evalResult.reason}\nĐi ${formatDateWithWeekdayVi(best.departDate)}${
        best.departTime ? ` ${best.departTime}` : ''
      } · Về ${formatDateWithWeekdayVi(best.returnDate)}${best.returnTime ? ` ${best.returnTime}` : ''}`
    : evalResult.reason;

  return {
    title,
    body,
    url: '/?openNotifications=1',
    tag: `saleflight-deal-${Date.now()}`,
    type: evalResult.triggerType || 'deal_alert',
  };
}

async function sendWebPushToAll(payload) {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv || !isFirebaseWriteConfigured()) {
    return { configured: false, total: 0, sent: 0, removed: 0, errors: [] };
  }

  webpush.setVapidDetails(getVapidSubject(), pub, priv);

  const rawSubs = await rtdbGet('private/pushSubscriptions', { requireAuth: true }).catch(() => null);
  if (!rawSubs || typeof rawSubs !== 'object') {
    return { configured: true, total: 0, sent: 0, removed: 0, errors: [] };
  }

  const entries = Object.entries(rawSubs).filter(
    ([, item]) => item && typeof item === 'object' && item.endpoint && item.keys?.p256dh && item.keys?.auth
  );

  if (entries.length === 0) {
    return { configured: true, total: 0, sent: 0, removed: 0, errors: [] };
  }

  const payloadJson = JSON.stringify(payload);
  let sent = 0;
  let removed = 0;
  const errors = [];

  await Promise.all(
    entries.map(async ([subId, item]) => {
      const subscription = {
        endpoint: item.endpoint,
        expirationTime: item.expirationTime ?? null,
        keys: {
          p256dh: item.keys.p256dh,
          auth: item.keys.auth,
        },
      };

      try {
        await webpush.sendNotification(subscription, payloadJson, {
          TTL: 86400,
          urgency: 'high',
        });
        sent += 1;
      } catch (err) {
        const statusCode = Number(err?.statusCode);
        if (statusCode === 404 || statusCode === 410) {
          // Subscription đã hết hạn hoặc người dùng đã tắt/gỡ PWA -> tự dọn khỏi Firebase
          await rtdbDelete(`private/pushSubscriptions/${subId}`).catch(() => {});
          removed += 1;
        } else {
          errors.push(`sub=${subId}: HTTP ${statusCode || 'ERR'} - ${err.message}`);
        }
      }
    })
  );

  return {
    configured: true,
    total: entries.length,
    sent,
    removed,
    errors,
  };
}

export function getConfiguredChannels() {
  const channels = [];
  const token = (process.env.ZALO_BOT_TOKEN || '').trim();
  const chatIds = getZaloChatIds();
  if (token && chatIds.length > 0) channels.push('zalo');
  if (isWebPushConfigured()) channels.push('web_push');
  return channels;
}

async function appendNotificationFeed({
  evalResult,
  snapshot,
  zaloConfigured,
  zaloStatus,
  zaloError,
  webPushStatus,
  webPushSentCount,
  messageText,
}) {
  const feed = await readNotificationFeed();
  const nowIso = new Date().toISOString();
  const bestIdPart = evalResult.bestDeal?.id || 'cron';
  const isCronUpdate = evalResult.triggerType === 'cron_update';
  const dedupeKey = isCronUpdate
    ? `${evalResult.triggerType}|${snapshot.updatedAt || nowIso}|${zaloStatus}|${webPushStatus}`
    : `${evalResult.triggerType}|${bestIdPart}|${evalResult.bestPrice ?? 'na'}|${zaloStatus}|${webPushStatus}`;

  const entry = {
    id: `notif_${Date.now()}_${bestIdPart.slice(0, 24)}`,
    dedupeKey,
    createdAt: nowIso,
    type: evalResult.triggerType || 'first_milestone',
    title: evalResult.reason,
    reason: evalResult.reason,
    messageText: messageText || null,
    bestPriceVnd: evalResult.bestPrice ?? null,
    targetPriceVnd: evalResult.targetPriceVnd,
    mode: snapshot.mode || 'live',
    zaloStatus, // 'sent' | 'not_configured' | 'failed'
    zaloError: zaloError || null,
    webPushStatus: webPushStatus || 'not_configured', // 'sent' | 'no_subscribers' | 'not_configured' | 'failed'
    webPushSentCount: Number(webPushSentCount || 0),
    deals: (evalResult.featuredDeals || []).map(serializeDealForFeed),
  };

  let items = [...feed.items];
  // Tránh lặp lại liên tiếp cùng một thông báo giống hệt nhau
  if (
    evalResult.triggerType !== 'manual_test' &&
    !isCronUpdate &&
    items[0]?.dedupeKey === dedupeKey
  ) {
    items[0] = { ...entry, id: items[0].id };
  } else {
    items = [entry, ...items].slice(0, CONFIG.notifications.maxStoredNotifications || 50);
  }

  const nextBest =
    evalResult.isDealAlert && Number.isFinite(evalResult.bestPrice)
      ? feed.lastNotifiedBestPriceVnd === null
        ? evalResult.bestPrice
        : Math.min(feed.lastNotifiedBestPriceVnd, evalResult.bestPrice)
      : feed.lastNotifiedBestPriceVnd;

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
  const webPushConfigured = channels.includes('web_push');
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
  const webPushPayload = buildWebPushPayload(evalResult, snapshot);

  if (dryRun) {
    return {
      ...evalResult,
      configuredChannels: channels,
      sentChannels: [],
      errors: [],
      previewZalo: zaloMessage,
      previewWebPush: webPushPayload,
      dryRun: true,
    };
  }

  const sentChannels = [];
  const errors = [];
  let zaloStatus = 'not_configured';
  let zaloError = null;
  let webPushStatus = 'not_configured';
  let webPushSentCount = 0;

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

  if (webPushConfigured) {
    try {
      const pushRes = await sendWebPushToAll(webPushPayload);
      webPushSentCount = pushRes.sent;
      if (pushRes.sent > 0) {
        sentChannels.push('web_push');
        webPushStatus = 'sent';
      } else if (pushRes.total === 0) {
        webPushStatus = 'no_subscribers';
      } else {
        webPushStatus = 'failed';
      }
      for (const pushErr of pushRes.errors) {
        errors.push(`web_push: ${pushErr}`);
      }
    } catch (err) {
      webPushStatus = 'failed';
      errors.push(`web_push: ${err.message}`);
    }
  }

  // Ghi nhận vào lịch sử thông báo trên PWA khi ít nhất 1 kênh (Zalo Bot hoặc Web Push) gửi thành công
  if (sentChannels.length > 0 && (snapshot.mode === 'live' || force)) {
    await appendNotificationFeed({
      evalResult,
      snapshot,
      zaloConfigured,
      zaloStatus,
      zaloError,
      webPushStatus,
      webPushSentCount,
      messageText: zaloMessage,
    });
  }

  // Chỉ cập nhật alert-state.json khi là thông báo deal HOT ở chế độ live và đã gửi thành công
  // (không ghi đè mốc kỷ lục giá đáy khi chỉ gửi thông báo hoàn tất cron job)
  if (
    sentChannels.length > 0 &&
    snapshot.mode === 'live' &&
    evalResult.isDealAlert &&
    evalResult.bestDeal
  ) {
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

  const skippedReason =
    channels.length === 0
      ? 'Chưa cấu hình kênh thông báo nào (Zalo Bot hoặc Web Push VAPID).'
      : sentChannels.length === 0 && webPushStatus === 'no_subscribers' && !zaloConfigured
        ? 'Chưa có thiết bị nào đăng ký nhận Web Push.'
        : null;

  return {
    ...evalResult,
    configuredChannels: channels,
    sentChannels,
    webPushStatus,
    webPushSentCount,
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
      if (res.previewWebPush) {
        console.log(
          '\n--- NỘI DUNG WEB PUSH PWA XEM TRƯỚC ---\n' +
            JSON.stringify(res.previewWebPush, null, 2) +
            '\n---------------------------------------'
        );
      }
      return;
    }

    if (res.sentChannels.length > 0) {
      const pushNote = res.webPushSentCount ? ` (Web Push: ${res.webPushSentCount} thiết bị)` : '';
      console.log(`[Notify] Đã gửi thông báo qua [${res.sentChannels.join(', ')}]${pushNote} (${res.reason}).`);
    } else {
      console.log(`[Notify] Chưa gửi thông báo: ${res.skippedReason || 'Không thành công.'}`);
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
