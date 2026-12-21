---
description: Tổng quan kiến trúc, mục tiêu sản phẩm và nguyên tắc phát triển của dự án Saleflight 2027.
---

# GEMINI.md — Saleflight SGN ↔ BKK/DMK 2027 Cheap Flight Hunter PWA

## 1. Tổng quan dự án (Project Overview)
Xây dựng một **Progressive Web App (PWA)** tối giản, gọn nhẹ, phục vụ **một mục tiêu duy nhất**: theo dõi, so sánh và săn vé máy bay giá rẻ nhất cho chặng **TP.HCM (`SGN`) ↔ Bangkok (`BKK` & `DMK`)** trong suốt **năm 2027** (`01/01/2027 – 31/12/2027`), tập trung ưu tiên các **lịch bay cuối tuần giờ đẹp**.

### Triết lý thiết kế
- **Tập trung tuyệt đối:** Chỉ phục vụ nhu cầu săn vé `SGN ↔ BKK/DMK` năm 2027, không mở rộng thành OTA đa năng.
- **Đúng gu cuối tuần & giờ bay:** Mặc định ưu tiên 4 lịch bay cuối tuần (`★ T6 → CN` xếp đầu) kết hợp giờ bay tối ưu — **chiều đi sáng/trưa**, **chiều về chiều/tối**.
- **Nhanh và trực quan:** Mở app lên là thấy ngay cặp vé rẻ nhất, rõ hãng bay từng chiều, sân bay từng chiều, đặt vé thẳng tại website chính thức của hãng chỉ với 1–2 chạm.
- **Gọn nhẹ & chi phí 0đ:** Tận dụng tối đa các gói miễn phí (Vercel Hobby, Firebase RTDB Spark, GitHub Actions, Travelpayouts API, Zalo Bot, Web Push VAPID).

---

## 2. Mục tiêu chức năng (Functional Goals)

### 2.1. Khám phá & Hiển thị giá rẻ nhất năm 2027
- **4 Chế độ xem vé (`ticketMode`):**
  1. `Rẻ nhất (Khứ hồi + Ghép 1 chiều)` *(mặc định)* — so sánh song song vé khứ hồi cùng hãng và combo tự động ghép 2 vé 1 chiều.
  2. `Ghép 2 vé 1 chiều` — chỉ hiện các combo Mix & Match (cho phép khác hãng & khác sân bay `BKK`/`DMK`).
  3. `Khứ hồi cùng hãng` — chỉ hiện vé khứ hồi cùng 1 hãng & cùng 1 sân bay Bangkok.
  4. `Vé 1 chiều (Tự ghép)` — hiển thị riêng danh sách chiều đi (`SGN → BKK/DMK`) / chiều về (`BKK/DMK → SGN`) kèm khung **🧩 Tự ghép 2 vé 1 chiều** (lọc nhanh chiều về 2–4 đêm khớp ngày đi đã chọn).
- **Lịch bay cuối tuần ưu tiên (`CONFIG.weekend.schedules`):**
  - Mặc định lọc nhóm **Cuối tuần** gồm 4 lịch bay:
    - `★ T6 → CN` (`fri-sun`, 2 đêm — **ưu tiên xếp đầu**)
    - `T5 → CN` (`thu-sun`, 3 đêm)
    - `T6 → T2` (`fri-mon`, 3 đêm)
    - `T6 → T3` (`fri-tue`, 4 đêm)
  - Dữ liệu nền vẫn lưu toàn bộ chuyến bay `1 – 10 đêm` (và tự ghép combo `2 – 4 đêm`) để người dùng có thể chuyển sang lọc `Tất cả` bất cứ lúc nào.
- **Ưu tiên khung giờ đẹp (UTC+7 — mặc định bật):**
  - **Chiều đi (`SGN → BKK/DMK`):** `05:00 – 14:00`
  - **Chiều về (`BKK/DMK → SGN`):** `15:00 – 23:59`
- **Lịch giá 12 tháng năm 2027 (Calendar / Heatmap):**
  - Hiển thị giá thấp nhất theo từng tháng khớp bộ lọc hiện tại; tháng có vé nhưng ngoài bộ lọc hiển thị trạng thái mờ (`ngoài giá` / `khác lọc`), tháng chưa mở bán hiển thị `Chưa mở bán`.
  - Khi bấm vào 1 tháng bất kỳ, tự động mở bộ lọc về `Tất cả` để hiển thị toàn bộ vé của tháng đó.
- **Thông tin chuyến bay cốt lõi trên thẻ deal:** Giá tổng theo **VND**, nhãn lịch bay / sân bay (`BKK`, `DMK` hoặc `BKK/DMK`), tách rõ từng dòng chiều **Đi** và chiều **Về** gồm thứ/ngày, tên hãng bay, giờ bay, chặng và giá riêng từng chiều (với combo ghép 1 chiều).

### 2.2. Bộ lọc tối giản (Essential Filters)
- Lọc theo **chế độ vé** (`all`, `mixed_oneway`, `roundtrip`, `oneway`).
- Lọc theo **tháng** trong năm 2027 và **lịch bay** (`Tất cả`, `Cuối tuần`, `★ T6 → CN`, `T5 → CN`, `T6 → T2`, `T6 → T3`).
- Lọc nhanh theo **mức giá tối đa**: `Tất cả`, `≤ 2tr`, `≤ 2.5tr`, `≤ 3tr`, `≤ 3.5tr`, `≤ 4tr`, `≤ 4.5tr`, `≤ 5tr`.
- Lọc theo **sân bay Bangkok** (`Tất cả`, `DMK`, `BKK`).
- Công tắc bật/tắt **Giờ đẹp** và **Chỉ bay thẳng** (mặc định đều bật).
- Lọc theo **hãng bay** và sắp xếp theo **Giá rẻ nhất** (ưu tiên `T6 → CN`) hoặc **Ngày bay sớm nhất**.

### 2.3. Đồng bộ vé thủ công (Manual Sync On-Demand)
- Nút **`↻ Đồng bộ`** đặt ngay trên thanh `meta-bar` cạnh dòng thời gian `Cập nhật: ...`.
- Khi người dùng bấm, app gọi `POST /api/sync-flights` (Vercel Serverless) → kích hoạt GitHub Actions `workflow_dispatch` chạy [update-flights.yml](./.github/workflows/update-flights.yml) với `skip_notify=true`.
- **Chống spam & an toàn quota:** Kiểm tra trạng thái chạy thực tế trên GitHub Actions + `private/syncState` trên Firebase RTDB để chặn chạy song song và áp dụng **cooldown toàn cục 10 phút** (cấu hình được qua `SYNC_COOLDOWN_MINUTES`).
- **Phản hồi tinh gọn:** Trong lúc chạy (~45–90s) nút hiển thị trạng thái xoay `Đang đồng bộ...` và tự poll đến khi Firebase có `meta.updatedAt` mới → tự tải lại dữ liệu (bypass cache) → hiển thị **toast thông báo nổi** (`✅ Đã đồng bộ vé mới nhất thành công!`).
- **Không gửi push thừa:** Khi đồng bộ thủ công từ app (`SKIP_NOTIFY=true`), **không** gửi Zalo Bot, **không** bắn Web Push và **không** ghi thêm vào popup `🔔 Thông báo`.

### 2.4. Theo dõi biến động giá & Cảnh báo tự động (Price Tracking & Alerts)
- **Lịch sử giá (Price History):** Biểu đồ SVG theo dõi giá khứ hồi giờ đẹp thấp nhất qua từng ngày quét (`history`).
- **Cảnh báo tự động đa kênh (Cron job 07:00 & 19:00 VN):**
  - Gửi đồng thời qua **Zalo Bot** và **Web Push (VAPID)** tới mọi thiết bị đã đăng ký.
  - Gửi tin **Deal HOT** khi phát hiện vé cuối tuần phá kỷ lục giá đáy (giảm ≥ `50.000đ`) hoặc deal mới ≤ ngưỡng `ALERT_TARGET_PRICE_VND` (mặc định `2.500.000đ`).
  - Gửi tin **`cron_update`** ("Đã cập nhật giá mới nhất") sau mỗi lần cron hoàn tất để người dùng biết hệ thống vừa quét xong kể cả khi chưa phá đáy.
  - Lưu lịch sử thông báo đã gửi lên node `notifications` để hiển thị trong popup **🔔 Thông báo** trên PWA (có badge chưa đọc, đánh dấu đã đọc, bật/tắt Web Push).

### 2.5. Đặt vé trực tiếp tại website chính thức hãng bay
- Mỗi deal cung cấp nút đặt vé dẫn trực tiếp tới website chính thức của hãng hàng không tương ứng (`CONFIG.airlineBookingUrls` trong [scripts/config.mjs](./scripts/config.mjs) và fallback ở [public/js/app.js](./public/js/app.js)).
- Với combo ghép 2 vé khác hãng, hiển thị sẵn 2 nút đặt riêng từng chiều (**Đặt chiều đi** & **Đặt chiều về**).

---

## 3. Mục tiêu PWA & Trải nghiệm người dùng (PWA & UX Goals)
- **Cài đặt như ứng dụng gốc (Installable):** Có đầy đủ `manifest.webmanifest`, bộ icon chuẩn, chạy `standalone` trên Android, iOS và Desktop.
- **Mobile-first & Tốc độ cao:** Giao diện tối ưu thao tác 1 tay, hỗ trợ tự động Dark Mode (`prefers-color-scheme: dark`), lazy-load dữ liệu `oneWay` khi mở tab Vé 1 chiều.
- **Hỗ trợ Offline cơ bản:** Service Worker ([public/sw.js](./public/sw.js)) cache App Shell (Stale-While-Revalidate) và dữ liệu Firebase RTDB / JSON (Network-first, fallback cache), bỏ qua cache cho `/api/*`, hiển thị rõ nhãn `Offline` và thời điểm `Cập nhật`.
- **Web Push chuẩn di động:** Service Worker xử lý sự kiện `push` & `notificationclick` mở thẳng `/?openNotifications=1`; riêng iOS Safari có hướng dẫn cài PWA ra Màn hình chính trước khi bật đẩy.

---

## 4. Kiến trúc Dữ liệu & Kỹ thuật (Data & Technical Architecture)
- **Nguồn dữ liệu duy nhất (0đ):** **Travelpayouts / Aviasales Data API v3** (`/aviasales/v3/prices_for_dates`).
  - Quét đủ 12 tháng năm 2027 cho cả `BKK` và `DMK`, cả khứ hồi lẫn 1 chiều 2 hướng, bay thẳng & có điểm dừng (~144 request/lần), tiền tệ `VND`, múi giờ `UTC+7`.
  - Lọc bỏ các bản ghi Travelpayouts có link trộn hãng/sân bay không nhất quán (`isConsistentRoundtripRaw`, `isConsistentOneWayRaw`).
  - **Không** dùng SerpApi và **không** thực hiện scrape/vượt CAPTCHA trái phép.
- **Lưu trữ (Firebase Realtime Database — Spark 0đ):**
  - Public read-only (`.read: true`, `.write: false` trong [database.rules.json](./database.rules.json)):
    - `/saleflight/meta` — metadata, thống kê, `updatedAt`, tổng hợp 12 tháng.
    - `/saleflight/deals` — danh sách vé khứ hồi + combo ghép 1 chiều.
    - `/saleflight/oneWay` — danh sách vé 1 chiều `outbound` & `return` (lazy-load).
    - `/saleflight/history` — chuỗi điểm lịch sử giá đáy theo ngày.
    - `/saleflight/notifications` — lịch sử tin nhắn Zalo Bot / Web Push hiển thị trên popup UI.
  - Private (`.read: false`, `.write: false`, chỉ truy cập qua Service Account OAuth2 JWT):
    - `/saleflight/private/alertState` — trạng thái chống spam cảnh báo Deal HOT.
    - `/saleflight/private/pushSubscriptions` — danh sách Web Push subscription của các thiết bị.
    - `/saleflight/private/syncState` — trạng thái chạy & mốc cooldown của nút đồng bộ thủ công.
  - Hỗ trợ fallback sang file JSON tĩnh tại `public/data/*.json` khi chạy local/demo.
- **Hosting & Compute (0đ):**
  - **Vercel (Hobby):** Serve static PWA từ `public/` + 2 Serverless Functions:
    - [api/push-subscribe.js](./api/push-subscribe.js) (`GET`/`POST`/`DELETE`) — trả `VAPID_PUBLIC_KEY` và lưu/xóa subscription vào Firebase.
    - [api/sync-flights.js](./api/sync-flights.js) (`GET`/`POST`) — kiểm tra trạng thái/cooldown và gọi GitHub Actions `workflow_dispatch`.
  - **GitHub Actions ([update-flights.yml](./.github/workflows/update-flights.yml)):** Chạy Node.js 22 theo lịch `0 0,12 * * *` (07:00 & 19:00 giờ VN) hoặc `workflow_dispatch` (`force_notify`, `skip_notify`).
- **Dependencies:** Tối giản tối đa — chỉ dùng duy nhất `web-push` trong `package.json`; phần còn lại (Firebase REST + OAuth2 JWT, Travelpayouts, Zalo Bot, GitHub API, PWA frontend) thuần Node.js >= 20 và Vanilla JS/CSS.
- **Bảo mật:** Mọi secret (`TRAVELPAYOUTS_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `ZALO_BOT_TOKEN`, `ZALO_CHAT_ID`, `VAPID_PRIVATE_KEY`, `GITHUB_TOKEN`) chỉ lưu trong GitHub Secrets / Vercel Environment Variables / `.env` local; tuyệt đối không lộ ở frontend hay commit lên Git.

---

## 5. Phạm vi loại trừ (Out of Scope / Non-Goals)
- Không mở rộng tìm kiếm đa chặng toàn cầu hoặc xây dựng OTA hoàn chỉnh.
- Không tích hợp giỏ hàng, thanh toán, xuất vé hay quản lý đặt chỗ.
- Không xây dựng hệ thống đăng ký/đăng nhập tài khoản phức tạp.
- Không thêm tính năng ngoài phạm vi săn vé (khách sạn, thuê xe, tin tức du lịch...).

---

## 6. Trạng thái & Lộ trình triển khai (Milestones)

1. **Giai đoạn 1 — MVP & Nền tảng PWA *(Đã hoàn thành)***
   - Quét Travelpayouts v3 cả năm 2027 (`SGN ↔ BKK/DMK`), ghép combo 2 vé 1 chiều, lưu Firebase RTDB + fallback JSON.
   - Giao diện PWA mobile-first, lịch giá 12 tháng, biểu đồ lịch sử giá đáy, offline cache, deploy Vercel.

2. **Giai đoạn 2 — Tinh chỉnh săn vé cuối tuần & UX *(Đã hoàn thành)***
   - Loại bỏ SerpApi, bổ sung lọc vé Travelpayouts không nhất quán.
   - Tập trung 4 lịch bay cuối tuần (`★ T6 → CN` ưu tiên), thay thanh trượt giá bằng nút lọc mức giá tối đa nhanh, bấm tháng mở toàn bộ vé.
   - Chuyển toàn bộ link đặt vé sang website chính thức của từng hãng bay.

3. **Giai đoạn 3 — Cảnh báo đa kênh & Đồng bộ thủ công *(Đã hoàn thành)***
   - Thông báo tự động qua **Zalo Bot + Web Push (VAPID)** cho cả Deal HOT lẫn thông báo hoàn tất cron (`cron_update`), kèm popup **🔔 Thông báo** trên PWA.
   - Bổ sung nút **`↻ Đồng bộ`** trên thanh `meta-bar` (kích hoạt GitHub Actions qua `/api/sync-flights`, cooldown 10 phút, tự cập nhật bảng giá + toast thành công, không gửi Zalo/Web Push).

---

## 7. Tiêu chí hoàn thành (Success Criteria)
- Mở PWA trên điện thoại và xem được vé cuối tuần `SGN ↔ BKK/DMK` rẻ nhất năm 2027 trong **< 2 giây** (kể cả khi mất mạng qua cache gần nhất).
- Dữ liệu tự động cập nhật 2 lần/ngày theo lịch và có thể đồng bộ chủ động bất cứ lúc nào ngay trên app với 1 chạm (`↻ Đồng bộ`).
- Hiển thị rõ ràng hãng bay, giờ bay, sân bay từng chiều và chuyển sang website chính thức của hãng để đặt vé chỉ trong **1–2 thao tác**.
- Nhận cảnh báo tự động ổn định qua Zalo Bot và Web Push khi có deal phá đáy / chạm ngưỡng hoặc sau mỗi lần cron cập nhật.

---

## 8. Nguyên tắc dành cho AI Agent (Agent Guidelines)

- **Ưu tiên sự đơn giản (KISS):** Không over-engineer; giữ frontend thuần Vanilla JS/CSS, tránh thêm thư viện nặng không cần thiết.
- **Quy tắc đồng bộ tài liệu BẮT BUỘC — Docs-First (Documentation Sync Policy):**
  - Mỗi lần sửa đổi **logic ứng dụng, luồng dữ liệu, giao diện (UI/UX), API/Serverless Functions, GitHub Actions workflow, cấu trúc thư mục, dependencies hoặc biến môi trường**, **BẮT BUỘC phải cập nhật vào cả `readme.md` và `GEMINI.md` TRƯỚC** khi tiến hành chỉnh sửa mã nguồn (kèm `.env.example` nếu có thay đổi biến môi trường).
  - Sau khi hoàn tất chỉnh sửa mã nguồn, đối chiếu lại để đảm bảo `readme.md` và `GEMINI.md` khớp 100% với thực tế.
- **Quy tắc bảo mật bắt buộc:**
  - Tuyệt đối không ghi/commit API key, token thật (`TRAVELPAYOUTS_TOKEN`, `ZALO_BOT_TOKEN`, `GITHUB_TOKEN`, `VAPID_PRIVATE_KEY`, Service Account JSON) vào `.env.example`, mã nguồn hay tài liệu.
- **Bảo toàn chuẩn PWA & Cache Busting:**
  - Mọi thay đổi ở `public/` (`index.html`, `styles.css`, `app.js`, `data-config.js`) cần đảm bảo không làm hỏng `manifest.webmanifest`, trải nghiệm di động/offline, và phải tăng version `CACHE_NAME` / `DATA_CACHE` trong [public/sw.js](./public/sw.js) khi thay đổi App Shell để thiết bị đã cài PWA nhận bản mới ngay.
- **Quyết định kiến trúc đã chốt:**
  - **Nguồn dữ liệu:** Duy nhất Travelpayouts Data API v3 (lọc vé nhất quán hãng/sân bay).
  - **Lịch ưu tiên:** 4 lịch cuối tuần (`★ T6 → CN`, `T5 → CN`, `T6 → T2`, `T6 → T3`) + mở rộng xem tất cả; giờ đẹp Đi `05:00–14:00`, Về `15:00–23:59`.
  - **Đặt vé:** Trực tiếp tới website chính thức của hãng bay.
  - **Thông báo cron:** Zalo Bot + Web Push (VAPID) + popup `🔔 Thông báo` trên PWA.
  - **Đồng bộ thủ công:** Nút `↻ Đồng bộ` trên `meta-bar` → `/api/sync-flights` → GitHub Actions (`skip_notify=true`, cooldown 10 phút) → chỉ hiện toast thành công trên app, không gửi Zalo Bot / Web Push.
  - **Hosting & Lưu trữ:** Vercel (Static PWA + Serverless API) + Firebase RTDB (Spark 0đ) + GitHub Actions.
