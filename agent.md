# AGENT.md — SGN ↔ BKK/DMK 2027 Cheap Flight Hunter PWA

## 1. Tổng quan dự án (Project Overview)
Xây dựng một **Progressive Web App (PWA)** tối giản, gọn nhẹ, phục vụ **một mục tiêu duy nhất**: theo dõi, so sánh và săn vé máy bay **khứ hồi** giá rẻ nhất cho chặng **TP.HCM (SGN) ↔ Bangkok (BKK & DMK)** trong suốt **năm 2027** (`01/01/2027 – 31/12/2027`).

### Triết lý thiết kế
- **Tập trung tuyệt đối:** Chỉ phục vụ nhu cầu săn vé khứ hồi SGN ↔ Bangkok (BKK/DMK) năm 2027, không mở rộng thành ứng dụng đặt vé đa năng.
- **Đúng gu giờ bay:** Ưu tiên tự động các hành trình tối ưu thời gian du lịch — **chiều đi sáng/trưa**, **chiều về chiều/tối**.
- **Nhanh và trực quan:** Mở app lên là thấy ngay cặp ngày đi–về nào rẻ nhất, giờ bay đẹp, hãng nào bay.
- **Gọn nhẹ & tiết kiệm:** Kiến trúc đơn giản, dễ bảo trì, ưu tiên vận hành bằng các gói miễn phí (free tier) hoặc chi phí gần như 0đ.

---

## 2. Mục tiêu chức năng (Functional Goals)

### 2.1. Khám phá & Hiển thị giá rẻ nhất năm 2027
- **Cấu hình chặng mặc định:**
  - **Loại vé & Độ dài chuyến đi mặc định:** **Khứ hồi** (`SGN ↔ Bangkok`), hỗ trợ **so sánh song song vé khứ hồi truyền thống và ghép 2 vé 1 chiều (Mix & Match — có thể khác hãng & khác sân bay BKK/DMK)** để luôn tìm ra tổng giá rẻ nhất. Mặc định lọc **3 ngày 2 đêm (2 đêm)** hoặc **4 ngày 3 đêm (3 đêm)**, đồng thời có chế độ xem & tự ghép **vé 1 chiều** riêng từng chặng (`SGN → BKK/DMK` và `BKK/DMK → SGN`).
  - **Sân bay tại Bangkok:** Bao gồm cả **BKK (Suvarnabhumi)** và **DMK (Don Mueang)** (hỗ trợ cả ghép chặng khác sân bay đi/về nếu rẻ hơn, đồng thời gắn nhãn rõ sân bay từng chiều).
  - **Ưu tiên khung giờ đẹp (mặc định bật / ưu tiên xếp hạng):**
    - **Chiều đi (`SGN → BKK/DMK`):** Ưu tiên khung giờ **sáng hoặc trưa** (gợi ý mặc định: `05:00 – 14:00`).
    - **Chiều về (`BKK/DMK → SGN`):** Ưu tiên khung giờ **chiều hoặc tối** (gợi ý mặc định: `15:00 – 23:59`).
- **Lịch giá cả năm 2027 (Calendar / Heatmap View):** Hiển thị mức giá khứ hồi thấp nhất theo từng ngày đi và từng tháng trong năm 2027, làm nổi bật các mốc giá rẻ nhất khớp khung giờ ưu tiên.
- **Top Deal tốt nhất:** Danh sách các cặp ngày đi–về có mức giá khứ hồi tốt nhất (ưu tiên khớp giờ đẹp, bay thẳng) được xếp hạng sẵn để xem nhanh.
- **Thông tin chuyến bay cốt lõi:** Ngày & giờ khởi hành/hạ cánh cho cả 2 chiều, sân bay (BKK hay DMK), hãng hàng không, loại chuyến (bay thẳng / quá cảnh), tổng giá khứ hồi theo **VND** (ghi rõ đã bao gồm thuế phí hay chưa tùy nguồn dữ liệu).

### 2.2. Bộ lọc tối giản (Essential Filters)
- Lọc theo **loại vé**: `Tất cả khứ hồi (Gộp vé khứ hồi + Ghép 2 vé 1 chiều)`, `Chỉ ghép 2 vé 1 chiều`, `Chỉ khứ hồi cùng hãng`, hoặc `Vé 1 chiều (Tự ghép)`.
- Lọc theo **tháng** hoặc **khoảng ngày** trong năm 2027 và **số đêm / độ dài chuyến đi**.
- Bật/tắt hoặc tinh chỉnh **khung giờ ưu tiên** (chiều đi sáng–trưa / chiều về chiều–tối).
- Lọc **chỉ bay thẳng (Direct flights)** hoặc tối đa 1 điểm dừng.
- Lọc theo **ngưỡng giá khứ hồi tối đa** (Target Price).
- Lọc theo **hãng hàng không** hoặc **sân bay tại Bangkok** (`Tất cả BKK+DMK`, chỉ `BKK`, chỉ `DMK`).

### 2.3. Theo dõi biến động giá & Cảnh báo săn vé (Price Tracking & Alerts)
- **Lịch sử giá (Price History):** Lưu lại mốc giá khứ hồi theo thời gian để người dùng đánh giá mức giá hiện tại có thực sự là "đáy" hay đang tăng.
- **Cảnh báo giá mục tiêu (Price Alert):** Cho phép đặt mức giá khứ hồi mong muốn (ví dụ: `< 2.500.000đ` khớp khung giờ đẹp) và gửi thông báo khi phát hiện deal đạt hoặc thấp hơn ngưỡng này.

### 2.4. Chuyển hướng đặt vé nhanh (Quick Booking Deep Link)
- Cho phép bấm trực tiếp từ một deal để mở sang trang đặt vé của hãng hoặc công cụ tìm kiếm (Google Flights, Skyscanner, Traveloka, hãng bay...) với sẵn chặng khứ hồi **SGN ↔ BKK/DMK** và cặp ngày đi–về đã chọn.

---

## 3. Mục tiêu PWA & Trải nghiệm người dùng (PWA & UX Goals)
- **Cài đặt như ứng dụng gốc (Installable):** Có đầy đủ `manifest.webmanifest`, bộ icon chuẩn, chạy ở chế độ `standalone` trên cả Android, iOS và Desktop.
- **Mobile-first & Tốc độ cao:** Giao diện tối ưu cho màn hình điện thoại, thao tác đơn giản bằng một tay, thời gian tải trang đầu nhanh.
- **Hỗ trợ Offline cơ bản:** Dùng Service Worker để cache giao diện (App Shell) và bản chụp dữ liệu giá gần nhất, cho phép xem lại giá ngay cả khi mất mạng kèm nhãn thời gian cập nhật gần nhất (`Last updated`).
- **Thông báo đẩy (Push Notifications) & Mục Thông báo trên UI:** Đẩy cảnh báo tự động duy nhất qua **Zalo Bot**, đồng thời có riêng mục **🔔 Thông báo** trên giao diện PWA để xem lịch sử cảnh báo, deal chạm ngưỡng và trạng thái chưa đọc.

---

## 4. Mục tiêu Dữ liệu & Kỹ thuật (Data & Technical Goals)
- **Kiến trúc nguồn dữ liệu đã chốt (Chiến lược Hybrid — chi phí 0đ):**
  1. **Nguồn chính (Quét rộng cả năm 2027):** **Travelpayouts / Aviasales Data API (v3)** (`/aviasales/v3/prices_for_dates`, `/aviasales/v3/grouped_prices`).
     - Chạy tự động qua **GitHub Actions Cron** (1–2 lần/ngày) quét đủ 12 tháng năm 2027 cho cả `SGN ↔ BKK` và `SGN ↔ DMK`, tiền tệ `VND`.
     - Lọc & chấm điểm các cặp vé khứ hồi khớp khung giờ ưu tiên (**đi sáng/trưa**, **về chiều/tối**), xuất snapshot JSON tĩnh cho PWA đọc tức thì.
  2. **Nguồn xác thực giá live (Tùy chọn Hybrid):** **SerpApi (`google_flights`)** (gói free ~250 lượt/tháng).
     - Chỉ gọi có chọn lọc cho **Top 3–5 cặp ngày rẻ nhất** (hoặc ngày người dùng ghim) để đối chiếu giá live, hãng bay và giờ bay thực tế, đảm bảo không vượt hạn mức miễn phí.
  - Không thực hiện hành vi vượt cơ chế chống bot/CAPTCHA hay scrape trái phép.
- **Triển khai & Lưu trữ (0đ vận hành):**
  - **Hosting PWA:** **Vercel (gói Hobby — miễn phí)**, tự động deploy từ GitHub (hỗ trợ cả repo Private lẫn Public), cung cấp HTTPS & root domain tối ưu cho cài đặt PWA.
  - **Lưu trữ & Cập nhật dữ liệu:** **GitHub Actions Cron** chạy định kỳ → ghi dữ liệu đã xử lý lên **Firebase Realtime Database (gói Spark — 0đ)** theo các node tách gọn (`/saleflight/{meta,deals,oneWay,history,notifications}` + `/saleflight/private/alertState`), hỗ trợ fallback file JSON local khi chạy demo/dev.
  - Frontend đọc dữ liệu công khai qua Firebase RTDB REST JSON (có lazy-load `oneWay` và cache offline bằng Service Worker), tuyệt đối không gọi trực tiếp API hãng bay hay lộ credentials ghi từ trình duyệt người dùng.
- **Bảo mật & Cấu hình:**
  - Lưu `TRAVELPAYOUTS_TOKEN` và `SERPAPI_KEY` (tùy chọn) trong GitHub Secrets / biến môi trường server; tuyệt đối không lộ API key ở frontend hay commit lên Git.
  - Chuẩn hóa đơn vị tiền tệ (**VND**) và múi giờ (**Asia/Ho_Chi_Minh, UTC+7**).

---

## 5. Phạm vi loại trừ (Out of Scope / Non-Goals)
Để giữ dự án luôn đơn giản và đúng trọng tâm, dự án **KHÔNG** hướng tới:
- Hỗ trợ tìm kiếm đa chặng toàn cầu hoặc xây dựng OTA hoàn chỉnh.
- Tích hợp giỏ hàng, thanh toán, xuất vé hay quản lý đặt chỗ.
- Hệ thống đăng ký/đăng nhập tài khoản phức tạp (chỉ cân nhắc nếu thực sự cần cho đồng bộ thông báo ở giai đoạn sau).
- Các tính năng thừa gây nặng giao diện (khách sạn, thuê xe, tin tức du lịch...).

---

## 6. Lộ trình triển khai mục tiêu (Milestones)

1. **Giai đoạn 1 — MVP (Săn giá & PWA nền tảng)**
   - Thiết lập script & GitHub Actions Cron gọi **Travelpayouts Data API v3** quét 12 tháng năm 2027 cho cả `SGN ↔ BKK` và `SGN ↔ DMK`, lưu snapshot JSON (kèm giờ bay 2 chiều để lọc/ưu tiên đi sáng–trưa, về chiều–tối).
   - Tích hợp bước xác thực giá live tùy chọn bằng **SerpApi (`google_flights`)** cho Top 3–5 deal rẻ nhất (tự động bỏ qua gọn gàng nếu chưa cấu hình `SERPAPI_KEY`).
   - Xây dựng giao diện PWA mobile-first: Top deal khứ hồi rẻ nhất (ưu tiên đi sáng/trưa, về chiều/tối) + Lịch giá theo tháng năm 2027 + Bộ lọc cơ bản + Link chuyển sang trang đặt vé.
   - Hoàn thiện cấu hình PWA (Web App Manifest, Service Worker, offline cache, cài đặt được lên màn hình chính) và deploy lên **Vercel**.

2. **Giai đoạn 2 — Theo dõi xu hướng & Tối ưu trải nghiệm**
   - Lưu lịch sử biến động giá theo ngày để nhận diện xu hướng tăng/giảm và mức giá đáy.
   - Bổ sung bộ lọc nâng cao (tùy chỉnh số ngày lưu trú, chỉnh khung giờ đi/về, chọn riêng BKK hoặc DMK, chỉ bay thẳng, lọc hãng bay).
   - Tối ưu hiệu năng, hiển thị rõ độ mới của dữ liệu và trạng thái offline.

3. **Giai đoạn 3 — Cảnh báo săn deal tự động**
   - Cho phép thiết lập ngưỡng giá khứ hồi mục tiêu theo tháng hoặc cả năm 2027 (kèm điều kiện khung giờ đẹp).
   - Tự động gửi thông báo duy nhất qua **Zalo Bot** ngay khi phát hiện giá chạm ngưỡng săn vé hoặc phá đáy mới, kèm mục **🔔 Thông báo** trực quan trên giao diện PWA.

---

## 7. Tiêu chí hoàn thành (Success Criteria)
- Người dùng có thể cài đặt PWA lên điện thoại và mở xem giá khứ hồi SGN ↔ BKK/DMK rẻ nhất năm 2027 trong **< 2 giây**.
- Dữ liệu giá được cập nhật tự động theo lịch, hiển thị minh bạch thời điểm cập nhật gần nhất, sân bay (BKK/DMK) và giờ bay 2 chiều.
- Tự động nổi bật các cặp vé khứ hồi vừa rẻ vừa hợp khung giờ đẹp (**đi sáng/trưa**, **về chiều/tối**) mà không cần tìm thủ công từng ngày.
- Chuyển từ danh sách deal sang trang đặt vé chỉ với **1–2 thao tác**.
- Nhận được cảnh báo tự động khi có mức giá đạt ngưỡng mong muốn (từ Giai đoạn 3).

---

## 8. Nguyên tắc dành cho AI Agent (Agent Guidelines)
- **Ưu tiên sự đơn giản (KISS):** Không over-engineer; chọn giải pháp gọn nhất đáp ứng đúng mục tiêu dự án.
- **Quyết định đã chốt:**
  - **Chặng & Loại vé:** Khứ hồi mặc định `SGN ↔ BKK & DMK` trong năm 2027, gộp so sánh cả **vé khứ hồi truyền thống** lẫn **ghép 2 vé 1 chiều (Mix & Match)** + chế độ xem & tự ghép **vé 1 chiều** riêng lẻ.
  - **Độ dài chuyến đi mặc định:** **3 ngày 2 đêm (2 đêm)** hoặc **4 ngày 3 đêm (3 đêm)**.
  - **Khung giờ ưu tiên:** Chiều đi sáng/trưa (`05:00 – 14:00`), chiều về chiều/tối (`15:00 – 23:59`).
  - **Nguồn dữ liệu:** Hybrid **Travelpayouts Data API v3** (chính, quét định kỳ qua GitHub Actions) + **SerpApi `google_flights`** (tùy chọn xác thực giá live cho Top 3–5 deal).
  - **Cảnh báo vé rẻ nhất (0đ):** Tự động gửi thông báo khi phá kỷ lục giá đáy hoặc xuất hiện deal mới ≤ ngưỡng săn vé **chỉ qua Zalo Bot** (chạy ngay trong GitHub Actions Cron, nhận được kể cả khi đóng app) + **Mục Thông báo (`🔔 Thông báo`) trên giao diện PWA** (hiển thị badge chưa đọc, lịch sử Zalo Bot từ `notifications.json`, danh sách deal chạm ngưỡng và tùy chọn thông báo trình duyệt).
  - **Lưu trữ & Hosting:** **Firebase Realtime Database (Spark — 0đ)** kết hợp **Vercel (Hobby — miễn phí)** & **GitHub Actions Cron** (0 dependencies).
- **Bảo toàn chuẩn PWA:** Mọi thay đổi ở frontend cần đảm bảo không làm hỏng `manifest`, Service Worker, khả năng cài đặt và trải nghiệm trên di động.
- **Minh bạch giới hạn dữ liệu:** Lưu ý rằng vé bay cho các tháng cuối năm 2027 có thể chưa được tất cả hãng hàng không mở bán (thường mở trước ~9–11 tháng); ứng dụng cần hiển thị rõ trạng thái "chưa mở bán / chưa có dữ liệu" thay vì báo lỗi.
