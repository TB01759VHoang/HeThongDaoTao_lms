# Luồng Khóa Học

Việc tạo, gán và học khóa học tuân theo flow sau đây (được trace qua `HRController.Courses.cs`, `HRController.Assignments.cs` và `StudentController.Courses.cs`):

## 1. Flow tạo và gán (Admin/HR)
1. **Admin tạo khóa học**: Điền thông tin tiêu đề, mô tả. Lưu bảng `Courses`.
2. **Thêm bài học/Module**: Tạo record bảng `CourseModules`, `Lessons`.
3. **Thêm Quiz/Exam**: Khởi tạo bảng `Exams`, `ExamQuestions`.
4. **Publish**: Đổi `Status` khóa học sang "Published".
5. **Gán người học (Assignment)**: 
   - Gọi API tạo `TrainingAssignment` (chỉ định `UserId`, `CourseId`, `DueDate`).
   - *Đặc biệt*: Controller sẽ có logic ngầm tự động tạo record trong bảng `Enrollments` ngay khi gán (nếu chưa có).

## 2. Flow học (Employee)
1. **Nhìn thấy khóa học**: Nhân viên đăng nhập vào mục `My Courses` (gọi tới `StudentController.Courses.cs`). Hệ thống query các `TrainingAssignments` thuộc `UserId` này để hiển thị.
2. **Bắt đầu học**: Click vào bài học, tạo `UserLessonLog` (nếu là lần đầu).
3. **Học bài**: Thời gian xem video/đọc tài liệu được lưu lại bằng cơ chế "ping" lên API và cập nhật `DurationSpent` trong `UserLessonLog`.
4. **Làm kiểm tra**: Khởi tạo `UserExam` (với `StartTime` = Now). Chọn đáp án -> lưu `UserAnswer`. Nộp bài -> tính toán `Score` và `EndTime`.
5. **Đạt/Không đạt**: Check xem `Score` có lớn hơn điểm yêu cầu không. 
6. **Hoàn thành**: Cập nhật `ProgressPercent = 100` trong `Enrollments` và đổi `Status` thành Completed.

## 3. Đánh giá tính năng hỗ trợ

| Tính năng | Trạng thái hiện tại |
| :--- | :--- |
| **Khóa học toàn công ty** | Đã hỗ trợ (Qua cờ `IsForAllDepartments`) |
| **Khóa học theo phòng ban** | Đã hỗ trợ (Qua `TargetDepartmentIds`) |
| **Khóa học theo chức vụ** | CHƯA CÓ |
| **Khóa học theo cá nhân** | Đã hỗ trợ (Qua `TrainingAssignments`) |
| **Khóa học bắt buộc / tự chọn**| Đã hỗ trợ (Cờ `IsMandatory`) |
| **Thời hạn hoàn thành** | Đã hỗ trợ (Qua `DueDate` của bảng Assignment) |
| **Ngày bắt đầu / kết thúc** | Hỗ trợ cho Bài kiểm tra, không có ở mức Course |
| **Điều kiện hoàn thành** | Đã hỗ trợ (Phải hoàn thành 100% bài học và pass Quiz) |
