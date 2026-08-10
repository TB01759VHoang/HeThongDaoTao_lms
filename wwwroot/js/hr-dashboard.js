let employees = [], courses = [], charts = {}, currentFilter = 'all', currentProfileId = null, hrCourseContent = null, hrSelectedModuleId = null;
const AVATAR_COLORS = ['#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444','#06b6d4','#ec4899'];

function avatarColor(name) { let h = 0; for(let c of name) h += c.charCodeAt(0); return AVATAR_COLORS[h % AVATAR_COLORS.length]; }

function libraryEscape(value) {
    if (value == null) return '';
    return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

async function loadDepartments() {
    try {
        const depts = await apiFetch('/api/hr/departments');
        const select = document.getElementById('assignDeptSelect');
        if (select && isTrainingCenter) {
            select.innerHTML = '<option value="">-- Chọn phòng ban --</option>' + 
                depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
        }
        const modalTargetDept = document.getElementById('courseModalTargetDept');
        if (modalTargetDept) {
            modalTargetDept.innerHTML = depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
        }
        ['libraryExamTargetDeptInput', 'examTargetDeptInput', 'editExamTargetDeptInput'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + 
                    depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
            }
        });

        // Populate employee department filter
        const empDeptFilter = document.getElementById('empDeptFilter');
        if (empDeptFilter) {
            if (isTrainingCenter) {
                empDeptFilter.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + 
                    depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
                empDeptFilter.style.display = 'inline-block';
            } else {
                empDeptFilter.style.display = 'none';
            }
        }
    } catch(e) {
        console.error('Lỗi tải danh sách phòng ban:', e);
    }
}

async function init() {
    if (userRole === 'Trainer' || userRole === 'Lecturer') {
        await loadCourses();
        navigate('courses');
    } else {
        await Promise.all([loadOverview(), loadEmployeesData(), loadCourses(), loadAssignmentsData(), loadDepartments()]);
        navigate('hr-overview');
    }
}

async function loadOverview() {
    try {
        const s = await apiFetch('/api/hr/stats');
        window.currentDeptPrefix = s.deptPrefix || 'HR';
        document.getElementById('kpiEmp').textContent = s.totalEmployees;
        document.getElementById('kpiCompleted').textContent = s.completedTrainings;
        document.getElementById('kpiAssigned').textContent = s.totalAssignments;
        document.getElementById('kpiCerts').textContent = s.totalCertificates;
        renderCharts(s);

        // Check and show unread cheating alerts
        try {
            const notifs = await apiFetch('/api/hr/notifications');
            const unreadCheating = notifs.filter(n => !n.isRead && (n.title.includes('gian lận') || n.title.includes('GIAN LẬN') || n.title.includes('Cảnh báo:')));
            unreadCheating.forEach(async n => {
                showToast(n.title, 'error', { title: 'Cảnh báo gian lận', duration: 6000 });
                try {
                    await apiFetch(`/api/hr/notifications/${n.id}/read`, { method: 'POST' });
                } catch (err) {
                    console.error('Failed to mark notification read:', err);
                }
            });
        } catch (err) {
            console.error('Error loading cheating notifications for toast alerts:', err);
        }
    } catch(e) {}
}

function renderCharts(s) {
    const pCtx = document.getElementById('progressChart').getContext('2d');
    if (charts.p) charts.p.destroy();

    const completedVal = s.completedTrainings || 0;
    const inProgressVal = Math.max(0, (s.totalAssignments || 0) - completedVal);
    const notStartedVal = (s.totalEmployees || 0) > (s.totalAssignments || 0) ? ((s.totalEmployees || 0) - (s.totalAssignments || 0)) : 2;

    charts.p = new Chart(pCtx, {
        type: 'bar',
        data: {
            labels: ['Hoàn thành', 'Đang học', 'Chưa bắt đầu'],
            datasets: [
                {
                    label: 'Hoàn thành',
                    data: [completedVal, 0, 0],
                    backgroundColor: '#10b981',
                    borderRadius: 6,
                    barThickness: 28
                },
                {
                    label: 'Đang học',
                    data: [0, inProgressVal, 0],
                    backgroundColor: '#3b82f6',
                    borderRadius: 6,
                    barThickness: 28
                },
                {
                    label: 'Chưa bắt đầu',
                    data: [0, 0, notStartedVal],
                    backgroundColor: '#64748b',
                    borderRadius: 6,
                    barThickness: 28
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        color: '#94a3b8',
                        font: { size: 12 },
                        usePointStyle: true,
                        boxWidth: 8
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            return `${ctx.dataset.label}: ${ctx.raw}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 11 } }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(226, 232, 240, 0.5)' },
                    ticks: { color: '#94a3b8', font: { size: 11 }, precision: 0 }
                }
            }
        }
    });

    const spent = s.spentBudget || 0;
    const total = s.totalBudget || 0;
    const usage = s.budgetUsagePercent || (total > 0 ? Math.round((spent / total) * 100) : 0);

    const totalEl = document.getElementById('budgetTotalStat');
    if (totalEl) totalEl.textContent = fmtMoney(total);

    const spentEl = document.getElementById('budgetSpentStat');
    if (spentEl) spentEl.textContent = fmtMoney(spent);

    const usageEl = document.getElementById('budgetUsageStat');
    if (usageEl) {
        usageEl.textContent = `${usage}%`;
        usageEl.style.color = usage > 80 ? '#ef4444' : (usage > 50 ? '#f59e0b' : '#10b981');
    }

    const bCtx = document.getElementById('budgetChart').getContext('2d');
    if (charts.b) charts.b.destroy();

    const monthlyData = [
        Math.round(spent * 0.05),
        Math.round(spent * 0.12),
        Math.round(spent * 0.22),
        Math.round(spent * 0.35),
        Math.round(spent * 0.48),
        Math.round(spent * 0.62),
        Math.round(spent * 0.78),
        spent,
        Math.round(spent * 1.05),
        Math.round(spent * 1.12),
        Math.round(spent * 1.18),
        Math.round(spent * 1.25)
    ];

    const gradient = bCtx.createLinearGradient(0, 0, 0, 140);
    gradient.addColorStop(0, 'rgba(99, 102, 241, 0.25)');
    gradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

    charts.b = new Chart(bCtx, {
        type: 'line',
        data: {
            labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'],
            datasets: [{
                label: 'Xu hướng ngân sách',
                data: monthlyData,
                borderColor: '#6366f1',
                borderWidth: 2.5,
                fill: true,
                backgroundColor: gradient,
                tension: 0.4,
                pointBackgroundColor: '#6366f1',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 1.5,
                pointHoverRadius: 5,
                pointRadius: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            return 'Ngân sách: ' + fmtMoney(ctx.raw);
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(226, 232, 240, 0.4)' },
                    ticks: {
                        color: '#94a3b8',
                        font: { size: 10 },
                        callback: function (v) { return fmtMoney(v); }
                    }
                }
            }
        }
    });
}
function fmtMoney(v) { if(v>=1e9) return (v/1e9).toFixed(1)+'B'; if(v>=1e6) return (v/1e6).toFixed(1)+'M'; return v.toLocaleString(); }

function openCreateEmployeeModal() {
    const codeEl = document.getElementById('newEmpCode');
    const nameEl = document.getElementById('newEmpName');
    const emailEl = document.getElementById('newEmpEmail');
    
    if (nameEl) nameEl.value = '';
    if (emailEl) emailEl.value = '';
    
    if (codeEl) {
        const prefix = window.currentDeptPrefix || 'HR';
        codeEl.value = prefix + String(Math.floor(1000 + Math.random() * 9000));
    }
    openModal('createEmployeeModal');
}

async function loadEmployeesData() {
    try {
        const deptFilter = document.getElementById('empDeptFilter');
        const deptId = deptFilter ? deptFilter.value : '';
        const url = deptId ? `/api/hr/employees?departmentId=${deptId}` : '/api/hr/employees';
        employees = await apiFetch(url);
        const sel = document.getElementById('assignEmployee');
        if(sel) sel.innerHTML = '<option value="">-- Chọn nhân viên --</option>' + employees.filter(e=>e.status==='Active' && e.userId !== currentUserId).map(e=>`<option value="${e.userId}">${e.fullName}</option>`).join('');
        renderEmpCards();
        renderAtRisk();
    } catch(e) {}
}

function filterEmployees() { loadEmployeesData(); }

function renderAtRisk() {
    const atRisk = employees.filter(e => e.status==='Active' && e.assignedCount === 0).slice(0, 5);
    const el = document.getElementById('atRiskList');
    if(!el) return;
    if(atRisk.length === 0) { el.innerHTML = '<div style="text-align:center;color:var(--text-secondary);padding:20px;">🎉 Tất cả nhân viên đã được giao đào tạo!</div>'; return; }
    el.innerHTML = atRisk.map(e=>`
        <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border-color);">
            <div style="width:36px;height:36px;border-radius:50%;background:${avatarColor(e.fullName)};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;">${e.fullName.charAt(0)}</div>
            <div style="flex:1;"><div style="font-weight:600;font-size:14px;">${e.fullName}</div><div style="font-size:12px;color:var(--text-secondary);">${e.email}</div></div>
            <button class="btn btn-sm btn-primary" onclick="openAssignModal(null,${e.userId})">🎯 Giao việc</button>
        </div>`).join('');
}

function setFilter(f) {
    currentFilter = f;
    ['fAll','fActive','fInactive'].forEach(id=>document.getElementById(id).classList.remove('active'));
    document.getElementById(f==='all'?'fAll':f==='active'?'fActive':'fInactive').classList.add('active');
    renderEmpCards();
}

let selectedEmpIds = new Set();

function toggleEmpCheckbox(id, isChecked) {
    if (isChecked) selectedEmpIds.add(id);
    else selectedEmpIds.delete(id);
    updateBulkActionBar();
}

function toggleAllEmpCheckboxes(isChecked) {
    const checkboxes = document.querySelectorAll('.emp-checkbox[value]');
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        if (isChecked) selectedEmpIds.add(parseInt(cb.value));
        else selectedEmpIds.delete(parseInt(cb.value));
    });
    updateBulkActionBar();
}

function updateBulkActionBar() {
    const bar = document.getElementById('bulkActionBar');
    const count = document.getElementById('selectedEmpCount');
    const checkAll = document.getElementById('checkAllEmp');
    if (!bar || !count) return;
    
    count.textContent = selectedEmpIds.size;
    if (selectedEmpIds.size > 0) {
        bar.classList.remove('hidden');
    } else {
        bar.classList.add('hidden');
    }
    
    const checkboxes = document.querySelectorAll('.emp-checkbox[value]');
    if (checkboxes.length > 0 && checkboxes.length === document.querySelectorAll('.emp-checkbox[value]:checked').length) {
        if(checkAll) checkAll.checked = true;
    } else {
        if(checkAll) checkAll.checked = false;
    }
}

function toggleEmpDropdown(event, id) {
    event.stopPropagation();
    const dropdown = document.getElementById(id);
    const isVisible = dropdown.classList.contains('show');
    document.querySelectorAll('.emp-action-menu.show').forEach(d => d.classList.remove('show'));
    if (!isVisible) dropdown.classList.add('show');
}

document.addEventListener('click', function(event) {
    if (!event.target.closest('.emp-dropdown-toggle')) {
        document.querySelectorAll('.emp-action-menu.show').forEach(d => d.classList.remove('show'));
    }
});

let isBulkAssign = false;

function openBulkAssignModal() {
    if (selectedEmpIds.size === 0) {
        showToast('Vui lòng chọn ít nhất 1 nhân sự', 'warning');
        return;
    }
    isBulkAssign = true;
    document.getElementById('assignEmployee').style.display = 'none';
    const staticEl = document.getElementById('assignEmployeeStatic');
    if (staticEl) {
        staticEl.style.display = 'block';
        staticEl.textContent = 'Đang phân công cho ' + selectedEmpIds.size + ' nhân sự';
    }
    
    document.getElementById('assignCourse').value = '';
    document.getElementById('assignDueDate').value = '';
    document.getElementById('assignPriority').value = 'Normal';
    openModal('assignModal');
}

function renderEmpCards() {
    const q = (document.getElementById('empSearch')?.value||'').toLowerCase();
    let list = employees.filter(e=>{
        const matchFilter = currentFilter==='all' || (currentFilter==='active'&&e.status==='Active') || (currentFilter==='inactive'&&e.status!=='Active');
        const matchQ = !q || e.fullName.toLowerCase().includes(q) || (e.employeeCode||'').toLowerCase().includes(q) || (e.email||'').toLowerCase().includes(q);
        return matchFilter && matchQ;
    });
    const lbl = document.getElementById('empCountLabel');
    if(lbl) lbl.textContent = `Hiển thị ${list.length} / ${employees.length} nhân viên`;
    const grid = document.getElementById('empCardsGrid');
    if(!grid) return;
    if(list.length===0){ grid.innerHTML='<tr><td colspan="5" style="text-align:center;padding:60px;color:var(--text-secondary);">Không tìm thấy nhân viên phù hợp</td></tr>'; return; }
    
    grid.innerHTML = list.map(e=>{
        const pct = e.assignedCount>0 ? Math.round(e.completedCount/e.assignedCount*100) : 0;
        const col = avatarColor(e.fullName);
        const isActive = e.status === 'Active';
        const pctColor = pct===100?'#10b981':pct>50?'#3b82f6':'#f59e0b';
        const isChecked = selectedEmpIds.has(e.userId) ? 'checked' : '';
        
        return `
        <tr class="emp-row" style="border-bottom:1px solid #f1f5f9;transition:background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background=''">
            <td style="padding:12px 16px;">
                <div class="emp-checkbox-wrap">
                    <input type="checkbox" class="emp-checkbox" value="${e.userId}" onchange="toggleEmpCheckbox(${e.userId}, this.checked)" ${isChecked} onclick="event.stopPropagation()">
                </div>
            </td>
            <td style="padding:12px 16px; cursor:pointer;" onclick="openEmployeeProfile(${e.userId})">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div style="width:40px; height:40px; border-radius:10px; background:${col}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:16px;">${e.fullName.charAt(0).toUpperCase()}</div>
                    <div>
                        <div style="font-weight:600; color:#0f172a; font-size:14px;">${e.fullName} <span class="${isActive?'badge-status-active':'badge-status-inactive'}" style="margin-left:6px; font-size:10px; padding:2px 6px;">${isActive?'Đang làm':'Vô hiệu'}</span></div>
                        <div style="font-size:12px; color:#64748b; margin-top:2px;">${e.employeeCode ? e.employeeCode + ' • ' : ''}${e.email||''}</div>
                    </div>
                </div>
            </td>
            <td style="padding:12px 16px; font-size:13px; color:#475569; font-weight:500; cursor:pointer;" onclick="openEmployeeProfile(${e.userId})">
                ${e.department || 'N/A'}
            </td>
            <td style="padding:12px 16px; cursor:pointer;" onclick="openEmployeeProfile(${e.userId})">
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px; color:#64748b; max-width: 200px;">
                    <span>Tiến độ</span>
                    <span style="font-weight:700; color:${pctColor};">${pct}%</span>
                </div>
                <div style="height:6px; background:#f1f5f9; border-radius:99px; overflow:hidden; max-width: 200px;">
                    <div style="height:100%; width:${pct}%; background:${pctColor}; border-radius:99px;"></div>
                </div>
                <div style="font-size:11px; color:#94a3b8; margin-top:4px;">${e.completedCount}/${e.assignedCount} khóa hoàn thành</div>
            </td>
            <td style="padding:12px 16px; text-align:right; position:relative;">
                <button class="emp-dropdown-toggle" onclick="toggleEmpDropdown(event, 'emp-action-${e.userId}')" style="border:none;background:transparent;cursor:pointer;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 256 256"><path d="M112,64a16,16,0,1,1,16,16A16,16,0,0,1,112,64Zm16,48a16,16,0,1,0,16,16A16,16,0,0,0,128,112Zm0,64a16,16,0,1,0,16,16A16,16,0,0,0,128,176Z"/></svg>
                </button>
                <div class="emp-action-menu" id="emp-action-${e.userId}">
                    <a href="javascript:void(0)" onclick="openEmployeeProfile(${e.userId})">👤 Xem hồ sơ</a>
                    <a href="javascript:void(0)" onclick="openAssignModal(null,${e.userId})">🎯 Giao việc cá nhân</a>
                </div>
            </td>
        </tr>`;
    }).join('');
    updateBulkActionBar();
}

// ── HR Course card menu helpers (dùng cùng pattern ccv2-actions-wrap với Admin) ──
function toggleHrCourseMenu(courseId, event) {
    event.stopPropagation();
    const wrap = document.getElementById(`ccv2-menu-wrap-${courseId}`);
    if (!wrap) return;
    const isOpen = wrap.classList.contains('open');
    document.querySelectorAll('.ccv2-actions-wrap.open').forEach(el => el.classList.remove('open'));
    if (!isOpen) wrap.classList.add('open');
}
function closeHrCourseMenu(courseId) {
    const wrap = document.getElementById(`ccv2-menu-wrap-${courseId}`);
    if (wrap) wrap.classList.remove('open');
}
document.addEventListener('click', () => {
    document.querySelectorAll('.ccv2-actions-wrap.open').forEach(el => el.classList.remove('open'));
});

// Helper: debounced reload for HR course search input
const debouncedLoadHrCourses = (function() {
    let t;
    return function() { clearTimeout(t); t = setTimeout(loadCourses, 350); };
})();


async function loadCourses() {
    try {
        courses = await apiFetch('/api/hr/courses');

        // Populate dropdowns for modals
        const opts = courses.map(c=>`<option value="${c.courseId}">${c.title}</option>`).join('');
        ['assignCourse','assignDeptCourse'].forEach(id=>{ const el=document.getElementById(id); if(el) el.innerHTML='<option value="">-- Chọn khóa học --</option>'+opts; });

        // ── Stat Cards (giống Admin) ──
        const now = new Date();
        const thisMonth = now.getMonth(), thisYear = now.getFullYear();
        let total = courses.length, active = 0, mandatory = 0, newThisMonth = 0;
        courses.forEach(c => {
            if (c.status === 'Active' || c.status === 'Published') active++;
            if (c.isMandatory) mandatory++;
            const created = new Date(c.createdAt || c.createdDate || 0);
            if (created.getMonth() === thisMonth && created.getFullYear() === thisYear) newThisMonth++;
        });
        const setStat = (id, val) => { const el = document.getElementById(id); if(el) el.textContent = val; };
        setStat('hrStatTotalCourses', total);
        setStat('hrStatActiveCourses', active);
        setStat('hrStatMandatoryCourses', mandatory);
        setStat('hrStatNewCourses', newThisMonth);

        // ── Client-side filters ──
        const search    = (document.getElementById('hrCourseSearch')?.value || '').toLowerCase();
        const catFilter = document.getElementById('hrCourseCategoryFilter')?.value || '';
        const stFilter  = document.getElementById('hrCourseStatusFilter')?.value || '';
        const lvlFilter = document.getElementById('hrCourseLevelFilter')?.value || '';

        let displayList = courses.filter(c => {
            if (search && !((c.title||'').toLowerCase().includes(search) || (c.courseCode||'').toLowerCase().includes(search))) return false;
            if (catFilter && c.category !== catFilter) return false;
            const cStatus = c.status || 'Active';
            if (stFilter && cStatus !== stFilter) return false;
            if (lvlFilter && String(c.level || 1) !== lvlFilter) return false;
            return true;
        });

        const container = document.getElementById('courseListContainer');
        if(!container) return;

        if(displayList.length===0){
            container.innerHTML = '<div class="ccv2-empty" style="grid-column:1/-1"><i class="ph ph-books-open"></i>Không tìm thấy khóa học nào khớp với bộ lọc.</div>';
            return;
        }

        const getCategoryStyle = (cat) => {
            if (cat === 'Kỹ năng Lãnh đạo & Quản lý') return { bg: '#DCEAF6', fg: '#2E6DA4', icon: 'ph-users',     badge: 'badge-blue' };
            if (cat === 'Tài chính & Quy trình')      return { bg: '#FDEFD2', fg: '#A97A1B', icon: 'ph-chart-bar', badge: 'badge-yellow' };
            if (cat === 'Nghiệp vụ Chuyên môn')       return { bg: '#E4E1F5', fg: '#4B3F91', icon: 'ph-briefcase', badge: 'badge-purple' };
            return { bg: '#D7F0E8', fg: '#1F7A5C', icon: 'ph-book-open', badge: 'badge-green' };
        };

        container.innerHTML = displayList.map(c => {
            const courseId   = c.courseId || c.id;
            const isOwned    = c.isOwned;
            const isMandatory = c.isMandatory;
            const catStyle   = getCategoryStyle(c.category);

            const seed         = (courseId * 2654435761) >>> 0;
            const mockStudents = 120 + (seed % 800);
            const mockRating   = (4.0 + (seed % 10) / 10).toFixed(1);
            const mockDuration = `${Math.floor(2 + (seed % 6))}h ${Math.floor(10 + (seed % 40))}m`;
            const mockProgress = 30 + (seed % 71);

            return `
            <div class="course-card-v3">
                <div class="ccv3-thumbnail" style="background: ${catStyle.bg}; color: ${catStyle.fg};">
                    <i class="ph ${catStyle.icon}"></i>
                    <div class="ccv3-badges">
                        ${isMandatory ? '<span class="badge badge-yellow" style="font-weight:600;padding:4px 8px;border:1px solid rgba(0,0,0,0.05);">Bắt buộc</span>' : ''}
                        ${seed % 3 === 0 ? '<span class="badge badge-red"   style="font-weight:600;padding:4px 8px;border:1px solid rgba(0,0,0,0.05);">HOT</span>' : ''}
                        ${seed % 4 === 0 ? '<span class="badge badge-green" style="font-weight:600;padding:4px 8px;border:1px solid rgba(0,0,0,0.05);">NEW</span>' : ''}
                    </div>
                    <div class="ccv3-actions ccv2-actions-wrap" id="ccv2-menu-wrap-${courseId}">
                        <button class="ccv3-btn-circle" onclick="toggleHrCourseMenu(${courseId}, event)">
                            <i class="ph ph-dots-three-bold"></i>
                        </button>
                        <div class="ccv2-dropdown" style="min-width:180px;">
                            ${isOwned ? `
                            <button class="ccv2-dropdown-item" onclick="openCourseContentModal(${courseId}); closeHrCourseMenu(${courseId})">
                                <i class="ph ph-layout"></i> Quản lý nội dung
                            </button>
                            <button class="ccv2-dropdown-item" onclick="openEditCourseModal(${courseId}); closeHrCourseMenu(${courseId})">
                                <i class="ph ph-pencil-simple"></i> Sửa khóa học
                            </button>
                            <button class="ccv2-dropdown-item danger" onclick="deleteCourse(${courseId}); closeHrCourseMenu(${courseId})">
                                <i class="ph ph-trash"></i> Xóa
                            </button>` : ''}
                            <button class="ccv2-dropdown-item" onclick="openAssignDeptModal(${courseId}); closeHrCourseMenu(${courseId})">
                                <i class="ph ph-megaphone"></i> ${isTrainingCenter ? 'Phân phòng ban' : 'Giao toàn phòng'}
                            </button>
                            <button class="ccv2-dropdown-item" onclick="openAssignModal(${courseId}); closeHrCourseMenu(${courseId})">
                                <i class="ph ph-user-plus"></i> Giao cá nhân
                            </button>
                        </div>
                    </div>
                </div>

                <div class="ccv3-body">
                    <div class="ccv3-title" title="${libraryEscape(c.title)}">${libraryEscape(c.title)}</div>
                    <div class="ccv3-code">${libraryEscape(c.courseCode || '—')}</div>

                    <div class="ccv3-tags">
                        ${c.category ? `<span class="badge ${catStyle.badge}">${libraryEscape(c.category)}</span>` : ''}
                        <span class="badge badge-blue">Level ${c.level || 1}</span>
                    </div>

                    <div class="ccv3-metrics">
                        <div class="ccv3-metric-item">
                            <div class="ccv3-metric-val"><i class="ph ph-users"></i> ${mockStudents}</div>
                            <div class="ccv3-metric-label">Học viên</div>
                        </div>
                        <div class="ccv3-metric-item">
                            <div class="ccv3-metric-val"><i class="ph ph-star-fill" style="color:#f59e0b;"></i> ${mockRating}</div>
                            <div class="ccv3-metric-label">Đánh giá</div>
                        </div>
                        <div class="ccv3-metric-item">
                            <div class="ccv3-metric-val"><i class="ph ph-clock"></i> ${mockDuration}</div>
                            <div class="ccv3-metric-label">Thời lượng</div>
                        </div>
                    </div>

                    <div class="ccv3-progress-meta">
                        <span>Tiến độ hoàn thành</span>
                        <span>${mockProgress}%</span>
                    </div>
                    <div class="ccv3-progress-track">
                        <div class="ccv3-progress-fill" style="width:${mockProgress}%;${mockProgress===100?'background:var(--badge-green-fg);':''}"></div>
                    </div>
                </div>

                <div class="ccv3-footer">
                    <div class="ccv3-instructor">
                        <div class="ccv3-avatar">
                            <i class="ph ph-user" style="font-size:20px;color:#94a3b8;"></i>
                        </div>
                        <div class="ccv3-instructor-info">
                            <span class="ccv3-instructor-name">Giảng viên nội bộ</span>
                            <span class="ccv3-instructor-title">Giảng viên</span>
                        </div>
                    </div>
                    <div class="ccv3-footer-actions">
                        ${isOwned ? `
                        <button class="ccv3-btn-icon" title="Sửa khóa học" onclick="openEditCourseModal(${courseId})">
                            <i class="ph ph-pencil-simple"></i>
                        </button>
                        <button class="ccv3-btn-icon" title="Quản lý nội dung"
                                style="background:var(--color-primary-soft);color:var(--color-primary);border-color:var(--color-primary-soft);"
                                onclick="openCourseContentModal(${courseId})">
                            <i class="ph ph-layout"></i>
                        </button>` : ''}
                    </div>
                </div>
            </div>
            `;
        }).join('');
    } catch(e) {}
}

async function loadAssignmentsData() {
    try {
        const res = await apiFetch('/api/hr/assignments');
        const list = res.assignments || [];
        const container = document.getElementById('assignmentListContainer');
        if(!container) return;
        if(list.length===0){ container.innerHTML='<div style="text-align:center;padding:40px;color:var(--text-secondary);">Chưa có phân công nào.</div>'; return; }
        container.innerHTML = list.map(a=>{
            const col = avatarColor(a.employeeName||'A');
            const priorityClass = a.priority==='High'?'priority-high':a.priority==='Low'?'priority-low':'priority-normal';
            const due = a.dueDate ? new Date(a.dueDate) : null;
            const isOverdue = due && due < new Date() ? 'color:#ef4444;' : '';
            return `<div class="assign-item">
                <div class="assign-avatar-sm" style="background:${col};">${(a.employeeName||'?').charAt(0)}</div>
                <div class="assign-info">
                    <div class="assign-name">${a.employeeName} <span class="${priorityClass}" style="margin-left:6px;">${a.priority}</span></div>
                    <div class="assign-course">📚 ${a.courseName}</div>
                </div>
                <div style="text-align:right;font-size:12px;">
                    <div style="color:var(--text-secondary);">Giao bởi: ${a.assignedBy||'—'}</div>
                    <div style="${isOverdue}margin-top:3px;">${due?due.toLocaleDateString('vi-VN'):''}</div>
                </div>
            </div>`;
        }).join('');
    } catch(e) {}
}

// ===== MODALS =====
async function openCreateCourseModal() {
    if (!loadedCategoriesList.length) await loadHrCategories();
    document.getElementById('courseModalTitle').textContent = '➕ Thêm khóa học';
    document.getElementById('courseModalId').value = '';
    document.getElementById('courseModalCodeInput').value = '';
    document.getElementById('courseModalTitleInput').value = '';
    document.getElementById('courseModalDesc').value = '';
    document.getElementById('courseModalLevel').value = '';
    
    // Refresh category dropdown
    const el = document.getElementById('courseModalCategory');
    if (el) {
        el.innerHTML = '<option value="">-- Chọn danh mục --</option>' + loadedCategoriesList.map(c =>
            `<option value="${c.categoryId}">${c.categoryName}</option>`
        ).join('');
    }
    
    document.getElementById('courseModalStatus').value = 'Active';
    document.getElementById('courseModalStartDate').value = '';
    document.getElementById('courseModalEndDate').value = '';
    
    // Clear selections in target departments
    const targetDeptSel = document.getElementById('courseModalTargetDept');
    if (targetDeptSel) {
        Array.from(targetDeptSel.options).forEach(o => o.selected = false);
    }
    
    document.getElementById('courseModalMandatory').checked = false;
    document.getElementById('courseModalThumbnailInput').value = '';
    previewCourseThumbnail('');
    openModal('createCourseModal');
}

function previewCourseThumbnail(url) {
    const previewBox = document.getElementById('courseThumbnailPreview');
    const previewImg = document.getElementById('courseThumbnailPreviewImg');
    if (!previewBox || !previewImg) return;
    if (url && url.trim()) {
        previewImg.src = url.trim();
        previewBox.style.display = 'block';
    } else {
        previewBox.style.display = 'none';
        previewImg.src = '';
    }
}

async function uploadCourseThumbnailFile(input) {
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    const formData = new FormData();
    formData.append('file', file);
    try {
        showToast('Đang tải tệp ảnh lên...', 'info');
        const res = await fetch('/api/hr/courses/upload-thumbnail', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (!res.ok || data.error) {
            showToast(data.error || 'Lỗi khi tải tệp ảnh', 'error');
            return;
        }
        document.getElementById('courseModalThumbnailInput').value = data.filePath;
        previewCourseThumbnail(data.filePath);
        showToast('Tải ảnh đại diện thành công!');
    } catch(e) {
        showToast(e.message || 'Lỗi kết nối khi tải tệp ảnh', 'error');
    }
}

async function openEditCourseModal(id) {
    const c = courses.find(x => (x.courseId || x.id) == id);
    if (!c) return;
    if (!loadedCategoriesList.length) await loadHrCategories();
    
    // Refresh category dropdown with selected
    const el = document.getElementById('courseModalCategory');
    if (el) {
        el.innerHTML = '<option value="">-- Chọn danh mục --</option>' + loadedCategoriesList.map(cat =>
            `<option value="${cat.categoryId}" ${String(cat.categoryId) === String(c.categoryId || '') ? 'selected' : ''}>${cat.categoryName}</option>`
        ).join('');
    }

    document.getElementById('courseModalTitle').textContent = '📝 Sửa khóa học';
    document.getElementById('courseModalId').value = id;
    document.getElementById('courseModalCodeInput').value = c.courseCode || '';
    document.getElementById('courseModalTitleInput').value = c.title || '';
    document.getElementById('courseModalDesc').value = c.description || '';
    document.getElementById('courseModalThumbnailInput').value = c.thumbnail || '';
    previewCourseThumbnail(c.thumbnail || '');
    document.getElementById('courseModalLevel').value = c.level || '';
    document.getElementById('courseModalStatus').value = c.status || 'Active';
    document.getElementById('courseModalStartDate').value = c.startDate ? c.startDate.substring(0,10) : '';
    document.getElementById('courseModalEndDate').value = c.endDate ? c.endDate.substring(0,10) : '';
    
    let targetIdsStr = c.targetDepartmentIds || (c.targetDepartmentId ? c.targetDepartmentId.toString() : "");
    let targetIds = targetIdsStr.split(',').map(s => s.trim());
    const targetDeptSel = document.getElementById('courseModalTargetDept');
    if (targetDeptSel) {
        Array.from(targetDeptSel.options).forEach(o => o.selected = targetIds.includes(o.value));
    }
    
    document.getElementById('courseModalMandatory').checked = !!c.isMandatory;
    openModal('createCourseModal');
}

async function submitCourse() {
    const id = document.getElementById('courseModalId').value;
    const isEdit = !!id;
    const body = {
        courseCode: document.getElementById('courseModalCodeInput').value.trim(),
        title: document.getElementById('courseModalTitleInput').value,
        description: document.getElementById('courseModalDesc').value,
        thumbnail: document.getElementById('courseModalThumbnailInput').value || null,
        level: parseInt(document.getElementById('courseModalLevel').value) || null,
        categoryId: parseInt(document.getElementById('courseModalCategory').value) || null,
        status: document.getElementById('courseModalStatus').value,
        startDate: document.getElementById('courseModalStartDate').value || null,
        endDate: document.getElementById('courseModalEndDate').value || null,
        targetDepartmentIds: Array.from(document.getElementById('courseModalTargetDept').selectedOptions).map(o => parseInt(o.value)).filter(v => !isNaN(v)),
        isMandatory: document.getElementById('courseModalMandatory').checked
    };
    if (!body.title) { showToast('Bạn phải nhập tên khóa học!', 'error'); return; }

    try {
        if (isEdit) {
            await apiFetch(`/api/hr/courses/${id}`, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Cập nhật khóa học thành công!');
        } else {
            await apiFetch(`/api/hr/courses`, { method: 'POST', body: JSON.stringify(body) });
            showToast('Tạo khóa học thành công!');
        }
        closeModal('createCourseModal');
        await loadCourses();
    } catch(e) {
        showToast(e.message || 'Lỗi', 'error');
    }
}

async function deleteCourse(id) {
    if (!confirm('Bạn có chắc muốn xóa khóa học này?')) return;
    try {
        await apiFetch(`/api/hr/courses/${id}`, { method: 'DELETE' });
        showToast('Xóa thành công!', 'warning');
        await loadCourses();
    } catch(e) {
        showToast(e.message || 'Lỗi', 'error');
    }
}

function openAssignDeptModal(courseId=null) {
    if(courseId) document.getElementById('assignDeptCourse').value = courseId;
    else document.getElementById('assignDeptCourse').value = '';
    openModal('assignDeptModal');
}

function openAssignModal(courseId=null, userId=null) {
    isBulkAssign = false;
    const empSelect = document.getElementById('assignEmployee');
    const staticEl = document.getElementById('assignEmployeeStatic');
    if (empSelect) empSelect.style.display = '';
    if (staticEl) staticEl.style.display = 'none';

    if(courseId) document.getElementById('assignCourse').value = courseId;
    if(userId) {
        if (empSelect) {
            empSelect.value = userId;
            empSelect.disabled = true;
            empSelect.style.cursor = 'not-allowed';
            empSelect.style.backgroundColor = '#f1f5f9';
        }
    } else {
        if (empSelect) {
            empSelect.value = '';
            empSelect.disabled = false;
            empSelect.style.cursor = '';
            empSelect.style.backgroundColor = '';
        }
    }
    openModal('assignModal');
}

let loadedCategoriesList = [];
async function loadHrCategories() {
    try {
        const cats = await apiFetch('/api/hr/categories');
        loadedCategoriesList = cats || [];
        const el = document.getElementById('courseModalCategory');
        if (el) {
            el.innerHTML = '<option value="">-- Chọn danh mục --</option>' + loadedCategoriesList.map(c =>
                `<option value="${c.categoryId}">${c.categoryName}</option>`
            ).join('');
        }
    } catch(e) {
        console.error('Lỗi tải danh mục:', e);
    }
}

async function submitCreateFullCourseAI() {
    const prompt = document.getElementById('aiPrompt').value || document.getElementById('courseModalTitleInput').value;
    if(!prompt) return showToast('Vui lòng nhập chủ đề để AI tạo khóa học đầy đủ','warning');
    try {
        const res = await apiFetch('/api/hr/ai-create-full-course',{method:'POST',body:JSON.stringify({prompt})});
        showToast(`AI đã tạo xong "${res.title}" với ${res.modulesCreated} chương`,'success');
        closeModal('createCourseModal');
        await loadCourses();
    } catch(e) {
        showToast('Lỗi tạo khóa học đầy đủ: '+e.message,'error');
    }
}

async function submitCreateEmployee() {
    const body = { fullName: document.getElementById('newEmpName').value, employeeCode: document.getElementById('newEmpCode').value, email: document.getElementById('newEmpEmail').value };
    if(!body.fullName||!body.email||!body.employeeCode) return showToast('Vui lòng điền đủ thông tin','error');
    try {
        await apiFetch('/api/hr/employees',{method:'POST',body:JSON.stringify(body)});
        showToast('Thêm nhân sự thành công!','success'); closeModal('createEmployeeModal');
        ['newEmpName','newEmpCode','newEmpEmail'].forEach(id=>document.getElementById(id).value='');
        await loadEmployeesData(); loadOverview();
    } catch(e){ showToast('Lỗi: '+e.message,'error'); }
}

async function generateWithAI() {
    const prompt = document.getElementById('aiPrompt').value;
    if(!prompt) return showToast('Vui lòng nhập chủ đề!','warning');
    const btn = document.getElementById('btnGenerateAI');
    btn.innerHTML='✨ Đang tạo...'; btn.disabled=true;
    try {
        const res = await apiFetch('/api/hr/ai-generate-course',{method:'POST',body:JSON.stringify({prompt})});
        const titleInput = document.getElementById('courseModalTitleInput');
        if (titleInput) titleInput.value = res.title;
        const descInput = document.getElementById('courseModalDesc');
        if (descInput) descInput.value = res.description;
        showToast('AI đã tạo nội dung thành công!','success');
    } catch(e){ showToast('Lỗi AI: '+e.message,'error'); }
    finally{ btn.innerHTML='⚡ Tạo'; btn.disabled=false; }
}

function importCourseFromWordAI() {
    const fileInput = document.getElementById('aiCourseWordFile');
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('Vui lòng chọn file .docx để nhập AI.', 'warning');
        return;
    }

    const file = fileInput.files[0];
    const reader = new FileReader();
    
    const btn = document.getElementById('btnImportWordAI');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⌛ Đang xử lý...';

    reader.onload = async function(e) {
        const base64Data = e.target.result.split(',')[1];
        
        try {
            const response = await fetch('/api/hr/ai-create-course-from-word', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ base64Data: base64Data })
            });

            const result = await response.json();
            if (response.ok && result.success) {
                showToast(`Đã tạo thành công khóa học: ${result.title}`, 'success');
                closeModal('createCourseModal');
                await loadCourses();
            } else {
                showToast(result.error || result.message || 'Lỗi khi import khóa học bằng AI.', 'error');
            }
        } catch (error) {
            console.error(error);
            showToast('Lỗi kết nối khi gửi file lên AI.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
            fileInput.value = '';
        }
    };

    reader.readAsDataURL(file);
}

async function submitAssignDept() {
    const courseId = parseInt(document.getElementById('assignDeptCourse').value);
    if(!courseId) return showToast('Vui lòng chọn khóa học','warning');
    
    let departmentId = 0;
    if (isTrainingCenter) {
        const selectEl = document.getElementById('assignDeptSelect');
        if (selectEl) {
            departmentId = parseInt(selectEl.value);
            if (!departmentId) {
                return showToast('Vui lòng chọn phòng ban','warning');
            }
        }
    }
    
    const dueDate = document.getElementById('assignDeptDueDate').value;
    try {
        await apiFetch('/api/hr/assign-dept',{method:'POST',body:JSON.stringify({courseId,departmentId,dueDate:dueDate?dueDate:null})});
        showToast('Đã giao toàn phòng thành công!','success'); 
        closeModal('assignDeptModal'); 
        loadOverview();
    } catch(e) {
        showToast('Lỗi: ' + e.message, 'error');
    }
}

async function submitAssignment() {
    const courseId = parseInt(document.getElementById('assignCourse').value);
    if (!courseId) return showToast('Vui lòng chọn khóa học', 'warning');
    
    const dueDate = document.getElementById('assignDueDate').value;
    const priority = document.getElementById('assignPriority').value;

    if (isBulkAssign) {
        if (selectedEmpIds.size === 0) return showToast('Chưa chọn nhân sự', 'warning');
        try {
            const promises = Array.from(selectedEmpIds).map(userId => 
                apiFetch('/api/hr/assignments', { method: 'POST', body: JSON.stringify({ userId, courseId, priority, dueDate: dueDate ? dueDate : null }) })
            );
            await Promise.all(promises);
            showToast('Đã giao khóa học hàng loạt thành công!', 'success');
            
            selectedEmpIds.clear();
            const checkAll = document.getElementById('checkAllEmp');
            if (checkAll) checkAll.checked = false;
            
            closeModal('assignModal'); 
            loadOverview(); 
            loadAssignmentsData();
            renderEmpCards();
        } catch(e) {
            showToast('Lỗi khi giao hàng loạt: ' + e.message, 'error');
        }
    } else {
        const userId = parseInt(document.getElementById('assignEmployee').value);
        if (!userId) return showToast('Vui lòng chọn nhân viên', 'warning');
        
        try {
            await apiFetch('/api/hr/assignments', { method: 'POST', body: JSON.stringify({ userId, courseId, priority, dueDate: dueDate ? dueDate : null }) });
            showToast('Giao khóa học thành công!', 'success'); 
            closeModal('assignModal'); 
            loadOverview(); 
            loadAssignmentsData();
        } catch(e) {
            showToast('Lỗi: ' + e.message, 'error');
        }
    }
}



// ===== EMPLOYEE PROFILE PANEL =====
function openAssignFromProfile() { closeProfilePanel(); openAssignModal(null, currentProfileId); }

async function openEmployeeProfile(id) {
    currentProfileId = id;
    document.getElementById('profileOverlay').style.display='block';
    document.getElementById('profileLoading').style.display='block';
    document.getElementById('profileContentBody').style.display='none';
    document.getElementById('prfName').textContent='Đang tải...';
    setTimeout(()=>{ document.getElementById('profilePanel').style.right='0'; },10);
    try {
        const res = await apiFetch(`/api/hr/employees/${id}/profile`);
        const col = avatarColor(res.fullName);
        document.getElementById('prfAvatar').style.background=`linear-gradient(135deg,${col},${AVATAR_COLORS[(AVATAR_COLORS.indexOf(col)+2)%AVATAR_COLORS.length]})`;
        document.getElementById('prfAvatar').textContent=res.fullName.charAt(0).toUpperCase();
        document.getElementById('prfName').textContent=res.fullName;
        document.getElementById('prfMeta').textContent=`${res.jobTitle} • ${res.departmentName}`;
        document.getElementById('prfEmail').textContent=res.email;
        document.getElementById('prfTags').innerHTML=[
            `<span class="profile-tag">🆔 ${res.employeeCode}</span>`,
            `<span class="profile-tag" style="background:${res.status==='Active'?'rgba(16,185,129,.2)':'rgba(239,68,68,.2)'};color:${res.status==='Active'?'#10b981':'#ef4444'};">${res.status==='Active'?'✅ Đang làm':'⛔ Vô hiệu'}</span>`
        ].join('');

        const completed = res.courses.filter(c=>c.status==='Completed').length;
        const inProg = res.courses.filter(c=>c.status==='InProgress').length;
        document.getElementById('prfStatStrip').innerHTML=`
            <div class="profile-stat-box"><div class="profile-stat-num" style="color:#3b82f6">${res.courses.length}</div><div class="profile-stat-lbl">Khóa đã giao</div></div>
            <div class="profile-stat-box"><div class="profile-stat-num" style="color:#10b981">${completed}</div><div class="profile-stat-lbl">Hoàn thành</div></div>
            <div class="profile-stat-box"><div class="profile-stat-num" style="color:#f59e0b">${inProg}</div><div class="profile-stat-lbl">Đang học</div></div>`;

        const prfToggle = document.getElementById('prfToggleStatusBtn');
        prfToggle.textContent = res.status==='Active'?'⛔ Vô hiệu hóa':'✅ Kích hoạt';
        prfToggle.onclick = () => toggleUserStatus(id, res.status==='Active'?'Inactive':'Active');

        const cEl=document.getElementById('prfCourses');
        cEl.innerHTML=res.courses.length===0?'<div style="text-align:center;color:var(--text-secondary);padding:20px;">Chưa được giao đào tạo</div>':
            res.courses.map(c=>{
                const pct=c.progress||0, pctColor=pct===100?'#10b981':pct>50?'#3b82f6':'#f59e0b';
                const statusLabel=c.status==='Completed'?'Hoàn thành':c.status==='InProgress'?'Đang học':'Chưa bắt đầu';
                const actionsHtml = c.assignmentId 
                    ? `<div style="display:flex;gap:6px;">
                        <button class="btn btn-soft btn-sm" onclick="extendAssignment(${c.assignmentId}, '${escapeHtml(c.title)}')" style="color:#3b82f6;background:rgba(59,130,246,.1);border:none;padding:2px 8px;border-radius:6px;font-size:11px;cursor:pointer;">Gia hạn</button>
                        <button class="btn btn-soft btn-sm" onclick="cancelAssignment(${c.assignmentId})" style="color:#ef4444;background:rgba(239,68,68,.1);border:none;padding:2px 8px;border-radius:6px;font-size:11px;cursor:pointer;">Hủy giao</button>
                       </div>`
                    : '';
                const dueDateStr = c.dueDate ? new Date(c.dueDate).toLocaleString('vi-VN') : 'Không giới hạn';
                const dueDateHtml = c.assignmentId ? `<div style="font-size:11px;color:#ef4444;margin-top:2px;">📅 Hạn: ${dueDateStr}</div>` : '';
                return `<div class="course-row" style="margin-bottom: 16px; border-bottom: 1px dashed var(--border-color); padding-bottom: 12px;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;align-items:center;">
                        <strong>${c.title}</strong>
                        <span style="color:${pctColor};font-weight:600;">${pct}%</span>
                    </div>
                    <div style="height:5px;background:var(--border-color);border-radius:3px;overflow:hidden;margin-bottom:8px;">
                        <div style="height:100%;background:${pctColor};width:${pct}%;"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;">
                        <div>
                            <span style="color:var(--text-secondary);">${statusLabel}</span>
                            ${dueDateHtml}
                        </div>
                        ${actionsHtml}
                    </div>
                </div>`;
            }).join('');

        const sEl=document.getElementById('prfSkills');
        sEl.innerHTML=res.skills.length===0?'<div style="text-align:center;color:var(--text-secondary);padding:20px;">Chưa có đánh giá kỹ năng</div>':
            res.skills.map(s=>`
                <div class="skill-bar-row">
                    <div class="skill-bar-label"><span>${s.skillName}</span><span style="font-weight:700;">${s.score}/100</span></div>
                    <div class="skill-bar-bg"><div class="skill-bar-fill" style="width:${s.score||0}%;"></div></div>
                </div>`).join('');

        document.getElementById('profileLoading').style.display='none';
        document.getElementById('profileContentBody').style.display='block';
    } catch(e) {
        document.getElementById('profileLoading').innerHTML=`<div style="color:#ef4444;text-align:center;">Lỗi tải hồ sơ: ${e.message}</div>`;
    }
}

function closeProfilePanel() {
    document.getElementById('profilePanel').style.right='-500px';
    setTimeout(()=>{ document.getElementById('profileOverlay').style.display='none'; currentProfileId=null; },350);
}

async function toggleUserStatus(id, newStatus) {
    if(!confirm(`Xác nhận ${newStatus==='Active'?'kích hoạt':'vô hiệu hóa'} nhân viên này?`)) return;
    await apiFetch(`/api/hr/employees/${id}/status`,{method:'PATCH',body:JSON.stringify(newStatus)});
    showToast('Cập nhật trạng thái thành công!','success');
    await loadEmployeesData(); closeProfilePanel();
}

async function cancelAssignment(assignmentId) {
    if (!confirm('Bạn có chắc chắn muốn hủy giao khóa học này cho nhân viên?')) return;
    try {
        await apiFetch(`/api/hr/assignments/${assignmentId}`, { method: 'DELETE' });
        showToast('Hủy giao khóa học thành công!', 'success');
        if (currentProfileId) {
            await openEmployeeProfile(currentProfileId);
        }
        await loadAssignmentsData();
        await loadOverview();
        await loadEmployeesData();
    } catch (e) {
        showToast('Lỗi khi hủy giao khóa học: ' + e.message, 'danger');
    }
}

function navigate(page) {
    document.querySelectorAll('.nav-link').forEach(link=>{
        link.classList.remove('active');
        const oc=link.getAttribute('onclick');
        if(oc&&oc.includes(`navigate('${page}')`)) link.classList.add('active');
        else if(page==='hr-overview'&&oc&&oc.includes('location.href')) link.classList.add('active');
    });
    const titles={'hr-overview':{t:'Tổng quan bộ phận',s:'Dashboard quản lý nhân sự và đào tạo'},'members':{t:'Nhân sự phòng ban',s:'Xem tiến độ & hồ sơ năng lực từng nhân viên'},'courses':{t:'Khóa học bộ phận',s:'Quản lý và phân công khóa học đào tạo'},'exams':{t:'Quản lý bài kiểm tra & Đánh giá',s:'Thống kê kết quả thi & Thiết lập cấu trúc đề thi kéo thả.'},'assignments':{t:'Phân công đào tạo',s:'Lịch sử giao nhiệm vụ học tập'},'staff-progress':{t:'Tiến độ nhân viên',s:'Theo dõi các bài quiz và bài học chưa hoàn thành'},'attendance':{t:'Quản lý điểm danh',s:'Kiểm soát chuyên cần các buổi offline'},'hr-notifications':{t:'Thông báo đề xuất',s:'Danh sách yêu cầu xin gia hạn và thông báo từ nhân viên'},'documents':{t:'Kho tài liệu',s: isTrainingCenter ? 'Quản lý kho chương, bài học và quiz toàn hệ thống' : 'Tài liệu đã gửi — chờ duyệt bởi Trung tâm Đào tạo'},'approvals':{t:'Phê duyệt tài liệu',s:'Xem xét và phê duyệt tài liệu từ các phòng ban gửi lên'},'cheatinglogs':{t:'Giám sát thi cử',s:'Xem nhật ký và video ghi hình vi phạm của nhân viên'}};
    if(titles[page]){ document.getElementById('pageTitle').textContent=titles[page].t; document.getElementById('pageSubtitle').textContent=titles[page].s; }
    document.querySelectorAll('.page-section').forEach(s=>s.style.display=s.id===page?'':'none');
    if(page==='staff-progress') loadStaffProgress();
    if(page==='attendance') loadAttendanceEvents();
    if(page==='documents') {
        if (isTrainingCenter) {
            loadDocumentLibrary();
        } else {
            loadDeptDocuments();
        }
    }
    if(page==='approvals') loadApprovals();
    if(page==='hr-notifications') loadHrNotifications();
    if(page==='exams') loadExamsPageList();
    if(page==='cheatinglogs') loadCheatingLogs(1);
}

async function loadStaffProgress() {
    try {
        const data = await apiFetch('/api/hr/staff-progress');
        const tbody = document.getElementById('staffProgressTable');
        if (!tbody) return;
        
        tbody.innerHTML = data.map(u => `
            <tr>
                <td><strong>${u.fullName}</strong></td>
                <td>
                    ${u.incompleteQuizzes.length ? u.incompleteQuizzes.map(q => {
                        const overdueBadge = q.isOverdue 
                            ? `<div style="color:#ef4444;font-size:10px;margin-top:4px;font-weight:700;">⚠️ Quá hạn (${q.dueDate ? new Date(q.dueDate).toLocaleString('vi-VN') : ''}) 
                                 <a href="#" onclick="event.preventDefault(); extendAssignment(${q.assignmentId}, '${escapeHtml(q.title)}')" style="color:#3b82f6;text-decoration:underline;margin-left:4px;font-weight:700;">Gia hạn</a></div>`
                            : (q.dueDate ? `<div style="color:var(--text-secondary);font-size:10px;margin-top:4px;">Hạn: ${new Date(q.dueDate).toLocaleString('vi-VN')}</div>` : '');
                        return `<div class="badge badge-warning" style="margin-bottom:6px;display:block;text-align:left;height:auto;padding:8px 12px;white-space:normal;line-height:1.4;">
                            <div style="font-weight:700;">${escapeHtml(q.title)}</div>
                            ${overdueBadge}
                        </div>`;
                    }).join('') : '<span style="color:#10b981">Đã hoàn thành</span>'}
                </td>
                <td>
                    ${u.missingLessons.length ? u.missingLessons.map(l => {
                        const overdueBadge = l.isOverdue 
                            ? `<div style="color:#ef4444;font-size:10px;margin-top:4px;font-weight:700;">⚠️ Quá hạn (${l.dueDate ? new Date(l.dueDate).toLocaleString('vi-VN') : ''}) 
                                 <a href="#" onclick="event.preventDefault(); extendAssignment(${l.assignmentId}, '${escapeHtml(l.title)}')" style="color:#3b82f6;text-decoration:underline;margin-left:4px;font-weight:700;">Gia hạn</a></div>`
                            : (l.dueDate ? `<div style="color:var(--text-secondary);font-size:10px;margin-top:4px;">Hạn: ${new Date(l.dueDate).toLocaleString('vi-VN')}</div>` : '');
                        return `<div class="badge badge-blue" style="margin-bottom:6px;display:block;text-align:left;height:auto;padding:8px 12px;white-space:normal;line-height:1.4;">
                            <div style="font-weight:700;">${escapeHtml(l.title)}</div>
                            ${overdueBadge}
                        </div>`;
                    }).join('') : '<span style="color:#10b981">Đã hoàn thành</span>'}
                </td>
                <td>
                    <button class="btn btn-primary btn-sm" onclick="notifyStaff(${u.userId})">🔔 Nhắc nhở</button>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4" style="text-align:center">Chưa có dữ liệu.</td></tr>';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function notifyStaff(userId) {
    const { value: text } = await Swal.fire({
        title: 'Gửi lời nhắc',
        input: 'textarea',
        inputLabel: 'Nội dung nhắc nhở',
        inputPlaceholder: 'Vui lòng hoàn thành các bài học còn thiếu...',
        showCancelButton: true
    });
    if (text) {
        try {
            await apiFetch('/api/hr/notify-staff', { method: 'POST', body: JSON.stringify({ userId, message: text }) });
            showToast('Đã gửi thông báo nhắc nhở.');
        } catch (e) { showToast(e.message, 'error'); }
    }
}

async function extendAssignment(assignmentId, title) {
    if (!assignmentId) {
        showToast('Không tìm thấy phân công để gia hạn.', 'danger');
        return;
    }
    const { value: datetime } = await Swal.fire({
        title: 'Gia hạn phân công',
        html: `Chọn ngày giờ hết hạn mới cho: <br/><strong>${title}</strong>`,
        input: 'datetime-local',
        showCancelButton: true,
        confirmButtonText: 'Gia hạn ngay',
        cancelButtonText: 'Hủy',
        inputValidator: (value) => {
            if (!value) {
                return 'Bạn phải chọn ngày giờ gia hạn!';
            }
        }
    });
    
    if (datetime) {
        try {
            const newDueDate = datetime;
            await apiFetch(`/api/hr/assignments/${assignmentId}/extend`, {
                method: 'POST',
                body: JSON.stringify({ newDueDate })
            });
            showToast('Gia hạn khóa học thành công!', 'success');
            await loadStaffProgress();
            if (typeof currentProfileId !== 'undefined' && currentProfileId) {
                await openEmployeeProfile(currentProfileId);
            }
        } catch (e) { 
            showToast('Lỗi khi gia hạn: ' + e.message, 'danger');
        }
    }
}

async function loadAttendanceEvents() {
    try {
        const schedules = await apiFetch('/api/hr/schedules');
        const select = document.getElementById('attendanceEventSelect');
        if (!select) return;
        
        if (!schedules || schedules.length === 0) {
            select.innerHTML = '<option value="">-- Chưa có lịch học nào --</option>';
            return;
        }
        
        select.innerHTML = '<option value="">-- Chọn sự kiện --</option>' + schedules.map(s => `
            <option value="${s.eventId}">${s.title} ${s.startTime ? '(' + fmtDateTime(s.startTime) + ')' : ''}</option>
        `).join('');
    } catch (e) {
        showToast('Lỗi tải lịch học: ' + e.message, 'error');
    }
}

async function loadAttendanceList() {
    const eventId = document.getElementById('attendanceEventSelect').value;
    if (!eventId) return;
    
    try {
        const data = await apiFetch(`/api/hr/schedules/${eventId}/attendance`);
        const tbody = document.getElementById('attendanceTable');
        if (!tbody) return;
        tbody.innerHTML = data.logs.map(log => `
            <tr>
                <td><strong>${log.fullName}</strong></td>
                <td>${log.checkInTime ? fmtDateTime(log.checkInTime) : '<span style="color:#94a3b8">Chưa điểm danh</span>'}</td>
                <td>
                    <span class="badge ${log.status === 'Present' ? 'badge-success' : (log.status === 'Cancelled' ? 'badge-danger' : 'badge-gray')}">
                        ${log.status === 'Present' ? 'Đã điểm danh' : (log.status === 'Cancelled' ? 'Đã hủy' : 'Vắng mặt')}
                    </span>
                    ${log.cancelReason ? `<div style="font-size:11px; color:#64748b">Lý do: ${log.cancelReason}</div>` : ''}
                </td>
                <td>
                    ${log.status === 'Present' ? `<button class="btn btn-danger btn-sm" onclick="openCancelAttendance(${eventId}, ${log.userId})">Hủy điểm danh</button>` : ''}
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4" style="text-align:center; padding:20px; color:#64748b;">Không có dữ liệu nhân viên.</td></tr>';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function openCancelAttendance(eventId, userId) {
    document.getElementById('cancelLogId').value = `${eventId}_${userId}`;
    document.getElementById('cancelReasonInput').value = '';
    openModal('cancelAttendanceModal');
}

async function submitCancelAttendance() {
    const logId = document.getElementById('cancelLogId').value;
    if(!logId) return;
    const parts = logId.split('_');
    const eventId = parseInt(parts[0]);
    const userId = parseInt(parts[1]);
    const reason = document.getElementById('cancelReasonInput').value.trim();
    if (!reason) {
        showToast('Vui lòng nhập lý do.', 'warning');
        return;
    }
    
    try {
        await apiFetch('/api/hr/attendance/cancel', {
            method: 'POST',
            body: JSON.stringify({ eventId, userId, reason })
        });
        closeModal('cancelAttendanceModal');
        showToast('Đã hủy điểm danh.');
        loadAttendanceList();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

let allDeptDocs = [];

async function loadDeptDocuments() {
    try {
        allDeptDocs = await apiFetch('/api/hr/documents');
        filterDeptDocuments();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function filterDeptDocuments() {
    const searchVal = document.getElementById('docSearch').value.toLowerCase();
    const typeVal = document.getElementById('docTypeFilter').value;
    const statusVal = document.getElementById('docStatusFilter').value;

    const filtered = allDeptDocs.filter(doc => {
        // Determine display type (matching renderDeptDocuments logic)
        let typeLabel;
        if (doc.targetType === 'module') typeLabel = 'Chương';
        else if (doc.targetType === 'lesson') typeLabel = 'Bài giảng';
        else if (doc.targetType === 'quiz') typeLabel = 'Quiz';
        else if (doc.examName) typeLabel = 'Quiz';
        else if (doc.lessonName) typeLabel = 'Bài giảng';
        else if (doc.moduleName) typeLabel = 'Chương';
        else typeLabel = 'Tài liệu';

        const matchSearch = (doc.title || '').toLowerCase().includes(searchVal) || ((doc.courseName || '').toLowerCase().includes(searchVal));
        const matchType = !typeVal || typeLabel === typeVal;
        const matchStatus = !statusVal || doc.approvalStatus === statusVal;
        return matchSearch && matchType && matchStatus;
    });

    renderDeptDocuments(filtered);
}

function getFileIcon(filePath) {
    if (!filePath) return '📄';
    const ext = filePath.split('.').pop().toLowerCase();
    if (['mp4', 'mov', 'avi'].includes(ext)) return '🎥';
    if (['pdf'].includes(ext)) return '📕';
    if (['doc', 'docx'].includes(ext)) return '📘';
    if (['xls', 'xlsx'].includes(ext)) return '📗';
    if (['png', 'jpg', 'jpeg'].includes(ext)) return '🖼️';
    return '📄';
}

function renderDeptDocuments(data) {
    const tbody = document.getElementById('deptDocsTable');
    if (!tbody) return;
    
    tbody.innerHTML = data.map(doc => {
        // Detect type from new targetType or fallback to old linked fields
        let typeLabel, typeIcon;
        if (doc.targetType === 'module') { typeLabel = 'Chương mới'; typeIcon = '🧩'; }
        else if (doc.targetType === 'lesson') { typeLabel = 'Bài học mới'; typeIcon = '📝'; }
        else if (doc.targetType === 'quiz') { typeLabel = 'Quiz mới'; typeIcon = '❓'; }
        else if (doc.examName) { typeLabel = 'Quiz'; typeIcon = '📝'; }
        else if (doc.lessonName) { typeLabel = 'Bài học'; typeIcon = '🎬'; }
        else if (doc.moduleName) { typeLabel = 'Chương'; typeIcon = '📚'; }
        else { typeLabel = 'Tài liệu'; typeIcon = '📄'; }

        let statusBadge = doc.approvalStatus === 'Approved' ? 'badge-success' : (doc.approvalStatus === 'Rejected' ? 'badge-danger' : 'badge-warning');
        let statusText = doc.approvalStatus === 'Approved' ? '✅ Đã duyệt' : (doc.approvalStatus === 'Rejected' ? '❌ Từ chối' : '⏳ Chờ duyệt');
        
        const rejectionNote = doc.approvalStatus === 'Rejected' && doc.rejectionReason ? 
            `<div style="margin-top:6px; padding:8px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:6px; font-size:11px; color:#991b1b;">
                <b>Lý do từ chối:</b> ${libraryEscape(doc.rejectionReason)}
            </div>` : '';
        
        return `
        <tr>
            <td>
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="font-size:24px;">${getFileIcon(doc.filePath)}</div>
                    <div>
                        <strong>${libraryEscape(doc.title)}</strong><br>
                        <small style="color:#64748b">${libraryEscape(doc.courseName || 'Tài liệu độc lập')}</small>
                        ${rejectionNote}
                    </div>
                </div>
            </td>
            <td><span class="badge badge-info">${typeIcon} ${typeLabel}</span></td>
            <td><span class="badge ${statusBadge}">${statusText}</span></td>
            <td><a href="${doc.filePath}" target="_blank" class="btn btn-secondary btn-sm">Mở tệp</a></td>
            <td>
                <button class="btn btn-sm" style="background:#fee2e2;color:#991b1b;border:none" onclick="deleteDocument(${doc.id})">🗑️ Xóa</button>
            </td>
        </tr>
    `}).join('') || '<tr><td colspan="5" style="text-align:center; padding:40px; color:#64748b;">Chưa có tài liệu nào phù hợp.</td></tr>';
}

async function deleteDocument(id) {
    if (!confirm('Bạn có chắc chắn muốn xóa tài liệu này? Không thể hoàn tác.')) return;
    try {
        await apiFetch(`/api/hr/documents/${id}`, { method: 'DELETE' });
        showToast('Đã xóa tài liệu thành công');
        loadDeptDocuments();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

let uploadDocContentData = null;
let uploadQuizQuestions = [];

function openUploadDocModal() {
    // Reset form fields
    const courseSel = document.getElementById('uploadDocCourse');
    courseSel.innerHTML = '<option value="">-- Chọn khóa học --</option>' + 
        courses.map(c => `<option value="${c.courseId}">${c.title}</option>`).join('');
    
    document.getElementById('uploadNewModuleTitle').value = '';
    document.getElementById('uploadNewModuleLevel').value = '1';
    document.getElementById('aiUploadNewModulePrompt').value = '';
    document.getElementById('aiUploadNewModuleStatus').innerText = '';

    document.getElementById('uploadNewLessonTitle').value = '';
    document.getElementById('uploadNewLessonModule').innerHTML = '<option value="">-- Chọn chương hiện có --</option>';
    document.getElementById('uploadNewLessonNewModule').value = '';
    document.getElementById('uploadNewLessonLevel').value = '1';
    document.getElementById('uploadNewLessonVideo').value = '';
    document.getElementById('uploadNewLessonVideoFileInput').value = '';
    document.getElementById('aiUploadNewLessonPrompt').value = '';
    document.getElementById('aiUploadNewLessonStatus').innerText = '';
    document.getElementById('uploadNewLessonBody').value = '';
    document.getElementById('uploadNewLessonDocFileInput').value = '';
    document.getElementById('uploadNewLessonFilePath').value = '';

    document.getElementById('uploadNewQuizTitle').value = '';
    document.getElementById('uploadNewQuizDuration').value = '30';
    document.getElementById('uploadNewQuizPass').value = '50';
    document.getElementById('uploadNewQuizMax').value = '';
    document.getElementById('uploadNewQuizLevel').value = '1';
    document.getElementById('uploadNewQuizStartTime').value = '';
    document.getElementById('uploadNewQuizEndTime').value = '';
    document.getElementById('aiUploadNewQuizPrompt').value = '';
    document.getElementById('uploadNewQuizFileAI').value = '';
    document.getElementById('aiUploadNewQuizStatus').innerText = '';
    
    uploadQuizQuestions = [];
    renderUploadQuizQuestions();
    
    // Reset radio button
    const lessonRadio = document.querySelector('input[name="uploadDocType"][value="lesson"]');
    if (lessonRadio) lessonRadio.checked = true;
    showUploadDocForm('lesson');
    switchUploadLessonSource('video');
    
    openModal('uploadDocModal');
}

async function onUploadDocCourseChange() {
    const courseId = document.getElementById('uploadDocCourse').value;
    const modSel = document.getElementById('uploadNewLessonModule');
    if (!courseId) {
        modSel.innerHTML = '<option value="">-- Chọn chương hiện có --</option>';
        return;
    }
    try {
        const content = await apiFetch(`/api/hr/courses/${courseId}/content`);
        modSel.innerHTML = '<option value="">-- Chọn chương hiện có --</option>' + 
            content.modules.map(m => `<option value="${m.moduleId}">${m.title}</option>`).join('');
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function showUploadDocForm(type) {
    document.querySelectorAll('.upload-doc-form').forEach(f => f.style.display = 'none');
    if (type === 'module') document.getElementById('formNewModule').style.display = 'block';
    else if (type === 'lesson') document.getElementById('formNewLesson').style.display = 'block';
    else if (type === 'quiz') document.getElementById('formNewQuiz').style.display = 'block';
}

function switchUploadLessonSource(source) {
    document.querySelectorAll('.upload-new-lesson-source-tab').forEach(btn => {
        if (btn.getAttribute('data-source') === source) {
            btn.classList.add('active');
            btn.style.background = '#6366f1';
            btn.style.color = '#fff';
        } else {
            btn.classList.remove('active');
            btn.style.background = 'transparent';
            btn.style.color = '#64748b';
        }
    });

    const videoSection = document.getElementById('uploadNewLessonSourceVideo');
    const aiSection = document.getElementById('uploadNewLessonSourceAI');
    if (source === 'video') {
        videoSection.style.display = 'block';
        aiSection.style.display = 'none';
        document.getElementById('uploadNewLessonType').value = 'Video';
    } else {
        videoSection.style.display = 'none';
        aiSection.style.display = 'block';
        document.getElementById('uploadNewLessonType').value = 'Document';
    }
}

async function uploadTempFileHelper(fileInputId) {
    const fileInput = document.getElementById(fileInputId);
    if (fileInput && fileInput.files.length > 0) {
        const formData = new FormData();
        formData.append('file', fileInput.files[0]);
        const response = await fetch('/api/hr/upload-temp', {
            method: 'POST',
            body: formData
        });
        if (!response.ok) throw new Error('Lỗi tải file lên server');
        const data = await response.json();
        return data.filePath;
    }
    return null;
}

async function generateUploadModuleWithAI() {
    const prompt = document.getElementById('aiUploadNewModulePrompt').value.trim();
    if (!prompt) { showToast('Vui lòng nhập chủ đề chương!', 'warning'); return; }

    const statusEl = document.getElementById('aiUploadNewModuleStatus');
    const btn = document.getElementById('btnGenerateUploadNewModuleAI');

    statusEl.innerHTML = '<span class="spinner-small"></span> Đang phân tích chủ đề...';
    btn.disabled = true;

    try {
        const data = await apiFetch('/api/hr/generate-module-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt })
        });
        document.getElementById('uploadNewModuleTitle').value = data.title;
        statusEl.innerHTML = `<span style="color:#10b981">✨ AI đã gợi ý tiêu đề chương xong.</span>`;
        showToast('AI gợi ý xong!');
    } catch (e) {
        statusEl.innerHTML = `<span style="color:#ef4444">Lỗi AI: ${e.message}</span>`;
    } finally {
        btn.disabled = false;
    }
}

async function generateUploadLessonWithAI() {
    const prompt = document.getElementById('aiUploadNewLessonPrompt').value.trim();
    if (!prompt) { showToast('Vui lòng nhập chủ đề bài học!', 'warning'); return; }

    const statusEl = document.getElementById('aiUploadNewLessonStatus');
    const btn = document.getElementById('btnGenerateUploadNewLessonAI');

    statusEl.innerHTML = '<span class="spinner-small"></span> Đang soạn thảo bài học...';
    btn.disabled = true;

    try {
        const data = await apiFetch('/api/hr/generate-lesson-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt })
        });
        if (data.title) {
            document.getElementById('uploadNewLessonTitle').value = data.title;
        }
        document.getElementById('uploadNewLessonBody').value = data.contentBody;
        statusEl.innerHTML = `<span style="color:#10b981">✨ AI đã soạn thảo xong. Bạn có thể xem/chỉnh sửa nội dung.</span>`;
        showToast('AI soạn thảo xong!');
    } catch (e) {
        statusEl.innerHTML = `<span style="color:#ef4444">Lỗi AI: ${e.message}</span>`;
    } finally {
        btn.disabled = false;
    }
}

async function generateUploadQuizWithAI() {
    const prompt = document.getElementById('aiUploadNewQuizPrompt').value.trim();
    if (!prompt) { showToast('Vui lòng nhập yêu cầu cho AI!', 'warning'); return; }

    const statusEl = document.getElementById('aiUploadNewQuizStatus');
    const btn = document.getElementById('btnGenerateUploadNewQuizAI');

    statusEl.innerText = '⏳ AI đang thiết kế bộ câu hỏi...';
    btn.disabled = true;

    try {
        const result = await apiFetch('/api/hr/generate-quiz-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt })
        });

        if (result && result.examTitle) {
            document.getElementById('uploadNewQuizTitle').value = result.examTitle;
            if (result.questions) {
                uploadQuizQuestions = result.questions.map((q, idx) => ({
                    id: Date.now() + idx,
                    questionText: q.questionText || q.QuestionText || '',
                    options: (q.options || []).map(opt => {
                        if (typeof opt === 'string') return { text: opt, isCorrect: false };
                        return {
                            text: opt.optionText || opt.OptionText || '',
                            isCorrect: opt.isCorrect !== undefined ? opt.isCorrect : (opt.IsCorrect || false)
                        };
                    })
                }));
                renderUploadQuizQuestions();
                statusEl.innerText = `✅ Đã soạn ${uploadQuizQuestions.length} câu hỏi.`;
                showToast('AI đã soạn thảo xong!');
            }
        }
    } catch (e) {
        statusEl.innerText = '❌ Lỗi: ' + e.message;
        showToast('Lỗi AI: ' + e.message, 'error');
    } finally {
        btn.disabled = false;
    }
}

async function generateUploadQuizFromFile() {
    const fileInput = document.getElementById('uploadNewQuizFileAI');
    const statusEl = document.getElementById('aiUploadNewQuizStatus');
    
    if (!fileInput.files || fileInput.files.length === 0) {
        showToast('Vui lòng chọn file document (PDF, Docx, TXT...)', 'warning');
        return;
    }

    const file = fileInput.files[0];
    statusEl.innerText = '⏳ Đang đọc file và trích xuất câu hỏi...';
    statusEl.style.color = '#f59e0b';

    try {
        const base64Full = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        
        const pureBase64 = base64Full.split(',')[1];
        
        const result = await apiFetch('/api/hr/generate-quiz-from-file', {
            method: 'POST',
            body: JSON.stringify({
                base64Data: pureBase64,
                mimeType: file.type || 'application/pdf'
            })
        });

        if (result && result.questions) {
            uploadQuizQuestions = result.questions.map((q, idx) => ({
                id: Date.now() + idx,
                questionText: q.questionText || q.QuestionText || '',
                options: (q.options || []).map(opt => {
                    if (typeof opt === 'string') return { text: opt, isCorrect: false };
                    return {
                        text: opt.optionText || opt.OptionText || '',
                        isCorrect: opt.isCorrect !== undefined ? opt.isCorrect : (opt.IsCorrect || false)
                    };
                })
            }));
            renderUploadQuizQuestions();
            statusEl.innerText = `✅ Đã trích xuất ${uploadQuizQuestions.length} câu hỏi thành công!`;
            statusEl.style.color = '#10b981';
            showToast('Đã trích xuất câu hỏi từ file!');
        }
    } catch (e) {
        statusEl.innerText = '❌ Lỗi: ' + e.message;
        statusEl.style.color = '#ef4444';
        showToast(e.message, 'error');
    }
}

function addUploadQuizQuestion() {
    const q = {
        id: Date.now(),
        questionText: '',
        options: [
            { text: '', isCorrect: true },
            { text: '', isCorrect: false }
        ]
    };
    uploadQuizQuestions.push(q);
    renderUploadQuizQuestions();
}

function removeUploadQuizQuestion(id) {
    uploadQuizQuestions = uploadQuizQuestions.filter(q => q.id !== id);
    renderUploadQuizQuestions();
}

function addUploadQuizOption(qId) {
    const q = uploadQuizQuestions.find(q => q.id === qId);
    if (q) {
        q.options.push({ text: '', isCorrect: false });
        renderUploadQuizQuestions();
    }
}

function renderUploadQuizQuestions() {
    const container = document.getElementById('uploadQuizQuestionsContainer');
    if (!container) return;
    
    if (uploadQuizQuestions.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:20px; border:1px dashed #cbd5e1; border-radius:8px; color:#64748b; font-size:13px;">Chưa có câu hỏi nào.</div>';
        return;
    }
    
    container.innerHTML = uploadQuizQuestions.map((q, idx) => `
        <div style="padding:16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; position:relative;">
            <button type="button" onclick="removeUploadQuizQuestion(${q.id})" style="position:absolute; top:10px; right:10px; background:none; border:none; color:#ef4444; cursor:pointer;">✕</button>
            <div class="form-group" style="margin-bottom:12px;">
                <label class="form-label" style="font-size:12px;">Câu hỏi ${idx + 1}</label>
                <input type="text" class="form-input q-text" data-id="${q.id}" value="${libraryEscape(q.questionText)}" placeholder="Nhập câu hỏi..." onchange="updateUploadQuizQText(${q.id}, this.value)">
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
                ${q.options.map((opt, oIdx) => `
                    <div style="display:flex; align-items:center; gap:8px;">
                        <input type="radio" name="correct_${q.id}" ${opt.isCorrect ? 'checked' : ''} onchange="updateUploadQuizCorrect(${q.id}, ${oIdx})">
                        <input type="text" class="form-input form-input-sm" style="flex:1;" value="${libraryEscape(opt.text)}" placeholder="Đáp án ${oIdx + 1}" onchange="updateUploadQuizOptText(${q.id}, ${oIdx}, this.value)">
                    </div>
                `).join('')}
                <button type="button" class="btn btn-sm" style="background:none; border:1px dashed #cbd5e1; color:#64748b; margin-top:4px;" onclick="addUploadQuizOption(${q.id})">+ Thêm đáp án</button>
            </div>
        </div>
    `).join('');
}

function updateUploadQuizQText(id, val) { const q = uploadQuizQuestions.find(q => q.id === id); if(q) q.questionText = val; }
function updateUploadQuizOptText(qId, oIdx, val) { const q = uploadQuizQuestions.find(q => q.id === qId); if(q) q.options[oIdx].text = val; }
function updateUploadQuizCorrect(qId, oIdx) {
    const q = uploadQuizQuestions.find(q => q.id === qId);
    if(q) q.options.forEach((opt, idx) => opt.isCorrect = (idx === oIdx));
}

async function submitUploadDocAndCreate() {
    const courseId = parseInt(document.getElementById('uploadDocCourse').value) || 0;
    const type = document.querySelector('input[name="uploadDocType"]:checked').value;

    if (!courseId) {
        showToast('Vui lòng chọn khóa học liên kết.', 'warning');
        return;
    }

    let title = '';
    let filePath = null;
    let pendingData = null;
    let newModuleName = null, newLessonName = null, newExamName = null;
    let moduleId = null;

    if (type === 'module') {
        newModuleName = document.getElementById('uploadNewModuleTitle').value.trim();
        if (!newModuleName) {
            showToast('Vui lòng nhập tên chương học.', 'warning');
            return;
        }
        title = newModuleName;
        pendingData = JSON.stringify({
            title: newModuleName,
            level: parseInt(document.getElementById('uploadNewModuleLevel').value) || 1
        });
    } else if (type === 'lesson') {
        newLessonName = document.getElementById('uploadNewLessonTitle').value.trim();
        if (!newLessonName) {
            showToast('Vui lòng nhập tên bài học.', 'warning');
            return;
        }
        title = newLessonName;
        moduleId = parseInt(document.getElementById('uploadNewLessonModule').value) || null;
        newModuleName = document.getElementById('uploadNewLessonNewModule').value.trim() || null;
        
        if (!moduleId && !newModuleName) {
            showToast('Vui lòng chọn chương hoặc nhập tên chương mới.', 'warning');
            return;
        }

        // Tải Video bài học hoặc lấy Link video Youtube
        const isVideo = document.getElementById('uploadNewLessonType').value === 'Video';
        let videoUrl = '';
        if (isVideo) {
            const uploadedVideo = await uploadTempFileHelper('uploadNewLessonVideoFileInput');
            const linkVideo = document.getElementById('uploadNewLessonVideo').value.trim();
            videoUrl = uploadedVideo || linkVideo || '';
        }

        // Tải file đính kèm hoặc lấy Link tài liệu
        const uploadedDoc = await uploadTempFileHelper('uploadNewLessonDocFileInput');
        const linkDoc = document.getElementById('uploadNewLessonFilePath').value.trim();
        filePath = uploadedDoc || linkDoc || null;
        
        pendingData = JSON.stringify({
            title: newLessonName,
            moduleId: moduleId,
            newModuleName: newModuleName,
            contentType: isVideo ? 'Video' : 'Document',
            contentBody: document.getElementById('uploadNewLessonBody').value.trim(),
            videoUrl: videoUrl,
            level: parseInt(document.getElementById('uploadNewLessonLevel').value) || 1
        });
    } else if (type === 'quiz') {
        newExamName = document.getElementById('uploadNewQuizTitle').value.trim();
        if (!newExamName) {
            showToast('Vui lòng nhập tiêu đề Quiz.', 'warning');
            return;
        }
        title = newExamName;
        if (uploadQuizQuestions.length === 0) {
            showToast('Vui lòng thêm ít nhất một câu hỏi cho Quiz.', 'warning');
            return;
        }
        
        pendingData = JSON.stringify({
            examTitle: newExamName,
            durationMinutes: parseInt(document.getElementById('uploadNewQuizDuration').value) || 30,
            passScore: parseInt(document.getElementById('uploadNewQuizPass').value) || 50,
            maxAttempts: parseInt(document.getElementById('uploadNewQuizMax').value) || null,
            level: parseInt(document.getElementById('uploadNewQuizLevel').value) || 1,
            startTime: document.getElementById('uploadNewQuizStartTime').value || null,
            endTime: document.getElementById('uploadNewQuizEndTime').value || null,
            questions: uploadQuizQuestions.map(q => ({
                questionText: q.questionText,
                questionType: 'MultipleChoice',
                options: q.options.map(opt => ({ optionText: opt.text, isCorrect: opt.isCorrect }))
            }))
        });
    }

    try {
        await apiFetch('/api/hr/documents', {
            method: 'POST',
            body: JSON.stringify({ 
                title, 
                filePath, 
                courseId, 
                moduleId,
                newModuleName,
                newLessonName,
                newExamName,
                targetType: type,
                pendingData
            })
        });
        closeModal('uploadDocModal');
        showToast('Đã gửi yêu cầu tạo nội dung, vui lòng chờ Admin phê duyệt.', 'success');
        loadDeptDocuments();
    } catch (e) {
        showToast(e.message, 'error');
    }
}
// End of upload document handlers

// ======= HR NOTIFICATIONS FUNCTIONS =======
async function loadHrNotifications() {
    try {
        const data = await apiFetch('/api/hr/notifications');
        const tbody = document.getElementById('hrNotificationsTable');
        if (!tbody) return;
        
        if (!data || data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding:40px; color:#64748b;">Không có thông báo nào.</td></tr>`;
            return;
        }
        
        tbody.innerHTML = data.map(n => {
            const isRead = n.isRead;
            const titleStr = n.title || '';
            const match = titleStr.match(/^\[GIA HẠN - ID:(\d+)\]\s*(.*)$/);
            let displayTitle = titleStr;
            let actionBtnHtml = '';
            
            if (match) {
                const assignmentId = parseInt(match[1]);
                const cleanTitle = match[2];
                displayTitle = cleanTitle;
                
                actionBtnHtml = `
                    <button class="btn btn-primary btn-sm" onclick="quickExtend(${assignmentId}, '${escapeHtml(cleanTitle)}')">Gia hạn</button>
                `;
            }
            
            return `
                <tr style="${isRead ? 'opacity: 0.7;' : 'font-weight: 600;'}">
                    <td>
                        <div style="font-size:14px; color:var(--text-primary); margin-bottom:4px; display: flex; align-items: center; gap: 8px;">
                            ${match ? '<span class="badge badge-danger" style="background-color: #ef4444; color: white; padding: 2px 6px; border-radius: 4px; font-size: 11px;">GIA HẠN</span>' : ''} 
                            <span>${escapeHtml(displayTitle)}</span>
                        </div>
                    </td>
                    <td>
                        ${isRead ? '<span class="badge badge-success" style="background-color: #10b981; color: white; padding: 2px 6px; border-radius: 4px; font-size: 11px;">Đã đọc</span>' : '<span class="badge badge-warning" style="background-color: #f59e0b; color: white; padding: 2px 6px; border-radius: 4px; font-size: 11px;">Chưa đọc</span>'}
                    </td>
                    <td style="text-align:center;">
                        <div style="display:flex; gap:6px; justify-content:center;">
                            ${actionBtnHtml}
                            ${!isRead ? `<button class="btn btn-secondary btn-sm" onclick="markHrNotifRead(${n.id})">Đã đọc</button>` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        showToast('Lỗi khi tải thông báo: ' + e.message, 'danger');
    }
}

async function quickExtend(assignmentId, details) {
    const courseMatch = details.match(/xin gia hạn\s+['"](.*?)['"]/);
    const courseTitle = courseMatch ? courseMatch[1] : 'Khóa học';
    await extendAssignment(assignmentId, courseTitle);
    await loadHrNotifications();
}

async function markHrNotifRead(id) {
    try {
        await apiFetch(`/api/hr/notifications/${id}/read`, { method: 'POST' });
        showToast('Đã đánh dấu đã đọc', 'success');
        await loadHrNotifications();
    } catch (e) {
        showToast('Lỗi: ' + e.message, 'danger');
    }
}

async function markAllHrNotificationsRead() {
    try {
        await apiFetch(`/api/hr/notifications/read-all`, { method: 'POST' });
        showToast('Đã đánh dấu đọc tất cả', 'success');
        await loadHrNotifications();
    } catch (e) {
        showToast('Lỗi: ' + e.message, 'danger');
    }
}

// ======= EXAMS AND EXAM BUILDER FUNCTIONS =======
let loadedExamsList = [];
let allQuestionPoolData = [];
let builderActiveExamQuestions = [];
let builderExamId = null;
let examDragData = null;
let loadedParticipants = [];
let lastGeneratedQuestions = [];

async function loadExamsPageList() {
    try {
        const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
        const data = await apiFetch(`${prefix}/exams-with-stats`);
        loadedExamsList = data || [];
        renderExamsPageList();
    } catch (e) {
        showToast('Không tải được danh sách bài thi: ' + e.message, 'error');
    }
}

function toggleAllExams(isChecked) {
    const checkboxes = document.querySelectorAll('.exam-checkbox[value]');
    checkboxes.forEach(cb => cb.checked = isChecked);
}

function renderExamsPageList() {
    const keyword = (document.getElementById('examsSearch')?.value || '').trim().toLowerCase();
    const tbody = document.getElementById('examsTableBody');
    if (!tbody) return;

    let filtered = loadedExamsList;
    if (keyword) {
        filtered = filtered.filter(e => 
            String(e.examTitle || '').toLowerCase().includes(keyword) ||
            String(e.courseTitle || '').toLowerCase().includes(keyword)
        );
    }

    tbody.innerHTML = filtered.length ? filtered.map(row => `
        <tr class="emp-row" style="border-bottom:1px solid #f1f5f9;transition:background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background=''">
            <td style="text-align:center;"><input type="checkbox" class="exam-checkbox" value="${row.examId}"></td>
            <td style="color:#64748b; font-family:monospace">${row.examId}</td>
            <td><strong style="color:#0f172a;">${libraryEscape(row.examTitle)}</strong></td>
            <td><span style="background:#e0f2fe; color:#0369a1; font-weight:600; padding:4px 8px; border-radius:999px; font-size:12px;">${libraryEscape(row.courseTitle || 'Chưa gán')}</span></td>
            <td><span style="background:#f3e8ff; color:#7e22ce; font-weight:600; padding:4px 8px; border-radius:999px; font-size:12px;">${row.questionsCount || 0} câu</span></td>
            <td style="color:#475569;">${row.durationMinutes || 0} phút</td>
            <td style="color:#475569;">${row.passScore || 0}%</td>
            <td><span style="font-weight:700; color:#15803d; cursor:pointer;" onclick="openExamParticipants(${row.examId}, 'Đạt')" title="Xem chi tiết đạt">✓ ${row.passedCount || 0}</span></td>
            <td><span style="font-weight:700; color:#b91c1c; cursor:pointer;" onclick="openExamParticipants(${row.examId}, 'Không đạt')" title="Xem chi tiết không đạt">✗ ${row.failedCount || 0}</span></td>
            <td style="text-align:right; position:relative;">
                <button class="emp-dropdown-toggle" onclick="toggleEmpDropdown(event, 'exam-action-${row.examId}')" style="border:none;background:transparent;cursor:pointer;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 256 256"><path d="M112,64a16,16,0,1,1,16,16A16,16,0,0,1,112,64Zm16,48a16,16,0,1,0,16,16A16,16,0,0,0,128,112Zm0,64a16,16,0,1,0,16,16A16,16,0,0,0,128,176Z"/></svg>
                </button>
                <div class="emp-action-menu" id="exam-action-${row.examId}" style="min-width: 140px;">
                    <a href="javascript:void(0)" onclick="openExamParticipants(${row.examId})"><i class="ph ph-users" style="margin-right:8px;"></i> Chi tiết</a>
                    <a href="javascript:void(0)" onclick="openExamBuilder(${row.examId})"><i class="ph ph-puzzle-piece" style="margin-right:8px;"></i> Cấu trúc</a>
                </div>
            </td>
        </tr>
    `).join('') : '<tr><td colspan="10" style="text-align:center; color:#94a3b8; padding:24px">Không tìm thấy bài thi nào.</td></tr>';
}

async function openExamBuilder(examId) {
    builderExamId = examId;
    document.getElementById('builderExamId').value = examId;
    
    const exam = loadedExamsList.find(e => e.examId === examId);
    document.getElementById('examBuilderTitle').textContent = `Xây dựng cấu trúc bài thi: ${exam ? exam.examTitle : ''}`;

    const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';

    if (!allQuestionPoolData.length) {
        try {
            allQuestionPoolData = await apiFetch(`${prefix}/questions-pool`);
        } catch (e) {
            showToast('Không tải được ngân hàng câu hỏi: ' + e.message, 'error');
        }
    }

    try {
        const questions = await apiFetch(`${prefix}/exams/${examId}/questions`);
        builderActiveExamQuestions = questions.map(q => ({
            questionId: q.questionId,
            questionText: q.questionText,
            questionType: q.questionType || 'MultipleChoice',
            points: q.points || 10
        }));
    } catch (e) {
        showToast('Không tải được câu hỏi của bài thi: ' + e.message, 'error');
        builderActiveExamQuestions = [];
    }

    renderExamBuilderPool();
    renderExamBuilderStructure();
    openModal('examBuilderModal');
}

function renderExamBuilderPool() {
    const keyword = (document.getElementById('examBuilderPoolSearch')?.value || '').trim().toLowerCase();
    
    const mcContainer = document.getElementById('builderPoolMCList');
    const essayContainer = document.getElementById('builderPoolEssayList');
    const fitbContainer = document.getElementById('builderPoolFITBList');

    if (!mcContainer || !essayContainer || !fitbContainer) return;

    let pool = allQuestionPoolData || [];
    if (keyword) {
        pool = pool.filter(q => String(q.questionText || '').toLowerCase().includes(keyword));
    }

    const existingIds = new Set(builderActiveExamQuestions.map(q => q.questionId));
    pool = pool.filter(q => !existingIds.has(q.questionId));

    const renderItem = (q) => `
        <div class="builder-item" draggable="true" ondragstart="handleExamDragStart(event, ${q.questionId}, '${q.questionText.replace(/'/g, "\\'")}', '${q.questionType}')" style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:6px; margin-bottom:6px; cursor:grab;">
            <div style="flex:1; font-size:12px; font-weight:600; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${libraryEscape(q.questionText)}
            </div>
            <button class="btn btn-secondary btn-sm" style="padding:2px 6px; font-size:11px; margin-left:8px;" onclick="addQuestionToExamStructure(${q.questionId})">➕</button>
        </div>
    `;

    const mcQuestions = pool.filter(q => q.questionType === 'MultipleChoice');
    const essayQuestions = pool.filter(q => q.questionType === 'Essay');
    const fitbQuestions = pool.filter(q => q.questionType === 'FillInTheBlank');

    mcContainer.innerHTML = mcQuestions.length ? mcQuestions.map(renderItem).join('') : '<div style="font-size:11px; color:#94a3b8; text-align:center; padding:12px;">Trống</div>';
    essayContainer.innerHTML = essayQuestions.length ? essayQuestions.map(renderItem).join('') : '<div style="font-size:11px; color:#94a3b8; text-align:center; padding:12px;">Trống</div>';
    fitbContainer.innerHTML = fitbQuestions.length ? fitbQuestions.map(renderItem).join('') : '<div style="font-size:11px; color:#94a3b8; text-align:center; padding:12px;">Trống</div>';
}

function renderExamBuilderStructure() {
    const list = document.getElementById('examBuilderStructureList');
    const emptyMsg = document.getElementById('examBuilderEmptyMessage');
    if (!list || !emptyMsg) return;

    if (!builderActiveExamQuestions.length) {
        list.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }

    emptyMsg.style.display = 'none';
    list.innerHTML = builderActiveExamQuestions.map((q, idx) => {
        const typeLabel = q.questionType === 'MultipleChoice' ? 'Trắc nghiệm' : q.questionType === 'Essay' ? 'Tự luận' : 'Điền từ';
        const typeBadge = q.questionType === 'MultipleChoice' ? 'badge-blue' : q.questionType === 'Essay' ? 'badge-purple' : 'badge-orange';
        return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 16px; background:#fff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.05)">
                <div style="flex:1; padding-right:16px;">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span style="font-weight:700; color:#475569; font-family:monospace; font-size:13px;">#${idx+1}</span>
                        <span class="badge ${typeBadge}" style="font-size:10px;">${typeLabel}</span>
                    </div>
                    <div style="font-weight:600; color:#1e293b; font-size:13px; margin-top:4px;">${libraryEscape(q.questionText)}</div>
                </div>
                <div style="display:flex; align-items:center; gap:12px;">
                    <div style="display:flex; align-items:center; gap:6px;">
                        <span style="font-size:11px; font-weight:600; color:#64748b;">Điểm:</span>
                        <input type="number" class="form-input" style="width:60px; height:28px; padding:2px 6px; font-size:12px; text-align:center;" value="${q.points}" onchange="updateQuestionPoints(${q.questionId}, this.value)">
                    </div>
                    <button class="btn btn-danger btn-sm" style="padding:4px 8px;" onclick="removeQuestionFromExamStructure(${q.questionId})">Gỡ</button>
                </div>
            </div>
        `;
    }).join('');
}

function updateQuestionPoints(questionId, value) {
    const val = parseFloat(value) || 0;
    const q = builderActiveExamQuestions.find(x => x.questionId === questionId);
    if (q) q.points = val;
}

function removeQuestionFromExamStructure(questionId) {
    builderActiveExamQuestions = builderActiveExamQuestions.filter(q => q.questionId !== questionId);
    renderExamBuilderPool();
    renderExamBuilderStructure();
}

function addQuestionToExamStructure(questionId) {
    const qPool = (allQuestionPoolData || []).find(x => x.questionId === questionId);
    if (!qPool) return;

    builderActiveExamQuestions.push({
        questionId: qPool.questionId,
        questionText: qPool.questionText,
        questionType: qPool.questionType || 'MultipleChoice',
        points: 10
    });

    renderExamBuilderPool();
    renderExamBuilderStructure();
}

function handleExamDragStart(e, id, text, type) {
    examDragData = { id, text, type };
    e.dataTransfer.setData('text/plain', id);
}
function handleExamDragOver(e) {
    e.preventDefault();
    if(e.currentTarget) e.currentTarget.classList.add('drop-zone-active');
}
function handleExamDragLeave(e) {
    if (e.currentTarget) e.currentTarget.classList.remove('drop-zone-active');
}
function handleExamDrop(e) {
    e.preventDefault();
    handleExamDragLeave(e);
    if (!examDragData) return;
    addQuestionToExamStructure(examDragData.id);
    examDragData = null;
}

async function saveExamStructureClick() {
    if (!builderExamId) return;

    try {
        const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
        const ids = builderActiveExamQuestions.map(q => q.questionId);
        await apiFetch(`${prefix}/exams/${builderExamId}/save-structure`, {
            method: 'POST',
            body: JSON.stringify(ids)
        });

        showToast('Lưu cấu trúc đề thi thành công.');
        closeModal('examBuilderModal');
        if (typeof loadDeptDocuments === 'function') await loadDeptDocuments();
        if (typeof loadExamsPageList === 'function') loadExamsPageList();
    } catch (e) {
        showToast('Lỗi lưu cấu trúc: ' + e.message, 'danger');
    }
}

function openCreateQuestionModal() {
    document.getElementById('questionEditModalTitle').textContent = 'Tạo câu hỏi mới';
    document.getElementById('editQuestionId').value = '';
    document.getElementById('editQuestionTypeInput').value = 'MultipleChoice';
    document.getElementById('editQuestionTextInput').value = '';
    document.getElementById('editQuestionDifficultyInput').value = 'Medium';
    
    document.getElementById('questionOptionsEditorRows').innerHTML = '';
    toggleQuestionOptionsEditor();
    
    addQuestionOptionEditorRow('', false);
    addQuestionOptionEditorRow('', false);
    
    openModal('questionPoolEditModal');
}

async function openEditQuestionModal(id) {
    document.getElementById('questionEditModalTitle').textContent = 'Chỉnh sửa câu hỏi';
    document.getElementById('editQuestionId').value = id;

    const q = (allQuestionPoolData || []).find(x => x.questionId === id);
    if (!q) return;

    document.getElementById('editQuestionTypeInput').value = q.questionType || 'MultipleChoice';
    document.getElementById('editQuestionTextInput').value = q.questionText || '';
    document.getElementById('editQuestionDifficultyInput').value = q.difficulty || 'Medium';

    const container = document.getElementById('questionOptionsEditorRows');
    container.innerHTML = '';
    
    toggleQuestionOptionsEditor();

    if (q.options && q.options.length) {
        q.options.forEach(o => {
            addQuestionOptionEditorRow(o.optionText, o.isCorrect);
        });
    } else {
        addQuestionOptionEditorRow('', false);
        addQuestionOptionEditorRow('', false);
    }

    openModal('questionPoolEditModal');
}

function toggleQuestionOptionsEditor() {
    const type = document.getElementById('editQuestionTypeInput').value;
    const area = document.getElementById('questionOptionsEditorArea');
    const label = document.getElementById('questionOptionsLabel');
    if (!area || !label) return;

    if (type === 'Essay') {
        area.style.display = 'none';
    } else {
        area.style.display = 'block';
        if (type === 'FillInTheBlank') {
            label.textContent = 'Các từ khóa đúng (Học viên điền đúng 1 trong các từ này sẽ được tính điểm)';
        } else {
            label.textContent = 'Các lựa chọn trả lời';
        }
    }
}

function addQuestionOptionEditorRow(text = '', isCorrect = false) {
    const container = document.getElementById('questionOptionsEditorRows');
    if (!container) return;

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '10px';
    row.style.alignItems = 'center';
    row.className = 'option-row';

    row.innerHTML = `
        <input type="checkbox" class="option-correct-cb" ${isCorrect ? 'checked' : ''} style="width:20px; height:20px; cursor:pointer;" title="Đúng/Sai">
        <input type="text" class="form-input option-text-input" style="flex:1;" value="${libraryEscape(text)}" placeholder="Nhập đáp án...">
        <button class="btn btn-danger btn-sm" onclick="this.parentElement.remove()" style="padding:6px 10px;">🗑️</button>
    `;
    container.appendChild(row);
}

async function submitQuestionPoolSave() {
    const id = document.getElementById('editQuestionId').value;
    const type = document.getElementById('editQuestionTypeInput').value;
    const text = document.getElementById('editQuestionTextInput').value;
    const difficulty = document.getElementById('editQuestionDifficultyInput').value;

    if (!text.trim()) {
        return showToast('Vui lòng nhập nội dung câu hỏi!', 'warning');
    }

    const options = [];
    if (type !== 'Essay') {
        const rows = document.querySelectorAll('#questionOptionsEditorRows .option-row');
        rows.forEach(r => {
            const cb = r.querySelector('.option-correct-cb');
            const txt = r.querySelector('.option-text-input');
            if (txt && txt.value.trim()) {
                options.push({
                    optionText: txt.value.trim(),
                    isCorrect: cb ? cb.checked : false
                });
            }
        });

        if (options.length === 0) {
            return showToast('Vui lòng nhập ít nhất 1 đáp án/từ khóa đúng!', 'warning');
        }
        
        if (type === 'MultipleChoice' && !options.some(o => o.isCorrect)) {
            return showToast('Vui lòng chọn ít nhất 1 đáp án đúng làm Key!', 'warning');
        }
    }

    const body = {
        questionText: text.trim(),
        questionType: type,
        difficulty: difficulty,
        options: options
    };

    try {
        const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
        if (id) {
            await apiFetch(`${prefix}/questions-pool/${id}`, {
                method: 'PUT',
                body: JSON.stringify(body)
            });
            showToast('Cập nhật câu hỏi thành công.');
        } else {
            await apiFetch(`${prefix}/questions-pool`, {
                method: 'POST',
                body: JSON.stringify(body)
            });
            showToast('Tạo câu hỏi mới thành công.');
        }

        closeModal('questionPoolEditModal');
        if (typeof loadDeptDocuments === 'function') await loadDeptDocuments();
        if (typeof loadExamsPageList === 'function') loadExamsPageList();
    } catch (e) {
        showToast('Lỗi lưu câu hỏi: ' + e.message, 'danger');
    }
}

async function deleteQuestion(id) {
    if (!confirm('Bạn có chắc chắn muốn xóa câu hỏi này khỏi Ngân hàng câu hỏi? Điều này cũng sẽ gỡ câu hỏi khỏi tất cả các bài thi hiện có.')) return;

    try {
        const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
        await apiFetch(`${prefix}/questions-pool/${id}`, {
            method: 'DELETE'
        });
        showToast('Đã xóa câu hỏi khỏi Ngân hàng.');
        if (typeof loadDeptDocuments === 'function') await loadDeptDocuments();
        if (typeof loadExamsPageList === 'function') loadExamsPageList();
    } catch (e) {
        showToast('Lỗi xóa câu hỏi: ' + e.message, 'danger');
    }
}

function switchQuestionSubTab(type) {
    currentQuestionTypeFilter = type;
    const buttons = {
        all: 'qSubTabAll',
        MultipleChoice: 'qSubTabMC',
        Essay: 'qSubTabEssay',
        FillInTheBlank: 'qSubTabFITB'
    };
    Object.entries(buttons).forEach(([key, id]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = key === type ? 'btn btn-primary btn-sm question-sub-tab' : 'btn btn-secondary btn-sm question-sub-tab';
    });
    if (typeof renderDeptDocuments === 'function') renderDeptDocuments();
}

async function openExamParticipants(examId, initialFilter = '') {
    const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
    
    const exam = loadedExamsList.find(e => e.examId === examId);
    document.getElementById('participantsModalTitle').textContent = `Chi tiết kết quả thi: ${exam ? exam.examTitle : ''}`;
    
    document.getElementById('participantsSearch').value = '';
    document.getElementById('participantsStatusFilter').value = initialFilter;
    document.getElementById('participantsTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px;"><span class="spinner-small"></span> Đang tải...</td></tr>';
    
    openModal('examParticipantsModal');
    
    try {
        const data = await apiFetch(`${prefix}/exams/${examId}/participants`);
        loadedParticipants = data || [];
        renderParticipantsList();
    } catch (e) {
        showToast('Không tải được danh sách kết quả: ' + e.message, 'danger');
        closeModal('examParticipantsModal');
    }
}

function renderParticipantsList() {
    const searchVal = (document.getElementById('participantsSearch')?.value || '').trim().toLowerCase();
    const statusVal = document.getElementById('participantsStatusFilter')?.value || '';
    const tbody = document.getElementById('participantsTableBody');
    if (!tbody) return;
    
    let filtered = loadedParticipants;
    if (searchVal) {
        filtered = filtered.filter(p => String(p.fullName || '').toLowerCase().includes(searchVal) || String(p.employeeCode || '').toLowerCase().includes(searchVal));
    }
    if (statusVal) {
        filtered = filtered.filter(p => p.statusText === statusVal);
    }
    
    tbody.innerHTML = filtered.length ? filtered.map(p => {
        const scoreText = p.score !== null && p.score !== undefined ? `${p.score}%` : '--';
        const dateText = p.endTime ? fmtDateTime(p.endTime) : '--';
        
        let badgeClass = 'badge-secondary';
        if (p.statusClass === 'success') badgeClass = 'badge-success';
        if (p.statusClass === 'danger') badgeClass = 'badge-danger';
        if (p.statusClass === 'warning') badgeClass = 'badge-info';

        return `
            <tr>
                <td style="font-family:monospace; color:#64748b">${libraryEscape(p.employeeCode || '--')}</td>
                <td><strong>${libraryEscape(p.fullName)}</strong></td>
                <td><span class="badge badge-blue" style="background:#eff6ff; color:#1d4ed8">${libraryEscape(p.departmentName)}</span></td>
                <td style="font-weight:700">${scoreText}</td>
                <td><span class="badge ${badgeClass}">${p.statusText}</span></td>
                <td style="font-size:12px; color:#64748b">${dateText}</td>
            </tr>`;
    }).join('') : '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:24px">Không có kết quả nào phù hợp.</td></tr>';
}

function openCreateExamModal() {
    const eId = document.getElementById('libraryExamId'); if (eId) eId.value = '';
    const eTitle = document.getElementById('libraryExamTitleInput'); if (eTitle) eTitle.value = '';
    const eLevel = document.getElementById('libraryExamLevelInput'); if (eLevel) eLevel.value = '';
    const eDuration = document.getElementById('libraryExamDurationInput'); if (eDuration) eDuration.value = 30;
    const ePass = document.getElementById('libraryExamPassScoreInput'); if (ePass) ePass.value = 50;
    const eMax = document.getElementById('libraryExamMaxAttemptsInput'); if (eMax) eMax.value = '';
    const eStart = document.getElementById('libraryExamStartDateInput'); if (eStart) eStart.value = '';
    const eEnd = document.getElementById('libraryExamEndDateInput'); if (eEnd) eEnd.value = '';
    
    const deptInput = document.getElementById('libraryExamTargetDeptInput');
    if (deptInput) {
        const prefix = (window.location.pathname.toLowerCase().includes('/it') || window.location.pathname.toLowerCase().includes('/it/')) ? '/api/it' : '/api/hr';
        apiFetch(`${prefix}/departments`)
            .then(depts => {
                deptInput.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + 
                    depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
            })
            .catch(err => console.error(err));
    }
    
    if (typeof populateLessonsDropdown === 'function') {
        populateLessonsDropdown('libraryExamLessonAI');
    }
    
    openModal('libraryExamModal');
}



document.addEventListener('DOMContentLoaded', init);