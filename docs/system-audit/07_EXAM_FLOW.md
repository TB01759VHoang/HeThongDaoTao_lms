# Phân tích Quiz / Exam (Nâng cấp)

Trace code tại `StudentController.Exams.cs`, `Models/Exam.cs`, `Models/QuestionBank.cs`, `Models/QuizSessionState.cs`.

## 1. Cấu trúc bài kiểm tra

### Sơ đồ quan hệ
```
Course (1) ──→ (N) Exams
Exam (1) ──→ (N) ExamQuestions ←── (1) QuestionBank
QuestionBank (1) ──→ (N) QuestionOptions
Exam (1) ──→ (N) UserExams ──→ (N) UserAnswers
UserExam (1) ──→ (0..1) QuizSessionState
UserExam (1) ──→ (N) ExamCheatingLogs
```

### Exam model (`Models/Exam.cs`)
| Field | Type | Mô tả |
|:---|:---|:---|
| `ExamID` | int (PK) | — |
| `CourseID` | FK → Courses | Khóa học chứa bài thi |
| `ModuleID` | FK → CourseModules | Bài thi gắn vào module cụ thể |
| `ExamTitle` | nvarchar 255 | Tiêu đề |
| `DurationMinutes` | int | Thời gian làm bài (phút) |
| `PassScore` | decimal(5,2) | Điểm đạt yêu cầu |
| `MaxAttempts` | int, nullable | Số lần thi tối đa (null = vô hạn) |
| `StartDate` | datetime | Ngày mở bài thi |
| `EndDate` | datetime | Ngày đóng bài thi |
| `TargetDepartmentId` | FK | Phòng ban được làm (null = tất cả) |
| `Level` | int | Độ khó |

## 2. Phân loại câu hỏi (`QuestionBank`)
Hệ thống hỗ trợ **3 loại** câu hỏi (xác nhận qua `IAIService.cs` và `GeminiAIService.cs`):

| QuestionType | Mô tả | Cách chấm |
|:---|:---|:---|
| `MultipleChoice` | Trắc nghiệm (1 hoặc nhiều đáp án đúng) | Tự động check `IsCorrect` |
| `FillInTheBlank` | Điền vào chỗ trống | So sánh text với `OptionText` |
| `Essay` | Tự luận | Chấm tay (Options rỗng) |

Mỗi câu hỏi có thêm: `Difficulty` (nvarchar 50), `CategoryID` (FK → Categories).

## 3. Đáp án (`QuestionOptions`)
- `OptionID` (PK), `QuestionID` (FK), `OptionText`, `IsCorrect` (bit)
- Một câu hỏi MultipleChoice có thể có nhiều `IsCorrect = true` (trắc nghiệm nhiều đáp án đúng)

## 4. Quá trình thi

### Bắt đầu thi
- Tạo record `UserExam` với `StartTime = DateTime.Now`
- Tạo record `QuizSessionState` để lưu trạng thái giữa chừng

### Trong lúc thi (QuizSessionState)
| Field | Mô tả |
|:---|:---|
| `CurrentQuestionIndex` | Câu hỏi hiện tại |
| `RemainingSeconds` | Thời gian còn lại |
| `AnsweredCount` | Số câu đã trả lời |
| `SavedAnswersJson` | JSON snapshot toàn bộ câu trả lời |
| `LastSavedAt` | Lần auto-save cuối |
| `LastActivityAt` | Lần tương tác cuối |

### Nộp bài
- Lưu `UserAnswers` cho từng câu
- Tính `Score` = (Tổng điểm câu đúng / Tổng điểm bài) * 100 hoặc * 10
- Set `IsFinish = true`, `EndTime = DateTime.Now`
- Set `SubmittedAt` trong `QuizSessionState`

## 5. Các cơ chế bảo vệ

| Cơ chế | Logic | File |
|:---|:---|:---|
| **Giới hạn lần thi** | Check `count(UserExams) >= Exam.MaxAttempts` | `StudentController.Courses.cs` dòng 461 |
| **Hết giờ** | `EndDate != null && DateTime.Now > EndDate` | `StudentController.Courses.cs` dòng 461 |
| **Gian lận** | `IsCheated == true` → Lock bài thi | `StudentController.Courses.cs` dòng 460-464 |
| **Điều kiện đạt** | `Score >= Exam.PassScore` | `StudentController.Exams.cs` |
| **Random câu hỏi** | Đã có | JS frontend |
| **Random đáp án** | Đã có | JS frontend |
| **Chống gian lận** | Webcam + Screen + Tab switch + Fullscreen + Copy/Paste + DevTools | Chi tiết ở `08_ANTI_CHEATING.md` |
