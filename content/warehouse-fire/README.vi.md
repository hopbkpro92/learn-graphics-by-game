# Nhà kho có lửa

Tất cả những gì bạn đã viết từ Lesson 1 đến 29, chạy trong một cửa sổ trên máy của bạn. Hãy đi quanh ngọn lửa, và xem card đồ họa của bạn chịu được bao nhiêu hạt. English: [README.md](README.md)

## Bạn cần gì

- Windows 10 hoặc 11, và card đồ họa hỗ trợ Vulkan 1.3. Card onboard trong CPU Intel hoặc AMD đời gần đây là đủ. Hãy cài driver mới nhất.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 trở lên, có workload **Desktop development with C++**. CMake đi kèm sẵn.
- [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). Cứ để các lựa chọn mặc định. Nó có sẵn trình biên dịch shader và validation layer.
- Internet ở lần đầu: CMake tải GLFW, GLM, stb_image và cgltf.

## Chạy bằng Visual Studio

1. Giải nén file zip. Đừng mở file ngay bên trong nó.
2. Mở Visual Studio, chọn **Open a local folder**, rồi chọn thư mục `warehouse-fire`.
3. Chờ đến khi cửa sổ Output báo CMake đã xong.
4. Chọn `warehouse-fire.exe` trong danh sách cạnh mũi tên xanh, rồi nhấn F5.

Nhà kho hiện ra trong một cửa sổ, và lửa bắt đầu cháy.

| Để | Dùng |
| --- | --- |
| đi lại | W, A, S và D |
| nhìn quanh | click vào cửa sổ, rồi di chuyển chuột |
| lấy lại chuột | Esc |
| tăng gấp đôi số hạt lửa, hoặc giảm một nửa | mũi tên lên và xuống |

Thùng gỗ và thùng phuy không cản bạn: bạn đi xuyên qua được.

## Card của bạn làm được đến đâu?

Tiêu đề cửa sổ hiện số hạt, và thời gian GPU làm việc cho một frame. Hãy nhấn mũi tên lên và theo dõi thời gian đó. Chương trình bắt đầu với 10.000 hạt và lên được đến 2.560.000.

- **16,7 ms** là tất cả những gì GPU có, nếu màn hình hiện 60 frame mỗi giây. Lâu hơn thì lửa bắt đầu giật.
- Tiêu đề hiện thời gian chứ không hiện số frame mỗi giây: chương trình chờ màn hình, nên con số đó sẽ đứng ở 60 rất lâu và không cho bạn biết gì.
- Khi ít việc, card đồ họa tự chạy chậm lại để tiết kiệm điện. Vì vậy lúc đầu, số hạt gấp đôi có thể không tốn thời gian gấp đôi.
- Hãy so sánh ở bản Release, không phải Debug.

## Chạy bằng terminal

Mở **Developer PowerShell for VS** ở thư mục này, rồi chạy:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\warehouse-fire.exe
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
| `src/main.cpp` | Cửa sổ và phím, phần CPU của các hạt (Lesson 26 đến 29), và một frame từ acquire đến present |
| `src/scene.h` | Trong nhà kho có gì, và đặt ở đâu |
| `src/renderer.h` | Mọi thứ làm việc với Vulkan (Lesson 2 đến 29) |
| `shaders/particles.*` | Di chuyển mọi hạt, và vẽ lửa (Lesson 26 đến 28) |
| `shaders/smoke.*` | Vẽ khói (Lesson 29) |
| `shaders/shader.*` | Vẽ nhà kho (Lesson 24) |

Có vài thứ mới, vì máy thật cần đến:

- Chương trình chọn giữa nhiều card đồ họa, đổi theo kích thước cửa sổ, và tạm dừng khi cửa sổ bị thu nhỏ.
- Mỗi bước dài bằng frame vừa rồi, không cố định 1/30 giây. Nhờ vậy lửa cháy nhanh như nhau trên mọi máy.
- `Stopwatch` trong `renderer.h` để GPU ghi lại giờ lúc bắt đầu và lúc kết thúc một frame. Trong Vulkan, cách này gọi là **timestamp query**.
- Càng nhiều hạt thì mỗi hạt càng nhỏ, để ngọn lửa không sáng lên.

Ở bản Debug, validation layer ghi lỗi ra console, giống như trên web. Vài thứ để thử:

- Làm lửa màu xanh, cao hơn hoặc rộng hơn: đổi `YOUNG`, `OLD` và `birth` trong `shaders/particles`.
- Thổi tắt lửa khi giữ một phím: lúc đó không được gọi `birth` nữa.
- Nhìn ngọn lửa từ phía sau, qua làn khói. Lửa luôn được vẽ sau cùng, nên khói ở phía trước không che được nó. Hãy vẽ khói sau cùng khi camera đứng ở phía đó.
- Đặt thêm một thùng lửa. Cứ hai hạt thì một hạt có thể thuộc về nó.
- 2.560.000 hạt vẫn quá nhẹ với card của bạn? Hãy tăng `MOST_FIRE`. Mỗi hạt tốn 32 byte bộ nhớ của card, và một lần `vkCmdDispatch` chạy được 65.535 nhóm trên mọi GPU, nên quá 4 triệu hạt thì bạn cần cả nhóm lớn hơn.
- Đo riêng compute shader: thêm cho `Stopwatch` một query thứ ba ngay sau `moveParticles`.

## Khi không chạy được

- **"The Vulkan SDK is missing"**: cài Vulkan SDK, rồi mở lại Visual Studio để nó nhận ra.
- **"slangc is missing"**: Vulkan SDK của bạn quá cũ. Cài bản mới nhất, hoặc dùng GLSL.
- **"No graphics card here can run this program"**: thông báo nói rõ từng card thiếu gì. Hãy cập nhật driver trước.
- **CMake không tải được**: có thể mạng của bạn chặn github.com. Hãy dùng mạng khác một lần; sau đó các file đã nằm trong thư mục build.
