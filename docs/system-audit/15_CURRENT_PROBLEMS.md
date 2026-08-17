# Phát hiện vấn đề hiện tại (Nâng cấp)

## A. Logic đang thiếu

| Vấn đề | Chi tiết | Ảnh hưởng tới đề xuất nâng cấp |
|:---|:---|:---|
| **Auto-Enrollment** | Không có trigger/event/background job tự động gán khóa khi NV mới vào, đổi phòng ban, hay đổi chức vụ | Chặn trực tiếp mục tiêu §3 đề xuất |
| **KPI Module** | Không có bảng, controller hay service nào tính toán KPI đào tạo | Phải xây mới hoàn toàn (§5 đề xuất) |
| **HireDate** | Bảng `Users` không có trường ngày vào làm | Không thể phân nhóm thâm niên (§4 đề xuất) |
| **Course ↔ JobTitle mapping** | Không có bảng mapping khóa học theo chức vụ | Không thể gán khóa theo chức vụ (§3.2 đề xuất) |
| **Gap Analysis** | Có bảng `UserSkills` + `DeptRequiredSkills` nhưng KHÔNG CÓ logic so sánh level | Competency Framework sẵn DB nhưng thiếu BLL |
| **KPI Dashboard** | Không có API nào tổng hợp KPI | Cần xây mới UI + API |

## B. Logic đang trùng lặp

| Vị trí 1 | Vị trí 2 | Mô tả |
|:---|:---|:---|
| `HRController.Assignments.cs` dòng 103-115 | `ITController.Courses.cs` dòng 115 | Cùng logic tạo TrainingAssignment + auto-create Enrollment, duplicate ở 2 controller |
| `StudentController.cs` dòng 110-150 | `StudentController.Courses.cs` dòng 30-75 | Cùng logic check overdue assignments + gửi notification cho manager, copy-paste giữa 2 file |
| `StudentController.cs` dòng 200-240 | `StudentController.Courses.cs` dòng 103-136 | Cùng logic check cheating lock (load ExamCheatingLogs, check IsCheated, set isLocked) |

## C. Logic có nguy cơ sai nghiệp vụ

| Vấn đề | Chi tiết | File |
|:---|:---|:---|
| **Xóa khóa học** | Có thể gây FK violation exception do ràng buộc với `UserExams`, `UserLessonLogs`, `TrainingAssignments` nếu không có CASCADE DELETE | `ITController.Users.cs` dòng 213-230 (có xóa thủ công bằng raw SQL) |
| **Phân quyền lỏng lẻo** | Check quyền bằng `if (userId == null) return Unauthorized()` hoặc `if (auth != null) return Json(new { error = "Unauthorized" })` rải rác ở hàng trăm endpoint. Rất dễ bỏ sót khi thêm endpoint mới | Toàn bộ Controllers |
| **Password fallback** | AuthController dòng 83: nếu hash không khớp, thử so sánh plain text (`Encoding.UTF8.GetString(user.PasswordHash) == password`). Đây là fallback nguy hiểm | `AuthController.cs` dòng 82-86 |
| **DetermineRole logic** | Nếu user thuộc phòng ban "Trung tâm Đào tạo Nội bộ" thì tự động là Manager, bất kể role thật | `AuthController.cs` dòng 207-209 |

## D. Database thiếu dữ liệu cần thiết (Đối chiếu bản đề xuất)

| Thiếu | Cần cho | Hành động |
|:---|:---|:---|
| `Users.HireDate` | Tính thâm niên, phân nhóm 4 giai đoạn (§4 đề xuất) | Thêm cột `HireDate datetime NULL` |
| Bảng `CourseJobTitleMapping` | Gán khóa theo chức vụ (§3.2) | Tạo bảng mới |
| Bảng `KPIScores` | Lưu lịch sử KPI theo kỳ (§5) | Tạo bảng mới |
| Bảng `KPIConfig` | Lưu trọng số KPI (30/30/15/10/15) | Tạo bảng mới |
| Bảng `CompetencyAssessments` | Đánh giá năng lực tách khỏi KPI (§6) | Tạo bảng mới |
| Bảng `AutoEnrollmentRules` | Quy tắc tự động gán khóa (§3) | Tạo bảng mới |

## E. Những phần khó mở rộng

| Vấn đề | Mô tả | Giải pháp đề xuất |
|:---|:---|:---|
| **Fat Controller** | Business Logic nằm cứng trong 21 file Controller (tổng ~8000+ dòng). Nếu muốn làm Mobile API hoặc module KPI gọi lại logic chấm điểm, phải copy code | Tách tầng Service (BLL) |
| **Partial Controller quá lớn** | `StudentController` có 5 file, tổng ~3000 dòng. Rất khó navigate | Tách thành nhiều Controller nhỏ hơn hoặc dùng Service |
| **AI tập trung** | `GeminiAIService` 1326 dòng, chứa cả parsing, prompt engineering, fallback | Tách thành PromptManager + AIService + DocumentParser |
| **Session-based auth** | Dùng Session string cho mọi thứ (`UserID`, `Role`, `DepartmentID`). Khó scale horizontal | Chuyển sang claim-based hoàn toàn |

## F. Điểm mạnh sẵn có (Tái sử dụng cho nâng cấp)

| Điểm mạnh | Chi tiết | Tái sử dụng cho |
|:---|:---|:---|
| **Anti-Cheating hoàn thiện** | 8/12 tính năng đã có, có cả Google Drive backup | §8 đề xuất (Ghi nhận vi phạm) |
| **Skill Framework sẵn DB** | `Skills` + `UserSkills` + `DeptRequiredSkills` với `LevelScore` và `MinLevelRequired` | §6 đề xuất (Đánh giá năng lực) |
| **CourseFeedback** | Có sẵn bảng Rating + Comment | §5 đề xuất (15% trọng số KPI) |
| **LearningPath** | Có sẵn bảng Lộ trình + PathCourses + UserPathProgress | §7 đề xuất (AI đề xuất lộ trình) |
| **Gemini AI** | Interface 9 methods, sẵn sàng mở rộng | §7 đề xuất (AI Native) |
| **ClosedXML** | Đã có export Excel hoạt động | §9 đề xuất (Xuất báo cáo KPI) |
| **Gamification DB** | `Badges`, `UserBadges`, `UserPoints` sẵn schema | Mở rộng engagement |
