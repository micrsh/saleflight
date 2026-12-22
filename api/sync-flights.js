import { CONFIG, getDefaultTargetMonth, isValidMonthKey } from '../scripts/config.mjs';
import {
  isFirebaseWriteConfigured,
  readIndexFromRtdb,
  rtdbGet,
  rtdbPut,
} from '../scripts/firebase-rtdb.mjs';
import {
  fetchSerpApiAccount,
  inspectMonthCacheStatus,
  isSerpApiConfigured,
  syncMonthData,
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

function getQueryParam(req, name) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    return url.searchParams.get(name);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.end();
    return;
  }

  const serpConfigured = isSerpApiConfigured();
  const firebaseReady = isFirebaseWriteConfigured();
  const defaultMonth = getDefaultTargetMonth();

  if (method === 'GET') {
    const requestedMonth = String(getQueryParam(req, 'month') || '').trim();
    const monthKey = isValidMonthKey(requestedMonth) ? requestedMonth : defaultMonth;

    try {
      const [quota, cacheStatus, indexData, syncState] = await Promise.all([
        serpConfigured ? fetchSerpApiAccount().catch(() => null) : Promise.resolve(null),
        inspectMonthCacheStatus(monthKey).catch(() => null),
        firebaseReady ? readIndexFromRtdb().catch(() => null) : Promise.resolve(null),
        firebaseReady
          ? rtdbGet('private/syncState', { requireAuth: true }).catch(() => null)
          : Promise.resolve(null),
      ]);

      const lockStartedMs = Date.parse(syncState?.startedAt || '');
      const inProgress = Boolean(
        syncState?.status === 'running' &&
          Number.isFinite(lockStartedMs) &&
          Date.now() - lockStartedMs < CONFIG.serpapi.syncLockTtlMs
      );

      // Không trả raw serpCache ra frontend
      const safeCacheStatus = cacheStatus
        ? {
            monthKey: cacheStatus.monthKey,
            weekendCount: cacheStatus.weekendCount,
            totalFlightQueries: cacheStatus.totalFlightQueries,
            freshFlightQueries: cacheStatus.freshFlightQueries,
            estimatedFlightQuota: cacheStatus.estimatedFlightQuota,
            estimatedForceFlightQuota: cacheStatus.estimatedForceFlightQuota,
            calendarFetchedAt: cacheStatus.calendarFetchedAt,
            calendarCacheFresh: cacheStatus.calendarCacheFresh,
            estimatedCalendarQuota: cacheStatus.estimatedCalendarQuota,
            lastSyncedAt: cacheStatus.lastSyncedAt,
            syncedToday: cacheStatus.syncedToday,
          }
        : null;

      sendJson(res, 200, {
        configured: serpConfigured,
        firebaseConfigured: firebaseReady,
        defaultMonth,
        monthKey,
        inProgress,
        quota: quota || indexData?.quota || null,
        cacheStatus: safeCacheStatus,
        cachedMonths: indexData?.months || {},
      });
    } catch (err) {
      sendJson(res, 500, {
        configured: serpConfigured,
        error: `Không kiểm tra được trạng thái SerpApi: ${err.message}`,
      });
    }
    return;
  }

  if (method === 'POST') {
    if (!serpConfigured) {
      sendJson(res, 503, {
        ok: false,
        configured: false,
        error: 'Server chưa cấu hình SERPAPI_API_KEY để đồng bộ dữ liệu Google Flights.',
      });
      return;
    }

    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Payload JSON không hợp lệ.' });
      return;
    }

    const rawMonth = String(body.monthKey || defaultMonth).trim();
    if (!isValidMonthKey(rawMonth)) {
      sendJson(res, 400, {
        ok: false,
        error: `Tháng mục tiêu không hợp lệ (${rawMonth}). Định dạng đúng là YYYY-MM.`,
      });
      return;
    }

    const mode = ['flights', 'calendar', 'both'].includes(body.mode) ? body.mode : 'both';
    const includeCalendar = body.includeCalendar !== false;
    const forceFlights = Boolean(body.forceFlights);
    const forceCalendar = Boolean(body.forceCalendar);

    // Chặn chạy song song khi có tiến trình đồng bộ đang xử lý
    if (firebaseReady) {
      const existingLock = await rtdbGet('private/syncState', { requireAuth: true }).catch(
        () => null
      );
      const lockStartedMs = Date.parse(existingLock?.startedAt || '');
      if (
        existingLock?.status === 'running' &&
        Number.isFinite(lockStartedMs) &&
        Date.now() - lockStartedMs < CONFIG.serpapi.syncLockTtlMs
      ) {
        sendJson(res, 409, {
          ok: false,
          inProgress: true,
          error: 'Đang có một phiên đồng bộ khác đang chạy. Vui lòng đợi vài giây.',
        });
        return;
      }

      await rtdbPut('private/syncState', {
        status: 'running',
        monthKey: rawMonth,
        mode,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        lastError: null,
      }).catch(() => {});
    }

    try {
      const result = await syncMonthData({
        monthKey: rawMonth,
        mode,
        includeCalendar,
        forceFlights,
        forceCalendar,
        demoMode: false,
      });

      if (firebaseReady) {
        await rtdbPut('private/syncState', {
          status: 'completed',
          monthKey: rawMonth,
          mode,
          startedAt: null,
          finishedAt: new Date().toISOString(),
          lastQuotaUsed: result.quotaUsed,
          lastError: null,
        }).catch(() => {});
      }

      sendJson(res, 200, {
        ok: true,
        monthKey: result.monthKey,
        mode,
        quotaUsed: result.quotaUsed,
        cacheHits: result.cacheHits,
        errors: result.errors || [],
        quota: result.quota,
        bundle: result.bundle,
        history: result.history,
        index: result.index,
      });
    } catch (err) {
      if (firebaseReady) {
        await rtdbPut('private/syncState', {
          status: 'failed',
          monthKey: rawMonth,
          mode,
          startedAt: null,
          finishedAt: new Date().toISOString(),
          lastError: err.message,
        }).catch(() => {});
      }

      const status = err.code === 'QUOTA_EXCEEDED' ? 429 : 502;
      sendJson(res, status, {
        ok: false,
        code: err.code || 'SYNC_FAILED',
        quota: err.quota || null,
        error: err.message || 'Đồng bộ dữ liệu SerpApi thất bại.',
      });
    }
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  sendJson(res, 405, { ok: false, error: `Method ${method} không được hỗ trợ.` });
}
