# Cài lên server

Hướng dẫn cho người vận hành. Cùng một bộ Linux container chạy trên server Linux và trên Windows Server chạy được Linux container.

**Chỉ cài trong mạng nội bộ.** Trang này chạy code C++ do Learner viết. Đọc [Rủi ro](#rủi-ro) trước khi cài.

Trên Windows, chạy các lệnh bằng PowerShell. Lệnh nào khác giữa hai hệ thì có ghi cả hai.

## 1. Kiểm tra server

Server cần:

- Docker chạy Linux container, có Docker Compose 2.24.4 trở lên (`docker compose version`).
- CPU x86-64 có 4 nhân, 4 GB RAM, 20 GB ổ đĩa còn trống. Không cần GPU.
- Git, và mạng Internet khi cài. Server không có Internet thì xem [Cài không cần Internet](#cài-không-cần-internet).

Tải repo về rồi chạy lệnh kiểm tra. Lệnh này không thay đổi gì trên server:

```
git clone https://github.com/hopbkpro92/learn-graphics-by-game.git
cd learn-graphics-by-game
docker run --rm -v "${PWD}/deploy:/deploy:ro" alpine sh /deploy/check.sh
```

Nếu Docker báo `no matching manifest for windows`, Docker đang ở chế độ Windows container và cần chuyển sang Linux container.

Trên Windows, CPU, RAM và ổ đĩa được báo là phần mà WSL2 được dùng, không phải của cả server. Hãy tự xem thêm dung lượng trống của ổ đĩa Windows.

## 2. Chuẩn bị cấu hình

Mọi thông tin bí mật nằm trong một thư mục **ngoài repo**:

```
learn-graphics-config/
  deploy.env        chép từ deploy/deploy.env.example
  tls/cert.pem      chứng chỉ HTTPS, kèm các chứng chỉ trung gian
  tls/key.pem       khóa riêng của chứng chỉ
  ldap/ca.pem       chỉ cần khi LDAP dùng chứng chỉ do công ty tự cấp
```

Ví dụ `/etc/learn-graphics-config` trên Linux hoặc `C:\learn-graphics-config` trên Windows. Chỉ cho người vận hành đọc thư mục này. Riêng `ldap/ca.pem` không bí mật, và phải cho mọi người đọc được (`chmod 644`, thư mục `ldap` là `755`).

Điền các biến trong `deploy.env`. File mẫu giải thích từng biến. Thiếu một biến bắt buộc thì hệ thống không khởi động và báo tên biến đó.

Chứng chỉ phải đúng với tên trong `SITE_HOST` và do nơi mà máy của Learner tin tưởng cấp. Thường bộ phận IT của công ty cấp được.

## 3. Đặt lệnh tắt

Các bước sau dùng lệnh tắt `lg`, chạy trong thư mục của repo. Sửa đường dẫn cho đúng với server của bạn.

Linux:

```sh
lg() { docker compose -f compose.deploy.yaml --env-file /etc/learn-graphics-config/deploy.env "$@"; }
```

Windows:

```powershell
function lg { docker compose -f compose.deploy.yaml --env-file C:\learn-graphics-config\deploy.env @args }
```

Đừng chạy `docker compose` mà thiếu `-f compose.deploy.yaml`. Khi đó Docker dùng bản development, có sẵn tài khoản ai cũng biết.

## 4. Cài và khởi động

```
lg up -d --build --wait
```

Lần đầu mất nhiều phút để tải và build. Lệnh kết thúc không báo lỗi nghĩa là mọi service đã sẵn sàng. Sau đó kiểm tra ba việc:

1. Mở `https://<SITE_HOST>`. Trình duyệt không được cảnh báo về chứng chỉ.
2. Đăng nhập bằng một tài khoản thật.
3. Bấm Run ở Lesson 1 và nhận được kết quả.

Các service tự khởi động lại cùng Docker. Trên Linux, bật Docker cùng hệ thống bằng `systemctl enable docker`.

## 5. Đo Run

```
lg exec run-service node run-service/src/measure.ts
```

Lệnh này Run Solution của mọi Lesson, rồi Run bài nặng nhất nhiều lần cùng lúc. Nó mất khoảng một đến vài phút, không cần đăng nhập và không ghi gì vào database. Người đang học lúc đó phải chờ lâu hơn.

Mọi Lesson phải ĐẠT. Dòng cuối cho biết `MAX_CONCURRENT_RUNS` hiện tại có hợp với server không. Muốn cho nhiều người Run cùng lúc hơn, tăng số này trong `deploy.env` nhưng không vượt quá số mà lệnh kiểm tra ở bước 1 gợi ý, chạy lại `lg up -d --wait`, rồi đo lại.

Để so sánh: máy development (Ryzen 7 8845HS, 2 Run cùng lúc) mất 46 giây cho cả lệnh, Run lâu nhất 6,7 giây, RAM của mọi Run cùng lúc tối đa 327 MB.

Trước khi mời người học, đọc [trial/README.md](trial/README.md).

## Khi có lỗi

```
lg ps
lg logs --tail 50 web
```

Thay `web` bằng `proxy`, `run-service` hoặc `postgres` khi cần. Log không chứa mật khẩu hay tên đăng nhập của Learner.

| Triệu chứng | Nguyên nhân hay gặp |
|---|---|
| `proxy` khởi động lại liên tục | Thiếu `tls/cert.pem` hoặc `tls/key.pem`, hoặc hai file không đi với nhau |
| Trang web mở được nhưng đăng nhập báo lỗi hệ thống | Xem log của `web`: sai địa chỉ LDAP, sai `LDAP_BIND_*`, hoặc thiếu `ldap/ca.pem` |
| Log của `web` có `Ignoring extra certs` | Không có `ldap/ca.pem`. Bình thường nếu LDAP dùng chứng chỉ công khai |
| Mọi Run đều báo lỗi hệ thống | Xem log của `run-service` |
| Run hay báo quá thời gian khi đông người | Giảm `MAX_CONCURRENT_RUNS`, rồi [đo lại](#5-đo-run) |
| `web` báo sai mật khẩu PostgreSQL | `POSTGRES_PASSWORD` đã đổi sau lần cài đầu. Đặt lại giá trị cũ |

## Cập nhật

Ghi lại phiên bản đang chạy và sao lưu trước:

```
git rev-parse HEAD
```

Sau khi [sao lưu](#sao-lưu-và-phục-hồi):

```
git pull
lg up -d --build --wait
```

Trang web ngừng vài giây. Run đang chạy dở sẽ bị hủy, Learner chỉ cần bấm lại. Database được nâng cấp tự động.

Nếu `deploy/Caddyfile` có thay đổi, hoặc bạn vừa thay chứng chỉ, chạy thêm `lg restart proxy`.

## Quay lại bản cũ

```
git checkout <phiên bản đã ghi lại>
lg up -d --build --wait
```

Nếu bản cũ không chạy được với database đã nâng cấp, phục hồi bản sao lưu làm trước khi cập nhật. Để cập nhật tiếp về sau, chạy `git switch main` trước.

## Sao lưu và phục hồi

Chỉ database cần sao lưu: nó giữ Learner và tiến độ. Hãy giữ riêng một bản của thư mục cấu hình.

Sao lưu, không cần dừng hệ thống:

```
lg exec postgres pg_dump -U app -Fc -f /tmp/backup.dump app
lg cp postgres:/tmp/backup.dump backup.dump
```

Đổi tên `backup.dump` theo ngày và cất ở máy khác. File này có tên đăng nhập và tiến độ của Learner, nên chỉ người vận hành được đọc. Trên Linux, chạy thêm `chmod 600 backup.dump`, vì file được tạo ra thì ai cũng đọc được.

Phục hồi. Các lệnh này **xóa dữ liệu hiện tại** và thay bằng bản sao lưu:

```
lg stop web
lg cp backup.dump postgres:/tmp/backup.dump
lg exec postgres dropdb -U app --force app
lg exec postgres createdb -U app app
lg exec postgres pg_restore -U app -d app --exit-on-error /tmp/backup.dump
lg up -d --wait
```

## Cài không cần Internet

Build trên một máy có Internet, với cùng phiên bản của repo và một `deploy.env` bất kỳ đã điền đủ biến:

```
lg build
lg pull proxy postgres
docker save -o images.tar lgbg-deploy-web lgbg-deploy-run-service lgbg-deploy-run caddy:2-alpine postgres:17-alpine
```

Chép `images.tar` và repo sang server, rồi:

```
docker load -i images.tar
lg up -d --no-build --pull never --wait
```

## Rủi ro

**Run service có quyền như quản trị viên của server.** Nó giữ Docker socket để tạo container cho từng Run. Ai chiếm được service này là chiếm được cả server. Vì vậy nó không mở cổng nào, chỉ `web` gọi được, và không biết gì về LDAP hay database. Đừng cho service khác dùng chung socket, và đừng đặt hệ thống này chung server với dữ liệu quan trọng.

**Run dùng chung kernel với server.** Code của Learner chạy trong container không có mạng, không có quyền root, bị giới hạn CPU, RAM và thời gian. Một lỗ hổng của kernel vẫn có thể giúp code thoát ra. Mức này chỉ chấp nhận được khi Learner là người trong công ty. Hãy cập nhật hệ điều hành và Docker đều đặn.

**Không mở ra Internet** khi chưa xem lại toàn bộ phần sandbox, ví dụ chuyển Run sang máy ảo riêng. Trang web cũng chưa giới hạn số lần thử mật khẩu. Lưu ý rằng trên Linux, cổng do Docker mở bỏ qua tường lửa `ufw`, nên hãy chặn từ bên ngoài server.

## Đã kiểm chứng đến đâu

| Phần | Trạng thái |
|---|---|
| Linux | Đã chạy hết các bước trong trang này, trên một Docker sạch trong container Linux, với LDAP giả lập và chứng chỉ tự tạo. Chưa chạy trên một server thật |
| Windows 11 với Docker Desktop | Đã chạy bằng PowerShell: kiểm tra, cài, đăng nhập, Run, sao lưu và phục hồi |
| Windows Server | **Chưa kiểm chứng phần nào**, kể cả việc hệ thống tự chạy lại sau khi server khởi động lại |
| LDAP hay Active Directory thật | **Chưa kiểm chứng**, mới thử với OpenLDAP giả lập |

Docker không hỗ trợ Docker Desktop trên Windows Server, và công ty lớn phải trả phí khi dùng Docker Desktop. Một cách khác là cài Docker Engine trong một bản Linux của WSL2, rồi làm theo phần Linux ở bên trong đó. Cách này cũng chưa được thử. Nếu chọn được, hãy dùng server Linux.
