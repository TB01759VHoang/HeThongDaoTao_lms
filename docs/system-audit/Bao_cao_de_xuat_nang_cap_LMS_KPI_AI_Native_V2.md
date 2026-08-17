# BÁO CÁO ĐỀ XUẤT NÂNG CẤP HỆ THỐNG ĐÀO TẠO NỘI BỘ DOANH NGHIỆP (PHIÊN BẢN V2 - ĐÃ ĐỐI CHIẾU THỰC TẾ)
**Chủ đề:** KPI đào tạo – Thâm niên – Đánh giá năng lực – AI Native

---

## 1. Tổng quan đề xuất
Hệ thống là LMS phục vụ đào tạo nội bộ doanh nghiệp. Định hướng nâng cấp là quản lý khóa học, theo dõi kết quả học tập, phân loại nhu cầu đào tạo, hỗ trợ phân tích và đề xuất bằng AI.
LMS không trực tiếp tính lương hoặc thưởng. Kết quả KPI đào tạo có thể được xuất Excel để HR, phòng đào tạo hoặc bộ phận lương thưởng sử dụng theo chính sách riêng của doanh nghiệp.

## 2. Mục tiêu nâng cấp
- Hoàn thiện logic đào tạo cho nhân viên mới (tự động hóa hoàn toàn).
- Tự động áp dụng khóa học bắt buộc cho toàn công ty.
- Sau khi có phòng ban/chức vụ, bổ sung khóa học phù hợp tự động.
- Bổ sung thâm niên để phân nhóm và hỗ trợ đề xuất đào tạo.
- Xây dựng KPI dựa trên kết quả học tập.
- Tách đánh giá năng lực khỏi KPI học tập (dựa trên Skill Framework có sẵn).
- Ứng dụng AI để phân tích, cảnh báo và đề xuất đào tạo.
- Xuất báo cáo KPI ra Excel.

## 3. Logic nhân viên mới và khóa học
### 3.1. Chưa có phòng ban
Nhân viên mới vẫn có thể học các khóa áp dụng cho toàn công ty, không cần chờ phân phòng ban.
- Nội quy công ty
- Văn hóa doanh nghiệp
- PCCC/an toàn
- Bảo mật thông tin
- Quy định sử dụng tài sản/hệ thống

### 3.2. Sau khi có phòng ban
Hệ thống giữ các khóa toàn công ty và bổ sung khóa theo phòng ban, chức vụ hoặc vai trò.

| Trạng thái | Hệ thống xác định | Kết quả |
| :--- | :--- | :--- |
| Chưa có phòng ban | Khóa toàn công ty | Có thể học ngay |
| Có phòng ban | Khóa toàn công ty + phòng ban | Lộ trình mở rộng |
| Có chức vụ/vai trò | Khóa theo chức vụ | Cá nhân hóa đào tạo |

### 3.3. Cơ chế Auto-Enrollment (Kỹ thuật)
Hiện tại hệ thống gán khóa học hoàn toàn thủ công. Để thực hiện các mục tiêu trên, cần bổ sung:
- **Tạo bảng `AutoEnrollmentRules`**: `RuleID`, `RuleType` (AllCompany / Department / JobTitle / Seniority), `TargetID`, `CourseID`, `IsActive`.
- **Background Service**:
  - Khi User đổi `DepartmentId` / `JobTitleId` → Quét rule tương ứng → Tự động tạo `TrainingAssignment` và `Enrollment`.
  - Khi tạo mới User → Gán ngay các khóa AllCompany.

## 4. Phân nhóm nhân viên theo thâm niên
Thâm niên là thời gian nhân viên làm việc tại công ty. Trong LMS, thông tin này dùng để phân nhóm, xác định giai đoạn phát triển và hỗ trợ đề xuất nội dung đào tạo.

| Nhóm | Thâm niên | Mục đích trong LMS |
| :--- | :--- | :--- |
| Nhóm 1 – Giai đoạn hòa nhập | Dưới 2 năm | Theo dõi hội nhập, đào tạo kiến thức nền tảng và xác định nhu cầu tiếp theo. |
| Nhóm 2 – Phát triển chuyên môn | 2–5 năm | Nâng cao chuyên môn, kỹ năng và định hướng phát triển nghề nghiệp. |
| Nhóm 3 – Nhân viên cốt lõi | 5–8 năm | Đào tạo chuyên sâu và phát triển năng lực. |
| Nhóm 4 – Nhân viên kỳ cựu | Trên 8 năm | Đào tạo nâng cao, chuyên gia/quản lý và chia sẻ kinh nghiệm. |

*Lưu ý: Thâm niên không cộng hoặc trừ trực tiếp vào KPI đào tạo.*

### 4.1. Yêu cầu tiên quyết (Kỹ thuật)
Hiện tại bảng `Users` **CHƯA CÓ** trường lưu ngày vào làm.
- Cần chạy lệnh: `ALTER TABLE Users ADD HireDate datetime NULL`
- Nếu `HireDate` bị bỏ trống (NULL), hệ thống sẽ mặc định nhân viên đó thuộc Nhóm 1.
- HR cần có kế hoạch cập nhật `HireDate` cho toàn bộ nhân sự hiện hữu.

## 5. KPI học tập
KPI đào tạo phản ánh kết quả và quá trình học tập, không phải KPI lương thưởng. Hệ thống hiện tại **đã có đủ 100% dữ liệu** cho 5 tiêu chí này.

| Tiêu chí | Trọng số | Nguồn dữ liệu hiện tại |
| :--- | :--- | :--- |
| Hoàn thành khóa học | 30% | `Enrollments.ProgressPercent`, `Status` |
| Kết quả kiểm tra | 30% | `UserExams.Score`, `Exam.PassScore` |
| Hoàn thành đúng hạn | 15% | `Enrollments.CompletedDate` vs `TrainingAssignments.DueDate` |
| Mức độ tham gia | 10% | `UserLessonLogs.DurationSpent` |
| Đánh giá cuối khóa | 15% | `CourseFeedback.Rating` |

### 5.1. Quy tắc tính toán chi tiết
- **Kỳ đánh giá**: Theo **QUÝ** (3 tháng).
- **Phạm vi**: Chỉ tính các khóa học Bắt buộc (Mandatory) có DueDate rơi vào quý đó.
- Nếu nhân viên không có khóa nào trong quý → KPI không đánh giá (NULL).
- Nếu không làm khảo sát cuối khóa → Điểm Đánh giá cuối khóa = 0.
- Sẽ tạo thêm bảng `KPIScores` để lưu lại kết quả từng kỳ (Q1-2026, Q2-2026...).

## 6. Đánh giá năng lực (Competency Framework)
Thay vì tạo mới, LMS sẽ tận dụng **Skill Framework đã có sẵn** trong database hiện tại:
- Bảng `Skills`: Chứa danh mục kỹ năng.
- Bảng `DeptRequiredSkills`: Yêu cầu kỹ năng (`MinLevelRequired`) cho từng phòng ban.
- Bảng `UserSkills`: Điểm đánh giá kỹ năng thực tế của nhân viên (`LevelScore`).

**Nhiệm vụ:**
- Xây dựng service `CompetencyGapAnalyzer` để so sánh level hiện tại vs yêu cầu.
- Hiển thị UI biểu đồ radar/heatmap về Gap kỹ năng.
- Tách biệt hoàn toàn việc tính toán này khỏi công thức KPI ở Mục 5.

## 7. Định hướng AI Native
AI Native được triển khai bằng cách đưa AI vào quy trình xử lý dữ liệu, dựa trên Google Gemini API đang có sẵn:
- Mở rộng interface `IAIService` thêm các tính năng:
  - `SuggestCoursesAsync`: Đầu vào là Gap kỹ năng, thâm niên, chức vụ → Đầu ra là 5 khóa học đề xuất phù hợp.
  - `DetectRiskAsync`: Quét các Enrollment đang học → Đầu ra cảnh báo nhân viên có nguy cơ chậm tiến độ.
  - `AnalyzeResultsAsync`: Phân tích phổ điểm, tỷ lệ hoàn thành theo phòng ban → Tìm ra điểm yếu cần cải thiện.
  - `AnalyzeCheatingAsync`: Tự động phân tích video log để xác định mức độ vi phạm quy chế.
- Đề xuất lộ trình sẽ được kết nối với cơ sở dữ liệu `LearningPaths` đã có sẵn.

## 8. Ghi nhận vi phạm khi kiểm tra
Hệ thống **đã có sẵn** tính năng này (Ghi màn hình/camera lưu lên Google Drive, detect tab switch/fullscreen). Cần chuẩn hóa thêm:
- Ghi nhận `ViolationType` (có sẵn).
- Lưu timestamp sự kiện (có sẵn).
- Đánh giá mức độ vi phạm (Severity/Status - Cần thêm).

## 9. Báo cáo và xuất Excel
Luồng đề xuất: LMS → Dữ liệu học tập → Tính KPI đào tạo → Báo cáo → Xuất Excel (Sử dụng thư viện `ClosedXML` hiện có) → HR/Phòng lương thưởng sử dụng.

## 10. Dashboard phân tích phân quyền
Cung cấp các widget và biểu đồ (Chart.js) chuyên biệt:

**10.1. Dashboard IT Admin**
- KPI đào tạo trung bình toàn công ty theo quý (Line chart).
- So sánh hiệu quả đào tạo giữa các phòng ban (Bar chart).
- Phân bổ nhân sự theo 4 nhóm thâm niên (Pie chart).

**10.2. Dashboard HR / Manager**
- Trung bình KPI đào tạo của phòng ban mình.
- Danh sách nhân viên bị AI cảnh báo (trễ tiến độ).
- Gap Analysis kỹ năng của phòng ban (Radar chart).

**10.3. Dashboard Student**
- Điểm KPI cá nhân quý hiện tại.
- Lịch sử KPI các quý trước.
- Gap kỹ năng cá nhân vs yêu cầu vị trí.
- Khóa học được AI đề xuất cho cá nhân.

## 11. Kế hoạch triển khai (Đề xuất)
- **Phase 1 – Nền tảng (2-3 tuần):** 
  - Thêm cột `HireDate` cho Users, cập nhật data.
  - Xây dựng bảng và cơ chế `AutoEnrollmentRules`.
- **Phase 2 – KPI & Auto-Enrollment (3-4 tuần):** 
  - Hoàn thiện Background Job tự động gán khóa.
  - Viết logic tính toán KPI cho 5 tiêu chí.
  - Xuất Excel KPI.
- **Phase 3 – Năng lực & Lộ trình (2-3 tuần):** 
  - Phân tích Gap Kỹ năng từ DB hiện có.
  - Xây dựng biểu đồ Radar/Heatmap.
- **Phase 4 – AI Native (3-4 tuần):** 
  - Bổ sung 4 tính năng phân tích/đề xuất vào `IAIService`.
  - Tích hợp cảnh báo rủi ro lên Dashboard HR.
- **Phase 5 – Polish (1-2 tuần):**
  - Hoàn thiện Dashboard cho các role.
  - Testing và Go-live.
