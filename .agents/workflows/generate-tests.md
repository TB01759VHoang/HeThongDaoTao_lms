---
name: generate-tests
description: Workflow để sinh unit test cho các hàm logic nghiệp vụ.
---
# Workflow: Sinh unit test

1. Xác định các hàm/method mới hoặc vừa được chỉnh sửa.
2. Viết test cover các trường hợp: 
   - Trường hợp hợp lệ (Happy path)
   - Trường hợp biên (Edge cases)
   - Trường hợp lỗi đầu vào (Invalid inputs/Exceptions)
3. Đặt tên file test theo convention của project. Ví dụ: `test_<tên_file_gốc>` hoặc `[TênFileGốc]Tests.cs` (tuân thủ chuẩn C# NUnit/xUnit/MSTest).
4. Chạy thử các test vừa tạo và báo cáo lại kết quả pass/fail cho người dùng.
