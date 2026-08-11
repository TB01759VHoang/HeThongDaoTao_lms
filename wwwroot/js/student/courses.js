// ============================================================
// Logic cho tab Courses và My Courses
// ============================================================

let _isCoursesInit = false;
let _isMyCoursesInit = false;

async function initCourses() {
    if (!_isCoursesInit) {
        await loadCourses();
        _isCoursesInit = true;
    }
}

async function initMyCourses() {
    if (!_isMyCoursesInit) {
        await loadMyCourses();
        _isMyCoursesInit = true;
    }
}

async function loadCourses() {
    const courses = await apiFetch('/api/student/courses');
    document.getElementById('coursesList').innerHTML = courses.length ? courses.map(c => renderCourseCard(c)).join('') : renderEmpty('Chưa có khóa học phù hợp.');
}

async function loadMyCourses() {
    const courses = await apiFetch('/api/student/courses');
    const enrolled = courses.filter(c => c.enrolled);
    document.getElementById('myCoursesList').innerHTML = enrolled.length ? enrolled.map(c => renderCourseCard(c)).join('') : renderEmpty('Bạn chưa ghi danh khóa học nào.');
}

function renderCourseCard(course) {
    const dueInfo = renderDueDateInfo(course.dueDate, course.progress, course.isLocked);
    
    let btnHtml = '';
    if (dueInfo.isLocked) {
        btnHtml = `<div style="display:flex; gap:8px; width:100%;">
                       <button class="btn btn-danger btn-sm w-100" type="button" onclick="event.stopPropagation(); requestExtension(${course.courseId}, '${escapeHtml(course.title)}')">Xin mở lại</button>
                   </div>`;
    } else {
        btnHtml = course.enrolled 
            ? `<a class="btn btn-primary btn-sm w-100" href="/Student/Learn/${course.courseId}" onclick="event.stopPropagation();" style="display:flex; justify-content:center; align-items:center; gap:6px;">Vào học <svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg></a>` 
            : `<button class="btn btn-primary btn-sm w-100" type="button" onclick="event.stopPropagation(); confirmEnroll(${course.courseId})" style="display:flex; justify-content:center; align-items:center; gap:8px; box-shadow: 0 4px 6px -1px rgba(10, 107, 190, 0.3); font-weight: 600; padding: 10px; background: linear-gradient(135deg, var(--color-primary, #0a6bbe) 0%, #0d4b8e 100%); border: none; color: white;"><svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:18px;height:18px;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"></path></svg> ĐĂNG KÝ HỌC NGAY</button>`;
    }

    const mandatoryBadge = course.isMandatory 
        ? `<span class="badge badge-purple" style="flex-shrink:0; margin-left:auto;">Bắt buộc</span>` 
        : `<span class="badge badge-yellow" style="flex-shrink:0; margin-left:auto;">Tự chọn</span>`;

    const lockedBadge = dueInfo.isLocked 
        ? `<div style="position: absolute; top: 12px; right: 12px; background: #ef4444; color: white; padding: 4px 10px; border-radius: 6px; font-weight: bold; font-size: 11px; z-index: 10; display:flex; align-items:center; gap:4px; box-shadow: 0 2px 4px rgba(239,68,68,0.3);"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg> BỊ KHÓA</div>` 
        : '';

    // Category mappings for pastel header
    let bg = '#FDEFD2', color = '#A97A1B', iconSvg = `<svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:48px;height:48px;opacity:0.7;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>`;
    const cat = (course.category || '').toLowerCase();
    if (cat.includes('kỹ năng') || cat.includes('hành chính') || cat.includes('kỹ')) { 
        bg = '#DCEAF6'; color = '#2E6DA4'; 
        iconSvg = `<svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:48px;height:48px;opacity:0.7;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"></path></svg>`; 
    } else if (cat.includes('công nghệ') || cat.includes('it') || cat.includes('bảo mật')) { 
        bg = '#E4E1F5'; color = '#4B3F91'; 
        iconSvg = `<svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:48px;height:48px;opacity:0.7;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"></path></svg>`; 
    } else if (cat.includes('quy trình') || cat.includes('nghiệp vụ')) { 
        bg = '#D7F0E8'; color = '#1F7A5C'; 
        iconSvg = `<svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:48px;height:48px;opacity:0.7;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>`; 
    }

    return `
        <div class="course-card modern-course-card" onclick="openCourseDetail(${course.courseId})" style="cursor:pointer; display: flex; flex-direction: column; min-height: 280px; border-radius: 16px; background: #ffffff; border: 1px solid #E2E8F0; transition: all 0.3s; padding: 0; overflow: hidden; position: relative;">
            ${lockedBadge}
            <div class="course-card-header" style="height: 90px; background: ${bg}; color: ${color}; display: flex; justify-content: center; align-items: center; position: relative;">
                ${iconSvg}
            </div>
            <div class="course-card-body" style="padding: 20px; display: flex; flex-direction: column; flex-grow: 1;">
                <div class="course-card-tags" style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; flex-wrap: wrap;">
                    <span class="badge badge-blue" style="max-width: calc(100% - 75px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(course.category || 'Chung')}</span>
                    ${mandatoryBadge}
                </div>
                <div style="display: flex; flex-direction: column; gap: 4px;">
                    <h3 class="course-card-title" style="margin: 0; font-size: 16px; font-weight: 500; color: #1A202C; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; height: 44px;">${escapeHtml(course.title || 'Khóa học')}</h3>
                    <div class="course-desc" style="font-size: 13px; color: #6B7A8C; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 4px; height: 36px;">
                        ${escapeHtml(course.description || 'Chưa có mô tả chi tiết')}
                    </div>
                </div>
                
                <div class="course-stats" style="display: flex; flex-direction: column; gap: 6px; margin-top: 12px; font-size: 12px; color: #6B7A8C; font-weight: 500;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:14px;height:14px; flex-shrink:0;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Thời lượng: Đang cập nhật</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <svg stroke="currentColor" fill="none" viewBox="0 0 24 24" style="width:14px;height:14px; flex-shrink:0;"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
                        <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${fmtNumber(course.quizCount || 0)} Bài kiểm tra</span>
                    </div>
                </div>

                ${dueInfo.html ? `<div style="margin-top:12px">${dueInfo.html}</div>` : ''}
                
                <div class="course-card-progress" style="margin-top: auto; padding-top: 16px;">
                    <div style="font-size: 11px; font-weight: 500; color: #6B7A8C; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">Tiến độ hoàn thành</div>
                    ${progressBar(course.progress || 0)}
                </div>
            </div>
            <div class="course-card-actions" style="padding: 0 20px 20px 20px;">
                ${btnHtml}
            </div>
        </div>`;
}

async function openCourseDetail(courseId) {
    const data = await apiFetch(`/api/student/courses/${courseId}`);
    const dueInfo = renderDueDateInfo(data.dueDate, data.progress, data.isLocked);
    
    document.getElementById('courseModalTitle').textContent = data.title || 'Chi tiết khóa học';
    document.getElementById('courseModalSub').textContent = `Danh mục: ${data.category || 'Chung'}`;
    
    let dueDetailHtml = dueInfo.html ? `<div class="info-item"><div class="meta-line">Hạn hoàn thành</div><div><strong>${dueInfo.html}</strong></div></div>` : '';
    
    document.getElementById('courseDetailWrap').innerHTML = `
        <div class="info-item"><div class="meta-line">Mô tả</div><div><strong>${escapeHtml(data.description || 'Chưa có mô tả')}</strong></div></div>
        ${dueDetailHtml}
        <div class="info-item"><div class="meta-line">Số chương</div><div><strong>${fmtNumber(data.totalModules || 0)}</strong></div></div>
        <div class="info-item"><div class="meta-line">Số bài học</div><div><strong>${fmtNumber(data.totalLessons || 0)}</strong></div></div>
        <div class="info-item"><div class="meta-line">Số bài kiểm tra</div><div><strong>${fmtNumber(data.totalQuizzes || 0)}</strong></div></div>`;
    
    const container = document.getElementById('courseModalActionContainer');
    if (dueInfo.isLocked) {
        container.innerHTML = `<div style="display:flex; gap:12px; width:100%; justify-content:flex-end;">
            <button class="btn btn-secondary" style="opacity:0.6; cursor:not-allowed; padding:10px 24px;" disabled>Bị khóa</button>
            <button class="btn btn-danger" style="padding:10px 24px;" type="button" onclick="closeModal('courseDetailModal'); requestExtension(${data.courseId}, '${escapeHtml(data.title)}')">Xin mở lại</button>
        </div>`;
    } else {
        container.innerHTML = `<button class="btn btn-primary" type="button" id="courseModalAction" style="padding:10px 24px;"></button>`;
        const action = document.getElementById('courseModalAction');
        action.style.display = '';
        action.className = 'btn btn-primary';
        action.disabled = false;
        action.style.opacity = '';
        action.style.cursor = '';
        action.textContent = data.enrolled ? 'Vào học ngay' : 'Ghi danh khóa học';
        action.onclick = () => data.enrolled ? window.location.href = `/Student/Learn/${data.courseId}` : confirmEnroll(data.courseId, true);
    }
    openModal('courseDetailModal');
}

async function confirmEnroll(courseId, closeAfter) {
    await apiFetch('/api/student/enroll', { method: 'POST', body: JSON.stringify(courseId) });
    if (closeAfter) closeModal('courseDetailModal');
    showToast('Ghi danh khóa học thành công.');
    // Force reload because user enrolled in a new course
    _isCoursesInit = false;
    _isMyCoursesInit = false;
    await loadCourses();
    await loadMyCourses();
    if (typeof loadDashboard === 'function') await loadDashboard();
}