// ============================================================
// Navigation Logic cho Student Portal
// ============================================================

async function initStudentDashboard() {
    const todayLabel = document.getElementById('todayLabel');
    if (todayLabel) {
        todayLabel.textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    }
    
    const validPages = Array.from(document.querySelectorAll('.nav-link[data-page]')).map(l => l.dataset.page);

    document.querySelectorAll('.nav-link[data-page]').forEach(link => {
        link.addEventListener('click', async (e) => {
            e.preventDefault();
            const pageId = link.dataset.page;
            
            if (location.hash !== '#' + pageId) {
                history.pushState(null, '', '#' + pageId);
            }
            
            // Cuộn lên đầu trang khi chuyển mục
            const mainContainer = document.querySelector('.student-main');
            if (mainContainer) mainContainer.scrollTop = 0;
            window.scrollTo({ top: 0, behavior: 'instant' });

            if (typeof setActivePage === 'function') setActivePage(pageId);
            if (typeof setHeader === 'function') setHeader(pageId);
            await loadPage(pageId);
        });
    });

    window.addEventListener('hashchange', async () => {
        let hashPage = location.hash.replace('#', '');
        if (!hashPage || !validPages.includes(hashPage)) hashPage = 'dashboard';
        if (typeof setActivePage === 'function') setActivePage(hashPage);
        if (typeof setHeader === 'function') setHeader(hashPage);
        await loadPage(hashPage);
    });

    if (typeof loadProfileSummary === 'function') await loadProfileSummary();
    if (typeof loadNotifications === 'function') await loadNotifications(true);
    
    let initialPage = location.hash.replace('#', '');
    if (!initialPage || !validPages.includes(initialPage)) initialPage = 'dashboard';
    
    if (typeof setActivePage === 'function') setActivePage(initialPage);
    if (typeof setHeader === 'function') setHeader(initialPage);
    await loadPage(initialPage);
    
    // Fallbacks if current page is not dashboard/schedule but we still want them loaded initially?
    // Based on original logic:
    if (initialPage !== 'dashboard' && typeof loadDashboard === 'function') loadDashboard();
    if (initialPage !== 'study-schedule' && typeof loadStudySchedule === 'function') loadStudySchedule();
}

async function loadPage(pageId) {
    if (pageId === 'courses') {
        if (typeof initCourses === 'function') return initCourses();
        return;
    }
    if (pageId === 'my-courses') {
        if (typeof initMyCourses === 'function') return initMyCourses();
        return;
    }
    if (pageId === 'learning-paths' && typeof loadLearningPaths === 'function') return loadLearningPaths();
    if (pageId === 'offline-events' && typeof loadOfflineEvents === 'function') return loadOfflineEvents();
    if (pageId === 'study-schedule' && typeof loadStudySchedule === 'function') return loadStudySchedule();
    if (pageId === 'exam-history' && typeof loadExamHistory === 'function') return loadExamHistory();
    if (pageId === 'certificates' && typeof loadCertificates === 'function') return loadCertificates();
    if (pageId === 'notifications' && typeof loadNotifications === 'function') return loadNotifications();
    if (pageId === 'profile' && typeof loadProfile === 'function') return loadProfile();
    
    if (typeof loadDashboard === 'function') return loadDashboard();
}


document.addEventListener('DOMContentLoaded', () => {
    if (typeof initializeTheme === 'function') initializeTheme();
    if (typeof initializeShell === 'function') initializeShell();
    if (typeof initStudentDashboard === 'function') initStudentDashboard();
});
