# Quy tắc khi chỉnh sửa giao diện để không làm lỗi chức năng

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
