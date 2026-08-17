# Report & Export Hiện tại

## 1. Export Excel
**Đã có**. Hệ thống sử dụng thư viện **ClosedXML** để xuất báo cáo ra file Excel (`.xlsx`). 

Các API Export nằm rải rác trong `ITController` và `HRController`, bao gồm:
- **Export Users**: `[HttpGet("/api/it/users/export")]` xuất danh sách nhân viên.
- **Export Departments**: Xuất danh sách phòng ban.
- **Export Courses/Assignments**: Xuất dữ liệu khóa học và phân công.
- **Export Exam Results/Logs**: Xuất điểm thi của học viên (kèm cờ gian lận).

*Cách hoạt động*: Backend dùng ClosedXML tạo Workbook, đổ dữ liệu từ Entity Framework (thường thông qua LINQ query gom nhóm), format cột/row và trả về `FileContentResult` với ContentType `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

## 2. Export PDF
**CHƯA CÓ**. 
Chỉ có tính năng sinh/tải Certificate dạng ảnh hoặc HTML, chưa có logic sinh báo cáo tổng hợp bằng file PDF.

## 3. Dashboard / Thống kê
- **HR Dashboard**: Có các biểu đồ thống kê cơ bản ở trang chủ Admin (Sử dụng thư viện Chart.js ở frontend, call API backend lấy số liệu tổng hợp).
- **Báo cáo dữ liệu**: 
  - Employee report (Lịch sử học tập nhân sự).
  - Course report (Tỷ lệ pass/fail của một khóa học).
  - Learning result report.
