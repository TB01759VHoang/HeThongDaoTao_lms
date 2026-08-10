---
description: "Áp dụng khi thực hiện các task liên quan đến giao diện, style, component UI, màu sắc, layout, hoặc chỉnh sửa CSS/className"
---
# Bộ nguyên tắc thiết kế — Hệ thống LMS nội bộ

Phong cách: hiện đại, đơn giản, mềm mại. Tông chủ đạo xanh da trời, phối thêm các màu badge pastel để tạo sự sinh động như các dashboard SaaS hiện nay.

---

## 1. Triết lý thiết kế

- **Sạch trước, trang trí sau** — ưu tiên khoảng trắng, phân cấp thông tin rõ ràng; chỉ thêm màu/hiệu ứng khi nó mang ý nghĩa (trạng thái, xu hướng, phân loại).
- **Mềm mại, không đanh** — mọi góc đều được bo, phần tử tương tác nhỏ có xu hướng thành hình tròn/pill.
- **Dữ liệu có ngữ cảnh** — mọi con số quan trọng đi kèm một dòng phụ (xu hướng, thời gian, trạng thái), không đứng một mình.
- **Nhất quán hơn đa dạng** — thà dùng lại đúng 3-4 màu, 2 mức bo góc, 1 kiểu icon trên toàn hệ thống còn hơn mỗi màn hình một phong cách riêng.

---

## 2. Bảng màu

### Màu chủ đạo (thương hiệu)
| Vai trò | Mã màu | Dùng cho |
|---|---|---|
| Primary | `#4A90C2` | Logo, nút chính, đường biểu đồ, liên kết nhấn mạnh |
| Primary đậm (hover/active) | `#3A7CAE` | Trạng thái hover/nhấn của nút chính |
| Primary nhạt (nền khối AI/nổi bật) | `#EAF3FB` | Nền cho card hành động/AI, nền hover nhẹ |

### Màu badge / phân loại (dùng cho icon, chip, thẻ trạng thái)
| Tên | Nền nhạt | Chữ/icon đậm | Ý nghĩa gợi ý |
|---|---|---|---|
| Xanh dương | `#DCEAF6` | `#2E6DA4` | Nhóm liên quan khoá học, chứng chỉ nội dung |
| Xanh lá | `#D7F0E8` | `#1F7A5C` | Tiến độ, tăng trưởng, hoàn thành, tích cực |
| Tím | `#E4E1F5` | `#4B3F91` | Con người, học viên, nhóm/phòng ban |
| Vàng đất | `#FDEFD2` | `#A97A1B` | Thành tích, khen thưởng, chứng chỉ, cảnh báo nhẹ |

**Quy tắc dùng badge màu:** mỗi khối chỉ mang đúng 1 màu (nền nhạt + chữ/icon đậm cùng tông). Không trộn 2 màu badge trong cùng một thẻ. Tối đa 4 màu badge toàn hệ thống — nếu cần thêm loại thứ 5, ưu tiên tái dùng màu đã có thay vì tạo màu mới.

### Màu trung tính & nền
| Vai trò | Mã màu |
|---|---|
| Nền trang | `#F6F9FC` |
| Nền thẻ (card) | `#FFFFFF` |
| Viền mặc định | dùng `var(--border)` / xám rất nhạt ~`#E2E8F0` |
| Chữ tiêu đề | `#1F2937` |
| Chữ phụ / nhãn | `#6B7A8C` |
| Chữ mờ / placeholder | xám nhạt hơn chữ phụ |

### Màu trạng thái hệ thống (giữ tách biệt khỏi màu badge)
- Thành công / đúng tiến độ: xanh lá đậm hơn badge (không trùng sắc với "Xanh lá" ở trên để tránh nhầm giữa phân loại và trạng thái)
- Cảnh báo / trễ hạn: đỏ cam
- Lỗi / chưa có dữ liệu: đỏ

---

## 3. Bo góc (Radius scale)

Chỉ dùng đúng 3 mức, không tự ý thêm mức khác:

| Mức | Giá trị | Áp dụng |
|---|---|---|
| Lớn | `20–24px` | Container chính, card lớn, khối nền trang |
| Vừa | `12–16px` | Thẻ con, badge icon hình vuông (nếu không dùng hình tròn) |
| Tròn hoàn toàn | `999px` / `50%` | Nút bấm, thanh tìm kiếm, avatar, chip trạng thái, badge icon |

Quy tắc: phần tử càng nhỏ và càng "có thể bấm" thì càng nên tròn tuyệt đối; phần tử càng lớn và chỉ chứa nội dung thì bo vừa phải (20-24px), không tròn hẳn.

---

## 4. Khoảng cách (Spacing)

Dùng thang số nhân của 4px, không dùng số lẻ tuỳ hứng:

`4 · 8 · 12 · 16 · 20 · 24 · 32px`

- Padding trong thẻ: 16–18px
- Khoảng cách giữa các thẻ trong lưới: 10–12px
- Khoảng cách giữa các khối lớn (section): 16–20px

---

## 5. Typography

| Cấp | Kích thước | Độ đậm | Dùng cho |
|---|---|---|---|
| Số liệu lớn (metric) | 20–22px | 500 | Con số chính trong thẻ thống kê |
| Tiêu đề thẻ | 13–14px | 500 | Tên card, tên section nhỏ |
| Nội dung / mô tả | 12–13px | 400 | Văn bản phụ, mô tả AI, tooltip |
| Nhãn / label | 10–11px, viết hoa, letter-spacing nhẹ | 400 | Nhãn phía trên số liệu |

Chỉ dùng 2 độ đậm: 400 (thường) và 500 (nhấn). Không dùng 600/700 — sẽ trông nặng nề, phá vỡ cảm giác "mềm" của hệ thống.

---

## 6. Icon

- Bộ icon: dạng outline (nét mảnh), không dùng icon filled đặc — giữ cảm giác nhẹ nhàng đồng bộ với bo góc mềm.
- Icon trong badge: đặt giữa vòng tròn màu pastel, kích thước icon ~16px trong vòng tròn ~32–34px.
- Icon đơn lẻ (chuông thông báo, tìm kiếm...): màu xám trung tính `#4A5568`, không tô màu thương hiệu trừ khi đang ở trạng thái active.

---

## 7. Component

### Nút bấm
- Nút chính: nền `#4A90C2`, chữ trắng, bo `999px` (pill), padding ngang rộng hơn dọc (`8px 18px`).
- Nút phụ: viền mảnh, nền trắng/trong suốt, chữ màu chữ chính — không dùng nền màu.

### Thẻ (card)
- Card dữ liệu thuần (số liệu, danh sách): nền trắng, viền mảnh xám nhạt.
- Card hành động / AI: nền màu nhạt cùng tông thương hiệu (`#EAF3FB`), viền cùng tông đậm hơn một chút — để phân biệt "đọc" và "làm".
- Không dùng đổ bóng (box-shadow) — độ sâu thể hiện qua chênh lệch màu nền (trắng trên xám nhạt), không qua shadow.

### Chip / badge trạng thái
- Luôn hình pill (`999px`), nền nhạt + chữ đậm cùng tông màu, cỡ chữ 10–11px, đậm 500.
- Dùng cho: xu hướng tăng/giảm, trạng thái (đang học/hoàn thành/quá hạn), nhãn thời gian.

### Avatar
- Hình tròn tuyệt đối, nền màu badge pastel + chữ viết tắt tên (2 ký tự) khi chưa có ảnh đại diện.

### Ô tìm kiếm
- Bo `999px`, nền trắng, viền mảnh, icon kính lúp bên trái, placeholder màu chữ mờ.

---

## 8. Biểu đồ

- Đường biểu đồ: bo đầu nét (`stroke-linecap: round`), độ dày 2–2.5px, màu primary.
- Vùng tô dưới đường: cùng màu primary nhưng độ mờ thấp (~60%) thay vì màu đặc.
- Đánh dấu điểm nổi bật (giá trị cao nhất/thấp nhất) bằng 1 chấm tròn nhỏ, không đánh dấu toàn bộ điểm dữ liệu để tránh rối mắt.
- Trục và lưới: dùng màu xám rất nhạt, chỉ đủ để định hướng, không nổi bật hơn dữ liệu.

---

## 9. Việc nên tránh

- Không dùng quá 2 mức bo góc khác nhau trong cùng một màn hình (ngoại trừ mức tròn tuyệt đối cho phần tử nhỏ).
- Không dùng xanh da trời cho chữ nội dung chính — chỉ dùng cho chữ nhấn/liên kết, chữ đọc chính luôn là xám than đậm.
- Không thêm màu badge mới ngoài 4 màu đã định nghĩa nếu chưa thực sự cần một phân loại mới.
- Không dùng box-shadow — giữ giao diện phẳng, thể hiện độ sâu bằng màu nền.
- Không để số liệu đứng một mình không có ngữ cảnh (xu hướng, thời điểm, trạng thái).

---

## 10. Quy tắc khi chỉnh sửa giao diện để không làm lỗi chức năng

Mục này áp dụng cho cả người lẫn AI agent khi thực hiện các task "chỉ sửa UI" — nhằm tránh tình trạng giao diện đẹp hơn nhưng chức năng bị vỡ.

### Nguyên tắc khi giao việc / viết prompt
- Luôn tách rõ 2 loại yêu cầu: **"chỉ chỉnh giao diện"** (màu, bo góc, spacing, font) và **"chỉnh cả logic"** (hành vi, dữ liệu, API). Không gộp chung một câu mơ hồ kiểu "làm đẹp cái form này" nếu không muốn logic bị động vào.
- Với task chỉ sửa UI, ghi rõ trong yêu cầu: *"giữ nguyên toàn bộ tên biến, tên hàm, props, event handler, cấu trúc gọi API — chỉ thay đổi style/className/thuộc tính hiển thị"*.
- Nếu cần đổi cấu trúc DOM (thêm/xoá wrapper, đổi thẻ), yêu cầu liệt kê trước những chỗ nào trong code đang phụ thuộc vào cấu trúc cũ (selector CSS, `id`, `data-*`, query DOM thủ công) để kiểm tra lại.

### Nguyên tắc khi code / thực hiện
- **Styling đi qua class/style, không đi qua đổi cấu trúc.** Ưu tiên thêm/sửa class CSS thay vì xoá, gộp, hoặc đổi thứ tự các thẻ HTML/component — vì logic thường gắn với vị trí và thuộc tính của phần tử.
- **Không đổi tên khi đang sửa giao diện.** Đổi tên biến, prop, hàm, key trong state/API response nên là một task riêng, không làm chung lúc chỉnh UI.
- **Tuyệt đối không sửa file logic/service/API khi task chỉ nói về giao diện.** Nếu agent hoặc dev thấy "tiện tay" sửa luôn phần xử lý dữ liệu, đó là dấu hiệu task đang bị lấn phạm vi.
- Với các phần tử có gắn hành vi (nút submit, input có validate, bảng có sort/filter), khi đổi style phải giữ nguyên `id`, `name`, `data-*` mà logic đang dùng để trỏ tới — chỉ đổi phần class/style thị giác.

### Nguyên tắc kiểm tra sau khi sửa
- Sau mỗi lần chỉnh giao diện, chạy thử tối thiểu các luồng chức năng cốt lõi liên quan đến màn hình đó (đăng nhập, submit form, gọi API lấy dữ liệu, filter/sort, phân trang) — không chỉ nhìn preview đẹp là coi như xong.
- Review diff code sau khi agent chỉnh sửa: nếu thấy thay đổi nằm ngoài phạm vi file style/component UI (ví dụ đụng vào file route, service, hook xử lý dữ liệu) thì dừng lại kiểm tra trước khi merge.
- Làm theo từng bước nhỏ, commit riêng cho từng phần UI thay vì sửa hàng loạt màn hình cùng lúc — giúp dễ khoanh vùng và revert nếu phát hiện lỗi chức năng sau đó.
- Với các màn hình quan trọng (đăng ký, thanh toán, nộp bài kiểm tra...), nên có sẵn một checklist test tay ngắn để chạy lại mỗi khi giao diện của màn hình đó bị đụng tới.
