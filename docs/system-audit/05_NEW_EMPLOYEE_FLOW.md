# Logic nhân viên mới

Kiểm tra dựa trên luồng tạo tài khoản và gán khóa học (tại `ITController` và `HRController`):

## Mục tiêu nghiệp vụ dự kiến so với Thực tế

1. **Nhân viên mới (Chưa phòng ban) được học khóa TOÀN CÔNG TY**
   - *Hiện trạng*: **CHƯA ĐÁP ỨNG TỰ ĐỘNG**. 
   - Hệ thống có cờ `IsForAllDepartments` ở bảng `Course`, nhưng code ở `StudentController` hiện đang load các khóa học chủ yếu dựa trên `TrainingAssignments` hoặc trùng khớp `DepartmentId`. Nếu không có Assignment thì nhân viên sẽ không thấy khóa học tự động.

2. **Sau khi được phân phòng ban, tự động có khóa học phòng ban**
   - *Hiện trạng*: **CHƯA CÓ**.
   - Mọi thay đổi phòng ban (Update `DepartmentId`) hiện tại không kích hoạt (trigger) bất kỳ sự kiện nào để tạo ra `TrainingAssignments` mới.

3. **Tự động thêm khóa theo chức vụ**
   - *Hiện trạng*: **CHƯA CÓ**. 
   - Hệ thống chưa có mapping giữa `JobTitle` và `Courses`.

## Kết luận
Hệ thống hiện tại xử lý nhân viên mới **hoàn toàn thủ công**. 
Để một nhân viên mới thấy được khóa học, Admin/HR phải dùng giao diện phân công để chọn bằng tay nhân viên đó và gán khóa học (tạo record ở `TrainingAssignments` và `Enrollments`). Hệ thống chưa có khái niệm "Tự động kích hoạt (Auto-enrollment rules)" dựa vào sự thay đổi thông tin nhân sự.
