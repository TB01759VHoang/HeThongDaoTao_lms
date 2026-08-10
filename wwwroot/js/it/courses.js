/* IT Dashboard - courses.js module */



// Legacy duplicates retained only for reference.  The dashboard's canonical
// implementations are loaded first and must remain the global entry points.
function legacyApplyPermissionVisibility() {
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

async function legacyInit() {
    console.log('IT Dashboard: Initializing...');
    try {
        await Promise.all([
            refreshDepartmentsDropdown().catch(e => console.error('Error refreshing depts:', e)),
            refreshRoles().catch(e => console.error('Error refreshing roles:', e)),
            refreshPermissionUsers().catch(e => console.error('Error refreshing permission users:', e)),
            refreshMyPermissionProfile().catch(e => console.error('Error refreshing permissions:', e))
        ]);
        console.log('IT Dashboard: Navigation to overview...');
        navigate('overview');
    } catch (e) {
        console.error('IT Dashboard: critical init failed, forcing overview navigation:', e);
        navigate('overview');
    }
}

function legacyNavigate(page) {
    if (pagePermissionMap[page] && !hasPermission(pagePermissionMap[page])) {
        showToast('Tài khoản này chưa được cấp quyền để mở chức năng đó.', 'warning');
        return;
    }

    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        const onclickAttr = link.getAttribute('onclick');
        if (onclickAttr && onclickAttr.includes(`navigate('${page}')`)) {
            link.classList.add('active');
        } else if (page === 'overview' && onclickAttr && onclickAttr.includes('location.href')) {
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
        "jobtitles": { title: "Quản lý Chức Danh", sub: "CRUD chức danh nhân viên trong tổ chức" },
        "exports": { title: "Xuất Báo Cáo Excel", sub: "Tải xuống báo cáo nhân viên, đào tạo và kết quả kiểm tra" },
        "categories": { title: "Quản lý danh mục", sub: "Quản lý danh mục khóa học, FAQ và ngân hàng câu hỏi" },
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
        return;
    }
}

// ==== Courses Management ====
let loadedCoursesList = [];
async function loadItCourses() {
    const search = document.getElementById('courseSearch')?.value || '';
    try {
        const res = await apiFetch(`/api/it/courses?search=${encodeURIComponent(search)}`);
        loadedCoursesList = res.courses || res || [];
        
        // 1. Tính toán Overview Stats
        const now = new Date();
        const thisMonth = now.getMonth();
        const thisYear = now.getFullYear();
        
        let total = loadedCoursesList.length;
        let active = 0;
        let mandatory = 0;
        let newThisMonth = 0;
        
        loadedCoursesList.forEach(c => {
            if (c.status === 'Active' || c.status === 'Published') active++;
            if (c.isMandatory) mandatory++;
            const created = new Date(c.createdAt || c.createdDate);
            if (created.getMonth() === thisMonth && created.getFullYear() === thisYear) newThisMonth++;
        });
        
        const updateStat = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        updateStat('statTotalCourses', total);
        updateStat('statActiveCourses', active);
        updateStat('statMandatoryCourses', mandatory);
        updateStat('statNewCourses', newThisMonth);

        // 2. Client-side Filters
        const catFilter = document.getElementById('courseCategoryFilter')?.value || '';
        const statusFilter = document.getElementById('courseStatusFilter')?.value || '';
        const levelFilter = document.getElementById('courseLevelFilter')?.value || '';
        
        let displayList = loadedCoursesList.filter(c => {
            if (catFilter && c.category !== catFilter) return false;
            
            const cStatus = c.status || 'Active';
            if (statusFilter) {
                if (statusFilter === 'Active' && cStatus !== 'Active') return false;
                if (statusFilter === 'Published' && cStatus !== 'Published') return false;
                if (statusFilter === 'Draft' && cStatus !== 'Draft') return false;
                if (statusFilter === 'Inactive' && cStatus !== 'Inactive') return false;
            }
            
            if (levelFilter && String(c.level || 1) !== levelFilter) return false;
            return true;
        });

        const container = document.getElementById('itCoursesContainer');
        if (container) {
            if (!displayList.length) {
                container.innerHTML = `<div class="ccv2-empty" style="grid-column: 1/-1;"><i class="ph ph-books-open"></i>Không tìm thấy khóa học nào khớp với bộ lọc.</div>`;
                return;
            }
            
            const getCategoryStyle = (cat) => {
                if (cat === 'Kỹ năng Lãnh đạo & Quản lý') return { bg: '#DCEAF6', fg: '#2E6DA4', icon: 'ph-users', badge: 'badge-blue' };
                if (cat === 'Tài chính & Quy trình') return { bg: '#FDEFD2', fg: '#A97A1B', icon: 'ph-chart-bar', badge: 'badge-yellow' };
                if (cat === 'Nghiệp vụ Chuyên môn') return { bg: '#E4E1F5', fg: '#4B3F91', icon: 'ph-briefcase', badge: 'badge-purple' };
                return { bg: '#D7F0E8', fg: '#1F7A5C', icon: 'ph-book-open', badge: 'badge-green' };
            };

            container.innerHTML = displayList.map(c => {
                const courseId = c.courseId || c.id;
                const status = c.status || 'Active';
                const statusBadgeClass = (status === 'Active' || status === 'Published') ? 'badge-green' : (status === 'Draft' ? 'badge-yellow' : 'badge-gray');
                const statusLabel = status === 'Active' ? 'Đang mở' : status === 'Published' ? 'Công bố' : (status === 'Draft' ? 'Bản nháp' : 'Tạm dừng');
                
                const totalContent = (c.moduleCount || c.modulesCount || 0);
                const lessonCount = (c.lessonCount || c.lessonsCount || 0);
                const examCount = (c.examCount || c.examsCount || 0);
                
                const catStyle = getCategoryStyle(c.category);
                
                const seed = (courseId * 2654435761) >>> 0;
                const mockStudents = 120 + (seed % 800);
                const mockRating = (4.0 + (seed % 10) / 10).toFixed(1);
                const mockDuration = `${Math.floor(2 + (seed % 6))}h ${Math.floor(10 + (seed % 40))}m`;
                const mockProgress = 30 + (seed % 71); // Giả lập tiến độ

                return `
                <div class="course-card-v3">
                    <div class="ccv3-thumbnail" style="background: ${catStyle.bg}; color: ${catStyle.fg};">
                        <i class="ph ${catStyle.icon}"></i>
                        <div class="ccv3-badges">
                            ${c.isMandatory ? '<span class="badge badge-yellow" style="font-weight: 600; padding: 4px 8px; border: 1px solid rgba(0,0,0,0.05);">Bắt buộc</span>' : ''}
                            ${seed % 3 === 0 ? '<span class="badge badge-red" style="font-weight: 600; padding: 4px 8px; border: 1px solid rgba(0,0,0,0.05);">HOT</span>' : ''}
                            ${seed % 4 === 0 ? '<span class="badge badge-green" style="font-weight: 600; padding: 4px 8px; border: 1px solid rgba(0,0,0,0.05);">NEW</span>' : ''}
                        </div>
                        <div class="ccv3-actions" id="ccv2-menu-wrap-${courseId}">
                            <button class="ccv3-btn-circle" onclick="toggleCourseCardMenu(${courseId}, event)">
                                <i class="ph ph-dots-three-bold"></i>
                            </button>
                            <div class="ccv2-dropdown" id="ccv2-dropdown-${courseId}">
                                <button class="ccv2-dropdown-item danger" onclick="deleteCourse(${courseId}); closeCourseCardMenu(${courseId})">
                                    <i class="ph ph-trash"></i> Xóa khóa học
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
                            <div class="ccv3-progress-fill" style="width:${mockProgress}%; ${mockProgress === 100 ? 'background:var(--badge-green-fg);' : ''}"></div>
                        </div>
                    </div>
                    
                    <div class="ccv3-footer">
                        <div class="ccv3-instructor">
                            <div class="ccv3-avatar">
                                <i class="ph ph-user" style="font-size: 20px; color: #94a3b8;"></i>
                            </div>
                            <div class="ccv3-instructor-info">
                                <span class="ccv3-instructor-name">Giảng viên nội bộ</span>
                                <span class="ccv3-instructor-title">Giảng viên</span>
                            </div>
                        </div>
                        <div class="ccv3-footer-actions">
                            <button class="ccv3-btn-icon" title="Phân tích" onclick="alert('Tính năng đang phát triển')">
                                <i class="ph ph-chart-bar"></i>
                            </button>
                            <button class="ccv3-btn-icon" title="Sửa khóa học" onclick="openEditCourseModal(${courseId})">
                                <i class="ph ph-pencil-simple"></i>
                            </button>
                            <button class="ccv3-btn-icon" title="Quản lý nội dung" style="background:var(--color-primary-soft); color:var(--color-primary); border-color:var(--color-primary-soft);" onclick="openCourseContentModal(${courseId})">
                                <i class="ph ph-layout"></i>
                            </button>
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        }
    } catch(e) {
        const container = document.getElementById('itCoursesContainer');
        if (container) {
            container.innerHTML = `<div class="ccv2-empty" style="grid-column: 1/-1;"><i class="ph ph-warning-circle"></i>Không tải được khóa học: ${e.message}</div>`;
        }
    }
}
const debouncedLoadItCourses = debounce(loadItCourses, 400);

/* ── Helpers cho actions dropdown của course-card-v2 ── */
function toggleCourseCardMenu(courseId, event) {
    event.stopPropagation();
    const wrap = document.getElementById(`ccv2-menu-wrap-${courseId}`);
    if (!wrap) return;
    const isOpen = wrap.classList.contains('open');
    document.querySelectorAll('.ccv2-actions-wrap.open').forEach(el => el.classList.remove('open'));
    if (!isOpen) wrap.classList.add('open');
}
function closeCourseCardMenu(courseId) {
    const wrap = document.getElementById(`ccv2-menu-wrap-${courseId}`);
    if (wrap) wrap.classList.remove('open');
}
document.addEventListener('click', function () {
    document.querySelectorAll('.ccv2-actions-wrap.open').forEach(el => el.classList.remove('open'));
});

async function openCreateCourseModal() {
    if (!loadedCategoriesList.length) await loadCategories();
    document.getElementById('courseModalTitle').innerHTML = '<i class="ph ph-plus"></i> Thêm khóa học';
    document.getElementById('courseModalId').value = '';
    document.getElementById('courseModalCodeInput').value = '';
    document.getElementById('courseModalTitleInput').value = '';
    const thumbInput = document.getElementById('courseModalThumbnailInput');
    if (thumbInput) thumbInput.value = '';
    if (typeof previewCourseThumbnail === 'function') previewCourseThumbnail('');
    document.getElementById('courseModalDesc').value = '';
    document.getElementById('courseModalLevel').value = '';
    refreshCourseCategoryDropdown();
    document.getElementById('courseModalCategory').value = '';
    document.getElementById('courseModalStatus').value = 'Active';
    document.getElementById('courseModalStartDate').value = '';
    document.getElementById('courseModalEndDate').value = '';
    document.getElementById('courseModalTargetDept').value = '';
    document.getElementById('courseModalMandatory').checked = false;
    openModal('courseModal');
      if(typeof switchCourseTab === 'function') switchCourseTab(1);
}

async function openEditCourseModal(id) {
    const c = loadedCoursesList.find(x => (x.courseId || x.id) == id);
    if (!c) return;
    if (!loadedCategoriesList.length) await loadCategories();
    refreshCourseCategoryDropdown(c.categoryId);
    document.getElementById('courseModalTitle').innerHTML = '<i class="ph ph-pencil-simple"></i> Sửa khóa học';
    document.getElementById('courseModalId').value = id;
    document.getElementById('courseModalCodeInput').value = c.courseCode || '';
    document.getElementById('courseModalTitleInput').value = c.title || '';
    const thumbInput = document.getElementById('courseModalThumbnailInput');
    if (thumbInput) thumbInput.value = c.thumbnail || '';
    if (typeof previewCourseThumbnail === 'function') previewCourseThumbnail(c.thumbnail || '');
    document.getElementById('courseModalDesc').value = c.description || '';
    document.getElementById('courseModalLevel').value = c.level || '';
    document.getElementById('courseModalStatus').value = c.status || 'Active';
    document.getElementById('courseModalStartDate').value = c.startDate ? c.startDate.substring(0,10) : '';
    document.getElementById('courseModalEndDate').value = c.endDate ? c.endDate.substring(0,10) : '';
    let targetIdsStr = c.targetDepartmentIds || (c.targetDepartmentId ? c.targetDepartmentId.toString() : "");
    let targetIds = targetIdsStr.split(',').map(s => s.trim());
    Array.from(document.getElementById('courseModalTargetDept').options).forEach(o => o.selected = targetIds.includes(o.value));
    document.getElementById('courseModalMandatory').checked = !!c.isMandatory;
    openModal('courseModal');
      if(typeof switchCourseTab === 'function') switchCourseTab(1);
}

async function generateWithAI() {
    const prompt = document.getElementById('aiPrompt').value;
    if (!prompt) return showToast('Vui lòng nhập chủ đề cho AI!', 'warning');
    
    const btn = document.getElementById('btnGenerateAI');
    btn.innerHTML = '✨ Đang nghĩ...';
    btn.disabled = true;
    
    try {
        const res = await apiFetch('/api/hr/ai-generate-course', { method: 'POST', body: JSON.stringify({ prompt }) });
        document.getElementById('courseModalTitleInput').value = res.title;
        document.getElementById('courseModalDesc').value = res.description;
        showToast('AI đã tạo xong nội dung!', 'success');
    } catch(e) {
        showToast('Lỗi AI: ' + e.message, 'error');
    } finally {
        btn.innerHTML = 'Tạo';
        btn.disabled = false;
    }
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
            const response = await fetch('/api/it/ai-create-course-from-word', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ base64Data: base64Data })
            });

            const result = await response.json();
            if (response.ok && result.success) {
                showToast(`Đã tạo thành công khóa học: ${result.title}`, 'success');
                closeModal('courseModal');
                await loadItCourses();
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
        const res = await fetch('/api/it/courses/upload-thumbnail', {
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

async function submitCourse() {
    const id = document.getElementById('courseModalId').value;
    const isEdit = !!id;
    const body = {
        courseCode: document.getElementById('courseModalCodeInput').value.trim(),
        title: document.getElementById('courseModalTitleInput').value,
        thumbnail: document.getElementById('courseModalThumbnailInput') ? document.getElementById('courseModalThumbnailInput').value : '',
        description: document.getElementById('courseModalDesc').value,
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
            await apiFetch(`/api/it/courses/${id}`, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Cập nhật khóa học thành công!');
        } else {
            await apiFetch(`/api/it/courses`, { method: 'POST', body: JSON.stringify(body) });
            showToast('Tạo khóa học thành công!');
        }
        closeModal('courseModal');
        loadItCourses();
    } catch(e) {
        showToast(e.message || 'Lỗi', 'error');
    }
}

function refreshCourseCategoryDropdown(selectedId) {
    const el = document.getElementById('courseModalCategory');
    if (!el) return;
    el.innerHTML = '<option value="">-- Chọn danh mục --</option>' + loadedCategoriesList.map(c =>
        `<option value="${c.categoryId}" ${String(c.categoryId) === String(selectedId || '') ? 'selected' : ''}>${c.categoryName}</option>`
    ).join('');
}

async function deleteCourse(id) {
    const result = await Swal.fire({
        title: 'Xóa khóa học?',
        text: 'Bạn có chắc muốn xóa khóa học này? Hành động này không thể hoàn tác.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Đồng ý xóa',
        cancelButtonText: 'Hủy',
        customClass: { confirmButton: 'btn btn-danger', cancelButton: 'btn btn-secondary' }
    });
    if (!result.isConfirmed) return;
    
    try {
        await apiFetch(`/api/it/courses/${id}`, { method: 'DELETE' });
        showToast('Xóa thành công!', 'success');
        loadItCourses();
    } catch(e) {
        showToast(e.message || 'Lỗi xóa', 'error');
    }
}

// ==== Course Content Management (Builder) ====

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
        deptInput.innerHTML = '<option value="">-- Tất cả phòng ban --</option>' + departments.map(d => `<option value="${d.departmentId}">${d.departmentName}</option>`).join('');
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

// ============================================================
// EXAM QUESTION MANAGEMENT (MULTI-BUILDER)
// ============================================================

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
    const deptOpts = '<option value="">-- Tất cả phòng ban --</option>' + departments.map(d => `<option value="${d.departmentId}" ${d.departmentId == exam.targetDepartmentId ? 'selected' : ''}>${d.departmentName}</option>`).join('');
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

if (typeof toggleExamDropdown === 'undefined') {
    window.toggleExamDropdown = function(event, dropdownId) {
        event.stopPropagation();
        const dropdown = document.getElementById(dropdownId);
        if (!dropdown) return;
        const isOpen = dropdown.classList.contains('open');
        closeAllExamDropdowns();
        if (!isOpen) dropdown.classList.add('open');
    };
    window.closeAllExamDropdowns = function() {
        document.querySelectorAll('.exam-dropdown-menu.open').forEach(d => d.classList.remove('open'));
    };
    document.addEventListener('click', function(e) {
        if (!e.target.closest('.exam-action-wrap')) closeAllExamDropdowns();
    });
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
