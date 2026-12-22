# Tin học 12 — Luyện Đề Mastery (662 câu)

Ứng dụng web tĩnh (zero-build, 100% tương thích GitHub Pages) giúp ôn tập **Tin học 12** theo cơ chế **Mastery Drill-Until-Correct**: *làm đúng mới được qua câu, làm sai phải sửa đến khi đúng*.

## Quy mô ngân hàng câu hỏi

- **Tổng cộng:** 662 câu hỏi (548 Trắc nghiệm 4 lựa chọn + 114 Đúng/Sai 4 mệnh đề `a/b/c/d`) trên 17 chuyên đề:
  - **Phần chung (Bài 1–6):** 300 câu (240 TN + 60 Đ/S)
  - **Chủ đề 4 – HTML (Bài 7–10):** Đề KTTX HTML 102 (20 TN) + Đề KTTX Chủ đề F (16 TN + 2 Đ/S) — 38 câu
  - **Chủ đề 6 – KHMT & Đề định kỳ CS:** Đề KTTX CĐ6 102 & 101 (40 TN) + Đề kiểm tra định kỳ KHMT (24 TN + 4 Đ/S) — 68 câu
  - **Định hướng ICT (Bài 22–26 & KTTX 1):** 256 câu (208 TN + 48 Đ/S)

## Tính năng chính

- **Cơ chế Mastery nghiêm ngặt:**
  - *Trắc nghiệm:* chọn sai sẽ rung & đánh dấu đỏ đáp án sai, không tiết lộ đáp án và chưa mở khóa nút **Câu tiếp theo →** cho đến khi chọn đúng.
  - *Đúng/Sai (4 mệnh đề):* nhấn **Kiểm tra** sau khi chọn đủ 4 ý; các ý đúng được khóa xanh, các ý sai báo đỏ để sửa lại cho đến khi đạt đủ **4/4** mới qua câu.
- **Bộ đề nhanh & ghép bài tự chọn:** Phạm vi KHMT (386 câu), Phạm vi ICT (556 câu), Toàn bộ 17 chuyên đề (662 câu), Chỉ câu Đúng/Sai (114 câu), **Ôn lại câu từng làm sai** (lưu tự động trên `localStorage`), hoặc tick chọn bất kỳ tổ hợp chuyên đề nào.
- **Hiển thị thẻ & khối mã HTML an toàn:** Toàn bộ nội dung được render qua DOM API (`textContent` + `<code class="code-chip">` và `<pre class="code-block">`), không dùng `innerHTML`, giúp các thẻ và đoạn mã HTML nhiều dòng hiển thị rõ ràng, cuộn ngang mượt trên di động.
- **Tiện ích học tập:** Giao diện Sáng/Tối, lọc dạng câu, trộn thứ tự câu, trộn đáp án A/B/C/D, chế độ tự động qua câu khi đúng, phím tắt (`A–D` / `1–4`, `Enter`), bảng điều hướng câu hỏi, và thống kê tổng kết.

## Chạy cục bộ

```bash
python -m http.server 8000
```

Sau đó mở `http://localhost:8000/` trên trình duyệt.

## Cập nhật lại dữ liệu (nếu thay đổi nguồn)

```bash
python scripts/build_data.py
```

## Triển khai GitHub Pages

Thư mục đã có sẵn `.nojekyll` và sử dụng hoàn toàn đường dẫn tương đối (`./data/questions.json`, `./styles.css`, `./app.js`) nên hoạt động trực tiếp ở cả root domain và `/<repo-name>/`.
