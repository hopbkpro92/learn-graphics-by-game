# Learn Graphics by Game

Trang web tương tác dạy Vulkan cho người đã biết C++ cơ bản. Learner sửa code Vulkan ngay trên trình duyệt, bấm Run, và nhận lại ảnh cùng các lỗi validation từ chương trình chạy thật trên server.

Thuật ngữ nằm trong [CONTEXT.md](CONTEXT.md), các quyết định kiến trúc nằm trong [docs/adr](docs/adr).

## Khởi động

Cần Docker có Docker Compose 2.24.4 trở lên. Trên Windows 11, dùng Docker Desktop với WSL2 và mở nó trước.

```
docker compose up --build
```

Mở <http://localhost:3000>. Lần đầu mất vài phút để tải và build các image; những lần sau nhanh hơn nhiều. Dừng bằng `Ctrl+C`.

Không cần cấu hình gì thêm. Nếu muốn đổi cổng hoặc mật khẩu database, chép `.env.example` thành `.env` rồi sửa. Không bao giờ commit `.env`.

Chưa có đăng nhập, nên trang web chỉ mở trên `127.0.0.1`. Đừng đổi địa chỉ này để mở ra mạng.

## Chạy test

Cần thêm Node.js 22 trở lên. Không cần `npm install` và không cần khởi động hệ thống trước.

```
npm test
```

Lệnh này dựng một bản riêng của toàn bộ hệ thống, chạy ba nhóm test, rồi dọn sạch. Lần đầu phải tải image có sẵn trình duyệt, nặng vài GB.

- `run-service`: gọi thẳng Run service, với compiler, lavapipe và validation layers thật.
  Nhóm này gồm cả các chương trình cố giả kết quả hoặc phá server.
- `browser`: mở trang web bằng Chromium thật.
- `cleanup`: chạy sau cùng, kiểm tra không còn container nào sót lại.

Chạy riêng một nhóm: `npm test -- --project browser`.

Kiểm tra kiểu TypeScript: `npm ci`, rồi `npm run typecheck`.

## Các phần của hệ thống

| Thư mục | Vai trò |
|---|---|
| `web/` | Next.js: hiện Lesson và chuyển yêu cầu Run đi. Không truy cập được Docker. |
| `run-service/` | Ghép code của Learner vào Starter Code, chạy trong container, rồi chấm. Chỉ service này điều khiển Docker, và nó không mở cổng ra ngoài Compose. |
| `run-service/sandbox/` | Image mà mỗi Run chạy trong đó. |
| `packages/content/` | Đọc file nội dung, dùng chung cho hai service trên. |
| `content/lessons/` | Nội dung Lesson. |
| `tests/` | Test và các Challenge chỉ dành cho test. |

PostgreSQL đã chạy cùng hệ thống nhưng chưa lưu gì, vì tiến độ của Learner chưa được làm.

Run service giữ Docker socket, tức là có quyền rất lớn trên máy. Đừng cho service khác dùng chung socket này.

## Nội dung một Lesson

```
content/lessons/<slug>/
  lesson.json              số thứ tự và tiêu đề
  vi.mdx                   bài viết tiếng Việt
  challenge/
    challenge.json         danh sách file và tiêu chí chấm
    starter/               Starter Code
    solution/<region>.*    lời giải cho từng vùng được sửa
    expected.png           ảnh mẫu
```

Ảnh để chấm được lấy khi chương trình gọi `vkCmdCopyImageToBuffer` trên toàn bộ một image `R8G8B8A8` (`UNORM` hoặc `SRGB`), và phải đúng kích thước trong `challenge.json`. Nếu có nhiều lần chép thì lấy lần cuối. Lý do nằm trong [ADR 0003](docs/adr/0003-grade-a-replay-of-the-run.md).

### Tiêu chí chấm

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

### Vùng được sửa

Vùng Learner được sửa nằm giữa hai dòng đánh dấu trong Starter Code:

```cpp
// >>> edit: clear-color
VkClearColorValue clearColor = {{0.0f, 0.0f, 0.0f, 1.0f}};
// <<< edit
```

Nội dung được chép vào image, nên sau khi sửa hãy chạy lại `docker compose up --build`.
