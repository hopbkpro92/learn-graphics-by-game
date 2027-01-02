# Learn Graphics by Game

Trang web tương tác dạy Vulkan cho người đã biết C++ cơ bản. Learner sửa code Vulkan ngay trên trình duyệt, bấm Run, và nhận lại ảnh cùng các lỗi validation từ chương trình chạy thật trên server.

Kiến trúc hệ thống nằm trong [docs/architecture.md](docs/architecture.md), lý do của các quyết định lớn nằm trong [docs/adr](docs/adr), thuật ngữ nằm trong [CONTEXT.md](CONTEXT.md).

## Khởi động

Cần Docker có Docker Compose 2.24.4 trở lên. Trên Windows 11, dùng Docker Desktop với WSL2 và mở nó trước.

```
docker compose up --build
```

Mở <http://localhost:3000>. Lần đầu mất vài phút để tải và build các image; những lần sau nhanh hơn nhiều. Dừng bằng `Ctrl+C`.

Không cần cấu hình gì thêm. Nếu muốn đổi cổng, mật khẩu database hoặc dùng LDAP khác, chép `.env.example` thành `.env` rồi sửa. Không bao giờ commit `.env`.

Cách chạy này dành cho development: các tài khoản bên dưới ai cũng đọc được, nên trang web chỉ mở trên `127.0.0.1`. Đừng đổi địa chỉ này để mở ra mạng.

Để cài lên server cho nhiều người dùng, làm theo [docs/deploy.md](docs/deploy.md). Để mời người học thử, làm theo [docs/trial](docs/trial/README.md).

## Đăng nhập

Đọc bài không cần đăng nhập, chỉ Run mới cần. Development có sẵn một LDAP server giả lập (`dev-ldap/`) với hai tài khoản:

| Tên đăng nhập | Mật khẩu |
|---|---|
| `an` | `fake-password-an` |
| `binh` | `fake-password-binh` |

Để dùng LDAP khác, đặt các biến `LDAP_*` trong `.env`; `.env.example` giải thích từng biến. Kết nối phải được mã hóa. Nếu LDAP dùng chứng chỉ do công ty tự cấp, trang web cần biết chứng chỉ đó qua `NODE_EXTRA_CA_CERTS`. Không bao giờ ghi địa chỉ hay tài khoản LDAP thật vào file được commit.

Trang web tìm người dùng bằng một tài khoản chỉ đọc, rồi thử mật khẩu của chính họ. Mật khẩu không được lưu và không được ghi log. Muốn thêm cách đăng nhập khác thì viết thêm một `LoginMethod` trong `web/server/`.

## Chạy test

Cần thêm Node.js 22 trở lên. Không cần `npm install` và không cần khởi động hệ thống trước.

```
npm test
```

Lệnh này dựng một bản riêng của toàn bộ hệ thống, chạy bốn nhóm test, rồi dọn sạch. Lần đầu phải tải image có sẵn trình duyệt, nặng vài GB.

- `run-service`: gọi thẳng Run service, với compiler, lavapipe và validation layers thật.
  Nhóm này gồm cả các chương trình cố giả kết quả hoặc phá server.
- `browser`: mở trang web bằng Chromium thật.
- `queue`: gửi nhiều Run cùng lúc vào một Run service có giới hạn nhỏ.
- `cleanup`: chạy sau cùng, kiểm tra không còn container nào sót lại.

Chạy riêng một nhóm: `npm test -- --project browser`.

Kiểm tra kiểu TypeScript: `npm ci`, rồi `npm run typecheck`.

GitHub Actions chạy cả hai lệnh trên cho mỗi pull request và mỗi lần merge vào `main` ([ci.yml](.github/workflows/ci.yml)). Pull request chỉ merge được khi cả `typecheck` và `test` đạt. Khi một mục bị đỏ, bấm vào nó rồi mở bước bị lỗi: cuối log của `npm test` có tên test hỏng và log của web và Run service. CI không deploy; cách cập nhật server nằm trong [docs/deploy.md](docs/deploy.md).

## Các phần của hệ thống

| Thư mục | Vai trò |
|---|---|
| `web/` | Next.js: hiện Lesson và chuyển yêu cầu Run đi. Không truy cập được Docker. |
| `run-service/` | Ghép code của Learner vào Starter Code, chạy trong container, rồi chấm. Chỉ service này điều khiển Docker, và nó không mở cổng ra ngoài Compose. |
| `run-service/sandbox/` | Image mà mỗi Run chạy trong đó. |
| `packages/content/` | Đọc file nội dung, dùng chung cho hai service trên. |
| `dev-ldap/` | LDAP giả lập cho development và test. |
| `content/lessons/` | Nội dung Lesson. |
| `deploy/`, `compose.deploy.yaml` | Cấu hình cho server, tách hẳn khỏi development. |
| `tests/` | Test và các Challenge chỉ dành cho test. |

PostgreSQL lưu Learner, các phiên đăng nhập và tiến độ. Không có trang hay API nào cho người khác xem tiến độ của một Learner. Bảng được tạo và nâng cấp tự động khi web khởi động.

Run service cho tối đa 2 Run chạy cùng lúc, các Run sau xếp hàng. Mỗi Learner chỉ có một Run tại một thời điểm và tối đa 10 Run mỗi phút. Ba con số này đổi được bằng các biến `MAX_*` trong `.env`.

Run service giữ Docker socket, tức là có quyền rất lớn trên máy. Đừng cho service khác dùng chung socket này.

## Viết một Lesson

Thêm một Lesson chỉ cần thêm file nội dung, không phải sửa code của trang web. Cách làm nằm trong [docs/authoring.md](docs/authoring.md).

## Thiết kế giao diện

Skill [Impeccable](.claude/skills/impeccable/ORIGIN.md) (Apache 2.0) nằm trong repo để Claude Code dùng khi sửa giao diện. Chỉ có phần hướng dẫn, không có script hay hook.
