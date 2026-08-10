/* IT Dashboard - misc.js module */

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


// ============================================================
// CATEGORIES (Chương trình đào tạo)
// ============================================================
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

        let html = '<table class="table" style="margin-bottom:0"><thead><tr><th>ID</th><th>Tên phòng ban</th></tr></thead><tbody>';
        depts.forEach(d => {
            html += `<tr><td>${d.departmentId}</td><td><strong>${escapeHtml(d.departmentName)}</strong></td></tr>`;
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

        let html = '<table class="table" style="margin-bottom:0"><thead><tr><th>ID</th><th>Tên khóa học</th><th>Trạng thái</th><th>Số học viên</th><th>Thao tác</th></tr></thead><tbody>';
        courses.forEach(c => {
            html += `<tr>
                <td>${c.courseId}</td>
                <td><strong>${escapeHtml(c.title)}</strong></td>
                <td>${statusBadge(c.status)}</td>
                <td>${fmtNumber(c.enrolledCount)}</td>
                <td>
                    <button class="btn btn-secondary btn-sm" onclick="closeModal('categoryCoursesModal'); navigate('courses'); const filter = document.getElementById('courseCategoryFilter'); if (filter) { filter.value = ${categoryId}; debouncedLoadCourses(); }">Quản lý khóa học này</button>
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
        const opts = '<option value="">-- Chọn chương trình đào tạo --</option>' + loadedCategoriesList.map(c =>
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


// ============================================================
// APPROVALS
// ============================================================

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



