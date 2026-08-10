/* HR Builder - misc.js module */

// ============================================================
// HR DASHBOARD - ADVANCED COURSE BUILDER & DOCUMENT LIBRARY JS
// ============================================================

// Global variables are declared in hr-builder.js (loaded first)
// Do NOT re-declare them here with 'let' — causes SyntaxError.


// Helper functions
function hrLibraryEscape(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function hrFmtDate(dateString) {
    if (!dateString) return '--';
    try {
        let d;
        if (dateString instanceof Date) {
            d = dateString;
        } else {
            let clean = String(dateString);
            if (!clean.includes('T') && clean.match(/^\d{4}-\d{2}-\d{2}$/)) {
                clean += 'T00:00:00';
            }
            const cleanDateStr = (clean.includes('Z') || clean.match(/[+-]\d{2}:\d{2}$/)) ? clean : clean + '+07:00';
            d = new Date(cleanDateStr);
        }
        return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
    } catch (e) {
        return dateString;
    }
}

// Attach event listeners when JS is fully loaded
window.addEventListener('DOMContentLoaded', () => {
    const builderLvl = document.getElementById('builderLevelFilter');
    if (builderLvl) builderLvl.addEventListener('change', loadBuilderLibrary);
    
    const builderCode = document.getElementById('builderCourseCodeFilter');
    if (builderCode) builderCode.addEventListener('input', loadBuilderLibrary);
});

function safeEscape(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}