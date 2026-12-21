import { isFirebaseWriteConfigured, rtdbGet, rtdbPut } from '../scripts/firebase-rtdb.mjs';

const DEFAULT_WORKFLOW_ID = 'update-flights.yml';
const DEFAULT_COOLDOWN_MINUTES = 10;
const FAILED_RETRY_COOLDOWN_SECONDS = 60;
const DISPATCH_GRACE_MS = 45_000;
const ACTIVE_RUN_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending']);

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function getGithubToken() {
  return String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
}

function getGithubRepo() {
  const explicit = String(process.env.GITHUB_REPO || '').trim().replace(/^\/+|\/+$/g, '');
  if (explicit && explicit.includes('/')) return explicit;

  const owner = String(process.env.VERCEL_GIT_REPO_OWNER || '').trim();
  const slug = String(process.env.VERCEL_GIT_REPO_SLUG || '').trim();
  if (owner && slug) return `${owner}/${slug}`;
  return '';
}

function getWorkflowId() {
  return String(process.env.GITHUB_WORKFLOW_ID || DEFAULT_WORKFLOW_ID).trim() || DEFAULT_WORKFLOW_ID;
}

function getGithubRef() {
  return (
    String(process.env.GITHUB_REF || process.env.VERCEL_GIT_COMMIT_REF || 'main').trim() || 'main'
  );
}

function getCooldownMinutes() {
  const raw = Number(process.env.SYNC_COOLDOWN_MINUTES);
  if (Number.isFinite(raw) && raw >= 0) return raw;
  return DEFAULT_COOLDOWN_MINUTES;
}

function parseIsoMs(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function formatRemainingVi(seconds) {
  const sec = Math.max(1, Math.ceil(seconds));
  if (sec < 60) return `${sec} giây`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`;
}

function buildGithubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Saleflight-SGN-BKK-2027-PWA',
  };
}

async function fetchWorkflowRuns(repo, workflowId, token) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(
    workflowId
  )}/runs?per_page=5`;

  const res = await fetch(url, {
    method: 'GET',
    headers: buildGithubHeaders(token),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const detail = errBody?.message || res.statusText;
    throw new Error(`GitHub API HTTP ${res.status}: ${detail}`);
  }

  const data = await res.json().catch(() => null);
  return Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
}

async function dispatchWorkflow(repo, workflowId, ref, token) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(
    workflowId
  )}/dispatches`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...buildGithubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ref,
      inputs: {
        force_notify: 'false',
        skip_notify: 'true',
      },
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const detail = errBody?.message || res.statusText;
    throw new Error(`Không kích hoạt được GitHub Actions (HTTP ${res.status}): ${detail}`);
  }
}

async function computeSyncStatus({ repo, workflowId, token, cooldownMinutes }) {
  const nowMs = Date.now();
  const firebaseReady = isFirebaseWriteConfigured();

  const [syncState, meta, runsResult] = await Promise.all([
    firebaseReady
      ? rtdbGet('private/syncState', { requireAuth: true }).catch(() => null)
      : Promise.resolve(null),
    firebaseReady ? rtdbGet('meta').catch(() => null) : Promise.resolve(null),
    fetchWorkflowRuns(repo, workflowId, token)
      .then((runs) => ({ runs, error: null }))
      .catch((err) => ({ runs: null, error: err.message })),
  ]);

  const runs = runsResult.runs || [];
  const activeRun = runs.find((run) => ACTIVE_RUN_STATUSES.has(String(run.status || '').toLowerCase()));
  const latestManualRun = runs.find((run) => run.event === 'workflow_dispatch') || null;
  const latestRun = runs[0] || null;

  const stateTriggeredMs = parseIsoMs(syncState?.lastTriggeredAt);
  const manualRunCreatedMs = parseIsoMs(latestManualRun?.created_at);
  const lastTriggeredMs =
    stateTriggeredMs && manualRunCreatedMs
      ? Math.max(stateTriggeredMs, manualRunCreatedMs)
      : stateTriggeredMs || manualRunCreatedMs || null;
  const lastTriggeredAt = lastTriggeredMs ? new Date(lastTriggeredMs).toISOString() : null;

  const isRecentDispatchGrace =
    syncState?.status === 'running' &&
    stateTriggeredMs !== null &&
    nowMs - stateTriggeredMs < DISPATCH_GRACE_MS;

  const inProgress = Boolean(activeRun || isRecentDispatchGrace);

  // Kiểm tra xem lần chạy gần nhất có thất bại không
  const latestRunAfterTrigger =
    latestRun && lastTriggeredMs !== null
      ? parseIsoMs(latestRun.created_at) >= lastTriggeredMs - 5000
      : false;
  const latestRunFailed =
    !inProgress &&
    latestRunAfterTrigger &&
    latestRun?.status === 'completed' &&
    latestRun?.conclusion &&
    latestRun.conclusion !== 'success';

  const syncStateFailed =
    !inProgress &&
    syncState?.status === 'failed' &&
    (!latestRunAfterTrigger || latestRun?.conclusion !== 'success');

  let status = 'idle';
  let lastError = null;
  if (inProgress) {
    status = 'running';
  } else if (syncStateFailed) {
    status = 'failed';
    lastError = syncState.lastError || 'Đồng bộ vé thất bại.';
  } else if (latestRunFailed) {
    status = 'failed';
    lastError = `Workflow kết thúc với trạng thái: ${latestRun.conclusion}`;
  } else if (syncState?.status === 'completed' || latestRun?.conclusion === 'success') {
    status = 'completed';
  }

  // Tính cooldown (nếu lần chạy gần nhất lỗi, chỉ chờ ngắn để người dùng thử lại)
  let cooldownRemainingSec = 0;
  let nextAllowedAt = null;
  if (!inProgress && lastTriggeredMs !== null) {
    const effectiveCooldownMs =
      status === 'failed'
        ? Math.min(cooldownMinutes * 60_000, FAILED_RETRY_COOLDOWN_SECONDS * 1000)
        : cooldownMinutes * 60_000;
    const nextAllowedMs = lastTriggeredMs + effectiveCooldownMs;
    if (nextAllowedMs > nowMs) {
      cooldownRemainingSec = Math.ceil((nextAllowedMs - nowMs) / 1000);
      nextAllowedAt = new Date(nextAllowedMs).toISOString();
    }
  }

  const lastFinishedAt =
    syncState?.finishedAt ||
    (latestRun?.status === 'completed' ? latestRun.updated_at || null : null);

  return {
    configured: true,
    inProgress,
    status,
    cooldownMinutes,
    cooldownRemainingSec,
    nextAllowedAt,
    lastTriggeredAt,
    lastFinishedAt,
    lastUpdatedAt: meta?.updatedAt || syncState?.lastUpdatedAt || null,
    lastError,
    githubWarning: runsResult.error || null,
  };
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.end();
    return;
  }

  const token = getGithubToken();
  const repo = getGithubRepo();
  const workflowId = getWorkflowId();
  const ref = getGithubRef();
  const cooldownMinutes = getCooldownMinutes();
  const configured = Boolean(token && repo);

  if (method === 'GET') {
    if (!configured) {
      sendJson(res, 200, {
        configured: false,
        inProgress: false,
        status: 'unconfigured',
        cooldownMinutes,
        cooldownRemainingSec: 0,
        nextAllowedAt: null,
        lastTriggeredAt: null,
        lastFinishedAt: null,
        lastUpdatedAt: null,
        lastError: null,
      });
      return;
    }

    try {
      const info = await computeSyncStatus({ repo, workflowId, token, cooldownMinutes });
      sendJson(res, 200, info);
    } catch (err) {
      sendJson(res, 500, {
        configured: true,
        inProgress: false,
        status: 'error',
        error: `Không kiểm tra được trạng thái đồng bộ: ${err.message}`,
      });
    }
    return;
  }

  if (method === 'POST') {
    if (!configured) {
      sendJson(res, 503, {
        ok: false,
        configured: false,
        error:
          'Server chưa cấu hình GITHUB_TOKEN hoặc GITHUB_REPO trên Vercel để kích hoạt đồng bộ thủ công.',
      });
      return;
    }

    let info;
    try {
      info = await computeSyncStatus({ repo, workflowId, token, cooldownMinutes });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: `Không kiểm tra được trạng thái trước khi đồng bộ: ${err.message}`,
      });
      return;
    }

    if (info.inProgress) {
      sendJson(res, 409, {
        ok: false,
        inProgress: true,
        status: 'running',
        lastTriggeredAt: info.lastTriggeredAt,
        lastUpdatedAt: info.lastUpdatedAt,
        message: 'Hệ thống đang đồng bộ vé mới nhất, vui lòng đợi hoàn tất.',
      });
      return;
    }

    if (info.cooldownRemainingSec > 0) {
      sendJson(res, 429, {
        ok: false,
        inProgress: false,
        status: 'cooldown',
        cooldownMinutes,
        cooldownRemainingSec: info.cooldownRemainingSec,
        nextAllowedAt: info.nextAllowedAt,
        message: `Vừa đồng bộ gần đây. Vui lòng thử lại sau ${formatRemainingVi(
          info.cooldownRemainingSec
        )}.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    try {
      await dispatchWorkflow(repo, workflowId, ref, token);
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: err.message,
      });
      return;
    }

    if (isFirebaseWriteConfigured()) {
      await rtdbPut('private/syncState', {
        status: 'running',
        source: 'manual_app',
        lastTriggeredAt: nowIso,
        previousUpdatedAt: info.lastUpdatedAt || null,
        finishedAt: null,
        lastUpdatedAt: info.lastUpdatedAt || null,
        lastError: null,
      }).catch(() => {
        // Không làm hỏng phản hồi nếu chỉ lỗi ghi trạng thái phụ trợ
      });
    }

    const cooldownSeconds = Math.round(cooldownMinutes * 60);
    const nextAllowedAt =
      cooldownSeconds > 0 ? new Date(Date.now() + cooldownSeconds * 1000).toISOString() : null;

    sendJson(res, 202, {
      ok: true,
      configured: true,
      inProgress: true,
      status: 'running',
      triggeredAt: nowIso,
      previousUpdatedAt: info.lastUpdatedAt || null,
      cooldownMinutes,
      cooldownRemainingSec: cooldownSeconds,
      nextAllowedAt,
      message: 'Đã gửi yêu cầu đồng bộ vé mới nhất (~1 phút).',
    });
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  sendJson(res, 405, { ok: false, error: `Method ${method} không được hỗ trợ.` });
}
