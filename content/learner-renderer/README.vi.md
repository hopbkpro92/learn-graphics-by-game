# Learner Renderer

Tất cả những gì bạn đã viết từ Lesson 1 đến 16, chạy trong một cửa sổ trên máy của bạn. English: [README.md](README.md)

## Bạn cần gì

- Windows 10 hoặc 11, và card đồ họa hỗ trợ Vulkan 1.3. Card onboard trong CPU Intel hoặc AMD đời gần đây là đủ. Hãy cài driver mới nhất.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 trở lên, có workload **Desktop development with C++**. CMake đi kèm sẵn.
- [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). Cứ để các lựa chọn mặc định. Nó có sẵn trình biên dịch shader và validation layer.
- Internet ở lần đầu: CMake tải GLFW, GLM và stb_image.

## Chạy bằng Visual Studio

1. Giải nén file zip. Đừng mở file ngay bên trong nó.
2. Mở Visual Studio, chọn **Open a local folder**, rồi chọn thư mục `learner-renderer`.
3. Chờ đến khi cửa sổ Output báo CMake đã xong.
4. Chọn `learner-renderer.exe` trong danh sách cạnh mũi tên xanh, rồi nhấn F5.

Một thùng gỗ xoay trong cửa sổ. Tiêu đề cửa sổ cho biết card nào đang vẽ. Nhấn Esc để đóng.

## Chạy bằng terminal

Mở **Developer PowerShell for VS** ở thư mục này, rồi chạy:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\learner-renderer.exe
```

## Dùng GLSL thay cho Slang

Thư mục `shaders` có cả hai bản. Để dùng GLSL:

```powershell
cmake -B build -DSHADER_LANGUAGE=glsl
```

Trong Visual Studio, đổi `SHADER_LANGUAGE` ở **Project > CMake Settings**, hoặc đổi giá trị mặc định trong `CMakeLists.txt`.

## Xem code ở đâu

| File | Nội dung |
| --- | --- |
| `src/main.cpp` | Cửa sổ, vòng lặp, và một frame từ acquire đến present (Lesson 15 và 16) |
| `src/renderer.h` | Device, buffer, image, texture, pipeline, swapchain (Lesson 2 đến 16) |
| `shaders/` | Shader của Lesson 16 |

Có ba thứ mới, vì máy thật cần đến: chọn giữa nhiều card đồ họa, swapchain đổi theo kích thước cửa sổ, và tạm dừng khi cửa sổ bị thu nhỏ.

Ở bản Debug, validation layer ghi lỗi ra console, giống như trên web. Vài thứ để thử: đổi `DEGREES_PER_SECOND`, vẽ thêm một thùng, hoặc thay `crate.png` bằng ảnh của bạn.

## Khi không chạy được

- **"The Vulkan SDK is missing"**: cài Vulkan SDK, rồi mở lại Visual Studio để nó nhận ra.
- **"slangc is missing"**: Vulkan SDK của bạn quá cũ. Cài bản mới nhất, hoặc dùng GLSL.
- **"No graphics card here can run this program"**: thông báo nói rõ từng card thiếu gì. Hãy cập nhật driver trước.
- **CMake không tải được**: có thể mạng của bạn chặn github.com. Hãy dùng mạng khác một lần; sau đó các file đã nằm trong thư mục build.
