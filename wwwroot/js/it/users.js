/* IT Dashboard - users.js module */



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
                <div class="stat-card blue">
                    <div class="stat-icon blue">👥</div>
                    <div class="stat-value">${fmtNumber(stats.totalUsers || 0)}</div>
                    <div class="stat-label">Người dùng</div>
                </div>
                <div class="stat-card green">
                    <div class="stat-icon green">🏢</div>
                    <div class="stat-value">${fmtNumber(stats.totalDepartments || 0)}</div>
                    <div class="stat-label">Phòng ban</div>
                </div>
                <div class="stat-card purple">
                    <div class="stat-icon purple">☁️</div>
                    <div class="stat-value">${fmtNumber(stats.activeUsers || 0)}</div>
                    <div class="stat-label">Hoạt động</div>
                </div>
                <div class="stat-card orange" style="--card-accent:#f59e0b">
                    <div class="stat-icon" style="background:rgba(245,158,11,.12);color:#d97706">🕒</div>
                    <div class="stat-value">${fmtNumber(activeStats.recentlyActive || 0)}</div>
                    <div class="stat-label">Online 30 ngày</div>
                </div>
            `;
        }

        if (stats.userRoleDist && window.Chart) {
            const ctx = document.getElementById('userChart')?.getContext('2d');
            if (ctx) {
                if (userChart) userChart.destroy();
                userChart = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: Object.keys(stats.userRoleDist),
                        datasets: [{ data: Object.values(stats.userRoleDist), backgroundColor: ['#3b82f6', '#10b981', '#6366f1'] }]
                    },
                    options: { plugins: { legend: { position: 'right' } }, responsive: true, maintainAspectRatio: false }
                });
            }
        }

        const auditData = await apiFetch('/api/it/auditlogs?pageSize=7').catch(e => ({ logs: [] }));
        if (logs) {
            logs.innerHTML = (auditData.logs || []).map(l => `
                <div class="log-item">
                    <div style="font-weight:600">${l.userName}</div>
                    <div style="font-size:12px;color:#64748b">${l.actionType} - ${fmtDateTime(l.createdAt)}</div>
                    <div style="font-size:11px;color:#94a3b8">${l.description || ''}</div>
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
                <td><strong>${u.fullName}</strong><div style="font-size:11px;color:var(--color-text-muted)">@${u.username}</div></td>
                <td><code>${u.employeeCode || '—'}</code></td>
                <td><span class="badge badge-purple">${u.department || 'N/A'}</span></td>
                <td><span class="badge ${u.status === 'Active' ? 'badge-green' : 'badge-gray'}">${u.status === 'Active' ? 'Hoạt động' : 'Vô hiệu'}</span></td>
                <td>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="openEditModal(${u.userId})" title="Sửa"><i class="ph ph-pencil-simple"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="openUserRoleModal(${u.userId})" title="Phân quyền"><i class="ph ph-key"></i></button>
                    <button class="btn btn-icon" style="background: transparent; border: 1px solid var(--border-color); color: var(--color-text-secondary); padding: 6px 8px; border-radius: 6px;" onclick="deleteUser(${u.userId}, '${u.username}')" title="Khóa/Xóa"><i class="ph ph-trash"></i></button>
                </td>
            </tr>
        `).join('');
        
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

        renderUsersPagination(data.total, page, 15);
        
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
    if (typeof Swal !== 'undefined') {
        const result = await Swal.fire({
            title: 'Khóa tài khoản?',
            text: `Bạn có chắc muốn vô hiệu hóa tài khoản: ${username}?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Khóa tài khoản',
            cancelButtonText: 'Hủy'
        });
        if (!result.isConfirmed) return;
    } else {
        if(!confirm(`Bạn có chắc muốn vô hiệu hóa (xóa) tài khoản: ${username}?`)) return;
    }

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
    if (checkbox.checked) selectedUserIds.add(id);
    else selectedUserIds.delete(id);
    
    // Update "Select All" checkbox state
    const selectAllCb = document.getElementById('selectAllUsers');
    const tableCbs = document.querySelectorAll('#usersTable input[type="checkbox"]');
    if (selectAllCb) {
        selectAllCb.checked = tableCbs.length > 0 && Array.from(tableCbs).every(c => c.checked);
    }
}
