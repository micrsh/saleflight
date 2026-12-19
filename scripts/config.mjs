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

  // Độ dài chuyến đi mặc định: 3 ngày 2 đêm (2 đêm) hoặc 4 ngày 3 đêm (3 đêm)
  preferredNights: [2, 3],
  minStoredNights: 1,
  maxStoredNights: 10,

  // Cấu hình ghép tự động 2 vé 1 chiều (Mix & Match)
  oneWayCombo: {
    enabled: true,
    allowMixedAirports: true, // Cho phép đi BKK về DMK (hoặc ngược lại) nếu rẻ hơn
    allowMixedAirlines: true, // Cho phép ghép khác hãng (VD: đi Vietjet + về AirAsia)
    nightsToCombine: [2, 3], // Ghép tự động các cặp 3N2Đ (2 đêm) và 4N3Đ (3 đêm)
    maxCombosStored: 250,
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
