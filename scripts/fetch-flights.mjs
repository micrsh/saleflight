import { getDefaultTargetMonth, isValidMonthKey } from './config.mjs';
import { loadEnvFile } from './firebase-rtdb.mjs';
import { syncMonthData } from './serpapi-client.mjs';

function parseCliArgs(argv) {
  const args = {
    monthKey: '',
    demo: false,
    includeCalendar: true,
    forceFlights: false,
    forceCalendar: false,
    calendarOnly: false,
    writeLocal: false,
  };

  for (const token of argv) {
    if (token === '--demo') args.demo = true;
    else if (token === '--force') {
      args.forceFlights = true;
      args.forceCalendar = true;
    } else if (token === '--force-flights') args.forceFlights = true;
    else if (token === '--force-calendar') args.forceCalendar = true;
    else if (token === '--calendar-only') args.calendarOnly = true;
    else if (token === '--no-calendar') args.includeCalendar = false;
    else if (token === '--calendar') args.includeCalendar = true;
    else if (token === '--local') args.writeLocal = true;
    else if (token.startsWith('--month=')) {
      args.monthKey = token.slice('--month='.length).trim();
    }
  }

  return args;
}

async function main() {
  await loadEnvFile();
  const cli = parseCliArgs(process.argv.slice(2));
  const monthKey = cli.monthKey || getDefaultTargetMonth();

  if (!isValidMonthKey(monthKey)) {
    throw new Error(`Tháng không hợp lệ: "${monthKey}". Dùng định dạng --month=YYYY-MM`);
  }

  const mode = cli.calendarOnly ? 'calendar' : cli.includeCalendar ? 'both' : 'flights';
  console.log(
    `[Saleflight] Bắt đầu ${cli.demo ? 'tạo dữ liệu DEMO' : 'quét SerpApi'} tháng ${monthKey} (mode=${mode})...`
  );

  const result = await syncMonthData({
    monthKey,
    mode,
    includeCalendar: cli.includeCalendar,
    forceFlights: cli.forceFlights,
    forceCalendar: cli.forceCalendar,
    demoMode: cli.demo,
    writeLocal: cli.writeLocal || cli.demo,
  });

  const stats = result.bundle?.meta?.stats || {};
  console.log(
    `[Saleflight] Hoàn tất ${monthKey}: ${stats.dealsCount || 0} combo T6→CN (${stats.outboundCount || 0} chiều đi, ${stats.returnCount || 0} chiều về, ${result.bundle?.calendar?.days?.length || 0} ngày lịch giá).`
  );
  console.log(
    `[Saleflight] Quota đã dùng lần này: ${result.quotaUsed} | Tái dùng cache: ${result.cacheHits}`
  );
  if (result.quota) {
    console.log(
      `[Saleflight] SerpApi Quota còn lại: ${result.quota.totalSearchesLeft}/${result.quota.searchesPerMonth} (${result.quota.planName})`
    );
  }
  if (result.errors?.length) {
    console.warn('[Saleflight] Cảnh báo lỗi một phần:', result.errors);
  }
}

main().catch((err) => {
  console.error('[Saleflight] Lỗi:', err.message);
  process.exitCode = 1;
});
