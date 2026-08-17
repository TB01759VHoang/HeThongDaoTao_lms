# Tính năng Anti-Cheating (Nâng cấp)

## Tổng quan
Hệ thống có module chống gian lận toàn diện, hoạt động ở cả Frontend (JS) và Backend (C#), với bảng `ExamCheatingLogs` lưu vết bằng chứng.

## Đánh giá chi tiết từng tính năng

| # | Tính năng | Trạng thái | FILE → FUNCTION |
|:--|:---|:---|:---|
| 1 | **Webcam recording** | ✅ Đã có | JS ghi `.webm` → POST `/api/student/cheating-report` → `StudentController.Exams.cs` → `SaveCheatingReport()` |
| 2 | **Screen recording** | ✅ Đã có | JS ghi screencast → POST `/api/student/cheating-report` → lưu `uploads/cheating_videos/` |
| 3 | **Tab switching detection** | ✅ Đã có | JS detect `visibilitychange` / `blur` event |
| 4 | **Fullscreen detection** | ✅ Đã có | JS bắt buộc fullscreen, thoát ra sẽ cảnh báo |
| 5 | **Copy/paste detection** | ✅ Đã có | JS chặn `copy`, `paste`, `contextmenu` event |
| 6 | **DevTools detection** | ✅ Đã có | JS phát hiện F12 / Inspect Element |
| 7 | **Violation logging** | ✅ Đã có | Backend lưu `ExamCheatingLogs` + set `UserExam.IsCheated = true` |
| 8 | **Google Drive upload** | ✅ Đã có | Upload video bằng chứng lên Google Drive, lưu URL vào `GoogleDriveScreenVideoUrl` / `GoogleDriveCameraVideoUrl` |
| 9 | **Admin review UI** | ✅ Đã có | `ITController.CheatingLogs.cs` → `GetCheatingLogs()` → `/api/it/cheating-logs` |
| 10 | **Face detection (AI)** | ❌ CHƯA CÓ | Chỉ quay video gửi về, chưa tích hợp AI check mặt real-time |
| 11 | **Multiple face detection** | ❌ CHƯA CÓ | — |
| 12 | **No face detection** | ❌ CHƯA CÓ | — |

## Cấu trúc bảng `ExamCheatingLogs`
**FILE**: `Models/ExamCheatingLog.cs`

| Field | Type | Mô tả |
|:---|:---|:---|
| `CheatingLogID` | int (PK) | — |
| `UserExamID` | FK → UserExams | Phiên thi bị vi phạm |
| `UserID` | FK → Users | Người vi phạm |
| `ExamID` | FK → Exams | Bài thi bị vi phạm |
| `ViolationType` | nvarchar 50 | Loại vi phạm (tab_switch, no_fullscreen...) |
| `Timestamp` | datetime | Thời điểm xảy ra |
| `AIAnalysisResult` | ntext | Kết quả phân tích AI (nếu có) |
| `LocalScreenVideoPath` | nvarchar 500 | Đường dẫn video màn hình local |
| `LocalCameraVideoPath` | nvarchar 500 | Đường dẫn video camera local |
| `GoogleDriveScreenVideoUrl` | nvarchar 1000 | URL video màn hình trên Drive |
| `GoogleDriveCameraVideoUrl` | nvarchar 1000 | URL video camera trên Drive |

## Logic khóa thi khi gian lận
**FILE**: `Controllers/StudentController.Courses.cs` dòng 460-464
**FILE**: `Controllers/StudentController.Exams.cs` dòng 77-79, 217-219

### Flow:
```
Vi phạm phát hiện (JS)
  ↓
POST /api/student/cheating-report
  ↓
SaveCheatingReport():
  - Lưu video lên server (uploads/cheating_videos/)
  - Upload lên Google Drive (nếu cấu hình)
  - INSERT ExamCheatingLog
  - SET UserExam.IsCheated = true
  - SET UserExam.Score = 0 (nếu ForceZeroForCheating)
  - Gửi Notification cho Manager/HR
  ↓
Mọi lần GET Course/Exam sau đó:
  - Check ExamCheatingLogs.Any(...)
  - Check UserExam.IsCheated == true
  - Nếu true → isLocked = true, lockReason = "Bài thi đã bị khóa do vi phạm quy chế"
```

### Notification khi gian lận
**FILE**: `StudentController.Exams.cs` dòng 440-467, 830-882
- Khi phát hiện cheating, hệ thống tự động gửi `Notification` tới tất cả Manager/HR/Admin trong cùng phòng ban, thông báo nhân viên X đã vi phạm quy chế thi.
