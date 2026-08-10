/* Student Dashboard - exams.js module */



        async function registerEvent(eventId) {
            await apiFetch(`/api/student/offline-events/${eventId}/register`, { method: 'POST' });
            showToast('Đăng ký lịch học offline thành công.');
            await loadOfflineEvents();
            await loadStudySchedule();
        }

        async function loadStudySchedule() {
            try {
                const [offlineEvents, upcomingQuizzes] = await Promise.all([
                    apiFetch('/api/student/offline-events'),
                    apiFetch('/api/student/upcoming-quizzes')
                ]);

                // Render Offline Events
                const offlineHtml = offlineEvents.length ? offlineEvents.map(ev => `
                    <div class="schedule-item">
                        <div style="text-align:center; padding:10px; background:#f1f5f9; border-radius:12px;">
                            <div class="schedule-day">${new Date(ev.startTime).toLocaleDateString('vi-VN', { weekday: 'short' })}</div>
                            <div style="font-size:20px; font-weight: 500; color:#1e293b;">${new Date(ev.startTime).getDate()}</div>
                            <div class="meta-line">Tháng ${new Date(ev.startTime).getMonth() + 1}</div>
                        </div>
                        <div style="flex:1">
                            <div style="display:flex; justify-content:space-between; align-items:start">
                                <div>
                                    <div style="font-size:16px; font-weight: 500; color:#0f172a">${escapeHtml(ev.courseTitle)}</div>
                                    <div class="meta-line">📍 ${escapeHtml(ev.location || 'Chưa xác định')}</div>
                                </div>
                                <div style="text-align:right">
                                    <div class="badge badge-blue">${escapeHtml(ev.shift || 'Toàn thời gian')}</div>
                                    <div style="font-size:12px; font-weight: 500; color:var(--primary); margin-top:4px;">${fmtTime(ev.startTime)} - ${fmtTime(ev.endTime)}</div>
                                </div>
                            </div>
                            <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center">
                                <div style="font-size:12px; color:var(--text-secondary)">👤 Phụ trách: <strong>${escapeHtml(ev.instructor || 'Giảng viên')}</strong></div>
                                ${ev.isRegistered ? 
                                    (ev.attendanceStatus === 'Present' ? 
                                        `<span class="badge badge-success">✅ Đã điểm danh</span>` :
                                        (isAttendanceTime(ev) ? 
                                            `<button class="btn btn-primary btn-sm" onclick="studentCheckIn(${ev.eventId})">📍 Điểm danh ngay</button>` : 
                                            `<span class="badge badge-info">Đã đăng ký</span>`)) 
                                    : `<button class="btn btn-soft btn-sm" onclick="registerEvent(${ev.eventId})">📝 Đăng ký tham gia</button>`}
                            </div>
                        </div>
                    </div>`).join('') : renderEmpty('Chưa có lịch học offline nào.');
                document.getElementById('offlineScheduleList').innerHTML = offlineHtml;

                // Render Quiz Schedule
                const quizHtml = upcomingQuizzes.length ? upcomingQuizzes.map(q => `
                    <div class="schedule-item" style="border-left: 4px solid #f59e0b;">
                        <div style="text-align:center; padding:10px; background:#fff7ed; border-radius:12px;">
                            <div class="schedule-day" style="color:#f59e0b">${new Date(q.startTime).toLocaleDateString('vi-VN', { weekday: 'short' })}</div>
                            <div style="font-size:20px; font-weight: 500; color:#7c2d12;">${new Date(q.startTime).getDate()}</div>
                        </div>
                        <div style="flex:1">
                            <div style="font-size:16px; font-weight: 500; color:#0f172a">${escapeHtml(q.title)}</div>
                            <div class="meta-line">📚 Khóa học: ${escapeHtml(q.courseTitle)}</div>
                            <div class="meta-line">⏰ Thời gian làm bài: ${q.durationMinutes} phút</div>
                            <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center">
                                <div style="font-size:12px; font-weight: 500; color:#d97706;">Sẽ mở lúc: ${fmtDateTime(q.startTime)}</div>
                                ${q.courseId > 0 ? 
                                    `<a class="btn btn-primary btn-sm" href="/Student/Learn/${q.courseId}">Vào chuẩn bị</a>` :
                                    `<a class="btn btn-warning btn-sm" href="/Student/Quiz/0/${q.examId}">Làm bài ngay</a>`}
                            </div>
                        </div>
                    </div>`).join('') : renderEmpty('Chưa có lịch thi nào sắp tới.');
                document.getElementById('quizScheduleList').innerHTML = quizHtml;

                // Dashboard summary
                const itemsList = [...offlineEvents.slice(0, 2), ...upcomingQuizzes.slice(0, 2)]
                    .sort((a,b) => new Date(a.startTime) - new Date(b.startTime));

                const dashHtml = itemsList.length > 0
                    ? itemsList.map(item => {
                        const displayTitle = (item.title || item.courseTitle || '').trim();
                        const timeStr = item.startTime ? fmtDateTime(item.startTime) : '';
                        if (!displayTitle && !timeStr) return '';
                        return `<div style="margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid #f1f5f9;">
                            <div style="font-weight: 500; font-size:14px; color:#111827;">${escapeHtml(displayTitle || 'Lịch học')}</div>
                            ${timeStr ? `<div style="font-size:12px; color:#475467; margin-top:3px;">${escapeHtml(timeStr)}</div>` : ''}
                        </div>`;
                    }).filter(Boolean).join('')
                    : `<div style="color: #6B7280; font-size: 13.5px; padding: 12px 0;">Chưa có lịch học sắp tới</div>`;

                document.getElementById('dashboardSchedule').innerHTML = dashHtml || `<div style="color: #6B7280; font-size: 13.5px; padding: 12px 0;">Chưa có lịch học sắp tới</div>`;

                // Populate scheduleItems for calendar
                state.scheduleItems = [
                    ...offlineEvents.map(ev => ({
                        date: ev.startTime,
                        title: `Lịch học: ${ev.courseTitle}`
                    })),
                    ...upcomingQuizzes.map(q => ({
                        date: q.startTime,
                        title: `Bài kiểm tra: ${q.title}`
                    }))
                ];
                renderStudyScheduleCalendar();

            } catch (e) { console.error(e); }
        }
        function isAttendanceTime(ev) {
            if (!ev.attendanceStartTime || !ev.attendanceEndTime) return false;
            const now = new Date();
            return now >= new Date(ev.attendanceStartTime) && now <= new Date(ev.attendanceEndTime);
        }

        async function studentCheckIn(eventId) {
            try {
                await apiFetch(`/api/student/checkin/${eventId}`, { method: 'POST' });
                showToast('Điểm danh thành công!', 'success');
                loadStudySchedule();
            } catch (e) {
                showToast(e.message, 'error');
            }
        }

        function fmtTime(dateStr) {
            if (!dateStr) return '--:--';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return '--:--';
            return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }

        function renderStudyScheduleCalendar() {
            const weekdaysEl = document.getElementById('studyScheduleWeekdays');
            if (!weekdaysEl) return;
            const weekdays = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'];
            weekdaysEl.innerHTML = weekdays.map(day => `<div class="calendar-head">${day}</div>`).join('');

            const current = new Date(state.scheduleMonth.getFullYear(), state.scheduleMonth.getMonth(), 1);
            const start = new Date(current);
            start.setDate(1 - start.getDay());
            const title = current.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
            document.getElementById('studyScheduleTitle').textContent = title.charAt(0).toUpperCase() + title.slice(1);

            const getLocalYMD = (d) => {
                const pad = n => String(n).padStart(2, '0');
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            };
            const todayKey = getLocalYMD(new Date());
            const itemsByDate = state.scheduleItems.reduce((acc, item) => {
                const key = getLocalYMD(new Date(item.date));
                if (!acc[key]) acc[key] = [];
                acc[key].push(item);
                return acc;
            }, {});

            const cells = [];
            for (let i = 0; i < 42; i++) {
                const cellDate = new Date(start);
                cellDate.setDate(start.getDate() + i);
                const key = getLocalYMD(cellDate);
                const events = itemsByDate[key] || [];
                const isCurrentMonth = cellDate.getMonth() === current.getMonth();
                const isToday = key === todayKey;
                const eventHtml = events.slice(0, 2).map(item => `<div class="calendar-event ${/Bài kiểm tra/i.test(item.title) ? 'exam' : ''}">${escapeHtml(item.title)}</div>`).join('')
                    + (events.length > 2 ? `<div class="calendar-event more">+${events.length - 2} sự kiện</div>` : '');
                cells.push(`
                    <div class="calendar-cell ${isCurrentMonth ? '' : 'muted'} ${isToday ? 'today' : ''}">
                        <div class="calendar-day-number">${cellDate.getDate()}</div>
                        ${eventHtml}
                    </div>
                `);
            }
            document.getElementById('studyScheduleCalendar').innerHTML = cells.join('');
        }

        function moveScheduleMonth(offset) {
            state.scheduleMonth = new Date(state.scheduleMonth.getFullYear(), state.scheduleMonth.getMonth() + offset, 1);
            renderStudyScheduleCalendar();
        }


        function jumpScheduleToday() {
            state.scheduleMonth = new Date();
            renderStudyScheduleCalendar();
        }

        async function loadExamHistory() {
            state.examHistory = await apiFetch('/api/student/exam-history');
            document.getElementById('examHistoryBody').innerHTML = state.examHistory.length ? state.examHistory.map(x => {
                let displayScore = x.score;
                if (typeof x.maxScore === 'number' && x.maxScore > 0) {
                    displayScore = Math.round((x.score / x.maxScore) * 100);
                }
                return `
                <tr>
                    <td><strong>${escapeHtml(x.examTitle || '--')}</strong></td>
                    <td>${escapeHtml(x.courseTitle || '--')}</td>
                    <td><span style="font-weight: 500; color:${x.isPassed ? 'var(--success)' : 'var(--brand)'}">${displayScore}%</span></td>
                    <td>${x.isPassed ? '<span class="badge badge-success">Đạt</span>' : '<span class="badge badge-warning">Chưa đạt</span>'}</td>
                    <td>${fmtDateTime(x.startTime)}</td>
                    <td><button class="btn btn-soft btn-sm" onclick="reviewQuiz(${x.userExamId})">Xem lại</button></td>
                </tr>`;
            }).join('') : '<tr><td colspan="6" style="text-align:center;color:#ef4444;padding:24px">Chưa có dữ liệu lịch sử thi.</td></tr>';
        }

        async function reviewQuiz(userExamId) {
            try {
                const content = document.getElementById('reviewContent');
                content.innerHTML = '<div style="text-align:center; padding: 60px;"><span class="spinner-small"></span> Đang tải dữ liệu bài thi...</div>';
                openModal('reviewModal');

                const data = await apiFetch(`/api/student/quiz-results/${userExamId}`);
                document.getElementById('reviewTitle').textContent = data.examTitle || 'Xem lại bài thi';
                const passBadge = data.isPassed ? '<span class="badge badge-success">ĐẠT</span>' : '<span class="badge badge-danger">KHÔNG ĐẠT</span>';
                document.getElementById('reviewSub').innerHTML = `Kết quả: <strong style="color:#fff">${data.score}%</strong> - ${passBadge}`;
                
                if (!data.questions || data.questions.length === 0) {
                    content.innerHTML = `
                        <div style="text-align:center; padding: 80px;">
                            <div style="font-size: 64px; margin-bottom: 24px;">📭</div>
                            <div style="font-size: 20px; font-weight: 500; color: var(--ink)">Không tìm thấy dữ liệu câu hỏi</div>
                            <div style="color: var(--muted); margin-top: 12px;">Bài thi này có thể đã bị thay đổi cấu trúc hoặc câu hỏi đã bị gỡ bỏ sau khi thi.</div>
                        </div>`;
                    return;
                }

                const html = data.questions.map((q, idx) => {
                    const isCorrect = q.isCorrect;
                    let optionsHtml = '';

                    if (q.questionType === 'Essay') {
                        const studentText = q.selectedTextResponse || '(Không trả lời)';
                        optionsHtml = `
                            <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
                                <div style="padding: 16px 20px; border-radius: 14px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;">
                                    <div style="font-size: 11px; font-weight: 500; color: #64748b; margin-bottom: 4px; text-transform: uppercase;">Bài làm tự luận:</div>
                                    <div style="font-size: 15px; line-height: 1.6; white-space: pre-wrap; font-weight: 500;">${escapeHtml(studentText)}</div>
                                </div>
                                <div style="font-size: 12px; color: #64748b; font-style: italic;">
                                    ℹ️ Câu trả lời tự luận được ghi nhận và đánh giá hoàn thành.
                                </div>
                            </div>`;
                    } else if (q.questionType === 'FillInTheBlank') {
                        const correctText = q.correctOptionText || '';
                        const studentText = q.selectedTextResponse || '(Không trả lời)';
                        const labelBorder = isCorrect ? '2px solid #22c55e' : '2px solid #ef4444';
                        const labelBg = isCorrect ? '#f0fdf4' : '#fef2f2';
                        const labelColor = isCorrect ? '#16a34a' : '#b91c1c';
                        
                        optionsHtml = `
                            <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
                                <div style="padding: 16px 20px; border-radius: 14px; border: ${labelBorder}; background: ${labelBg}; color: ${labelColor};">
                                    <div style="font-size: 11px; font-weight: 500; opacity: 0.8; margin-bottom: 4px; text-transform: uppercase;">Câu trả lời của bạn:</div>
                                    <div style="font-size: 15px; font-weight: 500;">${escapeHtml(studentText)}</div>
                                </div>
                                <div style="padding: 16px 20px; border-radius: 14px; border: 1px solid #22c55e; background: #fff; color: #16a34a;">
                                    <div style="font-size: 11px; font-weight: 500; opacity: 0.8; margin-bottom: 4px; text-transform: uppercase;">Đáp án chấp nhận:</div>
                                    <div style="font-size: 15px; font-weight: 500;">${escapeHtml(correctText)}</div>
                                </div>
                            </div>`;
                    } else {
                        optionsHtml = `
                            <div style="display: grid; gap: 12px; margin-top: 16px;">
                                ${q.options.map(o => {
                                    let border = "1px solid var(--border)";
                                    let bg = "#fff";
                                    let icon = "⚪";
                                    let color = "var(--ink)";
                                    let tag = "";

                                    if (o.isSelected && o.isCorrect) {
                                        border = "2px solid #22c55e"; bg = "#f0fdf4"; icon = "✅"; color = "#16a34a"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">BẠN ĐÃ CHỌN ĐÚNG</span>';
                                    } else if (o.isSelected && !o.isCorrect) {
                                        border = "2px solid #ef4444"; bg = "#fef2f2"; icon = "❌"; color = "#b91c1c"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">LỰA CHỌN CỦA BẠN</span>';
                                    } else if (!o.isSelected && o.isCorrect) {
                                        border = "2px solid #22c55e"; bg = "#fff"; icon = "⭐"; color = "#16a34a"; tag = '<span style="font-size: 11px; font-weight: 500; margin-left: auto;">ĐÁP ÁN ĐÚNG</span>';
                                    }

                                    return `
                                        <div style="display: flex; align-items: center; gap: 14px; padding: 16px 20px; border-radius: 14px; transition: all 0.2s; border: ${border}; background: ${bg}; color: ${color};">
                                            <span style="font-size: 18px;">${icon}</span>
                                            <span style="font-size: 15px; font-weight: 500;">${escapeHtml(o.optionText)}</span>
                                            ${tag}
                                        </div>`;
                                }).join('')}
                            </div>`;
                    }

                    const typeLabel = q.questionType === 'MultipleChoice' ? 'Trắc nghiệm' : q.questionType === 'Essay' ? 'Tự luận' : 'Điền từ';
                    const typeBadge = q.questionType === 'MultipleChoice' ? 'badge-blue' : q.questionType === 'Essay' ? 'badge-purple' : 'badge-yellow';

                    return `
                        <div class="glass-card" style="padding: 28px; border-left: 6px solid ${isCorrect ? '#22c55e' : '#ef4444'}; background: #fff;  margin-bottom: 20px; border-radius: 16px;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
                                <div style="flex: 1;">
                                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                                        <div style="font-size: 13px; font-weight: 500; color: var(--brand); text-transform: uppercase;">CÂU HỎI ${idx + 1}</div>
                                        <span class="badge ${typeBadge}" style="font-size: 10px; padding: 2px 6px;">${typeLabel}</span>
                                    </div>
                                    <h3 style="font-size: 18px; font-weight: 500; color: var(--ink); line-height: 1.5; margin: 0;">${escapeHtml(q.questionText)}</h3>
                                </div>
                                <div style="padding: 8px 16px; border-radius: 12px; font-weight: 500; font-size: 12px; border: 1px solid ${isCorrect ? '#22c55e' : '#ef4444'}; color: ${isCorrect ? '#16a34a' : '#dc2626'}; background: ${isCorrect ? '#f0fdf4' : '#fef2f2'}; flex-shrink: 0; margin-left: 16px;">
                                    ${isCorrect ? 'CHÍNH XÁC ✓' : 'CHƯA ĐÚNG ✗'}
                                </div>
                            </div>
                            ${optionsHtml}
                        </div>`;
                }).join('');
                
                content.innerHTML = html;
            } catch (e) {
                showToast('Không thể tải chi tiết bài thi: ' + e.message, 'error');
                closeModal('reviewModal');
            }
        }

        async function loadCertificates() {
            const data = await apiFetch('/api/student/certificates');
            document.getElementById('certificatesList').innerHTML = data.length ? data.map(c => `
                <div class="course-card">
                    <h3>${escapeHtml(c.courseName || 'Chứng chỉ')}</h3>
                    <div class="meta-line">Mã chứng chỉ: ${escapeHtml(c.certCode || '--')}</div>
                    <div class="meta-line">Ngày cấp: ${fmtDate(c.issueDate)}</div>
                </div>`).join('') : renderEmpty('Bạn chưa có chứng chỉ nào.');
        }
