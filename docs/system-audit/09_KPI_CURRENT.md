# Đánh giá / KPI Hiện tại (Nâng cấp)

## Kết luận
**CHƯA CÓ MODULE KPI ĐÀO TẠO.**

## Chi tiết phân tích

### 1. Tìm kiếm từ khóa KPI trong codebase
Không tìm thấy bất kỳ logic nào trong Controllers, Models hoặc Services liên quan đến:
- Tính toán KPI cá nhân/phòng ban
- Công thức đánh giá hiệu quả học tập
- Ranking / Leaderboard
- Dashboard KPI

### 2. Phân tích bảng `UserPoints`
**FILE**: `Models/UserPoint.cs`
- **Fields**: `UserID` (PK, FK → Users, 1:1), `TotalPoints` (int), `LastUpdated` (datetime)
- **Hiện trạng**: Bảng tồn tại trong DB schema nhưng CHƯA XÁC ĐỊNH có API nào ghi/đọc dữ liệu từ bảng này hay không. Cần kiểm tra thêm trong JS frontend.

### 3. Phân tích bảng `UserBadges` + `Badges`
**FILE**: `Models/UserBadge.cs`, `Models/Badge.cs`
- **Badge fields**: `BadgeID`, `BadgeName`, `ImageURL`, `RequirementDescription`
- **UserBadge fields**: `UserID`, `BadgeID`, `EarnedDate`
- **Hiện trạng**: Cấu trúc Gamification tồn tại trong DB nhưng CHƯA XÁC ĐỊNH mức độ sử dụng thực tế.

### 4. Phân tích bảng `UserSkills` + `Skills` + `DeptRequiredSkills`
**FILE**: `Models/UserSkill.cs`, `Models/Skill.cs`, `Models/DeptRequiredSkill.cs`
- **Skill fields**: `SkillID`, `SkillName`, `Description`
- **UserSkill fields**: `UserID`, `SkillID`, `LevelScore` (int), `LastAssessed` (datetime)
- **DeptRequiredSkill fields**: `DeptID`, `SkillID`, `MinLevelRequired` (int)
- **Nhận xét**: Đây là nền tảng Competency Framework! Hệ thống đã có bảng mapping "Phòng ban yêu cầu kỹ năng gì" và "Nhân viên có kỹ năng gì ở mức nào". Tuy nhiên, **CHƯA CÓ logic Controller** nào tính toán Gap Analysis (so sánh `UserSkill.LevelScore` vs `DeptRequiredSkill.MinLevelRequired`).

### 5. Phân tích `CourseFeedback`
**FILE**: `Models/CourseFeedback.cs`
- **Fields**: `FeedbackID`, `CourseID`, `UserID`, `Rating` (int — thang điểm), `Comment`, `CreatedAt`
- **Nhận xét**: Đây là dữ liệu sẵn có cho tiêu chí "Đánh giá cuối khóa" (15% trọng số KPI theo bản đề xuất).

### 6. Tóm tắt dữ liệu sẵn có cho KPI tương lai

| Tiêu chí KPI đề xuất | Trọng số | Dữ liệu sẵn có? | Nguồn |
|:---|:---|:---|:---|
| Hoàn thành khóa học | 30% | ✅ CÓ | `Enrollments.ProgressPercent`, `Status` |
| Kết quả kiểm tra | 30% | ✅ CÓ | `UserExams.Score`, `Exam.PassScore` |
| Hoàn thành đúng hạn | 15% | ✅ CÓ | `Enrollments.CompletedDate` vs `TrainingAssignment.DueDate` |
| Mức độ tham gia | 10% | ✅ CÓ | `UserLessonLogs.DurationSpent` |
| Đánh giá cuối khóa | 15% | ✅ CÓ | `CourseFeedback.Rating` |

**Kết luận**: Dữ liệu thô ĐÃ ĐỦ để tính KPI theo công thức đề xuất. Chỉ thiếu logic tổng hợp (Service/Controller) và UI Dashboard.
