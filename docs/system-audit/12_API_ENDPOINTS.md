# Danh sách API / Endpoint (Nâng cấp)

Trích xuất từ 21 file Controller. Hầu hết API trả JSON, frontend dùng AJAX render.

---
## 1. Authentication (`AuthController.cs` — 254 dòng)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/Auth/Login` | `Login()` | Trang đăng nhập (redirect nếu đã login) |
| POST | `/Auth/Login` | `Login(username, password)` | Xác thực, tạo Cookie + Session |
| POST | `/Auth/DemoLogin` | `DemoLogin(profile)` | Login nhanh tài khoản demo (IT/HR/Manager/Employee) |
| GET/POST | `/Auth/Logout` | `Logout()` | Xóa Cookie + Session |
| GET | `/Auth/GetDepartmentInfo` | `GetDepartmentInfo(username)` | Lấy thông tin phòng ban theo username |

---
## 2. Quản lý User — IT (`ITController.Users.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/users/list` | `GetUsersList()` | Danh sách NV (phân trang, tìm kiếm, lọc) |
| POST | `/api/it/users/save` | `SaveUser()` | Thêm mới / Cập nhật NV |
| DELETE | `/api/it/users/{id}` | `DeleteUser()` | Xóa NV (cascade delete assignments, roles) |
| POST | `/api/it/users/{userId}/roles/{roleId}` | `AssignRole()` | Gán role cho NV |
| DELETE | `/api/it/users/{userId}/roles/{roleId}` | `RemoveRole()` | Gỡ role |
| GET | `/api/it/users/export` | `ExportUsers()` | Xuất Excel danh sách NV |

---
## 3. Phòng ban — IT (`ITController.Departments.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/departments` | `GetDepartments()` | Danh sách phòng ban |
| POST | `/api/it/departments` | `SaveDepartment()` | Thêm/Sửa phòng ban |
| DELETE | `/api/it/departments/{id}` | `DeleteDepartment()` | Xóa phòng ban |
| GET | `/api/it/departments/export` | `ExportDepartments()` | Xuất Excel phòng ban |

---
## 4. Khóa học — IT (`ITController.Courses.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/courses` | `GetCourses()` | Danh sách khóa học (toàn hệ thống) |
| POST | `/api/it/courses` | `SaveCourse()` | Tạo/Sửa khóa học |
| DELETE | `/api/it/courses/{id}` | `DeleteCourse()` | Xóa khóa học |
| POST | `/api/it/courses/generate-ai` | `GenerateCourseAI()` | Gọi AI sinh khóa học |
| POST | `/api/it/courses/import-word` | `ImportWord()` | Import khóa từ file Word |

---
## 5. Chống gian lận — IT (`ITController.CheatingLogs.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/cheating-logs` | `GetCheatingLogs()` | Danh sách log gian lận |
| POST | `/api/it/cheating-logs/{id}/unlock` | `UnlockExam()` | Mở khóa bài thi cho NV |

---
## 6. Cài đặt — IT (`ITController.Settings.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/settings` | `GetSettings()` | Lấy cài đặt hệ thống |
| POST | `/api/it/settings` | `SaveSettings()` | Lưu cài đặt |

---
## 7. Lịch đào tạo — IT (`ITController.Schedules.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/it/schedules` | `GetSchedules()` | Danh sách lịch đào tạo |
| POST | `/api/it/schedules` | `SaveSchedule()` | Tạo/Sửa lịch |

---
## 8. Khóa học — HR (`HRController.Courses.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/hr/courses` | `GetCourses()` | Danh sách khóa học (phòng ban quản lý) |
| POST | `/api/hr/courses` | `SaveCourse()` | Tạo/Sửa khóa |
| POST | `/api/hr/courses/generate-quiz` | `GenerateQuiz()` | AI sinh đề thi |

---
## 9. Phân công — HR (`HRController.Assignments.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| POST | `/api/hr/assignments` | `AssignCourse()` | Gán NV vào khóa (tạo Assignment + Enrollment) |
| GET | `/api/hr/assignments/progress` | `GetProgress()` | Tiến độ NV trong khóa |
| POST | `/api/hr/assignments/batch` | `BatchAssign()` | Gán hàng loạt |
| GET | `/api/hr/assignments/export` | `ExportAssignments()` | Xuất Excel phân công |

---
## 10. Nhân viên — HR (`HRController.Employees.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/hr/employees` | `GetEmployees()` | Danh sách NV phòng ban mình |
| GET | `/api/hr/employees/export` | `ExportEmployees()` | Xuất Excel NV |

---
## 11. Tiện ích — HR (`HRController.Misc.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/hr/dashboard-stats` | `GetDashboardStats()` | Thống kê dashboard |
| POST | `/api/hr/approve-extension` | `ApproveExtension()` | Duyệt yêu cầu gia hạn |

---
## 12. Khóa học — Student (`StudentController.Courses.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/student/courses` | `GetMyCourses()` | Danh sách khóa (lọc theo Assignment + Department) |
| GET | `/api/student/courses/{id}/detail` | `GetCourseDetail()` | Chi tiết khóa + modules + lessons |
| POST | `/api/student/lesson-ping` | `PingLesson()` | Lưu thời gian học (DurationSpent) |
| POST | `/api/student/lesson-complete` | `CompleteLesson()` | Đánh dấu hoàn thành bài |

---
## 13. Thi cử — Student (`StudentController.Exams.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/student/exams/{id}` | `GetExamDetails()` | Lấy đề thi (random câu + đáp án) |
| POST | `/api/student/exams/{id}/submit` | `SubmitExam()` | Nộp bài, chấm điểm, cập nhật Enrollment |
| POST | `/api/student/exams/{id}/save-state` | `SaveQuizState()` | Auto-save QuizSessionState |
| POST | `/api/student/cheating-report` | `SaveCheatingReport()` | Gửi video/log gian lận |

---
## 14. Hồ sơ — Student (`StudentController.Profile.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/student/profile` | `GetProfile()` | Thông tin cá nhân |
| GET | `/api/student/certificates` | `GetCertificates()` | Danh sách chứng chỉ |

---
## 15. Tiện ích — Student (`StudentController.Misc.cs`)

| METHOD | ROUTE | FUNCTION | MÔ TẢ |
|:---|:---|:---|:---|
| GET | `/api/student/notifications` | `GetNotifications()` | Danh sách thông báo |
| POST | `/api/student/request-extension` | `RequestExtension()` | Gửi yêu cầu gia hạn deadline |
| POST | `/api/student/ask-ai` | `AskAI()` | Hỏi trợ lý AI (AnswerStudentQuestionAsync) |
