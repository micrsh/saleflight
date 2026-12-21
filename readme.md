# Saleflight — PWA Săn Vé Máy Bay Cuối Tuần SGN ↔ BKK/DMK Năm 2027

Ứng dụng **Progressive Web App (PWA)** tối giản, gọn nhẹ, tập trung duy nhất vào việc theo dõi và săn vé máy bay giá rẻ nhất chặng **TP.HCM (`SGN`) ↔ Bangkok (`BKK` & `DMK`)** trong năm **2027**, ưu tiên các **lịch bay cuối tuần giờ đẹp** với chi phí vận hành **0đ**.

> Xem đầy đủ mục tiêu, quyết định kiến trúc và quy tắc phát triển dự án tại [GEMINI.md](./GEMINI.md).

---

## Tính năng chính

- **Chặng bay & nguồn dữ liệu sạch (Travelpayouts v3):**
  - Quét toàn bộ 12 tháng năm 2027 cho cả `SGN ↔ BKK` (Suvarnabhumi) và `SGN ↔ DMK` (Don Mueang) bằng **Travelpayouts / Aviasales Data API v3** (duy nhất 1 nguồn API, miễn phí).
  - Tự động lọc bỏ các bản ghi Travelpayouts bị trộn hãng/sân bay không nhất quán để giờ bay và hãng bay hiển thị luôn khớp thực tế.
- **4 Chế độ săn vé (Khứ hồi + Ghép 2 vé 1 chiều Mix & Match):**
  - `Rẻ nhất (Khứ hồi + Ghép 1 chiều)` · `Ghép 2 vé 1 chiều` · `Khứ hồi cùng hãng` · `Vé 1 chiều (Tự ghép)`.
  - Tự động ghép 2 vé 1 chiều cho hành trình 2–4 đêm — **cho phép ghép khác hãng và khác sân bay** (VD: đi Vietjet `SGN → BKK` buổi sáng + về AirAsia `DMK → SGN` buổi tối) để chọn ra tổng giá rẻ nhất.
  - Có riêng khung **🧩 Tự ghép 2 vé 1 chiều** cho phép chọn 1 chuyến đi + 1 chuyến về bất kỳ, lọc nhanh chiều về khớp 2–4 đêm, tự tính tổng tiền và tạo link đặt vé cho từng chiều.
- **Ưu tiên 4 lịch bay cuối tuần (có thể mở xem tất cả ngày):**
  - Mặc định lọc nhóm **Cuối tuần** gồm 4 lịch bay: **`★ T6 → CN` (2 đêm — ưu tiên xếp đầu)**, `T5 → CN` (3 đêm), `T6 → T2` (3 đêm), `T6 → T3` (4 đêm).
  - Vẫn lưu dữ liệu các chuyến bay `1 – 10 đêm` để người dùng chuyển nhanh sang bộ lọc `Tất cả` khi cần.
- **Bộ lọc tối ưu thao tác 1 chạm:**
  - **Lịch bay:** `Tất cả`, `Cuối tuần`, `★ T6 → CN`, `T5 → CN`, `T6 → T2`, `T6 → T3`.
  - **Mức giá tối đa:** Chọn nhanh theo mốc `Tất cả`, `≤ 2tr`, `≤ 2.5tr`, `≤ 3tr`, `≤ 3.5tr`, `≤ 4tr`, `≤ 4.5tr`, `≤ 5tr`.
  - **Khung giờ đẹp (UTC+7):** Chiều đi `05:00 – 14:00`, chiều về `15:00 – 23:59` (mặc định bật).
  - **Chỉ bay thẳng**, **Sân bay Bangkok** (`Tất cả`, `DMK`, `BKK`), **Hãng bay**, và **Sắp xếp** (`Giá rẻ nhất` / `Ngày bay sớm nhất`).
- **Lịch giá 12 tháng năm 2027:**
  - Hiển thị màu theo mức giá khớp bộ lọc hiện tại; các tháng có vé nhưng ngoài bộ lọc hiển thị trạng thái mờ (`ngoài giá` / `khác lọc`), các tháng chưa có dữ liệu hiển thị `Chưa mở bán`.
  - Bấm vào bất kỳ tháng nào sẽ tự mở bộ lọc về `Tất cả` để hiển thị toàn bộ vé của tháng đó.
- **Đặt vé trực tiếp tại website chính thức của hãng bay:**
  - Mỗi thẻ deal dẫn thẳng tới website chính thức của hãng (Vietjet Air, Thai AirAsia, Thai Lion Air, Nok Air, Vietnam Airlines, Bangkok Airways...).
  - Với combo ghép 2 vé khác hãng, hiển thị sẵn 2 nút riêng biệt (**Đặt chiều đi · Hãng A** và **Đặt chiều về · Hãng B**).
- **Đồng bộ vé mới nhất thủ công ngay trên app (`↻ Đồng bộ`):**
  - Đặt ngay trên thanh `meta-bar` cạnh thời điểm cập nhật gần nhất, cho phép kích hoạt quét giá mới ngay lập tức qua `/api/sync-flights` → GitHub Actions mà không cần đợi lịch cron.
  - Có cơ chế bảo vệ chống spam: chặn chạy song song và áp dụng **cooldown toàn cục 10 phút** (tùy chỉnh qua `SYNC_COOLDOWN_MINUTES`).
  - Tự động theo dõi tiến trình (~45–90 giây), tự tải lại bảng giá mới nhất và hiển thị **toast thông báo thành công** ngay trên giao diện (**không** gửi Zalo Bot & Web Push để tránh làm phiền).
- **Thông báo tự động đa kênh (Zalo Bot + Web Push PWA) & Popup `🔔 Thông báo`:**
  - Chạy định kỳ trong GitHub Actions (07:00 & 19:00 giờ VN), gửi đồng thời qua **Zalo Bot** và **Web Push (VAPID)** tới điện thoại/trình duyệt kể cả khi đóng app.
  - Báo **Deal HOT** khi phá kỷ lục giá đáy mới (giảm ≥ `50.000đ`) hoặc có deal cuối tuần mới chạm ngưỡng (`≤ 2.500.000đ`), đồng thời gửi thông báo hoàn tất cập nhật (`cron_update`) sau mỗi lần cron chạy xong.
  - Popup **🔔 Thông báo** trên thanh tiêu đề hiển thị badge chưa đọc, nút bật/tắt thông báo đẩy Web Push (có hướng dẫn cài ra Màn hình chính với iOS Safari), lịch sử tin nhắn đã gửi và nút test cục bộ khi chạy dev (`?devNotifyTest=1` trên `localhost`).
- **Chuẩn PWA & Biểu đồ xu hướng giá:** Cài đặt lên màn hình chính iOS/Android/Desktop, xem lại bảng giá gần nhất khi Offline (Service Worker cache App Shell + Firebase RTDB JSON) và biểu đồ biến động giá đáy theo ngày quét.

---

## Cấu trúc dự án

```text
Saleflight/
├── GEMINI.md                            # Tổng hợp mục tiêu, quyết định kiến trúc & nguyên tắc cho AI Agent
├── readme.md                            # Hướng dẫn cài đặt, cấu hình & deploy
├── package.json                         # Các lệnh chạy local, quét giá, tạo khóa VAPID & dependency web-push
├── vercel.json                          # Cấu hình static PWA & cache headers cho Vercel
├── database.rules.json                  # Security Rules cho Firebase Realtime Database
├── .env.example                         # Mẫu biến môi trường (local, GitHub Actions & Vercel)
├── .github/workflows/
│   └── update-flights.yml               # GitHub Actions tự động quét giá 2 lần/ngày + workflow_dispatch
├── api/                                 # Vercel Serverless Functions
│   ├── push-subscribe.js                # API GET/POST/DELETE quản lý Web Push subscription vào Firebase
│   └── sync-flights.js                  # API GET/POST kích hoạt GitHub Actions đồng bộ thủ công + cooldown
├── scripts/
│   ├── config.mjs                       # Cấu hình chặng, 4 lịch cuối tuần, khung giờ, ngưỡng báo & URL hãng bay
│   ├── firebase-rtdb.mjs                # Client Firebase Realtime Database REST + OAuth2 JWT
│   ├── fetch-flights.mjs                # Quét Travelpayouts v3, lọc vé sạch, ghép 1 chiều, ghi Firebase/JSON
│   ├── notify.mjs                       # Gửi thông báo qua Zalo Bot + Web Push (VAPID) + ghi feed lịch sử
│   └── dev-server.mjs                   # Server tĩnh chạy thử PWA tại localhost
└── public/                              # Thư mục PWA được deploy lên Vercel
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js                            # Service Worker cache App Shell, Firebase RTDB & xử lý sự kiện Push
    ├── css/styles.css
    ├── js/
    │   ├── data-config.js               # Khai báo FIREBASE_DATABASE_URL & FIREBASE_ROOT_PATH
    │   └── app.js                       # Logic giao diện, bộ lọc, Web Push, nút Đồng bộ thủ công & toast
    ├── icons/                           # Icon SVG & PNG cho Android/iOS/Desktop
    └── data/                            # Dữ liệu fallback local/demo (không cần commit khi dùng Firebase)
        ├── flights.json                 # Snapshot giá vé local/demo
        ├── history.json                 # Lịch sử giá đáy local/demo
        ├── notifications.json           # Lịch sử thông báo local/demo
        └── alert-state.json             # Trạng thái chống spam local (trên Firebase nằm ở /private/alertState)
```

---

## Hướng dẫn cài đặt & triển khai

### Bước 1: Lấy Travelpayouts API Token (Bắt buộc — Miễn phí)

1. Đăng ký tài khoản miễn phí tại: [https://www.travelpayouts.com/](https://www.travelpayouts.com/)
2. Vào mục **Tools → API** (hoặc **Profile → API token**) để copy **`TRAVELPAYOUTS_TOKEN`**.

---

### Bước 2: Chạy thử trên máy cá nhân (Local)

Yêu cầu: **Node.js >= 20**.

1. **Cài đặt dependencies (`web-push`):**
   ```bash
   npm install
   ```
2. **Xem ngay giao diện PWA tại localhost:**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại: [http://localhost:4173](http://localhost:4173)
   *(Lưu ý: `dev-server.mjs` chỉ phục vụ file tĩnh, không chạy các Vercel Serverless API `/api/*`.)*
3. **Chạy quét giá thật năm 2027 trên máy local:**
   ```bash
   cp .env.example .env
   ```
   Mở `.env`, điền `TRAVELPAYOUTS_TOKEN` (và cấu hình Firebase nếu muốn ghi thẳng lên RTDB), rồi chạy:
   ```bash
   npm run fetch
   ```
4. **Tạo lại dữ liệu mẫu bất cứ lúc nào (để test giao diện):**
   ```bash
   npm run fetch:demo
   ```

---

### Bước 3: Thiết lập Firebase Realtime Database *(Khuyên dùng — Gói Spark 0đ)*

Lưu dữ liệu trên **Firebase Realtime Database (RTDB)** giúp PWA nhận giá mới ngay sau mỗi lần cron hoặc đồng bộ thủ công mà không cần commit JSON vào Git hay rebuild Vercel:

1. Truy cập [Firebase Console](https://console.firebase.google.com/) → tạo dự án mới (gói **Spark — miễn phí**).
2. Vào **Build → Realtime Database → Create Database**:
   - Chọn khu vực **Singapore (`asia-southeast1`)**.
   - Chọn **Start in locked mode** → **Enable**.
   - Copy đường dẫn Database URL (dạng `https://<project-id>-default-rtdb.asia-southeast1.firebasedatabase.app`).
3. Vào tab **Rules** → dán nguyên nội dung file [database.rules.json](./database.rules.json) → bấm **Publish**.
   - Rules mở quyền chỉ đọc (`.read: true`) cho `/saleflight/{meta,deals,oneWay,history,notifications}` và khóa tuyệt đối quyền ghi cùng toàn bộ node `/saleflight/private/*` (`alertState`, `pushSubscriptions`, `syncState`).
4. Tạo **Service Account Key** để GitHub Actions và Vercel API có quyền ghi:
   - Vào **Project settings → Service accounts → Generate new private key** để tải file `.json`.
5. Kết nối với PWA:
   - Điền `FIREBASE_DATABASE_URL` vào [public/js/data-config.js](./public/js/data-config.js).
   - *(Tùy chọn đẩy ngay dữ liệu local sẵn có lên Firebase)*: điền `FIREBASE_DATABASE_URL` và `FIREBASE_SERVICE_ACCOUNT_JSON` vào `.env`, rồi chạy:
     ```bash
     npm run firebase:migrate
     ```

---

### Bước 4: Cấu hình tự động quét giá & Thông báo trên GitHub Actions

1. Push mã nguồn lên GitHub (hỗ trợ cả **Private** và **Public**).
2. *(Tùy chọn — để bật Web Push đẩy thẳng về điện thoại)* Chạy lệnh tạo cặp khóa VAPID miễn phí:
   ```bash
   npm run push:vapid
   ```
   Lưu lại `publicKey` (`VAPID_PUBLIC_KEY`) và `privateKey` (`VAPID_PRIVATE_KEY`).
3. *(Tùy chọn — để bật thông báo Zalo Bot)*:
   - Mở Zalo → tìm Mini App **Zalo Bot Creator** để tạo bot và lấy **`ZALO_BOT_TOKEN`**.
   - Nhắn 1 tin bất kỳ tới bot vừa tạo, điền `ZALO_BOT_TOKEN` vào `.env` local rồi chạy:
     ```bash
     npm run notify:zalo-id
     ```
   - Copy **`ZALO_CHAT_ID`** (nhiều người nhận thì cách nhau bằng dấu phẩy).
4. Trên GitHub repo, vào **Settings → Secrets and variables → Actions**:
   - **Tab Secrets:**
     - `TRAVELPAYOUTS_TOKEN` *(bắt buộc)*
     - `FIREBASE_SERVICE_ACCOUNT_JSON` *(khuyên dùng — chuỗi JSON 1 dòng hoặc Base64)*
     - `ZALO_BOT_TOKEN` & `ZALO_CHAT_ID` *(tùy chọn — Zalo Bot)*
     - `VAPID_PRIVATE_KEY` *(tùy chọn — Web Push PWA)*
   - **Tab Variables:**
     - `FIREBASE_DATABASE_URL`: URL Firebase RTDB của bạn *(khi có biến này, workflow tự bỏ qua bước commit JSON vào Git)*.
     - `FIREBASE_ROOT_PATH`: mặc định `saleflight`.
     - `ALERT_TARGET_PRICE_VND`: ngưỡng giá báo Deal HOT (mặc định `2500000`).
     - `APP_URL`: link PWA Vercel của bạn (VD: `https://saleflight.vercel.app`).
     - `ZALO_BOT_API_BASE`: mặc định `https://bot-api.zaloplatforms.com`.
     - `VAPID_PUBLIC_KEY`: khóa công khai tạo ở bước trên.
     - `VAPID_SUBJECT`: `mailto:email-cua-ban@example.com` hoặc `APP_URL`.
5. Chạy thử lần đầu:
   - Vào **Actions → Update 2027 Flight Prices → Run workflow**.
   - Tick `force_notify: true` nếu muốn test gửi Zalo Bot / Web Push ngay.
   - Workflow tự động chạy 2 lần/ngày lúc **07:00** và **19:00 giờ Việt Nam**.

---

### Bước 5: Deploy lên Vercel & cấu hình API cho Web Push + Nút Đồng bộ

1. Truy cập [https://vercel.com/](https://vercel.com/) (gói **Hobby — Free**) → **Add New… → Project** → chọn repo `Saleflight`.
2. Cấu hình build giữ mặc định (`Output Directory: public` đã khai báo trong [vercel.json](./vercel.json)).
3. Vào **Project Settings → Environment Variables** trên Vercel và thêm các biến sau:
   - **Để lưu thiết bị Web Push (`/api/push-subscribe`) và trạng thái đồng bộ (`/api/sync-flights`):**
     - `FIREBASE_DATABASE_URL`
     - `FIREBASE_SERVICE_ACCOUNT_JSON`
     - `VAPID_PUBLIC_KEY` *(cùng giá trị với GitHub Actions)*
   - **Để nút `↻ Đồng bộ` trên app kích hoạt GitHub Actions (`/api/sync-flights`):**
     1. Trên GitHub, vào **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
     2. Chỉ chọn duy nhất repository `Saleflight`, cấp quyền **Repository permissions → Actions: Read and write** (không cần cấp quyền ghi code).
     3. Thêm token đó vào Vercel với tên **`GITHUB_TOKEN`**.
     4. *(Tùy chọn)* Thêm `GITHUB_REPO` (dạng `owner/repo`, VD `micrsh/saleflight` — nếu deploy từ GitHub thì Vercel tự cung cấp `VERCEL_GIT_REPO_OWNER`/`VERCEL_GIT_REPO_SLUG`) và `SYNC_COOLDOWN_MINUTES` (mặc định `10`).
4. Bấm **Deploy** (hoặc **Redeploy** sau khi thêm biến môi trường).

---

### Bước 6: Cài đặt PWA & Bật thông báo đẩy trên điện thoại

- **iPhone / iPad (Safari):**
  1. Mở link Vercel bằng **Safari**.
  2. Bấm **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.
  3. Mở app từ biểu tượng ngoài Màn hình chính → bấm **🔔 Thông báo** → **Bật thông báo đẩy** *(iOS chỉ hỗ trợ Web Push ở chế độ PWA standalone)*.
- **Android (Chrome / Edge):**
  1. Mở link Vercel → bấm **+ Cài App** (hoặc menu `⋮` → **Cài đặt ứng dụng**).
  2. Mở mục **🔔 Thông báo** → **Bật thông báo đẩy**.

---

## Các lệnh npm hữu ích

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy static PWA server tại `http://localhost:4173` |
| `npm run fetch` | Quét giá thật năm 2027 từ Travelpayouts v3 (đọc `.env`) |
| `npm run fetch:demo` | Tạo lại bộ dữ liệu mẫu trong `public/data/` |
| `npm run firebase:migrate` | Đẩy dữ liệu local `public/data/*.json` lên Firebase RTDB |
| `npm run push:vapid` | Tạo cặp khóa `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` cho Web Push |
| `npm run notify:zalo-id` | Gọi `getUpdates` của Zalo Bot để lấy `ZALO_CHAT_ID` |
| `npm run notify:preview` | Xem trước nội dung tin nhắn Zalo Bot & Web Push (không gửi thật) |
| `npm run notify:test` | Gửi thử thông báo thật theo cấu hình trong `.env` |

---

## Tùy chỉnh nhanh (Settings)

Mọi thông số cốt lõi nằm trong [scripts/config.mjs](./scripts/config.mjs):

| Thông số | Vị trí | Mặc định hiện tại |
|---|---|---|
| Chặng bay & sân bay | `CONFIG.route` | `SGN` ↔ `BKK`, `DMK` |
| Năm săn vé | `CONFIG.year` | `2027` |
| 4 lịch bay cuối tuần | `CONFIG.weekend.schedules` | `T6 → CN` (ưu tiên `★`), `T5 → CN`, `T6 → T2`, `T6 → T3` |
| Số đêm lưu trữ / ghép combo | `CONFIG.minStoredNights`–`maxStoredNights` / `oneWayCombo` | Lưu `1–10` đêm, tự ghép `2–4` đêm (khác hãng & khác sân bay) |
| Khung giờ đẹp (UTC+7) | `CONFIG.outboundWindow` & `returnWindow` | Đi `05:00 – 14:00`, Về `15:00 – 23:59` |
| Website đặt vé hãng bay | `CONFIG.airlineBookingUrls` | Link đặt vé trực tiếp của từng hãng |
| Lịch quét tự động | `.github/workflows/update-flights.yml` | `0 0,12 * * *` (07:00 & 19:00 giờ VN) |
| Đồng bộ thủ công từ app | `api/sync-flights.js` (`SYNC_COOLDOWN_MINUTES`) | Cooldown `10` phút, chặn chạy song song, không gửi Zalo/Web Push |
| Ngưỡng Deal HOT | `ALERT_TARGET_PRICE_VND` | `2.500.000đ` (phá đáy giảm ≥ `50.000đ` hoặc deal cuối tuần ≤ ngưỡng) |

---

## Lưu ý thực tế & Bảo mật
- **Lịch mở bán của hãng bay:** Các hãng thường mở bán vé trước khoảng **9–11 tháng**; các tháng cuối năm 2027 chưa có dữ liệu sẽ hiển thị `Chưa mở bán` và tự cập nhật khi mở lịch bay.
- **Giá cache vs Giá thực tế:** Dữ liệu Travelpayouts phản ánh cache tìm kiếm gần nhất (24–48h), nên hãy bấm nút **Đặt tại [Hãng bay]** trên thẻ deal để kiểm tra và chốt giá cuối cùng trực tiếp tại website hãng.
- **Bảo mật:** Không bao giờ commit file `.env`, Service Account JSON hay bất kỳ token thật nào (`TRAVELPAYOUTS_TOKEN`, `ZALO_BOT_TOKEN`, `GITHUB_TOKEN`, `VAPID_PRIVATE_KEY`) vào Git hoặc `.env.example`.
