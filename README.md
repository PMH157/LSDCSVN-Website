# Ôn Thi Trắc Nghiệm Lịch Sử Đảng Cộng Sản Việt Nam — 362 Câu

Ứng dụng web ôn thi cuối kỳ môn **Lịch sử Đảng Cộng sản Việt Nam** (362 câu hỏi trắc nghiệm chia theo 3 chương), hoạt động độc lập trên trình duyệt (mở trực tiếp `index.html` offline hoặc host trên GitHub Pages) và lưu tiến độ tự động qua `localStorage`.

## Cấu trúc thư mục

```text
├── index.html               # Giao diện khung HTML chính
├── css/
│   └── styles.css           # Toàn bộ CSS, Dark Mode và hiệu ứng giao diện
├── js/
│   ├── icons.js             # Bộ icon SVG (Lucide)
│   ├── app.js               # Logic ứng dụng, chế độ học, phòng thi thử 45', tìm kiếm & lưu tiến độ
│   └── data/
│       ├── chapters.js      # Thông tin 3 chương học
│       ├── chapter1.js      # Ngân hàng câu hỏi Chương 1 (120 câu: Câu 1 – 120)
│       ├── chapter2.js      # Ngân hàng câu hỏi Chương 2 (122 câu: Câu 121 – 242)
│       └── chapter3.js      # Ngân hàng câu hỏi Chương 3 (120 câu: Câu 243 – 362)
├── .nojekyll                # Cấu hình xuất bản tĩnh trực tiếp trên GitHub Pages
└── README.md                # Tài liệu hướng dẫn
```

## Cấu trúc ngân hàng câu hỏi (362 câu · 3 Chương)

- **Chương 1 (120 câu · Câu 1 – 120)**: Đảng Cộng sản Việt Nam ra đời và lãnh đạo đấu tranh giành chính quyền (1930 - 1945).
- **Chương 2 (122 câu · Câu 121 – 242)**: Đảng lãnh đạo hai cuộc kháng chiến, hoàn thành giải phóng dân tộc, thống nhất đất nước (1945 - 1975).
- **Chương 3 (120 câu · Câu 243 – 362)**: Đảng lãnh đạo cả nước quá độ lên chủ nghĩa xã hội và tiến hành công cuộc đổi mới (1975 - nay).

## Tính năng chính

- **Luyện tập theo từng chương**: Học tuần tự theo bộ đề hoặc trộn ngẫu nhiên câu hỏi trong từng chương.
- **Phòng thi thử 45 phút**: Tuỳ chọn đề `50 câu` hoặc `60 câu`, phân bổ đều 3 chương hoặc ngẫu nhiên tự do, tự động đảo đáp án A/B/C/D, chấm điểm thang 10 và phân tích kết quả theo từng chương.
- **Random toàn bộ 362 câu**: Luyện phản xạ nhanh `20`, `50`, `100` hoặc toàn bộ `362` câu.
- **Ôn tập câu sai & Câu đã lưu**: Tự động tổng hợp câu làm sai, lọc theo chương, đánh dấu câu hỏi quan trọng.
- **Tra cứu nhanh**: Tìm kiếm theo từ khóa tiếng Việt có dấu / không dấu, số câu (`#1` – `#362`) hoặc mã đề (`C1-THI-251`, `C2-THI-243`, `C3-TLHDHT`...).
- **Giao diện Sáng / Tối (Dark Mode)**, hỗ trợ phím tắt (`1-4` chọn đáp án, `←/→` chuyển câu, `S` lưu câu, `F` cắm cờ) và **Sao lưu / Khôi phục** tiến độ bằng file `.json`.

## Hướng dẫn Deploy lên GitHub Pages

1. Push toàn bộ thư mục (`index.html`, `css/`, `js/`, `.nojekyll`, `README.md`) lên repository GitHub của bạn.
2. Vào **Settings** → **Pages** của repository.
3. Tại mục **Build and deployment** → **Source**, chọn **Deploy from a branch**, chọn nhánh `main` (thư mục `/ (root)`) và nhấn **Save**.
