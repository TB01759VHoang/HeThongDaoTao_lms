/* Student Dashboard - misc.js
   Chi chua cac ham CHUA co trong shared.js hoac navigation.js:
   loadProfileSummary, loadDashboard, renderCourseCard, openCourseDetail,
   confirmEnroll, loadLearningPaths, startPath, loadOfflineEvents, registerEvent,
   loadNotifications, markNotifRead, markAllNotifRead, loadCertificates,
   loadProfile, saveProfile, changePassword,
   toggleUserDropdown, closeUserDropdown, navigateToProfilePage,
   navigateToNotificationPage, requestExtension
*/

async function loadProfileSummary() {
    const data = await apiFetch('/api/student/profile');
    const name = data.fullName || 'Hoc vien';
    const initials = getInitials(name);

    const topbarName = document.getElementById('topbarName');
    if (topbarName) topbarName.textContent = name;
    const topbarAvatar = document.getElementById('topbarAvatar');
    if (topbarAvatar) topbarAvatar.textContent = initials;

    const sidebarName = document.getElementById('sidebarName');
    if (sidebarName) sidebarName.textContent = name;
    const sidebarRole = document.getElementById('sidebarRole');
    if (sidebarRole) sidebarRole.textContent = data.department || 'Hoc vien';
    const sidebarAvatar = document.getElementById('sidebarAvatar');
    if (sidebarAvatar) sidebarAvatar.textContent = initials;

    const profileQuickInfo = document.getElementById('profileQuickInfo');
    if (profileQuickInfo) {
        profileQuickInfo.innerHTML = `
        <div class="quick-profile-list">
            <div class="quick-profile-item">
                <div class="quick-profile-label">Ho va ten</div>
                <div class="quick-profile-value">${escapeHtml(data.fullName || 'Chua cap nhat')}</div>
            </div>
            <div class="quick-profile-item">
                <div class="quick-profile-label">Email</div>
                <div class="quick-profile-value">${escapeHtml(data.email || 'Chua cap nhat')}</div>
            </div>
            <div class="quick-profile-item">
                <div class="quick-profile-label">Phong ban</div>
                <div class="quick-profile-value">${escapeHtml(data.department || 'Chua cap nhat')}</div>
            </div>
            <div class="quick-profile-item">
                <div class="quick-profile-label">Chuc danh</div>
                <div class="quick-profile-value">${escapeHtml(data.jobTitle || 'Chua cap nhat')}</div>
            </div>
        </div>`;
    }
}

async function loadDashboard() {
    const [dashboard, notifications] = await Promise.all([
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/student/notifications')
    ]);

    const unreadCount = notifications.notifications?.filter(n => !n.isRead).length ?? 0;
    const topbarBadge = document.getElementById('topbarNotifBadge');
    if (topbarBadge) {
        topbarBadge.style.display = unreadCount > 0 ? 'block' : 'none';
    }

    const bookIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`;
    const clockIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    const checkIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
    const awardIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`;

    document.getElementById('dashboardStats').innerHTML = [
        statCard(bookIcon, 'blue', dashboard.totalEnrolled, 'Khoa da ghi danh'),
        statCard(clockIcon, 'cyan', dashboard.inProgress, 'Dang hoc'),
        statCard(checkIcon, 'green', dashboard.completed, 'Hoan thanh'),
        statCard(awardIcon, 'orange', dashboard.certificates, 'Chung chi')
    ].join('');

    document.getElementById('recentCoursesWrap').innerHTML = (dashboard.recentCourses?.length ?? 0)
        ? dashboard.recentCourses.map(c => {
            const dueInfo = renderDueDateInfo(c.dueDate, c.progress, c.isLocked);
            const btnHtml = dueInfo.isLocked
                ? `<button class="btn btn-danger btn-sm" type="button" onclick="requestExtension(${c.courseId}, '${escapeHtml(c.title)}')">Xin gia han</button>`
                : `<a class="btn btn-primary btn-sm" href="/Student/Learn/${c.courseId}">Tiep tuc hoc</a>`;
            const enrollDateHtml = c.enrollDate
                ? `<div class="meta-line">Ngay ghi danh: ${fmtDate(c.enrollDate)}</div>`
                : `<div class="meta-line">Ngay ghi danh: Chua cap nhat</div>`;
            return `
            <div class="course-card">
                <h3>${escapeHtml(c.title || 'Khoa hoc')}</h3>
                <div class="meta-line">${statusBadge(c.status || 'NotStarted')}</div>
                ${enrollDateHtml}
                ${dueInfo.html}
                <div style="margin-top:12px">${progressBar(c.progress || 0)}</div>
                <div class="card-actions">${btnHtml}</div>
            </div>`;
        }).join('')
        : renderEmpty('Ban chua co khoa hoc nao duoc ghi danh.');

    document.getElementById('dashboardNotifications').innerHTML = (notifications.notifications?.length ?? 0)
        ? `<div class="timeline-mini">${notifications.notifications.slice(0, 5).map(n => `
            <div class="timeline-mini-item">
                <div class="timeline-dot"></div>
                <div><div style="font-weight:500">${escapeHtml(n.title || 'Thong bao')}</div><div class="meta-line">${n.isRead ? 'Da doc' : 'Chua doc'}</div></div>
            </div>`).join('')}</div>`
        : renderEmpty('Hien chua co thong bao moi.');
}


async function openCourseDetail(courseId) {
    const data = await apiFetch(`/api/student/courses/${courseId}`);
    const dueInfo = renderDueDateInfo(data.dueDate, data.progress);

    document.getElementById('courseModalTitle').textContent = data.title || 'Chi tiet khoa hoc';
    document.getElementById('courseModalSub').textContent = `Danh muc: ${data.category || 'Chung'}`;

    let dueDetailHtml = dueInfo.html ? `<div class="info-item"><div class="meta-line">Han hoan thanh</div><div><strong>${dueInfo.html}</strong></div></div>` : '';

    document.getElementById('courseDetailWrap').innerHTML = `
        <div class="info-item"><div class="meta-line">Mo ta</div><div><strong>${escapeHtml(data.description || 'Chua co mo ta')}</strong></div></div>
        ${dueDetailHtml}
        <div class="info-item"><div class="meta-line">So chuong</div><div><strong>${fmtNumber(data.totalModules || 0)}</strong></div></div>
        <div class="info-item"><div class="meta-line">So bai hoc</div><div><strong>${fmtNumber(data.totalLessons || 0)}</strong></div></div>
        <div class="info-item"><div class="meta-line">So bai kiem tra</div><div><strong>${fmtNumber(data.totalQuizzes || 0)}</strong></div></div>`;

    const action = document.getElementById('courseModalAction');
    action.style.display = '';

    if (dueInfo.isLocked) {
        action.className = 'btn btn-danger';
        action.disabled = false;
        action.style.opacity = '';
        action.style.cursor = '';
        action.textContent = 'Xin gia han';
        action.onclick = () => { closeModal('courseDetailModal'); requestExtension(data.courseId, data.title); };
    } else {
        action.className = 'btn btn-primary';
        action.disabled = false;
        action.style.opacity = '';
        action.style.cursor = '';
        action.textContent = data.enrolled ? 'Vao hoc ngay' : 'Ghi danh khoa hoc';
        action.onclick = () => data.enrolled ? window.location.href = `/Student/Learn/${data.courseId}` : confirmEnroll(data.courseId, true);
    }
    openModal('courseDetailModal');
}

async function confirmEnroll(courseId, closeAfter) {
    await apiFetch('/api/student/enroll', { method: 'POST', body: JSON.stringify(courseId) });
    if (closeAfter) closeModal('courseDetailModal');
    showToast('Ghi danh khoa hoc thanh cong.');
    await loadCourses();
    await loadMyCourses();
    await loadDashboard();
}

async function loadLearningPaths() {
    const data = await apiFetch('/api/student/learning-paths');
    document.getElementById('learningPathsList').innerHTML = data.length ? data.map(p => `
        <div class="course-card">
            <h3>${escapeHtml(p.pathName || 'Lo trinh')}</h3>
            <div class="meta-line">${escapeHtml(p.description || 'Chua co mo ta')}</div>
            <div class="meta-line">Khoa hoc: ${fmtNumber(p.totalCourses || 0)}</div>
            <div style="margin-top:12px">${progressBar(p.percentComplete || 0)}</div>
            <div class="card-actions"><button class="btn btn-primary btn-sm" type="button" onclick="startPath(${p.pathId})">Bat dau</button></div>
        </div>`).join('') : renderEmpty('Ban chua co lo trinh hoc nao.');
}

async function startPath(pathId) {
    await apiFetch(`/api/student/learning-paths/${pathId}/start`, { method: 'POST' });
    showToast('Da bat dau lo trinh hoc.');
    await loadLearningPaths();
}

async function loadOfflineEvents() {
    state.offlineEvents = await apiFetch('/api/student/offline-events');
    document.getElementById('offlineEventsList').innerHTML = state.offlineEvents.length ? state.offlineEvents.map(ev => `
        <div class="event-card">
            <h3>${escapeHtml(ev.courseTitle || 'Dao tao offline')}</h3>
            <div class="meta-line">Dia diem: ${escapeHtml(ev.location || '--')}</div>
            <div class="meta-line">Bat dau: ${fmtDateTime(ev.startTime)}</div>
            <div class="meta-line">Ket thuc: ${fmtDateTime(ev.endTime)}</div>
            <div class="meta-line">So luong: ${fmtNumber(ev.currentParticipants || 0)}/${fmtNumber(ev.maxParticipants || 0)}</div>
            <div class="card-actions">${ev.isRegistered ? '<span class="badge badge-success">Da dang ky</span>' : `<button class="btn btn-primary btn-sm" type="button" onclick="registerEvent(${ev.eventId})">Dang ky</button>`}</div>
        </div>`).join('') : renderEmpty('Chua co su kien offline nao duoc mo.');
}

async function registerEvent(eventId) {
    await apiFetch(`/api/student/offline-events/${eventId}/register`, { method: 'POST' });
    showToast('Dang ky lich hoc offline thanh cong.');
    await loadOfflineEvents();
    await loadStudySchedule();
}

async function loadNotifications(silent) {
    const data = await apiFetch('/api/student/notifications');
    state.notifications = data.notifications || [];
    const badge = document.getElementById('notifBadge');
    if (badge) badge.textContent = fmtNumber(data.unreadCount || 0);
    const topbarBadge = document.getElementById('topbarNotifBadge');
    if (topbarBadge) topbarBadge.style.display = (data.unreadCount || 0) > 0 ? 'block' : 'none';
    const list = document.getElementById('notificationsList');
    if (list) {
        list.innerHTML = state.notifications.length ? state.notifications.map(n => `
            <div class="notif-card">
                <h3>${escapeHtml(n.title || 'Thong bao')}</h3>
                <div class="meta-line">${n.isRead ? 'Da doc' : 'Chua doc'}</div>
                <div class="card-actions">${n.isRead ? '' : `<button class="btn btn-secondary btn-sm" type="button" onclick="markNotifRead(${n.id})">Danh dau da doc</button>`}</div>
            </div>`).join('') : renderEmpty('Ban chua co thong bao nao.');
    }
    if (!silent) showToast('Da tai danh sach thong bao.', 'info', { duration: 1800 });
}

async function markNotifRead(id) {
    await apiFetch(`/api/student/notifications/${id}/read`, { method: 'POST' });
    await loadNotifications(true);
    await loadDashboard();
}

async function markAllNotifRead() {
    await apiFetch('/api/student/notifications/read-all', { method: 'POST' });
    showToast('Da danh dau tat ca thong bao la da doc.');
    await loadNotifications(true);
    await loadDashboard();
}

async function loadCertificates() {
    const data = await apiFetch('/api/student/certificates');
    document.getElementById('certificatesList').innerHTML = data.length ? data.map(c => `
        <div class="course-card">
            <h3>${escapeHtml(c.courseName || 'Chung chi')}</h3>
            <div class="meta-line">Ma chung chi: ${escapeHtml(c.certCode || '--')}</div>
            <div class="meta-line">Ngay cap: ${fmtDate(c.issueDate)}</div>
        </div>`).join('') : renderEmpty('Ban chua co chung chi nao.');
}

async function loadProfile() {
    const data = await apiFetch('/api/student/profile');
    document.getElementById('profileFullName').value = data.fullName || '';
    document.getElementById('profileEmail').value = data.email || '';
    document.getElementById('profileUsername').value = data.username || '';
    document.getElementById('profileEmployeeCode').value = data.employeeCode || '';
    document.getElementById('profileDepartment').value = data.department || '';
    document.getElementById('profileJobTitle').value = data.jobTitle || '';
}

async function saveProfile() {
    await apiFetch('/api/student/profile', { method: 'PUT', body: JSON.stringify({ fullName: document.getElementById('profileFullName').value.trim(), email: document.getElementById('profileEmail').value.trim() }) });
    showToast('Cap nhat ho so thanh cong.');
    await loadProfileSummary();
}

async function changePassword() {
    const oldPassword = document.getElementById('oldPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    if (newPassword !== confirmPassword) { showToast('Mat khau xac nhan khong khop.', 'warning'); return; }
    await apiFetch('/api/student/change-password', { method: 'POST', body: JSON.stringify({ oldPassword, newPassword }) });
    document.getElementById('oldPassword').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
    showToast('Doi mat khau thanh cong.');
}

function toggleUserDropdown(event) {
    event.stopPropagation();
    const menu = document.getElementById('userDropdownMenu');
    if (menu) menu.classList.toggle('show');
}

function closeUserDropdown() {
    const menu = document.getElementById('userDropdownMenu');
    if (menu) menu.classList.remove('show');
}

function navigateToProfilePage() {
    const link = document.querySelector('.nav-link[data-page="profile"]');
    if (link) link.click();
}

function navigateToNotificationPage() {
    const link = document.querySelector('.nav-link[data-page="notifications"]');
    if (link) link.click();
}

async function requestExtension(courseId, title) {
    const { value: reason } = await Swal.fire({
        title: 'Xin gia han khoa hoc',
        html: `Nhap ly do hop ly xin gia han khoa hoc:<br/><strong>${title}</strong>`,
        input: 'textarea',
        inputPlaceholder: 'Ly do xin gia han...',
        showCancelButton: true,
        confirmButtonText: 'Gui yeu cau',
        cancelButtonText: 'Huy',
        inputValidator: (value) => { if (!value || !value.trim()) return 'Ban phai nhap ly do!'; }
    });
    if (reason) {
        try {
            await apiFetch(`/api/student/courses/${courseId}/request-extension`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
            showToast('Da gui yeu cau gia han den Truong phong thanh cong!', 'success');
            await loadCourses();
            await loadMyCourses();
            await loadDashboard();
        } catch (e) {
            showToast('Loi khi gui yeu cau: ' + e.message, 'danger');
        }
    }
}