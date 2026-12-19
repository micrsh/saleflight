# Saleflight — PWA Săn Vé Máy Bay SGN ↔ BKK/DMK Năm 2027

Ứng dụng **Progressive Web App (PWA)** tối giản, gọn nhẹ, tập trung duy nhất vào việc theo dõi và săn vé máy bay **khứ hồi** giá rẻ nhất chặng **TP.HCM (`SGN`) ↔ Bangkok (`BKK` & `DMK`)** trong năm **2027** với chi phí vận hành **0đ**.

> Xem đầy đủ mục tiêu và lộ trình dự án tại [agent.md](./agent.md).

---

## Tính năng chính (MVP)
- **Chặng mặc định:** Khứ hồi `SGN ↔ BKK` (Suvarnabhumi) và `SGN ↔ DMK` (Don Mueang) — bao gồm đầy đủ các hãng giá rẻ như Thai AirAsia, Vietjet Air, Thai Lion Air, Nok Air, Vietnam Airlines...
- **So sánh Khứ hồi + Tự động ghép 2 vé 1 chiều (Mix & Match):**
  - Quét đồng thời **vé khứ hồi cùng hãng** và **vé 1 chiều cả 2 hướng** (`SGN → BKK/DMK` & `BKK/DMK → SGN`).
  - Tự động ghép 2 vé 1 chiều cho hành trình `3N2Đ` / `4N3Đ` — **cho phép ghép khác hãng và khác sân bay** (ví dụ: đi Vietjet `SGN → BKK` buổi sáng + về AirAsia `DMK → SGN` buổi tối) để luôn chọn ra tổng giá rẻ nhất.
  - Có riêng tab **Vé 1 chiều (Tự ghép)** để tự chọn 1 chuyến đi + 1 chuyến về bất kỳ, tự tính tổng tiền, số đêm và mở sẵn 2 link đặt vé riêng từng chiều.
- **Độ dài chuyến đi mặc định:** **3 ngày 2 đêm (`3N2Đ`)** hoặc **4 ngày 3 đêm (`4N3Đ`)** (có thể đổi sang tất cả số ngày ngay trên giao diện).
- **Lọc khung giờ bay đẹp (UTC+7):**
  - Chiều đi (`SGN → BKK/DMK`): **Sáng / Trưa (`05:00 – 14:00`)**
  - Chiều về (`BKK/DMK → SGN`): **Chiều / Tối (`15:00 – 23:59`)**
- **Lịch giá 12 tháng năm 2027:** Hiển thị màu theo mức giá từng tháng, hiển thị rõ trạng thái `Chưa mở bán` với các tháng xa chưa có dữ liệu.
- **Ngưỡng săn vé cá nhân:** Kéo thanh trượt đặt mức giá mong muốn (lưu trên máy) để làm nổi bật ngay các deal đạt ngưỡng.
- **Đặt vé nhanh 1 chạm:** Deep link mở thẳng **Google Flights**, **Skyscanner**, **Aviasales** với sẵn cặp ngày đi–về.
- **Tự động gửi thông báo chỉ qua Zalo Bot & Mục Thông báo trên UI PWA (0đ):**
  - **Báo đẩy 24/7 chỉ trên Zalo Bot:** Chạy trực tiếp trong GitHub Actions qua **Zalo Bot Platform** (`bot-api.zaloplatforms.com`), chống spam bằng `alert-state.json` — chỉ gửi tin khi **phá kỷ lục giá đáy mới** (giảm ≥ 50.000đ) hoặc có **deal mới chạm ngưỡng săn vé** (`≤ 2.500.000đ`).
  - **Popup Thông báo (`🔔 Thông báo`) ngay trên giao diện PWA:** Duy nhất 1 nút chuông kèm badge đếm số tin chưa đọc trên thanh tiêu đề để mở popup thông báo (hiển thị trạng thái Zalo Bot, lịch sử cảnh báo từ `notifications.json`, deal đạt ngưỡng mục tiêu, đánh dấu đã đọc và tùy chọn cảnh báo trình duyệt). Nút `Gửi thử trên PWA` được ẩn mặc định khi deploy và chỉ bật được ở môi trường local/dev bằng cờ `?devNotifyTest=1` trên `localhost` (hoặc `DEV_FLAGS.enableTestNotifyButton` trong `public/js/app.js`).
- **Chuẩn PWA:** Cài đặt lên màn hình chính iOS/Android/Desktop, xem lại bảng giá gần nhất ngay cả khi mất mạng (Offline) và biểu đồ xu hướng giá đáy theo ngày quét.

---

## Cấu trúc dự án

```text
Saleflight/
├── agent.md                             # Tổng hợp mục tiêu & nguyên tắc dự án
├── readme.md                            # Hướng dẫn cài đặt, cấu hình & deploy
├── package.json                         # Các lệnh chạy local & fetch dữ liệu
├── vercel.json                          # Cấu hình static PWA & cache headers cho Vercel
├── database.rules.json                  # Security Rules cho Firebase Realtime Database
├── .env.example                         # Mẫu biến môi trường cho máy local
├── .github/workflows/
│   └── update-flights.yml               # GitHub Actions tự động quét giá 2 lần/ngày
├── scripts/
│   ├── config.mjs                       # Cấu hình chặng, năm 2027, số đêm, khung giờ & ngưỡng báo
│   ├── firebase-rtdb.mjs                # Client Firebase Realtime Database REST + OAuth2 JWT (0 dependencies)
│   ├── fetch-flights.mjs                # Script quét Travelpayouts v3 + SerpApi + ghi Firebase RTDB / JSON
│   ├── notify.mjs                       # Module gửi thông báo duy nhất qua Zalo Bot + ghi feed RTDB/JSON
│   └── dev-server.mjs                   # Server tĩnh chạy thử PWA tại localhost
└── public/                              # Thư mục PWA được deploy lên Vercel
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js                            # Service Worker cache App Shell + Firebase RTDB JSON offline
    ├── css/styles.css
    ├── js/
    │   ├── data-config.js               # Khai báo FIREBASE_DATABASE_URL (để trống để đọc local JSON)
    │   └── app.js
    ├── icons/                           # Icon SVG & PNG cho Android/iOS/Desktop
    └── data/                            # Dữ liệu fallback local/demo (không cần commit khi dùng Firebase)
        ├── flights.json                 # Snapshot giá vé local/demo
        ├── history.json                 # Lịch sử giá đáy local/demo
        ├── notifications.json           # Lịch sử thông báo local/demo
        └── alert-state.json             # Trạng thái chống spam local (khi dùng Firebase nằm ở /private/alertState)
```

---

## Hướng dẫn cài đặt & lấy API Key

### Bước 1: Lấy API Token săn vé (Miễn phí)

#### 1. Travelpayouts / Aviasales Data API *(Bắt buộc — Miễn phí)*
Dùng để quét rộng toàn bộ 12 tháng năm 2027 cho cả `BKK` và `DMK`:
1. Đăng ký tài khoản miễn phí tại: [https://www.travelpayouts.com/](https://www.travelpayouts.com/)
2. Vào mục **Tools → API** (hoặc **Profile → API token**) để copy **API Token**.

#### 2. SerpApi — Google Flights *(Tùy chọn — Gói free ~250 lượt/tháng)*
Dùng để xác thực lại **giá live chính xác** trên Google Flights cho Top 3 deal rẻ nhất mỗi ngày:
1. Đăng ký tài khoản miễn phí tại: [https://serpapi.com/](https://serpapi.com/)
2. Copy **Private API Key** tại trang Dashboard.
3. *Nếu chưa có, bạn có thể bỏ trống — hệ thống sẽ tự động bỏ qua bước xác thực live mà không báo lỗi.*

> **Tiết kiệm quota tự động:** Khi chạy cron 2 lần/ngày (07:00 & 19:00 giờ VN), script chỉ gọi SerpApi **1 lần/ngày vào ca sáng** cho tối đa **3 cặp ngày rẻ nhất** (~90 lượt/tháng, luôn nằm gọn trong gói free 250 lượt/tháng).

---

### Bước 2: Chạy thử trên máy cá nhân (Local)

Yêu cầu: **Node.js >= 20** (không cần cài thêm thư viện ngoài — `0 dependencies`).

1. **Xem ngay giao diện PWA với dữ liệu mẫu có sẵn:**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại: [http://localhost:4173](http://localhost:4173)

2. **Chạy quét giá thật năm 2027 trên máy local:**
   - Tạo file `.env` từ mẫu:
     ```bash
     cp .env.example .env
     ```
   - Mở `.env` và điền `TRAVELPAYOUTS_TOKEN` (và `SERPAPI_KEY` nếu có).
   - Chạy lệnh quét dữ liệu:
     ```bash
     npm run fetch
     ```
   - Tải lại `http://localhost:4173` để xem dữ liệu thật (banner "Chế độ xem thử" sẽ tự động biến mất).

3. **Tạo lại dữ liệu mẫu bất cứ lúc nào (để test giao diện):**
   ```bash
   npm run fetch:demo
   ```

---

### Bước 3: Thiết lập Firebase Realtime Database *(Khuyên dùng — Gói Spark 0đ)*

Lưu dữ liệu trên **Firebase Realtime Database (RTDB)** giúp PWA nhận giá mới ngay lập tức sau mỗi lần quét mà không cần bot commit JSON vào Git hay rebuild Vercel hàng ngày:

1. Truy cập [Firebase Console](https://console.firebase.google.com/) → tạo dự án mới (giữ gói **Spark — miễn phí**, không cần thẻ tín dụng).
2. Vào **Build → Realtime Database → Create Database**:
   - Chọn khu vực **Singapore (`asia-southeast1`)** để tốc độ truy cập từ Việt Nam nhanh nhất.
   - Chọn **Start in locked mode** → **Enable**.
   - Copy đường dẫn Database URL (dạng `https://<project-id>-default-rtdb.asia-southeast1.firebasedatabase.app`).
3. Vào tab **Rules** của Realtime Database → dán nguyên nội dung file [database.rules.json](./database.rules.json) → bấm **Publish**.
   - Rules mở quyền chỉ đọc (`.read: true`) cho `/saleflight/{meta,deals,oneWay,history,notifications}` và khóa tuyệt đối quyền ghi cùng node riêng tư `/saleflight/private/alertState`.
4. Tạo **Service Account Key** để GitHub Actions có quyền ghi dữ liệu:
   - Vào biểu tượng bánh răng **Project settings → Service accounts → Generate new private key** để tải file `.json`.
5. Kết nối với PWA & dữ liệu hiện có:
   - Mở [public/js/data-config.js](./public/js/data-config.js) và điền `FIREBASE_DATABASE_URL` của bạn.
   - *(Tùy chọn đẩy ngay dữ liệu local sẵn có lên Firebase)*: điền `FIREBASE_DATABASE_URL` và `FIREBASE_SERVICE_ACCOUNT_JSON` (có thể điền đường dẫn file `.json` tải ở bước 4) vào `.env`, rồi chạy:
     ```bash
     npm run firebase:migrate
     ```

---

### Bước 4: Cấu hình tự động quét giá & Gửi thông báo trên GitHub Actions

1. Push toàn bộ mã nguồn lên GitHub (có thể để **Private** hoặc **Public**).
2. Trên GitHub repo, vào **Settings → Secrets and variables → Actions → tab Secrets → New repository secret** và thêm:
   - `TRAVELPAYOUTS_TOKEN`: *(bắt buộc — token từ Travelpayouts)*
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: *(khuyên dùng — dán nguyên nội dung file JSON Service Account ở Bước 3, hoặc chuỗi Base64 của file đó)*
   - `SERPAPI_KEY`: *(tùy chọn — API key từ SerpApi nếu muốn xác thực giá live)*
   - **Cấu hình kênh thông báo duy nhất — Zalo Bot *(miễn phí 100%, nhận tin nhắn trực tiếp trên Zalo kể cả khi đóng app)*:**
     1. Mở ứng dụng Zalo → tìm Mini App **Zalo Bot Creator** để tạo bot mới và copy **`ZALO_BOT_TOKEN`**.
     2. Mở khung chat với bot bạn vừa tạo trên Zalo và gửi 1 tin nhắn bất kỳ (ví dụ: `hi`).
     3. Lấy **`ZALO_CHAT_ID`** của bạn bằng cách điền `ZALO_BOT_TOKEN` vào `.env` trên máy local rồi chạy:
        ```bash
        npm run notify:zalo-id
        ```
        *(Lệnh sẽ gọi `getUpdates` của Zalo Bot API và in ra `ZALO_CHAT_ID`; nếu muốn gửi nhiều người, điền các `chat_id` cách nhau bằng dấu phẩy).*
     4. Thêm 2 secret **`ZALO_BOT_TOKEN`** và **`ZALO_CHAT_ID`** vào GitHub Secrets.
3. Ở tab **Variables** (**Settings → Secrets and variables → Actions → Variables**), thêm:
   - `FIREBASE_DATABASE_URL`: URL Firebase Realtime Database của bạn *(khi có biến này, workflow sẽ ghi thẳng lên Firebase và **tự bỏ qua bước commit JSON vào Git**)*.
   - `ALERT_TARGET_PRICE_VND`: Ngưỡng giá săn vé để báo ngay (mặc định `2500000`).
   - `APP_URL`: Link PWA Vercel của bạn (ví dụ `https://saleflight.vercel.app`) để đính kèm trong tin nhắn Zalo Bot.
   - `ZALO_BOT_API_BASE`: Endpoint Zalo Bot API (mặc định `https://bot-api.zaloplatforms.com`).
   - `SERPAPI_MAX_VERIFY`: Số cặp ngày xác thực live mỗi lần chạy (mặc định `3`).
4. *(Chỉ cần nếu không dùng Firebase)* Kiểm tra quyền ghi của GitHub Actions tại **Settings → Actions → General → Workflow permissions → Read and write permissions**.
5. Chạy thử lần đầu & test nhận thông báo Zalo Bot ngay:
   - Vào tab **Actions → Update 2027 Flight Prices → Run workflow**.
   - Tick chọn **`force_notify: true`** ở lần chạy đầu tiên để kiểm tra tin nhắn báo vé gửi thẳng về Zalo của bạn và xuất hiện trong popup **🔔 Thông báo** trên PWA.
   - *(Hoặc test nhanh trên máy local bằng lệnh `npm run notify:preview` để xem trước nội dung Zalo Bot và `npm run notify:test` để gửi thử thật qua `.env`)*.
   - Từ đó về sau, workflow sẽ tự động chạy mỗi ngày lúc **07:00** và **19:00 giờ Việt Nam**.

---

### Bước 5: Deploy miễn phí lên Vercel (Hỗ trợ cả repo Private)

1. Truy cập [https://vercel.com/](https://vercel.com/) và đăng nhập bằng tài khoản GitHub (chọn gói **Hobby — Free**).
2. Bấm **Add New… → Project** và chọn repository `Saleflight`.
3. Ở màn hình cấu hình dự án:
   - **Framework Preset:** `Other`
   - **Build Command:** để trống *(hoặc `npm run build`)*
   - **Output Directory:** `public` *(đã được khai báo sẵn trong `vercel.json`)*
   - **Không cần thêm API key hay Service Account vào Vercel** vì mọi thao tác ghi/quét chỉ chạy trên GitHub Actions, hoàn toàn bảo mật.
4. Bấm **Deploy**. Sau ~15 giây, bạn sẽ nhận được đường dẫn HTTPS dạng `https://saleflight-xxx.vercel.app`.

Khi dùng Firebase Realtime Database, mỗi khi GitHub Actions cập nhật giá mới xong, PWA trên Vercel sẽ nhận ngay dữ liệu mới nhất mà không cần chờ rebuild.

---

### Bước 6: Cài đặt PWA lên điện thoại

- **iPhone / iPad (Safari):**
  1. Mở link Vercel bằng **Safari**.
  2. Bấm nút **Chia sẻ (Share)** → chọn **Thêm vào MH chính (Add to Home Screen)**.
- **Android (Chrome / Edge):**
  1. Mở link Vercel bằng **Chrome**.
  2. Bấm nút **+ Cài App** ngay trên thanh tiêu đề (hoặc menu `⋮` → **Cài đặt ứng dụng**).

---

## Tùy chỉnh nhanh (Settings)

Mọi thông số săn vé đều nằm gọn trong [scripts/config.mjs](./scripts/config.mjs):

| Thông số | Vị trí | Mặc định hiện tại |
|---|---|---|
| Chặng bay & sân bay | `CONFIG.route` | `SGN` ↔ `BKK`, `DMK` |
| Năm săn vé | `CONFIG.year` | `2027` |
| Số đêm ưu tiên | `CONFIG.preferredNights` | `[2, 3]` (`3N2Đ` & `4N3Đ`) |
| Tự động ghép 2 vé 1 chiều | `CONFIG.oneWayCombo` | Bật, cho phép ghép khác hãng & khác sân bay `BKK`/`DMK` |
| Khung giờ chiều đi | `CONFIG.outboundWindow` | `05:00 – 14:00` (UTC+7) |
| Khung giờ chiều về | `CONFIG.returnWindow` | `15:00 – 23:59` (UTC+7) |
| Tần suất tự động quét | `.github/workflows/update-flights.yml` | `0 0,12 * * *` (07:00 & 19:00 VN) |
| Ngưỡng gửi thông báo Zalo Bot | `ALERT_TARGET_PRICE_VND` (GitHub Variable / `.env`) | `2.500.000đ` (báo qua Zalo Bot khi phá đáy giảm ≥ `50.000đ` hoặc deal mới ≤ ngưỡng) |
| Ngưỡng săn vé & popup Thông báo trên UI | Nút **🔔 Thông báo** trên thanh tiêu đề PWA | `2.500.000đ` (popup modal, badge chưa đọc, lịch sử Zalo Bot; test PWA chỉ bật ở local qua `?devNotifyTest=1`) |

---

## Lưu ý thực tế khi săn vé năm 2027
- **Lịch mở bán của hãng bay:** Các hãng hàng không thường mở bán vé trước khoảng **9–11 tháng**. Do đó các tháng cuối năm 2027 có thể chưa có giá ngay; ứng dụng sẽ hiển thị trạng thái `Chưa mở bán` và tự cập nhật khi hãng mở lịch bay.
- **Giá cache vs Giá thực tế:** Dữ liệu từ Travelpayouts được tổng hợp từ cache tìm kiếm gần nhất (24–48h), nên hãy bấm nút **Google Flights / Skyscanner / Aviasales** trên thẻ deal để chốt giá cuối cùng trước khi thanh toán.
- **Bảo mật:** Không bao giờ commit file `.env` lên Git (đã được chặn sẵn trong `.gitignore`).
