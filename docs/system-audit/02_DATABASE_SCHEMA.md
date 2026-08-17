# Phân tích Database — TOÀN BỘ 54 BẢNG

Tổng cộng hệ thống có **54 model/entity** (tương ứng 54 bảng SQL Server). Dưới đây liệt kê đầy đủ, nhóm theo chức năng.

---
## NHÓM 1 — Nhân sự & Tổ chức (7 bảng)

### 1.1 `Users` — Nhân viên
- **PK**: `UserID` (int)
- **Fields**: `EmployeeCode` (varchar 50, UNIQUE), `Username` (varchar 100, UNIQUE), `FullName` (nvarchar 255), `Email` (varchar 255), `PasswordHash` (varbinary), `DepartmentID` (FK → Departments, **NULLABLE**), `JobTitleID` (FK → JobTitles, nullable), `IsITAdmin` (bit, nullable), `IsDeptAdmin` (bit, nullable), `Status` (nvarchar 50), `LastLogin` (datetime)
- **⚠ THIẾU**: Không có `HireDate`, `JoinDate`, `ManagerId`. Không thể tính thâm niên.

### 1.2 `Departments` — Phòng ban
- **PK**: `DepartmentID` (int)
- **Fields**: `DepartmentName` (nvarchar 255, NOT NULL), `ManagerID` (int, nullable), `ParentDeptID` (int, nullable — hỗ trợ cây phòng ban), `Description`, `ThemeColor`, `SidebarStyle`, `LogoURL`, `DepartmentEmail`, `CreatedAt`

### 1.3 `JobTitles` — Chức danh
- **PK**: `JobTitleID` (int)
- **Fields**: `TitleName` (nvarchar 255), `GradeLevel` (int, nullable — cấp bậc)

### 1.4 `Roles` — Vai trò
- **PK**: `RoleID` (int)
- **Fields**: `RoleName` (nvarchar 100)
- **Quan hệ**: M:N với `Users` qua bảng trung gian `UserRoles`; M:N với `Permissions` qua bảng trung gian `RolePermissions`

### 1.5 `Permissions` — Quyền hạn
- **PK**: `PermissionID` (int)
- **Fields**: `PermissionKey` (varchar 100), `Description` (nvarchar 255)
- **Quan hệ**: M:N với `Roles`

### 1.6 `UserPermissions` — Quyền gán trực tiếp cho User
- **PK**: Composite (`UserID`, `PermissionID`)
- **Fields**: `CreatedAt` (datetime)
- **FK**: `UserID` → Users, `PermissionID` → Permissions

### 1.7 `Trainers` — Giảng viên
- **PK**: riêng
- **FK**: `UserID` → Users

---
## NHÓM 2 — Khóa học & Nội dung (8 bảng)

### 2.1 `Courses` — Khóa học
- **PK**: `CourseID` (int)
- **Fields**: `CourseCode` (varchar 50, UNIQUE), `Title`, `Description`, `Thumbnail` (nvarchar 500), `IsMandatory` (bit), `Status` (nvarchar 50), `Level` (int), `CreatedBy` (FK → Users), `TargetDepartmentID` (FK → Departments), `OwnerDepartmentID` (FK → Departments), `IsForAllDepartments` (bit), `TargetDepartmentIds` (nvarchar 255 — chứa danh sách ID dạng chuỗi), `CreatedAt`
- **Lưu ý**: `StartDate`, `EndDate` khai báo `[NotMapped]` — không lưu DB

### 2.2 `Categories` — Danh mục khóa học
- **PK**: `CategoryID` (int)
- **Fields**: `CategoryName`, `OwnerDeptID` (FK → Departments)

### 2.3 `CategoryDepartments` — Liên kết Danh mục ↔ Phòng ban
- **FK**: `CategoryID` → Categories, `DepartmentID` → Departments

### 2.4 `CourseModules` — Chương/Module trong khóa học
- **PK**: `ModuleID` (int)
- **Fields**: `CourseID` (FK), `Title`, `SortOrder`, `Level`, `TargetDepartmentID` (FK → Departments — phân quyền module theo phòng ban)

### 2.5 `Lessons` — Bài học
- **PK**: `LessonID` (int)
- **Fields**: `ModuleID` (FK → CourseModules), `Title`, `ContentType` (nvarchar 50 — Video/PDF/HTML...), `ContentBody` (ntext), `VideoURL`, `Level`, `SortOrder`

### 2.6 `LessonAttachments` — Tài liệu đính kèm bài học
- **FK**: `LessonID` → Lessons

### 2.7 `CourseCosts` — Chi phí khóa học
- **FK**: `CourseID` → Courses (1:1)

### 2.8 `CourseFeedback` — Đánh giá khóa học
- **PK**: `FeedbackID`
- **Fields**: `CourseID` (FK), `UserID` (FK), `Rating` (int), `Comment`, `CreatedAt`

---
## NHÓM 3 — Lộ trình học tập (3 bảng)

### 3.1 `LearningPaths` — Lộ trình
- **PK**: `PathID`
- **Fields**: `PathName`, `Description`, `CreatedByDeptID` (FK → Departments)

### 3.2 `PathCourses` — Khóa học trong lộ trình
- **PK**: Composite (`PathID`, `CourseID`)
- **Fields**: `StepOrder` (int — thứ tự bước)

### 3.3 `UserPathProgress` — Tiến độ lộ trình cá nhân
- **PK**: Composite (`UserID`, `PathID`)
- **Fields**: `Status` (nvarchar 50), `PercentComplete` (int)

---
## NHÓM 4 — Phân công & Tiến độ (3 bảng)

### 4.1 `TrainingAssignments` — Phân công học
- **PK**: `AssignmentID`
- **Fields**: `CourseID` (FK), `UserID` (FK), `AssignedBy` (FK → Users), `AssignedDate` (datetime), `DueDate` (datetime), `Priority` (nvarchar 50)
- **⚠ KHÔNG CÓ** `EnrollmentID` — liên kết với Enrollment chỉ qua logic code (cùng UserId + CourseId)

### 4.2 `Enrollments` — Ghi danh
- **PK**: `EnrollmentID`
- **Fields**: `UserID` (FK), `CourseID` (FK), `EnrollDate` (datetime), `ProgressPercent` (int), `Status` (nvarchar 50), `CompletedDate` (datetime)

### 4.3 `UserLessonLogs` — Lịch sử xem bài
- **PK**: `LogID`
- **Fields**: `UserID` (FK), `LessonID` (FK), `Status` (nvarchar 50), `DurationSpent` (int — phút/giây)

---
## NHÓM 5 — Kiểm tra & Đánh giá (6 bảng)

### 5.1 `Exams` — Đề thi
- **PK**: `ExamID`
- **Fields**: `CourseID` (FK), `ExamTitle`, `DurationMinutes` (int), `PassScore` (decimal 5,2), `Level`, `MaxAttempts` (int, nullable — null = không giới hạn), `StartDate`, `EndDate`, `TargetDepartmentId` (FK), `ModuleID` (FK → CourseModules)

### 5.2 `QuestionBank` — Ngân hàng câu hỏi
- **PK**: `QuestionID`
- **Fields**: `CategoryID` (FK → Categories), `QuestionText`, `Difficulty` (nvarchar 50), `QuestionType` (nvarchar 50 — MultipleChoice/FillInTheBlank/Essay)

### 5.3 `QuestionOptions` — Đáp án
- **PK**: `OptionID`
- **Fields**: `QuestionID` (FK), `OptionText`, `IsCorrect` (bit)

### 5.4 `ExamQuestions` — Câu hỏi trong đề thi
- **PK**: Composite (`ExamID`, `QuestionID`)
- **Fields**: `Points` (decimal 5,2)

### 5.5 `UserExams` — Kết quả thi
- **PK**: `UserExamID`
- **Fields**: `UserID` (FK), `ExamID` (FK), `Score` (decimal 5,2), `IsFinish` (bit), `IsCheated` (bit), `StartTime` (datetime), `EndTime` (datetime)

### 5.6 `UserAnswers` — Chi tiết câu trả lời
- **PK**: Composite (`UserExamID`, `QuestionID`)
- **Fields**: `OptionID` (int, nullable), `IsCorrect` (bit), `TextResponse` (ntext — cho câu tự luận/điền khuyết)

---
## NHÓM 6 — Chống gian lận (2 bảng)

### 6.1 `ExamCheatingLogs` — Log vi phạm
- **PK**: `CheatingLogID`
- **Fields**: `UserExamID` (FK), `UserID` (FK), `ExamID` (FK), `ViolationType` (nvarchar 50), `Timestamp` (datetime), `AIAnalysisResult` (ntext), `LocalScreenVideoPath` (nvarchar 500), `LocalCameraVideoPath` (nvarchar 500), `GoogleDriveScreenVideoUrl` (nvarchar 1000), `GoogleDriveCameraVideoUrl` (nvarchar 1000)

### 6.2 `QuizSessionStates` — Trạng thái thi giữa chừng
- **PK**: `UserExamID` (FK → UserExams, 1:1)
- **Fields**: `CurrentQuestionIndex` (int), `RemainingSeconds` (int), `AnsweredCount` (int), `SavedAnswersJson` (ntext — JSON snapshot), `LastSavedAt`, `LastActivityAt`, `SubmittedAt`

---
## NHÓM 7 — Kỹ năng & Gamification (6 bảng)

### 7.1 `Skills` — Kỹ năng
- **PK**: `SkillID`
- **Fields**: `SkillName`, `Description`

### 7.2 `DeptRequiredSkills` — Kỹ năng yêu cầu theo phòng ban
- **PK**: Composite (`DeptID`, `SkillID`)
- **Fields**: `MinLevelRequired` (int)

### 7.3 `UserSkills` — Kỹ năng của nhân viên
- **PK**: Composite (`UserID`, `SkillID`)
- **Fields**: `LevelScore` (int), `LastAssessed` (datetime)

### 7.4 `Badges` — Huy hiệu
- **PK**: `BadgeID`
- **Fields**: `BadgeName`, `ImageURL`, `RequirementDescription`

### 7.5 `UserBadges` — Huy hiệu đã nhận
- **PK**: Composite (`UserID`, `BadgeID`)
- **Fields**: `EarnedDate` (datetime)

### 7.6 `UserPoints` — Điểm tích lũy
- **PK**: `UserID` (FK → Users, 1:1)
- **Fields**: `TotalPoints` (int), `LastUpdated` (datetime)

---
## NHÓM 8 — Hệ thống phụ trợ (19 bảng)

| Bảng | Mục đích | Fields chính |
|:---|:---|:---|
| `Certificates` | Chứng chỉ hoàn thành | `CertID`, `UserID`, `CourseID`, `IssueDate`, `CertCode` (UNIQUE) |
| `Notifications` | Thông báo trong hệ thống | `ID`, `UserID`, `Title`, `IsRead` |
| `InternalMessages` | Tin nhắn nội bộ | — |
| `Surveys` | Khảo sát | `CreatedBy` (FK → Users) |
| `SurveyResults` | Kết quả khảo sát | `UserID` (FK) |
| `Faqs` | Câu hỏi thường gặp | `CategoryID` (FK) |
| `DocumentLibrary` | Thư viện tài liệu | — |
| `OfflineTrainingEvents` | Sự kiện đào tạo offline | `CourseID` (FK) |
| `ExternalVendors` | Nhà cung cấp đào tạo bên ngoài | — |
| `DeptTrainingBudgets` | Ngân sách đào tạo phòng ban | `DeptID` (FK) |
| `AttendanceLogs` | Chấm công/Điểm danh | `UserID` (FK) |
| `AuditLogs` | Nhật ký thao tác hệ thống | `UserID` (FK) |
| `BackupLogs` | Lịch sử sao lưu | — |
| `ItMovementLogs` | Log luân chuyển nhân sự IT | `Employee` (FK), `ActionBy` (FK) |
| `SystemSettings` | Cài đặt hệ thống | Key-Value |
| `NewsletterSubscriptions` | Đăng ký bản tin | `UserID` (FK) |
| `ErrorViewModel` | ViewModel hiển thị lỗi | (Không map DB) |

---
## Tổng kết câu hỏi quan trọng

| # | Câu hỏi | Trả lời | Nguồn xác nhận |
|:--|:---|:---|:---|
| 1 | User có DepartmentId? | **CÓ** (FK, nullable) | `Models/User.cs` dòng 34-35 |
| 2 | DepartmentId nullable? | **CÓ** | `int?` trong User.cs |
| 3 | Có HireDate/JoinDate? | **KHÔNG CÓ** | Đã rà toàn bộ User.cs, không có field nào lưu ngày vào làm |
| 4 | Có Position/JobTitle? | **CÓ** | `JobTitleID` FK → `JobTitles` (có `TitleName`, `GradeLevel`) |
| 5 | Xác định thâm niên? | **KHÔNG THỂ** từ DB hiện tại | Thiếu HireDate |
| 6 | Phân quyền theo PB/CV? | **CÓ hệ thống Role/Permission**, nhưng logic check quyền hardcode trong Controller, không gắn chặt với Department |
