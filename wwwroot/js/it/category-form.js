let allCourses = [];
let allDepartments = [];
let selectedCourses = new Set();
let selectedDepartments = new Set();
let isGlobal = true;

document.addEventListener('DOMContentLoaded', async () => {
    await loadInitialData();
});

async function loadInitialData() {
    try {
        // Load courses
        const res = await apiFetch('/api/it/courses');
        allCourses = res.courses || [];
        renderCourses(allCourses);

        // Load departments
        allDepartments = await apiFetch('/api/it/departments') || [];
        renderDepartmentTree(allDepartments, null, document.getElementById('departmentListContainer'));

        // Check if edit mode
        const id = document.getElementById('categoryFormId').value;
        if (id) {
            await loadCategoryDetails(id);
        }
    } catch (e) {
        console.error('Failed to load initial data', e);
        showToast('Có lỗi xảy ra khi tải dữ liệu', 'error');
    }
}

async function loadCategoryDetails(id) {
    try {
        // Get category basic info
        const cats = await apiFetch('/api/it/categories');
        const cat = cats.find(c => c.categoryId == id);
        if (cat) {
            document.getElementById('categoryFormName').value = cat.categoryName || '';
            const titleEl = document.getElementById('dynamicPageTitle');
            if (titleEl) {
                titleEl.textContent = `Chỉnh sửa: ${cat.categoryName}`;
            }
        }

        // Get selected courses
        const courses = await apiFetch(`/api/it/categories/${id}/courses`) || [];
        courses.forEach(c => selectedCourses.add(c.courseId));
        
        // Get selected departments
        const depts = await apiFetch(`/api/it/categories/${id}/departments`) || [];
        if (depts.length > 0) {
            isGlobal = false;
            document.getElementById('applyGlobalToggle').checked = false;
            document.getElementById('departmentTreeWrapper').style.display = 'block';
            depts.forEach(d => selectedDepartments.add(d.departmentId));
        } else {
            isGlobal = true;
            document.getElementById('applyGlobalToggle').checked = true;
            document.getElementById('departmentTreeWrapper').style.display = 'none';
        }

        // Re-render to show selections
        renderCourses(allCourses);
        renderDepartmentTree(allDepartments, null, document.getElementById('departmentListContainer'));

    } catch (e) {
        console.error('Failed to load category details', e);
    }
}

function filterCourses() {
    const q = document.getElementById('courseSearch').value.toLowerCase();
    const filtered = allCourses.filter(c => c.title.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q));
    renderCourses(filtered);
}

function renderCourses(courses) {
    const container = document.getElementById('courseListContainer');
    if (!courses || courses.length === 0) {
        container.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--color-text-muted);">Không tìm thấy khóa học nào.</div>';
        return;
    }

    let html = '';
    courses.forEach(c => {
        const isChecked = selectedCourses.has(c.courseId);
        html += `
            <label class="checkbox-item">
                <input type="checkbox" onchange="toggleCourse(${c.courseId})" ${isChecked ? 'checked' : ''}>
                <div>
                    <div style="font-weight: 600; font-size: 13px; color: var(--color-text);">${escapeHtml(c.title)}</div>
                    <div style="font-size: 11px; color: var(--color-text-muted);">Mã: ${escapeHtml(c.courseCode)}</div>
                </div>
            </label>
        `;
    });
    container.innerHTML = html;
}

function toggleCourse(id) {
    if (selectedCourses.has(id)) {
        selectedCourses.delete(id);
    } else {
        selectedCourses.add(id);
    }
}

function selectAllCourses() {
    const q = document.getElementById('courseSearch').value.toLowerCase();
    const filtered = allCourses.filter(c => c.title.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q));
    
    // Check if all filtered are currently selected
    const allSelected = filtered.every(c => selectedCourses.has(c.courseId));
    
    if (allSelected) {
        // Deselect all filtered
        filtered.forEach(c => selectedCourses.delete(c.courseId));
    } else {
        // Select all filtered
        filtered.forEach(c => selectedCourses.add(c.courseId));
    }
    
    renderCourses(filtered);
}

function toggleGlobalDept() {
    const toggle = document.getElementById('applyGlobalToggle');
    isGlobal = toggle.checked;
    
    const wrapper = document.getElementById('departmentTreeWrapper');
    if (isGlobal) {
        wrapper.style.display = 'none';
        selectedDepartments.clear();
        // Re-render to clear checkboxes visually
        renderDepartmentTree(allDepartments, null, document.getElementById('departmentListContainer'));
    } else {
        wrapper.style.display = 'block';
    }
}

function renderDepartmentTree(depts, parentId, container) {
    const children = depts.filter(d => d.parentId == parentId);
    if (children.length === 0) {
        if (parentId === null) container.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--color-text-muted);">Không có phòng ban nào.</div>';
        return;
    }

    let html = parentId === null ? '' : '<div style="margin-left: 20px; border-left: 1px solid var(--border-color); padding-left: 10px; margin-top: 4px;">';
    
    children.forEach(d => {
        const isChecked = selectedDepartments.has(d.departmentId);
        const subChildren = depts.filter(x => x.parentId == d.departmentId);
        const hasChildren = subChildren.length > 0;
        
        html += `
            <div style="margin-bottom: 4px;">
                <label style="display: flex; align-items: center; cursor: pointer; padding: 6px; border-radius: 6px; transition: background 0.2s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='transparent'">
                    <input type="checkbox" onchange="toggleDept(${d.departmentId})" style="margin-right: 8px; width: 16px; height: 16px; accent-color: var(--color-primary);" ${isChecked ? 'checked' : ''}>
                    <span style="font-size: 13px; color: var(--color-text); font-weight: ${hasChildren ? '600' : '500'};">${escapeHtml(d.departmentName)}</span>
                </label>
                <div id="dept-children-${d.departmentId}"></div>
            </div>
        `;
    });
    
    html += parentId === null ? '' : '</div>';
    container.innerHTML = html;
    
    // Render children recursively
    children.forEach(d => {
        const childContainer = document.getElementById(`dept-children-${d.departmentId}`);
        if (childContainer) {
            renderDepartmentTree(depts, d.departmentId, childContainer);
        }
    });
}

function toggleDept(id) {
    if (selectedDepartments.has(id)) {
        selectedDepartments.delete(id);
    } else {
        selectedDepartments.add(id);
    }
    // Note: We don't auto-re-render the whole tree to preserve scroll position and avoid flickering
    // But we might want to implement parent/child auto-select later if needed.
}

async function submitCategoryForm() {
    const id = document.getElementById('categoryFormId').value;
    const name = document.getElementById('categoryFormName').value.trim();
    
    if (!name) return showToast('Vui lòng nhập tên danh mục', 'error');

    const body = { 
        categoryId: id ? parseInt(id) : 0, 
        categoryName: name,
        courseIds: Array.from(selectedCourses),
        departmentIds: isGlobal ? [] : Array.from(selectedDepartments)
    };

    try {
        if (id) {
            await apiFetch(`/api/it/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) });
            showToast('Cập nhật danh mục thành công');
        } else {
            await apiFetch('/api/it/categories', { method: 'POST', body: JSON.stringify(body) });
            showToast('Thêm danh mục thành công');
        }
        
        // Redirect back to dashboard after a short delay
        setTimeout(() => {
            window.location.href = '/IT/categories';
        }, 800);
    } catch (e) {
        showToast(e.message || 'Có lỗi xảy ra khi lưu danh mục', 'error');
    }
}

function confirmCancel() {
    const name = document.getElementById('categoryFormName').value.trim();
    if (name || selectedCourses.size > 0 || selectedDepartments.size > 0 || !isGlobal) {
        if (!confirm('Bạn có thay đổi chưa lưu. Bạn có chắc chắn muốn hủy không?')) {
            return;
        }
    }
    window.location.href = '/IT/categories';
}
