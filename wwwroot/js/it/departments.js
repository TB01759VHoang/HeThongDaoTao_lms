/* IT Dashboard - departments.js module */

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

function openBulkDeptModal() {
    if (typeof updateSelectedList === 'function') {
        updateSelectedList();
    } else {
        document.querySelectorAll('#usersTable .user-check:checked, #usersTable input[type="checkbox"]:checked').forEach(cb => {
            const id = parseInt(cb.value || cb.getAttribute('data-id'));
            if (id) selectedUserIds.add(id);
        });
    }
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
