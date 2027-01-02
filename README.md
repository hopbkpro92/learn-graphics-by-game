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

## Viết một Lesson

Thêm một Lesson chỉ cần thêm file nội dung, không phải sửa code của trang web. Cách làm nằm trong [docs/authoring.md](docs/authoring.md).

## Thiết kế giao diện

Skill [Impeccable](.claude/skills/impeccable/ORIGIN.md) (Apache 2.0) nằm trong repo để Claude Code dùng khi sửa giao diện. Chỉ có phần hướng dẫn, không có script hay hook.
