# Học thử với người thật

Mục tiêu: biết người mới dừng ở đâu và vì sao. Milestone A thành công khi 3-5 người biết C++ nhưng chưa biết Vulkan học hết Lesson 1-8 mà không cần tác giả ngồi cạnh.

Làm theo hai đợt. Đợt 1 tìm các lỗi dễ thấy với một, hai người. Sửa xong mới mời thêm người ở đợt 2, để họ không vấp lại những lỗi đó.

| | Đợt 1: ngồi cùng | Đợt 2: tự học |
|---|---|---|
| Số người | 1-2 | 3-5, kể cả người của đợt 1 nếu họ muốn học tiếp |
| Nội dung | Lesson 1-3, khoảng một giờ | Lesson 1-8, trong một đến hai tuần |
| Ở đâu | Máy của bạn, không cần server | Server nội bộ |
| Bạn làm gì | Ngồi cạnh, quan sát, không giúp | Không hỏi han, chờ phiếu góp ý |

Chọn người viết được C++ cơ bản và **chưa** học Vulkan. Người đã biết Vulkan không thấy được chỗ khó.

## Đợt 1: ngồi cùng trên máy của bạn

1. Chạy `docker compose up --build` và mở <http://localhost:3000>. Địa chỉ này chỉ mở được trên chính máy đó.
2. Mở trang chủ ở một cửa sổ ẩn danh, để người học không thấy code và tiến độ của bạn.
3. Người học đăng nhập bằng tài khoản giả `an`, nếu bạn chưa dùng nó để thử bài. Người thứ hai dùng `binh`. Mật khẩu nằm trong [README](../../README.md#đăng-nhập). Cả hai đều dùng rồi thì chạy `docker compose down --volumes` trước bước 1: lệnh này **xóa mọi tiến độ** trên máy development.
4. Nói với họ: "Chúng ta thử trang web, không thử bạn. Nghĩ gì hãy nói ra thành tiếng."
5. Im lặng và ghi lại. Chỉ giúp khi họ kẹt quá 10 phút, và ghi đó là một lần kẹt.

Những thứ đáng ghi:

- Câu nào họ đọc lại, hoặc đọc lướt qua.
- Họ tìm nút hay file nào mà không thấy.
- Họ đoán một từ nghĩa là gì, và đoán sai.
- Họ bấm Run rồi hiểu kết quả thế nào. Lỗi nào họ không hiểu?
- Họ mở Hint lúc nào, và Hint có giúp không.

## Đợt 2: tự học trên server

### Trước khi mời

- [ ] Cài xong theo [deploy.md](../deploy.md), kể cả lần [sao lưu](../deploy.md#sao-lưu-và-phục-hồi) đầu tiên.
- [ ] Lệnh [đo Run](../deploy.md#5-đo-run) báo mọi Lesson đều ĐẠT.
- [ ] Từ máy của một người học, không phải từ server: mở trang, đăng nhập bằng tài khoản công ty của họ, và Run Lesson 1. Bước này tìm ra lỗi chứng chỉ, tường lửa và `LDAP_FILTER`.
- [ ] Có một kênh riêng để người học báo khi trang web hỏng. Kênh này không dùng để hỏi bài.

### Lời mời

Sửa phần trong ngoặc rồi gửi:

> Chào bạn, mình đang làm một trang web dạy Vulkan từ đầu, và cần người thử. Bạn chỉ cần biết C++ cơ bản, không cần biết gì về đồ họa.
>
> Trang: [địa chỉ]. Đăng nhập bằng tài khoản công ty. Dùng trình duyệt trên máy tính, không cần cài gì.
>
> Hãy học Lesson 1 đến 8 trước ngày [ngày], lúc nào rảnh thì học. Mỗi khi xong một Lesson, hoặc khi bạn muốn bỏ, hãy điền vài dòng trong phiếu góp ý kèm theo. Bạn dừng giữa chừng cũng rất có ích: mình cần biết dừng ở đâu.
>
> Mình thử trang web chứ không thử bạn. Trang có lưu những Lesson bạn đã đạt, số lần Run chưa đạt và số Hint đã mở. Mình chỉ xem tổng của cả nhóm để tìm bài khó.
>
> Trang bị hỏng thì báo ở [kênh]. Còn bài khó thì hãy thử Hint trước, rồi ghi vào phiếu.

Gửi kèm [phiếu góp ý](feedback.vi.md) ([bản tiếng Anh](feedback.en.md)). Có thể chép nó vào công cụ làm form của công ty.

### Trong lúc học

Lệnh này cho thấy bài nào khó, không hiện tên ai. Chạy ở thư mục của repo, với lệnh tắt `lg` trong [deploy.md](../deploy.md#3-đặt-lệnh-tắt):

```
lg cp deploy/trial.sql postgres:/tmp/trial.sql
lg exec postgres psql -U app -f /tmp/trial.sql app
```

Bài có nhiều người bắt đầu mà ít người đạt là nơi cần xem trước. Với nhóm 1-2 người, bảng này gần như chỉ rõ từng người, nên hãy nói trước với họ như trong lời mời.

## Sau khi học thử

1. Gom các phiếu và ghi chú ở một nơi **ngoài repo này**. Repo công khai, nên phiếu có tên người không được nằm ở đây.
2. Xếp theo số người gặp. Hai người cùng kẹt một chỗ thì sửa bài, không phải sửa người học.
3. Mỗi vấn đề là một issue, ghi Lesson nào và người học đã hiểu nhầm điều gì. Không ghi tên người, tên công ty, địa chỉ server hay cấu hình.
4. Trả lời câu hỏi của đợt thử: bao nhiêu người học hết Lesson 1-8 mà không cần giúp? Ghi kết quả vào [issue 20](https://github.com/hopbkpro92/learn-graphics-by-game/issues/20).
