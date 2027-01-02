# Kiến trúc hệ thống

Trang này mô tả hệ thống **đang chạy như thế nào**: các phần, luồng của một Run, dữ liệu và công nghệ. Các quyết định lớn cùng những lựa chọn đã bỏ nằm trong [docs/adr](adr). Thuật ngữ viết hoa nằm trong [CONTEXT.md](../CONTEXT.md).

Khi sửa code làm trang này sai đi, hãy sửa nó trong cùng pull request.

## Tổng quan

```mermaid
flowchart LR
    B[Trình duyệt] -->|HTTPS| P[Caddy, chỉ khi deploy]
    P --> W[web: Next.js]
    W -->|tìm người, thử mật khẩu| L[(LDAP)]
    W -->|Learner, phiên, tiến độ| D[(PostgreSQL)]
    W -->|code của Learner| R[Run service]
    R -->|docker.sock| E[Docker của host]
    E --> C1[container program]
    E --> C2[container replay]
    F[content/lessons] -.đọc.-> W
    F -.đọc.-> R
```

| Phần | Làm gì | Không được làm gì |
|---|---|---|
| `web` | Hiện Lesson, đăng nhập, lưu tiến độ, chuyển Run đi | Không truy cập Docker, không quyết định phần code ngoài vùng được sửa |
| `run-service` | Ghép code, xếp hàng, chạy container, chấm | Không có cấu hình LDAP, không nối được tới database, không mở cổng ra ngoài |
| Container của Run | Biên dịch và chạy code, hoặc phát lại bản ghi | Không mạng, không quyền root, không thấy bí mật |
| PostgreSQL | Lưu Learner, phiên đăng nhập, tiến độ | Chỉ `web` nối tới được |

Ý chính là tách quyền: phần giữ dữ liệu của Learner không điều khiển được Docker, còn phần điều khiển Docker không biết gì về dữ liệu đó. Các mạng `runs` và `database` trong Compose là mạng nội bộ, và mỗi service chỉ nối vào mạng mà nó cần.

## Luồng của một Run

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant W as web
    participant R as Run service
    participant P as container program
    participant V as container replay
    participant D as PostgreSQL
    B->>W: POST /api/runs (code trong các vùng được sửa)
    W->>D: phiên này là của ai?
    W->>R: POST /runs (thêm mã của Learner)
    R-->>B: queued: chỗ trong hàng đợi
    R-->>B: started
    R->>P: Starter Code đã ghép, file ảnh (stdin)
    P-->>R: log từng bước, bản ghi lệnh Vulkan (stdout)
    R->>V: bản ghi (stdin)
    V-->>R: ảnh, lỗi validation, danh sách lệnh (stdout)
    R->>R: chấm
    R-->>W: result
    W->>D: ghi tiến độ
    W-->>B: result và progress
```

1. **Trình duyệt** chỉ gửi code trong các vùng được sửa, kèm mã Challenge và ngôn ngữ shader.
2. **web** kiểm tra phiên đăng nhập, rồi chuyển yêu cầu đi. Kết quả về theo từng dòng JSON, nên Learner thấy chỗ của mình trong hàng đợi. Đóng trang là hủy Run.
3. **Run service** tự đọc Starter Code từ file và ghép code của Learner vào. Yêu cầu có vùng lạ hoặc thiếu vùng bị từ chối.
4. **Hàng đợi** mặc định cho 2 Run cùng lúc và 20 Run chờ. Mỗi Learner có một Run tại một thời điểm và tối đa 10 Run mỗi phút.
5. **Container `program`** biên dịch shader (10 giây) và C++ (20 giây), rồi chạy chương trình (10 giây). GFXReconstruct ghi lại các lệnh Vulkan. Code của Learner kiểm soát mọi thứ trong container này, nên từ đây chỉ lấy log và bản ghi.
6. **Container `replay`** phát lại bản ghi với validation layers bật. Code của Learner không chạy ở đây. Lý do cần hai container nằm trong [ADR 0003](adr/0003-grade-a-replay-of-the-run.md).
7. **Chấm**, rồi web ghi tiến độ. Lỗi hệ thống không bị tính là một lần chưa đạt.

Toàn bộ hai container có 30 giây.

### Một Run được chấm thế nào

Chỉ đạt khi mọi tiêu chí đều đạt:

- **Ảnh** khớp `expected.png`, trong ngưỡng ghi ở `challenge.json`. Bỏ qua khi Challenge không vẽ gì.
- **Số frame** đúng, khi Challenge có nhiều frame.
- **Validation** không có lỗi nào, kể cả lỗi đồng bộ. Thiếu báo cáo cũng là chưa đạt.
- **Kiểm tra riêng**: chương trình có gọi những lệnh Vulkan mà Challenge yêu cầu.
- Chương trình kết thúc bình thường.

Các trạng thái khác là lỗi shader, lỗi biên dịch, quá thời gian, quá bộ nhớ và lỗi hệ thống.

### Container bị giới hạn ra sao

Cả hai container dùng một lần và bị khóa giống nhau: không mạng, filesystem chỉ đọc, user thường, bỏ mọi capability, 2 CPU, 1 GB RAM, 128 tiến trình. Dữ liệu vào và ra qua stdin và stdout, không mount thư mục nào của host, nhờ vậy chạy giống nhau trên host Linux và Windows.

Container vẫn dùng chung kernel với host. Rủi ro còn lại nằm trong [deploy.md](deploy.md#rủi-ro).

## Nội dung Lesson

Lesson là file trong repo, không nằm trong database. `packages/content` đọc và kiểm tra chúng; cả `web` và Run service dùng chung package này, nên hai bên không hiểu khác nhau về một Challenge.

```
content/lessons/
  milestones.json         các Milestone, theo thứ tự
  _assets/                ảnh và model dùng chung
  <tên lesson>/
    lesson.json           số thứ tự, Milestone, tên
    vi.mdx, en.mdx        bài viết; phần từ "## Challenge:" hiện cạnh code
    questions.json
    challenge/
      challenge.json      file, tiêu chí chấm, Hint
      starter/            code ban đầu, có đánh dấu vùng được sửa
      solution/           một file cho mỗi vùng
      expected.png        ảnh mẫu
```

- File được chép vào image của `web` và Run service lúc build, nên đổi nội dung thì phải build lại.
- File sai làm Lesson báo lỗi thay vì hiện thiếu.
- Hint và Solution chỉ được gửi xuống trình duyệt sau khi Learner mở.
- Simulation là React component trong `web/app/simulations/`, chạy trong trình duyệt và không gọi server.

Cách viết Lesson nằm trong [authoring.md](authoring.md).

### Learner Renderer để tải về

`content/learner-renderer/` (sau Lesson 16), `content/warehouse/` (sau Lesson 24) và `content/warehouse-fire/` (sau Lesson 29) là ba project CMake hoàn chỉnh cho Windows, không dùng code Learner đã viết. `GET /api/downloads/<lesson>` nén project thành file zip khi được gọi, và chỉ trả về cho Learner đã đạt Lesson đó, vì project chứa lời giải của các Lesson trước. Chương trình này chạy trên máy Learner, không được chấm và không gửi gì về server.

Các file trong đó không nằm trong test chung, vì cần Windows và GPU. Workflow `learner-renderer.yml` build nó bằng Visual Studio trên GitHub; việc chạy thử thì làm bằng tay.

## Dữ liệu

```mermaid
erDiagram
    learners ||--o{ sessions : "đăng nhập"
    learners ||--o{ progress : "học"
    learners {
        int id PK
        text login_method
        text username
    }
    sessions {
        bytea token_hash PK
        int learner_id FK
        text name
        timestamptz expires_at
    }
    progress {
        int learner_id PK
        text challenge_id PK
        text passed "own, with_solution hoặc trống"
        int failed_runs
        int hints_opened
        boolean solution_opened
    }
```

- `challenge_id` là tên thư mục của Lesson. Đổi tên thư mục làm mất liên kết với tiến độ cũ.
- Đã đạt thì luôn là đạt, dù các Run sau có hỏng.
- Không có hàm nào đọc tiến độ của nhiều Learner. Người vận hành xem được tổng của từng Lesson, không kèm tên, bằng `deploy/trial.sql`.
- Bảng được nâng cấp khi có truy vấn đầu tiên. Danh sách trong `web/server/db.ts` chỉ được thêm vào cuối.

Những thứ **không** nằm trong database:

| Dữ liệu | Ở đâu |
|---|---|
| Mật khẩu | Không lưu, không ghi log |
| Code Learner đang viết | `localStorage` của trình duyệt. Đổi máy thì không còn |
| Ngôn ngữ, theme, ngôn ngữ shader | Cookie |
| Ảnh và log của Run | Không lưu, chỉ trả về một lần |
| Hàng đợi Run | Bộ nhớ của Run service. Khởi động lại thì mất |

## Đăng nhập

Chỉ Run và mở Hint hoặc Solution cần đăng nhập. `web` tìm người dùng trong LDAP bằng một tài khoản chỉ đọc, rồi thử mật khẩu của chính họ. Sau đó trình duyệt giữ một token ngẫu nhiên trong cookie `HttpOnly`, còn database chỉ giữ hash của token.

Phần còn lại của code chỉ biết interface `LoginMethod`, nên thêm cách đăng nhập khác không ảnh hưởng chỗ khác.

## Công nghệ

| Công nghệ | Dùng cho | Vì sao |
|---|---|---|
| Vulkan thật, lavapipe | Chạy code của Learner | Trình duyệt không gọi được Vulkan, và server không có GPU ([ADR 0001](adr/0001-run-real-vulkan-on-server.md)) |
| Linux container | Cách ly Run | Không tạo được máy ảo trên server, và cần chạy trên cả host Linux lẫn Windows ([ADR 0002](adr/0002-runs-use-linux-containers-only.md)) |
| GFXReconstruct | Ghi và phát lại lệnh Vulkan | Learner không sửa được kết quả chấm ([ADR 0003](adr/0003-grade-a-replay-of-the-run.md)) |
| Validation layers | Tìm lỗi dùng Vulkan sai | Nhiều lỗi vẫn cho ảnh đúng, nhất là lỗi đồng bộ |
| Slang và GLSL | Shader | Slang là mặc định; GLSL vì nhiều project hiện có vẫn dùng |
| Next.js, TypeScript | `web` | Trang và API chung một chỗ, và dùng chung kiểu dữ liệu với Run service |
| Node.js, `node:http` | Run service | Chỉ có vài địa chỉ nội bộ nên không cần framework |
| MDX | Bài viết | Chữ vẫn là Markdown, nhưng đặt được Simulation vào giữa bài |
| PostgreSQL | Tiến độ | Nhiều yêu cầu ghi cùng lúc, và sao lưu được khi đang chạy |
| LDAP | Đăng nhập | Learner dùng tài khoản sẵn có |
| Caddy | HTTPS khi deploy | Cấu hình chỉ vài dòng |
| Playwright | Test | Một công cụ cho cả Run service lẫn trình duyệt thật |
| Docker Compose | Chạy và deploy | Cùng một bộ container ở máy development và server |

Ba dòng đầu có ADR ghi lại các lựa chọn đã bỏ. Các dòng khác chưa có so sánh nào được ghi lại; cột "Vì sao" chỉ nói công nghệ đó giúp gì cho hệ thống này.

## Development và deploy

| | Development | Deploy |
|---|---|---|
| File | `compose.yaml` | `compose.deploy.yaml`, đứng độc lập với `compose.yaml` |
| LDAP | Giả lập, tài khoản công khai | LDAP thật, bắt buộc mã hóa |
| Địa chỉ | Chỉ `127.0.0.1` | Cổng 80 và 443 qua Caddy |
| Cấu hình | Có giá trị mặc định | File ngoài repo; thiếu biến bắt buộc thì không khởi động |

GitHub Actions chạy `typecheck` và `test` cho mỗi pull request, không deploy. Cài đặt, sao lưu và rủi ro nằm trong [deploy.md](deploy.md).

## Giới hạn đã biết

- Chỉ chạy được một Run service, vì hàng đợi nằm trong bộ nhớ.
- Chạy đúng trên lavapipe chưa chắc đúng trên mọi GPU.
- Mức cách ly chỉ phù hợp với người trong nội bộ. Phải xem lại trước khi mở ra Internet.
- Chưa giới hạn số lần thử mật khẩu.
