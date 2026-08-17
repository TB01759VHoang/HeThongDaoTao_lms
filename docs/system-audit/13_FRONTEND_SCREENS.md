# Màn hình Frontend (Nâng cấp)

## Cấu trúc Views
```
Views/
├── Auth/         (Login page)
├── Home/         (Landing)
├── HR/           (Dashboard HR/Manager)
├── IT/           (Dashboard IT Admin)
├── Student/      (Dashboard học viên)
└── Shared/       (_Layout, _ViewImports)
```

## Cấu trúc JS
```
wwwroot/js/
├── app.js, site.js
├── hr-builder.js            (Render UI components cho HR)
├── hr-dashboard.js          (Biểu đồ thống kê HR)
├── it-dashboard.js          (Biểu đồ thống kê IT)
├── student-dashboard.js     (Biểu đồ thống kê Student)
├── hr/
│   ├── approvals.js         (Xử lý duyệt yêu cầu)
│   ├── courses.js           (Quản lý khóa học)
│   └── misc.js              (Các tiện ích HR)
├── it/
│   ├── users.js             (Quản lý nhân viên)
│   ├── courses.js           (Quản lý khóa học)
│   ├── departments.js       (Quản lý phòng ban)
│   ├── cheating.js          (Xem log gian lận)
│   ├── misc.js              (Tiện ích IT)
│   ├── schedules.js         (Lịch đào tạo)
│   ├── settings.js          (Cài đặt hệ thống)
│   └── category-form.js     (Form danh mục)
└── student/
    ├── courses.js            (Danh sách khóa + học bài)
    ├── exams.js              (Làm bài thi + anti-cheat)
    ├── misc.js               (Thông báo, gia hạn...)
    ├── navigation.js         (Điều hướng sidebar)
    └── shared.js             (Hàm dùng chung)
```

---
## Khối ADMIN IT

### 1. Dashboard IT
- **File View**: `Views/IT/Index.cshtml`
- **File JS**: `it-dashboard.js`, `it/*.js`
- **Route**: `/IT/Index`
- **Chức năng**: Quản trị toàn bộ hệ thống

### 2. Quản lý Nhân sự
- **JS**: `it/users.js`
- **API**: `/api/it/users/list`, `/api/it/users/save`, `/api/it/users/{id}` (DELETE), `/api/it/users/export`
- **Chức năng**: CRUD nhân viên, phân quyền Role, gán/gỡ Permission

### 3. Quản lý Phòng ban
- **JS**: `it/departments.js`
- **API**: `/api/it/departments`
- **Chức năng**: CRUD phòng ban, cây phòng ban (ParentDeptId)

### 4. Quản lý Khóa học (IT)
- **JS**: `it/courses.js`
- **API**: `/api/it/courses/*`
- **Chức năng**: Tạo khóa từ AI, import Word, quản lý module/lesson/exam

### 5. Xem Log Gian lận
- **JS**: `it/cheating.js`
- **API**: `/api/it/cheating-logs`
- **Chức năng**: Duyệt danh sách vi phạm, xem video bằng chứng

### 6. Cài đặt Hệ thống
- **JS**: `it/settings.js`
- **API**: `/api/it/settings`

---
## Khối ADMIN HR / Manager

### 1. Dashboard HR
- **File View**: `Views/HR/Index.cshtml`
- **File JS**: `hr-builder.js`, `hr-dashboard.js`, `hr/*.js`
- **Route**: `/HR/Index`
- **Script load**: 6 file JS (dòng 164-169 của `Views/HR/Index.cshtml`)

### 2. Quản lý Khóa học (HR)
- **JS**: `hr/courses.js`
- **API**: `/api/hr/courses`
- **Chức năng**: Tạo/sửa khóa học thuộc phòng ban mình quản lý

### 3. Phân công đào tạo
- **File View**: `Views/HR/_Assignments.cshtml` (skeleton)
- **File Modal**: `Views/HR/_Modals.cshtml` (chứa 10+ modal form: assign NV, assign phòng ban, set deadline...)
- **API**: `/api/hr/assignments`

### 4. Theo dõi Tiến độ
- **File View**: `Views/HR/_StaffProgress.cshtml` (skeleton — table NV/Quiz chưa xong/Bài thiếu)
- **Chức năng**: Bảng thống kê tiến độ từng nhân viên

### 5. Duyệt yêu cầu
- **JS**: `hr/approvals.js`
- **Chức năng**: Xử lý yêu cầu gia hạn từ nhân viên

### 6. Quản lý Nhân viên (HR)
- **Controller**: `HRController.Employees.cs`
- **Chức năng**: Xem danh sách NV phòng ban mình, xuất Excel

---
## Khối EMPLOYEE (Student)

### 1. Dashboard học viên
- **File View**: `Views/Student/Index.cshtml`
- **File JS**: `student-dashboard.js`, `student/*.js`
- **Route**: `/Student/Index`
- **API**: `/api/student/courses`
- **Chức năng**: Danh sách khóa học (đang học, hoàn thành, quá hạn, bị khóa). Lọc trạng thái. Thống kê cá nhân.

### 2. Học Bài (Learn)
- **File View**: `Views/Student/Learn.cshtml`
- **JS**: `student/courses.js`
- **Route**: `/Student/Learn?courseId={id}`
- **API**: `/api/student/lesson-ping`, `/api/student/courses/{id}/detail`
- **Chức năng**: Xem video, đọc PDF/HTML, sidebar danh sách module/bài, lưu vết thời gian bằng cơ chế ping

### 3. Làm bài thi
- **JS**: `student/exams.js`
- **API**: `/api/student/exams/{id}`, `/api/student/exams/{id}/submit`, `/api/student/cheating-report`
- **Chức năng**: Đếm ngược, hiển thị câu hỏi (3 loại), auto-save QuizSessionState, kích hoạt camera + screen recording, fullscreen bắt buộc

### 4. Hồ sơ & Chứng chỉ
- **File View**: `Views/Student/Profile.cshtml` (nếu có)
- **JS**: `student/misc.js`
- **API**: `/api/student/profile`, `/api/student/certificates`
- **Chức năng**: Xem thông tin cá nhân, lịch sử học, tải chứng chỉ

### 5. Thông báo & Yêu cầu
- **JS**: `student/misc.js`
- **API**: `/api/student/notifications`, `/api/student/request-extension`
- **Chức năng**: Xem thông báo, gửi yêu cầu gia hạn deadline cho Manager
