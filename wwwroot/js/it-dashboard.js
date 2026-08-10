let departments = [];
let userChart = null;
let selectedUserIds = new Set();
let availableRoles = [];
let permissionTargetUsers = [];
let loadedPermissions = [];
let loadedSettings = [];
let loadedSchedules = [];
let scheduleCourseOptions = [];
let activePermissionBoard = [];
let currentPermissionTarget = { type: 'role', id: null };
let currentModuleId = null;
let currentUserPermissionKeys = new Set();
let documentLibraryData = { courses: [], modules: [], lessons: [], exams: [], questions: [] };
let currentLibraryTab = 'modules';
let lastGeneratedQuestions = [];
let isLessonVideoDeleted = false;
let allQuestionPoolData = [];
let currentQuestionTypeFilter = 'all';

const pagePermissionMap = {
    overview: 'dashboard.view',
    users: 'users.manage',
    departments: 'departments.manage',
    courses: 'courses.manage',
    documents: 'content.documents.manage',
    schedules: 'schedules.manage',
    categories: 'categories.manage',
    faqs: 'faqs.manage',
    analytics: 'analytics.view',
    auditlogs: 'auditlogs.view',
    cheatinglogs: 'auditlogs.view',
    backup: 'backup.manage',
    permissions: 'permissions.manage',
    newsletter: 'newsletter.manage',
    settings: 'settings.manage',
    approvals: 'content.documents.manage',
    attendance: 'schedules.manage'
};

const permissionVisualMap = {
    'dashboard.view': { icon: '🏠', accent: '#2563eb' },
    'users.manage': { icon: '👤', accent: '#06b6d4' },
    'departments.manage': { icon: '🏢', accent: '#14b8a6' },
    'courses.manage': { icon: '📚', accent: '#3b82f6' },
    'course.levels.manage': { icon: '🎚️', accent: '#8b5cf6' },
    'content.modules.manage': { icon: '🧩', accent: '#10b981' },
    'content.lessons.manage': { icon: '📝', accent: '#22c55e' },
    'content.documents.manage': { icon: '📎', accent: '#0ea5e9' },
    'content.quizzes.manage': { icon: '❓', accent: '#f59e0b' },
    'categories.manage': { icon: '🏷️', accent: '#a855f7' },
    'faqs.manage': { icon: '💡', accent: '#ec4899' },
    'jobtitles.manage': { icon: '🪪', accent: '#64748b' },
    'schedules.manage': { icon: '🗓️', accent: '#ef4444' },
    'analytics.view': { icon: '📊', accent: '#2563eb' },
    'reports.export': { icon: '📤', accent: '#0891b2' },
    'auditlogs.view': { icon: '📋', accent: '#f97316' },
    'backup.manage': { icon: '💾', accent: '#8b5cf6' },
    'permissions.manage': { icon: '🔑', accent: '#eab308' },
    'newsletter.manage': { icon: '📧', accent: '#ec4899' },
    'settings.manage': { icon: '⚙️', accent: '#475569' },
    'system.admin': { icon: '👑', accent: '#dc2626' }
};

const chartValuePlugin = {
    id: 'chartValuePlugin',
    afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        ctx.save();
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = isDark ? '#E8EDF5' : '#334155';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            meta.data.forEach((element, index) => {
                const value = dataset.data[index];
                if (value === null || value === undefined) return;
                const pos = element.tooltipPosition();
                ctx.fillText(String(value), pos.x, Math.max(14, pos.y - 6));
            });
        });
        ctx.restore();
    }
};

if (window.Chart && Chart.registry && Chart.registry.plugins && !Chart.registry.plugins.get('chartValuePlugin')) {
    Chart.register(chartValuePlugin);
} else if (window.Chart && !Chart.registry) {
    // Fallback for older Chart.js
    Chart.register(chartValuePlugin);
}

async function refreshDepartmentsDropdown() {
    try {
        departments = await apiFetch('/api/it/departments');
        loadedDepartmentsList = departments || [];
        const opts = loadedDepartmentsList.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
        ['newDepartment', 'bulkDeptSel', 'editDepartment', 'courseModalTargetDept'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '<option value="">-- Chọn / Phân bổ sau --</option>' + opts;
        });
        ['examTargetDeptInput', 'editExamTargetDeptInput', 'libraryExamTargetDeptInput', 'scheduleDeptInput'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + opts;
        });
    } catch(e) {
        departments = [];
    }
}

async function refreshRoles() {
    try {
        availableRoles = await apiFetch('/api/it/roles');
        const roleSelect = document.getElementById('permissionRoleTarget');
        if (roleSelect) {
            roleSelect.innerHTML = availableRoles.map(r => `<option value="${r.roleId}">${r.roleName}</option>`).join('');
            if (!currentPermissionTarget.id && availableRoles.length) currentPermissionTarget.id = availableRoles[0].roleId;
        }
    } catch(e) { availableRoles = []; }
}

async function refreshPermissionUsers() {
    try {
        permissionTargetUsers = await apiFetch('/api/it/permission-target-users');
        const userSelect = document.getElementById('permissionUserTarget');
        if (userSelect) {
            userSelect.innerHTML = permissionTargetUsers.map(u => `<option value="${u.userId}">${u.fullName || u.username}</option>`).join('');
        }
    } catch (e) { permissionTargetUsers = []; }
}

async function refreshMyPermissionProfile() {
    try {
        const data = await apiFetch('/api/it/my-permissions');
        currentUserPermissionKeys = new Set((data.permissions || []).map(p => String(p).toLowerCase()));
        applyPermissionVisibility();
    } catch (e) {
        currentUserPermissionKeys = new Set();
        applyPermissionVisibility();
    }
}

function hasPermission(key) {
    if (!key) return true;
    return currentUserPermissionKeys.has(String(key).toLowerCase());
}

function applyPermissionVisibility() {
    document.querySelectorAll('[data-permission]').forEach(el => {
        const allowed = hasPermission(el.getAttribute('data-permission'));
        el.style.display = allowed ? '' : 'none';
    });
    Object.entries(pagePermissionMap).forEach(([page, permissionKey]) => {
        const section = document.getElementById(page);
        if (!section) return;
        section.dataset.allowed = hasPermission(permissionKey) ? 'true' : 'false';
    });
    document.querySelectorAll('.nav-section-label').forEach(label => {
        const nextList = label.nextElementSibling;
        if (!nextList || nextList.tagName !== 'UL') return;
        const hasVisibleItems = Array.from(nextList.querySelectorAll('.nav-item')).some(item => item.offsetParent !== null);
        label.style.display = hasVisibleItems ? '' : 'none';
        nextList.style.display = hasVisibleItems ? '' : 'none';
    });
}

async function init() {
    console.log('IT Dashboard: Initializing...');
    try {
        await Promise.all([
            refreshDepartmentsDropdown().catch(e => console.error('Error refreshing depts:', e)),
            refreshRoles().catch(e => console.error('Error refreshing roles:', e)),
            refreshPermissionUsers().catch(e => console.error('Error refreshing permission users:', e)),
            refreshMyPermissionProfile().catch(e => console.error('Error refreshing permissions:', e))
        ]);
    } catch (e) {
        console.error('IT Dashboard: critical init failed, forcing overview navigation:', e);
    } finally {
        let path = window.location.pathname.replace('/IT', '').replace(/^\/+/, '');
        let startPage = path ? path.toLowerCase() : 'overview';
        if (startPage === 'categorycreate' || startPage.startsWith('categoryedit')) return;
        // Chuẩn hóa URL: nếu đang ở /IT, đổi thành /IT/overview
        if (!path || path === '') {
            try { window.history.replaceState(null, '', '/IT/overview'); } catch(e) {}
        }
        navigate(startPage, false);
    }
}

window.addEventListener('popstate', () => {
    let path = window.location.pathname.replace('/IT', '').replace(/^\/+/, '');
    let startPage = path ? path.toLowerCase() : 'overview';
    if (startPage === 'categorycreate' || startPage.startsWith('categoryedit')) return;
    navigate(startPage, false);
});

function navigate(page, pushState = true) {
    // Luôn update URL trước (cả khi bị từ chối permission, để URL đồng bộ)
    if (pushState && window.location.pathname !== `/IT/${page}`) {
        try { window.history.pushState(null, '', `/IT/${page}`); } catch(e) { console.warn('pushState failed:', e); }
    }

    if (pagePermissionMap[page] && !hasPermission(pagePermissionMap[page])) {
        console.warn('Permission denied for page:', page);
        // Hiện thông báo an toàn không dùng Swal
        const existing = document.getElementById('_perm_toast');
        if (!existing) {
            const t = document.createElement('div');
            t.id = '_perm_toast';
            t.style.cssText = 'position:fixed;bottom:24px;right:24px;background:#f59e0b;color:#fff;padding:12px 20px;border-radius:12px;font-size:13px;font-weight:600;z-index:9999;';
            t.textContent = 'Tài khoản chưa được cấp quyền để mở chức năng đó.';
            document.body.appendChild(t);
            setTimeout(() => t.remove(), 3500);
        }
        return;
    }

    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        // Ưu tiên data-nav-page attribute (chuẩn)
        const navPage = link.getAttribute('data-nav-page');
        if (navPage && navPage === page) {
            link.classList.add('active');
            return;
        }
        // Fallback: parse onclick string
        const onclickAttr = link.getAttribute('onclick');
        if (onclickAttr && onclickAttr.includes(`navigate('${page}')`)) {
            link.classList.add('active');
        } else if (page === 'overview' && link.getAttribute('href') && 
                   (link.getAttribute('href') === '/IT' || link.getAttribute('href') === '/IT/overview')) {
            link.classList.add('active');
        }
    });

    const pageTitles = {
        "overview": { title: "Tổng quan hệ thống", sub: "Giám sát và quản lý hạ tầng LMS" },
        "users": { title: "Quản lý người dùng", sub: "Tìm kiếm, thêm mới và quản lý tài khoản" },
        "courses": { title: "Quản lý khóa học", sub: "Cấu hình và kiểm soát nội dung khóa học" },
        "documents": { title: "Kho tài liệu", sub: "Quản lý kho chương, bài học và quiz toàn hệ thống" },
        "schedules": { title: "Quản lý lịch học", sub: "Thêm, sửa và xóa lịch học offline cho nhân viên" },
        "departments": { title: "Quản lý phòng ban", sub: "Tổ chức cơ cấu nhân sự" },
        "auditlogs": { title: "Nhật ký hoạt động", sub: "Theo dõi biến động và lịch sử hệ thống" },
        "cheatinglogs": { title: "Giám sát thi cử & Chống gian lận", sub: "Xem nhật ký phát hiện vi phạm quy chế thi cử bởi AI" },
        "jobtitles": { title: "Quản lý Chức Danh", sub: "CRUD chức danh nhân viên trong tổ chức" },
        "exports": { title: "Xuất Báo Cáo Excel", sub: "Tải xuống báo cáo nhân viên, đào tạo và kết quả kiểm tra" },
        "categories": { title: "Quản lý Chương trình đào tạo", sub: "Phân loại khóa học theo chuyên môn phòng ban và điều lệ chung toàn công ty" },
        "faqs": { title: "Quản lý FAQ", sub: "Câu hỏi thường gặp" },
        "analytics": { title: "Phân tích nâng cao", sub: "Biểu đồ thống kê chi tiết toàn hệ thống" },
        "backup": { title: "Backup hệ thống", sub: "Tạo và theo dõi lịch sử sao lưu dữ liệu" },
        "permissions": { title: "Phân quyền", sub: "Xem và quản lý quyền hạn theo vai trò" },
        "newsletter": { title: "Newsletter", sub: "Quản lý đăng ký nhận thông báo" },
        "settings": { title: "Cài đặt hệ thống", sub: "Quản lý tham số cấu hình LMS" },
        "approvals": { title: "Phê duyệt tài liệu", sub: "Xem xét và phê duyệt nội dung đào tạo" },
        "attendance": { title: "Quản lý điểm danh", sub: "Theo dõi lịch sử điểm danh toàn hệ thống" },
        "exams": { title: "Quản lý bài thi", sub: "Thống kê kết quả thi & Thiết lập cấu trúc đề thi kéo thả" }
    };

    if (pageTitles[page]) {
        const titleEl = document.getElementById('pageTitle');
        const subEl = document.getElementById('pageSubtitle');
        if (titleEl) titleEl.textContent = pageTitles[page].title;
        if (subEl) subEl.textContent = pageTitles[page].sub;
    }

    // Inject hoặc xóa nút "+ Tạo bài thi mới" trong page header
    const headerInline = document.getElementById('pageHeaderInline');
    const existingExamCta = document.getElementById('examHeaderCta');
    if (existingExamCta) existingExamCta.remove();
    if (page === 'exams' && headerInline) {
        const ctaBtn = document.createElement('button');
        ctaBtn.id = 'examHeaderCta';
        ctaBtn.className = 'btn btn-primary';
        // Dùng position:absolute để không làm vỡ layout dọc (breadcrumb → title → subtitle)
        ctaBtn.style.cssText = 'position:absolute; right:0; top:50%; transform:translateY(-50%); border-radius:999px; font-size:13px; font-weight:600; padding:8px 20px; white-space:nowrap; z-index:10;';
        ctaBtn.innerHTML = '+ Tạo bài thi mới';
        ctaBtn.onclick = openCreateExamModal;
        headerInline.style.position = 'relative';
        headerInline.appendChild(ctaBtn);
    } else if (headerInline) {
        headerInline.style.position = '';
    }

    document.querySelectorAll('.page-section').forEach(s => s.style.display = s.id === page ? '' : 'none');
    
    // Tự động cuộn lên đầu trang khi chuyển mục
    const scrollContainer = document.querySelector('.main-content');
    if (scrollContainer) {
        scrollContainer.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (page === 'overview') loadOverview();
    else if (page === 'users') loadUsers();
    else if (page === 'courses') loadItCourses();
    else if (page === 'documents') loadDocumentLibrary();
    else if (page === 'schedules') loadSchedules();
    else if (page === 'departments') loadItDepartments();
    else if (page === 'auditlogs') loadAuditLogs();
    else if (page === 'cheatinglogs') loadCheatingLogs();
    else if (page === 'jobtitles') loadJobTitles();
    else if (page === 'categories') loadCategories();
    else if (page === 'faqs') loadFaqs();
    else if (page === 'analytics') loadAnalytics();
    else if (page === 'backup') loadBackupLogs();
    else if (page === 'permissions') loadPermissions();
    else if (page === 'newsletter') loadNewsletter();
    else if (page === 'settings') loadSettings();
    else if (page === 'approvals') loadApprovals();
    else if (page === 'attendance') {
        loadAttendanceEvents();
        loadAttendanceList();
    }
    else if (page === 'exams') loadExamsPageList();
}

function libraryEscape(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function loadDocumentLibrary() {
    try {
        const data = await apiFetch('/api/it/content-library');
        documentLibraryData = {
            courses: data.courses || [],
            modules: data.modules || [],
            lessons: data.lessons || [],
            exams: data.exams || [],
            questions: data.questions || []
        };
        allQuestionPoolData = documentLibraryData.questions || [];
        // Refresh department list if empty
        if (!loadedDepartmentsList || !loadedDepartmentsList.length) {
            const depts = await apiFetch('/api/it/departments');
            loadedDepartmentsList = depts;
        }
        renderDocumentLibraryFilters();
        renderDocumentLibraryStats();
        renderDocumentLibrary();
    } catch (e) {
        document.getElementById('documentLibraryHead').innerHTML = '';
        document.getElementById('documentLibraryTable').innerHTML = `<tr><td colspan="6" style="text-align:center;color:#ef4444;padding:24px">Không tải được kho tài liệu: ${libraryEscape(e.message)}</td></tr>`;
    }
}

function renderDocumentLibraryFilters() {
    const deptFilter = document.getElementById('libraryDeptFilter');
    if (!deptFilter) return;
    const currentValue = deptFilter.value;
    deptFilter.innerHTML = '<option value="">Tất cả phòng ban</option>' + (loadedDepartmentsList || []).map(d => `
        <option value="${d.departmentId}">${libraryEscape(d.departmentName || d.name)}</option>
    `).join('');
    deptFilter.value = currentValue;
    
    const courseFilter = document.getElementById('libraryCourseFilter');
    if (courseFilter) {
        const currentCourse = courseFilter.value;
        courseFilter.innerHTML = '<option value="">Tất cả khóa học</option>' + (documentLibraryData.courses || []).map(c => {
            const code = c.courseCode || c.CourseCode || '';
            return `<option value="${c.id || c.courseId}">${libraryEscape(c.title || c.courseName)}${code ? ` (${code})` : ''}</option>`;
        }).join('');
        courseFilter.value = currentCourse;
    }
}

function renderDocumentLibraryStats() {
    const qCount = document.getElementById('libraryQuestionsCount');
    const mCount = document.getElementById('libraryModulesCount');
    const lCount = document.getElementById('libraryLessonsCount');
    const eCount = document.getElementById('libraryExamsCount');
    
    if (mCount) mCount.textContent = documentLibraryData.modules.length;
    if (lCount) lCount.textContent = documentLibraryData.lessons.length;
    if (eCount) eCount.textContent = documentLibraryData.exams.length;
    if (qCount) qCount.textContent = (documentLibraryData.questions || []).length;
}

function switchLibraryTab(tab) {
    currentLibraryTab = tab;
    const tabs = {
        modules: 'libraryTabModules',
        lessons: 'libraryTabLessons',
        exams: 'libraryTabExams',
        questions: 'libraryTabQuestions'
    };
    Object.entries(tabs).forEach(([key, id]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = key === tab ? 'library-tab active' : 'library-tab';
    });

    const subTabsEl = document.getElementById('questionsSubTabs');
    if (subTabsEl) {
        subTabsEl.style.display = tab === 'questions' ? 'flex' : 'none';
    }

    renderDocumentLibrary();
}

function getFilteredLibraryRows() {
    const keyword = (document.getElementById('librarySearch')?.value || '').trim().toLowerCase();
    const deptId = document.getElementById('libraryDeptFilter')?.value || '';
    const courseId = document.getElementById('libraryCourseFilter')?.value || '';
    let rows = documentLibraryData[currentLibraryTab] || [];
    
    if (currentLibraryTab === 'questions') {
        if (currentQuestionTypeFilter !== 'all') {
            rows = rows.filter(q => q.questionType === currentQuestionTypeFilter);
        }
    }
    
    return rows.filter(row => {
        if (currentLibraryTab !== 'questions') {
            const rowDept = String(row.targetDepartmentId || row.ownerDeptId || row.departmentId || '');
            const matchesDept = !deptId || rowDept === deptId;
            const matchesCourse = !courseId || String(row.courseId || row.ownerCourseId || '') === courseId;
            if (!matchesDept || !matchesCourse) return false;
        }
        
        if (!keyword) return true;

        return [
            row.title,
            row.examTitle,
            row.courseTitle,
            row.courseCode,
            row.moduleTitle,
            row.contentType,
            row.questionText
        ].some(value => String(value || '').toLowerCase().includes(keyword));
    });
}

function renderDocumentLibrary() {
    const createBtn = document.getElementById('libraryCreateBtn');
    if (createBtn) {
        createBtn.textContent = currentLibraryTab === 'modules' ? '➕ Tạo Chương Mới' : currentLibraryTab === 'lessons' ? '➕ Tạo Bài Học Mới' : currentLibraryTab === 'exams' ? '➕ Tạo Quiz Mới' : '➕ Tạo Câu Hỏi Mới';
    }

    const rows = getFilteredLibraryRows();
    const head = document.getElementById('documentLibraryHead');
    const body = document.getElementById('documentLibraryTable');
    if (!head || !body) return;

    if (currentLibraryTab === 'modules') {
        head.innerHTML = '<tr><th>ID</th><th>Tên chương</th><th>Level</th><th>Sử dụng trong</th><th>Bài học</th><th>Thao tác</th></tr>';
        body.innerHTML = rows.length ? rows.map(row => `
            <tr>
                <td style="padding-top:14px; padding-bottom:14px;">${row.moduleId}</td>
                <td style="padding-top:14px; padding-bottom:14px;"><strong>${libraryEscape(row.title)}</strong></td>
                <td style="padding-top:14px; padding-bottom:14px;">${row.level ? `<span class="badge badge-info">Level ${row.level}</span>` : '<span style="color:#94a3b8">--</span>'}</td>
                <td style="padding-top:14px; padding-bottom:14px;">${row.courseTitle ? `<span class="badge badge-blue" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe">${libraryEscape(row.courseTitle)}${row.courseCode || row.CourseCode ? ` (${row.courseCode || row.CourseCode})` : ''}</span>` : (row.deptName || row.categoryName || '<span style="color:#94a3b8">Hệ thống</span>')}</td>
                <td style="padding-top:14px; padding-bottom:14px;">${row.lessonsCount || 0}</td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div class="exam-action-wrap" style="justify-content:flex-end;">
                        <button class="btn btn-primary btn-sm" style="border-radius:999px; padding:6px 16px;" onclick="previewModuleLessons(${row.moduleId})">Xem</button>
                        <div class="exam-action-wrap" style="position:relative;">
                            <button class="exam-dot-btn" onclick="toggleExamDropdown(event, 'mod-dd-${row.moduleId}')" title="Thao tác">⋯</button>
                            <div class="exam-dropdown-menu" id="mod-dd-${row.moduleId}">
                                <button class="exam-dropdown-item" onclick="openEditModuleModal(${row.moduleId}); closeAllExamDropdowns();"><i class="ph ph-pencil-simple"></i> Sửa</button>
                                <button class="exam-dropdown-item danger" onclick="deleteModule(${row.moduleId}); closeAllExamDropdowns();"><i class="ph ph-trash"></i> Xóa</button>
                            </div>
                        </div>
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">Chưa có chương nào.</td></tr>';
        return;
    }

    if (currentLibraryTab === 'lessons') {
        head.innerHTML = '<tr><th>ID</th><th>Tên bài học</th><th>Thuộc chương</th><th>Khóa học</th><th>Tài liệu</th><th>Thao tác</th></tr>';
        body.innerHTML = rows.length ? rows.map(row => {
            const attachments = row.attachmentsCount ? `<span class="badge badge-blue">${row.attachmentsCount} tài liệu</span>` : '<span style="color:#94a3b8">Chưa có</span>';
            const video = row.videoUrl ? '<span class="badge badge-info">Video</span>' : '';
            const type = row.contentType ? `<span class="badge badge-purple">${libraryEscape(row.contentType)}</span>` : '';
            return `
            <tr>
                <td style="padding-top:14px; padding-bottom:14px;">${row.lessonId}</td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <strong>${libraryEscape(row.title)}</strong>
                    <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
                        ${row.level ? `<span class="badge badge-info">Level ${row.level}</span>` : ''}
                        ${type}
                        ${video}
                    </div>
                </td>
                <td style="padding-top:14px; padding-bottom:14px;">${libraryEscape(row.moduleTitle || 'Chưa gán')}</td>
                <td style="padding-top:14px; padding-bottom:14px;"><span class="badge badge-blue">${libraryEscape(row.courseTitle || 'Chưa gán khóa học')}${row.courseCode || row.CourseCode ? ` (${row.courseCode || row.CourseCode})` : ''}</span></td>
                <td style="padding-top:14px; padding-bottom:14px;">${attachments}</td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div class="exam-action-wrap" style="justify-content:flex-end;">
                        <button class="btn btn-primary btn-sm" style="border-radius:999px; padding:6px 16px;" onclick="previewLessonContent(${row.lessonId})">Xem</button>
                        <div class="exam-action-wrap" style="position:relative;">
                            <button class="exam-dot-btn" onclick="toggleExamDropdown(event, 'les-dd-${row.lessonId}')" title="Thao tác">⋯</button>
                            <div class="exam-dropdown-menu" id="les-dd-${row.lessonId}">
                                <button class="exam-dropdown-item" onclick="openEditLessonModal(${row.lessonId}); closeAllExamDropdowns();"><i class="ph ph-pencil-simple"></i> Sửa</button>
                                <button class="exam-dropdown-item danger" onclick="deleteLesson(${row.lessonId}); closeAllExamDropdowns();"><i class="ph ph-trash"></i> Xóa</button>
                            </div>
                        </div>
                    </div>
                </td>
            </tr>`;
        }).join('') : '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">Chưa có bài học nào.</td></tr>';
        return;
    }

    if (currentLibraryTab === 'questions') {
        head.innerHTML = '<tr><th style="width:50px">ID</th><th>Nội dung câu hỏi</th><th style="width:150px">Phân loại</th><th style="width:100px">Độ khó</th><th style="width:240px; text-align:right">Thao tác</th></tr>';
        body.innerHTML = rows.length ? rows.map(row => {
            let optionsText = '';
            if (row.questionType === 'MultipleChoice' && row.options) {
                optionsText = `<div style="margin-top:6px; font-size:12px; color:#475569">
                    ${row.options.map(o => `<span style="margin-right:12px; padding:2px 6px; border-radius:4px; background:${o.isCorrect ? '#dcfce7; color:#166534' : '#f1f5f9; color:#475569'}">${o.isCorrect ? '✓ ' : ''}${libraryEscape(o.optionText)}</span>`).join('')}
                </div>`;
            } else if (row.questionType === 'FillInTheBlank' && row.options) {
                const correctAnswers = row.options.filter(o => o.isCorrect).map(o => o.optionText);
                optionsText = `<div style="margin-top:6px; font-size:12px; color:#4a044e">
                    <strong>Từ khóa đúng:</strong> <span style="background:#fdf4ff; border:1px dashed #e879f9; padding:2px 6px; border-radius:4px">${libraryEscape(correctAnswers.join(' / '))}</span>
                </div>`;
            } else if (row.questionType === 'Essay') {
                optionsText = `<div style="margin-top:6px; font-size:12px; color:#475569">
                    <em>(Học viên sẽ nhập văn bản tự luận khi làm bài)</em>
                </div>`;
            }

            const typeLabel = row.questionType === 'MultipleChoice' ? 'Trắc nghiệm' : row.questionType === 'Essay' ? 'Tự luận' : 'Điền từ';
            const typeIcon = row.questionType === 'MultipleChoice' ? '☑️' : row.questionType === 'Essay' ? '✍️' : '✏️';

            return `
            <tr>
                <td style="color:#64748b; font-family:monospace; padding-top:14px; padding-bottom:14px;">${row.questionId}</td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <strong>${libraryEscape(row.questionText)}</strong>
                    ${optionsText}
                </td>
                <td style="padding-top:14px; padding-bottom:14px;"><span class="badge badge-info">${typeIcon} ${typeLabel}</span></td>
                <td style="padding-top:14px; padding-bottom:14px;"><span class="badge badge-secondary">${row.difficulty || 'Medium'}</span></td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div class="exam-action-wrap" style="justify-content:flex-end;">
                        <button class="btn btn-primary btn-sm" style="border-radius:999px; padding:6px 16px;" onclick="openEditQuestionModal(${row.questionId})">Xem</button>
                        <div class="exam-action-wrap" style="position:relative;">
                            <button class="exam-dot-btn" onclick="toggleExamDropdown(event, 'que-dd-${row.questionId}')" title="Thao tác">⋯</button>
                            <div class="exam-dropdown-menu" id="que-dd-${row.questionId}">
                                <button class="exam-dropdown-item" onclick="openEditQuestionModal(${row.questionId}); closeAllExamDropdowns();"><i class="ph ph-pencil-simple"></i> Sửa</button>
                                <button class="exam-dropdown-item danger" onclick="deleteQuestion(${row.questionId}); closeAllExamDropdowns();"><i class="ph ph-trash"></i> Xóa</button>
                            </div>
                        </div>
                    </div>
                </td>
            </tr>`;
        }).join('') : '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:24px">Chưa có câu hỏi nào. Quý khách vui lòng nhấn "Tạo Câu Hỏi Mới" ở trên.</td></tr>';
        return;
    }

    if (currentLibraryTab === 'exams') {
        head.innerHTML = '<tr><th style="width:50px">ID</th><th>Tiêu đề Quiz</th><th style="width:100px">Level</th><th>Sử dụng trong</th><th style="width:200px">Cấu hình</th><th style="width:240px; text-align:right">Thao tác</th></tr>';
        body.innerHTML = rows.length ? rows.map(row => `
            <tr>
                <td style="color:#64748b; font-family:monospace; padding-top:14px; padding-bottom:14px;">${row.examId}</td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div style="font-weight:700; color:#1e293b">${libraryEscape(row.examTitle)}</div>
                    <div style="font-size:12px; color:#9CA3AF; margin-top:2px">Cập nhật: ${fmtDate(row.createdAt)}</div>
                </td>
                <td style="padding-top:14px; padding-bottom:14px;">${row.level ? `<span class="badge badge-info" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd">Level ${row.level}</span>` : '<span style="color:#94a3b8">--</span>'}</td>
                <td style="padding-top:14px; padding-bottom:14px;"><span class="badge" style="background:#fff7ed; color:#c2410c; border:1px solid #ffedd5">${libraryEscape(row.courseTitle || 'Chưa gán')}${row.courseCode || row.CourseCode ? ` (${row.courseCode || row.CourseCode})` : ''}</span></td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <span class="badge badge-info" style="font-size:11px; padding:4px 8px; border-radius:4px" title="Thời gian">${row.durationMinutes || 0} phút</span>
                        <span class="badge badge-purple" style="font-size:11px; padding:4px 8px; border-radius:4px" title="Điểm đỗ">Đỗ ${row.passScore || 0}</span>
                        <span class="badge badge-blue" style="font-size:11px; padding:4px 8px; border-radius:4px; cursor:pointer" onclick="openExamQuestionsManagementModal(${row.examId})" title="Quản lý câu hỏi">📂 ${row.questionsCount || 0} câu</span>
                    </div>
                </td>
                <td style="padding-top:14px; padding-bottom:14px;">
                    <div class="exam-action-wrap" style="justify-content:flex-end;">
                        <button class="btn btn-primary btn-sm" style="border-radius:999px; padding:6px 16px;" onclick="openExamQuestionsManagementModal(${row.examId})" title="Thiết kế câu hỏi">Cấu trúc</button>
                        <div class="exam-action-wrap" style="position:relative;">
                            <button class="exam-dot-btn" onclick="toggleExamDropdown(event, 'ex-dd-${row.examId}')" title="Thao tác">⋯</button>
                            <div class="exam-dropdown-menu" id="ex-dd-${row.examId}">
                                <button class="exam-dropdown-item" onclick="suggestMultipleQuestionsAI(${row.examId}); closeAllExamDropdowns();"><i class="ph ph-magic-wand" style="color:#f59e0b"></i> AI Gợi ý đề</button>
                                <button class="exam-dropdown-item" onclick="openEditExamModal(${row.examId}); closeAllExamDropdowns();"><i class="ph ph-pencil-simple"></i> Sửa</button>
                                <button class="exam-dropdown-item danger" onclick="deleteExam(${row.examId}); closeAllExamDropdowns();"><i class="ph ph-trash"></i> Xóa</button>
                            </div>
                        </div>
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">Chưa có quiz nào. Quý khách vui lòng nhấn "Tạo Quiz Mới" ở trên.</td></tr>';
    }
}

function openLibraryCreateModal() {
    try {
        console.log('Opening library modal. Tab:', currentLibraryTab);
        
        if (currentLibraryTab === 'modules') {
            const select = document.getElementById('libraryModuleDeptInput');
            if (select) {
                const options = (loadedDepartmentsList || []).map(d => 
                    `<option value="${d.departmentId}">${libraryEscape(d.departmentName)}</option>`
                ).join('');
                select.innerHTML = options || '<option value="">(Không có phòng ban)</option>';
            }
            
            const mId = document.getElementById('libraryModuleId'); if (mId) mId.value = '';
            const mTitle = document.getElementById('libraryModuleTitleInput'); if (mTitle) mTitle.value = '';
            
            openModal('libraryModuleModal');
            return;
        }

        if (currentLibraryTab === 'lessons') {
            const select = document.getElementById('libraryLessonModuleInput');
            if (select) {
                const options = (documentLibraryData.modules || []).map(m => {
                    const code = m.courseCode || m.CourseCode || '';
                    return `<option value="${m.moduleId}">${libraryEscape(m.title)}${code ? ` (${code})` : ''}</option>`;
                }).join('');
                select.innerHTML = options || '<option value="">(Không có chương)</option>';
            }
            
            const lId = document.getElementById('libraryLessonId'); if (lId) lId.value = '';
            const lTitle = document.getElementById('libraryLessonTitleInput'); if (lTitle) lTitle.value = '';
            
            openModal('libraryLessonModal');
            return;
        }

        if (currentLibraryTab === 'exams') {
            const eId = document.getElementById('libraryExamId'); if (eId) eId.value = '';
            const eTitle = document.getElementById('libraryExamTitleInput'); if (eTitle) eTitle.value = '';
            const eLevel = document.getElementById('libraryExamLevelInput'); if (eLevel) eLevel.value = '';
            const eDuration = document.getElementById('libraryExamDurationInput'); if (eDuration) eDuration.value = 30;
            const ePass = document.getElementById('libraryExamPassScoreInput'); if (ePass) ePass.value = 50;
            const eMax = document.getElementById('libraryExamMaxAttemptsInput'); if (eMax) eMax.value = '';
            const eStart = document.getElementById('libraryExamStartDateInput'); if (eStart) eStart.value = '';
            const eEnd = document.getElementById('libraryExamEndDateInput'); if (eEnd) eEnd.value = '';
            
            const deptInput = document.getElementById('libraryExamTargetDeptInput');
            if (deptInput && typeof departments !== 'undefined') {
                const deptOpts = '<option value="">-- Tất cả phòng ban --</option>' + (departments || []).map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
                deptInput.innerHTML = deptOpts;
            }
            
            openModal('libraryExamModal');
            return;
        }

        if (currentLibraryTab === 'questions') {
            openCreateQuestionModal();
            return;
        }
    } catch (e) {
        console.error('Failed to open library modal:', e);
        showToast('Lỗi khi mở bảng thêm mới: ' + e.message, 'error');
    }
}


function fillLibraryCourseOptions(elementId) {
    const select = document.getElementById(elementId);
    if (!select) return;
    select.innerHTML = '<option value="">-- Chọn khóa học --</option>' + documentLibraryData.courses.map(course => {
        const code = course.courseCode || course.CourseCode || '';
        return `<option value="${course.courseId}">${libraryEscape(course.title || `Khóa học #${course.courseId}`)}${code ? ` (${code})` : ''}</option>`;
    }).join('');
}

function fillLibraryModuleOptions(elementId) {
    const select = document.getElementById(elementId);
    if (!select) return;
    select.innerHTML = '<option value="">-- Chọn chương --</option>' + documentLibraryData.modules.map(module => {
        const code = module.courseCode || module.CourseCode || '';
        return `<option value="${module.moduleId}">${libraryEscape(module.title || `Chương #${module.moduleId}`)}${module.courseTitle ? ` - ${libraryEscape(module.courseTitle)}` : ''}${code ? ` (${code})` : ''}</option>`;
    }).join('');
}

async function syncDocumentLibraryAfterCreate(options = {}) {
    const {
        tab = currentLibraryTab,
        courseId = '',
        refreshCourseContent = false
    } = options;

    await loadDocumentLibrary();
    currentLibraryTab = tab;

    const deptFilter = document.getElementById('libraryDeptFilter');
    if (deptFilter) {
        // Clear filter after create in library to show the new item
        deptFilter.value = '';
    }

    renderDocumentLibrary();

    if (refreshCourseContent && currentContentCourseId && String(currentContentCourseId) === String(courseId)) {
        await loadBuilderLibrary();
        await loadCourseContent();
    }
}

async function submitLibraryModule() {
    const deptId = document.getElementById('libraryModuleDeptInput').value;
    const title = document.getElementById('libraryModuleTitleInput').value.trim();
    const level = parseInt(document.getElementById('libraryModuleLevelInput').value) || null;
    if (!deptId || !title) {
        showToast('Bạn phải chọn phòng ban và nhập tên chương.', 'error');
        return;
    }

    try {
        await apiFetch(`/api/it/courses/0/modules`, {
            method: 'POST',
            body: JSON.stringify({ title, level, targetDepartmentId: parseInt(deptId) })
        });
        closeModal('libraryModuleModal');
        showToast('Đã tạo chương mới và lưu vào kho.', 'success');
        await loadDocumentLibrary();
        renderDocumentLibrary();
    } catch (e) {
        showToast(e.message || 'Lỗi tạo chương', 'error');
    }
}

async function submitLibraryLesson() {
    const moduleId = document.getElementById('libraryLessonModuleInput').value;
    const title = document.getElementById('libraryLessonTitleInput').value.trim();
    const level = document.getElementById('libraryLessonLevelInput').value;
    
    if (!moduleId || !title) return showToast('Bạn phải chọn chương và nhập tên bài học.', 'error');

    const formData = new FormData();
    formData.append('title', title);
    if (level) formData.append('level', level);

    const activeTab = document.querySelector('.library-lesson-source-tab.active');
    const source = activeTab ? activeTab.getAttribute('data-source') : 'video';

    if (source === 'video') {
        formData.append('contentType', 'Video');
        const link = document.getElementById('libraryLessonVideoLinkInput').value.trim();
        const file = document.getElementById('libraryLessonVideoFileInput').files[0];
        if (file) formData.append('videoFile', file);
        if (link) formData.append('videoUrl', link);
    } else if (source === 'ai') {
        formData.append('contentType', 'Text');
        formData.append('contentBody', document.getElementById('libraryLessonBodyInput').value);
    }

    // Attachments
    const docFile = document.getElementById('libraryLessonDocFileInput').files[0];
    const docLink = document.getElementById('libraryLessonExternalDocLinkInput').value.trim();
    if (docFile) formData.append('attachmentFile', docFile);
    if (docLink) formData.append('attachmentUrl', docLink);

    try {
        await apiFetch(`/api/it/modules/${moduleId}/lessons`, { method: 'POST', body: formData, isFormData: true });
        closeModal('libraryLessonModal');
        showToast('Tạo bài học thành công!');
        await loadDocumentLibrary();
    } catch(e) { showToast(e.message, 'error'); }
}

function switchLessonSource(source, prefix) {
    const containerPrefix = prefix === 'lesson' ? 'lesson' : (prefix === 'edit' ? 'editLesson' : 'libraryLesson');
    const tabClass = prefix === 'lesson' ? '.lesson-source-tab' : (prefix === 'edit' ? '.edit-lesson-source-tab' : '.library-lesson-source-tab');
    
    document.querySelectorAll(tabClass).forEach(btn => {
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

    const sections = ['Video', 'Document', 'Link', 'AI'];
    sections.forEach(s => {
        const el = document.getElementById(`${containerPrefix}Source${s}`);
        if (el) el.style.display = (s.toLowerCase() === source.toLowerCase()) ? 'block' : 'none';
    });
}

async function generateLessonWithAI(prefix) {
    const promptId = prefix === 'library' ? 'aiLibraryLessonPrompt' : 'aiLessonPrompt';
    const statusId = prefix === 'library' ? 'aiLibraryLessonStatus' : 'aiLessonStatus';
    const btnId = prefix === 'library' ? 'btnGenerateLibraryLessonAI' : 'btnGenerateLessonAI';
    const bodyId = prefix === 'library' ? 'libraryLessonBodyInput' : 'lessonBodyInput';
    const titleId = prefix === 'library' ? 'libraryLessonTitleInput' : 'lessonTitleInput';

    const prompt = document.getElementById(promptId).value.trim();
    if (!prompt) { showToast('Vui lòng nhập chủ đề bài học!', 'warning'); return; }

    const statusEl = document.getElementById(statusId);
    const btn = document.getElementById(btnId);

    statusEl.innerHTML = '<span class="spinner-small"></span> Đang soạn thảo bài học...';
    btn.disabled = true;

    try {
        const data = await apiFetch('/api/it/generate-lesson-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt: prompt })
        });
        
        if (data.title) {
            document.getElementById(titleId).value = data.title;
        }
        document.getElementById(bodyId).value = data.contentBody;
        statusEl.innerHTML = `<span style="color:#10b981">✨ AI đã soạn thảo xong. Bạn có thể xem và chỉnh sửa ở ô Nội dung bài học.</span>`;
        showToast('AI đã soạn thảo xong!');
    } catch (e) {
        statusEl.innerHTML = `<span style="color:#ef4444">Lỗi AI: ${e.message}</span>`;
    } finally {
        btn.disabled = false;
    }
}

async function submitLibraryExam() {
    const btn = event?.target || document.querySelector('#libraryExamModal .btn-primary');
    const originalText = btn ? btn.innerHTML : '<i class="ph ph-floppy-disk"></i> Lưu';
    
    console.log('--- submitLibraryExam EXECUTION START ---');
    try {
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner-small"></span> Đang xử lý...';
        }

        const titleEl = document.getElementById('libraryExamTitleInput');
        const levelEl = document.getElementById('libraryExamLevelInput');
        const durationEl = document.getElementById('libraryExamDurationInput');
        const passScoreEl = document.getElementById('libraryExamPassScoreInput');
        const maxAttemptsEl = document.getElementById('libraryExamMaxAttemptsInput');
        const startEl = document.getElementById('libraryExamStartDateInput');
        const endEl = document.getElementById('libraryExamEndDateInput');
        const deptEl = document.getElementById('libraryExamTargetDeptInput');

        if (!titleEl) {
            throw new Error('Element libraryExamTitleInput not found in DOM');
        }

        const examTitle = titleEl.value.trim();
        const level = levelEl && levelEl.value ? parseInt(levelEl.value) : null;
        const durationMinutes = durationEl && durationEl.value ? parseInt(durationEl.value) : 30;
        const passScore = passScoreEl && passScoreEl.value ? parseFloat(passScoreEl.value) : 50;
        const maxAttempts = maxAttemptsEl && maxAttemptsEl.value ? parseInt(maxAttemptsEl.value) : null;
        const startDate = startEl && startEl.value ? startEl.value : null;
        const endDate = endEl && endEl.value ? endEl.value : null;
        const targetDepartmentId = deptEl && deptEl.value ? parseInt(deptEl.value) : null;

        console.log('Values collected:', { examTitle, level, durationMinutes, passScore, maxAttempts, startDate, endDate, targetDepartmentId });

        if (!examTitle) {
            showToast('Bạn phải nhập tiêu đề quiz.', 'warning');
            if (btn) { btn.disabled = false; btn.innerHTML = originalText; }
            return;
        }

        const payload = { 
            examTitle, 
            level, 
            durationMinutes, 
            passScore, 
            maxAttempts, 
            startDate, 
            endDate, 
            targetDepartmentId,
            aiQuestions: lastGeneratedQuestions || []
        };

        console.log('Submitting payload to /api/it/courses/0/exams:', payload);

        const result = await apiFetch(`/api/it/courses/0/exams`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        console.log('API Response:', result);

        lastGeneratedQuestions = [];
        closeModal('libraryExamModal');
        showToast('Đã lưu bài quiz mới thành công.', 'success');
        
        await syncDocumentLibraryAfterCreate({
            tab: 'exams',
            courseId: 0,
            refreshCourseContent: true
        });

        if (typeof loadExamsPageList === 'function') {
            await loadExamsPageList();
        }

    } catch (e) {
        console.error('CRITICAL ERROR in submitLibraryExam:', e);
        showToast('Lỗi khi lưu bài quiz: ' + (e.message || 'Lỗi không xác định'), 'error', { persistent: true });
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
        console.log('--- submitLibraryExam EXECUTION END ---');
    }
}

async function generateQuizWithAI(source = 'library') {
    const prompt = document.getElementById(source === 'library' ? 'aiQuizPrompt' : 'aiExamPrompt').value;
    const statusDiv = document.getElementById(source === 'library' ? 'aiQuizStatus' : 'aiExamStatus');
    const btn = document.getElementById(source === 'library' ? 'btnGenerateQuizAI' : 'btnGenerateExamAI');
    
    if (!prompt) {
        showToast('Vui lòng nhập yêu cầu cho AI', 'warning');
        return;
    }
    
    btn.disabled = true;
    const originalText = btn.innerText;
    btn.innerText = 'Đang xử lý...';
    statusDiv.innerText = '⏳ AI đang thiết kế bộ câu hỏi...';
    
    try {
        const apiPath = source === 'library' ? '/api/it/generate-quiz-ai' : '/api/it/exams/generate';
        const result = await apiFetch(apiPath, {
            method: 'POST',
            body: JSON.stringify({ prompt })
        });

        if (result && result.examTitle) {
            document.getElementById(source === 'library' ? 'libraryExamTitleInput' : 'examTitleInput').value = result.examTitle;
            if (result.questions) {
                lastGeneratedQuestions = result.questions.map(q => ({
                    questionText: q.questionText,
                    questionType: q.questionType || q.QuestionType || 'MultipleChoice',
                    points: q.points || 10,
                    options: (q.options || []).map(opt => {
                        if (typeof opt === 'string') return { optionText: opt, isCorrect: false };
                        return {
                            optionText: opt.optionText || opt.OptionText || '',
                            isCorrect: opt.isCorrect !== undefined ? opt.isCorrect : (opt.IsCorrect || false)
                        };
                    })
                }));
                statusDiv.innerText = `✅ Đã soạn ${lastGeneratedQuestions.length} câu hỏi.`;
                showToast('AI đã soạn thảo xong!');
            }
        }
    } catch(e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

async function generateQuizFromFile(source = 'exam') {
    const fileInput = document.getElementById(source === 'exam' ? 'examFileAI' : 'libraryExamFileAI');
    const statusDiv = document.getElementById(source === 'exam' ? 'aiExamStatus' : 'aiQuizStatus');
    
    if (!fileInput.files || fileInput.files.length === 0) {
        showToast('Vui lòng chọn file document (PDF, Docx, TXT...)', 'warning');
        return;
    }

    const file = fileInput.files[0];
    statusDiv.innerText = '⏳ Đang đọc file và trích xuất câu hỏi...';
    statusDiv.style.color = '#f59e0b';

    try {
        const base64Full = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        
        const pureBase64 = base64Full.split(',')[1];
        
        const apiPath = source === 'library' ? '/api/it/generate-quiz-from-file' : '/api/it/exams/generate-from-file';
        const result = await apiFetch(apiPath, {
            method: 'POST',
            body: JSON.stringify({
                base64Data: pureBase64,
                mimeType: file.type || 'application/pdf'
            })
        });

        if (result && result.questions) {
            lastGeneratedQuestions = result.questions.map(q => ({
                questionText: q.questionText,
                questionType: q.questionType || q.QuestionType || 'MultipleChoice',
                points: q.points || 10,
                options: (q.options || []).map(opt => {
                    if (typeof opt === 'string') return { optionText: opt, isCorrect: false };
                    return {
                        optionText: opt.optionText || opt.OptionText || '',
                        isCorrect: opt.isCorrect !== undefined ? opt.isCorrect : (opt.IsCorrect || false)
                    };
                })
            }));
            
            statusDiv.innerText = `✅ Đã trích xuất ${lastGeneratedQuestions.length} câu hỏi thành công!`;
            statusDiv.style.color = '#10b981';
            showToast('Đã trích xuất câu hỏi từ file!');

            // Tự động lưu bài quiz ngay sau khi trích xuất thành công
            showToast('Đang tự động lưu bài thi...', 'info');
            const cleanFileName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
            const payload = { 
                examTitle: result.examTitle || `Bài thi từ file: ${cleanFileName}`, 
                level: null, 
                durationMinutes: result.durationMinutes || 30, 
                passScore: 50, 
                maxAttempts: 1, 
                startDate: null, 
                endDate: null, 
                targetDepartmentId: null,
                aiQuestions: lastGeneratedQuestions
            };

            const saveResult = await apiFetch(`/api/it/courses/0/exams`, {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (saveResult && saveResult.examId) {
                showToast('Đã tự động lưu bài quiz mới thành công!', 'success');
                lastGeneratedQuestions = [];
                closeModal(source === 'exam' ? 'examModal' : 'libraryExamModal');
                
                await syncDocumentLibraryAfterCreate({
                    tab: 'exams',
                    courseId: 0,
                    refreshCourseContent: true
                });

                if (typeof loadExamsPageList === 'function') {
                    await loadExamsPageList();
                }

                // Tự động mở modal Quản lý câu hỏi để người dùng xem luôn
                await openExamQuestionsManagementModal(saveResult.examId);
            }
        }
    } catch(e) {
        statusDiv.innerText = '❌ Lỗi: ' + e.message;
        statusDiv.style.color = '#ef4444';
        showToast('Lỗi xử lý file AI: ' + e.message, 'error');
    }
}

async function generateModuleWithAI(source) {
    const promptId = source === 'library' ? 'aiLibraryModulePrompt' : 'aiModulePrompt';
    const statusId = source === 'library' ? 'aiLibraryModuleStatus' : 'aiModuleStatus';
    const btnId = source === 'library' ? 'btnGenerateLibraryModuleAI' : 'btnGenerateModuleAI';
    const titleId = source === 'library' ? 'libraryModuleTitleInput' : 'moduleTitleInput';

    const prompt = document.getElementById(promptId).value.trim();
    if (!prompt) { showToast('Vui lòng nhập chủ đề chương!', 'warning'); return; }

    const statusEl = document.getElementById(statusId);
    const btn = document.getElementById(btnId);

    statusEl.innerHTML = '<span class="spinner-small"></span> Đang phân tích chủ đề...';
    btn.disabled = true;

    try {
        const data = await apiFetch('/api/it/generate-module-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt: prompt })
        });
        document.getElementById(titleId).value = data.title;
        statusEl.innerHTML = `<span style="color:#10b981">✨ Đã gợi ý chương: <b>${data.title}</b>. Bạn có thể chỉnh sửa thêm bên dưới.</span>`;
    } catch (e) {
        statusEl.innerHTML = `<span style="color:#ef4444">Lỗi: ${e.message}</span>`;
    } finally {
        btn.disabled = false;
    }
}

async function generateLessonWithAI(source) {
    const promptId = source === 'library' ? 'aiLibraryLessonPrompt' : 'aiLessonPrompt';
    const statusId = source === 'library' ? 'aiLibraryLessonStatus' : 'aiLessonStatus';
    const btnId = source === 'library' ? 'btnGenerateLibraryLessonAI' : 'btnGenerateLessonAI';
    const titleId = source === 'library' ? 'libraryLessonTitleInput' : 'lessonTitleInput';
    const bodyId = source === 'library' ? 'libraryLessonBodyInput' : 'lessonBodyInput';

    const prompt = document.getElementById(promptId).value.trim();
    if (!prompt) { showToast('Vui lòng nhập chủ đề bài học!', 'warning'); return; }

    const statusEl = document.getElementById(statusId);
    const btn = document.getElementById(btnId);

    statusEl.innerHTML = '<span class="spinner-small"></span> AI đang soạn thảo nội dung...';
    btn.disabled = true;

    try {
        const data = await apiFetch('/api/it/generate-lesson-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt: prompt })
        });
        document.getElementById(titleId).value = data.title;
        document.getElementById(bodyId).value = data.contentBody;
        statusEl.innerHTML = `<span style="color:#10b981">✨ Đã soạn thảo xong bài: <b>${data.title}</b>. Nội dung đã được điền vào phần Text.</span>`;
    } catch (e) {
        statusEl.innerHTML = `<span style="color:#ef4444">Lỗi: ${e.message}</span>`;
    } finally {
        btn.disabled = false;
    }
}


async function loadOverview() {
    console.log('IT Dashboard: Loading overview data...');
    const grid = document.getElementById('itStatsGrid');
    const logs = document.getElementById('recentLogs');
    
    try {
        const [stats, activeStats] = await Promise.all([
            apiFetch('/api/it/stats').catch(e => { console.error('Stats API fail:', e); return {}; }),
            apiFetch('/api/it/users/active-stats').catch(e => { console.error('Active Stats API fail:', e); return {}; })
        ]);

        if (grid) {
            grid.innerHTML = `
                <div class="modern-stat-card blue">
                    <div class="modern-stat-header">
                        <div class="modern-stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor" viewBox="0 0 256 256"><path d="M117.25,157.92a60,60,0,1,0-66.5,0A95.83,95.83,0,0,0,3.53,195.43a8,8,0,1,0,13.4,8.74,80,80,0,0,1,134.14,0,8,8,0,0,0,13.4-8.74A95.83,95.83,0,0,0,117.25,157.92ZM40,108a44,44,0,1,1,44,44A44.05,44.05,0,0,1,40,108Zm210.14,98.7a8,8,0,0,1-11.07-2.33A79.83,79.83,0,0,0,172,168a8,8,0,0,1,0-16,44,44,0,1,0-16.34-84.87,8,8,0,1,1-5.94-14.85,60,60,0,0,1,55.53,105.64,95.83,95.83,0,0,1,47.22,37.51A8,8,0,0,1,250.14,206.7Z"/></svg></div>
                    </div>
                    <div class="modern-stat-value">${fmtNumber(stats.totalUsers || 0)}</div>
                    <div class="modern-stat-label">Người dùng</div>
                </div>
                <div class="modern-stat-card green">
                    <div class="modern-stat-header">
                        <div class="modern-stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor" viewBox="0 0 256 256"><rect width="16" height="20" x="4" y="2" rx="2" ry="2" fill="none" stroke="currentColor" stroke-width="16"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round"/></svg></div>
                    </div>
                    <div class="modern-stat-value">${fmtNumber(stats.totalDepartments || 0)}</div>
                    <div class="modern-stat-label">Phòng ban</div>
                </div>
                <div class="modern-stat-card purple">
                    <div class="modern-stat-header">
                        <div class="modern-stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor" viewBox="0 0 256 256"><path d="M230.14,70.54,185.46,25.85a20,20,0,0,0-28.29,0L33.86,149.17A19.85,19.85,0,0,0,28,163.31V208a20,20,0,0,0,20,20H92.69a19.86,19.86,0,0,0,14.14-5.86L230.14,98.82a20,20,0,0,0,0-28.28ZM91,204H52V165l84-84,39,39Z"/></svg></div>
                    </div>
                    <div class="modern-stat-value">${fmtNumber(stats.activeUsers || 0)}</div>
                    <div class="modern-stat-label">Hoạt động</div>
                </div>
                <div class="modern-stat-card orange">
                    <div class="modern-stat-header">
                        <div class="modern-stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor" viewBox="0 0 256 256"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm64-88a8,8,0,0,1-8,8H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48A8,8,0,0,1,192,128Z"/></svg></div>
                    </div>
                    <div class="modern-stat-value">${fmtNumber(activeStats.recentlyActive || 0)}</div>
                    <div class="modern-stat-label">Online 30 ngày</div>
                </div>
            `;
        }

        if (stats.userRoleDist && window.Chart) {
            const ctx = document.getElementById('userChart')?.getContext('2d');
            if (ctx) {
                if (userChart) userChart.destroy();
                userChart = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: Object.keys(stats.userRoleDist),
                        datasets: [{
                            data: Object.values(stats.userRoleDist),
                            backgroundColor: ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4', '#ec4899'],
                            borderRadius: 6,
                            borderWidth: 0,
                            barPercentage: 0.5
                        }]
                    },
                    options: {
                        layout: {
                            padding: {
                                top: 24,
                                bottom: 4,
                                left: 8,
                                right: 8
                            }
                        },
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            y: {
                                beginAtZero: true,
                                grace: '20%',
                                grid: {
                                    color: 'rgba(241, 245, 249, 0.5)',
                                    drawBorder: false
                                },
                                ticks: {
                                    font: { family: 'Inter, sans-serif', size: 11 },
                                    color: '#64748b'
                                }
                            },
                            x: {
                                grid: {
                                    display: false
                                },
                                ticks: {
                                    font: { family: 'Inter, sans-serif', size: 11 },
                                    color: '#64748b'
                                }
                            }
                        },
                        responsive: true,
                        maintainAspectRatio: false
                    }
                });
            }
        }

        const auditData = await apiFetch('/api/it/auditlogs?pageSize=7').catch(e => ({ logs: [] }));
        if (logs) {
            logs.innerHTML = (auditData.logs || []).map(l => `
                <div class="log-item" style="text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; padding: 10px 14px; border-bottom: 1px solid var(--border-soft, #f1f5f9);">
                    <div style="font-weight:600; text-align: center; color: var(--color-text);">${l.userName}</div>
                    <div style="font-size:12px; color: var(--color-text-muted); text-align: center; margin-top: 2px;">${l.actionType} - ${fmtDateTime(l.createdAt)}</div>
                    <div style="font-size:11px; color: var(--color-text-secondary); text-align: center; margin-top: 2px;">${l.description || ''}</div>
                </div>
            `).join('') || '<div style="padding:20px;text-align:center">Chưa có dữ liệu</div>';
        }
    } catch(e) {
        console.error('Critical Overview Load Error:', e);
        if (grid) grid.innerHTML = `<div class="card"><div class="card-body" style="color:#ef4444">Không tải được dashboard: ${e.message}</div></div>`;
    } finally {
        // Luôn luôn đảm bảo ẩn spinner sau khi đã chạy xong try/catch
        document.querySelectorAll('.loading-overlay').forEach(overlay => overlay.style.display = 'none');
    }
}

let currentUsersPage = 1;

function renderUsersPagination(total, currentPage, pageSize) {
    const paginationEl = document.getElementById('usersPagination');
    if (!paginationEl) return;
    
    const totalPages = Math.ceil(total / pageSize);
    if (totalPages <= 1) {
        paginationEl.innerHTML = '';
        return;
    }
    
    let html = '';
    
    // Nút Previous
    html += `<button class="page-btn" ${currentPage === 1 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} onclick="loadUsers(${currentPage - 1})">◀</button>`;
    
    // Các trang số
    const maxVisiblePages = 5;
    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
    
    if (endPage - startPage < maxVisiblePages - 1) {
        startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }
    
    if (startPage > 1) {
        html += `<button class="page-btn" onclick="loadUsers(1)">1</button>`;
        if (startPage > 2) {
            html += `<span class="pagination-ellipsis" style="padding: 10px 6px; color: var(--color-text-muted);">...</span>`;
        }
    }
    
    for (let i = startPage; i <= endPage; i++) {
        html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="loadUsers(${i})">${i}</button>`;
    }
    
    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            html += `<span class="pagination-ellipsis" style="padding: 10px 6px; color: var(--color-text-muted);">...</span>`;
        }
        html += `<button class="page-btn" onclick="loadUsers(${totalPages})">${totalPages}</button>`;
    }
    
    // Nút Next
    html += `<button class="page-btn" ${currentPage === totalPages ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} onclick="loadUsers(${currentPage + 1})">▶</button>`;
    
    paginationEl.innerHTML = html;
}

async function loadUsers(page = 1) {
    currentUsersPage = page;
    const search = document.getElementById('userSearch')?.value || '';
    try {
        const data = await apiFetch(`/api/it/users?search=${encodeURIComponent(search)}&page=${page}&pageSize=15`);
        loadedUsersList = data.users || [];
        document.getElementById('usersTable').innerHTML = loadedUsersList.map(u => `
            <tr>
                <td><input type="checkbox" class="user-check" value="${u.userId}" data-id="${u.userId}" ${selectedUserIds.has(u.userId) ? 'checked' : ''} onchange="updateSelectedList()"></td>
                <td><strong>${u.fullName}</strong><div style="font-size:11px;color:#94a3b8">@${u.username}</div></td>
                <td><code>${u.employeeCode || '—'}</code></td>
                <td><span class="badge badge-info">${u.department || 'N/A'}</span></td>
                <td>${statusBadge(u.status)}</td>
                <td>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="openEditModal(${u.userId})" title="Sửa"><i class="ph ph-pencil-simple"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="openUserRoleModal(${u.userId})" title="Phân quyền"><i class="ph ph-key"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="deleteUser(${u.userId}, '${u.username}')" title="Khóa/Xóa"><i class="ph ph-trash"></i></button>
                </td>
            </tr>
        `).join('');
        
        renderUsersPagination(data.total, page, 15);
        
        // Fetch and display user statistics cards
        const stats = await apiFetch('/api/it/stats').catch(e => { console.error('Failed to load user stats:', e); return null; });
        if (stats) {
            const statTotal = document.getElementById('statTotalUsers');
            if (statTotal) statTotal.textContent = stats.totalUsers || 0;
            const statActive = document.getElementById('statActiveUsers');
            if (statActive) statActive.textContent = stats.activeUsers || 0;
            const statInactive = document.getElementById('statInactiveUsers');
            if (statInactive) statInactive.textContent = (stats.totalUsers - stats.activeUsers) || 0;
            const statNew = document.getElementById('statNewUsersThisMonth');
            if (statNew) statNew.textContent = stats.createdThisMonth !== undefined ? `+${stats.createdThisMonth}` : '+12';
        }
        
        // Tự động cuộn lên đầu trang
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch(e) {
        if(typeof console !== 'undefined') console.error(e);
        if(typeof showToast === 'function') showToast(e.message || 'Lỗi API Backend: Mã lỗi 500', 'error');
        if(typeof document !== 'undefined') {
            document.querySelectorAll('.loading-overlay').forEach(el => {
                if(el.parentElement && el.parentElement.tagName === 'TD') {
                    el.parentElement.innerHTML = '<div style="text-align:center;color:#ef4444;padding:20px;">Lỗi tải dữ liệu. Cần Update Database hoặc Code</div>';
                }
            });
        }
    }
}

async function loadAuditLogs(page = 1) {
    try {
        const data = await apiFetch(`/api/it/auditlogs?page=${page}&pageSize=15`);
        document.getElementById('fullAuditLogsTable').innerHTML = (data.logs || []).map(l => `
            <tr>
                <td>${fmtDateTime(l.createdAt)}</td>
                <td><strong>${l.userName}</strong></td>
                <td>${l.actionType}</td>
                <td>${l.description || ''}</td>
            </tr>
        `).join('');
    } catch(e) {
        if(typeof console !== 'undefined') console.error(e);
        if(typeof showToast === 'function') showToast(e.message || 'Lỗi API Backend: Mã lỗi 500', 'error');
    }
}

function updateSelectedList() {
    selectedUserIds.clear();
    const tableCheckboxes = document.querySelectorAll('#usersTable input[type="checkbox"].user-check, #usersTable .user-check');
    tableCheckboxes.forEach(cb => {
        const id = parseInt(cb.value || cb.getAttribute('data-id'));
        if (id && cb.checked) {
            selectedUserIds.add(id);
        }
    });
    const selectAllCb = document.getElementById('selectAllUsers');
    const tableCbs = document.querySelectorAll('#usersTable .user-check');
    if (selectAllCb) {
        selectAllCb.checked = tableCbs.length > 0 && Array.from(tableCbs).every(c => c.checked);
    }
}
// submitBulkDept combined with submitBulkDeptUpdate/new logic

function removeVietnameseAccents(str) {
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .toLowerCase();
}

function getDeptPrefix(name) {
    if (!name) return "NV";
    const lower = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    if (lower.includes("giam doc")) return "GD";
    if (lower.includes("nhan su")) return "HR";
    if (lower.includes("ky thuat") || lower.includes("san xuat")) return "KT";
    if (lower.includes("kinh doanh") || lower.includes("marketing")) return "KD";
    if (lower.includes("tai chinh") || lower.includes("ke toan")) return "TC";
    if (lower.includes("cong nghe") || lower.includes("thong tin") || lower.includes("it")) return "IT";
    if (lower.includes("dao tao") || lower.includes("giang vien")) return "GV";
    return "NV";
}

function onNewDepartmentChange() {
    const dEl = document.getElementById('newDepartment');
    const codeEl = document.getElementById('newEmployeeCode');
    if (!dEl || !codeEl) return;
    
    const deptId = dEl.value;
    const dept = (departments || []).find(d => d.departmentId == deptId);
    const prefix = getDeptPrefix(dept ? dept.departmentName : '');
    
    let currentVal = codeEl.value.trim();
    if (!currentVal) {
        codeEl.value = prefix + String(Math.floor(1000 + Math.random() * 9000));
    } else {
        const match = currentVal.match(/^([A-Za-z]{2})(.*)$/);
        if (match) {
            codeEl.value = prefix + match[2];
        } else {
            codeEl.value = prefix + currentVal;
        }
    }
    onNewEmployeeCodeInput();
}

function generateEmailFromNameAndCode(fullName, empCode) {
    if (!fullName) return '';
    const cleanedName = removeVietnameseAccents(fullName).trim();
    const words = cleanedName.split(/\s+/).filter(Boolean);
    if (words.length === 0) return '';
    
    const givenName = words[words.length - 1]; // e.g. "hieu"
    const initials = words.slice(0, -1).map(w => w[0]).join(''); // e.g. "dd"
    
    const codeLower = (empCode || '').trim().toLowerCase();
    
    return `${givenName}${initials}${codeLower}@basau.net`;
}

function onNewFullNameInput() {
    const fullNameEl = document.getElementById('newFullName');
    const employeeCodeEl = document.getElementById('newEmployeeCode');
    const emailEl = document.getElementById('newEmail');
    const usernameEl = document.getElementById('newUsername');
    
    if (!fullNameEl) return;
    
    const fullName = fullNameEl.value.trim();
    if (!fullName) {
        if (employeeCodeEl) employeeCodeEl.value = '';
        if (emailEl) emailEl.value = '';
        if (usernameEl) usernameEl.value = '';
        return;
    }
    
    let empCode = employeeCodeEl ? employeeCodeEl.value.trim() : '';
    if (!empCode) {
        const dEl = document.getElementById('newDepartment');
        const deptId = dEl ? dEl.value : '';
        const dept = (departments || []).find(d => d.departmentId == deptId);
        const prefix = getDeptPrefix(dept ? dept.departmentName : '');
        empCode = prefix + String(Math.floor(1000 + Math.random() * 9000));
        if (employeeCodeEl) employeeCodeEl.value = empCode;
    }
    
    const email = generateEmailFromNameAndCode(fullName, empCode);
    if (emailEl) emailEl.value = email;
    if (usernameEl) {
        usernameEl.value = email.split('@')[0];
    }
}

function onNewEmployeeCodeInput() {
    const fullNameEl = document.getElementById('newFullName');
    const employeeCodeEl = document.getElementById('newEmployeeCode');
    const emailEl = document.getElementById('newEmail');
    const usernameEl = document.getElementById('newUsername');
    
    if (!fullNameEl || !employeeCodeEl) return;
    
    const fullName = fullNameEl.value.trim();
    const empCode = employeeCodeEl.value.trim();
    
    if (fullName && empCode) {
        const email = generateEmailFromNameAndCode(fullName, empCode);
        if (emailEl) emailEl.value = email;
        if (usernameEl) {
            usernameEl.value = email.split('@')[0];
        }
    }
}

async function submitCreateUser() {
    const uEl = document.getElementById('newUsername');
    const pEl = document.getElementById('newPassword');
    const fEl = document.getElementById('newFullName');
    const eEl = document.getElementById('newEmployeeCode');
    const mEl = document.getElementById('newEmail');
    const dEl = document.getElementById('newDepartment');

    let emailVal = mEl ? mEl.value.trim() : '';
    if (emailVal) {
        emailVal = emailVal.split('@')[0] + '@basau.net';
    }
    let usernameVal = uEl ? uEl.value.trim() : '';
    if (usernameVal) {
        usernameVal = usernameVal.split('@')[0];
    } else if (emailVal) {
        usernameVal = emailVal.split('@')[0];
    }

    const body = {
        username: usernameVal,
        password: (pEl ? pEl.value : '') || '123456',
        fullName: fEl ? fEl.value.trim() : '',
        employeeCode: eEl ? eEl.value.trim() : '',
        email: emailVal,
        departmentId: dEl ? parseInt(dEl.value) || null : null
    };
    if(!body.username) { showToast('Vui lòng nhập tên đăng nhập!', 'error'); return; }
    if(!body.fullName) { showToast('Vui lòng nhập họ và tên!', 'error'); return; }
    if(!body.email) { showToast('Vui lòng nhập email!', 'error'); return; }
    
    try {
        await apiFetch('/api/it/users', { method: 'POST', body: JSON.stringify(body) });
        showToast('Tạo tài khoản thành công!');
        closeModal('createUserModal');
        loadUsers(1);
    } catch(e) {
        showToast(e.message || 'Lỗi tạo tài khoản', 'error');
    }
}

let loadedUsersList = [];

async function openEditModal(id) {
    const user = loadedUsersList.find(u => u.userId === id);
    if (!user) return;
    
    document.getElementById('editUserId').value = user.userId;
    document.getElementById('editFullName').value = user.fullName || '';
    document.getElementById('editDepartment').value = user.departmentId || '';
    document.getElementById('editStatus').value = user.status;
    document.getElementById('editPassword').value = '';
    
    openModal('editUserModal');
}

async function submitEditUser() {
    const id = document.getElementById('editUserId').value;
    const dpId = parseInt(document.getElementById('editDepartment').value);
    const body = {
        fullName: document.getElementById('editFullName').value,
        status: document.getElementById('editStatus').value,
        departmentId: isNaN(dpId) ? null : dpId,
        newPassword: document.getElementById('editPassword').value || null
    };
    
    try {
        await apiFetch(`/api/it/users/${id}`, { method: 'PUT', body: JSON.stringify(body) });
        showToast('Cập nhật thành công!');
        closeModal('editUserModal');
        loadUsers(currentUsersPage);
    } catch(e) {
        showToast(e.message || 'Lỗi cập nhật', 'error');
    }
}

async function openUserRoleModal(id) {
    if (!availableRoles.length) await refreshRoles();
    const user = loadedUsersList.find(u => u.userId === id);
    if (!user) return;

    document.getElementById('userRoleUserId').value = id;
    document.getElementById('userRoleUserName').value = user.fullName || user.username || '';
    const selectedRoleIds = new Set((user.roles || []).map(r => String(r.roleId)));
    document.getElementById('userRoleSelect').innerHTML = availableRoles.map(r =>
        `<option value="${r.roleId}" ${selectedRoleIds.has(String(r.roleId)) ? 'selected' : ''}>${r.roleName}</option>`
    ).join('');
    openModal('userRoleModal');
}

async function submitUserRoles() {
    const userId = document.getElementById('userRoleUserId').value;
    const user = loadedUsersList.find(u => String(u.userId) === String(userId));
    if (!user) return;

    const selectedRoleIds = Array.from(document.getElementById('userRoleSelect').selectedOptions).map(o => parseInt(o.value));
    const currentRoleIds = new Set((user.roles || []).map(r => r.roleId));

    try {
        for (const roleId of selectedRoleIds) {
            if (!currentRoleIds.has(roleId)) {
                await apiFetch(`/api/it/users/${userId}/roles/${roleId}`, { method: 'POST' });
            }
        }

        for (const role of (user.roles || [])) {
            if (!selectedRoleIds.includes(role.roleId)) {
                await apiFetch(`/api/it/users/${userId}/roles/${role.roleId}`, { method: 'DELETE' });
            }
        }

        showToast('Cập nhật role thành công!');
        closeModal('userRoleModal');
        loadUsers(currentUsersPage);
    } catch(e) {
        showToast(e.message || 'Lỗi cập nhật role', 'error');
    }
}

async function deleteUser(id, username) {
    if(!confirm(`Bạn có chắc muốn vô hiệu hóa (xóa) tài khoản: ${username}?`)) return;
    try {
        await apiFetch(`/api/it/users/${id}`, { method: 'DELETE' });
        showToast('Đã vô hiệu hóa tài khoản thành công!', 'warning');
        if (loadedUsersList.length <= 1 && currentUsersPage > 1) {
            loadUsers(currentUsersPage - 1);
        } else {
            loadUsers(currentUsersPage);
        }
    } catch(e) {
        showToast(e.message || 'Lỗi xóa tài khoản', 'error');
    }
}

// ==== Departments Management ====
let loadedDepartmentsList = [];
let currentSelectedDeptId = null;

async function loadItDepartments() {
    try {
        const data = await apiFetch(`/api/it/departments`);
        loadedDepartmentsList = data || [];
        renderDepartmentTreeAndList();
    } catch(e) {
        const container = document.getElementById('itDepartmentsCardsContainer');
        if (container) container.innerHTML = `<div style="text-align:center; padding:40px; color: var(--color-danger);"><i class="ph ph-warning-circle" style="font-size: 32px; margin-bottom: 8px;"></i><br>Không tải được: ${e.message}</div>`;
    }
}

// Hàm đệ quy vẽ cây
function buildTreeHtml(departments, parentId) {
    const children = departments.filter(d => d.parentId == parentId);
    if (children.length === 0) return '';
    
    let html = '';
    children.forEach(dept => {
        const hasChildren = departments.some(d => d.parentId == dept.departmentId);
        const isActive = currentSelectedDeptId === dept.departmentId ? 'active' : '';
        html += `
            <li>
                <div class="dept-tree-item ${isActive}" onclick="selectDepartmentNode(${dept.departmentId})">
                    <i class="ph ${hasChildren ? 'ph-folders' : 'ph-folder'}"></i>
                    <span>${libraryEscape(dept.departmentName)}</span>
                </div>
                ${hasChildren ? `<div class="dept-tree-children">${buildTreeHtml(departments, dept.departmentId)}</div>` : ''}
            </li>
        `;
    });
    return html;
}

window.selectDepartmentNode = function(id) {
    currentSelectedDeptId = id;
    
    const listDashboard = document.getElementById('deptListDashboard');
    const detailDashboard = document.getElementById('deptDetailDashboard');
    
    if (id === null) {
        if (listDashboard) listDashboard.style.display = 'flex';
        if (detailDashboard) detailDashboard.style.display = 'none';
        renderDepartmentTreeAndList();
    } else {
        if (listDashboard) listDashboard.style.display = 'none';
        if (detailDashboard) detailDashboard.style.display = 'flex';
        renderDepartmentTreeAndList(); // to update tree active state
        loadAndRenderDeptDetail(id);
    }
};

window.renderDepartmentTreeAndList = function() {
    const search = (document.getElementById('deptSearch')?.value || '').toLowerCase();
    
    // 0. Update Overview
    if (document.getElementById('deptOverviewTotal')) {
        const total = loadedDepartmentsList.length;
        let totalUsers = 0;
        loadedDepartmentsList.forEach(d => totalUsers += (d.userCount || 0));
        const avg = total > 0 ? Math.round(totalUsers / total) : 0;
        
        document.getElementById('deptOverviewTotal').innerText = total;
        document.getElementById('deptOverviewUsers').innerText = totalUsers;
        document.getElementById('deptOverviewAvg').innerText = avg;
    }

    // 1. Vẽ cây
    const treeContainer = document.getElementById('deptTreeContainer');
    if (treeContainer) {
        let treeHtml = `
            <li>
                <div class="dept-tree-item ${currentSelectedDeptId === null ? 'active' : ''}" onclick="selectDepartmentNode(null)">
                    <i class="ph ph-buildings"></i>
                    <span>Tất cả phòng ban</span>
                </div>
            </li>
        `;
        treeHtml += buildTreeHtml(loadedDepartmentsList, null);
        treeContainer.innerHTML = treeHtml;
    }
    
    // 2. Lọc danh sách con
    let filteredList = loadedDepartmentsList;
    if (currentSelectedDeptId !== null) {
        filteredList = loadedDepartmentsList.filter(d => d.parentId == currentSelectedDeptId || d.departmentId == currentSelectedDeptId);
    }
    
    if (search) {
        filteredList = filteredList.filter(d => d.departmentName.toLowerCase().includes(search) || d.departmentId.toString().includes(search));
    }
    
    // 3. Render Cards
    const cardsContainer = document.getElementById('itDepartmentsCardsContainer');
    if (cardsContainer) {
        cardsContainer.innerHTML = filteredList.map(d => `
            <div class="card" style="padding: 16px; border-radius: 16px; box-shadow: none; border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 16px; transition: all 0.2s ease;">
                <div style="display: flex; gap: 16px; align-items: center; flex: 1;">
                    <div class="course-icon-box" style="width: 48px; height: 48px; border-radius: 50%; background: var(--color-surface-soft); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; font-size: 24px;">
                        <i class="ph ph-folder"></i>
                    </div>
                    <div class="course-list-info" style="flex: 1;">
                        <div style="font-weight: 600; font-size: 14px; color: var(--color-text); margin-bottom: 2px;">
                            ${libraryEscape(d.departmentName)}
                        </div>
                        <div style="font-size: 12px; color: var(--color-text-muted); font-weight: 400;">
                            Mã ID: ${d.departmentId}
                        </div>
                    </div>
                </div>
                
                <div style="flex: 1; display: flex; align-items: center; gap: 12px;">
                    ${d.managerName 
                        ? `<div style="display: flex; align-items: center; gap: 8px;"><div style="width:28px;height:28px;border-radius:50%;background:#E4E1F5;color:#4B3F91;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;">${d.managerName.charAt(0)}</div><span style="font-size:13px;font-weight:500;">${d.managerName}</span></div>` 
                        : `<span class="badge badge-purple" style="border-radius:999px;"><i class="ph ph-user-minus"></i> Chưa bổ nhiệm</span>`}
                </div>
                
                <div style="flex: 0.5; display: flex; align-items: center; gap: 6px; color: var(--color-text-secondary); font-size: 14px; font-weight: 500;">
                    <i class="ph ph-users"></i> ${d.userCount || 0}
                </div>

                <div style="display:flex; gap:8px; align-items:center;">
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary);" onclick="selectDepartmentNode(${d.departmentId})" title="Danh sách nhân sự"><i class="ph ph-users"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary);" onclick="openEditDeptModal(${d.departmentId})" title="Sửa phòng ban"><i class="ph ph-pencil-simple"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary);" onclick="deleteDept(${d.departmentId})" title="Xóa phòng ban"><i class="ph ph-trash"></i></button>
                </div>
            </div>
        `).join('') || '<div style="text-align:center; padding:40px; color: var(--color-text-muted);"><i class="ph ph-empty" style="font-size:48px; margin-bottom: 12px; opacity: 0.5;"></i><br>Không có phòng ban nào trong nhánh này.</div>';
    }
    
    // 4. Update Dropdown in Modal
    const modalDropdown = document.getElementById('deptModalParentId');
    if (modalDropdown) {
        const currentVal = modalDropdown.value;
        modalDropdown.innerHTML = '<option value="">-- Cấp cao nhất --</option>' + loadedDepartmentsList.map(d => `<option value="${d.departmentId}">${libraryEscape(d.departmentName)}</option>`).join('');
        modalDropdown.value = currentVal;
    }
};

window.loadAndRenderDeptDetail = async function(id) {
    const detailDashboard = document.getElementById('deptDetailDashboard');
    detailDashboard.innerHTML = '<div class="loading-overlay" style="min-height: 300px;"><div class="spinner"></div></div>';
    
    try {
        const data = await apiFetch(`/api/it/departments/${id}`);
        const subDeptsCount = loadedDepartmentsList.filter(d => d.parentId == id).length;
        const managerInfo = data.employees.find(e => e.userId === data.managerId) || { fullName: 'Chưa bổ nhiệm', jobTitle: '—' };
        
        let parentName = "—";
        const currentDeptInfo = loadedDepartmentsList.find(d => d.departmentId == id);
        if (currentDeptInfo && currentDeptInfo.parentId) {
            const parentDept = loadedDepartmentsList.find(d => d.departmentId == currentDeptInfo.parentId);
            if (parentDept) parentName = parentDept.departmentName;
        }

        let html = `
            <!-- 1. HEADER -->
            <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid var(--border-color); padding-bottom: 20px;">
                <div style="display: flex; gap: 16px; align-items: center;">
                    <div style="width: 56px; height: 56px; border-radius: 50%; background: var(--color-surface-soft); color: var(--color-primary); display: flex; align-items: center; justify-content: center; font-size: 28px;">
                        <i class="ph ph-folder"></i>
                    </div>
                    <div>
                        <h2 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 600; color: var(--color-text);">${libraryEscape(data.departmentName)}</h2>
                        <div style="font-size: 14px; color: var(--color-text-muted);">Mã ID: <strong>${data.departmentId}</strong></div>
                    </div>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="btn btn-secondary" onclick="openEditDeptModal(${data.departmentId})"><i class="ph ph-pencil-simple"></i> Chỉnh sửa</button>
                    <button class="btn btn-danger" onclick="deleteDept(${data.departmentId})"><i class="ph ph-trash"></i> Xóa</button>
                </div>
            </div>

            <!-- 2. METRICS -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 4px;">
                <div style="border: 1px solid var(--border-color); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; justify-content: center;">
                    <div style="font-size: 28px; font-weight: 600; color: var(--color-text); margin-bottom: 4px;">${data.employees.length}</div>
                    <div style="font-size: 14px; color: var(--color-text-secondary);">Nhân viên</div>
                </div>
                <div style="border: 1px solid var(--border-color); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; justify-content: center;">
                    <div style="font-size: 28px; font-weight: 600; color: var(--color-text); margin-bottom: 4px;">${subDeptsCount}</div>
                    <div style="font-size: 14px; color: var(--color-text-secondary);">Đơn vị trực thuộc</div>
                </div>
            </div>

            <!-- 3. GENERAL INFO -->
            <div style="background: var(--color-surface-soft); border-radius: 16px; padding: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                <div>
                    <div style="font-size: 12px; color: var(--color-text-muted); margin-bottom: 4px;">Trưởng phòng</div>
                    <div style="font-size: 14px; font-weight: 500; color: var(--color-text);">${libraryEscape(managerInfo.fullName)}</div>
                </div>
                <div>
                    <div style="font-size: 12px; color: var(--color-text-muted); margin-bottom: 4px;">Trực thuộc</div>
                    <div style="font-size: 14px; font-weight: 500; color: var(--color-text);">${libraryEscape(parentName)}</div>
                </div>
            </div>

            <!-- 4. EMPLOYEE LIST -->
            <div style="margin-top: 8px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                    <h3 style="font-size: 16px; font-weight: 600; margin: 0;">Danh sách Nhân viên</h3>
                    <button class="btn btn-primary btn-sm" onclick="showToast('Sử dụng tab Nhân sự để gán người vào phòng ban này.', 'info')" style="border-radius: 999px; padding: 6px 16px;"><i class="ph ph-plus"></i> Thêm NV</button>
                </div>
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    ${data.employees.length > 0 ? data.employees.map(e => `
                        <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border: 1px solid var(--border-color); border-radius: 12px; background: #fff;">
                            <div style="display: flex; align-items: center; gap: 16px;">
                                <div style="width: 40px; height: 40px; border-radius: 50%; background: #E4E1F5; color: #4B3F91; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 600;">
                                    ${e.fullName.charAt(0)}
                                </div>
                                <div>
                                    <div style="font-weight: 600; font-size: 14px; color: var(--color-text); margin-bottom: 2px;">${libraryEscape(e.fullName)}</div>
                                    <div style="font-size: 12px; color: var(--color-text-muted);">${libraryEscape(e.jobTitle || 'Nhân viên')}</div>
                                </div>
                            </div>
                            <div style="text-align: right; font-size: 13px; color: var(--color-text-secondary);">
                                <div>${libraryEscape(e.email || '—')}</div>
                                <div style="font-size: 12px; color: var(--color-text-muted); margin-top: 2px;">${libraryEscape(e.employeeCode || '—')}</div>
                            </div>
                        </div>
                    `).join('') : '<div style="text-align:center; padding:32px; color: var(--color-text-muted);">Chưa có nhân viên nào trong phòng ban này.</div>'}
                </div>
            </div>
        `;
        detailDashboard.innerHTML = html;
        
    } catch (e) {
        detailDashboard.innerHTML = `<div style="text-align:center; padding:40px; color: var(--color-danger);"><i class="ph ph-warning-circle" style="font-size: 32px; margin-bottom: 8px;"></i><br>Không tải được dữ liệu phòng ban: ${e.message}</div>`;
    }
};

const debouncedLoadItDepartments = debounce(renderDepartmentTreeAndList, 300);

window.openCreateDeptModal = function() {
    document.getElementById('deptModalTitle').innerHTML = '<i class="ph ph-plus"></i> Thêm phòng ban';
    document.getElementById('deptModalId').value = '';
    document.getElementById('deptModalName').value = '';
    if(document.getElementById('deptModalParentId')) {
        document.getElementById('deptModalParentId').value = currentSelectedDeptId || '';
    }
    openModal('deptModal');
};

window.openEditDeptModal = function(id) {
    const d = loadedDepartmentsList.find(x => x.departmentId == id);
    if (!d) return;
    document.getElementById('deptModalTitle').innerHTML = '<i class="ph ph-pencil-simple"></i> Sửa phòng ban';
    document.getElementById('deptModalId').value = id;
    document.getElementById('deptModalName').value = d.departmentName || '';
    if(document.getElementById('deptModalParentId')) {
        document.getElementById('deptModalParentId').value = d.parentId || '';
    }
    openModal('deptModal');
};

async function submitDepartment() {
    const id = document.getElementById('deptModalId').value;
    const isEdit = !!id;
    const body = {
        departmentName: document.getElementById('deptModalName').value,
        parentDeptId: document.getElementById('deptModalParentId') ? parseInt(document.getElementById('deptModalParentId').value) : null
    };
    
    // Check self assignment
    if (isEdit && body.parentDeptId == id) {
        showToast('Phòng ban cha không thể là chính nó!', 'error');
        return;
    }
    
    if (!body.departmentName) { showToast('Bạn phải nhập tên phòng ban!', 'error'); return; }

    try {
        if (isEdit) {
            await apiFetch(`/api/it/departments/${id}`, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Cập nhật phòng ban thành công!');
        } else {
            await apiFetch(`/api/it/departments`, { method: 'POST', body: JSON.stringify(body) });
            showToast('Tạo phòng ban thành công!');
        }
        closeModal('deptModal');
        loadItDepartments();
        refreshDepartmentsDropdown();
    } catch(e) {
        showToast(e.message || 'Lỗi', 'error');
    }
}

async function deleteDept(id) {
    if (!confirm('Bạn có chắc muốn xóa phòng ban này?')) return;
    try {
        await apiFetch(`/api/it/departments/${id}`, { method: 'DELETE' });
        showToast('Xóa thành công!', 'warning');
        loadItDepartments();
        refreshDepartmentsDropdown();
    } catch(e) {
         showToast(e.message || 'Lỗi', 'error');
    }
}



// ==== Course Content Management (Builder) ====
let currentContentCourseId = null;
let currentCourseContentParams = { modules: [], exams: [] };

async function openCourseContentModal(courseId) {
    currentContentCourseId = courseId;
    currentModuleId = null;
    document.getElementById('contentCourseId').value = courseId;
    
    const course = loadedCoursesList.find(c => (c.courseId || c.id) == courseId);
    if (course) {
        document.getElementById('contentModalTitle').textContent = 'Nội dung: ' + (course.title || '');
        if (course.level) {
            document.getElementById('builderLevelFilter').value = course.level;
        }
    }
    
    openModal('courseContentModal');
    loadCourseContent();
    loadBuilderLibrary();
}

function openModuleModal() {
    const titleEl = document.getElementById('moduleTitleInput');
    const levelEl = document.getElementById('moduleLevelInput');
    if (titleEl) titleEl.value = '';
    if (levelEl) levelEl.value = '1';
    openModal('moduleModal');
}

async function openEditModuleModal(id) {
    try {
        const modules = documentLibraryData.modules || [];
        let m = modules.find(x => x.moduleId == id);
        if (!m) {
            // Try fetching from course content if not in library
            if (currentCourseContentParams.modules) {
                m = currentCourseContentParams.modules.find(x => x.moduleId == id);
            }
        }
        if (!m) return showToast('Không tìm thấy chương!', 'error');

        const idEl = document.getElementById('editModuleId');
        const titleEl = document.getElementById('editModuleTitleInput');
        const levelEl = document.getElementById('editModuleLevelInput');

        if (idEl) idEl.value = id;
        if (titleEl) titleEl.value = m.title || m.moduleTitle || '';
        if (levelEl) levelEl.value = m.level || '1';

        openModal('editModuleModal');
    } catch(e) {
        showToast(e.message, 'error');
    }
}

async function submitModule() {
    const title = document.getElementById('moduleTitleInput').value.trim();
    const level = parseInt(document.getElementById('moduleLevelInput').value) || 1;
    if (!title) return showToast('Nhập tiêu đề chương!', 'error');

    const body = { title, level };

    try {
        const courseId = currentContentCourseId || 0;
        await apiFetch(`/api/it/courses/${courseId}/modules`, { method: 'POST', body: JSON.stringify(body) });
        showToast('Thêm chương thành công!');
        closeModal('moduleModal');
        if (currentContentCourseId) loadCourseContent();
        await loadDocumentLibrary();
    } catch(e) {
        showToast(e.message || 'Lỗi lưu chương', 'error');
    }
}

async function loadBuilderLibrary() {
    try {
        if (!documentLibraryData || !documentLibraryData.modules.length) {
            await loadDocumentLibrary();
        }
        renderBuilderBoards();
    } catch (e) {
        showToast('Lỗi tải thư viện: ' + e.message, 'error');
    }
}

function renderBuilderBoards() {
    const levelFilter = document.getElementById('builderLevelFilter').value;
    const codeFilter = (document.getElementById('builderCourseCodeFilter')?.value || '').trim().toLowerCase();
    
    const filterFn = (item) => {
        const matchesLevel = !levelFilter || String(item.level) === String(levelFilter);
        const itemCode = (item.courseCode || item.CourseCode || '').toLowerCase();
        const matchesCode = !codeFilter || itemCode.includes(codeFilter);
        return matchesLevel && matchesCode;
    };
    
    const mods = (documentLibraryData.modules || []).filter(filterFn);
    document.getElementById('libModulesList').innerHTML = mods.map(m => `
        <div class="builder-item" draggable="true" ondragstart="handleDragStart(event, 'module', ${m.moduleId}, '${m.title.replace(/'/g, "\\'")}', ${m.level || 0})">
            <span style="color:#1d4ed8">🧩</span>
            <div style="flex:1">
                <div style="font-size:12px; font-weight:600;">${libraryEscape(m.title)}</div>
                <div style="font-size:10px; color:#64748b">ID: ${m.moduleId} ${m.level ? "| L" + m.level : ""} ${m.courseCode ? "| " + m.courseCode : ""}</div>
            </div>
        </div>
    `).join('') || '<div style="text-align:center; padding:15px; color:#94a3b8; font-size:11px;">Trống</div>';

    const lessons = (documentLibraryData.lessons || []).filter(filterFn);
    document.getElementById('libLessonsList').innerHTML = lessons.map(l => `
        <div class="builder-item" draggable="true" ondragstart="handleDragStart(event, 'lesson', ${l.lessonId}, '${l.title.replace(/'/g, "\\'")}', ${l.level || 0})">
            <span style="color:#15803d">📄</span>
            <div style="flex:1">
                <div style="font-size:12px; font-weight:600;">${libraryEscape(l.title)}</div>
                <div style="font-size:10px; color:#64748b">${l.contentType} | ID: ${l.lessonId} ${l.level ? "| L" + l.level : ""} ${l.courseCode ? "| " + l.courseCode : ""}</div>
            </div>
        </div>
    `).join('') || '<div style="text-align:center; padding:15px; color:#94a3b8; font-size:11px;">Trống</div>';

    const exams = (documentLibraryData.exams || []).filter(filterFn);
    document.getElementById('libExamsList').innerHTML = exams.map(e => `
        <div class="builder-item" draggable="true" ondragstart="handleDragStart(event, 'exam', ${e.examId}, '${e.examTitle.replace(/'/g, "\\'")}', ${e.level || 0})">
            <span style="color:#c2410c">❓</span>
            <div style="flex:1">
                <div style="font-size:12px; font-weight:600;">${libraryEscape(e.examTitle)}</div>
                <div style="font-size:10px; color:#64748b">${e.durationMinutes}p | ID: ${e.examId} ${e.level ? "| L" + e.level : ""} ${e.courseCode ? "| " + e.courseCode : ""}</div>
            </div>
        </div>
    `).join('') || '<div style="text-align:center; padding:15px; color:#94a3b8; font-size:11px;">Trống</div>';
}

async function loadCourseContent() {
    if (!currentContentCourseId) return;
    try {
        const data = await apiFetch('/api/it/courses/' + currentContentCourseId + '/content');
        currentCourseContentParams = data;
        renderBuilderStructure();
    } catch(e) {
        showToast('Lỗi tải nội dung: ' + e.message, 'error');
    }
}

function renderBuilderStructure() {
    const data = currentCourseContentParams;
    const structureList = document.getElementById('builderStructureList');
    const emptyMsg = document.getElementById('builderEmptyMessage');
    
    if ((!data.modules || data.modules.length === 0) && (!data.exams || data.exams.length === 0)) {
        structureList.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }
    
    emptyMsg.style.display = 'none';
    let html = '';
    
    if (data.modules && data.modules.length > 0) {
        data.modules.forEach(m => {
            html += `
            <div class="structure-module">
                <div class="structure-module-header">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span style="font-size:18px;">🧩</span>
                        <div>
                            <div style="font-weight:700; color:#0f172a; font-size:13px;">${libraryEscape(m.title)}</div>
                            <div style="font-size:11px; color:#64748b;">Chương • ${m.lessons ? m.lessons.length : 0} bài học ${m.level ? "• L" + m.level : ""}</div>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <button class="btn btn-secondary btn-sm" style="padding:4px 8px; border:none; background:#f1f5f9;" onclick="openEditModuleModal(${m.moduleId})"><i class="ph ph-pencil-simple"></i></button>
                        <button class="btn btn-danger btn-sm" style="padding:4px 8px; border:none; background:#fef2f2; color:#ef4444;" onclick="unlinkModule(${m.moduleId})"><i class="ph ph-trash"></i></button>
                        <button class="btn btn-primary btn-sm" style="padding:4px 8px;" onclick="openLessonModal(${m.moduleId})">➕ Bài học</button>
                    </div>
                </div>
                <div class="structure-module-body" id="drop-module-${m.moduleId}" ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleModuleDrop(event, ${m.moduleId})">
                    ${(m.lessons && m.lessons.length > 0) ? m.lessons.map(l => `
                        <div class="structure-item">
                            <div style="display:flex; align-items:center; gap:10px;">
                                <span style="font-size:13px; color:#3b82f6;">${l.contentType === "Video" ? "▶️" : "📄"}</span>
                                <span style="font-weight:600;">${libraryEscape(l.title)}</span>
                                ${l.level ? '<span class="badge-level level-' + l.level + '">L' + l.level + '</span>' : ""}
                            </div>
                            <div style="display:flex; gap:4px;">
                                <button class="btn btn-sm" style="padding:2px 6px; border:none; background:transparent;" onclick="openEditLessonModal(${l.lessonId})"><i class="ph ph-pencil-simple"></i></button>
                                <button class="btn btn-sm" style="padding:2px 6px; border:none; background:transparent; color:#ef4444;" onclick="unlinkLesson(${l.lessonId})"><i class="ph ph-trash"></i></button>
                            </div>
                        </div>
                    `).join('') : '<div style="text-align:center; padding:15px; color:#cbd5e1; font-size:11px; border:1px dashed #f1f5f9; border-radius:6px;">Kéo bài học vào đây</div>'}
                </div>
            </div>`;
        });
    }
    
    if (data.exams && data.exams.length > 0) {
        data.exams.forEach(e => {
            html += `
            <div class="structure-module" style="border-left:4px solid #f97316;">
                <div class="structure-module-header" style="background:#fff7ed;">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span style="font-size:18px;">❓</span>
                        <div>
                            <div style="font-weight:700; color:#c2410c; font-size:13px;">${libraryEscape(e.examTitle)}</div>
                            <div style="font-size:11px; color:#9a3412;">Quiz • ${e.durationMinutes}p • Đỗ ${e.passScore} ${e.level ? "• L" + e.level : ""}</div>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <button class="btn btn-secondary btn-sm" style="padding:4px 8px; border:none; background:#fff;" onclick="openEditExamModal(${e.examId})"><i class="ph ph-pencil-simple"></i></button>
                        <button class="btn btn-danger btn-sm" style="padding:4px 8px; border:none; background:#fff; color:#ef4444;" onclick="deleteExam(${e.examId})"><i class="ph ph-trash"></i></button>
                    </div>
                </div>
            </div>`;
        });
    }
    structureList.innerHTML = html;
}

// DRAG & DROP LOGIC
let dragData = null;
function handleDragStart(e, type, id, title, level) {
    dragData = { type, id, title, level };
    e.dataTransfer.setData('text/plain', id);
    if(e.target) e.target.classList.add('dragging');
}
document.addEventListener('dragend', (e) => {
    if (e.target && e.target.classList) e.target.classList.remove('dragging');
    document.querySelectorAll('.drop-zone-active').forEach(z => z.classList.remove('drop-zone-active'));
});
function handleDragOver(e) {
    e.preventDefault();
    if(e.currentTarget) e.currentTarget.classList.add('drop-zone-active');
}
function handleDragLeave(e) {
    if (e.currentTarget) e.currentTarget.classList.remove('drop-zone-active');
}
async function handleMainDrop(e) {
    e.preventDefault();
    handleDragLeave(e);
    if (!dragData) return;
    if (dragData.type === 'module') {
        if (confirm('Gán chương "' + dragData.title + '" vào khóa học này?')) {
            try {
                await apiFetch(`/api/it/modules/${dragData.id}/link-to-course/${currentContentCourseId}`, {
                    method: 'POST'
                });
                showToast('Đã gán chương vào khóa học.'); 
                loadCourseContent();
                await loadDocumentLibrary();
            } catch (err) { showToast(err.message, 'error'); }
        }
    } else if (dragData.type === 'exam') {
        if (confirm('Gán Quiz "' + dragData.title + '" vào khóa học này?')) {
            try {
                const result = await apiFetch(`/api/it/exams/${dragData.id}/link-to-course/${currentContentCourseId}`, {
                    method: 'POST'
                });
                if (result.info) {
                    showToast(result.info, 'warning');
                } else {
                    showToast('Đã gán Quiz vào khóa học.'); 
                }
                loadCourseContent();
                await loadDocumentLibrary();
            } catch (err) { 
                showToast(err.message, 'error'); 
            }
        }
    } else if (dragData.type === 'lesson') {
        showToast('Kéo bài học vào chương cụ thể!', 'warning');
    }
    dragData = null;
}
async function handleModuleDrop(e, moduleId) {
    e.stopPropagation(); e.preventDefault();
    handleDragLeave(e);
    if (!dragData || dragData.type !== 'lesson') return;
    if (confirm('Gán bài học "' + dragData.title + '" vào chương này?')) {
        try {
            await apiFetch(`/api/it/lessons/${dragData.id}/link-to-module/${moduleId}`, {
                method: 'POST'
            });
            showToast('Đã gán bài học vào chương.'); 
            loadCourseContent();
            await loadDocumentLibrary();
        } catch (err) { showToast(err.message, 'error'); }
    }
    dragData = null;
}

async function unlinkModule(moduleId) {
    if (!confirm('Gỡ chương này khỏi khóa học? (Chương vẫn còn trong Thư viện)')) return;
    try {
        await apiFetch(`/api/it/modules/${moduleId}/unlink-from-course/${currentContentCourseId}`, { method: 'POST' });
        showToast('Đã gỡ chương.');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch (e) { showToast(e.message, 'error'); }
}

async function unlinkLesson(lessonId) {
    if (!confirm('Gỡ bài học này khỏi chương?')) return;
    try {
        await apiFetch(`/api/it/lessons/${lessonId}/unlink-from-module`, { method: 'POST' });
        showToast('Đã gỡ bài học.');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch (e) { showToast(e.message, 'error'); }
}

async function unlinkExam(examId) {
    if (!confirm('Gỡ Quiz này khỏi khóa học?')) return;
    try {
        await apiFetch(`/api/it/exams/${examId}/unlink-from-course/${currentContentCourseId}`, { method: 'POST' });
        showToast('Đã gỡ Quiz.');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch (e) { showToast(e.message, 'error'); }
}

async function openLessonModal(moduleId) {
    document.getElementById('lessonModuleId').value = moduleId;
    document.getElementById('lessonTitleInput').value = '';
    document.getElementById('lessonLevelInput').value = '1';
    switchLessonSource('video', 'lesson');
    openModal('lessonModal');
}

async function submitLesson() {
    const moduleId = document.getElementById('lessonModuleId').value;
    const formData = new FormData();
    formData.append('title', document.getElementById('lessonTitleInput').value);
    formData.append('level', document.getElementById('lessonLevelInput').value);
    
    const tabs = document.querySelectorAll('.lesson-source-tab');
    let source = 'video';
    tabs.forEach(t => { if(t.classList.contains('active')) source = t.getAttribute('data-source'); });
    
    if (source === 'video') {
        formData.append('contentType', 'Video');
        const videoLink = document.getElementById('lessonVideoLinkInput').value.trim();
        const videoFile = document.getElementById('lessonVideoFileInput').files[0];
        if (videoFile) formData.append('videoFile', videoFile);
        if (videoLink) formData.append('videoUrl', videoLink);
    } else if (source === 'ai') {
        formData.append('contentType', 'Text');
        formData.append('contentBody', document.getElementById('lessonBodyInput').value);
    }

    try {
        const res = await apiFetch(`/api/it/modules/${moduleId}/lessons`, { method: 'POST', body: formData, isFormData: true });
        
        // Tải tài liệu và liên kết bổ sung
        await uploadLessonAssets(res.id, 'lessonDocFileInput', 'lessonExternalDocLinkInput');
        
        // Reset inputs
        document.getElementById('lessonDocFileInput').value = '';
        document.getElementById('lessonExternalDocLinkInput').value = '';
        document.getElementById('lessonVideoFileInput').value = '';
        document.getElementById('lessonVideoLinkInput').value = '';

        closeModal('lessonModal');
        showToast('Thêm bài học thành công!');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch (e) { showToast(e.message, 'error'); }
}

async function openEditLessonModal(id) {
    try {
        const lesson = documentLibraryData.lessons.find(l => l.lessonId == id);
        if (!lesson) return showToast('Không thấy bài học!', 'error');
        
        const idEl = document.getElementById('editLessonId');
        const titleEl = document.getElementById('editLessonTitleInput');
        const levelEl = document.getElementById('editLessonLevelInput');
        if (idEl) idEl.value = id;
        if (titleEl) titleEl.value = lesson.title || '';
        if (levelEl) levelEl.value = lesson.level || '1';
        
        const videoLinkEl = document.getElementById('editLessonVideoLinkInput');
        const docLinkEl = document.getElementById('editLessonExternalDocLinkInput');
        const videoLabelEl = document.getElementById('currentLessonVideoLabel');
        const docLabelEl = document.getElementById('currentLessonDocLabel');

        if (videoLinkEl) videoLinkEl.value = '';
        if (docLinkEl) docLinkEl.value = '';
        if (videoLabelEl) videoLabelEl.style.display = 'none';
        if (docLabelEl) docLabelEl.style.display = 'none';

        isLessonVideoDeleted = false;

        if (lesson.contentType === 'Video' || lesson.contentType === 'Document') {
            switchLessonSource('video', 'edit');
            if (lesson.videoUrl) {
                const isUploaded = String(lesson.videoUrl).startsWith('/uploads/');
                if (isUploaded) {
                    const fileName = lesson.videoUrl.split('/').pop();
                    const nameEl = document.getElementById('currentLessonVideoName');
                    if (nameEl) nameEl.textContent = fileName;
                    if (videoLabelEl) videoLabelEl.style.display = 'flex';
                } else {
                    if (videoLinkEl) videoLinkEl.value = lesson.videoUrl;
                }
            }
        } else if (lesson.contentType === 'Text') {
            switchLessonSource('ai', 'edit');
            const bodyEl = document.getElementById('editLessonBodyInput');
            if (bodyEl) bodyEl.value = lesson.contentBody || '';
        }
        
        // Hiển thị danh sách tài liệu đính kèm hiện tại
        const attachmentsContainer = document.getElementById('editLessonAttachmentsContainer');
        const attachmentsList = document.getElementById('editLessonAttachmentsList');
        if (attachmentsContainer && attachmentsList) {
            attachmentsList.innerHTML = '';
            if (lesson.attachments && lesson.attachments.length > 0) {
                attachmentsContainer.style.display = 'block';
                lesson.attachments.forEach(att => {
                    const fileName = att.fileName || att.filePath.split('/').pop();
                    attachmentsList.innerHTML += `
                        <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; font-size:12px;">
                            <span style="color:#0f172a; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; max-width:280px;" title="${fileName}">📄 ${fileName}</span>
                            <button type="button" class="btn btn-sm" style="padding:2px 6px; border:none; background:transparent; color:#ef4444; font-weight:bold; cursor:pointer;" onclick="deleteAttachment(${att.attachmentId}, ${lesson.lessonId})"><i class="ph ph-trash"></i> Xóa</button>
                        </div>
                    `;
                });
            } else {
                attachmentsContainer.style.display = 'none';
            }
        }
        
        openModal('editLessonModal');
    } catch(e) { showToast(e.message, 'error'); }
}

async function submitEditLesson() {
    const id = document.getElementById('editLessonId').value;
    const formData = new FormData();
    formData.append('title', document.getElementById('editLessonTitleInput').value);
    formData.append('level', document.getElementById('editLessonLevelInput').value);
    
    const tabs = document.querySelectorAll('.edit-lesson-source-tab');
    let source = 'video';
    tabs.forEach(t => { if(t.classList.contains('active')) source = t.getAttribute('data-source'); });
    
    if (source === 'video') {
        formData.append('contentType', 'Video');
        const link = document.getElementById('editLessonVideoLinkInput').value.trim();
        const file = document.getElementById('editLessonVideoFileInput').files[0];
        if (file) {
            formData.append('videoFile', file);
        } else if (isLessonVideoDeleted || link === '') {
            formData.append('videoUrl', ''); // Gửi chuỗi rỗng để xóa link/file video
        } else {
            formData.append('videoUrl', link);
        }
    } else if (source === 'ai') {
        formData.append('contentType', 'Text');
        formData.append('contentBody', document.getElementById('editLessonBodyInput').value);
    }

    try {
        await apiFetch(`/api/it/lessons/${id}`, { method: 'PUT', body: formData, isFormData: true });
        
        // Tải tài liệu đính kèm mới lên
        await uploadLessonAssets(id, 'editLessonDocFileInput', 'editLessonExternalDocLinkInput');
        
        // Reset các trường
        document.getElementById('editLessonDocFileInput').value = '';
        document.getElementById('editLessonExternalDocLinkInput').value = '';
        document.getElementById('editLessonVideoFileInput').value = '';
        document.getElementById('editLessonVideoLinkInput').value = '';

        closeModal('editLessonModal');
        showToast('Cập nhật bài học thành công!');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch (e) { showToast(e.message, 'error'); }
}

function deleteCurrentLessonVideo() {
    if (!confirm('Bạn có chắc chắn muốn xóa video hiện tại?')) return;
    isLessonVideoDeleted = true;
    const videoLabelEl = document.getElementById('currentLessonVideoLabel');
    if (videoLabelEl) videoLabelEl.style.display = 'none';
    const videoFileInput = document.getElementById('editLessonVideoFileInput');
    if (videoFileInput) videoFileInput.value = '';
    const videoLinkInput = document.getElementById('editLessonVideoLinkInput');
    if (videoLinkInput) videoLinkInput.value = '';
    showToast('Đã đánh dấu xóa video hiện tại. Nhấn Lưu để áp dụng.', 'warning');
}

async function deleteAttachment(id, lessonId) {
    if (!confirm('Bạn có chắc chắn muốn xóa tài liệu đính kèm này?')) return;
    try {
        await apiFetch(`/api/it/attachments/${id}`, { method: 'DELETE' });
        showToast('Đã xóa tài liệu đính kèm!');
        
        // Cập nhật lại dữ liệu thư viện
        await loadDocumentLibrary();
        
        // Tải lại danh sách tài liệu trong modal sửa bài học
        const lesson = documentLibraryData.lessons.find(l => l.lessonId == lessonId);
        if (lesson) {
            const attachmentsContainer = document.getElementById('editLessonAttachmentsContainer');
            const attachmentsList = document.getElementById('editLessonAttachmentsList');
            if (attachmentsContainer && attachmentsList) {
                attachmentsList.innerHTML = '';
                if (lesson.attachments && lesson.attachments.length > 0) {
                    attachmentsContainer.style.display = 'block';
                    lesson.attachments.forEach(att => {
                        const fileName = att.fileName || att.filePath.split('/').pop();
                        attachmentsList.innerHTML += `
                            <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; font-size:12px;">
                                <span style="color:#0f172a; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; max-width:280px;" title="${fileName}">📄 ${fileName}</span>
                                <button type="button" class="btn btn-sm" style="padding:2px 6px; border:none; background:transparent; color:#ef4444; font-weight:bold; cursor:pointer;" onclick="deleteAttachment(${att.attachmentId}, ${lessonId})"><i class="ph ph-trash"></i> Xóa</button>
                            </div>
                        `;
                    });
                } else {
                    attachmentsContainer.style.display = 'none';
                }
            }
        }
    } catch (e) {
        showToast('Lỗi khi xóa tài liệu: ' + e.message, 'error');
    }
}

async function openExamModal() {
    const title = document.getElementById('examTitleInput'); if (title) title.value = '';
    const level = document.getElementById('examLevelInput'); if (level) level.value = '1';
    const duration = document.getElementById('examDurationInput'); if (duration) duration.value = 30;
    const pass = document.getElementById('examPassScoreInput'); if (pass) pass.value = 50;
    const max = document.getElementById('examMaxAttemptsInput'); if (max) max.value = '';
    const start = document.getElementById('scheduleStartTime'); if (start) start.value = '';
    const end = document.getElementById('scheduleEndTime'); if (end) end.value = '';
    
    const deptInput = document.getElementById('examTargetDeptInput');
    if (deptInput) {
        deptInput.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + loadedDepartmentsList.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
    }
    openModal('examModal');
}

async function submitExam() {
    const body = {
        examTitle: document.getElementById('examTitleInput')?.value,
        level: parseInt(document.getElementById('examLevelInput')?.value) || null,
        durationMinutes: parseInt(document.getElementById('examDurationInput')?.value) || 30,
        passScore: parseFloat(document.getElementById('examPassScoreInput')?.value) || 50,
        maxAttempts: parseInt(document.getElementById('examMaxAttemptsInput')?.value) || null,
        startDate: document.getElementById('scheduleStartTime')?.value || null,
        endDate: document.getElementById('scheduleEndTime')?.value || null,
        targetDepartmentId: parseInt(document.getElementById('examTargetDeptInput')?.value) || null
    };
    if (!body.examTitle) { showToast('Yêu cầu nhập tên bài kiểm tra!', 'error'); return; }
    try {
        const finalBody = { ...body, aiQuestions: lastGeneratedQuestions };
        await apiFetch(`/api/it/courses/${currentContentCourseId}/exams`, { method: 'POST', body: JSON.stringify(finalBody) });
        lastGeneratedQuestions = [];
        closeModal('examModal');
        showToast('Tạo bài kiểm tra thành công!');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch(e) {
        showToast(e.message || 'Lỗi tạo bài kiểm tra', 'error');
    }
}

async function renderExamDetails(examId, title) {
    document.getElementById('contentEmptyState').style.display = 'none';
    const activeState = document.getElementById('contentActiveState');
    activeState.style.display = 'block';
    
    activeState.innerHTML = `<div style="text-align:center; padding:30px; color:#94a3b8">Đang tải câu hỏi...</div>`;
    
    try {
        const questions = await apiFetch(`/api/it/exams/${examId}/questions`);
        let html = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #e2e8f0; padding-bottom:10px;">
            <h2 style="margin:0; font-size:18px;">Quiz: ${title}</h2>
            <div style="display:flex;gap:8px">
                <button class="btn btn-secondary btn-sm" onclick="openEditExamModal(${examId})"><i class="ph ph-pencil-simple"></i> Sửa</button>
                <button class="btn btn-danger btn-sm" onclick="deleteExam(${examId})"><i class="ph ph-trash"></i> Xóa</button>
                <button class="btn btn-primary btn-sm" onclick="openQuestionModal(${examId})"><i class="ph ph-plus"></i> Thêm Câu Hỏi</button>
            </div>
        </div>`;
        
        if (questions && questions.length > 0) {
            let qhtml = '<ul style="list-style:none; padding:0; display:flex; flex-direction:column; gap:15px;">';
            questions.forEach((q, idx) => {
                let optionsHtml = '';
                if(q.options) {
                    optionsHtml = '<div style="margin-top:8px; display:grid; grid-template-columns:1fr 1fr; gap:5px;">';
                    q.options.forEach(o => {
                        optionsHtml += `<div style="padding:4px 8px; border-radius:4px; font-size:13px; ${o.isCorrect ? 'background:#dcfce7;color:#166534;font-weight:bold;' : 'background:#f1f5f9;color:#475569;'}">${o.isCorrect ? '✔' : '⚪'} ${o.optionText}</div>`;
                    });
                    optionsHtml += '</div>';
                }
                qhtml += `<li style="padding:15px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc; position:relative;">
                    <div style="font-weight:bold; color:#1e293b; margin-bottom:5px;">Câu ${idx+1}: <span style="font-weight:normal">${q.questionText}</span></div>
                    <div style="font-size:12px; color:#3b82f6; margin-bottom:5px;">Điểm: ${q.points}</div>
                    ${optionsHtml}
                    <button class="btn btn-danger btn-sm" style="position:absolute; top:10px; right:10px;" onclick="deleteQuestion(${examId}, ${q.questionId})">Xóa</button>
                </li>`;
            });
            qhtml += '</ul>';
            html += qhtml;
        } else {
            html += `<div style="text-align:center; padding:30px; background:#f8fafc; color:#94a3b8; border-radius:4px;">Chưa có câu hỏi nào. Bạn hãy nhấn Thêm.</div>`;
        }
        activeState.innerHTML = html;
    } catch(e) {
        activeState.innerHTML = `<div style="color:red">Lỗi: ${e.message}</div>`;
    }
}

function openQuestionModal(examId) {
    document.getElementById('questionExamId').value = examId;
    document.getElementById('qTextInput').value = '';
    document.getElementById('qPointsInput').value = '10';
    document.getElementById('qOpt1').value = '';
    document.getElementById('qOpt2').value = '';
    document.getElementById('qOpt3').value = '';
    document.getElementById('qOpt4').value = '';
    openModal('questionModal');
}

async function submitQuestion() {
    const examId = document.getElementById('questionExamId').value;
    const correctVal = document.querySelector('input[name="qCorrectOption"]:checked').value;
    const body = {
        questionText: document.getElementById('qTextInput').value,
        points: parseFloat(document.getElementById('qPointsInput').value) || 10,
        options: []
    };
    
    if (!body.questionText) { showToast('Yêu cầu nhập nội dung!', 'error'); return; }
    
    for (let i = 1; i <= 4; i++) {
        const text = document.getElementById('qOpt' + i).value;
        if (text.trim() !== "") {
            body.options.push({ optionText: text, isCorrect: (correctVal == i) });
        }
    }
    
    if (body.options.length < 2) { showToast('Yêu cầu ít nhất 2 đáp án!', 'error'); return; }
    
    try {
        await apiFetch(`/api/it/exams/${examId}/questions`, { method: 'POST', body: JSON.stringify(body) });
        closeModal('questionModal');
        showToast('Câu Hỏi đã được thêm!');
        renderExamDetails(examId, 'Loading...'); 
        setTimeout(() => loadCourseContent(), 500);
    } catch (e) {
        showToast(e.message || 'Lỗi thêm câu hỏi', 'error');
    }
}

async function suggestQuestionWithAI() {
    const context = document.getElementById('aiQuestionContext').value.trim();
    const btn = document.getElementById('btnSuggestQuestionAI');
    
    if (!context) {
        showToast('Vui lòng nhập chủ đề gợi ý!', 'warning');
        return;
    }

    try {
        if (btn) btn.disabled = true;
        showToast('AI đang soạn câu hỏi...', 'info');
        
        const result = await apiFetch('/api/it/generate-quiz-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt: context })
        });

        if (result && result.questions && result.questions.length > 0) {
            const q = result.questions[0];
            document.getElementById('qTextInput').value = q.questionText;
            
            if (q.options && q.options.length >= 2) {
                for (let i = 1; i <= 4; i++) {
                    const optInput = document.getElementById('qOpt' + i);
                    const radio = document.querySelector(`input[name="qCorrectOption"][value="${i}"]`);
                    if (optInput) {
                        optInput.value = q.options[i-1] ? (typeof q.options[i-1] === 'string' ? q.options[i-1] : (q.options[i-1].optionText || '')) : '';
                    }
                    const isCorrectOpt = q.options[i-1] && (typeof q.options[i-1] === 'object' ? (q.options[i-1].isCorrect || q.options[i-1].IsCorrect || false) : (i === ((q.correctOptionIndex || 0) + 1)));
                    if (radio && isCorrectOpt) {
                        radio.checked = true;
                    }
                }
            }
            showToast('AI đã gợi ý xong!', 'success');
        } else {
            showToast('AI không trả về kết quả phù hợp.', 'warning');
        }
    } catch (e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function deleteQuestion(examId, questionId) {
    if (!confirm('Xóa câu hỏi này?')) return;
    try {
        await apiFetch(`/api/it/exams/${examId}/questions/${questionId}`, { method: 'DELETE' });
        showToast('Đã xóa', 'warning');
        renderExamDetails(examId, 'Loading...');
    } catch(e) {
        showToast(e.message || 'Lỗi xóa câu hỏi', 'error');
    }
}

const debouncedLoadUsers = debounce(() => loadUsers(1), 400);

// ============================================================
// CATEGORIES
// ============================================================
let loadedCategoriesList = [];
// ==== Popover Logic cho Danh mục ====
function closeAllCategoryPopovers() {
    document.querySelectorAll('.category-popover').forEach(el => el.remove());
}

document.addEventListener('click', function(e) {
    if (!e.target.closest('.category-popover') && !e.target.closest('.badge-popover-trigger')) {
        closeAllCategoryPopovers();
    }
});

async function toggleCategoryPopover(event, type, categoryId, categoryName, isGlobal) {
    event.stopPropagation();
    
    // Check if this popover is already open
    const targetBadge = event.currentTarget;
    const existingPopover = document.querySelector(`.category-popover[data-target="${categoryId}-${type}"]`);
    
    closeAllCategoryPopovers(); // always close others
    
    if (existingPopover) {
        return; // It was open, now closed
    }

    // Create popover
    const popover = document.createElement('div');
    popover.className = 'category-popover';
    popover.dataset.target = `${categoryId}-${type}`;
    
    // Style (No shadow, just border and 12px radius, max-height 200px)
    popover.style.position = 'absolute';
    popover.style.background = '#FFFFFF';
    popover.style.border = '1px solid var(--border-color)';
    popover.style.borderRadius = '12px';
    popover.style.minWidth = '220px';
    popover.style.maxHeight = '200px';
    popover.style.overflowY = 'auto';
    popover.style.zIndex = '1050';
    popover.style.padding = '8px';
    popover.innerHTML = '<div style="text-align:center; padding: 12px;"><div class="spinner" style="width:20px;height:20px;border-width:2px;"></div></div>';
    
    document.body.appendChild(popover);
    
    // Auto-position
    const rect = targetBadge.getBoundingClientRect();
    popover.style.top = (rect.bottom + window.scrollY + 8) + 'px';
    popover.style.left = (rect.left + window.scrollX) + 'px';

    try {
        let itemsHtml = '';
        if (type === 'departments') {
            if (isGlobal) {
                // If global, list all from loadedDepartmentsList or a special empty state
                itemsHtml = `<div style="padding: 12px 8px; text-align:center;">
                    <div style="font-size:32px; margin-bottom:8px;">🌐</div>
                    <div style="font-size:13px; font-weight:600; color:var(--color-text);">Áp dụng toàn công ty</div>
                    <div style="font-size:12px; color:var(--color-text-muted);">(${loadedDepartmentsList.length} phòng ban)</div>
                </div>`;
            } else {
                const depts = await apiFetch(`/api/it/categories/${categoryId}/departments`);
                if (!depts || depts.length === 0) {
                    itemsHtml = '<div style="padding: 12px; text-align:center; color: var(--color-text-muted); font-size: 13px;">Chưa gán phòng ban nào</div>';
                } else {
                    itemsHtml = depts.map(d => `<div style="padding: 8px 12px; font-size: 13px; color: var(--color-text); display:flex; align-items:center; gap:8px; border-bottom:1px solid rgba(0,0,0,0.04);">
                        <i class="ph ph-folder" style="color:var(--color-text-muted)"></i>
                        <span style="font-weight:500">${escapeHtml(d.departmentName)}</span>
                    </div>`).join('');
                }
            }
        } else if (type === 'courses') {
            const courses = await apiFetch(`/api/it/categories/${categoryId}/courses`);
            if (!courses || courses.length === 0) {
                itemsHtml = '<div style="padding: 12px; text-align:center; color: var(--color-text-muted); font-size: 13px;">Chưa gán khóa học nào</div>';
            } else {
                itemsHtml = courses.map(c => `<div style="padding: 8px 12px; font-size: 13px; color: var(--color-text); display:flex; align-items:center; gap:8px; border-bottom:1px solid rgba(0,0,0,0.04);">
                    <i class="ph ph-book" style="color:var(--color-text-muted)"></i>
                    <span style="font-weight:500">${escapeHtml(c.title || c.courseTitle)}</span>
                </div>`).join('');
            }
        }
        
        popover.innerHTML = itemsHtml;
        
        // Remove last border-bottom
        const lastChild = popover.lastElementChild;
        if(lastChild && lastChild.style) lastChild.style.borderBottom = 'none';
        
    } catch (e) {
        popover.innerHTML = `<div style="padding: 12px; text-align:center; color: var(--color-danger); font-size: 13px;">Lỗi: ${e.message}</div>`;
    }
}

async function loadCategories() {
    try {
        const cats = await apiFetch('/api/it/categories');
        loadedCategoriesList = cats || [];
        const container = document.getElementById('itCategoriesCardsContainer');
        if (container) {
            container.innerHTML = loadedCategoriesList.map(c => {
                const escapedName = (c.categoryName || '').replace(/'/g, "\\'");
                const scopeBadge = c.isGlobal === false
                    ? `<span class="badge badge-popover-trigger" style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;cursor:pointer;border-radius:999px;padding:4px 10px; transition: background 0.2s;" onmouseover="this.style.background='#dbeafe'" onmouseout="this.style.background='#eff6ff'" onclick="toggleCategoryPopover(event, 'departments', ${c.categoryId}, '${escapedName}', false)"><i class="ph ph-buildings"></i> ${c.departmentCount} phòng ban</span>`
                    : `<span class="badge badge-popover-trigger" style="background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;cursor:pointer;border-radius:999px;padding:4px 10px; transition: background 0.2s;" onmouseover="this.style.background='#dcfce7'" onmouseout="this.style.background='#f0fdf4'" onclick="toggleCategoryPopover(event, 'departments', ${c.categoryId}, '${escapedName}', true)"><i class="ph ph-globe"></i> Toàn công ty</span>`;
                
                return `
                <div class="card" style="padding: 16px; border-radius: 16px; box-shadow: none; border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 16px; transition: all 0.2s ease;">
                    <div style="display: flex; gap: 16px; align-items: center; flex: 1;">
                        <div class="course-icon-box" style="width: 48px; height: 48px; border-radius: 50%; background: color-mix(in srgb, var(--color-primary) 10%, transparent); color: var(--color-primary); display: flex; align-items: center; justify-content: center; font-size: 24px;">
                            <i class="ph ph-folders"></i>
                        </div>
                        <div class="course-list-info" style="flex: 1;">
                            <div style="font-weight: 600; font-size: 15px; color: var(--color-text); margin-bottom: 2px;">
                                ${escapeHtml(c.categoryName)}
                            </div>
                            <div style="font-size: 13px; color: var(--color-text-muted); font-weight: 400;">
                                Mã ID: ${c.categoryId}
                            </div>
                        </div>
                    </div>
                    
                    <div style="flex: 1; display: flex; align-items: center; gap: 12px;">
                        ${scopeBadge}
                    </div>
                    
                    <div style="flex: 0.5; display: flex; align-items: center; gap: 6px; color: var(--color-text-secondary); font-size: 14px; font-weight: 500;">
                        <span class="badge badge-info badge-popover-trigger" style="cursor:pointer;font-weight:600;border-radius:999px;padding:4px 10px; transition: background 0.2s;" onmouseover="this.style.background='#e0f2fe'" onmouseout="this.style.background=''" onclick="toggleCategoryPopover(event, 'courses', ${c.categoryId}, '${escapedName}', false)"><i class="ph ph-books"></i> ${c.courseCount} khóa</span>
                    </div>

                    <div style="display:flex; gap:8px; align-items:center;">
                        <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary);" onclick="window.location.href='/IT/CategoryEdit/${c.categoryId}'" title="Sửa danh mục"><i class="ph ph-pencil-simple"></i></button>
                        <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-danger);" onclick="deleteCategory(${c.categoryId}, '${escapedName}', ${c.courseCount})" title="Xóa danh mục"><i class="ph ph-trash"></i></button>
                    </div>
                </div>`;
            }).join('') || '<div style="text-align:center; padding:40px; color: var(--color-text-muted);"><i class="ph ph-empty" style="font-size:48px; margin-bottom: 12px; opacity: 0.5;"></i><br>Chưa có danh mục nào</div>';
        }

        if (typeof refreshCourseCategoryDropdown === 'function') refreshCourseCategoryDropdown();
    } catch(e) {
        const container = document.getElementById('itCategoriesCardsContainer');
        if(container) container.innerHTML = `<div style="text-align:center; padding:40px; color: var(--color-danger);"><i class="ph ph-warning-circle" style="font-size: 32px; margin-bottom: 8px;"></i><br>Lỗi tải dữ liệu: ${e.message}</div>`;
    }
}



async function openCategoryDepartmentsModal(categoryId, categoryName, isGlobal) {
    if (isGlobal) {
        showToast('Danh mục này áp dụng cho toàn bộ công ty.', 'info');
        return;
    }

    document.getElementById('categoryDepartmentsModalTitle').textContent = 'Phòng ban áp dụng: ' + categoryName;
    const content = document.getElementById('categoryDepartmentsContent');
    const loading = document.getElementById('categoryDepartmentsLoading');
    
    content.innerHTML = '';
    content.style.display = 'none';
    loading.style.display = 'block';
    openModal('categoryDepartmentsModal');

    try {
        const depts = await apiFetch(`/api/it/categories/${categoryId}/departments`);
        loading.style.display = 'none';
        content.style.display = 'block';

        if (!depts || depts.length === 0) {
            content.innerHTML = '<div style="text-align:center; padding: 20px; color:#64748b;">Chưa có phòng ban nào được gán.</div>';
            return;
        }

        let html = '<table class="modern-table" style="margin-bottom:0"><thead><tr><th>ID</th><th>Tên phòng ban</th></tr></thead><tbody>';
        depts.forEach(d => {
            html += `<tr><td style="color:#64748b;font-size:0.85rem;font-weight:600">#${d.departmentId}</td><td><strong>${escapeHtml(d.departmentName)}</strong></td></tr>`;
        });
        html += '</tbody></table>';
        content.innerHTML = html;
    } catch (e) {
        loading.style.display = 'none';
        content.style.display = 'block';
        content.innerHTML = `<div style="text-align:center; padding: 20px; color:red;">Lỗi tải dữ liệu: ${e.message}</div>`;
    }
}

async function openCategoryCoursesModal(categoryId, categoryName) {
    document.getElementById('categoryCoursesModalTitle').textContent = 'Khóa học thuộc danh mục: ' + categoryName;
    const content = document.getElementById('categoryCoursesContent');
    const loading = document.getElementById('categoryCoursesLoading');
    
    content.innerHTML = '';
    content.style.display = 'none';
    loading.style.display = 'block';
    openModal('categoryCoursesModal');

    try {
        const courses = await apiFetch(`/api/it/categories/${categoryId}/courses`);
        loading.style.display = 'none';
        content.style.display = 'block';

        if (!courses || courses.length === 0) {
            content.innerHTML = '<div style="text-align:center; padding: 20px; color:#64748b;">Chưa có khóa học nào thuộc danh mục này</div>';
            return;
        }

        let html = '<table class="modern-table" style="margin-bottom:0"><thead><tr><th>ID</th><th>Tên khóa học</th><th>Trạng thái</th><th>Số học viên</th><th>Thao tác</th></tr></thead><tbody>';
        courses.forEach(c => {
            html += `<tr>
                <td style="color:#64748b;font-size:0.85rem;font-weight:600">#${c.courseId}</td>
                <td><strong>${escapeHtml(c.title)}</strong></td>
                <td>${statusBadge(c.status)}</td>
                <td style="font-weight:600;color:#0f172a">${fmtNumber(c.enrolledCount)} <span style="font-size:0.75rem;font-weight:400;color:#64748b">người</span></td>
                <td>
                    <button class="modern-btn modern-btn-primary" onclick="closeModal('categoryCoursesModal'); navigate('courses'); const filter = document.getElementById('courseCategoryFilter'); if (filter) { filter.value = ${categoryId}; debouncedLoadCourses(); }">Quản lý &rarr;</button>
                </td>
            </tr>`;
        });
        html += '</tbody></table>';
        content.innerHTML = html;
    } catch (e) {
        loading.style.display = 'none';
        content.style.display = 'block';
        content.innerHTML = `<div style="text-align:center; padding: 20px; color:red;">Lỗi tải dữ liệu: ${e.message}</div>`;
    }
}

// Global variables for multi-select
let categoryEditSelectedDepartments = new Set();
let categoryEditSelectedCourses = new Set();
let allAvailableCourses = [];

async function openEditCategoryModal(id) {
    const cat = loadedCategoriesList.find(c => c.categoryId === id);
    if(!cat) return;
    
    document.getElementById('categoryModalId').value = id;
    document.getElementById('categoryModalTitle').textContent = 'Cập nhật danh mục';
    document.getElementById('categoryModalIdDisplay').value = id;
    document.getElementById('categoryModalName').value = cat.categoryName;
    
    // reset selections
    categoryEditSelectedDepartments.clear();
    categoryEditSelectedCourses.clear();

    // Load courses if not loaded
    if (allAvailableCourses.length === 0) {
        try {
            const res = await apiFetch('/api/it/courses');
            allAvailableCourses = res.courses || [];
        } catch (e) {
            console.error("Failed to load courses", e);
        }
    }

    try {
        const depts = await apiFetch(`/api/it/categories/${id}/departments`);
        depts.forEach(d => categoryEditSelectedDepartments.add(d.departmentId));
    } catch(e) {}
    
    try {
        const courses = await apiFetch(`/api/it/categories/${id}/courses`);
        courses.forEach(c => categoryEditSelectedCourses.add(c.courseId));
    } catch(e) {}

    renderCategoryDepartmentPills();
    renderCategoryCoursePills();
    openModal('categoryModal');
}

async function openCreateCategoryModal() {
    document.getElementById('categoryModalId').value = '';
    document.getElementById('categoryModalTitle').textContent = 'Thêm danh mục';
    document.getElementById('categoryModalIdDisplay').value = 'Tự động';
    document.getElementById('categoryModalName').value = '';
    
    categoryEditSelectedDepartments.clear();
    categoryEditSelectedCourses.clear();

    if (allAvailableCourses.length === 0) {
        try {
            const res = await apiFetch('/api/it/courses');
            allAvailableCourses = res.courses || [];
        } catch (e) {
            console.error("Failed to load courses", e);
        }
    }

    renderCategoryDepartmentPills();
    renderCategoryCoursePills();
    openModal('categoryModal');
}

function renderCategoryDepartmentPills() {
    const container = document.getElementById('departmentPillsContainer');
    if(!container) return;
    let html = `<div class="dept-pill ${categoryEditSelectedDepartments.size === 0 ? 'active' : ''}" onclick="toggleCategoryEditDept('all')">🌐 Toàn công ty</div>`;
    
    loadedDepartmentsList.forEach(d => {
        const active = categoryEditSelectedDepartments.has(d.departmentId) ? 'active' : '';
        html += `<div class="dept-pill ${active}" onclick="toggleCategoryEditDept(${d.departmentId})">${escapeHtml(d.departmentName)}</div>`;
    });
    container.innerHTML = html;
}

function toggleCategoryEditDept(id) {
    if (id === 'all') {
        categoryEditSelectedDepartments.clear();
    } else {
        if (categoryEditSelectedDepartments.has(id)) {
            categoryEditSelectedDepartments.delete(id);
        } else {
            categoryEditSelectedDepartments.add(id);
        }
    }
    renderCategoryDepartmentPills();
}

function renderCategoryCoursePills() {
    const container = document.getElementById('coursePillsContainer');
    if(!container) return;
    
    let html = '';
    allAvailableCourses.forEach(c => {
        const active = categoryEditSelectedCourses.has(c.courseId) ? 'active' : '';
        html += `<div class="dept-pill ${active}" onclick="toggleCategoryEditCourse(${c.courseId})">${escapeHtml(c.title)}</div>`;
    });
    if (allAvailableCourses.length === 0) {
        html = '<div style="color:var(--color-text-muted); font-size:13px; padding:4px;">Chưa có khóa học nào để gán</div>';
    }
    container.innerHTML = html;
}

function toggleCategoryEditCourse(id) {
    if (categoryEditSelectedCourses.has(id)) {
        categoryEditSelectedCourses.delete(id);
    } else {
        categoryEditSelectedCourses.add(id);
    }
    renderCategoryCoursePills();
}

async function submitCategory() {
    const id = document.getElementById('categoryModalId').value;
    const name = document.getElementById('categoryModalName').value.trim();
    if (!name) return showToast('Vui lòng nhập tên danh mục', 'error');

    const isGlobal = categoryEditSelectedDepartments.size === 0;
    
    const body = { 
        categoryName: name, 
        departmentIds: isGlobal ? [] : Array.from(categoryEditSelectedDepartments),
        courseIds: Array.from(categoryEditSelectedCourses)
    };

    try {
        const res = await apiFetch(id ? `/api/it/categories/${id}` : '/api/it/categories', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(body)
        });
        if (res.error) throw new Error(res.error);
        
        showToast(id ? 'Cập nhật thành công' : 'Thêm thành công', 'success');
        closeModal('categoryModal');
        loadCategories();
    } catch(e) {
        showToast('Lỗi: ' + e.message, 'error');
    }
}
function jumpToCourses(categoryId) {
    navigate('courses');
    const filter = document.getElementById('courseCategoryFilter');
    if (filter) { filter.value = categoryId; debouncedLoadCourses(); }
}
function jumpToFaqs(categoryName) {
    navigate('faqs');
    const filter = document.getElementById('faqSearch');
    if (filter) { filter.value = categoryName; debouncedLoadFaqs(); }
}
function jumpToQuestions() {
    navigate('documents');
    if (typeof switchLibraryTab === 'function') switchLibraryTab('questions');
}







async function deleteCategory(id, name, courseCount) {
    if (courseCount > 0) {
        const res = await Swal.fire({
            title: `Cảnh báo: Danh mục đang chứa khóa học!`,
            text: `Danh mục "${name}" đang chứa ${courseCount} khóa học. Việc xóa danh mục này có thể làm mất kết nối của các khóa học bên trong. Bạn có CHẮC CHẮN muốn xóa?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Vẫn Xóa',
            cancelButtonText: 'Hủy',
            customClass: { confirmButton: 'btn btn-danger', cancelButton: 'btn btn-secondary' }
        });
        if (!res.isConfirmed) return;
        
        const res2 = await Swal.fire({
            title: `Xác nhận lần 2`,
            text: `Hành động này không thể hoàn tác. Bạn có thực sự muốn xóa "${name}" vĩnh viễn?`,
            icon: 'error',
            showCancelButton: true,
            confirmButtonText: 'Xóa vĩnh viễn',
            cancelButtonText: 'Hủy',
            customClass: { confirmButton: 'btn btn-danger', cancelButton: 'btn btn-secondary' }
        });
        if (!res2.isConfirmed) return;
    } else {
        if (!confirm(`Xóa danh mục "${name}"?`)) return;
    }
    
    try {
        await apiFetch(`/api/it/categories/${id}`, { method: 'DELETE' });
        showToast('Đã xóa!', 'warning');
        loadCategories();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

// ============================================================
// FAQS
// ============================================================
let loadedFaqsList = [];
async function loadFaqs() {
    const search = document.getElementById('faqSearch')?.value || '';
    try {
        const faqs = await apiFetch(`/api/it/faqs?search=${encodeURIComponent(search)}`);
        loadedFaqsList = faqs || [];
        document.getElementById('faqsTable').innerHTML = loadedFaqsList.map(f => `
            <tr>
                <td style="max-width:280px"><strong>${f.question}</strong></td>
                <td style="max-width:300px;color:#475569;font-size:13px">${(f.answer||'').substring(0,120)}${f.answer && f.answer.length>120?'...':''}</td>
                <td><span class="badge badge-info">${f.categoryName}</span></td>
                <td>
                    <button class="btn btn-secondary btn-sm" onclick="openEditFaqModal(${f.faqId})"><i class="ph ph-pencil-simple"></i></button>
                    <button class="btn btn-danger btn-sm" onclick="deleteFaq(${f.faqId})" style="padding:6px"><i class="ph ph-trash"></i></button>
                </td>
            </tr>`).join('') || '<tr><td colspan="4" style="text-align:center">Chưa có FAQ nào</td></tr>';
    } catch(e) {
        document.getElementById('faqsTable').innerHTML = '<tr><td colspan="4" style="color:red">Lỗi tải dữ liệu</td></tr>';
    }
}
const debouncedLoadFaqs = debounce(() => loadFaqs(), 400);

async function openCreateFaqModal() {
    document.getElementById('faqModalTitle').innerHTML = '<i class="ph ph-plus"></i> Thêm FAQ';
    document.getElementById('faqModalId').value = '';
    document.getElementById('faqModalQ').value = '';
    document.getElementById('faqModalA').value = '';
    await refreshFaqCatDropdown();
    openModal('faqModal');
}

async function openEditFaqModal(id) {
    const f = loadedFaqsList.find(x => x.faqId == id);
    if (!f) return;
    document.getElementById('faqModalTitle').innerHTML = '<i class="ph ph-pencil-simple"></i> Sửa FAQ';
    document.getElementById('faqModalId').value = id;
    document.getElementById('faqModalQ').value = f.question || '';
    document.getElementById('faqModalA').value = f.answer || '';
    await refreshFaqCatDropdown(f.categoryId);
    openModal('faqModal');
}

async function refreshFaqCatDropdown(selectedId) {
    try {
        if (!loadedCategoriesList.length) await loadCategories();
        const opts = '<option value="">-- Chọn danh mục --</option>' + loadedCategoriesList.map(c =>
            `<option value="${c.categoryId}" ${c.categoryId == selectedId ? 'selected' : ''}>${c.categoryName}</option>`).join('');
        document.getElementById('faqModalCat').innerHTML = opts;
    } catch(e) { }
}

async function submitFaq() {
    const id = document.getElementById('faqModalId').value;
    const body = {
        question: document.getElementById('faqModalQ').value,
        answer: document.getElementById('faqModalA').value,
        categoryId: parseInt(document.getElementById('faqModalCat').value) || null
    };
    if (!body.question) { showToast('Nhập câu hỏi!', 'error'); return; }
    try {
        if (id) {
            await apiFetch(`/api/it/faqs/${id}`, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Cập nhật FAQ thành công!');
        } else {
            await apiFetch('/api/it/faqs', { method: 'POST', body: JSON.stringify(body) });
            showToast('Thêm FAQ thành công!');
        }
        closeModal('faqModal');
        loadFaqs();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

async function deleteFaq(id) {
    if (!confirm('Xóa FAQ này?')) return;
    try {
        await apiFetch(`/api/it/faqs/${id}`, { method: 'DELETE' });
        showToast('Đã xóa!', 'warning');
        loadFaqs();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

// ============================================================
// ANALYTICS
// ============================================================
let analyticsCharts = {};
async function loadAnalytics(isMock = false) {
    try {
        const url = isMock ? '/api/it/analytics?mock=true' : '/api/it/analytics';
        const data = await apiFetch(url);

        if (data.userByDept && data.userByDept.length) {
            const ctx1 = document.getElementById('deptChart').getContext('2d');
            if (analyticsCharts.dept) analyticsCharts.dept.destroy();
            analyticsCharts.dept = new Chart(ctx1, {
                type: 'bar',
                data: {
                    labels: data.userByDept.map(d => d.department),
                    datasets: [{ label: 'Nhân viên', data: data.userByDept.map(d => d.userCount),
                        backgroundColor: '#3b82f6', borderRadius: 4 }]
                },
                options: { 
                    plugins: { legend: { display: false } }, 
                    scales: { 
                        x: { ticks: { callback: function(val) { let label = this.getLabelForValue(val); return label.length > 12 ? label.substr(0, 12) + '...' : label; } } },
                        y: { beginAtZero: true, ticks: { precision: 0 } } 
                    } 
                }
            });
        }

        if (data.courseByCategory && data.courseByCategory.length) {
            const ctx2 = document.getElementById('catChart').getContext('2d');
            if (analyticsCharts.cat) analyticsCharts.cat.destroy();
            analyticsCharts.cat = new Chart(ctx2, {
                type: 'doughnut',
                data: {
                    labels: data.courseByCategory.map(c => c.category),
                    datasets: [{ data: data.courseByCategory.map(c => c.courseCount),
                        backgroundColor: ['#60A5FA','#34D399','#FBBF24','#818CF8','#F87171','#2DD4BF','#A78BFA'] }]
                },
                options: { plugins: { legend: { position: 'right' } } }
            });
        }

        if (data.enrollmentByMonth && data.enrollmentByMonth.length) {
            const ctx3 = document.getElementById('enrollChart').getContext('2d');
            if (analyticsCharts.enroll) analyticsCharts.enroll.destroy();
            analyticsCharts.enroll = new Chart(ctx3, {
                type: 'line',
                data: {
                    labels: data.enrollmentByMonth.map(e => `${e.month}/${e.year}`),
                    datasets: [{ label: 'Lượt đăng ký', data: data.enrollmentByMonth.map(e => e.count),
                        borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.1)', fill: true, tension: 0.4 }]
                },
                options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
            });
        }

        const es = data.examStats;
        if (es && es.total > 0) {
            const ctx4 = document.getElementById('examChart').getContext('2d');
            if (analyticsCharts.exam) analyticsCharts.exam.destroy();
            analyticsCharts.exam = new Chart(ctx4, {
                type: 'doughnut',
                data: {
                    labels: ['Đạt', 'Không đạt'],
                    datasets: [{ data: [es.passed, es.failed], backgroundColor: ['#5eead4', '#fdba74'] }]
                },
                options: { plugins: { legend: { position: 'bottom' } } }
            });
            document.getElementById('examStatText').textContent = `Tỉ lệ pass: ${es.passRate}% (${es.passed}/${es.total} lượt thi)`;
        } else {
            document.getElementById('examStatText').textContent = 'Chưa có dữ liệu thi';
        }

        document.getElementById('topCoursesTable').innerHTML = (data.topCourses || []).map((c, i) =>
            `<tr><td><strong>#${i+1}</strong></td><td>${c.title}</td><td><span style="background:#F1F5F9; color:#475467; font-weight:500; padding:4px 8px; border-radius:4px; font-size:11px;">${c.enrollments} học viên</span></td></tr>`
        ).join('') || '<tr><td colspan="3" style="text-align:center">Chưa có dữ liệu</td></tr>';
    } catch(e) { showToast('Lỗi tải analytics: ' + e.message, 'error'); }
}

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

// ============================================================
// BACKUP
// ============================================================
async function loadBackupLogs() {
    try {
        const logs = await apiFetch('/api/it/backuplogs');
        document.getElementById('backupLogsTable').innerHTML = (logs || []).map(b => `
            <tr>
                <td>${b.backupId}</td>
                <td><code style="font-size:12px">${b.fileName}</code></td>
                <td><span class="badge ${b.backupType==='Full'?'badge-info':b.backupType==='Incremental'?'badge-purple':'badge-green'}">${b.backupType}</span></td>
                <td>${fmtDateTime(b.createdAt)}</td>
                <td>
                    <div style="display:flex; gap:8px">
                        <button class="btn btn-sm" style="background:#e0f2fe;color:#0369a1;border:none;padding:4px 8px;font-size:12px;font-weight:600" onclick="downloadBackup(${b.backupId})" title="Tải xuống">📥 Tải xuống</button>
                        <button class="btn btn-danger btn-sm" style="padding:4px 8px;font-size:12px;font-weight:600" onclick="deleteBackup(${b.backupId})" title="Xóa"><i class="ph ph-trash"></i> Xóa</button>
                    </div>
                </td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center">Chưa có bản backup nào</td></tr>';
    } catch(e) {
        showToast('Lỗi tải backup logs', 'error');
    }
}

async function downloadBackup(id) {
    try {
        const url = `/api/it/backuplogs/download/${id}`;
        const response = await fetch(url);
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Lỗi server: ' + response.status);
        }
        const blob = await response.blob();
        const contentDisp = response.headers.get('Content-Disposition') || '';
        let fileName = `LMS_Backup_${id}.sql`;
        const match = contentDisp.match(/filename[^;=\n]*=((['"])(.*?)\2|([^;\n]*))/);
        if (match) fileName = match[3] || match[4] || fileName;

        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
        showToast('Tải file backup thành công: ' + fileName, 'success');
    } catch(e) {
        showToast('Lỗi tải file backup: ' + (e.message || e), 'error');
    }
}

async function deleteBackup(id) {
    if (!confirm('Bạn có chắc chắn muốn xóa bản backup này không?')) return;
    try {
        await apiFetch(`/api/it/backuplogs/${id}`, { method: 'DELETE' });
        showToast('Đã xóa bản backup.', 'success');
        loadBackupLogs();
    } catch (e) {
        showToast(e.message || 'Lỗi xóa bản backup', 'error');
    }
}


async function createBackup() {
    const backupType = document.getElementById('backupTypeSelect').value;
    const msgEl = document.getElementById('backupMsg');
    msgEl.textContent = '⌛ Đang tạo backup...';
    try {
        const res = await apiFetch('/api/it/backuplogs', { method: 'POST', body: JSON.stringify({ backupType }) });
        msgEl.textContent = `✅ Backup thành công! File: ${res.fileName}`;
        showToast('Tạo backup thành công!', 'success');
        loadBackupLogs();
    } catch(e) {
        msgEl.textContent = '❌ Lỗi: ' + e.message;
        showToast('Lỗi tạo backup: ' + e.message, 'error');
    }
}

// ============================================================
// PERMISSIONS
// ============================================================
async function loadPermissions() {
    try {
        await Promise.all([refreshRoles(), refreshPermissionUsers()]);
        onPermissionTargetTypeChange();
        await loadPermissionBoard();
    } catch(e) {
        showToast('Lỗi tải dữ liệu quyền', 'error');
    }
}

function openPermissionModal() {
    showToast('Màn hình phân quyền mới đang dùng bảng chọn ở phía trên.', 'info');
}

function submitPermissionRoles() {
    closeModal('permissionModal');
    showToast('Vui lòng dùng bảng phân quyền mới để bật/tắt chức năng.', 'info');
}

function onPermissionTargetTypeChange() {
    const type = document.getElementById('permissionTargetType').value;
    currentPermissionTarget.type = type;
    document.getElementById('permissionRoleWrap').style.display = type === 'role' ? '' : 'none';
    document.getElementById('permissionUserWrap').style.display = type === 'user' ? '' : 'none';
    currentPermissionTarget.id = parseInt(document.getElementById(type === 'role' ? 'permissionRoleTarget' : 'permissionUserTarget').value) || null;
}

async function loadPermissionBoard() {
    const type = document.getElementById('permissionTargetType').value;
    const targetId = parseInt(document.getElementById(type === 'role' ? 'permissionRoleTarget' : 'permissionUserTarget').value) || null;
    currentPermissionTarget = { type, id: targetId };
    if (!targetId) return;

    try {
        const data = await apiFetch(type === 'role'
            ? `/api/it/roles/${targetId}/permissions`
            : `/api/it/users/${targetId}/permissions`);
        activePermissionBoard = data.permissions || [];
        const enabledCount = activePermissionBoard.filter(p => p.enabled).length;
        const roleLine = type === 'user' && data.roleNames?.length ? ` • Role hiện có: ${data.roleNames.join(', ')}` : '';
        document.getElementById('permissionBoardTitle').textContent =
            `${type === 'role' ? 'Role' : 'Người dùng'}: ${data.targetName || '--'} • ${enabledCount}/${activePermissionBoard.length} chức năng bật${roleLine}`;

        const groups = activePermissionBoard.reduce((acc, item) => {
            const key = item.category || 'Khác';
            if (!acc[key]) acc[key] = [];
            acc[key].push(item);
            return acc;
        }, {});

        document.getElementById('permissionsTable').innerHTML = Object.entries(groups).map(([groupName, items]) => {
            let groupIcon = 'ph-squares-four';
            const lowerName = groupName.toLowerCase();
            if (lowerName.includes('phân tích') || lowerName.includes('báo cáo')) groupIcon = 'ph-chart-pie-slice';
            else if (lowerName.includes('đào tạo') || lowerName.includes('học')) groupIcon = 'ph-graduation-cap';
            else if (lowerName.includes('bảo mật') || lowerName.includes('hệ thống')) groupIcon = 'ph-shield-check';
            else if (lowerName.includes('người dùng') || lowerName.includes('nhân sự') || lowerName.includes('phòng ban')) groupIcon = 'ph-users';
            else if (lowerName.includes('nội dung') || lowerName.includes('tài liệu')) groupIcon = 'ph-books';
            
            return `
            <div style="grid-column:1/-1; margin-bottom: 24px;">
                <div style="font-size:14px;font-weight:800;color:#334155;margin:6px 0 16px;text-transform:uppercase;letter-spacing:.05em;display:flex;align-items:center;">
                    <i class="ph ${groupIcon}" style="color:#475467; margin-right:8px; font-size:20px;"></i>
                    ${groupName}
                </div>
                <div class="permission-group-card">
                    ${items.map(p => {
                        const isInherited = p.source === 'role' || p.source === 'role+user';
                        const badgeHtml = isInherited 
                            ? `<span class="badge badge-purple" style="font-size:11px; padding:2px 8px; margin-left:8px;" title="Kế thừa từ Role">🔗 Kế thừa Role</span>` 
                            : '';
                        return `
                        <div class="permission-list-item">
                            <div style="display:flex;gap:16px;align-items:center;">
                                <div>
                                    <div style="font-size:15px; font-weight:700; color:#1e293b; display:flex; align-items:center; cursor:help;" title="Key kỹ thuật: ${p.permissionKey}">
                                        ${p.description || 'Không có mô tả'} ${badgeHtml}
                                    </div>
                                </div>
                            </div>
                            <label class="toggle-switch" style="margin:0;">
                                <input type="checkbox" ${p.enabled ? 'checked' : ''} onchange="togglePermissionTile(${p.permissionId}, ${p.enabled ? 'true' : 'false'}, '${p.source || 'none'}')">
                                <span class="toggle-slider"></span>
                            </label>
                        </div>
                    `}).join('')}
                </div>
            </div>
        `}).join('') || '<div style="padding:24px;color:#94a3b8;text-align:center">Chưa có chức năng nào.</div>';
    } catch(e) {
        showToast(e.message || 'Lỗi tải quyền', 'error');
    }
}





async function togglePermissionTile(permissionId, isEnabled, source) {
    const type = currentPermissionTarget.type;
    const targetId = currentPermissionTarget.id;
    if (!targetId) return;

    const url = type === 'role'
        ? `/api/it/roles/${targetId}/permissions/${permissionId}/toggle`
        : `/api/it/users/${targetId}/permissions/${permissionId}/toggle`;

    try {
        await apiFetch(url, { method: 'POST' });
        await loadPermissionBoard();
        await refreshMyPermissionProfile();
        showToast(isEnabled ? 'Đã tắt chức năng.' : 'Đã bật chức năng.', 'success');
    } catch (e) {
        showToast(e.message || 'Lỗi cập nhật quyền', 'error');
    }
}

// ============================================================
// NEWSLETTER
// ============================================================
async function loadNewsletter() {
    try {
        const data = await apiFetch('/api/it/newsletter');
        const subs = data.subscriptions || [];

        document.getElementById('newsletterStats').innerHTML = `
            <div class="stat-card blue"><div class="stat-icon blue">📬</div><div class="stat-value">${data.total}</div><div class="stat-label">Tổng đăng ký</div></div>
            <div class="stat-card green"><div class="stat-icon green">✅</div><div class="stat-value">${data.subscribed}</div><div class="stat-label">Đang đăng ký</div></div>
            <div class="stat-card red" style="--card-accent:#ef4444"><div class="stat-icon" style="background:rgba(239,68,68,.12);color:#ef4444">🚫</div><div class="stat-value">${data.unsubscribed}</div><div class="stat-label">Đã huỷ</div></div>
        `;

        document.getElementById('newsletterTable').innerHTML = subs.map(s => `
            <tr>
                <td><strong>${s.fullName}</strong></td>
                <td>${s.email || '—'}</td>
                <td>${s.isSubscribed ? '<span class="badge badge-green">Đang đăng ký</span>' : '<span class="badge" style="background:#fef2f2;color:#ef4444">Đã huỷ</span>'}</td>
                <td>
                    <button class="btn btn-sm ${s.isSubscribed?'btn-danger':'btn-primary'}" onclick="toggleNewsletter(${s.subId}, ${!s.isSubscribed})">
                        ${s.isSubscribed ? '🚫 Huỷ' : '✅ Kích hoạt'}
                    </button>
                </td>
            </tr>`).join('') || '<tr><td colspan="4" style="text-align:center">Chưa có đăng ký nào</td></tr>';
    } catch(e) {
        showToast('Lỗi tải dữ liệu newsletter', 'error');
    }
}

async function toggleNewsletter(subId, newStatus) {
    try {
        await apiFetch(`/api/it/newsletter/${subId}`, { method: 'PUT', body: JSON.stringify({ isSubscribed: newStatus }) });
        showToast(newStatus ? 'Đã kích hoạt!' : 'Đã huỷ đăng ký!', 'success');
        loadNewsletter();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

async function loadSettings() {
    try {
        loadedSettings = await apiFetch('/api/it/settings');
        document.getElementById('settingsTable').innerHTML = (loadedSettings || []).map(s => `
            <tr>
                <td><code>${s.settingKey}</code></td>
                <td style="max-width:420px">${(s.settingValue || '').substring(0, 140)}${s.settingValue && s.settingValue.length > 140 ? '...' : ''}</td>
                <td>${s.modifiedAt ? fmtDateTime(s.modifiedAt) : '—'}</td>
                <td><button class="btn btn-secondary btn-sm" onclick="openSettingModal('${(s.settingKey || '').replace(/'/g, "\\'")}')"><i class="ph ph-pencil-simple"></i></button></td>
            </tr>
        `).join('') || '<tr><td colspan="4" style="text-align:center">Chưa có cài đặt nào</td></tr>';
    } catch(e) {
        showToast('Lỗi tải cài đặt', 'error');
    }
}

function openSettingModal(settingKey) {
    const setting = loadedSettings.find(s => s.settingKey === settingKey);
    if (!setting) return;

    document.getElementById('settingModalKey').value = setting.settingKey;
    document.getElementById('settingModalLabel').value = setting.settingKey;
    document.getElementById('settingModalValue').value = setting.settingValue || '';
    openModal('settingModal');
}

async function submitSetting() {
    const key = document.getElementById('settingModalKey').value;
    const value = document.getElementById('settingModalValue').value;
    try {
        await apiFetch(`/api/it/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify(value) });
        closeModal('settingModal');
        showToast('Lưu cài đặt thành công!');
        loadSettings();
    } catch(e) {
        showToast(e.message || 'Lỗi cập nhật cài đặt', 'error');
    }
}

// ============================================================
// EXAM QUESTION MANAGEMENT (MULTI-BUILDER)
// ============================================================
let currentExamQuestions = [];

async function openExamQuestionsManagementModal(examId) {
    document.getElementById('qMgmtExamId').value = examId;
    const container = document.getElementById('questionsListContainer');
    container.innerHTML = '<div style="text-align:center; padding:20px; color:#64748b;"><span class="spinner-small"></span> Đang tải câu hỏi...</div>';
    
    const quiz = documentLibraryData.exams.find(e => e.examId === examId);
    if (quiz) {
        document.getElementById('qMgmtTitle').textContent = `Quản lý câu hỏi: ${quiz.examTitle}`;
    }

    openModal('examQuestionsManagementModal');

    try {
        const questions = await apiFetch(`/api/it/exams/${examId}/questions`);
        currentExamQuestions = questions || [];
        renderQuestionRows();
    } catch (e) {
        container.innerHTML = `<div style="text-align:center; padding:20px; color:#ef4444;">Lỗi: ${e.message}</div>`;
    }
}

function renderQuestionRows() {
    const container = document.getElementById('questionsListContainer');
    container.innerHTML = '';
    
    if (currentExamQuestions.length === 0) {
        addNewQuestionUI();
        return;
    }

    currentExamQuestions.forEach((q, idx) => {
        addNewQuestionUI(q, idx + 1);
    });
    
    updateNextQuestionNum();
}

function addNewQuestionUI(data = null, index = null) {
    const container = document.getElementById('questionsListContainer');
    const idx = index || (container.querySelectorAll('.question-row-item').length + 1);
    
    const div = document.createElement('div');
    div.className = 'question-row-item';
    div.style = 'background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:18px; position:relative; box-shadow:0 2px 4px rgba(0,0,0,0.02);';
    
    const questionText = data ? data.questionText : '';
    const questionType = (data ? (data.questionType || data.QuestionType) : 'MultipleChoice') || 'MultipleChoice';
    const points = data ? data.points : 10;
    
    let options = [];
    if (data && data.options) {
        options = data.options;
    } else {
        if (questionType === 'MultipleChoice') {
            options = [
                { optionText: '', isCorrect: true },
                { optionText: '', isCorrect: false },
                { optionText: '', isCorrect: false },
                { optionText: '', isCorrect: false }
            ];
        } else if (questionType === 'FillInTheBlank') {
            options = [
                { optionText: '', isCorrect: true }
            ];
        } else {
            options = [];
        }
    }
    
    const uniqueId = 'q_opts_' + Math.random().toString(36).substr(2, 9);
    
    div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-weight:bold; color:#1e293b; font-size:15px;">Câu ${idx}</div>
            <div style="display:flex; gap:10px; align-items:center;">
                <select class="form-input q-type" style="width:140px; padding:4px 8px; font-size:12px; margin:0;" onchange="handleQuestionTypeChange(this, '${uniqueId}')">
                    <option value="MultipleChoice" ${questionType === 'MultipleChoice' ? 'selected' : ''}>Trắc nghiệm</option>
                    <option value="FillInTheBlank" ${questionType === 'FillInTheBlank' ? 'selected' : ''}>Điền chỗ trống</option>
                    <option value="Essay" ${questionType === 'Essay' ? 'selected' : ''}>Tự luận</option>
                </select>
                <button class="btn btn-danger btn-sm" onclick="this.closest('.question-row-item').remove(); updateNextQuestionNum(); redistributePoints();" style="padding:4px 8px; font-size:11px;">🗑️ Loại bỏ</button>
            </div>
        </div>
        <div class="form-group" style="margin-bottom:12px;">
            <input type="text" class="form-input q-text" placeholder="Nhập nội dung câu hỏi..." value="${libraryEscape(questionText)}">
        </div>
        <div id="${uniqueId}" class="options-container">
            <!-- options will be rendered here -->
        </div>
        <div style="margin-top:10px; display:flex; justify-content:flex-end;">
            <div style="display:flex; align-items:center; gap:6px;">
                <label style="font-size:12px; color:#64748b;">Điểm:</label>
                <input type="number" class="form-input q-points" style="width:60px; padding:4px;" value="${points}">
            </div>
        </div>
    `;
    
    container.appendChild(div);
    renderQuestionOptionsUI(div.querySelector(`#${uniqueId}`), questionType, options);
    updateNextQuestionNum();
    
    redistributePoints();
}

function renderQuestionOptionsUI(container, type, options = []) {
    if (type === 'MultipleChoice') {
        while (options.length < 4) {
            options.push({ optionText: '', isCorrect: options.length === 0 });
        }
        options = options.slice(0, 4);
        
        container.innerHTML = `
            <div class="grid-2" style="gap:10px; display:grid; grid-template-columns: 1fr 1fr;">
                ${options.map((opt, i) => `
                    <div style="display:flex; align-items:center; gap:8px; background:#f8fafc; padding:8px; border-radius:6px; border:1px solid #f1f5f9;">
                        <input type="checkbox" class="q-correct" value="${i}" ${opt.isCorrect ? 'checked' : ''} style="cursor:pointer; width:16px; height:16px;" onchange="handleMultipleChoiceCorrectSelect(this)">
                        <input type="text" class="form-input q-opt" style="border:none; background:transparent; padding:4px;" placeholder="Đáp án ${i+1}" value="${libraryEscape(opt.optionText)}">
                    </div>
                `).join('')}
            </div>
        `;
    } else if (type === 'FillInTheBlank') {
        const val = options.length > 0 ? options[0].optionText : '';
        container.innerHTML = `
            <div style="background:#f8fafc; padding:12px; border-radius:6px; border:1px solid #f1f5f9;">
                <label style="font-size:12px; font-weight:bold; color:#475569; display:block; margin-bottom:6px;">Đáp án chính xác cần điền:</label>
                <input type="text" class="form-input q-opt" style="margin:0; width:100%;" placeholder="Nhập đáp án đúng..." value="${libraryEscape(val)}">
                <input type="checkbox" class="q-correct" checked style="display:none;" value="0">
            </div>
        `;
    } else if (type === 'Essay') {
        container.innerHTML = `
            <div style="background:#f8fafc; padding:12px; border-radius:6px; border:1px solid #f1f5f9; color:#64748b; font-size:13px; font-style:italic;">
                📝 Học viên sẽ trả lời bằng bài viết tự luận. Giảng viên sẽ chấm điểm thủ công sau khi thi xong.
            </div>
        `;
    }
}

function handleQuestionTypeChange(selectEl, containerId) {
    const type = selectEl.value;
    const container = document.getElementById(containerId);
    if (!container) return;
    
    let options = [];
    if (type === 'MultipleChoice') {
        options = [
            { optionText: '', isCorrect: true },
            { optionText: '', isCorrect: false },
            { optionText: '', isCorrect: false },
            { optionText: '', isCorrect: false }
        ];
    } else if (type === 'FillInTheBlank') {
        options = [
            { optionText: '', isCorrect: true }
        ];
    } else {
        options = [];
    }
    
    renderQuestionOptionsUI(container, type, options);
}

function handleMultipleChoiceCorrectSelect(checkbox) {
    // Cho phép chọn nhiều đáp án đúng tự do
}

function redistributePoints() {
    const examId = parseInt(document.getElementById('qMgmtExamId').value);
    const quiz = documentLibraryData.exams.find(e => e.examId === examId);
    if (!quiz) return;
    
    const rows = document.querySelectorAll('.question-row-item');
    if (rows.length === 0) return;
    
    const totalTarget = quiz.passScore || 50;
    const avg = Math.floor(totalTarget / rows.length);
    const remainder = totalTarget % rows.length;
    
    rows.forEach((row, i) => {
        const input = row.querySelector('.q-points');
        input.value = (i === rows.length - 1) ? (avg + remainder) : avg;
    });
}

function updateNextQuestionNum() {
    const container = document.getElementById('questionsListContainer');
    const count = container.querySelectorAll('.question-row-item').length;
    document.getElementById('nextQuestionNum').textContent = count + 1;
}

async function saveExamQuestionsBatch() {
    const examId = document.getElementById('qMgmtExamId').value;
    const container = document.getElementById('questionsListContainer');
    const rows = container.querySelectorAll('.question-row-item');
    const statusEl = document.getElementById('qMgmtStatus');
    
    const questions = [];
    let hasError = false;

    let totalPoints = 0;
    rows.forEach((row, idx) => {
        const text = row.querySelector('.q-text').value.trim();
        const points = parseFloat(row.querySelector('.q-points').value) || 0;
        totalPoints += points;
        const qType = row.querySelector('.q-type').value;
        
        const optsEls = row.querySelectorAll('.q-opt');
        const correctCheckboxes = row.querySelectorAll('.q-correct');
        
        const options = [];
        optsEls.forEach((optEl, i) => {
            const optText = optEl.value.trim();
            if (optText || qType === 'FillInTheBlank') {
                const isCorrect = correctCheckboxes[i]?.checked || false;
                options.push({ optionText: optText, isCorrect: isCorrect });
            }
        });

        if (!text) {
            showToast(`Câu ${idx+1} chưa có nội dung!`, 'error');
            hasError = true;
            return;
        }

        if (qType === 'MultipleChoice') {
            if (options.length < 2) {
                showToast(`Câu ${idx+1} cần ít nhất 2 đáp án!`, 'error');
                hasError = true;
                return;
            }
            if (!options.some(o => o.isCorrect)) {
                showToast(`Câu ${idx+1} cần ít nhất 1 đáp án đúng!`, 'error');
                hasError = true;
                return;
            }
        } else if (qType === 'FillInTheBlank') {
            if (options.length === 0 || !options[0].optionText) {
                showToast(`Câu ${idx+1} cần điền từ khoá đáp án chính xác!`, 'error');
                hasError = true;
                return;
            }
        }

        questions.push({ questionText: text, points, questionType: qType, options });
    });

    const quiz = documentLibraryData.exams.find(e => e.examId === parseInt(examId));
    const maxAllowed = quiz ? quiz.passScore : 100;
    if (totalPoints > maxAllowed) {
        showToast(`Tổng điểm (${totalPoints}) không được vượt quá Điểm đỗ quy định (${maxAllowed})!`, 'error');
        hasError = true;
    }

    if (hasError) return;
    if (questions.length === 0) {
        showToast('Vui lòng thêm ít nhất 1 câu hỏi!', 'warning');
        return;
    }

    try {
        statusEl.innerHTML = '<span class="spinner-small"></span> Đang lưu...';
        
        // We need a Batch API, but if it doesn't exist, we iterate. 
        // Given the existing code, I'll see if I can add a batch endpoint or just use single ones.
        // For now, I'll use the single one in a loop for compatibility, 
        // effectively replacing the existing implementation which likely wipes them first if we had a batch API.
        
        // Step 1: Delete all old questions for this exam (simplified approach for this UI)
        // Note: Real production should have a proper batch sync endpoint.
        
        // For this task, I will assume we add them. 
        // To strictly follow "Saving", I'll delete existing and add new.
        
        const existing = await apiFetch(`/api/it/exams/${examId}/questions`);
        for (const q of (existing || [])) {
            await apiFetch(`/api/it/exams/${examId}/questions/${q.questionId}`, { method: 'DELETE' });
        }

        for (const q of questions) {
            await apiFetch(`/api/it/exams/${examId}/questions`, {
                method: 'POST',
                body: JSON.stringify(q)
            });
        }

        showToast('Đã lưu tất cả câu hỏi thành công!', 'success');
        closeModal('examQuestionsManagementModal');
        await loadDocumentLibrary();
        renderDocumentLibrary();
    } catch (e) {
        showToast('Lỗi khi lưu câu hỏi: ' + e.message, 'error');
        statusEl.innerHTML = '<span style="color:#ef4444">Lỗi lưu dữ liệu.</span>';
    } finally {
        statusEl.innerHTML = '';
    }
}

async function suggestMultipleQuestionsAI(examIdOverride = null) {
    const examId = examIdOverride || document.getElementById('qMgmtExamId').value;
    const quiz = documentLibraryData.exams.find(e => e.examId == examId);
    if (!quiz) return;

    const prompt = prompt(`Bạn muốn AI thiết kế bộ câu hỏi về chủ đề gì?\n(Ví dụ: 5 câu hỏi trắc nghiệm về ${quiz.examTitle})`, `5 câu hỏi trắc nghiệm về ${quiz.examTitle}`);
    if (!prompt) return;

    const btn = document.getElementById('btnGenerateMultiAI');
    if (btn) btn.disabled = true;
    showToast('AI đang soạn thảo bộ câu hỏi...', 'info');

    try {
        const result = await apiFetch('/api/it/generate-quiz-ai', {
            method: 'POST',
            body: JSON.stringify({ prompt })
        });

        if (result && result.questions && result.questions.length > 0) {
            if (examIdOverride) {
                // If called from table row, open modal first
                await openExamQuestionsManagementModal(examId);
            }
            
            // Append generated questions
            result.questions.forEach(q => {
                addNewQuestionUI(q);
            });
            showToast(`AI đã soạn thảo xong ${result.questions.length} câu hỏi! Hãy kiểm tra và nhấn Lưu.`, 'success');
        } else {
            showToast('AI không trả về kết quả phù hợp.', 'warning');
        }
    } catch (e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function submitEditModule() {
    const id = document.getElementById('editModuleId').value;
    const title = document.getElementById('editModuleTitleInput').value;
    const level = parseInt(document.getElementById('editModuleLevelInput').value) || null;
    if (!title) { showToast('Nhập tên chương!', 'error'); return; }
    try {
        await apiFetch(`/api/it/modules/${id}`, { method: 'PUT', body: JSON.stringify({ title, level }) });
        closeModal('editModuleModal');
        showToast('Sửa chương thành công!');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

async function deleteModule(moduleId) {
    if (!confirm('Xóa chương này và toàn bộ bài học bên trong?')) return;
    try {
        await apiFetch(`/api/it/modules/${moduleId}`, { method: 'DELETE' });
        showToast('Đã xóa chương!', 'warning');
        loadCourseContent();
        await loadDocumentLibrary();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

// ============================================================
// EXAM - EDIT & DELETE
// ============================================================
function openEditExamModal(examId) {
    const exam = (currentCourseContentParams?.exams || []).find(e => e.examId === examId)
        || (documentLibraryData?.exams || []).find(e => e.examId === examId)
        || (loadedExamsList || []).find(e => e.examId === examId);
    if (!exam) return;
    document.getElementById('editExamId').value = examId;
    document.getElementById('editExamTitleInput').value = exam.examTitle || '';
    document.getElementById('editExamLevelInput').value = exam.level || '';
    document.getElementById('editExamDurationInput').value = exam.durationMinutes || 30;
    document.getElementById('editExamPassScoreInput').value = exam.passScore || 50;
    document.getElementById('editExamMaxAttemptsInput').value = exam.maxAttempts || '';
    document.getElementById('editExamStartDateInput').value = exam.startDate ? exam.startDate.substring(0, 16) : '';
    document.getElementById('editExamEndDateInput').value = exam.endDate ? exam.endDate.substring(0, 16) : '';
    const deptOpts = '<option value="">-- Tất cả phòng ban --</option>' + loadedDepartmentsList.map(d => `<option value="${d.departmentId}" ${d.departmentId == exam.targetDepartmentId ? 'selected' : ''}>${d.departmentName}</option>`).join('');
    document.getElementById('editExamTargetDeptInput').innerHTML = deptOpts;
    openModal('editExamModal');
}

async function submitEditExam() {
    const id = document.getElementById('editExamId').value;
    const body = {
        examTitle: document.getElementById('editExamTitleInput').value,
        level: parseInt(document.getElementById('editExamLevelInput').value) || null,
        durationMinutes: parseInt(document.getElementById('editExamDurationInput').value) || 30,
        passScore: parseFloat(document.getElementById('editExamPassScoreInput').value) || 50,
        maxAttempts: parseInt(document.getElementById('editExamMaxAttemptsInput').value) || null,
        startDate: document.getElementById('editExamStartDateInput').value || null,
        endDate: document.getElementById('editExamEndDateInput').value || null,
        targetDepartmentId: parseInt(document.getElementById('editExamTargetDeptInput').value) || null
    };
    if (!body.examTitle) { showToast('Nhập tên bài kiểm tra!', 'error'); return; }
    try {
        await apiFetch(`/api/it/exams/${id}`, { method: 'PUT', body: JSON.stringify(body) });
        closeModal('editExamModal');
        showToast('Cập nhật bài kiểm tra thành công!');
        if (typeof loadCourseContent === 'function') loadCourseContent();
        await loadDocumentLibrary();
        if (typeof loadExamsPageList === 'function') loadExamsPageList();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

async function deleteExam(examId) {
    if (!confirm('Xóa bài kiểm tra này? Toàn bộ câu hỏi và lịch sử thi sẽ bị xóa.')) return;
    try {
        await apiFetch(`/api/it/exams/${examId}`, { method: 'DELETE' });
        showToast('Đã xóa bài kiểm tra!', 'warning');
        if (typeof loadCourseContent === 'function') loadCourseContent();
        await loadDocumentLibrary();
        if (typeof loadExamsPageList === 'function') loadExamsPageList();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

// ============================================================
// JOB TITLE CRUD
// ============================================================
async function loadJobTitles() {
    try {
        const titles = await apiFetch('/api/it/jobtitles');
        const tbody = document.getElementById('jobTitlesTable');
        if (!titles || titles.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:40px">Chưa có chức danh nào</td></tr>';
            return;
        }
        tbody.innerHTML = titles.map(t => `
            <tr>
                <td>${t.jobTitleId || t.id}</td>
                <td><strong>${t.titleName || t.title}</strong></td>
                <td><span class="badge badge-info">Grade ${t.gradeLevel || 'N/A'}</span></td>
                <td><span style="font-weight:600;color:#3b82f6">${t.userCount || 0} người</span></td>
                <td>
                    <button class="btn btn-secondary btn-sm" onclick="openEditJobTitleModal(${t.jobTitleId || t.id}, '${(t.titleName || t.title || '').replace(/'/g, "\\'")}', ${t.gradeLevel || 'null'})">Sửa</button>
                    <button class="btn btn-sm" style="background:#fee2e2;color:#dc2626" onclick="deleteJobTitle(${t.jobTitleId || t.id}, '${(t.titleName || t.title || '').replace(/'/g, "\\'")}', ${t.userCount || 0})">Xóa</button>
                </td>
            </tr>`).join('');
    } catch(e) {
        showToast('Lỗi tải chức danh', 'error');
    }
}

function openCreateJobTitleModal() {
    document.getElementById('jobTitleModalId').value = '';
    document.getElementById('jobTitleModalName').value = '';
    document.getElementById('jobTitleModalGrade').value = '';
    document.getElementById('jobTitleModalTitle').textContent = 'Thêm Chức Danh';
    openModal('jobTitleModal');
}

function openEditJobTitleModal(id, name, grade) {
    document.getElementById('jobTitleModalId').value = id;
    document.getElementById('jobTitleModalName').value = name;
    document.getElementById('jobTitleModalGrade').value = grade ?? '';
    document.getElementById('jobTitleModalTitle').textContent = 'Sửa Chức Danh';
    openModal('jobTitleModal');
}

async function submitJobTitle() {
    const id = document.getElementById('jobTitleModalId').value;
    const titleName = document.getElementById('jobTitleModalName').value.trim();
    const gradeRaw = document.getElementById('jobTitleModalGrade').value.trim();
    const gradeLevel = gradeRaw ? parseInt(gradeRaw) : null;

    if (!titleName) { showToast('Vui lòng nhập tên chức danh!', 'error'); return; }

    try {
        const body = { titleName, gradeLevel };
        if (id) {
            await apiFetch('/api/it/jobtitles/' + id, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Đã cập nhật chức danh!', 'success');
        } else {
            await apiFetch('/api/it/jobtitles', { method: 'POST', body: JSON.stringify(body) });
            showToast('Đã thêm chức danh mới!', 'success');
        }
        closeModal('jobTitleModal');
        loadJobTitles();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

async function deleteJobTitle(id, name, userCount) {
    if (userCount > 0) { showToast('Không thể xóa! Còn ' + userCount + ' NV đang dùng chức danh này.', 'error'); return; }
    if (!confirm('Xác nhận xóa chức danh: ' + name + '?')) return;
    try {
        await apiFetch('/api/it/jobtitles/' + id, { method: 'DELETE' });
        showToast('Đã xóa chức danh!', 'warning');
        loadJobTitles();
    } catch(e) { showToast(e.message || 'Lỗi', 'error'); }
}

// ============================================================
// EXPORT EXCEL
// ============================================================
async function exportExcel(type) {
    const msgEl = document.getElementById('exportMsg');
    if (msgEl) { msgEl.style.display = 'block'; }

    let url = '/api/it/export/' + type;
    if (type === 'users') {
        const status = document.getElementById('exportUserStatus')?.value || '';
        if (status) url += '?status=' + encodeURIComponent(status);
    }

    try {
        const response = await fetch(url);
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Lỗi server: ' + response.status);
        }
        const blob = await response.blob();
        const contentDisp = response.headers.get('Content-Disposition') || '';
        let fileName = 'export.xlsx';
        const match = contentDisp.match(/filename[^;=\n]*=((['"])(.*?)\2|([^;\n]*))/);
        if (match) fileName = match[3] || match[4] || fileName;

        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
        showToast('Tải file thành công: ' + fileName, 'success');
    } catch(e) {
        showToast('Lỗi xuất file: ' + (e.message || e), 'error');
    } finally {
        if (msgEl) { setTimeout(() => { msgEl.style.display = 'none'; }, 3000); }
    }
}

async function openDepartmentDetailModal(id) {
    document.getElementById('departmentDetailId').value = id;
    document.getElementById('departmentEmployeesTable').innerHTML = '<tr><td colspan="7"><div class="loading-overlay"><div class="spinner"></div></div></td></tr>';
    openModal('departmentDetailModal');
    try {
        const data = await apiFetch(`/api/it/departments/${id}`);
        document.getElementById('departmentDetailTitle').textContent = `Chi tiết phòng ban: ${data.departmentName}`;
        document.getElementById('departmentManagerSelect').innerHTML =
            '<option value="">-- Chọn trưởng phòng --</option>' +
            (data.employees || []).map(e =>
                `<option value="${e.userId}" ${data.managerId === e.userId ? 'selected' : ''}>${e.fullName || e.username} (${e.employeeCode || 'N/A'})</option>`
            ).join('');
        document.getElementById('departmentEmployeesTable').innerHTML = (data.employees || []).map(e => `
            <tr>
                <td><code>${e.employeeCode || '—'}</code></td>
                <td><strong>${e.fullName || 'N/A'}</strong></td>
                <td>${e.username || '—'}</td>
                <td>${e.email || '—'}</td>
                <td>${e.jobTitle || '—'}</td>
                <td>${statusBadge(e.status || 'Inactive')}</td>
                <td>${e.isDepartmentManager ? '<span class="badge badge-green">Trưởng phòng</span>' : ((e.roles || []).map(r => `<span class="badge badge-purple">${r.roleName}</span>`).join(' ') || '—')}</td>
            </tr>
        `).join('') || '<tr><td colspan="7" style="text-align:center">Phòng ban chưa có nhân viên</td></tr>';
    } catch (e) {
        showToast(e.message || 'Lỗi tải chi tiết phòng ban', 'error');
    }
}

async function assignDepartmentManager() {
    const departmentId = parseInt(document.getElementById('departmentDetailId').value);
    const userId = parseInt(document.getElementById('departmentManagerSelect').value);
    if (!userId) {
        showToast('Vui lòng chọn nhân viên để gán trưởng phòng.', 'error');
        return;
    }
    try {
        await apiFetch(`/api/it/departments/${departmentId}/manager`, {
            method: 'PUT',
            body: JSON.stringify({ userId })
        });
        showToast('Đã cập nhật trưởng phòng thành công!', 'success');
        await openDepartmentDetailModal(departmentId);
        await loadItDepartments();
        await loadUsers(currentUsersPage);
    } catch (e) {
        showToast(e.message || 'Lỗi cập nhật trưởng phòng', 'error');
    }
}


// ============================================================
// APPROVALS
// ============================================================
let pendingApprovals = [];
let selectedApprovalId = null;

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

async function loadApprovals() {
    try {
        pendingApprovals = await apiFetch('/api/it/approvals');
        filterApprovals();
    } catch (e) {
        showToast('Lỗi tải danh sách phê duyệt: ' + e.message, 'error');
    }
}

function filterApprovals() {
    const searchVal = (document.getElementById('approvalSearch')?.value || '').toLowerCase();
    const statusVal = document.getElementById('approvalStatusFilter')?.value;

    let filtered = pendingApprovals.filter(a => {
        const matchSearch = a.title.toLowerCase().includes(searchVal) || (a.createdBy && a.createdBy.toString().includes(searchVal));
        const matchStatus = (statusVal === '') || a.approvalStatus === statusVal;
        return matchSearch && matchStatus;
    });

    // Optionally sort Pending to top if "All Status" is selected
    if (statusVal === '') {
        filtered.sort((a, b) => (a.approvalStatus === 'Pending' ? -1 : 1));
    }

    renderApprovalsTable(filtered);
}

function renderApprovalsTable(data) {
    const table = document.getElementById('approvalsTable');
    if (!table) return;
    table.innerHTML = data.map(a => {
        let typeLabel, typeIcon;
        if (a.targetType === 'course') { typeLabel = 'Khóa học'; typeIcon = '📚'; }
        else if (a.examName || a.targetType === 'quiz') { typeLabel = 'Quiz'; typeIcon = '📝'; }
        else if (a.lessonName || a.targetType === 'lesson') { typeLabel = 'Bài học'; typeIcon = '🎬'; }
        else if (a.moduleName || a.targetType === 'module') { typeLabel = 'Chương'; typeIcon = '📚'; }
        else { typeLabel = 'Tài liệu'; typeIcon = '📄'; }

        let statusBadge = a.approvalStatus === 'Approved' ? 'badge-success' : (a.approvalStatus === 'Rejected' ? 'badge-danger' : 'badge-warning');
        let statusText = a.approvalStatus === 'Approved' ? 'Đã duyệt' : (a.approvalStatus === 'Rejected' ? 'Từ chối' : 'Chờ duyệt');

        let creationLabel = '';
        if (a.targetType === 'course') creationLabel = `<span class="badge" style="background:#e0f2fe;color:#0369a1;margin-top:4px;">+ Yêu cầu Khóa học mới</span>`;
        if (a.newModuleName) creationLabel += `<span class="badge" style="background:#fef3c7;color:#92400e;margin-top:4px;">+ Chương: ${libraryEscape(a.newModuleName)}</span> `;
        if (a.newLessonName) creationLabel += `<span class="badge" style="background:#f0fdf4;color:#166534;margin-top:4px;">+ Bài học: ${libraryEscape(a.newLessonName)}</span> `;
        if (a.newExamName) creationLabel += `<span class="badge" style="background:#fff7ed;color:#9a3412;margin-top:4px;">+ Quiz: ${libraryEscape(a.newExamName)}</span>`;

        return `
        <tr>
            <td>${a.id}</td>
            <td>
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="font-size:24px;">${getFileIcon(a.filePath)}</div>
                    <div>
                        <strong>${libraryEscape(a.title)}</strong><br>
                        <small style="color:#64748b">${libraryEscape(a.courseName || 'Tài liệu độc lập')}</small>
                        <div style="display:flex;flex-wrap:wrap;gap:4px;">${creationLabel}</div>
                    </div>
                </div>
            </td>
            <td><span class="badge badge-info">${typeIcon} ${typeLabel}</span></td>
            <td>${libraryEscape(a.createdBy || 'Unknown')}</td>
            <td><span class="badge ${statusBadge}">${statusText}</span></td>
            <td>
                <button class="btn btn-secondary btn-sm" onclick="openApprovalDetail(${a.id})">Xem chi tiết</button>
            </td>
        </tr>
    `}).join('') || '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Không có yêu cầu nào phù hợp.</td></tr>';
}

async function openApprovalDetail(id) {
    selectedApprovalId = id;
    const item = pendingApprovals.find(a => a.id === id);
    if (!item) return;
    
    let linkStr = 'N/A';
    if (item.examName) linkStr = 'Quiz: ' + item.examName;
    else if (item.moduleName) {
        linkStr = 'Chương: ' + item.moduleName;
        if (item.lessonName) linkStr += ' > Bài học: ' + item.lessonName;
    }

    let creationHtml = '';
    if (item.pendingData) {
        try {
            const data = JSON.parse(item.pendingData);
            if (item.targetType === 'module') {
                creationHtml = `
                    <div style="margin-top:16px; padding:16px; background:#f0fdf4; border:1px solid #dcfce7; border-radius:12px;">
                        <div style="font-weight:700; color:#166534; font-size:14px; margin-bottom:10px;">🧩 Tạo Chương học mới</div>
                        <div style="font-size:13px; color:#166534;">
                            <div><b>Tiêu đề:</b> ${libraryEscape(data.title)}</div>
                            <div><b>Level:</b> ${data.level || 1}</div>
                        </div>
                    </div>`;
            } else if (item.targetType === 'lesson') {
                creationHtml = `
                    <div style="margin-top:16px; padding:16px; background:#f0f9ff; border:1px solid #e0f2fe; border-radius:12px;">
                        <div style="font-weight:700; color:#0369a1; font-size:14px; margin-bottom:10px;">📝 Tạo Bài học mới</div>
                        <div style="font-size:13px; color:#0369a1; display:flex; flex-direction:column; gap:6px;">
                            <div><b>Tiêu đề:</b> ${libraryEscape(data.title)}</div>
                            ${data.newModuleName ? `<div style="padding:4px 8px; background:#fff; border-radius:6px; border:1px dashed #0369a1; display:inline-block; margin:4px 0;">✨ Cũng tạo chương: <b>${libraryEscape(data.newModuleName)}</b></div>` : ''}
                            <div><b>Loại:</b> ${data.contentType} | <b>Level:</b> ${data.level || 1}</div>
                            ${data.videoUrl ? `<div><b>Video:</b> <a href="${data.videoUrl}" target="_blank" style="color:#0284c7">${data.videoUrl}</a></div>` : ''}
                            ${data.contentBody ? `<div style="margin-top:8px; padding:10px; background:rgba(255,255,255,.5); border-radius:8px; font-style:italic;">"${libraryEscape(data.contentBody)}"</div>` : ''}
                        </div>
                    </div>`;
            } else if (item.targetType === 'quiz') {
                const qs = data.questions || [];
                creationHtml = `
                    <div style="margin-top:16px; padding:16px; background:#fdf2f8; border:1px solid #fce7f3; border-radius:12px;">
                        <div style="font-weight:700; color:#9d174d; font-size:14px; margin-bottom:10px;">❓ Tạo Quiz mới</div>
                        <div style="font-size:13px; color:#9d174d; margin-bottom:12px;">
                            <div><b>Tiêu đề:</b> ${libraryEscape(data.examTitle)}</div>
                            <div><b>Thời gian:</b> ${data.durationMinutes} phút | <b>Điểm đạt:</b> ${data.passScore}% | <b>Lần làm:</b> ${data.maxAttempts || 'Vô hạn'}</div>
                        </div>
                        <div style="display:flex; flex-direction:column; gap:10px;">
                            ${qs.map((q, i) => `
                                <div style="padding:10px; background:#fff; border-radius:8px; border:1px solid #fbcfe8;">
                                    <div style="font-weight:700; color:#be185d; margin-bottom:6px;">Q${i+1}: ${libraryEscape(q.questionText)}</div>
                                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                                        ${(q.options || []).map(opt => `
                                            <div style="font-size:11px; padding:4px 8px; border-radius:4px; ${opt.isCorrect ? 'background:#dcfce7; color:#166534; border:1px solid #bbf7d0;' : 'background:#f1f5f9; color:#64748b;'}">
                                                ${opt.isCorrect ? '✓' : '○'} ${libraryEscape(opt.optionText)}
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>`;
            } else if (item.targetType === 'course') {
                creationHtml = `
                    <div style="margin-top:16px; padding:16px; background:#f0f9ff; border:1px solid #e0f2fe; border-radius:12px;">
                        <div style="font-weight:700; color:#0369a1; font-size:14px; margin-bottom:10px;">📚 Tạo Khóa học mới</div>
                        <div style="font-size:13px; color:#0369a1; display:flex; flex-direction:column; gap:6px;">
                            <div><b>Tiêu đề:</b> ${libraryEscape(data.title)}</div>
                            <div><b>Bắt buộc:</b> ${data.isMandatory ? 'Có' : 'Không'}</div>
                            <div><b>Mô tả:</b></div>
                            <div style="padding:10px; background:rgba(255,255,255,.5); border-radius:8px; font-style:italic;">"${libraryEscape(data.description || 'Không có mô tả')}"</div>
                        </div>
                    </div>`;
            }
        } catch(e) { creationHtml = `<div style="color:#ef4444; padding:10px;">Lỗi dữ liệu: ${e.message}</div>`; }
    } else if (item.newModuleName || item.newLessonName || item.newExamName) {
        creationHtml = `
            <div style="margin-top:16px; padding:12px; background:#fff7ed; border:1px solid #ffedd5; border-radius:8px;">
                <div style="font-weight:700; color:#9a3412; font-size:13px; margin-bottom:8px;">🚀 Yêu cầu tạo nội dung (Legacy):</div>
                <ul style="margin:0; padding-left:20px; font-size:13px; color:#c2410c;">
                    ${item.newModuleName ? `<li>Chương: <b>${libraryEscape(item.newModuleName)}</b></li>` : ''}
                    ${item.newLessonName ? `<li>Bài học: <b>${libraryEscape(item.newLessonName)}</b></li>` : ''}
                    ${item.newExamName ? `<li>Quiz: <b>${libraryEscape(item.newExamName)}</b></li>` : ''}
                </ul>
            </div>`;
    }

    const body = document.getElementById('approvalDetailBody');
    body.innerHTML = `
        <div style="padding:16px; background:#f8fafc; border-radius:12px; margin-bottom:16px">
            <div style="font-size:14px; color:#64748b; margin-bottom:4px">Tiêu đề tài liệu</div>
            <div style="font-size:18px; font-weight:800; color:#0f172a">${libraryEscape(item.title)}</div>
        </div>
        <div class="grid-2">
            <div class="form-group"><label>Khóa học liên kết</label><div class="form-input" style="background:#f1f5f9">${libraryEscape(item.courseName || 'Không có')}</div></div>
            <div class="form-group"><label>Gắn vào nội dung</label><div class="form-input" style="background:#f1f5f9">${libraryEscape(linkStr)}</div></div>
        </div>
        ${creationHtml}
        <div class="grid-2" style="margin-top:16px;">
            <div class="form-group"><label>Người tạo (ID)</label><div class="form-input" style="background:#f1f5f9">${item.createdBy || 'N/A'}</div></div>
            <div class="form-group"><label>Trạng thái</label><div class="form-input" style="background:#f1f5f9">${item.approvalStatus}</div></div>
        </div>
        <div class="form-group">
            <label>Đường dẫn tệp / URL</label>
            <div style="padding:16px; border:1px solid #e2e8f0; border-radius:8px; background:#fff">
                <a href="${item.filePath}" target="_blank" style="color:var(--primary); font-weight:600">${item.filePath || 'Không có đường dẫn'}</a>
            </div>
        </div>
    `;
    openModal('approvalDetailModal');
}

async function approveDocument() {
    if (!selectedApprovalId) return;
    try {
        await apiFetch(`/api/it/approvals/${selectedApprovalId}/approve`, { method: 'POST' });
        showToast('Đã phê duyệt tài liệu thành công.', 'success');
        closeModal('approvalDetailModal');
        loadApprovals();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function rejectDocument() {
    if (!selectedApprovalId) return;
    openModal('rejectReasonModal');
}

async function confirmReject() {
    const reason = document.getElementById('rejectReasonText').value.trim();
    if (!reason) { showToast('Vui lòng nhập lý do từ chối.', 'warning'); return; }
    
    try {
        await apiFetch(`/api/it/approvals/${selectedApprovalId}/reject`, { 
            method: 'POST', 
            body: JSON.stringify({ reason })
        });
        showToast('Đã từ chối yêu cầu.', 'warning');
        closeModal('rejectReasonModal');
        closeModal('approvalDetailModal');
        loadApprovals();
    } catch (e) {
        showToast(e.message, 'error');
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

// ============================================================
// AI GENERATION (GEMINI)
// ============================================================
async function generateModuleWithAI(source) {
    const courseId = currentContentCourseId;
    if (!courseId) return showToast('Hãy chọn khóa học trước', 'warning');
    
    showToast('AI đang phân tích và gợi ý chương học...', 'info');
    try {
        const data = await apiFetch('/api/it/generate-modules-ai', {
            method: 'POST',
            body: JSON.stringify({ courseId })
        });
        showToast('AI đã gợi ý xong! Đang cập nhật cấu trúc...', 'success');
        loadCourseContent();
    } catch (e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    }
}

async function generateLessonWithAI(lessonId) {
    showToast('AI đang soạn thảo nội dung bài học...', 'info');
    try {
        const data = await apiFetch(`/api/it/lessons/${lessonId}/generate-content-ai`, { method: 'POST' });
        showToast('Soạn thảo nội dung thành công!', 'success');
        if (currentModuleId) renderModuleDetails(currentModuleId);
        openEditLessonModal(lessonId);
    } catch (e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    }
}

// ============================================================
// ASSET MANAGEMENT
// ============================================================
async function uploadLessonAssets(lessonId, fileInputId, linkInputId) {
    const fileInput = document.getElementById(fileInputId);
    const linkInput = document.getElementById(linkInputId);

    if (fileInput && fileInput.files.length > 0) {
        const formData = new FormData();
        formData.append('file', fileInput.files[0]);
        const response = await fetch(`/api/it/lessons/${lessonId}/attachments/upload`, {
            method: 'POST',
            body: formData
        });
        if (!response.ok) throw new Error('Lỗi tải lên file tài liệu');
    }

    if (linkInput && linkInput.value.trim()) {
        await apiFetch(`/api/it/lessons/${lessonId}/attachments/link`, {
            method: 'POST',
            body: JSON.stringify({ url: linkInput.value.trim(), fileName: 'Tài liệu bổ sung' })
        });
    }
}

// Legacy questions builder overridden by primary implementations above. Deleted to prevent override issues.

// ============================================================
// USER SELECTION & BULK ACTIONS
// ============================================================

function toggleSelectAll(checkbox) {
    const tableCheckboxes = document.querySelectorAll('#usersTable input[type="checkbox"].user-check, #usersTable .user-check');
    tableCheckboxes.forEach(cb => {
        cb.checked = checkbox.checked;
        const id = parseInt(cb.value || cb.getAttribute('data-id'));
        if (id) {
            if (checkbox.checked) selectedUserIds.add(id);
            else selectedUserIds.delete(id);
        }
    });
}

function toggleUserSelection(checkbox, id) {
    id = parseInt(id || checkbox?.value || checkbox?.getAttribute('data-id'));
    if (id) {
        if (checkbox.checked) selectedUserIds.add(id);
        else selectedUserIds.delete(id);
    }
    
    // Update "Select All" checkbox state
    const selectAllCb = document.getElementById('selectAllUsers');
    const tableCbs = document.querySelectorAll('#usersTable .user-check');
    if (selectAllCb) {
        selectAllCb.checked = tableCbs.length > 0 && Array.from(tableCbs).every(c => c.checked);
    }
}

function openBulkDeptModal() {
    updateSelectedList();
    if (selectedUserIds.size === 0) return showToast('Vui lòng chọn ít nhất một nhân viên!', 'warning');
    
    const countEl = document.getElementById('selectedUsersCount');
    if (countEl) countEl.textContent = selectedUserIds.size;
    
    const select = document.getElementById('bulkDeptSelect');
    if (select) {
        select.innerHTML = '<option value="">-- Chọn phòng ban --</option>' + (departments || []).map(d => `
            <option value="${d.departmentId}">${libraryEscape(d.departmentName)}</option>
        `).join('');
    }
    
    openModal('bulkDeptModal');
}

async function submitBulkDeptUpdate() {
    const deptId = parseInt(document.getElementById('bulkDeptSelect').value);
    if (!deptId) return showToast('Vui lòng chọn phòng ban đích!', 'warning');
    
    try {
        await apiFetch('/api/it/users/bulk-update-dept', {
            method: 'POST',
            body: JSON.stringify({
                userIds: Array.from(selectedUserIds),
                departmentId: deptId
            })
        });
        showToast(`Đã chuyển ${selectedUserIds.size} nhân viên sang phòng ban mới.`);
        closeModal('bulkDeptModal');
        selectedUserIds.clear();
        loadUsers(1);
    } catch (e) {
        showToast('Lỗi cập nhật: ' + e.message, 'error');
    }
}


let loadedExamsList = [];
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
        <tr>
            <td style="color:#64748b; font-family:monospace; padding-top:14px; padding-bottom:14px;">${row.examId}</td>
            <td style="padding-top:14px; padding-bottom:14px;"><strong>${libraryEscape(row.examTitle)}</strong></td>
            <td style="padding-top:14px; padding-bottom:14px;"><span class="badge badge-blue">${libraryEscape(row.courseTitle || 'Chưa gán')}</span></td>
            <td style="padding-top:14px; padding-bottom:14px;"><span class="badge badge-purple">${row.questionsCount || 0} câu</span></td>
            <td style="padding-top:14px; padding-bottom:14px;">${row.durationMinutes || 0} phút</td>
            <td style="padding-top:14px; padding-bottom:14px;">${row.passScore || 0}%</td>
            <td style="padding-top:14px; padding-bottom:14px;"><span style="font-weight:700; color:#166534; cursor:pointer;" onclick="openExamParticipants(${row.examId}, 'Đạt')" title="Xem chi tiết đạt">✓ ${row.passedCount || 0}</span></td>
            <td style="padding-top:14px; padding-bottom:14px;"><span style="font-weight:700; color:#991b1b; cursor:pointer;" onclick="openExamParticipants(${row.examId}, 'Không đạt')" title="Xem chi tiết không đạt">✗ ${row.failedCount || 0}</span></td>
            <td style="padding-top:14px; padding-bottom:14px;">
                <div class="exam-action-wrap" style="justify-content:flex-end;">
                    <button class="btn btn-primary btn-sm" onclick="openExamBuilder(${row.examId})" title="Cấu trúc bài thi">🧩 Cấu trúc</button>
                    <div class="exam-action-wrap" style="position:relative;">
                        <button class="exam-dot-btn" onclick="toggleExamDropdown(event, 'exam-dd-${row.examId}')" title="Thêm thao tác">⋯</button>
                        <div class="exam-dropdown-menu" id="exam-dd-${row.examId}">
                            <button class="exam-dropdown-item" onclick="openExamParticipants(${row.examId}); closeAllExamDropdowns();">
                                <i class="ph ph-users"></i> Chi tiết
                            </button>
                            <button class="exam-dropdown-item" onclick="openEditExamModal(${row.examId}); closeAllExamDropdowns();">
                                <i class="ph ph-pencil-simple"></i> Sửa
                            </button>
                            <button class="exam-dropdown-item danger" onclick="deleteExam(${row.examId}); closeAllExamDropdowns();">
                                <i class="ph ph-trash"></i> Xóa
                            </button>
                        </div>
                    </div>
                </div>
            </td>
        </tr>
    `).join('') : '<tr><td colspan="9" style="text-align:center; color:#94a3b8; padding:24px">Không tìm thấy bài thi nào.</td></tr>';
}

function toggleExamDropdown(event, dropdownId) {
    event.stopPropagation();
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown) return;
    const isOpen = dropdown.classList.contains('open');
    closeAllExamDropdowns();
    if (!isOpen) dropdown.classList.add('open');
}

function closeAllExamDropdowns() {
    document.querySelectorAll('.exam-dropdown-menu.open').forEach(d => d.classList.remove('open'));
}

// Đóng dropdown khi click ra ngoài
document.addEventListener('click', function(e) {
    if (!e.target.closest('.exam-action-wrap')) closeAllExamDropdowns();
});

let builderActiveExamQuestions = [];
let builderExamId = null;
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

let examDragData = null;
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
        await loadDocumentLibrary();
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
        <button class="btn btn-danger btn-sm" onclick="this.parentElement.remove()" style="padding:6px 10px;"><i class="ph ph-trash"></i></button>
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
        await loadDocumentLibrary();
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
        await loadDocumentLibrary();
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
    renderDocumentLibrary();
}

let loadedParticipants = [];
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
        apiFetch('/api/it/departments')
            .then(depts => {
                deptInput.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + 
                    depts.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
            })
            .catch(err => console.error(err));
    }
    openModal('libraryExamModal');
}

let currentPreviewModuleId = null;
let currentPreviewCourseId = null;

function previewModuleLessons(moduleId) {
    const module = (documentLibraryData.modules || []).find(m => m.moduleId === moduleId);
    if (!module) return;

    currentPreviewModuleId = moduleId;
    currentPreviewCourseId = module.courseId;

    const courseTitle = module.courseTitle || 'Tài liệu hệ thống';
    document.getElementById('previewLibraryTitle').textContent = `Xem tài liệu: ${courseTitle}`;

    // Render tree structure in the left sidebar
    renderPreviewLibraryTree(moduleId);

    // Automatically select and preview the first lesson of this module if available
    const lessons = (documentLibraryData.lessons || []).filter(l => l.moduleId === moduleId);
    if (lessons.length > 0) {
        selectPreviewLesson(lessons[0].lessonId);
    } else {
        document.getElementById('previewLibraryContent').innerHTML = `
            <div style="text-align: center; color: #64748b; margin-top: 100px;">
                <div style="font-size: 48px; margin-bottom: 15px;">📝</div>
                <h4>Chương này chưa có bài học</h4>
                <p style="font-size: 13px;">Vui lòng thêm bài học vào chương này để xem nội dung.</p>
            </div>
        `;
    }

    openModal('previewLibraryModal');
}

function previewLessonContent(lessonId) {
    const lesson = (documentLibraryData.lessons || []).find(l => l.lessonId === lessonId);
    if (!lesson) return;

    // Set preview context
    currentPreviewModuleId = lesson.moduleId;
    const module = (documentLibraryData.modules || []).find(m => m.moduleId === lesson.moduleId);
    currentPreviewCourseId = module ? module.courseId : null;

    const courseTitle = (module && module.courseTitle) ? module.courseTitle : 'Tài liệu hệ thống';
    document.getElementById('previewLibraryTitle').textContent = `Xem tài liệu: ${courseTitle}`;

    renderPreviewLibraryTree(lesson.moduleId, lessonId);
    selectPreviewLesson(lessonId);
    openModal('previewLibraryModal');
}

function renderPreviewLibraryTree(activeModuleId, selectedLessonId = null) {
    const sidebar = document.getElementById('previewLibrarySidebar');
    if (!sidebar) return;

    let targetModules = [];
    if (currentPreviewCourseId) {
        // If this module belongs to a course, show all modules in that course
        targetModules = (documentLibraryData.modules || []).filter(m => m.courseId === currentPreviewCourseId);
    } else {
        // Otherwise, just show this single module
        const activeModule = (documentLibraryData.modules || []).find(m => m.moduleId === activeModuleId);
        if (activeModule) targetModules = [activeModule];
    }

    // Sort modules by sortOrder if available
    targetModules.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    sidebar.innerHTML = targetModules.map(m => {
        // Get all lessons for this module
        const mLessons = (documentLibraryData.lessons || []).filter(l => l.moduleId === m.moduleId);
        // Sort lessons by sortOrder if available
        mLessons.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        const isCurrentModule = m.moduleId === activeModuleId;

        const lessonsHtml = mLessons.map(l => {
            const isSelected = l.lessonId === selectedLessonId;
            const bg = isSelected ? '#3b82f6' : 'transparent';
            const color = isSelected ? '#fff' : '#334155';
            const hoverStyle = isSelected ? '' : 'onmouseover="this.style.background=\'#e2e8f0\'" onmouseout="this.style.background=\'transparent\'"';

            return `
                <div class="preview-tree-lesson" 
                     onclick="selectPreviewLesson(${l.lessonId})" 
                     style="padding: 6px 10px; border-radius: 6px; font-size: 12.5px; cursor: pointer; transition: all 0.2s; background: ${bg}; color: ${color}; display: flex; align-items: center; gap: 6px; margin-bottom: 2px;"
                     ${hoverStyle}>
                    <span>📄</span>
                    <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;">${libraryEscape(l.title)}</span>
                </div>
            `;
        }).join('');

        return `
            <div style="margin-bottom: 15px;">
                <div style="font-weight: 700; font-size: 13.5px; color: ${isCurrentModule ? '#1e3a8a' : '#475569'}; display: flex; align-items: center; gap: 6px; padding: 4px 0 6px 0; border-bottom: 1px solid ${isCurrentModule ? '#bfdbfe' : '#f1f5f9'}; margin-bottom: 6px;">
                    <span>📂</span>
                    <span>${libraryEscape(m.title)}</span>
                </div>
                <div style="margin-left: 10px; display: flex; flex-direction: column; gap: 2px;">
                    ${lessonsHtml || '<div style="font-size: 11px; color: #94a3b8; padding: 4px 10px;">(Chưa có bài học)</div>'}
                </div>
            </div>
        `;
    }).join('');
}

function selectPreviewLesson(lessonId) {
    // Highlight active lesson in sidebar tree
    const items = document.querySelectorAll('.preview-tree-lesson');
    items.forEach(el => {
        const onClickStr = el.getAttribute('onclick') || '';
        if (!onClickStr.includes(`(${lessonId})`)) {
            el.style.background = 'transparent';
            el.style.color = '#334155';
            el.setAttribute('onmouseover', "this.style.background='#e2e8f0'");
            el.setAttribute('onmouseout', "this.style.background='transparent'");
        } else {
            el.style.background = '#3b82f6';
            el.style.color = '#fff';
            el.removeAttribute('onmouseover');
            el.removeAttribute('onmouseout');
        }
    });

    // Populate content area on the right
    const lesson = (documentLibraryData.lessons || []).find(l => l.lessonId === lessonId);
    const container = document.getElementById('previewLibraryContent');
    if (!container || !lesson) return;

    let contentHtml = `
        <div style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 15px;">
            <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">${libraryEscape(lesson.title)}</h2>
            <div style="display:flex; gap:6px; flex-wrap:wrap; font-size: 12px;">
                ${lesson.level ? `<span class="badge badge-info">Level ${lesson.level}</span>` : ''}
                ${lesson.contentType ? `<span class="badge badge-purple">${libraryEscape(lesson.contentType)}</span>` : ''}
            </div>
        </div>
    `;

    // Video preview
    if (lesson.videoUrl) {
        contentHtml += `
            <div style="margin-bottom: 25px;">
                <label style="font-weight: 700; display: block; margin-bottom: 10px; color: #475569; font-size: 14px;">🎥 Video bài học:</label>
                <video src="${lesson.videoUrl}" controls style="width: 100%; max-height: 420px; border-radius: 10px; background: #000; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);"></video>
            </div>
        `;
    }

    // Text content preview
    if (lesson.contentBody) {
        contentHtml += `
            <div style="margin-bottom: 25px; padding: 20px; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0; box-shadow: inset 0 1px 2px rgba(0,0,0,0.02);">
                <label style="font-weight: 700; display: block; margin-bottom: 12px; color: #475569; font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">📝 Nội dung bài học:</label>
                <div class="lesson-content-rich" style="font-size: 14px; color: #334155; line-height: 1.7;">${lesson.contentBody}</div>
            </div>
        `;
    } else if (!lesson.videoUrl) {
        contentHtml += `
            <div style="margin-bottom: 25px; padding: 25px; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0; text-align: center; color: #64748b;">
                Bài học này chưa có nội dung chi tiết.
            </div>
        `;
    }

    // Attachments
    if (lesson.attachments && lesson.attachments.length) {
        contentHtml += `
            <div style="margin-bottom: 15px;">
                <label style="font-weight: 700; display: block; margin-bottom: 10px; color: #475569; font-size: 14px;">📁 Tài liệu đính kèm:</label>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    ${lesson.attachments.map(a => `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #f1f5f9; border-radius: 8px; border: 1px solid #e2e8f0;">
                            <span style="font-size: 13px; color: #334155; display: flex; align-items: center; gap: 8px;">📄 ${libraryEscape(a.fileName)}</span>
                            <a href="${a.filePath}" target="_blank" class="btn btn-secondary btn-sm" style="text-decoration: none; padding: 5px 10px; font-size: 12px; font-weight: 600;">Tải về</a>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    container.innerHTML = contentHtml;
}

document.addEventListener('DOMContentLoaded', init);








