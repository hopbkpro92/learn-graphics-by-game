# Chạy code Vulkan thật trên server, không dùng WebGPU

Trình duyệt không gọi trực tiếp được Vulkan, trong khi Learner cần chạy code thật để hiểu pipeline. Vì vậy mỗi Run được biên dịch và thực thi trong sandbox trên server, render bằng CPU, rồi trả về ảnh và lỗi từ validation layers. Simulation chạy trong trình duyệt và chỉ dùng để giải thích.

## Considered Options

- **WebGPU trong trình duyệt**: chạy ngay và không tốn server, nhưng che đi phần lớn đồng bộ hóa, image layout và quản lý bộ nhớ, tức là những phần khó nhất của Vulkan.
- **Chỉ mô phỏng**: rẻ và minh họa tốt, nhưng không phải code thật.
- **Chạy trên máy Learner**: có GPU thật, nhưng phải cài SDK, compiler và driver trước khi học được bài đầu tiên.

## Consequences

- Server thực thi code không đáng tin cậy, nên phải có sandbox và giới hạn số lượt Run.
- Kết quả là ảnh hoặc clip ngắn, không phải cảnh 3D tương tác thời gian thực.
- Chạy đúng trên CPU chưa chắc đúng trên mọi GPU.
