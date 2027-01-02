# Xì Tố 24

Game xì tố bộ 24 lá (9, 10, J, Q, K, A × 4 chất) để luyện kỹ năng: chơi với 1–3 đối thủ máy, có nặn bài, tỉ lệ thắng, ngưỡng hòa vốn và chấm điểm từng quyết định.

## Luật rút bài

Lượt đi ngược chiều kim đồng hồ (người bên phải bạn đi sau bạn).

1. Ván mới, người ngồi sau người thắng ván trước rút đầu tiên, người thắng rút cuối. Ván đầu của bàn thì bạn rút đầu.
2. Vòng 1 mỗi nhà rút một lá ngửa. Vòng 2 mỗi nhà rút lá tẩy, úp xuống, cùng thứ tự.
3. Chưa tố vội: mỗi nhà rút thêm một lá ngửa nữa. Vòng cược đầu bắt đầu khi mỗi nhà có 3 lá, nên một ván có ba vòng cược (3, 4, 5 lá).
4. Từ lá thứ 3 trở đi, ai có lá ngửa to nhất ở vòng rút lá ngửa liền trước thì rút đầu. Chỉ so số, không so chất; bằng nhau thì ai rút trước ở vòng đó được ưu tiên. Nhà đó đã úp bỏ thì người còn bài ngồi kế sau họ rút đầu.
5. Ai có bài ngửa lớn nhất thì nói trước ở mỗi vòng cược.

Phần này nằm trong `Game.startHand()` và `Game.drawRound()` của `xito-engine.js`; `dealAll()` là bản không ai bỏ bài, dùng cho các mô phỏng.

## Cài lên điện thoại

**Android:** vào mục [Releases](../../releases/tag/android-latest), tải `XiTo24.apk` về máy rồi mở để cài. Nếu máy hỏi, cho phép cài ứng dụng từ nguồn này. Mỗi lần có code mới, GitHub Actions tự build lại bản APK; bản mới cài đè lên bản cũ, không mất thống kê.

**iPhone / iPad (app thật):** vào [Releases › ios-latest](../../releases/tag/ios-latest), tải `XiTo24-unsigned.ipa` về máy tính. File chưa ký nên cần ký bằng Apple ID của bạn khi cài:

1. Cài [Sideloadly](https://sideloadly.io) (Windows/macOS), cắm iPhone vào máy tính bằng cáp.
2. Kéo file `.ipa` vào Sideloadly, nhập Apple ID, bấm *Start*.
3. Trên iPhone: Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị → tin cậy Apple ID đó. Từ iOS 16 cần bật thêm *Chế độ nhà phát triển* (Cài đặt → Quyền riêng tư & Bảo mật).

Với Apple ID miễn phí, app hết hạn sau 7 ngày, chỉ cần cài lại (dữ liệu vẫn giữ). Có tài khoản Apple Developer (99 USD/năm) thì app dùng được 1 năm, hoặc phát qua TestFlight.

**iPhone / iPad qua TestFlight (khuyên dùng khi có tài khoản Apple Developer):** workflow *iOS TestFlight* ký app bằng chứng chỉ Apple quản lý trên đám mây và đẩy thẳng lên App Store Connect. Cài một lần:

1. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs → App, Bundle ID (Explicit) `com.tidusdang.xito24`.
2. appstoreconnect.apple.com → Ứng dụng → **+** → Ứng dụng mới: iOS, tên *Xì Tố 24*, ngôn ngữ Tiếng Việt, chọn Bundle ID ở bước 1, SKU tùy ý (ví dụ `xito24`).
3. App Store Connect → Người dùng và truy cập → Tích hợp → App Store Connect API → Khóa nhóm → **+**, vai trò **Admin**. Tải file `.p8` (chỉ tải được một lần), ghi lại Key ID và Issuer ID.
4. GitHub → Settings → Secrets and variables → Actions → thêm 4 secret: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (dán toàn bộ nội dung file `.p8`).
5. Tab Actions → *iOS TestFlight* → *Run workflow*. Sau 5–30 phút bản build hiện trong TestFlight; thêm mình vào nhóm thử nghiệm nội bộ, cài app TestFlight trên iPhone và nhận bản.

**iPhone / iPad (không cần máy tính):** bật GitHub Pages (Settings → Pages → Source: *GitHub Actions*), chạy workflow *Web app (GitHub Pages)* trong tab Actions, mở trang đó bằng Safari → nút Chia sẻ → *Thêm vào MH chính*. Game chạy toàn màn hình và chơi được khi không có mạng.

## Cấu trúc

| File | Nội dung |
|---|---|
| `xito-engine.js` | Luật chơi, so bài, chia hũ phụ, xác suất, AI. Có bộ đọc cách cược (`game.reads`): mỗi lần một nhà hành động, độ tin về lá tẩy của nhà đó được cập nhật. Huấn luyện viên dùng nó để tính tỉ lệ thắng; Anh Ba (kiểu `pro`, lão luyện) dùng nó để quyết định tố cả hũ, theo hay bỏ |
| `xito-fx.js` | Nặn bài, âm thanh |
| `xito-stage.js` | Bàn chơi 3D (three.js): bàn, dealer, lá bài, chip, máy quay |
| `assets/dealer/` | Hai ảnh dealer đã tách nền (góc cao cho bàn chơi, chính diện cho sảnh). Ảnh do AI tạo, không phải người thật |
| `assets/players/` | Ảnh ba người chơi ngồi sẵn trên ghế, đã tách nền, mỗi người chụp đúng hướng ngồi của ghế mình (Chị Tư và Bác Sáu ở hai góc bàn, Anh Ba ở đầu bàn). Mỗi người hai lớp: lớp trên bàn (thân, tay) và lớp `-low` dưới gầm bàn (chân, ghế) để cái bàn 3D che đúng chỗ. Ảnh do AI tạo, không phải người thật |
| `xito-sim.js`, `xito-lab-data.js` | Mô phỏng 1 triệu ván và dữ liệu kinh nghiệm |
| `sim/run-tay.js`, `xito-tay-data.js` | Đo cách đoán lá tẩy: cho các máy chơi ván có cược thật rồi thống kê lá tẩy theo lá ngửa, cách cược và kiểu xào bài; kèm lời lỗ của từng ghế và các phiên chơi dài ở bàn 4 người (bàn có Anh Ba). Chạy lại bằng `node sim/run-tay.js` (khoảng một giờ trên máy 4 nhân) |
| `xito-predict.js`, `xito-predict-data.js`, `sim/run-predict.js` | Dự đoán lá tẩy của đối thủ và lá sắp rút của từng nhà, chỉ từ những gì bạn nhìn thấy: đếm lá, cách cược, và dấu vết xào bài từ ván trước. Trọng số khớp bằng mô phỏng, kèm độ chính xác đo được; chạy lại bằng `node sim/run-predict.js` (khoảng một phút) |
| `index.html` | Giao diện (dùng chung cho web, PWA và app) |
| `scripts/build-web.mjs` | Đóng gói vào `www/` (font offline, manifest, service worker) |
| `scripts/make-icons.mjs` | Vẽ icon và màn hình khởi động |
| `android/` | Project Android (Capacitor 8) |
| `ios/` | Project iOS (Capacitor 8, Swift Package Manager) |

## Lệnh

```bash
npm install
npm test            # kiểm tra luật chơi
npm run build:web   # tạo www/
npm run apk         # build APK (cần Android SDK, JDK 21)
```
