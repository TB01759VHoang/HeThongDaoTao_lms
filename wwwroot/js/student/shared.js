// ============================================================
// LMS Shared JS for Student Portal
// Chỉ chứa renderDueDateInfo - các hàm khác nằm trong Index.cshtml inline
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
