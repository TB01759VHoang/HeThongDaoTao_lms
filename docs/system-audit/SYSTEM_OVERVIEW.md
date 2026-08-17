# System Overview — Báo cáo tổng thể LMS (Nâng cấp)

Tài liệu này là "Bản đồ hiện trạng" toàn diện, đối chiếu với bản đề xuất nâng cấp `Bao_cao_de_xuat_nang_cap_LMS_KPI_AI_Native.txt`.

---
## 1. Tóm tắt Kiến trúc & Công nghệ

| Thành phần | Chi tiết |
|:---|:---|
| Framework | ASP.NET Core MVC, .NET 10.0 |
| Database | SQL Server + EF Core 9.0, **54 bảng** |
| Frontend | Razor Views + Vanilla JS/jQuery (25 file JS), client-side rendering qua AJAX |
| AI | Google Gemini API (`gemini-1.5-flash`), 9 methods qua `IAIService` |
| Export | ClosedXML (Excel), DocX (Word). Chưa có PDF |
| Auth | Cookie-based (8h expiry) + Session (hardcode check role) |
| Email | Tự viết Service + BackgroundService |
| Code | 21 file Controller (Partial pattern), ~8000+ dòng, Fat Controller |

---
## 2. Các thực thể chính (54 bảng, 8 nhóm)

| Nhóm | Bảng | Số lượng |
|:---|:---|:---|
| **Nhân sự & Tổ chức** | Users, Departments, JobTitles, Roles, Permissions, UserPermissions, Trainers | 7 |
| **Khóa học & Nội dung** | Courses, Categories, CategoryDepartments, CourseModules, Lessons, LessonAttachments, CourseCosts, CourseFeedback | 8 |
| **Lộ trình** | LearningPaths, PathCourses, UserPathProgress | 3 |
| **Phân công & Tiến độ** | TrainingAssignments, Enrollments, UserLessonLogs | 3 |
| **Kiểm tra & Đánh giá** | Exams, QuestionBank, QuestionOptions, ExamQuestions, UserExams, UserAnswers | 6 |
| **Chống gian lận** | ExamCheatingLogs, QuizSessionStates | 2 |
| **Kỹ năng & Gamification** | Skills, DeptRequiredSkills, UserSkills, Badges, UserBadges, UserPoints | 6 |
| **Hệ thống phụ trợ** | Certificates, Notifications, InternalMessages, Surveys, SurveyResults, Faqs, DocumentLibrary, OfflineTrainingEvents, ExternalVendors, DeptTrainingBudgets, AttendanceLogs, AuditLogs, BackupLogs, ItMovementLogs, SystemSettings, NewsletterSubscriptions, ErrorViewModel + 2 | 19 |

---
## 3. Đối chiếu Bản đề xuất ↔ Hệ thống hiện tại

### §3 — Logic nhân viên mới & khóa học
| Yêu cầu đề xuất | Hiện trạng | Gap |
|:---|:---|:---|
| NV mới học khóa toàn công ty ngay | ⚠ Phụ thuộc vào cách query `IsForAllDepartments` | Cần verify + fix query |
| Sau khi có PB, bổ sung khóa PB | ❌ Không có auto-enrollment | Cần Event/Trigger mới |
| Gán khóa theo chức vụ | ❌ Không có Course↔JobTitle mapping | Cần bảng + logic mới |

### §4 — Phân nhóm thâm niên
| Yêu cầu đề xuất | Hiện trạng | Gap |
|:---|:---|:---|
| Phân 4 nhóm thâm niên | ❌ Không có `HireDate` trong `Users` | Cần ALTER TABLE thêm cột |

### §5 — KPI học tập (30/30/15/10/15)
| Tiêu chí | Trọng số | Dữ liệu sẵn? | Nguồn |
|:---|:---|:---|:---|
| Hoàn thành khóa | 30% | ✅ CÓ | `Enrollments.ProgressPercent/Status` |
| Kiểm tra | 30% | ✅ CÓ | `UserExams.Score/Exam.PassScore` |
| Đúng hạn | 15% | ✅ CÓ | `Enrollments.CompletedDate` vs `Assignment.DueDate` |
| Tham gia | 10% | ✅ CÓ | `UserLessonLogs.DurationSpent` |
| Đánh giá cuối khóa | 15% | ✅ CÓ | `CourseFeedback.Rating` |
| **Tổng hợp** | — | ❌ THIẾU | Cần Service + Controller + Dashboard mới |

### §6 — Tách KPI đào tạo & đánh giá năng lực
| Yêu cầu | Hiện trạng | Gap |
|:---|:---|:---|
| Có Competency Framework | ✅ Bảng `Skills`, `UserSkills`, `DeptRequiredSkills` ĐÃ CÓ | Thiếu BLL Gap Analysis |
| Tách biệt KPI vs Năng lực | ❌ Chưa có KPI → chưa cần tách | Cần xây cả 2 module mới |

### §7 — AI Native
| Yêu cầu | Hiện trạng | Gap |
|:---|:---|:---|
| AI đề xuất khóa học | ❌ Chưa có | Cần prompt + logic mới |
| AI phát hiện nguy cơ | ❌ Chưa có | Cần analyze tiến độ + deadline |
| AI phân tích kết quả | ❌ Chưa có | Cần summary analytics |
| AI đề xuất lộ trình | ⚠ Có bảng `LearningPath` nhưng chưa AI | Có foundation, cần AI layer |
| AI hỗ trợ phát hiện bất thường thi | ⚠ Có `AIAnalysisResult` field | Cần implement AI analysis |

### §8 — Ghi nhận vi phạm
| Yêu cầu | Hiện trạng | Gap |
|:---|:---|:---|
| Ghi nhận loại vi phạm + timestamp | ✅ ĐÃ CÓ | `ViolationType`, `Timestamp` |
| Video màn hình ~5s | ✅ ĐÃ CÓ | `LocalScreenVideoPath`, `GoogleDriveScreenVideoUrl` |
| Video camera ~5s | ✅ ĐÃ CÓ | `LocalCameraVideoPath`, `GoogleDriveCameraVideoUrl` |
| Mức độ/trạng thái xử lý | ⚠ Chỉ có `IsCheated` (bit) | Cần thêm severity + status field |

### §9 — Xuất Excel
| Yêu cầu | Hiện trạng | Gap |
|:---|:---|:---|
| Export báo cáo KPI | ⚠ Có ClosedXML export Users/Courses/Assignments | Cần thêm template KPI |

### §10 — Dashboard phân tích
| Yêu cầu | Hiện trạng | Gap |
|:---|:---|:---|
| Dashboard thống kê | ⚠ Có biểu đồ cơ bản (Chart.js) | Cần mở rộng KPI + thâm niên + AI |

---
## 4. Điểm mạnh tái sử dụng (Tiết kiệm effort)

| # | Tài sản sẵn có | Tái sử dụng cho | Effort tiết kiệm |
|:--|:---|:---|:---|
| 1 | Anti-Cheating (8/12 tính năng) | §8 — Ghi nhận vi phạm | ~80% done |
| 2 | `CourseFeedback` table | §5 — KPI (15% trọng số) | ~100% done |
| 3 | `Skills` + `UserSkills` + `DeptRequiredSkills` | §6 — Năng lực | ~60% done (thiếu BLL) |
| 4 | `LearningPaths` + `PathCourses` + `UserPathProgress` | §7 — AI lộ trình | ~50% done |
| 5 | `Badges` + `UserBadges` + `UserPoints` | Gamification | ~40% done |
| 6 | `GeminiAIService` (9 methods) | §7 — AI Native | ~30% done |
| 7 | ClosedXML export chain | §9 — Xuất Excel | ~70% done |
| 8 | `Enrollments.ProgressPercent` + `UserExams.Score` + `UserLessonLogs.DurationSpent` | §5 — KPI data | ~100% data ready |

---
## 5. Danh sách File quan trọng nhất

| # | File | Mô tả | Dòng |
|:--|:---|:---|:---|
| 1 | `Models/CorporateLmsProContext.cs` | Toàn bộ Schema DB (54 bảng) | ~1500+ |
| 2 | `Controllers/StudentController.Courses.cs` | Logic load khóa, lọc department, check cheat, tính tiến độ | ~800+ |
| 3 | `Controllers/StudentController.Exams.cs` | Logic thi, chấm điểm, anti-cheat report, notification | ~900+ |
| 4 | `Controllers/HRController.Assignments.cs` | Logic gán khóa, auto-create Enrollment | ~400+ |
| 5 | `Services/GeminiAIService.cs` | 9 AI methods, document parsing, fallback | 1326 |
| 6 | `Services/IAIService.cs` | Interface AI (contract cho mở rộng) | 70 |
| 7 | `Controllers/AuthController.cs` | Login, DetermineRole, Session init | 254 |
| 8 | `Infrastructure/DatabaseSeeder.cs` | Seed data ban đầu | — |
| 9 | `Models/User.cs` | Entity User (thiếu HireDate) | ~80 |
| 10 | `Program.cs` | DI config, Middleware, Session, Cookie auth | ~200 |

---
## 6. Kết luận: Roadmap nâng cấp ưu tiên

### Phase 1 — Nền tảng (Phải làm trước)
1. `ALTER TABLE Users ADD HireDate datetime NULL` — Bắt buộc cho thâm niên
2. Tạo bảng `AutoEnrollmentRules` + Background Service lắng nghe user change
3. Tách BLL (Service layer) từ Fat Controller

### Phase 2 — KPI & Báo cáo
4. Tạo bảng `KPIConfig` (trọng số), `KPIScores` (lịch sử)
5. Xây `KPICalculatorService` tổng hợp 5 tiêu chí
6. Dashboard KPI (Chart.js/D3.js)
7. Export KPI ra Excel (mở rộng ClosedXML)

### Phase 3 — AI Native
8. Thêm AI methods: `SuggestCoursesAsync`, `DetectRiskAsync`, `AnalyzeResultsAsync`
9. Xây prompt cho phân tích kết quả theo phòng ban + thâm niên
10. AI đề xuất lộ trình (dùng `LearningPaths` sẵn có)

### Phase 4 — Kiểm soát kiểm tra nâng cao
11. Tích hợp Face Detection (TensorFlow.js hoặc Azure Face API)
12. Thêm `Severity` + `ReviewStatus` vào `ExamCheatingLogs`
