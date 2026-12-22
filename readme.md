# Saleflight — PWA Săn Vé Cuối Tuần SGN ↔ BKK/DMK (SerpApi Google Flights)

Ứng dụng **Progressive Web App (PWA)** tối giản, gọn nhẹ (**0 dependencies**), tập trung duy nhất vào việc theo dõi, so sánh và săn vé máy bay giá rẻ nhất chặng **TP.HCM (`SGN`) ↔ Bangkok (`BKK` & `DMK`)** theo **từng tháng mục tiêu**, ưu tiên lịch bay cuối tuần **`T6 → CN` (2 đêm)** giờ đẹp bằng dữ liệu **Google Flights qua SerpApi** với chi phí vận hành **0đ**.

> Xem đầy đủ mục tiêu, quyết định kiến trúc và quy tắc phát triển dự án tại [GEMINI.md](./GEMINI.md).

---

## Tính năng chính

- **Dữ liệu Google Flights chuẩn thị trường Việt Nam (SerpApi Free — 250 quota/tháng):**
  - Sử dụng trực tiếp **SerpApi Google Flights API** (`engine=google_flights`, `type=2`, `stops=1`, `gl=vn`, `hl=vi`, `currency=VND`) gộp cả 2 sân bay `BKK,DMK` trong cùng 1 truy vấn và **chỉ lấy chuyến bay thẳng**.
  - Chỉ tập trung quét các cặp cuối tuần **`T6 → CN`** trong tháng đang chọn (`2 quota/tuần` → **8–10 quota/lần đồng bộ**).
  - Dùng **Google Flights Calendar API** (`engine=google_flights_calendar`, `type=1`, `round_trip_days=2`) tốn **1 quota/tháng** để xem tổng quan giá khứ hồi 2 đêm theo từng ngày trong tháng.
- **Hiển thị Quota SerpApi trực tiếp trên UI:**
  - Badge **`⚡ Quota: X/250`** đặt ngay trên thanh tiêu đề, tự đổi màu cảnh báo (**xanh → vàng → đỏ**) khi gần cạn.
  - Lấy số liệu thực tế **miễn phí (`0 quota`)** từ `https://serpapi.com/account.json` qua `GET /api/sync-flights` khi mở app và cập nhật ngay sau mỗi thao tác.
  - Popup xác nhận trước mọi thao tác tốn quota, hiển thị rõ **số quota dự kiến** và **số quota còn lại**, tự động chặn nếu không đủ quota.
- **Lịch giá Calendar tháng (thay Lịch 12 tháng cũ):**
  - Bộ chọn tháng linh hoạt từ **tháng hiện tại + 11 tháng tới** (mặc định mở tháng cấu hình ở `TARGET_MONTH`).
  - Lưới lịch chuẩn 7 cột (`T2 → CN`) hiển thị giá khứ hồi 2 đêm thấp nhất từng ngày từ Calendar API, đánh dấu nổi bật ngày giá tốt (`low_price`) và các ngày **Thứ 6** có dữ liệu chi tiết `T6 → CN`.
  - Bấm vào ngày Thứ 6 trên lịch để lọc nhanh danh sách vé chi tiết của đúng cuối tuần đó.
  - Cache riêng **7 ngày** trên Firebase RTDB kèm nút **`↻ Lịch giá`** riêng (tốn 1 quota) để không đốt kèm mỗi lần đồng bộ vé `T6 → CN`.
- **Chiến lược Backup Cache đa tháng (Chống đốt quota):**
  - Lưu độc lập từng tháng đã quét trên Firebase RTDB (`months/{YYYY-MM}`) — chuyển qua lại giữa các tháng đã tải mất **0 quota**.
  - Lưu backup kết quả từng truy vấn (`private/serpCache`, TTL **1 giờ** khớp cache SerpApi cho chuyến bay, **7 ngày** cho lịch giá): nếu lỗi mạng giữa chừng khi quét 8–10 ngày, các ngày đã thành công được giữ nguyên để thử lại không tốn lại quota.
- **So sánh giá các bên Partner thứ 3 (`booking_options` On-Demand):**
  - Mỗi thẻ vé hiển thị gọn **logo + tên hãng bay**, nút đặt trực tiếp website chính thức của hãng và nút **Đại lý chiều đi / Đại lý chiều về** (phân biệt trạng thái đã cache miễn phí vs tốn quota bằng **màu nút**, không hiện text `1q`/`0q` hay số giá).
  - Gọi `POST /api/flight-partners` lấy danh sách **chỉ gồm các đại lý thứ 3 (OTA như Trip.com, Agoda, Traveloka, Gotogate...)** kèm **logo đại lý** và **link dẫn trực tiếp sang trang đối tác** (tự động phân giải redirect `booking_request` trên server, fallback về trang đặt vé chính thức của đại lý đó).
  - Kết quả được **cache 24 giờ** trên Firebase RTDB (`partnerPrices/{flightKey}`).
- **2 Chế độ xem vé tinh gọn & Bộ lọc nhanh:**
  - **`Combo T6 → CN`** (lọc nhanh `Tất cả / Cùng hãng / Ghép khác hãng`, cho phép Mix & Match khác hãng & khác sân bay `BKK`/`DMK`) và **`Tự ghép 1 chiều`** (tự chọn chuyến đi T6 + chuyến về CN).
  - Lọc theo **Tuần `T6 → CN` trong tháng**, **Mức giá tối đa** (`Tất cả`, `≤ 2tr` … `≤ 5tr`), **Sân bay Bangkok** (`Tất cả`, `DMK`, `BKK`), **Giờ đẹp** (Đi `05:00–14:00` · Về `15:00–23:59`, mặc định bật), **Hãng bay** và **Sắp xếp** (toàn bộ dữ liệu chỉ gồm chuyến bay thẳng).
- **Biểu đồ Xu hướng giá đáy làm tròn số:**
  - Lưu lịch sử giá đáy riêng cho từng tháng (`history/{YYYY-MM}`), hiển thị mốc giá **làm tròn bậc 100k theo triệu đồng** (VD: `2.4tr`, `2.5tr`, `3.1tr`) trực tiếp trên biểu đồ SVG để so sánh nhanh (hover/chạm để xem chi tiết).
- **Đồng bộ trực tiếp siêu nhanh (~5–10 giây) & Chuẩn PWA Offline:**
  - Bỏ hoàn toàn lịch cron GitHub Actions, Zalo Bot và Web Push; toàn bộ đồng bộ & so sánh đại lý chạy trực tiếp trên Vercel Serverless Functions.
  - Cài đặt PWA trên iOS/Android/Desktop, xem lại dữ liệu tháng gần nhất khi Offline qua Service Worker.

---

## Cấu trúc dự án

```text
Saleflight/
├── GEMINI.md                            # Tổng hợp mục tiêu, quyết định kiến trúc & nguyên tắc cho AI Agent
├── readme.md                            # Hướng dẫn cài đặt, cấu hình & deploy
├── package.json                         # Các lệnh chạy local & CLI (0 dependencies)
├── vercel.json                          # Cấu hình static PWA, maxDuration 60s cho Serverless & cache headers
├── database.rules.json                  # Security Rules cho Firebase Realtime Database
├── .env.example                         # Mẫu biến môi trường (local & Vercel)
├── api/                                 # Vercel Serverless Functions
│   ├── sync-flights.js                  # GET (quota + trạng thái cache, 0 quota) & POST (đồng bộ vé T6→CN + Calendar)
│   └── flight-partners.js               # POST so sánh giá đối tác thứ 3 qua booking_token (cache 24h)
├── scripts/
│   ├── config.mjs                       # Cấu hình chặng, khung giờ, TTL cache, ánh xạ hãng bay & URL đặt vé
│   ├── firebase-rtdb.mjs                # Client Firebase Realtime Database REST + OAuth2 JWT + CLI migrate
│   ├── serpapi-client.mjs               # Module lõi gọi SerpApi (Flights, Calendar, Partners, Account) & Cache Backup
│   ├── fetch-flights.mjs                # CLI quét giá thật theo tháng hoặc tạo dữ liệu mẫu (--demo)
│   └── dev-server.mjs                   # Server local phục vụ cả PWA tĩnh lẫn /api/* từ .env
└── public/                              # Thư mục PWA được deploy lên Vercel
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js                            # Service Worker cache App Shell & Firebase RTDB JSON offline
    ├── css/styles.css
    ├── js/
    │   ├── data-config.js               # Khai báo FIREBASE_DATABASE_URL & FIREBASE_ROOT_PATH
    │   └── app.js                       # Logic giao diện, Calendar tháng, Partner Modal, Quota badge & Chart làm tròn
    ├── icons/                           # Icon SVG & PNG cho Android/iOS/Desktop
    └── data/                            # Dữ liệu fallback local/demo (dùng khi chưa cấu hình Firebase)
        ├── index.json                   # Danh sách tháng mẫu & quota demo
        ├── flights.json                 # Snapshot tháng mẫu (meta, deals, oneWay, calendar)
        ├── history.json                 # Lịch sử giá đáy mẫu theo tháng
        └── partner-prices.json          # Bảng so sánh giá đối tác mẫu
```

---

## Hướng dẫn cài đặt & triển khai

### Bước 1: Lấy SerpApi API Key (Bắt buộc — Miễn phí 250 lượt/tháng)

1. Đăng ký tài khoản miễn phí tại: [https://serpapi.com/](https://serpapi.com/)
2. Vào **Dashboard → Manage API Key** để copy **`SERPAPI_API_KEY`**.

---

### Bước 2: Chạy thử trên máy cá nhân (Local)

Yêu cầu: **Node.js >= 20** (không cần cài thêm package ngoài).

1. **Tạo file cấu hình `.env`:**
   ```bash
   cp .env.example .env
   ```
   Điền `SERPAPI_API_KEY`, `TARGET_MONTH` (VD: `2027-03`) và cấu hình Firebase (nếu muốn lưu thẳng lên RTDB).
2. **Chạy server local (hỗ trợ cả PWA lẫn `/api/sync-flights` và `/api/flight-partners`):**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại: [http://localhost:4173](http://localhost:4173)
3. **Tạo lại dữ liệu mẫu để xem giao diện mà không tốn quota:**
   ```bash
   npm run fetch:demo
   ```
4. **Hoặc chạy quét giá thật 1 tháng từ CLI:**
   ```bash
   npm run fetch -- --month=2027-03 --calendar
   ```

---

### Bước 3: Thiết lập Firebase Realtime Database *(Khuyên dùng — Gói Spark 0đ)*

Firebase RTDB dùng để lưu dữ liệu đa tháng, cache backup chống đốt quota và cache 24h so sánh đại lý:

1. Truy cập [Firebase Console](https://console.firebase.google.com/) → tạo dự án mới (gói **Spark — miễn phí**).
2. Vào **Build → Realtime Database → Create Database**:
   - Chọn khu vực **Singapore (`asia-southeast1`)**.
   - Chọn **Start in locked mode** → **Enable**.
   - Copy Database URL (dạng `https://<project-id>-default-rtdb.asia-southeast1.firebasedatabase.app`).
3. Vào tab **Rules** → dán nguyên nội dung file [database.rules.json](./database.rules.json) → bấm **Publish**.
   - Rules mở quyền chỉ đọc (`.read: true`) cho `/saleflight/{index,months,history,partnerPrices}` và khóa tuyệt đối quyền ghi cùng toàn bộ `/saleflight/private/*` (`serpCache`, `syncState`).
4. Tạo **Service Account Key** để Vercel Serverless API có quyền ghi:
   - Vào **Project settings → Service accounts → Generate new private key** để tải file `.json`.
5. Kết nối với PWA:
   - Điền `FIREBASE_DATABASE_URL` vào [public/js/data-config.js](./public/js/data-config.js).
   - *(Tùy chọn đẩy dữ liệu local lên Firebase)*: cấu hình `FIREBASE_DATABASE_URL` và `FIREBASE_SERVICE_ACCOUNT_JSON` trong `.env` rồi chạy:
     ```bash
     npm run firebase:migrate
     ```

---

### Bước 4: Deploy lên Vercel (Gói Hobby — 0đ)

1. Truy cập [https://vercel.com/](https://vercel.com/) → **Add New… → Project** → chọn repo `Saleflight`.
2. Giữ nguyên cấu hình mặc định (`outputDirectory: public` và `functions.api/*.js.maxDuration: 60` đã khai báo sẵn trong [vercel.json](./vercel.json)).
3. Vào **Project Settings → Environment Variables** và thêm 4 biến:
   - `SERPAPI_API_KEY` *(bắt buộc)*
   - `FIREBASE_DATABASE_URL` *(bắt buộc để lưu đa tháng & cache backup)*
   - `FIREBASE_SERVICE_ACCOUNT_JSON` *(chuỗi JSON 1 dòng hoặc Base64)*
   - `TARGET_MONTH` *(tùy chọn — tháng mở mặc định, dạng `YYYY-MM`, VD: `2027-03`)*
   - `FIREBASE_ROOT_PATH` *(tùy chọn — mặc định `saleflight`)*
4. Bấm **Deploy** (hoặc **Redeploy** sau khi cập nhật biến môi trường).

---

### Bước 5: Cài đặt PWA trên điện thoại

- **iPhone / iPad (Safari):** Mở link Vercel → bấm **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.
- **Android (Chrome / Edge):** Mở link Vercel → bấm **+ Cài App** (hoặc menu `⋮` → **Cài đặt ứng dụng**).

---

## Các lệnh npm hữu ích

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy local server tại `http://localhost:4173` (phục vụ cả PWA & `/api/*`) |
| `npm run fetch` | Quét giá thật theo `TARGET_MONTH` từ SerpApi (hỗ trợ `--month=YYYY-MM`, `--calendar`, `--force`) |
| `npm run fetch:demo` | Tạo lại bộ dữ liệu mẫu (`public/data/*.json`) không tốn quota |
| `npm run firebase:migrate` | Đẩy dữ liệu local `public/data/*.json` lên Firebase RTDB |

---

## Tùy chỉnh nhanh (Settings)

Mọi thông số cốt lõi nằm trong [scripts/config.mjs](./scripts/config.mjs):

| Thông số | Vị trí | Mặc định hiện tại |
|---|---|---|
| Chặng bay & sân bay | `CONFIG.route` | `SGN` ↔ `BKK`, `DMK` (gộp `BKK,DMK` trong 1 query) |
| Tháng mục tiêu mặc định | `TARGET_MONTH` / `getDefaultTargetMonth()` | Tháng cấu hình ở env (fallback tháng kế tiếp) |
| Lịch bay quét chi tiết | `CONFIG.weekend` | Các cặp `T6 → CN` (2 đêm) trong tháng mục tiêu |
| Khung giờ đẹp (UTC+7) | `CONFIG.outboundWindow` & `returnWindow` | Đi `05:00 – 14:00`, Về `15:00 – 23:59` |
| TTL Cache Backup | `CONFIG.serpapi` | Vé 1 chiều `1 giờ` · Đối tác `24 giờ` · Lịch giá `7 ngày` |
| Website đặt vé hãng bay | `CONFIG.airlineBookingUrls` | Link đặt vé trực tiếp của từng hãng |

---

## Lưu ý thực tế & Bảo mật
- **Tối ưu 250 quota/tháng:** Mỗi tháng có 4 hoặc 5 ngày Thứ 6 nên 1 lần đồng bộ vé chi tiết tốn **8–10 quota** (~24–30 lần/tháng). Lịch giá Calendar được cache riêng **7 ngày** (chỉ tốn 1 quota khi làm mới), và so sánh đối tác thứ 3 được cache **24 giờ** cho từng chuyến bay.
- **Bảo mật:** Không bao giờ commit file `.env`, Service Account JSON hay `SERPAPI_API_KEY` vào Git hoặc `.env.example`.
