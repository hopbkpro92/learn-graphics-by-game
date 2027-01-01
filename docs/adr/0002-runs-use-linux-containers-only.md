# Run chỉ dùng Linux container, không có máy ảo

Ứng dụng được deploy lên server nội bộ, nơi ta không tạo được máy ảo riêng, và phải chạy được trên cả host Linux lẫn Windows. Vì vậy mỗi Run là một Linux container dùng một lần: không mạng, không quyền root, không thấy cấu hình bí mật, có giới hạn CPU, RAM và thời gian. Service điều khiển Run tách khỏi web. Host Windows phải chạy được Linux container (ví dụ qua WSL2); ta không làm bản Windows container.

## Considered Options

- **Máy ảo riêng cho Run**: cách ly tốt hơn, nhưng không tạo được trên server hiện có.
- **Thêm bản Windows container**: bộ render, compiler và sandbox đều khác, nên thành hệ thống Run thứ hai và kết quả chấm có thể lệch nhau.

## Consequences

- Container dùng chung kernel với host, nên mức cách ly này chỉ chấp nhận được khi Learner là người trong nội bộ. Phải xem lại trước khi mở ra Internet.
