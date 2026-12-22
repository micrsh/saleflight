---
description: Tổng quan kiến trúc, mục tiêu sản phẩm và nguyên tắc phát triển của dự án Saleflight (SerpApi Google Flights).
---

# GEMINI.md — Saleflight SGN ↔ BKK/DMK Weekend Cheap Flight Hunter PWA

## 1. Tổng quan dự án (Project Overview)
Xây dựng một **Progressive Web App (PWA)** tối giản, gọn nhẹ, phục vụ **một mục tiêu duy nhất**: theo dõi, so sánh và săn vé máy bay giá rẻ nhất cho chặng **TP.HCM (`SGN`) ↔ Bangkok (`BKK` & `DMK`)** theo **từng tháng mục tiêu**, tập trung vào lịch bay cuối tuần **`T6 → CN` (2 đêm)** giờ đẹp bằng nguồn dữ liệu **Google Flights qua SerpApi**.

### Triết lý thiết kế
- **Dữ liệu sát giá thị trường Việt Nam:** Sử dụng **SerpApi Google Flights API** & **Google Flights Calendar API** (`gl=vn`, `hl=vi`, `currency=VND`) thay cho Travelpayouts/Aviasales để giá hiển thị khớp sát thực tế thị trường Việt Nam và có thêm bảng so sánh giá từ các bên đối tác thứ 3 (OTA).
- **Tối ưu tuyệt đối 250 quota/tháng (gói Free):**
  - Không chạy cron tự động; mọi thao tác đồng bộ do người dùng chủ động kích hoạt theo từng tháng mục tiêu.
  - Chỉ quét các cặp cuối tuần **`T6 → CN`** trong tháng đang chọn theo dạng **1 chiều (`type=2`)** gộp cả `BKK,DMK` (`2 quota/tuần` → `8–10 quota/tháng`).
  - Dùng **Google Flights Calendar API** (`1 quota/tháng`, cache 7 ngày) để vẽ lịch giá cả tháng.
  - So sánh giá đối tác thứ 3 (`booking_options`) chạy **On-Demand theo từng chiều** (`1 quota/chiều`, cache 24h).
  - Hiển thị trực tiếp **số quota SerpApi còn lại** trên thanh tiêu đề (lấy miễn phí từ `/account.json`).
- **Nhanh và trực quan:** Chạy trực tiếp trên Vercel Serverless Functions (~5–10 giây khi đồng bộ tháng, ~1–2 giây khi so sánh đại lý), không cần chờ GitHub Actions.
- **Gọn nhẹ & chi phí 0đ:** **0 dependencies** ngoài Node.js >= 20, vận hành hoàn toàn trên gói miễn phí (SerpApi Free 250/tháng, Vercel Hobby, Firebase RTDB Spark).

---

## 2. Mục tiêu chức năng (Functional Goals)

### 2.1. Chọn tháng linh hoạt & Khám phá vé cuối tuần `T6 → CN`
- **Bộ chọn tháng linh hoạt:** Hỗ trợ chọn tháng từ **tháng hiện tại + 11 tháng tới** (phù hợp lịch mở bán ~330 ngày của Google Flights), mặc định mở tháng cấu hình ở `TARGET_MONTH`.
- **Chuyển đổi đa tháng không tốn quota:** Dữ liệu từng tháng đã quét được lưu độc lập trên Firebase RTDB (`months/{YYYY-MM}`); chuyển qua lại giữa các tháng đã lưu tốn **0 quota**. Tháng chưa có dữ liệu hiển thị nút tải mới kèm ước tính quota.
- **2 Chế độ xem vé chính (`ticketMode`):**
  1. `Combo T6 → CN` *(mặc định)* — tự động ghép chuyến đi Thứ 6 (`SGN → BKK/DMK`) và chuyến về Chủ Nhật (`BKK/DMK → SGN`), hỗ trợ lọc nhanh: `Tất cả`, `Cùng hãng`, `Ghép khác hãng` (Mix & Match cho phép khác hãng & khác sân bay `BKK`/`DMK`).
  2. `Tự ghép 1 chiều` — hiển thị riêng danh sách vé 1 chiều Đi (T6) / Về (CN) kèm khung **🧩 Tự ghép 2 vé 1 chiều** (lọc nhanh chiều về CN khớp đúng tuần với ngày T6 đã chọn).
- **Ưu tiên khung giờ đẹp (UTC+7 — mặc định bật):**
  - **Chiều đi (`SGN → BKK/DMK`):** `05:00 – 14:00`
  - **Chiều về (`BKK/DMK → SGN`):** `15:00 – 23:59`
- **Chỉ bay thẳng:** Truy vấn SerpApi truyền tham số `stops=1` (Nonstop only) và lọc cứng chỉ lưu các chuyến bay thẳng (`stops === 0`), lược bỏ hẳn công tắc lọc "Chỉ bay thẳng" trên giao diện.
- **Hiển thị thẻ vé tối giản:** Bỏ nút mở Google Flights và ẩn mã chuyến bay, thời lượng bay, chữ "Bay thẳng"; mỗi chặng hiển thị gọn **logo hãng bay + tên hãng bay**, ngày giờ và giá.

### 2.2. Lịch giá Calendar tháng (Google Flights Calendar API)
- Thay thế lưới 12 tháng cũ bằng **Lưới lịch chuẩn 7 cột (`T2 → CN`)** của tháng đang xem.
- Mỗi ô ngày hiển thị giá khứ hồi 2 đêm (`round_trip_days=2`) thấp nhất từ Google Flights Calendar API, tô nổi bật các ngày giá tốt (`low_price`) và đánh dấu rõ các ngày **Thứ 6** đã có dữ liệu chi tiết `T6 → CN`.
- Bấm vào ô ngày Thứ 6 trên lịch sẽ lọc nhanh danh sách vé chi tiết xuống đúng cuối tuần `T6 → CN` đó (đồng bộ với bộ lọc tuần).
- Cache riêng **7 ngày** trên Firebase RTDB và có nút **`↻ Lịch giá`** riêng (tốn 1 quota) để không đốt quota Calendar mỗi lần đồng bộ vé `T6 → CN`.

### 2.3. So sánh giá các bên Partner thứ 3 (`booking_options` On-Demand)
- Mỗi chuyến bay 1 chiều lưu kèm `bookingToken`, logo hãng bay (`airlineLogo`) và link tới website chính thức của hãng bay.
- Trên mỗi thẻ vé, cung cấp nút **Đại lý chiều đi / Đại lý chiều về** (hoặc **So sánh đại lý** ở chế độ 1 chiều) **không ghi text `1q` / `0q` hay số lượng giá** — phân biệt trực quan bằng **màu sắc nút** (màu xanh lá khi đã có cache 24h miễn phí; màu hổ phách khi chưa cache và cần dùng quota).
- Khi bấm: gọi `POST /api/flight-partners` → kiểm tra cache 24h tại `partnerPrices/{flightKey}` trên Firebase RTDB → nếu chưa có/hết hạn mới gọi SerpApi (`booking_token`), tự động phân giải redirect từ `booking_request` (`POST` nguyên bản `post_data`) sang **link trực tiếp của đối tác thứ 3** (fallback về trang đặt vé chính thức của đối tác đó, không dẫn về Google Flights), lưu cache 24h.
- Popup **Đại lý** **chỉ hiển thị các bên đại lý thứ 3 (OTA như Trip.com, Agoda, Traveloka, Gotogate...)** kèm **logo đại lý**, giá VND và nút mở thẳng trang đối tác; ẩn hãng bay trực tiếp (vì giá hãng đã hiển thị ngoài thẻ vé) và không hiển thị thanh link chân trang.

### 2.4. Bộ lọc tối giản (Essential Filters)
- Lọc theo **chế độ vé** (`combo`, `oneway`) và **loại ghép** (`all`, `same_airline`, `mixed`).
- Lọc theo **tuần `T6 → CN` trong tháng** (đồng bộ với bấm ngày Thứ 6 trên Calendar).
- Lọc nhanh theo **mức giá tối đa**: `Tất cả`, `≤ 2tr`, `≤ 2.5tr`, `≤ 3tr`, `≤ 3.5tr`, `≤ 4tr`, `≤ 4.5tr`, `≤ 5tr`.
- Lọc theo **sân bay Bangkok** (`Tất cả`, `DMK`, `BKK`).
- Công tắc bật/tắt **Giờ đẹp** (mặc định bật; dữ liệu đã lọc cứng chỉ bay thẳng).
- Lọc theo **hãng bay** và sắp xếp theo **Giá rẻ nhất** hoặc **Ngày bay sớm nhất**.

### 2.5. Quản lý Quota SerpApi, Cache Backup & Đồng bộ thủ công
- **Hiển thị Quota trực tiếp trên UI:** Badge `⚡ Quota: X/250` trên thanh tiêu đề (đổi màu xanh/vàng/đỏ theo mức còn lại), lấy miễn phí từ `GET https://serpapi.com/account.json` thông qua `GET /api/sync-flights` và cập nhật tức thì sau mỗi thao tác tốn quota.
- **Chiến lược Backup Cache 2 lớp:**
  - **SerpApi server-side cache:** 1 giờ miễn phí nếu lặp đúng tham số (`no_cache=false`).
  - **Firebase RTDB cache backup (`private/serpCache`):** Lưu nguyên kết quả chuẩn hóa theo từng ngày (`flights_{direction}_{date}`, TTL 1 giờ) và theo tháng cho Calendar (`calendar_{YYYY-MM}`, TTL 7 ngày). Nếu lỗi mạng giữa chừng khi đồng bộ 8–10 ngày, các ngày đã thành công được bảo lưu để bấm thử lại không tốn lại quota.
- **Xác nhận trước khi dùng quota (không dùng PIN):** Trước khi chạy `POST /api/sync-flights` (đồng bộ vé hoặc làm mới lịch giá) hoặc `POST /api/flight-partners` (khi chưa có cache 24h), hiển thị popup xác nhận ghi rõ **số quota dự kiến**, **số quota còn lại** và cảnh báo nếu tháng đó đã đồng bộ trong ngày. Hệ thống tự chặn (hard-stop) nếu `totalSearchesLeft` không đủ.

### 2.6. Biểu đồ Xu hướng giá đáy (Làm tròn số dễ so sánh)
- Lưu chuỗi điểm lịch sử giá đáy riêng theo từng tháng mục tiêu (`history/{YYYY-MM}`).
- Giá hiển thị trực tiếp trên biểu đồ SVG được **làm tròn bậc 100k theo triệu đồng** (VD: `2.4tr`, `2.5tr`, `3.1tr`) để so sánh trực quan nhanh gọn (hover/chạm vào từng điểm vẫn xem được ngày quét và giá chi tiết).

---

## 3. Mục tiêu PWA & Trải nghiệm người dùng (PWA & UX Goals)
- **Cài đặt như ứng dụng gốc (Installable):** Đầy đủ `manifest.webmanifest`, bộ icon chuẩn, chạy `standalone` trên Android, iOS và Desktop.
- **Mobile-first & Tốc độ cao:** Giao diện tối ưu thao tác 1 tay, hỗ trợ tự động Dark Mode (`prefers-color-scheme: dark`).
- **Hỗ trợ Offline cơ bản:** Service Worker ([public/sw.js](./public/sw.js)) cache App Shell (Stale-While-Revalidate) và dữ liệu Firebase RTDB / JSON (Network-first, fallback cache), bỏ qua cache cho `/api/*`, hiển thị rõ nhãn `Offline`, mốc quota gần nhất và thời điểm `Cập nhật`.

---

## 4. Kiến trúc Dữ liệu & Kỹ thuật (Data & Technical Architecture)
- **Nguồn dữ liệu duy nhất (0đ — 250 quota/tháng):** **SerpApi**
  - `GET https://serpapi.com/search.json?engine=google_flights&type=2&stops=1&...` — vé 1 chiều **chỉ bay thẳng** `SGN → BKK,DMK` (T6) và `BKK,DMK → SGN` (CN), `currency=VND`, `hl=vi`, `gl=vn`.
  - `GET https://serpapi.com/search.json?engine=google_flights_calendar&type=1&round_trip_days=2&...` — lịch giá khứ hồi 2 đêm theo tháng (tự động fallback sang KGMID Bangkok `/m/0fn2g` nếu cần).
  - `GET https://serpapi.com/search.json?engine=google_flights&type=2&booking_token=...` — giá so sánh từ các đối tác thứ 3 (On-Demand).
  - `GET https://serpapi.com/account.json` — kiểm tra quota còn lại (miễn phí, 0 quota).
- **Lưu trữ (Firebase Realtime Database — Spark 0đ):**
  - Public read-only (`.read: true`, `.write: false` trong [database.rules.json](./database.rules.json)):
    - `/saleflight/index` — danh sách tháng đã có dữ liệu, `defaultMonth` và mốc `quota` gần nhất.
    - `/saleflight/months/{YYYY-MM}` — gói dữ liệu của từng tháng gồm `meta`, `deals`, `oneWay`, `calendar`.
    - `/saleflight/history/{YYYY-MM}` — chuỗi điểm lịch sử giá đáy theo ngày quét của từng tháng.
    - `/saleflight/partnerPrices/{flightKey}` — cache 24h bảng so sánh giá đối tác thứ 3 (để UI hiển thị ngay trạng thái `0 quota` với chuyến đã cache).
  - Private (`.read: false`, `.write: false`, chỉ truy cập qua Service Account OAuth2 JWT):
    - `/saleflight/private/serpCache` — backup kết quả từng truy vấn SerpApi (chống đốt lại quota trong 1h / khi lỗi giữa chừng / 7 ngày cho Calendar).
    - `/saleflight/private/syncState` — khóa chống chạy song song đồng bộ cùng lúc.
  - Hỗ trợ fallback sang file JSON tĩnh tại `public/data/*.json` khi chạy local/demo không cấu hình Firebase.
- **Hosting & Compute (0đ):**
  - **Vercel (Hobby):** Serve static PWA từ `public/` + 2 Serverless Functions (`maxDuration: 60` trong [vercel.json](./vercel.json)):
    - [api/sync-flights.js](./api/sync-flights.js) (`GET`/`POST`) — kiểm tra quota & trạng thái cache (`GET`, 0 quota); đồng bộ trực tiếp vé `T6 → CN` & lịch giá tháng qua SerpApi và lưu Firebase (`POST`).
    - [api/flight-partners.js](./api/flight-partners.js) (`POST`) — lấy bảng so sánh giá đối tác thứ 3 qua `booking_token` (cache 24h trên Firebase).
- **Dependencies:** **0 dependencies** (`package.json` không cài thư viện ngoài) — 100% thuần Node.js >= 20 và Vanilla JS/CSS.
- **Bảo mật:** Mọi secret (`SERPAPI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`) chỉ lưu trong Vercel Environment Variables / `.env` local; tuyệt đối không lộ ở frontend hay commit lên Git.

---

## 5. Phạm vi loại trừ (Out of Scope / Non-Goals)
- Không chạy cron job định kỳ / GitHub Actions tự động quét vé.
- Không tích hợp thông báo đẩy bên ngoài (Zalo Bot, Web Push VAPID).
- Không quét cả 12 tháng một lúc hay quét các lịch ngày thường ngoài cặp `T6 → CN` (chi tiết chuyến bay).
- Không tích hợp giỏ hàng, thanh toán, xuất vé hay đăng nhập tài khoản.

---

## 6. Trạng thái & Lộ trình triển khai (Milestones)

1. **Giai đoạn 1–3 *(Legacy — Đã thay thế)***
   - Nền tảng PWA mobile-first, Firebase RTDB, offline cache, bộ lọc nhanh, cơ chế ghép 2 vé 1 chiều (trước đây dùng Travelpayouts + GitHub Actions + Zalo/Web Push).

2. **Giai đoạn 4 — Chuyển đổi sang SerpApi & Tối ưu 250 quota/tháng *(Đã hoàn thành)***
   - Thay thế Travelpayouts bằng **SerpApi Google Flights** (`T6 → CN` theo tháng) + **Google Flights Calendar** + **So sánh giá đối tác thứ 3** (On-Demand `booking_token`).
   - Bỏ cron định kỳ, GitHub Actions, Zalo Bot & Web Push; chuyển toàn bộ đồng bộ & so sánh đối tác sang Vercel Serverless trực tiếp (`0 dependencies`).
   - Bổ sung **Cache Backup Firebase đa tháng**, **Badge Quota SerpApi trên UI**, **Lịch giá Calendar tháng (T2 → CN)** và **Biểu đồ Xu hướng giá đáy làm tròn số (`2.4tr`)**.

---

## 7. Tiêu chí hoàn thành (Success Criteria)
- Mở PWA và xem ngay dữ liệu tháng đã lưu trong **< 2 giây** (kể cả khi Offline), kèm hiển thị chính xác **Quota SerpApi còn lại (`X/250`)**.
- Bấm **`↻ Đồng bộ`** hoàn tất quét vé `T6 → CN` tháng đang chọn trong **~5–10 giây**, backup cache an toàn vào Firebase, chuyển đổi qua lại giữa các tháng đã lưu tốn **0 quota**.
- Lịch giá Calendar tháng hiển thị trực quan giá khứ hồi 2 đêm từng ngày; bấm ngày Thứ 6 lọc ngay danh sách chuyến bay tương ứng.
- Bấm **Đại lý** cho từng chiều (phân biệt màu nút đã cache vs tốn quota) mở popup chỉ gồm các bên đại lý thứ 3 kèm logo & link đặt trực tiếp tới đối tác trong **~1–2 giây** và cache 24h.
- Biểu đồ xu hướng giá đáy làm tròn gọn bậc `100k` (`2.4tr`, `2.5tr`) riêng theo từng tháng.

---

## 8. Nguyên tắc dành cho AI Agent (Agent Guidelines)

- **Ưu tiên sự đơn giản (KISS):** Giữ `0 dependencies`, frontend thuần Vanilla JS/CSS.
- **Quy tắc đồng bộ tài liệu BẮT BUỘC — Docs-First (Documentation Sync Policy):**
  - Mỗi lần sửa đổi **logic ứng dụng, luồng dữ liệu, giao diện (UI/UX), API/Serverless Functions, cấu trúc thư mục, dependencies hoặc biến môi trường**, **BẮT BUỘC phải cập nhật vào cả `readme.md` và `GEMINI.md` TRƯỚC** khi tiến hành chỉnh sửa mã nguồn (kèm `.env.example` nếu có thay đổi biến môi trường).
  - Sau khi hoàn tất chỉnh sửa mã nguồn, đối chiếu lại để đảm bảo `readme.md` và `GEMINI.md` khớp 100% với thực tế.
- **Quy tắc bảo mật bắt buộc:**
  - Tuyệt đối không ghi/commit API key, token thật (`SERPAPI_API_KEY`, Service Account JSON) vào `.env.example`, mã nguồn hay tài liệu.
- **Bảo toàn chuẩn PWA & Cache Busting:**
  - Mọi thay đổi ở `public/` (`index.html`, `styles.css`, `app.js`, `data-config.js`) cần đảm bảo không làm hỏng `manifest.webmanifest`, trải nghiệm di động/offline, và phải tăng version `CACHE_NAME` / `DATA_CACHE` trong [public/sw.js](./public/sw.js) khi thay đổi App Shell.
- **Quyết định kiến trúc đã chốt:**
  - **Nguồn dữ liệu:** Duy nhất SerpApi (`google_flights` 1 chiều `T6 → CN` + `google_flights_calendar` khứ hồi 2 đêm + `booking_token` on-demand + `/account.json` miễn phí).
  - **Không cron / Không Zalo / Không Web Push:** Mọi thao tác do người dùng chủ động bấm trên PWA với popup xác nhận quota (không dùng PIN).
  - **Hosting & Lưu trữ:** Vercel Serverless (`maxDuration: 60s`) + Firebase RTDB (Spark 0đ, backup đa tháng & cache 1h / 24h / 7 ngày).
