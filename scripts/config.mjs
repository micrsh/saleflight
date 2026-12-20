export const CONFIG = {
  route: {
    origin: 'SGN',
    originName: 'TP.HCM (Tân Sơn Nhất)',
    destinations: ['BKK', 'DMK'],
    destinationNames: {
      BKK: 'Bangkok (Suvarnabhumi)',
      DMK: 'Bangkok (Don Mueang)',
    },
  },
  year: 2027,
  currency: 'VND',
  timezoneOffsetHours: 7, // UTC+7 (Asia/Ho_Chi_Minh & Asia/Bangkok)

  // Lịch bay cuối tuần được phép (chỉ quét & săn vé theo đúng 4 cặp ngày này)
  // JS UTC day-of-week: 0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7
  weekend: {
    allowedOutboundDays: [4, 5], // Thứ 5, Thứ 6
    allowedReturnDays: [0, 1, 2], // Chủ Nhật, Thứ 2, Thứ 3
    schedules: [
      { id: 'fri-sun', label: 'T6 → CN', departDow: 5, returnDow: 0, nights: 2, priority: true },
      { id: 'thu-sun', label: 'T5 → CN', departDow: 4, returnDow: 0, nights: 3, priority: false },
      { id: 'fri-mon', label: 'T6 → T2', departDow: 5, returnDow: 1, nights: 3, priority: false },
      { id: 'fri-tue', label: 'T6 → T3', departDow: 5, returnDow: 2, nights: 4, priority: false },
    ],
  },

  // Lưu toàn bộ vé lấy được từ API (1–10 đêm), đồng thời gắn nhãn 4 lịch cuối tuần để lọc/ưu tiên
  preferredNights: [2, 3, 4],
  minStoredNights: 1,
  maxStoredNights: 10,

  // Cấu hình ghép tự động 2 vé 1 chiều (Mix & Match)
  oneWayCombo: {
    enabled: true,
    allowMixedAirports: true, // Cho phép đi BKK về DMK (hoặc ngược lại) nếu rẻ hơn
    allowMixedAirlines: true, // Cho phép ghép khác hãng (VD: đi Vietjet + về AirAsia)
    nightsToCombine: [2, 3, 4], // Ghép tự động các cặp 2, 3, 4 đêm (bao gồm 4 lịch cuối tuần lẫn ngày khác)
    maxCombosStored: 350,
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

  // Ngưỡng giá khứ hồi mục tiêu gợi ý mặc định (VND)
  defaultTargetPriceVnd: 2500000,

  // Cấu hình gửi thông báo tự động qua Zalo Bot khi quét thấy vé rẻ nhất
  notifications: {
    // Mặc định gửi báo khi giá <= ngưỡng này (có thể ghi đè bằng biến môi trường ALERT_TARGET_PRICE_VND)
    defaultAlertTargetPriceVnd: 2500000,
    // Chỉ báo "phá đáy mới" nếu rẻ hơn kỷ lục trước tối thiểu số tiền này (tránh spam khi lệch vài nghìn)
    minPriceDropVnd: 50000,
    // Số deal rẻ nhất tối đa hiển thị trong 1 tin nhắn thông báo
    maxDealsInMessage: 3,
    // Số bản ghi lịch sử thông báo tối đa lưu trong public/data/notifications.json để hiển thị trên PWA
    maxStoredNotifications: 50,
    // Base URL mặc định của Zalo Bot Platform API
    defaultZaloApiBase: 'https://bot-api.zaloplatforms.com',
  },

  // Bảng tên hãng hàng không phổ biến trên chặng SGN ↔ BKK/DMK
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
    WE: 'Thai Smile',
  },
};

export function getAirlineName(code) {
  if (!code) return 'Hãng bay';
  const upper = String(code).toUpperCase();
  return CONFIG.airlines[upper] || upper;
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function getIsoWeekday(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatDateWithWeekdayVi(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  const dow = WEEKDAYS_VI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dow}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function matchWeekendSchedule(departDate, returnDate, nights) {
  const depDow = getIsoWeekday(departDate);
  const retDow = getIsoWeekday(returnDate);
  if (depDow === null || retDow === null) return null;

  return (
    CONFIG.weekend.schedules.find(
      (s) => s.departDow === depDow && s.returnDow === retDow && s.nights === nights
    ) || null
  );
}

export function isAllowedOneWayDate(isoDate, direction) {
  const dow = getIsoWeekday(isoDate);
  if (dow === null) return false;
  const allowed =
    direction === 'outbound'
      ? CONFIG.weekend.allowedOutboundDays
      : CONFIG.weekend.allowedReturnDays;
  return allowed.includes(dow);
}
