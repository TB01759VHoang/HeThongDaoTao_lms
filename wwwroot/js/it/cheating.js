/* IT Dashboard - cheating.js module */

let loadedCheatingLogsList = [];
let currentCheatingLogsPage = 1;
let cheatingLogsTotalCount = 0;
const cheatingLogsPageSize = 10;
let activeCheatingLogId = null;

function libraryEscape(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

const debouncedLoadCheatingLogs = debounce(() => loadCheatingLogs(1), 400);

async function loadCheatingLogs(page = 1) {
    currentCheatingLogsPage = page;
    const body = document.getElementById('cheatingLogsTable');
    if (body) {
        body.innerHTML = '<tr><td colspan="7"><div class="loading-overlay"><div class="spinner"></div></div></td></tr>';
    }

    const keyword = (document.getElementById('cheatingSearch')?.value || '').trim();
    const violationType = document.getElementById('cheatingTypeFilter')?.value || '';

    try {
        const url = `/api/it/cheating-logs?search=${encodeURIComponent(keyword)}&violationType=${encodeURIComponent(violationType)}&page=${page}&pageSize=${cheatingLogsPageSize}`;
        const data = await apiFetch(url);

        loadedCheatingLogsList = data.items || [];
        cheatingLogsTotalCount = data.totalCount || 0;

        renderCheatingLogsTable();
        renderCheatingLogsPagination();
    } catch (e) {
        if (body) {
            body.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:24px">Lỗi khi tải nhật ký giám sát: ${libraryEscape(e.message)}</td></tr>`;
        }
    }
}

function getViolationTypeText(type) {
    const maps = {
        'TabSwitch': 'Chuyển tab / Ẩn trang',
        'ExitFullscreen': 'Thoát toàn màn hình',
        'WindowBlur': 'Rời tiêu điểm cửa sổ',
        'StopScreenSharing': 'Tắt chia sẻ màn hình',
        'AI_Face_Check_Violation': 'Nghi vấn Camera (AI)'
    };
    return maps[type] || type || 'N/A';
}

function getViolationTypeBadgeClass(type) {
    const maps = {
        'TabSwitch': 'badge-warning',
        'ExitFullscreen': 'badge-danger',
        'WindowBlur': 'badge-secondary',
        'StopScreenSharing': 'badge-danger',
        'AI_Face_Check_Violation': 'badge-danger'
    };
    return maps[type] || 'badge-secondary';
}

function renderCheatingLogsTable() {
    const body = document.getElementById('cheatingLogsTable');
    if (!body) return;

    if (!loadedCheatingLogsList.length) {
        body.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#64748b; padding:32px;">Không tìm thấy nhật ký vi phạm nào.</td></tr>';
        return;
    }

    body.innerHTML = loadedCheatingLogsList.map(log => {
        const timeStr = log.timestamp ? new Date(log.timestamp).toLocaleString('vi-VN') : 'N/A';
        const isSuspended = log.violationCount >= 3;
        const countBadge = `<span class="badge ${isSuspended ? 'badge-danger' : 'badge-warning'}" style="font-weight:700;">${log.violationCount} lần</span>`;
        
        return `
            <tr>
                <td><strong>${libraryEscape(log.fullName)}</strong></td>
                <td><code style="background:#f1f5f9; padding:2px 6px; border-radius:4px; font-weight:700;">${libraryEscape(log.username)}</code></td>
                <td>${libraryEscape(log.examTitle)}</td>
                <td>${countBadge}</td>
                <td><span style="font-size:13px; color:#475569; font-weight:600;">${timeStr}</span></td>
                <td style="text-align:center;">
                    <button class="btn btn-secondary btn-sm" onclick="viewCheatingLogDetail(${log.cheatingLogId})">🔍 Chi tiết</button>
                </td>
            </tr>
        `;
    }).join('');
}

function renderCheatingLogsPagination() {
    const container = document.getElementById('cheatingLogsPagination');
    if (!container) return;

    const totalPages = Math.ceil(cheatingLogsTotalCount / cheatingLogsPageSize);
    if (totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    let html = `
        <button class="page-btn" ${currentCheatingLogsPage === 1 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} onclick="loadCheatingLogs(${currentCheatingLogsPage - 1})">◀</button>
    `;

    for (let i = 1; i <= totalPages; i++) {
        html += `
            <button class="page-btn ${i === currentCheatingLogsPage ? 'active' : ''}" onclick="loadCheatingLogs(${i})">${i}</button>
        `;
    }

    html += `
        <button class="page-btn" ${currentCheatingLogsPage === totalPages ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} onclick="loadCheatingLogs(${currentCheatingLogsPage + 1})">▶</button>
    `;

    container.innerHTML = html;
}

function viewCheatingLogDetail(id) {
    const log = loadedCheatingLogsList.find(x => x.cheatingLogId === id);
    if (!log) return;
    activeCheatingLogId = id;

    document.getElementById('detailFullName').textContent = log.fullName;
    document.getElementById('detailUsername').textContent = '@' + log.username;
    document.getElementById('detailExamTitle').textContent = log.examTitle;
    document.getElementById('detailTimestamp').textContent = log.timestamp ? new Date(log.timestamp).toLocaleString('vi-VN') : 'N/A';

    // Xếp loại cảnh báo hoặc khóa theo số lần vi phạm
    const badgeContainer = document.getElementById('detailViolationBadge');
    const isSuspended = log.violationCount >= 3;
    badgeContainer.innerHTML = `<span class="badge ${isSuspended ? 'badge-danger' : 'badge-warning'}" style="font-size:12px; padding:6px 12px; font-weight:700;">${isSuspended ? 'Bị đình chỉ / Khóa' : 'Đang cảnh báo'} (${log.violationCount} lần)</span>`;

    // Hiển thị danh sách các lần vi phạm trong phiên thi đó
    const listContainer = document.getElementById('detailViolationList');
    if (listContainer) {
        listContainer.innerHTML = (log.violations || []).map((v, index) => {
            const vTime = v.timestamp ? new Date(v.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'N/A';
            const typeText = getViolationTypeText(v.violationType);
            return `
                <button type="button" class="violation-tile-btn" id="violationBtn_${v.cheatingLogId}" onclick="selectViolationInModal(${log.cheatingLogId}, ${v.cheatingLogId})">
                    <span style="font-size:13px; font-weight:700; color:#1e293b;">Lần ${index + 1}: ${typeText}</span>
                    <span style="font-size:11px; color:#64748b; font-weight:600;">⏰ ${vTime}</span>
                </button>
            `;
        }).join('');
    }

    // Tự động chọn lần vi phạm đầu tiên để xem video
    if (log.violations && log.violations.length > 0) {
        selectViolationInModal(log.cheatingLogId, log.violations[0].cheatingLogId);
    } else {
        document.getElementById('detailAiReason').textContent = 'Không có vi phạm';
        setVideoSource('detailCamVideo', 'detailCamNoVideo', 'detailCamDriveUrl', null, null);
        setVideoSource('detailScreenVideo', 'detailScreenNoVideo', 'detailScreenDriveUrl', null, null);
    }

    // Show Modal
    const modal = document.getElementById('cheatingLogDetailModal');
    modal.style.display = 'flex';
}

function selectViolationInModal(parentLogId, violationLogId) {
    const parentLog = loadedCheatingLogsList.find(x => x.cheatingLogId === parentLogId);
    if (!parentLog) return;
    
    const violation = parentLog.violations.find(v => v.cheatingLogId === violationLogId);
    if (!violation) return;

    // Toggle active class
    parentLog.violations.forEach(v => {
        const btn = document.getElementById(`violationBtn_${v.cheatingLogId}`);
        if (btn) {
            btn.classList.toggle('active', v.cheatingLogId === violationLogId);
        }
    });

    // Update AI comment for this violation
    document.getElementById('detailAiReason').textContent = violation.aiAnalysisResult || 'Không có nhận xét từ AI';

    // Camera Video
    setVideoSource('detailCamVideo', 'detailCamNoVideo', 'detailCamDriveUrl', violation.localCameraVideoPath, violation.googleDriveCameraVideoUrl);

    // Screen Video
    setVideoSource('detailScreenVideo', 'detailScreenNoVideo', 'detailScreenDriveUrl', violation.localScreenVideoPath, violation.googleDriveScreenVideoUrl);
}

function setVideoSource(videoElId, noVideoElId, driveBtnId, localPath, driveUrl) {
    const video = document.getElementById(videoElId);
    const noVideo = document.getElementById(noVideoElId);
    const driveBtn = document.getElementById(driveBtnId);

    if (localPath) {
        video.src = localPath;
        video.style.display = 'block';
        noVideo.style.display = 'none';
    } else {
        video.src = '';
        video.style.display = 'none';
        noVideo.style.display = 'block';
    }

    if (driveUrl) {
        driveBtn.href = driveUrl;
        driveBtn.style.display = 'inline-flex';
    } else {
        driveBtn.style.display = 'none';
    }
}

function closeCheatingLogModal() {
    // Pause any playing videos
    document.getElementById('detailCamVideo').pause();
    document.getElementById('detailScreenVideo').pause();

    const modal = document.getElementById('cheatingLogDetailModal');
    modal.style.display = 'none';
}

async function handleAllowRetakeClick() {
    if (!activeCheatingLogId) return;
    if (!confirm('Bạn có chắc chắn muốn xóa lượt thi vi phạm này và cho phép học viên này thi lại bài kiểm tra này không?')) {
        return;
    }
    
    const btn = document.getElementById('btnAllowRetake');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '⌛ Đang xử lý...';
    }

    try {
        const res = await apiFetch(`/api/it/cheating-logs/${activeCheatingLogId}/allow-retake`, { method: 'POST' });
        if (res.success) {
            showToast(res.message || 'Cho thi lại thành công!', 'success');
            closeCheatingLogModal();
            loadCheatingLogs(currentCheatingLogsPage);
        } else {
            showToast(res.error || 'Có lỗi xảy ra', 'error');
        }
    } catch(e) {
        showToast('Lỗi kết nối: ' + e.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '🔄 Cho thi lại';
        }
    }
}
