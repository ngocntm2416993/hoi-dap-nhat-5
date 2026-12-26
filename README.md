# Hỏi đáp Nhật 5

Cần Python 3.8 trở lên (3.15 cũng được), không phải cài thư viện nào.

- Windows: bấm đúp `run.bat`. macOS, Linux: `python3 server.py`
- Trang tự mở ở http://localhost:8010. Đổi cổng: `python server.py 8020`

Dùng Chrome hoặc Edge để có giọng đọc tiếng Nhật (thường cần mạng).

Mỗi lượt 5 câu: 1 câu yes/no, 1 câu mở rộng cùng chủ đề, 3 câu từ 3 chủ đề khác. Sửa câu hỏi và gợi ý trong `questions.json`. Đổi thời gian ở dòng `LIMIT = 90` đầu file `frontend/app.js`.

Trong lúc trả lời: **Dừng đếm giờ** để giữ đồng hồ, **Xem gợi ý** để xem 3 ý, **Sửa gợi ý** để viết lại theo ý bạn (đồng hồ tự dừng khi sửa). Bản sửa lưu ở `goi-y-cua-toi.json`; nút **Về gợi ý gốc** bỏ bản sửa của câu đó.

Nút **Danh sách câu hỏi và gợi ý** ở màn hình đầu để xem, nghe, sửa tất cả câu hỏi theo bài, hoặc chỉ xem các câu bạn đã sửa.

Câu hỏi mặc định bám theo chủ đề bài học. Câu có `"general": true` trong `questions.json` là câu cũ, chỉ được hỏi khi bật ở màn hình đầu. `src` ghi nguồn câu hỏi.
