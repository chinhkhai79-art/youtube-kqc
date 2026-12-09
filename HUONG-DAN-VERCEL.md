# Khai-Youtube 1.5.0 – Backend API

1. Đưa toàn bộ thư mục dự án (api, lib, dist, vercel.json) lên GitHub. Root Directory Vercel phải là thư mục dự án; Output Directory = dist.
2. Vercel > Project > Settings > Environment Variables: tạo YOUTUBE_API_KEYS, mỗi key một dòng hoặc ngăn bằng dấu phẩy. Không dùng lại key đã công khai. Bật Sensitive nếu có. Không thêm key vào dist hay GitHub.
3. Redeploy. Mở /api/youtube?endpoint=status; kết quả mong đợi {"configured":true}. Kiểm tra trang chủ, tìm kiếm, kênh, bình luận.
4. Mặc định chế độ máy chủ. Chọn Key cá nhân trong Cài đặt nếu muốn dùng cấu hình cũ. Android mới cần build lại nếu dùng assets cục bộ. iOS dùng web từ Vercel nhận giao diện mới sau deploy; không tạo IPA ở đây.

Backend ưu tiên key đang thành công. Khi lỗi credential hoặc quota được xác định riêng cho key, chuyển sang key kế tiếp, quay vòng một lần tối đa, tạm bỏ qua key lỗi. Hạn mức dự án/quota thông thường: dừng, không dùng nhiều project để tăng quota trái quy định. Các lỗi nội dung, mạng và tốc độ chung không đổi key. Timeout toàn lượt 22 giây. Không gửi key hoặc lỗi thô cho client. Trạng thái key và giới hạn request 60/phút/IP chỉ trong từng instance Vercel, không phải toàn hệ thống. Cần Vercel Firewall hoặc Redis để chống lạm dụng tập trung. Cache CDN 60 giây cho dữ liệu công khai; live chat không cache.

Kiểm thử local: node --test tests/pool.test.mjs; triển khai Vercel thực tế chưa được xác minh. Không chứa API key thật. Hạn mức dự án: https://developers.google.com/youtube/terms/developer-policies-guide
