// ============================================================
// LMS Shared JS for Student Portal
// ============================================================

function renderDueDateInfo(dueDateStr, progress, isLocked = false) {
    if (isLocked) {
        const isOverdue = dueDateStr && new Date() > new Date(dueDateStr) && progress < 100;
        const msg = isOverdue ? `⚠️ Đã quá hạn (Đã khóa)` : `🚫 Bị khóa do vi phạm thi cử`;
        const dateSuffix = dueDateStr ? ` - Hạn: ${new Date(dueDateStr).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';
        return {
            html: `<div class="meta-line"><span style="color: #ef4444; font-weight: 500;">${msg}${dateSuffix}</span></div>`,
            isLocked: true
        };
    }
    if (!dueDateStr) return { html: '', isLocked: false };
    
    const dueDate = new Date(dueDateStr);
    const now = new Date();
    const formattedDate = dueDate.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    let badgeHtml = '';
    let isLockedVal = false;
    
    if (now > dueDate) {
        if (progress < 100) {
            badgeHtml = `<span style="color: #ef4444; font-weight: 500;">⚠️ Đã quá hạn (Đã khóa) - Hạn: ${formattedDate}</span>`;
            isLockedVal = true;
        } else {
            badgeHtml = `<span style="color: #10b981;">Hạn: ${formattedDate} (Hoàn thành)</span>`;
        }
    } else {
        const diffMs = dueDate - now;
        const diffMins = Math.ceil(diffMs / (1000 * 60));
        const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        
        if (progress >= 100) {
            badgeHtml = `<span style="color: #10b981;">Hạn: ${formattedDate} (Hoàn thành)</span>`;
        } else if (diffMins <= 60) {
            badgeHtml = `<span style="color: #f59e0b; font-weight: 500;">⚠️ Hết hạn sau ${diffMins} phút!</span>`;
        } else if (diffHours <= 24) {
            badgeHtml = `<span style="color: #f59e0b; font-weight: 500;">⚠️ Hết hạn sau ${diffHours} giờ!</span>`;
        } else {
            badgeHtml = `<span style="color: var(--text-secondary);">Hạn: ${formattedDate} (Còn ${diffDays} ngày)</span>`;
        }
    }
    
    return { html: `<div class="meta-line">${badgeHtml}</div>`, isLocked: isLockedVal };
}

const pageConfig = {
    dashboard: { title: 'Dashboard', subtitle: 'Tổng quan tiến độ học tập, lịch học và thông báo cá nhân.' },
    courses: { title: 'Chương trình đào tạo', subtitle: 'Danh sách khóa học bạn có thể tham gia.' },
    'my-courses': { title: 'Khóa đang học', subtitle: 'Tiếp tục học và theo dõi tiến độ hiện tại.' },
    'learning-paths': { title: 'Lộ trình học', subtitle: 'Các lộ trình học được phân bổ cho bạn.' },
    'offline-events': { title: 'Đào tạo offline', subtitle: 'Đăng ký và theo dõi các buổi học trực tiếp.' },
    'study-schedule': { title: 'Lịch học tập', subtitle: 'Lịch offline, lịch thi và hoạt động gần nhất.' },
    'exam-history': { title: 'Lịch sử thi', subtitle: 'Toàn bộ kết quả kiểm tra đã thực hiện.' },
    certificates: { title: 'Chứng chỉ', subtitle: 'Các chứng chỉ đã được cấp cho bạn.' },
    notifications: { title: 'Thông báo', subtitle: 'Theo dõi cập nhật mới nhất từ hệ thống.' },
    profile: { title: 'Hồ sơ cá nhân', subtitle: 'Quản lý thông tin cá nhân và mật khẩu.' }
};

const state = { notifications: [], offlineEvents: [], examHistory: [], scheduleItems: [], scheduleMonth: new Date() };

function renderEmpty(message) {
    return `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-title">Chưa có dữ liệu</div><div class="empty-desc">${escapeHtml(message)}</div></div>`;
}

function statCard(icon, color, value, label) {
    return `<div class="stat-card ${color}"><div class="stat-icon ${color}">${icon}</div><div class="stat-value">${fmtNumber(value || 0)}</div><div class="stat-label">${escapeHtml(label)}</div></div>`;
}

function isAttendanceTime(ev) {
    if (!ev.attendanceStartTime || !ev.attendanceEndTime) return false;
    const now = new Date();
    return now >= new Date(ev.attendanceStartTime) && now <= new Date(ev.attendanceEndTime);
}

function fmtTime(dateStr) {
    if (!dateStr) return '--:--';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '--:--';
    return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}


function setHeader(pageId) {
    const cfg = pageConfig[pageId] || pageConfig.dashboard;
    document.getElementById('pageTitle').textContent = cfg.title;
    document.getElementById('pageSubtitle').textContent = cfg.subtitle;
}
