/* IT Dashboard - settings.js module */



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
