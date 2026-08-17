# Trí tuệ Nhân tạo (AI) Hiện tại (Nâng cấp)

## Kết luận
**ĐÃ TÍCH HỢP AI — Google Gemini API.**

## Chi tiết kỹ thuật

### Đăng ký DI
**FILE**: `Program.cs` dòng 28
```csharp
builder.Services.AddHttpClient<KhoaHoc.Services.IAIService, KhoaHoc.Services.GeminiAIService>();
```

### Cấu hình
- API Key: `appsettings.json` → `GeminiAI:ApiKey`
- Model: `GeminiAI:Model` (mặc định `gemini-1.5-flash`)
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`

### Interface `IAIService` — 9 methods
**FILE**: `Services/IAIService.cs`

| # | Method | Mô tả | Input → Output |
|:--|:---|:---|:---|
| 1 | `GenerateCourseContentAsync` | Sinh cấu trúc khóa học từ chủ đề | `string topic` → `GeneratedCourseDto` (Title, Description, Modules[]) |
| 2 | `GenerateQuizAsync` | Sinh đề thi trắc nghiệm từ chủ đề | `string topic` → `GeneratedQuizDto` (ExamTitle, Questions[]) |
| 3 | `GenerateQuizFromDocumentAsync` | Sinh đề thi từ file Word/Excel/PDF | `string base64, string mimeType` → `GeneratedQuizDto` |
| 4 | `GenerateModuleAsync` | Sinh 1 module (chương) | `string topic` → `GeneratedModuleDto` |
| 5 | `GenerateLessonAsync` | Sinh nội dung bài học (HTML) | `string topic` → `GeneratedLessonDto` |
| 6 | `AnswerStudentQuestionAsync` | Trợ lý AI hỏi đáp cho học viên | `courseTitle, lessonContext, question` → `string` (HTML) |
| 7 | `SummarizeModuleAsync` | Tóm tắt nội dung chương | `moduleTitle, lessonsContext` → `string` (HTML) |
| 8 | `GenerateCourseFromWordTextAsync` | Tạo khóa học hoàn chỉnh từ nội dung Word | `string wordText` → `GeneratedCourseWithLessonsDto` |
| 9 | `GenerateQuizFromLessonsAsync` | Tạo quiz từ nội dung bài học | `moduleTitle, lessonsContent` → `GeneratedQuizDto` |

### Implementation `GeminiAIService.cs` (1326 dòng)
**FILE**: `Services/GeminiAIService.cs`

Các tính năng đặc biệt:
- **Mock Mode**: Nếu thiếu API Key, tự động trả về dữ liệu mẫu (không crash hệ thống)
- **Document parsing**: Hỗ trợ parse file Word (dùng `DocX`) và Excel (dùng `ClosedXML`) để trích xuất text trước khi gửi prompt lên Gemini
- **Fallback Local Quiz Parser**: Nếu Gemini API lỗi nhưng đã extract được text từ file, sẽ dùng regex parser cục bộ (`ParseQuizFromText`) để phân tích câu hỏi
- **JSON extraction**: Hàm `ExtractJson()` xử lý response bị bọc markdown (```json...```)

### Các AI Provider khác
| Provider | Trạng thái |
|:---|:---|
| OpenAI | CHƯA TÍCH HỢP |
| Azure AI | CHƯA TÍCH HỢP |
| Ollama / Local LLM | CHƯA TÍCH HỢP |

### Background Services
**FILE**: `Services/EmailNotificationBackgroundService.cs`
- Hosted Service chạy nền để gửi email thông báo tự động (quá hạn, phân công mới...)
