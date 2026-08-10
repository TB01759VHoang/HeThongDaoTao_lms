/* HR Builder - approvals.js module */



// ============================================================
// DOCUMENT APPROVAL (PHÊ DUYỆT TÀI LIỆU) - PHÒNG ĐÀO TẠO
// ============================================================
let pendingApprovals = [];
let selectedApprovalId = null;

async function loadApprovals() {
    try {
        pendingApprovals = await apiFetch('/api/hr/approvals');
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
        await apiFetch(`/api/hr/approvals/${selectedApprovalId}/approve`, { method: 'POST' });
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
        await apiFetch(`/api/hr/approvals/${selectedApprovalId}/reject`, { 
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