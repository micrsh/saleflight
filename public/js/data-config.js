/**
 * Cấu hình nguồn dữ liệu cho Saleflight PWA.
 *
 * - Để đọc dữ liệu trực tiếp từ Firebase Realtime Database (khuyên dùng khi deploy):
 *   Điền URL database của bạn vào FIREBASE_DATABASE_URL, ví dụ:
 *   'https://saleflight-2027-default-rtdb.asia-southeast1.firebasedatabase.app'
 *
 * - Để trống ('') nếu muốn đọc trực tiếp từ các file tĩnh ./data/*.json (local dev / demo).
 *   URL này là endpoint public read-only (đã khóa ghi & khóa node /private bằng database.rules.json).
 */
export const FIREBASE_DATABASE_URL = 'https://saleflight-296f4-default-rtdb.asia-southeast1.firebasedatabase.app/';
export const FIREBASE_ROOT_PATH = 'saleflight';
