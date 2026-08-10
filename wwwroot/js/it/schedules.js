/* IT Dashboard - schedules.js module */



async function loadSchedules() {
    try {
        const data = await apiFetch('/api/it/schedules');
        loadedSchedules = data.schedules || [];
        scheduleCourseOptions = data.courseOptions || [];
        const courseSelect = document.getElementById('scheduleCourseInput');
        if (courseSelect) {
            courseSelect.innerHTML = '<option value="">-- Chọn khóa học --</option>' + scheduleCourseOptions.map(c => `<option value="${c.courseId}">${c.title}</option>`).join('');
        }
        renderSchedules();
    } catch (e) {
        showToast(e.message || 'Lỗi tải lịch học', 'error');
    }
}

function filterSchedules() {
    renderSchedules();
}

function renderSchedules() {
    const search = (document.getElementById('scheduleSearchInput')?.value || '').toLowerCase();
    const statusFilter = document.getElementById('scheduleStatusFilter')?.value || '';
    const sessionFilter = document.getElementById('scheduleSessionFilter')?.value || '';

    let filtered = loadedSchedules.filter(s => {
        const matchSearch = !search || 
            (s.title || '').toLowerCase().includes(search) || 
            (s.courseTitle || '').toLowerCase().includes(search) || 
            (s.instructor || '').toLowerCase().includes(search);
        const matchStatus = !statusFilter || s.status === statusFilter;
        const matchSession = !sessionFilter || s.session === sessionFilter;
        return matchSearch && matchStatus && matchSession;
    });

    const now = new Date();
    const upcoming = filtered.filter(s => s.startTime && new Date(s.startTime) >= now);

    // Update Stats
    const statsEl = document.getElementById('scheduleStats');
    if (statsEl) {
        statsEl.innerHTML = `
            <div class="stat-card blue"><div class="stat-icon blue">🗓️</div><div class="stat-value">${loadedSchedules.length}</div><div class="stat-label">Tổng lịch học</div></div>
            <div class="stat-card cyan"><div class="stat-icon cyan">⌛</div><div class="stat-value">${loadedSchedules.filter(s => s.status === 'Sắp diễn ra').length}</div><div class="stat-label">Sắp diễn ra</div></div>
            <div class="stat-card green"><div class="stat-icon green">👥</div><div class="stat-value">${loadedSchedules.reduce((sum, s) => sum + (s.currentParticipants || 0), 0)}</div><div class="stat-label">Lượt đăng ký</div></div>
            <div class="stat-card orange"><div class="stat-icon orange">📍</div><div class="stat-value">${new Set(loadedSchedules.map(s => s.location || 'Chưa rõ')).size}</div><div class="stat-label">Địa điểm</div></div>
        `;
    }

    // Render Cards
    const cardsEl = document.getElementById('scheduleCards');
    if (cardsEl) {
        cardsEl.innerHTML = upcoming.slice(0, 8).map(s => `
            <div class="card" style="position:relative; overflow:hidden; border-radius:16px; border:none; box-shadow:0 10px 15px -3px rgba(0,0,0,0.1); background:#fff">
                <div style="position:absolute; top:0; right:0; width:120px; height:120px; background:linear-gradient(135deg, transparent 50%, rgba(59,130,246,0.05) 50%); border-radius:0 0 0 100%"></div>
                <div class="card-body" style="padding:20px; position:relative">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px">
                        <div style="font-weight:800; font-size:16px; color:#1e293b; line-height:1.2; flex:1">${s.title || s.courseTitle}</div>
                        <span class="badge ${s.session === 'Sáng' ? 'badge-info' : s.session === 'Chiều' ? 'badge-purple' : 'badge-dark'}" style="margin-left:8px">${s.session || '—'}</span>
                    </div>
                    <div style="font-size:13px; color:#64748b; margin-bottom:15px; display:flex; align-items:center; gap:6px">
                        <span style="display:inline-block; width:4px; height:4px; border-radius:50%; background:#cbd5e1"></span>
                        ${s.courseTitle || 'N/A'} • ${s.location || 'Chưa có địa điểm'}
                    </div>
                    <div style="background:#f8fafc; padding:12px; border-radius:10px; margin-bottom:15px">
                        <div style="font-size:12px; color:#475569; display:flex; align-items:center; gap:6px; margin-bottom:4px">
                            🕒 ${fmtDateTime(s.startTime)}
                        </div>
                        <div style="font-size:12px; color:#94a3b8">
                            ${s.shift || (s.session ? s.session + ' học' : '—')} • ${s.instructor || 'Chưa phân công'}
                        </div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center">
                        <span class="badge badge-green">${fmtNumber(s.currentParticipants || 0)}/${fmtNumber(s.maxParticipants || 0)} HV</span>
                        <div style="display:flex; gap:6px">
                            <button class="btn btn-secondary btn-sm" onclick="openScheduleModal(${s.eventId})" style="padding:4px 10px; font-size:12px">Sửa</button>
                            <button class="btn btn-danger btn-sm" onclick="deleteSchedule(${s.eventId})" style="padding:4px 10px; font-size:12px">Xóa</button>
                        </div>
                    </div>
                </div>
            </div>
        `).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🗓️</div><div class="empty-title">Chưa có lịch học phù hợp</div></div>';
    }

    // Render Table
    const tableEl = document.getElementById('scheduleTable');
    if (tableEl) {
        tableEl.innerHTML = filtered.map(s => `
            <tr>
                <td>
                    <div style="font-weight:700; color:#1e293b">${s.title || s.courseTitle}</div>
                    <div style="font-size:11px; color:#64748b; margin-top:2px">${s.notes || ''}</div>
                </td>
                <td style="font-size:13px">${s.courseTitle || 'N/A'}</td>
                <td>
                    <div style="font-size:13px; font-weight:600">${fmtDateTime(s.startTime)}</div>
                    <div style="font-size:11px; color:#64748b">${s.shift || '—'}</div>
                </td>
                <td style="font-size:13px">${s.location || '—'}</td>
                <td style="font-size:13px">${s.instructor || '<span style="color:#94a3b8">Chưa có</span>'}</td>
                <td style="font-size:13px">${s.departmentName || 'Hệ thống'}</td>
                <td>
                    <div style="display:flex; gap:6px">
                        <button class="btn btn-secondary btn-sm" onclick="openScheduleModal(${s.eventId})"><i class="ph ph-pencil-simple"></i></button>
                        <button class="btn btn-danger btn-sm" onclick="deleteSchedule(${s.eventId})"><i class="ph ph-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:30px">Không tìm thấy lịch học nào</td></tr>';
    }
}

function toDateTimeLocal(value) {
    if (!value) return '';
    const d = new Date(value);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
}

function openScheduleModal(id) {
    const item = loadedSchedules.find(s => s.eventId === id);
    document.getElementById('scheduleModalTitle').textContent = item ? 'Sửa lịch học' : 'Thêm lịch học';
    document.getElementById('scheduleId').value = item?.eventId || '';
    document.getElementById('scheduleTitleInput').value = item?.title || '';
    document.getElementById('scheduleCourseInput').value = item?.courseId || '';
    document.getElementById('scheduleInstructorInput').value = item?.instructor || '';
    document.getElementById('scheduleLocationInput').value = item?.location || '';
    document.getElementById('scheduleShiftInput').value = item?.shift || '';
    document.getElementById('scheduleStartInput').value = toDateTimeLocal(item?.startTime);
    document.getElementById('scheduleEndInput').value = toDateTimeLocal(item?.endTime);
    document.getElementById('scheduleAttendStartInput').value = toDateTimeLocal(item?.attendanceStartTime);
    document.getElementById('scheduleAttendEndInput').value = toDateTimeLocal(item?.attendanceEndTime);
    document.getElementById('scheduleDeptInput').value = item?.departmentId || '';
    document.getElementById('scheduleNotesInput').value = item?.notes || '';
    openModal('scheduleModal');
}

async function submitSchedule() {
    const id = document.getElementById('scheduleId').value;
    const body = {
        title: document.getElementById('scheduleTitleInput').value,
        courseId: parseInt(document.getElementById('scheduleCourseInput').value) || 0,
        instructor: document.getElementById('scheduleInstructorInput').value,
        location: document.getElementById('scheduleLocationInput').value,
        shift: document.getElementById('scheduleShiftInput').value,
        startTime: document.getElementById('scheduleStartInput').value || null,
        endTime: document.getElementById('scheduleEndInput').value || null,
        attendanceStartTime: document.getElementById('scheduleAttendStartInput').value || null,
        attendanceEndTime: document.getElementById('scheduleAttendEndInput').value || null,
        departmentId: parseInt(document.getElementById('scheduleDeptInput').value) || null,
        notes: document.getElementById('scheduleNotesInput').value
    };

    try {
        await apiFetch(id ? `/api/it/schedules/${id}` : '/api/it/schedules', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(body)
        });
        closeModal('scheduleModal');
        showToast(id ? 'Đã cập nhật lịch học.' : 'Đã tạo lịch học.', 'success');
        loadSchedules();
    } catch (e) {
        showToast(e.message || 'Lỗi lưu lịch học', 'error');
    }
}

async function deleteSchedule(id) {
    if (!confirm('Bạn có chắc muốn xóa lịch học này?')) return;
    try {
        await apiFetch(`/api/it/schedules/${id}`, { method: 'DELETE' });
        showToast('Đã xóa lịch học.', 'warning');
        loadSchedules();
    } catch (e) {
        showToast(e.message || 'Lỗi xóa lịch học', 'error');
    }
}

async function loadAttendanceEvents() {
    try {
        const [data, depts] = await Promise.all([
            apiFetch('/api/it/schedules'),
            apiFetch('/api/it/departments')
        ]);
        const schedulesList = Array.isArray(data) ? data : (data?.schedules || []);
        const select = document.getElementById('attendanceEventFilter');
        if (select) {
            if (schedulesList.length === 0) {
                select.innerHTML = '<option value="">-- Chưa có lịch học nào --</option>';
            } else {
                select.innerHTML = '<option value="">-- Chọn sự kiện --</option>' + schedulesList.map(s => `
                    <option value="${s.eventId}">${libraryEscape(s.title || s.courseTitle || 'Lịch học')} ${s.startTime ? '(' + fmtDateTime(s.startTime) + ')' : ''}</option>
                `).join('');
            }
        }
        const deptSelect = document.getElementById('attendanceDeptFilter');
        if (deptSelect) {
            deptSelect.innerHTML = '<option value="">Tất cả phòng ban</option>' + (depts || []).map(d => `
                <option value="${d.departmentId}">${libraryEscape(d.departmentName)}</option>
            `).join('');
        }
    } catch (e) {
        showToast('Lỗi tải dữ liệu: ' + e.message, 'error');
    }
}

async function loadAttendanceList() {
    const eventId = document.getElementById('attendanceEventFilter')?.value || 0;
    const departmentId = document.getElementById('attendanceDeptFilter')?.value || 0;
    const url = `/api/it/attendance?eventId=${eventId}&departmentId=${departmentId}`;
    try {
        const data = await apiFetch(url);
        const tbody = document.getElementById('attendanceTableBody');
        if (!tbody) return;
        tbody.innerHTML = data.map(log => `
            <tr>
                <td><strong>${libraryEscape(log.fullName)}</strong></td>
                <td>${libraryEscape(log.employeeCode || '--')}</td>
                <td>${libraryEscape(log.departmentName || '--')}</td>
                <td>${libraryEscape(log.eventName || '--')}</td>
                <td>${log.checkInTime ? fmtDateTime(log.checkInTime) : '<span style="color:#94a3b8">Chưa điểm danh</span>'}</td>
                <td>
                    <span class="badge ${log.status === 'Present' ? 'badge-success' : (log.status === 'Cancelled' ? 'badge-danger' : 'badge-gray')}">
                        ${log.status === 'Present' ? 'Có mặt' : (log.status === 'Cancelled' ? 'Đã hủy' : 'Vắng mặt')}
                    </span>
                    ${log.cancelReason ? `<div style="font-size:11px; color:#64748b">Lý do: ${libraryEscape(log.cancelReason)}</div>` : ''}
                </td>
            </tr>
        `).join('') || '<tr><td colspan="6" style="text-align:center; padding:20px; color:#94a3b8">Không có dữ liệu điểm danh nào.</td></tr>';
    } catch (e) {
        showToast(e.message, 'error');
    }
}
