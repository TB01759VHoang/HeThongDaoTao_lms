
        @if (TempData["ErrorMessage"] != null)
        {
            <text>
            window.addEventListener('DOMContentLoaded', () => {
                showToast('@Html.Raw(TempData["ErrorMessage"])', 'danger');
            });
            </text>
        }

        function renderDueDateInfo(dueDateStr, progress) {
            if (!dueDateStr) return { html: '', isLocked: false };
            
            const dueDate = new Date(dueDateStr);
            const now = new Date();
            
            const formattedDate = dueDate.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            let badgeHtml = '';
            let isLocked = false;
            
            if (now > dueDate) {
                if (progress < 100) {
                    badgeHtml = `<span style="color: #ef4444; font-weight: 500;">⚠️ Đã quá hạn (Đã khóa) - Hạn: ${formattedDate}</span>`;
                    isLocked = true;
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
            
            return { html: `<div class="meta-line">${badgeHtml}</div>`, isLocked: isLocked };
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

        function setHeader(pageId) {
            const cfg = pageConfig[pageId] || pageConfig.dashboard;
            document.getElementById('pageTitle').textContent = cfg.title;
            document.getElementById('pageSubtitle').textContent = cfg.subtitle;
        }

        function toggleUserDropdown(event) {
            if(event) event.stopPropagation();
            const menu = document.getElementById('userDropdownMenu');
            if (menu) {
                menu.classList.toggle('show');
                menu.style.display = menu.classList.contains('show') ? 'block' : 'none';
            }
        }

        function closeUserDropdown() {
            const menu = document.getElementById('userDropdownMenu');
            if (menu && menu.classList.contains('show')) {
                menu.classList.remove('show');
                menu.style.display = 'none';
            }
        }
        
        document.addEventListener('click', closeUserDropdown);

        async function initStudentDashboard() {
            document.getElementById('todayLabel').textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
            document.querySelectorAll('.nav-link[data-page]').forEach(link => {
                link.addEventListener('click', async (e) => {
                    e.preventDefault();
                    const pageId = link.dataset.page;
                    
                    // Cuộn lên đầu trang khi chuyển mục
                    const mainContainer = document.querySelector('.student-main');
                    if (mainContainer) mainContainer.scrollTop = 0;
                    window.scrollTo({ top: 0, behavior: 'instant' });

                    setActivePage(pageId);
                    setHeader(pageId);
                    await loadPage(pageId);
                });
            });

            try { await loadProfileSummary(); } catch(e) { console.warn('loadProfileSummary failed:', e.message); }
            await loadDashboard();
            try { await loadNotifications(true); } catch(e) { console.warn('loadNotifications failed:', e.message); }
            try { await loadStudySchedule(); } catch(e) { console.warn('loadStudySchedule failed:', e.message); }
        }


        async function loadPage(pageId) {
            if (pageId === 'courses') return loadCourses();
            if (pageId === 'my-courses') return loadMyCourses();
            if (pageId === 'learning-paths') return loadLearningPaths();
            if (pageId === 'offline-events') return loadOfflineEvents();
            if (pageId === 'study-schedule') return loadStudySchedule();
            if (pageId === 'exam-history') return loadExamHistory();
            if (pageId === 'certificates') return loadCertificates();
            if (pageId === 'notifications') return loadNotifications();
            if (pageId === 'profile') return loadProfile();
            return loadDashboard();
        }

        async function loadProfileSummary() {
            const data = await apiFetch('/api/student/profile');
            const initials = getInitials(data.fullName || 'HV');
            const fullName = data.fullName || 'Học viên';
            // Update topbar elements (giao diện mới)
            const topbarAvatar = document.getElementById('topbarAvatar');
            const topbarName = document.getElementById('topbarName');
            const topbarNotifBadge = document.getElementById('topbarNotifBadge');
            if (topbarAvatar) topbarAvatar.textContent = initials;
            if (topbarName) topbarName.textContent = fullName;
            // Update profileQuickInfo section
            const profileQuickInfo = document.getElementById('profileQuickInfo');
            if (profileQuickInfo) {
                profileQuickInfo.innerHTML = `
                <div class="quick-profile-list">
                    <div class="quick-profile-item">
                        <div class="quick-profile-label">Họ và tên</div>
                        <div class="quick-profile-value">${escapeHtml(data.fullName || 'Chưa cập nhật')}</div>
                    </div>
                    <div class="quick-profile-item">
                        <div class="quick-profile-label">Email</div>
                        <div class="quick-profile-value">${escapeHtml(data.email || 'Chưa cập nhật')}</div>
                    </div>
                    <div class="quick-profile-item">
                        <div class="quick-profile-label">Phòng ban</div>
                        <div class="quick-profile-value">${escapeHtml(data.department || 'Chưa cập nhật')}</div>
                    </div>
                    <div class="quick-profile-item">
                        <div class="quick-profile-label">Chức danh</div>
                        <div class="quick-profile-value">${escapeHtml(data.jobTitle || 'Chưa cập nhật')}</div>
                    </div>
                </div>`;
            }
        }


        async function loadDashboard() {
            const [dashboard, notifications] = await Promise.all([
                apiFetch('/api/student/dashboard'),
                apiFetch('/api/student/notifications')
            ]);

            const bookIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`;
            const clockIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
            const checkIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
            const awardIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`;

            document.getElementById('dashboardStats').innerHTML = [
                statCard(bookIcon, 'blue', dashboard.totalEnrolled, 'Khóa đã ghi danh'),
                statCard(clockIcon, 'cyan', dashboard.inProgress, 'Đang học'),
                statCard(checkIcon, 'green', dashboard.completed, 'Hoàn thành'),
                statCard(awardIcon, 'orange', dashboard.certificates, 'Chứng chỉ')
            ].join('');

            document.getElementById('recentCoursesWrap').innerHTML = (dashboard.recentCourses?.length ?? 0)
                ? dashboard.recentCourses.map(c => {
                    const dueInfo = renderDueDateInfo(c.dueDate, c.progress);
                    const btnHtml = dueInfo.isLocked
                        ? `<button class="btn btn-danger btn-sm" type="button" onclick="requestExtension(${c.courseId}, '${escapeHtml(c.title)}')">Xin gia hạn</button>`
                        : `<a class="btn btn-primary btn-sm" href="/Student/Learn/${c.courseId}">Tiếp tục học</a>`;
                    const enrollDateHtml = c.enrollDate ? `<div class="meta-line">Ngày ghi danh: ${fmtDate(c.enrollDate)}</div>` : `<div class="meta-line">Ngày ghi danh: Chưa cập nhật</div>`;
                    
                    return `
                    <div class="course-card">
                        <h3>${escapeHtml(c.title || 'Khóa học')}</h3>
                        <div class="meta-line">${statusBadge(c.status || 'NotStarted')}</div>
                        ${enrollDateHtml}
                        ${dueInfo.html}
                        <div style="margin-top:12px">${progressBar(c.progress || 0)}</div>
                        <div class="card-actions">${btnHtml}</div>
                    </div>`;
                }).join('')
                : renderEmpty('Bạn chưa có khóa học nào được ghi danh.');

            document.getElementById('dashboardNotifications').innerHTML = (notifications.notifications?.length ?? 0)
                ? `<div class="timeline-mini">${notifications.notifications.slice(0, 5).map(n => `
                    <div class="timeline-mini-item">
                        <div class="timeline-dot"></div>
                        <div><div style="font-weight: 500">${escapeHtml(n.title || 'Thông báo')}</div><div class="meta-line">${n.isRead ? 'Đã đọc' : 'Chưa đọc'}</div></div>
                    </div>`).join('')}</div>`
                : renderEmpty('Hiện chưa có thông báo mới.');
        }



        async function loadLearningPaths() {
            const data = await apiFetch('/api/student/learning-paths');
            document.getElementById('learningPathsList').innerHTML = data.length ? data.map(p => `
                <div class="course-card">
                    <h3>${escapeHtml(p.pathName || 'Lộ trình')}</h3>
                    <div class="meta-line">${escapeHtml(p.description || 'Chưa có mô tả')}</div>
                    <div class="meta-line">Khóa học: ${fmtNumber(p.totalCourses || 0)}</div>
                    <div style="margin-top:12px">${progressBar(p.percentComplete || 0)}</div>
                    <div class="card-actions"><button class="btn btn-primary btn-sm" type="button" onclick="startPath(${p.pathId})">Bắt đầu</button></div>
                </div>`).join('') : renderEmpty('Bạn chưa có lộ trình học nào.');
        }

        async function startPath(pathId) {
            await apiFetch(`/api/student/learning-paths/${pathId}/start`, { method: 'POST' });
            showToast('Đã bắt đầu lộ trình học.');
            await loadLearningPaths();
        }

        async function loadOfflineEvents() {
            state.offlineEvents = await apiFetch('/api/student/offline-events');
            document.getElementById('offlineEventsList').innerHTML = state.offlineEvents.length ? state.offlineEvents.map(ev => `
                <div class="event-card">
                    <h3>${escapeHtml(ev.courseTitle || 'Đào tạo offline')}</h3>
                    <div class="meta-line">Địa điểm: ${escapeHtml(ev.location || '--')}</div>
                    <div class="meta-line">Bắt đầu: ${fmtDateTime(ev.startTime)}</div>
                    <div class="meta-line">Kết thúc: ${fmtDateTime(ev.endTime)}</div>
                    <div class="meta-line">Số lượng: ${fmtNumber(ev.currentParticipants || 0)}/${fmtNumber(ev.maxParticipants || 0)}</div>
                    <div class="card-actions">${ev.isRegistered ? '<span class="badge badge-success">Đã đăng ký</span>' : `<button class="btn btn-primary btn-sm" type="button" onclick="registerEvent(${ev.eventId})">Đăng ký</button>`}</div>
                </div>`).join('') : renderEmpty('Chưa có sự kiện offline nào được mở.');
        }

        async function registerEvent(eventId) {
            await apiFetch(`/api/student/offline-events/${eventId}/register`, { method: 'POST' });
            showToast('Đăng ký lịch học offline thành công.');
            await loadOfflineEvents();
            await loadStudySchedule();
        }

        async function loadStudySchedule() {
            try {
                const [offlineEvents, upcomingQuizzes] = await Promise.all([
                    apiFetch('/api/student/offline-events'),
                    apiFetch('/api/student/upcoming-quizzes')
                ]);

                // Render Offline Events
                const offlineHtml = offlineEvents.length ? offlineEvents.map(ev => `
                    <div class="schedule-item">
                        <div style="text-align:center; padding:10px; background:#f1f5f9; border-radius:12px;">
                            <div class="schedule-day">${new Date(ev.startTime).toLocaleDateString('vi-VN', { weekday: 'short' })}</div>
                            <div style="font-size:20px; font-weight: 500; color:#1e293b;">${new Date(ev.startTime).getDate()}</div>
                            <div class="meta-line">Tháng ${new Date(ev.startTime).getMonth() + 1}</div>
                        </div>
                        <div style="flex:1">
                            <div style="display:flex; justify-content:space-between; align-items:start">
                                <div>
                                    <div style="font-size:16px; font-weight: 500; color:#0f172a">${escapeHtml(ev.courseTitle)}</div>
                                    <div class="meta-line">📍 ${escapeHtml(ev.location || 'Chưa xác định')}</div>
                                </div>
                                <div style="text-align:right">
                                    <div class="badge badge-blue">${escapeHtml(ev.shift || 'Toàn thời gian')}</div>
                                    <div style="font-size:12px; font-weight: 500; color:var(--primary); margin-top:4px;">${fmtTime(ev.startTime)} - ${fmtTime(ev.endTime)}</div>
                                </div>
                            </div>
                            <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center">
                                <div style="font-size:12px; color:var(--text-secondary)">👤 Phụ trách: <strong>${escapeHtml(ev.instructor || 'Giảng viên')}</strong></div>
                                ${ev.isRegistered ? 
                                    (ev.attendanceStatus === 'Present' ? 
                                        `<span class="badge badge-success">✅ Đã điểm danh</span>` :
                                        (isAttendanceTime(ev) ? 
                                            `<button class="btn btn-primary btn-sm" onclick="studentCheckIn(${ev.eventId})">📍 Điểm danh ngay</button>` : 
                                            `<span class="badge badge-blue">Đã đăng ký</span>`)) 
                                    : `<button class="btn btn-soft btn-sm" onclick="registerEvent(${ev.eventId})">📝 Đăng ký tham gia</button>`}
                            </div>
                        </div>
                    </div>`).join('') : renderEmpty('Chưa có lịch học offline nào.');
                document.getElementById('offlineScheduleList').innerHTML = offlineHtml;

                // Render Quiz Schedule
                const quizHtml = upcomingQuizzes.length ? upcomingQuizzes.map(q => `
                    <div class="schedule-item" style="border-left: 4px solid #f59e0b;">
                        <div style="text-align:center; padding:10px; background:#fff7ed; border-radius:12px;">
                            <div class="schedule-day" style="color:#f59e0b">${new Date(q.startTime).toLocaleDateString('vi-VN', { weekday: 'short' })}</div>
                            <div style="font-size:20px; font-weight: 500; color:#7c2d12;">${new Date(q.startTime).getDate()}</div>
                        </div>
                        <div style="flex:1">
                            <div style="font-size:16px; font-weight: 500; color:#0f172a">${escapeHtml(q.title)}</div>
                            <div class="meta-line">📚 Khóa học: ${escapeHtml(q.courseTitle)}</div>
                            <div class="meta-line">⏰ Thời gian làm bài: ${q.durationMinutes} phút</div>
                            <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center">
                                <div style="font-size:12px; font-weight: 500; color:#d97706;">Sẽ mở lúc: ${fmtDateTime(q.startTime)}</div>
                                ${q.courseId > 0 ? 
                                    `<a class="btn btn-primary btn-sm" href="/Student/Learn/${q.courseId}">Vào chuẩn bị</a>` :
                                    `<a class="btn btn-warning btn-sm" href="/Student/Quiz/0/${q.examId}">Làm bài ngay</a>`}
                            </div>
                        </div>
                    </div>`).join('') : renderEmpty('Chưa có lịch thi nào sắp tới.');
                document.getElementById('quizScheduleList').innerHTML = quizHtml;

                // Dashboard summary (combine first few items)
                const itemsList = [...offlineEvents.slice(0, 2), ...upcomingQuizzes.slice(0, 2)]
                    .sort((a,b) => new Date(a.startTime) - new Date(b.startTime));

                const dashHtml = itemsList.length > 0
                    ? itemsList.map(item => {
                        const displayTitle = (item.title || item.courseTitle || '').trim();
                        const timeStr = item.startTime ? fmtDateTime(item.startTime) : '';
                        if (!displayTitle && !timeStr) return '';
                        return `<div style="margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid #f1f5f9;">
                            <div style="font-weight: 500; font-size:14px; color:#111827;">${escapeHtml(displayTitle || 'Lịch học')}</div>
                            ${timeStr ? `<div style="font-size:12px; color:#475467; margin-top:3px;">${escapeHtml(timeStr)}</div>` : ''}
                        </div>`;
                    }).filter(Boolean).join('')
                    : `<div style="color: #6B7280; font-size: 13.5px; padding: 12px 0;">Chưa có lịch học sắp tới</div>`;

                document.getElementById('dashboardSchedule').innerHTML = dashHtml || `<div style="color: #6B7280; font-size: 13.5px; padding: 12px 0;">Chưa có lịch học sắp tới</div>`;
                
                // Populate scheduleItems for calendar
                state.scheduleItems = [
                    ...offlineEvents.map(ev => ({
                        date: ev.startTime,
                        title: `Lịch học: ${ev.courseTitle}`
                    })),
                    ...upcomingQuizzes.map(q => ({
                        date: q.startTime,
                        title: `Bài kiểm tra: ${q.title}`
                    }))
                ];
                renderStudyScheduleCalendar();

            } catch (e) { console.error(e); }
        }

        function isAttendanceTime(ev) {
            if (!ev.attendanceStartTime || !ev.attendanceEndTime) return false;
            const now = new Date();
            return now >= new Date(ev.attendanceStartTime) && now <= new Date(ev.attendanceEndTime);
        }

        async function studentCheckIn(eventId) {
            try {
                await apiFetch(`/api/student/checkin/${eventId}`, { method: 'POST' });
                showToast('Điểm danh thành công!', 'success');
                loadStudySchedule();
            } catch (e) {
                showToast(e.message, 'error');
            }
        }

        function fmtTime(dateStr) {
            if (!dateStr) return '--:--';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return '--:--';
            return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }

        function renderStudyScheduleCalendar() {
            const weekdays = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'];
            const weekdaysEl = document.getElementById('studyScheduleWeekdays');
            if (weekdaysEl) {
                weekdaysEl.innerHTML = weekdays.map(day => `<div class="calendar-head">${day}</div>`).join('');
            }

            const current = new Date(state.scheduleMonth.getFullYear(), state.scheduleMonth.getMonth(), 1);
            const start = new Date(current);
            start.setDate(1 - start.getDay());
            
            const titleEl = document.getElementById('studyScheduleTitle');
            if (titleEl) {
                const title = current.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
                titleEl.textContent = title.charAt(0).toUpperCase() + title.slice(1);
            }

            const todayKey = new Date().toISOString().slice(0, 10);
            const itemsByDate = state.scheduleItems.reduce((acc, item) => {
                const key = new Date(item.date).toISOString().slice(0, 10);
                if (!acc[key]) acc[key] = [];
                acc[key].push(item);
                return acc;
            }, {});

            const cells = [];
            for (let i = 0; i < 42; i++) {
                const cellDate = new Date(start);
                cellDate.setDate(start.getDate() + i);
                const key = cellDate.toISOString().slice(0, 10);
                const events = itemsByDate[key] || [];
                const isCurrentMonth = cellDate.getMonth() === current.getMonth();
                const isToday = key === todayKey;
                const eventHtml = events.slice(0, 2).map(item => `<div class="calendar-event ${/Bài kiểm tra/i.test(item.title) ? 'exam' : ''}">${escapeHtml(item.title)}</div>`).join('')
                    + (events.length > 2 ? `<div class="calendar-event more">+${events.length - 2} sự kiện</div>` : '');
                cells.push(`
                    <div class="calendar-cell ${isCurrentMonth ? '' : 'muted'} ${isToday ? 'today' : ''}">
                        <div class="calendar-day-number">${cellDate.getDate()}</div>
                        ${eventHtml}
                    </div>
                `);
            }
            
            const gridEl = document.getElementById('studyScheduleGrid');
            if (gridEl) {
                gridEl.innerHTML = cells.join('');
            }
        }

        function moveScheduleMonth(offset) {
            state.scheduleMonth = new Date(state.scheduleMonth.getFullYear(), state.scheduleMonth.getMonth() + offset, 1);
            renderStudyScheduleCalendar();
        }

        function jumpScheduleToday() {
            state.scheduleMonth = new Date();
            renderStudyScheduleCalendar();
        }

        async function loadExamHistory() {
            state.examHistory = await apiFetch('/api/student/exam-history');
            document.getElementById('examHistoryBody').innerHTML = state.examHistory.length ? state.examHistory.map(x => {
                const percent = x.passScore > 0 ? Math.round((x.score / x.passScore) * 100) : 0;
                // Nếu điểm đỗ là 50 và họ làm đúng hết thì percent có thể là 200% nếu ta tính theo passScore.
                // Thường ta chia cho MaxScore. Giả sử passScore là điểm cần đạt (50) và tổng điểm các câu là 50.
                return `
                <tr>
                    <td><strong>${escapeHtml(x.examTitle || '--')}</strong></td>
                    <td>${escapeHtml(x.courseTitle || '--')}</td>
                    <td><span style="font-weight: 500; color:${x.isPassed ? 'var(--success)' : 'var(--brand)'}">${x.score}%</span></td>
                    <td>${x.isPassed ? '<span class="badge badge-success">Đạt</span>' : '<span class="badge badge-warning">Chưa đạt</span>'}</td>
                    <td>${fmtDateTime(x.startTime)}</td>
                    <td><button class="btn btn-soft btn-sm" onclick="reviewQuiz(${x.userExamId})">Xem lại</button></td>
                </tr>`;
            }).join('') : '<tr><td colspan="6" style="text-align:center;color:#ef4444;padding:24px">Chưa có dữ liệu lịch sử thi.</td></tr>';
        }

        async function reviewQuiz(userExamId) {
            try {
                const content = document.getElementById('reviewContent');
                content.innerHTML = '<div style="text-align:center; padding: 60px;"><span class="spinner-small"></span> Đang tải dữ liệu bài thi...</div>';
                openModal('reviewModal');

                const data = await apiFetch(`/api/student/quiz-results/${userExamId}`);
                document.getElementById('reviewTitle').textContent = data.examTitle || 'Xem lại bài thi';
                const passBadge = data.isPassed ? '<span class="badge badge-success">ĐẠT</span>' : '<span class="badge badge-danger">KHÔNG ĐẠT</span>';
                document.getElementById('reviewSub').innerHTML = `Kết quả: <strong style="color:#fff">${data.score}%</strong> - ${passBadge}`;
                
                if (!data.questions || data.questions.length === 0) {
                    content.innerHTML = `
                        <div style="text-align:center; padding: 80px;">
                            <div style="font-size: 64px; margin-bottom: 24px;">📭</div>
                            <div style="font-size: 20px; font-weight: 500; color: var(--ink)">Không tìm thấy dữ liệu câu hỏi</div>
                            <div style="color: var(--muted); margin-top: 12px;">Bài thi này có thể đã bị thay đổi cấu trúc hoặc câu hỏi đã bị gỡ bỏ sau khi thi.</div>
                        </div>`;
                    return;
                }

                const html = data.questions.map((q, idx) => {
                    const isCorrect = q.isCorrect;
                    let optionsHtml = '';

                    if (q.questionType === 'Essay') {
                        const studentText = q.selectedTextResponse || '(Không trả lời)';
                        optionsHtml = `
                            <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
                                <div style="padding: 16px 20px; border-radius: 14px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;">
                                    <div style="font-size: 11px; font-weight: 500; color: #64748b; margin-bottom: 4px; text-transform: uppercase;">Bài làm tự luận:</div>
                                    <div style="font-size: 15px; line-height: 1.6; white-space: pre-wrap; font-weight: 500;">${escapeHtml(studentText)}</div>
                                </div>
                                <div style="font-size: 12px; color: #64748b; font-style: italic;">
                                    ℹ️ Câu trả lời tự luận được ghi nhận và đánh giá hoàn thành.
                                </div>
                            </div>`;
                    } else if (q.questionType === 'FillInTheBlank') {
                        const correctText = q.correctOptionText || '';
                        const studentText = q.selectedTextResponse || '(Không trả lời)';
                        const labelBorder = isCorrect ? '2px solid #22c55e' : '2px solid #ef4444';
                        const labelBg = isCorrect ? '#f0fdf4' : '#fef2f2';
                        const labelColor = isCorrect ? '#16a34a' : '#b91c1c';
                        
                        optionsHtml = `
                            <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
                                <div style="padding: 16px 20px; border-radius: 14px; border: ${labelBorder}; background: ${labelBg}; color: ${labelColor};">
                                    <div style="font-size: 11px; font-weight: 500; opacity: 0.8; margin-bottom: 4px; text-transform: uppercase;">Câu trả lời của bạn:</div>
                                    <div style="font-size: 15px; font-weight: 500;">${escapeHtml(studentText)}</div>
                                </div>
                                <div style="padding: 16px 20px; border-radius: 14px; border: 1px solid #22c55e; background: #fff; color: #16a34a;">
                                    <div style="font-size: 11px; font-weight: 500; opacity: 0.8; margin-bottom: 4px; text-transform: uppercase;">Đáp án chấp nhận:</div>
                                    <div style="font-size: 15px; font-weight: 500;">${escapeHtml(correctText)}</div>
                                </div>
                            </div>`;
                    } else {
                        optionsHtml = `
                            <div style="display: grid; gap: 12px; margin-top: 16px;">
                                ${q.options.map(o => {
                                    let border = "1px solid var(--border)";
                                    let bg = "#fff";
                                    let icon = "⚪";
                                    let color = "var(--ink)";
                                    let tag = "";

                                    if (o.isSelected && o.isCorrect) {
                                        border = "2px solid #22c55e"; bg = "#f0fdf4"; icon = "✅"; color = "#16a34a"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">BẠN ĐÃ CHỌN ĐÚNG</span>';
                                    } else if (o.isSelected && !o.isCorrect) {
                                        border = "2px solid #ef4444"; bg = "#fef2f2"; icon = "❌"; color = "#b91c1c"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">LỰA CHỌN CỦA BẠN</span>';
                                    } else if (!o.isSelected && o.isCorrect) {
                                        border = "2px solid #22c55e"; bg = "#fff"; icon = "⭐"; color = "#16a34a"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">ĐÁP ÁN ĐÚNG</span>';
                                    }

                                    return `
                                        <div style="display: flex; align-items: center; gap: 14px; padding: 16px 20px; border-radius: 14px; transition: all 0.2s; border: ${border}; background: ${bg}; color: ${color};">
                                            <span style="font-size: 18px;">${icon}</span>
                                            <span style="font-size: 15px; font-weight: 500;">${escapeHtml(o.optionText)}</span>
                                            ${tag}
                                        </div>`;
                                }).join('')}
                            </div>`;
                    }

                    const typeLabel = q.questionType === 'MultipleChoice' ? 'Trắc nghiệm' : q.questionType === 'Essay' ? 'Tự luận' : 'Điền từ';
                    const typeBadge = q.questionType === 'MultipleChoice' ? 'badge-blue' : q.questionType === 'Essay' ? 'badge-purple' : 'badge-orange';

                    return `
                        <div class="glass-card" style="padding: 28px; border-left: 6px solid ${isCorrect ? '#22c55e' : '#ef4444'}; background: #fff;  margin-bottom: 20px; border-radius: 16px;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
                                <div style="flex: 1;">
                                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                                        <div style="font-size: 13px; font-weight: 500; color: var(--brand); text-transform: uppercase;">CÂU HỎI ${idx + 1}</div>
                                        <span class="badge ${typeBadge}" style="font-size: 10px; padding: 2px 6px;">${typeLabel}</span>
                                    </div>
                                    <h3 style="font-size: 18px; font-weight: 500; color: var(--ink); line-height: 1.5; margin: 0;">${escapeHtml(q.questionText)}</h3>
                                </div>
                                <div style="padding: 8px 16px; border-radius: 12px; font-weight: 500; font-size: 12px; border: 1px solid ${isCorrect ? '#22c55e' : '#ef4444'}; color: ${isCorrect ? '#16a34a' : '#dc2626'}; background: ${isCorrect ? '#f0fdf4' : '#fef2f2'}; flex-shrink: 0; margin-left: 16px;">
                                    ${isCorrect ? 'CHÍNH XÁC ✓' : 'CHƯA ĐÚNG ✗'}
                                </div>
                            </div>
                            ${optionsHtml}
                        </div>`;
                }).join('');
                
                content.innerHTML = html;
            } catch (e) {
                showToast('Không thể tải chi tiết bài thi: ' + e.message, 'error');
                closeModal('reviewModal');
            }
        }

        async function loadCertificates() {
            const data = await apiFetch('/api/student/certificates');
            document.getElementById('certificatesList').innerHTML = data.length ? data.map(c => `
                <div class="course-card">
                    <h3>${escapeHtml(c.courseName || 'Chứng chỉ')}</h3>
                    <div class="meta-line">Mã chứng chỉ: ${escapeHtml(c.certCode || '--')}</div>
                    <div class="meta-line">Ngày cấp: ${fmtDate(c.issueDate)}</div>
                </div>`).join('') : renderEmpty('Bạn chưa có chứng chỉ nào.');
        }

        async function loadNotifications(silent) {
            const data = await apiFetch('/api/student/notifications');
            state.notifications = data.notifications || [];
            const unreadCount = data.unreadCount || 0;
            // Cập nhật badge thông báo trên topbar (giao diện mới)
            const topbarNotifBadge = document.getElementById('topbarNotifBadge');
            if (topbarNotifBadge) {
                topbarNotifBadge.textContent = unreadCount;
                topbarNotifBadge.style.display = unreadCount > 0 ? 'flex' : 'none';
            }
            // Cập nhật badge cũ nếu tồn tại
            const notifBadgeEl = document.getElementById('notifBadge');
            if (notifBadgeEl) notifBadgeEl.textContent = fmtNumber(unreadCount);
            const notifList = document.getElementById('notificationsList');
            if (notifList) {
                notifList.innerHTML = state.notifications.length ? state.notifications.map(n => `
                <div class="notif-card">
                    <h3>${escapeHtml(n.title || 'Thông báo')}</h3>
                    <div class="meta-line">${n.isRead ? 'Đã đọc' : 'Chưa đọc'}</div>
                    <div class="card-actions">${n.isRead ? '' : `<button class="btn btn-secondary btn-sm" type="button" onclick="markNotifRead(${n.id})">Đánh dấu đã đọc</button>`}</div>
                </div>`).join('') : renderEmpty('Bạn chưa có thông báo nào.');
            }
            if (!silent) showToast('Đã tải danh sách thông báo.', 'info', { duration: 1800 });
        }


        async function markNotifRead(id) {
            await apiFetch(`/api/student/notifications/${id}/read`, { method: 'POST' });
            await loadNotifications(true);
            await loadDashboard();
        }

        async function markAllNotifRead() {
            await apiFetch('/api/student/notifications/read-all', { method: 'POST' });
            showToast('Đã đánh dấu tất cả thông báo là đã đọc.');
            await loadNotifications(true);
            await loadDashboard();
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
            showToast('Cập nhật hồ sơ thành công.');
            await loadProfileSummary();
        }

        async function changePassword() {
            const oldPassword = document.getElementById('oldPassword').value;
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            if (newPassword !== confirmPassword) {
                showToast('Mật khẩu xác nhận không khớp.', 'warning');
                return;
            }
            await apiFetch('/api/student/change-password', { method: 'POST', body: JSON.stringify({ oldPassword, newPassword }) });
            document.getElementById('oldPassword').value = '';
            document.getElementById('newPassword').value = '';
            document.getElementById('confirmPassword').value = '';
            showToast('Đổi mật khẩu thành công.');
        }

        async function requestExtension(courseId, title) {
            const { value: reason } = await Swal.fire({
                title: 'Xin gia hạn khóa học',
                html: `Nhập lý do hợp lý xin gia hạn khóa học:<br/><strong>${title}</strong>`,
                input: 'textarea',
                inputPlaceholder: 'Lý do xin gia hạn...',
                showCancelButton: true,
                confirmButtonText: 'Gửi yêu cầu',
                cancelButtonText: 'Hủy',
                inputValidator: (value) => {
                    if (!value || !value.trim()) {
                        return 'Bạn phải nhập lý do!';
                    }
                }
            });
            
            if (reason) {
                try {
                    await apiFetch(`/api/student/courses/${courseId}/request-extension`, {
                        method: 'POST',
                        body: JSON.stringify({ reason: reason.trim() })
                    });
                    showToast('Đã gửi yêu cầu gia hạn đến Trưởng phòng thành công!', 'success');
                    await loadCourses();
                    await loadMyCourses();
                    await loadDashboard();
                } catch (e) {
                    showToast('Lỗi khi gửi yêu cầu: ' + e.message, 'danger');
                }
            }
        }

        document.addEventListener('DOMContentLoaded', () => {
            initializeTheme();
            initializeShell();
            initStudentDashboard();
        });
    
