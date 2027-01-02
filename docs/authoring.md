# Viết một Lesson

Mỗi Lesson là một thư mục trong `content/lessons/`. Tên thư mục là địa chỉ của Lesson trên trang web, chỉ gồm chữ thường, số và dấu gạch nối. Thuật ngữ dùng theo [CONTEXT.md](../CONTEXT.md).

```
content/lessons/milestones.json   các Milestone, theo thứ tự học
content/lessons/_assets/          file ảnh và model dùng chung cho các Challenge
content/lessons/<slug>/
  lesson.json              số thứ tự, Milestone và tiêu đề
  vi.mdx                   bài viết tiếng Việt, luôn phải có
  en.mdx                   bài viết tiếng Anh, ngôn ngữ mặc định của trang
  questions.json           các Question
  challenge/
    challenge.json         danh sách file và tiêu chí chấm
    starter/               Starter Code
    solution/<region>.*    lời giải cho từng vùng được sửa
    expected.png           ảnh mẫu, nhiều frame thì xếp từ trên xuống
```

## Các bước

1. Chép thư mục của một Lesson có sẵn, rồi đổi tên.
2. Sửa `lesson.json`. `number` quyết định vị trí trên con đường học và không được trùng với Lesson khác. `milestone` là `id` của một Milestone trong `milestones.json`; các Lesson của một Milestone phải có số liền nhau. Milestone chưa có Lesson nào thì trang web không hiện.
3. Viết `vi.mdx` và `questions.json`.
4. Viết Challenge: Starter Code, lời giải, ảnh mẫu, tiêu chí chấm.
5. Chạy `npm test`. Test tự tìm mọi Lesson, mở nó ở cả hai ngôn ngữ, và kiểm tra lời giải đạt Challenge.

Nội dung được chép vào image, nên muốn xem trên trang web thì chạy lại `docker compose up --build`.

## Bài viết

`vi.mdx` và `en.mdx` là Markdown, dùng được cả bảng. Không viết tiêu đề cấp 1, vì trang tự hiện tiêu đề từ `lesson.json`. Đặt `<Questions />` ở chỗ muốn hiện các Question, thường là ngay trước phần Challenge.

Đề bài của Challenge nằm ở cuối, bắt đầu bằng đúng một tiêu đề `## Challenge: <tên>`. Trang cắt bài tại đó và đặt đề bài bên trái khung code, nên hãy viết ngắn và đừng dùng bảng. Khung code, nút Run và Hint tự có sẵn.

Nếu Starter Code chưa vẽ ra gì, bài có thể mở đầu bằng `<BeforeAfter />`: ảnh đen hiện tại nằm cạnh ảnh mẫu. Hãy nêu câu hỏi vì sao ảnh đen, rồi trả lời trong bài.

## Question

Mỗi Lesson có 2-3 Question. Learner trả lời sai vẫn đi tiếp được.

```json
[
  {
    "text": { "vi": "Lúc này GPU đã bắt đầu render chưa?" },
    "choices": [
      { "text": { "vi": "Rồi" }, "explanation": { "vi": "Lệnh `vkCmd...` chỉ được ghi vào command buffer." } },
      { "text": { "vi": "Chưa" }, "correct": true, "explanation": { "vi": "GPU chờ `vkQueueSubmit2`." } }
    ]
  }
]
```

Đúng một lựa chọn có `"correct": true`. Mọi lựa chọn đều cần `explanation`: với lựa chọn sai, hãy giải thích vì sao nó sai thay vì chỉ nhắc lại đáp án.

## Simulation

Đặt tên Simulation vào chỗ muốn hiện trong bài viết, ví dụ `<PipelineSimulation />`. Các Simulation có sẵn nằm trong `web/app/simulations/index.ts`. Tên viết sai làm Lesson báo lỗi.

Simulation mới là một React component, nên đây là phần duy nhất của Lesson cần viết code:

1. Chép `web/app/simulations/pipeline.tsx` thành một file mới cùng thư mục.
2. Viết chữ cho cả `vi` và `en` trong `TEXT`. TypeScript báo lỗi nếu thiếu.
3. Dùng `SteppedSimulation` làm khung. Nó lo phần tiêu đề, ghi chú "không chạy code Vulkan", các bước và bàn phím. Bạn chỉ vẽ nội dung của từng bước.
4. Thêm component vào `web/app/simulations/index.ts`.

Vài điều cần giữ:

- Tính kết quả thật từ dữ liệu thay vì vẽ sẵn, để Learner thay đổi dữ liệu thì thấy kết quả đổi theo.
- Đừng chỉ dùng màu để truyền đạt: viết cả bằng chữ hoặc số.
- Dùng `button` và `input` có sẵn của trình duyệt để bàn phím hoạt động.
- Chuyển động đặt bằng CSS `transition`. Khung tự tắt nó khi Learner chọn giảm chuyển động.

## OpenGL Comparison

Dùng khi OpenGL làm hộ một việc mà Vulkan bắt Learner tự làm. Để một dòng trống sau thẻ mở và trước thẻ đóng:

```mdx
<OpenGLComparison>

Trong OpenGL, driver tự chờ GPU.

</OpenGLComparison>
```

## Hint và Solution

Khai báo trong `challenge.json`:

- `hints`: 2-3 Hint, từ gợi nhẹ đến gần như chỉ thẳng chỗ sửa. Hint cuối vẫn không đưa code hoàn chỉnh.
- `solutionNote`: giải thích vì sao lời giải đúng. Code của lời giải nằm trong `challenge/solution/`.

- `passedNote`: lời chúc mừng khi Learner đạt, chỉ dùng cho Challenge đặc biệt như thành phẩm của một Milestone. Có thể bỏ qua.

Trang web chỉ gửi xuống trình duyệt những gì Learner đã mở. Hint mở lần lượt, Solution mở được sau 3 lần Run chưa đạt (`SOLUTION_AFTER_FAILED_RUNS` trong `.env`) hoặc khi Challenge đã đạt.

## Dịch sang tiếng Anh

Trang mở bằng tiếng Anh khi người đọc chưa chọn ngôn ngữ, nên Lesson của một Milestone đã phát hành phải có bản tiếng Anh; test kiểm tra điều này. Vẫn viết tiếng Việt trước, rồi dịch khi nội dung đã ổn định. Thuật ngữ Vulkan và thuật ngữ trong CONTEXT.md giữ nguyên tiếng Anh.

Một Lesson được coi là đã dịch khi có `en.mdx`. Trước lúc đó, người đọc tiếng Anh thấy bản tiếng Việt kèm ghi chú. Khi thêm `en.mdx`, phải thêm luôn `"en"` bên cạnh mọi `"vi"` trong `lesson.json`, `questions.json` và `challenge.json`. Nếu thiếu, Lesson báo lỗi và `npm test` không qua.

Code, tiêu chí chấm và ảnh mẫu dùng chung cho mọi ngôn ngữ.

## Ảnh để chấm

Ảnh để chấm được lấy khi chương trình gọi `vkCmdCopyImageToBuffer` trên toàn bộ một image `R8G8B8A8` (`UNORM` hoặc `SRGB`), và phải đúng kích thước trong `challenge.json`. Nếu có nhiều lần chép thì lấy lần cuối, trừ Challenge nhiều frame ở dưới. Lý do nằm trong [ADR 0003](adr/0003-grade-a-replay-of-the-run.md).

### Nhiều frame

Khi Challenge cần nhìn thấy chuyển động, khai báo số frame trong `image`:

```json
"image": { "width": 320, "height": 320, "frames": 30, "gradedFrames": [0, 10, 20, 29], "channelTolerance": 8, "maxDifferentRatio": 0.001 }
```

- Mỗi lần submit có `vkCmdCopyImageToBuffer` là một frame, đếm từ 0. Chương trình phải vẽ đúng `frames` frame.
- `gradedFrames` là các frame được so với ảnh mẫu. Bỏ trống thì so tất cả.
- `expected.png` chứa mọi frame xếp từ trên xuống, nên ở ví dụ trên nó rộng 320 và cao 9600. Ảnh kết quả của một Run có đúng dạng này, nên có thể lấy từ Run của lời giải.
- Tính chuyển động từ số thứ tự của frame, không từ đồng hồ. Nếu không, mỗi lần Run cho một kết quả khác nhau.
- Tổng dung lượng chưa nén (rộng x cao x 3 x số frame) tối đa 11 MB. 30 frame thì cỡ 320x320 là vừa.

### Swapchain

Để chấm code swapchain, thêm `"source": "present"` vào `image`. Khi đó mỗi lần `vkQueuePresentKHR` là một frame, và ảnh để chấm là nội dung của image đúng lúc được present. Các lệnh copy trong chương trình không được tính.

Server không có màn hình, nên Starter Code tạo surface bằng `VK_EXT_headless_surface` (`vkCreateHeadlessSurfaceEXT`). Phần còn lại giống một chương trình có cửa sổ. Image của swapchain phải là `R8G8B8A8` hoặc `B8G8R8A8`, `UNORM` hoặc `SRGB`.

Quên đổi sang `VK_IMAGE_LAYOUT_PRESENT_SRC_KHR` hoặc quên chờ semaphore là lỗi validation, nên Challenge chưa đạt dù ảnh vẫn đúng.

## Tiêu chí chấm

`challenge.json` khai báo ảnh mẫu và các kiểm tra riêng. Không có lỗi validation luôn là một tiêu chí, không cần khai báo.

```json
{
  "files": ["main.cpp"],
  "image": { "width": 512, "height": 512, "channelTolerance": 8, "maxDifferentRatio": 0.001 },
  "checks": [
    {
      "id": "sync2",
      "title": { "vi": "Device bật synchronization2" },
      "call": "vkCreateDevice",
      "args": { "pCreateInfo": { "pNext": { "synchronization2": true } } }
    }
  ]
}
```

- `image`: `channelTolerance` là độ lệch cho phép của mỗi kênh màu (0-255), `maxDifferentRatio` là tỉ lệ pixel được phép lệch hơn mức đó. Dùng `null` khi chương trình không render; khi đó phải có ít nhất một kiểm tra riêng.
- `checks`: mỗi kiểm tra đếm số lần chương trình gọi thành công `call` với tham số khớp `args`. Mặc định cần ít nhất một lần; thêm `min` hoặc `max` để đổi, ví dụ `"max": 0` là không được gọi.
- `args` chỉ cần ghi những gì quan trọng, theo đúng tên trong Vulkan. Mỗi phần tử của mảng phải khớp một phần tử nào đó của chương trình. `pNext` tìm trong cả chuỗi, không cần đúng thứ tự. Với flags, ghi `"A|B"` nghĩa là phải có cả A và B, có thêm flag khác cũng được.
- Kiểm tra riêng chỉ xem lệnh có được gọi hay không, không xem command buffer chứa nó có được submit hay không. Với Challenge có ảnh, việc so ảnh lo phần đó.

## Vùng được sửa

Vùng Learner được sửa nằm giữa hai dòng đánh dấu trong Starter Code:

```cpp
// >>> edit: clear-color
VkClearColorValue clearColor = {{0.0f, 0.0f, 0.0f, 1.0f}};
// <<< edit
```

Một file có thể có nhiều vùng, và một Challenge có thể có nhiều file. Mỗi vùng có tên riêng, không trùng nhau trong cả Challenge. Muốn mở toàn bộ file, đặt hai dòng đánh dấu ở dòng đầu và dòng cuối của file.

## File chỉ đọc

File không có vùng nào là file chỉ đọc: Learner mở xem được nhưng không sửa được. Dùng nó cho phần code đã học ở các Lesson trước, thường là `helpers.h`, để `main.cpp` chỉ còn phần đang học. Khai báo trong `files` như mọi file khác, rồi `#include "helpers.h"` trong `main.cpp`. Lỗi biên dịch nằm trong file này vẫn được chỉ đúng dòng.

Chỉ `main.cpp` và các file shader được biên dịch trực tiếp, nên code C++ dùng chung phải nằm trong header.

## Shader bằng Slang và GLSL

Learner chọn viết shader bằng Slang hay GLSL, nên mọi Lesson có `shader.slang` phải có cả bản GLSL. Test báo lỗi nếu thiếu.

1. Viết `starter/shader.vert` và `starter/shader.frag` cạnh `shader.slang`, và `starter/shader.comp` nếu có compute shader. File nào cũng bắt đầu từ `main`. Challenge chỉ có compute shader thì chỉ cần `shader.comp`.
2. Đặt tên vùng được sửa khác với bản Slang, thường là thêm `-glsl`, và viết lời giải cho nó: `solution/fragment-glsl.frag`.
3. Thêm `"glsl": {}` vào `challenge.json`. `files` vẫn ghi `shader.slang`; trang tự thay bằng các file GLSL có trong `starter/`.
4. Nếu Hint hoặc lời giải thích nhắc đến cú pháp, ghi bản GLSL vào đó. `null` nghĩa là dùng lại Hint chung:

```json
"glsl": {
  "hints": [null, { "vi": "Dùng `mix`.", "en": "Use `mix`." }],
  "solutionNote": { "vi": "...", "en": "..." }
}
```

`main.cpp` dùng chung cho cả hai: nó đọc `shader.spv`, trong đó có `vertexMain` và `fragmentMain`, và `computeMain` nếu có compute shader. Nếu cần hai bộ shader, thêm file khác vào `files`: `particles.slang` (hoặc `particles.vert`, `particles.frag`, `particles.comp`) thành `particles.spv`. Với Slang, mỗi hàm chính phải có `[shader("vertex")]`, `[shader("fragment")]` hoặc `[shader("compute")]`. Hai bản phải vẽ ra cùng một ảnh, vì chúng dùng chung `expected.png`.

Validation tìm barrier còn thiếu theo cách shader khai báo buffer, không theo việc shader thật sự làm gì. Nên shader nào chỉ đọc một storage buffer thì khai báo nó là chỉ đọc: `StructuredBuffer` trong Slang, `readonly buffer` trong GLSL. Nếu không, validation coi như shader đó cũng ghi và báo lỗi. Nếu cả hai nằm trong một file Slang, khai báo hai biến với hai binding cùng trỏ đến buffer đó, một cho compute shader (`RWStructuredBuffer`) và một cho shader vẽ (`StructuredBuffer`).

Trong bài viết, đặt phần chỉ đúng với một ngôn ngữ vào `<Slang>...</Slang>` hoặc `<Glsl>...</Glsl>`. Thẻ dùng được giữa câu; nếu bên trong có nhiều đoạn thì để một dòng trống sau thẻ mở và trước thẻ đóng. `<ShaderLanguage />` đặt thêm một nút chọn vào bài viết.

## GLM, file ảnh và model 3D

Code của mọi Challenge dùng được GLM, ví dụ `#include <glm/glm.hpp>`.

Để chương trình đọc một file ảnh, đặt file PNG hoặc JPEG vào `content/lessons/_assets/` và ghi tên trong `challenge.json`:

```json
"assets": ["crate.png"]
```

Chương trình thấy file ngay trong thư mục đang chạy:

```cpp
#include <load_image.h>

Image crate = loadImage("crate.png"); // crate.width, crate.height, crate.pixels (RGBA, 4 byte mỗi pixel)
```

`crate.png` là ảnh thùng gỗ của dự án, do `scripts/make-crate.mjs` vẽ ra. Repo là công khai, nên chỉ thêm ảnh và model tự làm hoặc có giấy phép cho phép.

Model 3D cũng khai báo trong `assets`, ở dạng glTF một file (`.glb`):

```cpp
#include <load_model.h>

Model barrel = loadModel("barrel.glb"); // barrel.vertices (position, normal, uv), barrel.indices (uint32_t)
```

`loadModel` chỉ đọc mesh đầu tiên và bỏ qua vật liệu, nên texture là một file ảnh riêng. `barrel.glb` và `barrel.png` là thùng phuy của dự án, `open-barrel.glb` là chiếc thùng đó không có nắp, dùng chung ảnh. Cả ba do `scripts/make-barrel.mjs` tạo ra.
