# Luồng Học Tập

Kết quả trace code ở `StudentController.Courses.cs` và `StudentController.Exams.cs`:

- **Cách lưu tiến độ**: Khi user mở bài học, API ping gửi thời gian lên. Server cập nhật `DurationSpent` trong `UserLessonLog`.
- **Cách xác định bài đã hoàn thành**: Nếu là Video, khi API ping báo thời gian xem vượt qua một mốc nhất định (hoặc user click Finish), `Status` của `UserLessonLog` sẽ đổi thành "Completed".
- **Cách xác định khóa học hoàn thành**: Cập nhật tỷ lệ `%` dựa trên số module/bài học đã "Completed" so với tổng số. Nếu % đạt 100 và điểm Quiz (nếu có) lớn hơn điểm chuẩn, `Enrollments.ProgressPercent` = 100 và `Status` = "Completed".
- **Cách tính điểm**: Dựa vào bài `Exams` cuối khóa. Lưu vào `UserExams.Score`. Điểm tính bằng (Số câu đúng / Tổng câu) * 10 hoặc 100.
- **Cách xử lý thi lại**: `UserExams` lưu mỗi lần thi thành một record riêng lẻ hoặc ghi đè (tùy vào cài đặt `AttemptsCount`).
- **Cách xử lý quá hạn**: `StudentController` dùng LINQ check `DueDate` từ bảng `TrainingAssignments`: 
  `if (assignment.DueDate < DateTime.Now)` -> Chặn truy cập khóa học, hiện icon "Khóa".
- **Cách xử lý bỏ dở**: Tiến độ được lưu ở `Enrollments.ProgressPercent` và `DurationSpent`. Lần sau vào lại hệ thống sẽ render từ điểm đang dừng.
- **Có lưu thời gian học hay không**: CÓ (`UserLessonLog.DurationSpent`).
- **Có lưu số lần làm bài hay không**: CÓ (Có thể check count theo `UserId` và `ExamId` trong `UserExams`).
