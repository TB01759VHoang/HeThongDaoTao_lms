# Luồng quản lý nhân viên (Nâng cấp)

Trace code thực tế tại `AuthController.cs`, `ITController.Users.cs`, `Program.cs`.

## 1. Luồng tạo mới nhân viên

### Step-by-step trace:

**Bước 1 — Admin thao tác UI**
- **FILE**: `Views/IT/Index.cshtml` → JS `wwwroot/js/it/users.js`
- Admin điền form: Tên, Mã NV, Email, Phòng ban, Chức vụ, Mật khẩu

**Bước 2 — Gửi API**
- **API**: `POST /api/it/users/save`
- **FILE**: `Controllers/ITController.Users.cs` → `SaveUser()`

**Bước 3 — Lưu Database**
- Controller nhận DTO, hash password bằng SHA256, INSERT bảng `Users`
- `DepartmentId` lưu ngay (hoặc NULL nếu chưa phân)
- `JobTitleId` lưu ngay (hoặc NULL)
- `Status` = "Active"
- **Lưu ý**: KHÔNG lưu `HireDate` (field không tồn tại)

**Bước 4 — Phân quyền**
- **API**: `POST /api/it/users/{userId}/roles/{roleId}`
- **FILE**: `ITController.Users.cs` dòng 358 → `AssignRole()`
- Insert vào bảng trung gian `UserRoles`

**Bước 5 — Nhân viên đăng nhập**
- **API**: `POST /Auth/Login`
- **FILE**: `AuthController.cs` dòng 36 → `Login()`
- Tìm User bằng Username hoặc Email, check `Status == "Active"`
- Hash password input bằng SHA256, so sánh Hex string
- Nếu khớp → Tạo `Claims` (UserId, Role, DepartmentId, FullName, IsDeptAdmin)
- Ghi Cookie Authentication (8h expiry)
- Ghi Session (UserID, Role, DepartmentID, DepartmentName, IsDeptAdmin, FullName, Username)

**Bước 6 — Xác định Role**
- **FILE**: `AuthController.cs` dòng 202 → `DetermineRole()`
- Logic ưu tiên:
  1. `IsItadmin == true` → Role = "IT" → Redirect `/IT/Index`
  2. `Department.DepartmentName == "Trung tâm Đào tạo Nội bộ"` → Role = "Manager"
  3. Roles chứa "HR", "TRAINING MANAGER", "HR MANAGER", "MANAGER", "DEPT ADMIN", "TRAINER", "LECTURER", "GIẢNG VIÊN" hoặc `IsDeptAdmin == true` → Role = "Manager" → Redirect `/HR/Index`
  4. Mặc định → Role = "Student" → Redirect `/Student/Index`

**Bước 7 — Middleware khôi phục Session**
- **FILE**: `Program.cs` dòng 123-147
- Nếu Cookie hợp lệ nhưng Session bị mất (do app recycle), middleware tự động trích xuất Claims từ Cookie và nạp lại Session

## 2. Các trường hợp vòng đời nhân sự

### A. Nhân viên đã có phòng ban
- `DepartmentId` = ID thực tế
- `Session["DepartmentID"]` được khởi tạo khi login
- `StudentController.Courses.cs`: Query khóa học dựa trên `TargetDepartmentIds` chứa DepartmentId, hoặc `IsForAllDepartments == true`, hoặc có `TrainingAssignment` trực tiếp

### B. Nhân viên chưa có phòng ban
- `DepartmentId` = NULL
- `Session["DepartmentID"]` = "0"
- Chỉ thấy khóa học có `TrainingAssignment` gán trực tiếp cho UserId, hoặc khóa `IsForAllDepartments == true`
- **⚠ Vấn đề**: Khóa toàn công ty có thể không hiển thị nếu code chỉ check qua `TrainingAssignment` mà không check `IsForAllDepartments`

### C. Chuyển phòng ban
- **API**: `POST /api/it/users/save` (Update DepartmentId)
- **Hiện trạng**: Chỉ đổi ID trong DB. **KHÔNG CÓ** trigger/event tự động:
  - Thu hồi khóa học phòng cũ
  - Gán khóa học phòng mới
  - Gửi notification

### D. Thay đổi chức vụ
- Update `JobTitleId`
- **KHÔNG CÓ** cascade effect tới khóa học/quyền lợi

### E. Nhân viên nghỉ việc / khóa tài khoản
- Update `Status` (VD: "Inactive", "Locked")
- `AuthController.cs` dòng 58: Query chỉ tìm `Status == "Active"` → Người bị khóa không thể đăng nhập
- **FILE**: `ITController.Users.cs` → `DeleteUser()`: Xóa các record liên quan bằng raw SQL:
  - `DELETE FROM TrainingAssignments WHERE UserID = {id}` (dòng 213)
  - `DELETE FROM UserRoles WHERE UserID = {id}` (dòng 215)
  - `UPDATE TrainingAssignments SET AssignedBy = NULL WHERE AssignedBy = {id}` (dòng 230)
