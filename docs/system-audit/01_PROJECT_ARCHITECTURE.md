# Phân tích Kiến trúc Project (Nâng cấp)

## 1. Công nghệ đang sử dụng

| Thành phần | Chi tiết | File xác nhận |
|:---|:---|:---|
| **Framework** | ASP.NET Core MVC | `KhoaHoc.csproj` |
| **.NET Version** | .NET 10.0 (`<TargetFramework>net10.0</TargetFramework>`) | `KhoaHoc.csproj` dòng 4 |
| **Database** | Microsoft SQL Server | `Program.cs` dòng 18 (`UseSqlServer`) |
| **ORM** | Entity Framework Core 9.0 | `KhoaHoc.csproj` dòng 15 |
| **Frontend** | Razor Views + Vanilla JS/AJAX (client-side rendering) | `Views/` + `wwwroot/js/` |
| **Authentication** | Cookie-based (`CookieAuthenticationDefaults`) | `Program.cs` dòng 52-58 |
| **Authorization** | Kiểm tra thủ công (hardcode `if` trong mỗi endpoint) | Rải rác trong Controllers |
| **Session** | `DistributedMemoryCache` + ASP.NET Session (8h timeout) | `Program.cs` dòng 60-66 |
| **Export Excel** | `ClosedXML` v0.104.1 | `KhoaHoc.csproj` dòng 16 |
| **Export Word** | `DocX` v5.2.0 | `KhoaHoc.csproj` dòng 10 |
| **AI** | Google Gemini API (`gemini-1.5-flash`) | `Services/GeminiAIService.cs` |
| **Email** | Service tự viết + BackgroundService | `Services/EmailService.cs` |
| **Data Protection** | File-based Key Storage (`App_Data/Keys`) | `Program.cs` dòng 48-50 |

## 2. Kiến trúc

### Pattern: MVC với Fat Controller
- **Không có tầng Service/BLL/Repository** cho nghiệp vụ chính. Controller gọi thẳng `_db` (DbContext).
- **Service layer** chỉ có 4 file chuyên biệt:
  - `IAIService.cs` — Interface AI (9 methods)
  - `GeminiAIService.cs` — Implementation Gemini (1326 dòng)
  - `EmailService.cs` — Gửi email
  - `EmailNotificationBackgroundService.cs` — Background worker gửi email tự động

### Luồng request điển hình
```
Browser → Razor View (HTML skeleton)
  → JS (AJAX/fetch) → Controller Endpoint
    → _db (EF Core DbContext) → SQL Server
  ← JSON response
  → JS render DOM
```

### Partial Controller Pattern
Các Controller lớn được tách thành nhiều file `.cs` cùng tên class (dùng `partial class`):

| Controller | Các file | Tổng dòng ước lượng |
|:---|:---|:---|
| `StudentController` | `.cs`, `.Courses.cs`, `.Exams.cs`, `.Misc.cs`, `.Profile.cs` | ~3000+ |
| `ITController` | `.cs`, `.Users.cs`, `.Courses.cs`, `.Departments.cs`, `.Misc.cs`, `.Settings.cs`, `.Schedules.cs`, `.CheatingLogs.cs` | ~3000+ |
| `HRController` | `.cs`, `.Courses.cs`, `.Assignments.cs`, `.Employees.cs`, `.Misc.cs`, `.Schedules.cs` | ~2000+ |
| `AuthController` | `.cs` (254 dòng) | 254 |
| `HomeController` | `.cs` | Nhỏ |

## 3. Sơ đồ cây thư mục đầy đủ

```text
hethongdaotaonoibo/
├── Controllers/                    (21 files)
│   ├── AuthController.cs           (Login/Logout/DetermineRole)
│   ├── HomeController.cs
│   ├── HRController.cs             (partial — 6 files)
│   │   ├── HRController.Assignments.cs
│   │   ├── HRController.Courses.cs
│   │   ├── HRController.Employees.cs
│   │   ├── HRController.Misc.cs
│   │   └── HRController.Schedules.cs
│   ├── ITController.cs             (partial — 8 files)
│   │   ├── ITController.Users.cs
│   │   ├── ITController.Courses.cs
│   │   ├── ITController.Departments.cs
│   │   ├── ITController.Misc.cs
│   │   ├── ITController.Settings.cs
│   │   ├── ITController.Schedules.cs
│   │   └── ITController.CheatingLogs.cs
│   └── StudentController.cs        (partial — 5 files)
│       ├── StudentController.Courses.cs
│       ├── StudentController.Exams.cs
│       ├── StudentController.Misc.cs
│       └── StudentController.Profile.cs
├── Models/                         (54 entity files)
│   ├── CorporateLmsProContext.cs   (EF Core DbContext)
│   ├── User.cs, Department.cs, Role.cs, Permission.cs...
│   ├── Course.cs, CourseModule.cs, Lesson.cs...
│   ├── Exam.cs, QuestionBank.cs, UserExam.cs...
│   └── ExamCheatingLog.cs, QuizSessionState.cs...
├── Services/                       (4 files)
│   ├── IAIService.cs               (Interface — 9 methods)
│   ├── GeminiAIService.cs          (Implementation — 1326 dòng)
│   ├── EmailService.cs
│   └── EmailNotificationBackgroundService.cs
├── Infrastructure/                 (2 files)
│   ├── DatabaseCompatibility.cs    (Schema patch SQL)
│   └── DatabaseSeeder.cs           (Seed data ban đầu)
├── Views/
│   ├── Auth/                       (Login page)
│   ├── Home/
│   ├── HR/                         (Admin HR dashboard + partials)
│   ├── IT/                         (Admin IT dashboard)
│   ├── Student/                    (Giao diện học viên)
│   └── Shared/                     (_Layout, _ViewImports)
├── wwwroot/
│   ├── css/
│   ├── js/
│   │   ├── app.js, site.js
│   │   ├── hr-builder.js, hr-dashboard.js
│   │   ├── it-dashboard.js, student-dashboard.js
│   │   ├── hr/   (approvals.js, courses.js, misc.js)
│   │   ├── it/   (users.js, courses.js, departments.js, cheating.js, misc.js, schedules.js, settings.js, category-form.js)
│   │   └── student/ (courses.js, exams.js, misc.js, navigation.js, shared.js)
│   └── uploads/                    (cheating_videos, attachments...)
├── Program.cs                      (Entry point, DI, Middleware)
└── KhoaHoc.csproj                  (Project file)
```
