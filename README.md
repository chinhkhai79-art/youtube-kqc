# Khai-Youtube

Ứng dụng tiếng Việt để khám phá video YouTube công khai, phát tệp trên thiết bị và lưu video. Web và APK dùng chung giao diện trong `dist/`.

## Xem video

- Trang chủ chọn video từ bảng phổ biến tại Việt Nam và đổi nhóm đề xuất mỗi lần tải lại. Mục **Video ngắn** lấy video đăng trong ba ngày gần nhất. Nguồn của hai danh sách được làm mới theo ngày Việt Nam. Tìm kiếm ưu tiên kênh khớp tên và hiển thị video mới của kênh trước kết quả khác.
- Dán liên kết YouTube vào ô tìm kiếm rồi nhấn Enter. Trang xem mở ngay trong Khai-Youtube, có mô tả, bình luận công khai, liên kết tới trang kênh và danh sách video xem tiếp. Trình nhúng có thể hiển thị quảng cáo và tuân theo quyền phát nhúng của từng video.
- Nút **Sáng/Tối** trên thanh đầu trang lưu lựa chọn giao diện trên thiết bị.
- **Xem tiếp** có bộ lọc **Liên quan**, **Của chủ kênh**, **Tất cả** và **Dành cho bạn**. **Tất cả** trộn video cùng chủ đề từ kênh đang xem và các kênh khác. Mục **Liên quan** tìm theo tiêu đề và thẻ, lấy tối đa 30 video mỗi lượt và có nút **Xem thêm**. Lượt thích, không thích và theo dõi phục vụ gợi ý trong Khai-Youtube và lưu theo hồ sơ trên thiết bị.
- Bấm ảnh hoặc tên kênh để xem ảnh bìa và video của kênh. Sắp xếp video theo **Mới nhất**, **Phổ biến** hoặc **Cũ nhất**, xem các buổi phát trực tiếp hoặc tìm video trong kênh. Nút **Giới thiệu** mở mô tả đầy đủ, số liệu công khai và cách sao chép liên kết mở kênh trong Khai-Youtube.
- Thanh phát có tua 10 giây, âm lượng, tốc độ và toàn màn hình. Menu bánh răng hiển thị chất lượng hiện tại khi nguồn phát cung cấp. Đổi chất lượng YouTube trong trình nhúng chính thức.
- Nút **Phát video kế tiếp** và tùy chọn **Tự động phát** dùng thứ tự của tab **Xem tiếp** đang chọn. Tự động phát mặc định tắt.
- Tệp video trực tiếp có nút **Cửa sổ nổi** trên APK Android hoặc trình duyệt hỗ trợ Picture-in-Picture. Trên APK, chọn **Phát khi khóa màn hình** để chuyển tệp HTTPS sang phiên phát Android có điều khiển qua thông báo. Với video YouTube, nút **Mở trên YouTube** dẫn đến trình phát chính thức.
- **Dành cho bạn** đưa video chưa xem đăng trong 7 ngày từ kênh đang theo dõi lên trước gợi ý thông thường.
- Livestream đang phát có khung **Trò chuyện trực tiếp** để đọc tin nhắn công khai bằng YouTube Data API key. Có thể thu gọn hoặc mở buổi phát trên YouTube để gửi tin nhắn.
- Dấu **×** xóa từng tìm kiếm gần đây. Nút **Sao chép liên kết video** cạnh **Quay lại** sao chép URL YouTube của video đang xem. Nút **Lên đầu trang** hiện khi cuộn xuống và ẩn sau 10 giây không cuộn.
- Ô tìm kiếm cũng nhận URL HTTPS của tệp MP4, WebM, OGV, M4V hoặc MOV. Khả năng phát tùy codec trên thiết bị.
- Bộ nhớ trình duyệt hoặc APK lưu video đã đánh dấu, lịch sử và vị trí phát của phim mở. Đăng nhập Google tạo tủ phim riêng trên thiết bị. Tủ phim chưa đồng bộ giữa các thiết bị hay với tài khoản YouTube.

## Web trên Vercel

`vercel.json` cấu hình website tĩnh với thư mục đầu ra `dist`. Repo GitHub dùng nhánh `main` làm nguồn production cho dự án Vercel hiện có. [Mã nguồn](https://github.com/chinhkhai79-art/youtube-kqc) · [Website](https://khai-youtube.vercel.app/)

Trong **Settings → Environment Variables**, đặt Secret `YOUTUBE_API_KEYS` cho **Production**. Nhập key của cùng một dự án Google Cloud theo thứ tự ưu tiên, mỗi key một dòng hoặc ngăn bằng dấu phẩy. Sau khi đổi biến, triển khai lại và kiểm tra `/api/youtube?endpoint=status`. Máy chủ và chế độ key cá nhân giữ key đang hoạt động, chuyển sang key kế tiếp khi gặp lỗi riêng của key và quay về đầu danh sách sau key cuối. Khi hết lượt tìm kiếm chung của dự án, **Xem tiếp** dùng video của kênh hoặc gợi ý đã tải nếu có.

Để xem trước cục bộ, chạy `python -m http.server 8742 --directory dist` từ thư mục gốc rồi mở [localhost](http://localhost:8742/).

Gói Hobby dành cho dự án cá nhân phi thương mại theo [điều kiện của Vercel](https://vercel.com/docs/plans/hobby).

## API key tìm video YouTube

1. Bật **YouTube Data API v3** trong Google Cloud. Tạo API key chỉ cấp quyền cho API này. Với key dùng trên web, có thể giới hạn theo địa chỉ website Vercel trong phần **Website restrictions**.
2. Trong web hoặc APK, vào **Cài đặt → YouTube Data API**. Dán mỗi key trên một dòng để tự lưu danh sách hợp lệ. Mở tab **Kiểm tra key** ở khung công cụ và chọn **Kiểm tra key YouTube** để xem trạng thái đọc và tìm kiếm theo từng key.
3. Tìm theo từ khóa, mở danh sách phổ biến hoặc tải trang kết quả tiếp theo. Mặc định dùng backend Vercel; chế độ cá nhân giữ key đang hoạt động và chuyển tuần tự khi lỗi xác thực. Ô nhập bỏ dòng trống và key trùng.

Chỉ nhập key thuộc cùng dự án Google Cloud. Nếu Google từ chối hoặc báo hết quota, ứng dụng hiển thị lỗi. Bạn có thể kiểm tra hạn mức hoặc xin tăng quota trong Google Cloud. Dùng **Nạp từ tệp** để điền danh sách từ tệp TXT, mỗi dòng một key, rồi chọn **Lưu Key**. API key nằm trên thiết bị và được gửi tới Google để truy vấn dữ liệu. Đăng nhập Google được cấu hình riêng bằng OAuth Client ID. [Tài liệu YouTube Data API](https://developers.google.com/youtube/data/getting-started) · [Hạn mức và kiểm tra tuân thủ](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits)

Bộ đếm quota theo dõi yêu cầu do ứng dụng gửi trên thiết bị này từ đầu ngày theo giờ Thái Bình Dương. Tổng mức sử dụng dự án có trong Google Cloud, gồm cả những ứng dụng hoặc thiết bị khác.

## Đăng nhập Google

1. Tạo màn hình đồng ý OAuth và **OAuth client ID** loại **Web application** trong Google Cloud. Nếu ứng dụng ở chế độ Testing, thêm email thử nghiệm. Phần **Cấu hình Google OAuth** có liên kết mở từng trang.
2. Với web, thêm origin của dự án Vercel vào **Authorized JavaScript origins**, chẳng hạn `https://du-an-cua-ban.vercel.app`. Nếu dùng tên miền riêng, thêm cả origin đó.
3. Mở **Đăng nhập → Cấu hình Google OAuth**. Web OAuth Client ID mặc định được điền từ `dist/config.js`. Để dùng ID khác trên thiết bị này, thay giá trị trong ô nhập rồi nhấn **Lưu Client ID**.
4. Với APK, tạo thêm **OAuth client ID** loại **Android** trong cùng dự án Google Cloud. Sao chép package `app.khaiyoutube.android` và SHA-1 trong phần **Cấu hình Google OAuth** của APK đang cài. Trong APK vẫn nhập **Web OAuth Client ID**. Thiết bị cần Google Play Services để chọn tài khoản Google.

Chứng thư dùng để ký bản APK đính kèm có SHA-1 `86:74:B8:17:95:B4:43:6E:A8:3C:91:56:08:4C:95:9E:75:CC:70:7C`.

Web dùng Google Identity Services. APK gọi Credential Manager của Android qua giao diện WebView giới hạn trong ứng dụng. Cả hai xác thực chữ ký, audience, issuer, thời hạn và nonce của ID token từ Google. Token chỉ dùng trong phiên để chọn tủ phim cục bộ.

## Build Android

Bản cài thử chạy trên Android 8 trở lên. Dự án build với JDK 17, Gradle 8.13, Android SDK 36 và Build Tools 36.0.0. Mở thư mục `android/` trong Android Studio hoặc chạy lệnh sau trong thư mục đó.

```powershell
gradle assembleDebug
```

APK tạo tại `android/app/build/outputs/apk/debug/app-debug.apk`. Dùng `gradle signingReport` hoặc `apksigner verify --print-certs` để lấy SHA-1. SHA-1 phụ thuộc khóa đã dùng để ký từng APK.

## Nguồn tham khảo

- MorpheApp được dùng để tham khảo các công cụ phát. Khai-Youtube dùng trình phát YouTube chính thức và trình phát HTML5 cho video trực tiếp. [MorpheApp](https://github.com/morpheapp) · [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
- Ví dụ triển khai Google Identity Services trên web và Credential Manager trên Android. [Google Workspace Browser Samples](https://github.com/googleworkspace/browser-samples) · [Android Identity Samples](https://github.com/android/identity-samples)
- Phim và ảnh trích từ phim thuộc Blender Foundation. Tín dụng và giấy phép của từng phim có trong trình phát và `dist/catalog.js`. [Blender Studio](https://studio.blender.org/films/)
