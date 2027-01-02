# Chấm bản phát lại, không chấm chính chương trình của Learner

Code của Learner chạy cùng process với validation layers và tự ghi ảnh ra file, nên nó sửa được cả báo cáo lẫn ảnh. Vì vậy mỗi Run dùng hai container. Container đầu biên dịch, chạy chương trình và ghi lại các lệnh Vulkan bằng GFXReconstruct. Container thứ hai phát lại bản ghi đó với validation layers bật, và không bao giờ chạy code của Learner. Ảnh và lỗi validation dùng để chấm chỉ lấy từ container thứ hai.

Hai layer nhỏ của dự án chạy khi phát lại. `guard` bỏ các cấu hình mà chương trình dùng để tắt validation, và giữ lại báo cáo khi có nhiều instance. `readback` lưu ảnh ngay sau khi GPU chép xong, trước khi chương trình kịp ghi đè vào vùng nhớ đó.

## Considered Options

- **Chạy chương trình bằng user khác, chỉ đổi quyền file**: chặn được việc sửa file sau khi chạy, nhưng validation layers vẫn nằm trong process của Learner nên báo cáo vẫn giả được.
- **Tìm code đáng ngờ trước khi chạy**: C++ có quá nhiều cách viết để lọc hết.
- **Chấp nhận lỗ hổng**: nhóm đầu là đồng nghiệp nên ít rủi ro, nhưng kết quả "Đạt" sẽ không còn đáng tin khi mở rộng.

## Consequences

- Chương trình phải đưa ảnh ra bằng `vkCmdCopyImageToBuffer` từ một image RGBA8. File ảnh do chương trình tự ghi không được dùng để chấm.
- Learner vẫn có thể tạo đúng ảnh bằng cách khác với ý của bài, ví dụ tô màu từ CPU rồi chép vào image. Việc đó thuộc về các kiểm tra riêng của từng Challenge.
- Bản ghi là dữ liệu không đáng tin cậy. Một lỗi trong GFXReconstruct có thể bị lợi dụng để giả kết quả, nhưng container thứ hai vẫn bị khóa như container đầu.
- Image của Run phải tải Vulkan SDK khi build lần đầu (khoảng 300 MB), và phiên bản GFXReconstruct phải đi cùng phiên bản Vulkan của Debian.
- Dữ liệu CPU ghi vào bộ nhớ đã map chỉ vào bản ghi nếu GFXReconstruct nhận ra lần ghi đó. Chế độ `page_guard` nhận ra bằng cách khóa trang bộ nhớ, nên chương trình của Learner được link thêm `recordable_io.cpp` để vẫn đọc và ghi file thẳng từ vùng này được. Chế độ `unassisted` làm mất dữ liệu ghi trước `vkUnmapMemory`.
- Bản ghi có swapchain được phát lại trên headless surface với `--swapchain captured`. Mặc định GFXReconstruct đưa image của riêng nó vào thay, nên present sai layout hoặc quên chờ semaphore sẽ không bị phát hiện.
