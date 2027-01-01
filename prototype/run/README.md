# PROTOTYPE: Run

Code bỏ đi, không dùng cho production. Câu hỏi: **một Run có sandbox, render bằng CPU, có đủ nhanh và nhẹ không?**

**Trả lời: có.**

```
docker build -t run-prototype .
node run.mjs            # một Run với starter/
node cases.mjs          # bài đúng, bài sai và code phá hoại
node cases.mjs bench    # đo tải
```

## Kết quả (2027-01-01, Ryzen 7 8 nhân, Docker Desktop/WSL2, Mesa 25.0.7, tam giác 512x512)

| Run cùng lúc | Trung vị | Lâu nhất | Run/phút |
|---|---|---|---|
| 1 | 0,9 s | 1,0 s | 62 |
| 2 | 1,0 s | 1,1 s | 115 |
| 4 | 1,2 s | 1,3 s | 194 |
| 8 | 1,7 s | 2,0 s | 260 |

Đỉnh RAM khoảng 170 MB mỗi Run. Image nặng 1,05 GB.

- Thiếu barrier và sync hazard cho ảnh **giống hệt từng byte** với bài đúng; chỉ validation layers phát hiện được (sync validation phải được bật riêng).
- Vòng lặp vô hạn (CPU và shader), ngốn RAM, fork bomb, ghi đầy ổ: đều bị chặn. Không mạng, không ghi được `/usr`, không thấy Docker socket.

## Việc bản thật phải xử lý

- Code của Learner ghi được vào `/work/out`, nên có thể giả ảnh và kết quả validation.
- Service gọi Docker có quyền rất lớn trên host; web không được chạm vào Docker socket.
- Chưa thử: server của công ty, scene phức tạp hơn tam giác, hàng đợi.
