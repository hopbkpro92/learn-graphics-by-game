# Nhà kho

Tất cả những gì bạn đã viết từ Lesson 1 đến 24, chạy trong một cửa sổ trên máy của bạn. Lần này bạn đi lại được trong đó. English: [README.md](README.md)

## Bạn cần gì

- Windows 10 hoặc 11, và card đồ họa hỗ trợ Vulkan 1.3. Card onboard trong CPU Intel hoặc AMD đời gần đây là đủ. Hãy cài driver mới nhất.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 trở lên, có workload **Desktop development with C++**. CMake đi kèm sẵn.
- [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). Cứ để các lựa chọn mặc định. Nó có sẵn trình biên dịch shader và validation layer.
- Internet ở lần đầu: CMake tải GLFW, GLM, stb_image và cgltf.

## Chạy bằng Visual Studio

1. Giải nén file zip. Đừng mở file ngay bên trong nó.
2. Mở Visual Studio, chọn **Open a local folder**, rồi chọn thư mục `warehouse`.
3. Chờ đến khi cửa sổ Output báo CMake đã xong.
4. Chọn `warehouse.exe` trong danh sách cạnh mũi tên xanh, rồi nhấn F5.

Nhà kho hiện ra trong một cửa sổ. Tiêu đề cửa sổ cho biết card nào đang vẽ.

| Để | Dùng |
| --- | --- |
| đi lại | W, A, S và D |
| nhìn quanh | click vào cửa sổ, rồi di chuyển chuột |
| lấy lại chuột | Esc |

Thùng gỗ và thùng phuy không cản bạn: bạn đi xuyên qua được.

## Chạy bằng terminal

Mở **Developer PowerShell for VS** ở thư mục này, rồi chạy:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\warehouse.exe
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
| `src/main.cpp` | Cửa sổ, bàn phím và chuột (Lesson 18), các đèn, và một frame từ acquire đến present |
| `src/scene.h` | Trong nhà kho có gì, và đặt ở đâu |
| `src/renderer.h` | Mọi thứ làm việc với Vulkan, cho đến shadow map (Lesson 2 đến 24) |
| `shaders/` | Shader của Lesson 24 |

Có ba thứ mới, vì máy thật cần đến: chọn giữa nhiều card đồ họa, swapchain đổi theo kích thước cửa sổ, và tạm dừng khi cửa sổ bị thu nhỏ.

Ở bản Debug, validation layer ghi lỗi ra console, giống như trên web. Vài thứ để thử:

- Thêm thùng trong `placeCrates`, hoặc dời đèn chính trong `main.cpp`.
- Đi nhanh hơn khi giữ Shift.
- Cho một chiếc đèn đung đưa. Hiện vị trí của nó chỉ được tính một lần, nên bạn phải tính lại cho mỗi frame. Đừng quên `lampMatrix`.
- Tăng shadow map lên 2048 pixel. `SHADOW_SIZE` và `PIXEL` trong shader phải đi cùng nhau.
- Dùng model của bạn. Trong Blender, hãy xuất ra **glTF Binary (.glb)**. Chương trình đọc mesh đầu tiên, và mesh đó cần có normal và tọa độ texture.

## Khi không chạy được

- **"The Vulkan SDK is missing"**: cài Vulkan SDK, rồi mở lại Visual Studio để nó nhận ra.
- **"slangc is missing"**: Vulkan SDK của bạn quá cũ. Cài bản mới nhất, hoặc dùng GLSL.
- **"No graphics card here can run this program"**: thông báo nói rõ từng card thiếu gì. Hãy cập nhật driver trước.
- **CMake không tải được**: có thể mạng của bạn chặn github.com. Hãy dùng mạng khác một lần; sau đó các file đã nằm trong thư mục build.
