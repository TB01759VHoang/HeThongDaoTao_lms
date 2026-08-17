# Logic Thực tế (Real System Flow)

Dưới đây là việc trace code thực tế để xem hệ thống thực sự chạy như thế nào trong các Use Case cốt lõi:

## 1. Nhân viên đăng nhập và xem Dashboard
**Flow:**
`Login (Form submit)`
↓
`AuthController.LoginPost`: Hash password, so khớp DB.
↓
Tạo `Claims` (UserId, Role, DepartmentId). Ghi Cookie.
↓
`Program.cs` (Middleware): Đọc Cookie, nạp vào `Session`.
↓
`StudentController.Index`: Trả về `Views/Student/Index.cshtml` (Giao diện rỗng).
↓
`JS Client` gọi `/api/student/courses`.
↓
`StudentController.Courses.cs`: Thực thi LINQ query.
↓
- Check khóa học có `TargetDepartmentIds` chứa DepartmentId của Session.
- Check khóa học nằm trong `TrainingAssignments` của UserId.
- Tính toán `Enrollments.ProgressPercent`.
- Check cờ gian lận `ExamCheatingLogs`. Nếu có cheat -> Gắn cờ khóa.
↓
Trả JSON về Client.
↓
Render Dashboard.

## 2. Admin tạo và gán khóa học
**Flow:**
Admin thao tác tạo khóa học trên UI.
↓
`HRController` lưu `Course`, `Lessons`, `Exams`.
↓
Admin mở modal "Phân công", chọn nhân viên.
↓
Gửi API POST `/api/hr/assignments`.
↓
`HRController.Assignments.cs`: 
- `_db.TrainingAssignments.Add(assignment)` (Lưu người được gán, hạn chót).
- Check `_db.Enrollments.Any(...)`. Nếu chưa có -> Tự động `_db.Enrollments.Add(new Enrollment { ProgressPercent = 0, Status = "In Progress" })`.
- Lưu Database.

## 3. Nhân viên học và làm bài
**Flow:**
Mở trang `Learn`. JS load video/PDF.
↓
Cứ 10-30s, JS ping API `/api/student/lesson-ping`.
↓
Controller lưu `DurationSpent` vào `UserLessonLog`. Nếu đủ thời lượng -> Đánh dấu hoàn thành bài.
↓
Nhân viên click "Làm bài thi".
↓
Client kích hoạt Camera, Fullscreen, cấm Tab-switch.
↓
User nộp bài `/api/student/exams/submit`.
↓
Server chấm điểm (So sánh `UserAnswers` với `ExamQuestions`).
↓
Lưu `UserExam.Score`. Đánh giá Pass/Fail.
↓
Tính lại % hoàn thành khóa học -> Cập nhật `Enrollments.ProgressPercent`.

## 4. Xử lý nhân viên gian lận
**Flow:**
Bật tab khác / Thu nhỏ màn hình.
↓
JS Event Listener phát hiện.
↓
JS gọi `/api/student/cheating-report`.
↓
`StudentController.Exams.cs` lưu `ExamCheatingLog`, đồng thời cập nhật `UserExam.IsCheated = true`.
↓
Từ thời điểm này, mọi API get course của nhân viên đó sẽ check `IsCheated` và trả về `isLocked = true`. Nhân viên bị block khỏi khóa học đó.
