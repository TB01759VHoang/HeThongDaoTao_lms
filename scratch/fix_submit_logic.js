const fs = require('fs');
let html = fs.readFileSync('Views/Student/Quiz.cshtml', 'utf8');

let count = 0;
function replaceOnce(src, from, to, label) {
    if (src.includes(from)) {
        count++;
        console.log(`✓ [${label}]`);
        return src.replace(from, to);
    } else {
        console.error(`✗ [${label}] NOT FOUND`);
        return src;
    }
}

// FIX 1: Trong submitQuiz, set isSubmitDialogOpen = true TRƯỚC khi exitFullscreen()
// Sau khi Swal xác nhận (isConfirmed), đặt lại flag để block fullscreenchange khi exitFullscreen
html = replaceOnce(html,
    `            isSubmitDialogOpen = false; // Bật lại anti-cheat\r\n            if (!confirmResult.isConfirmed) return;`,
    `            if (!confirmResult.isConfirmed) {\r\n                isSubmitDialogOpen = false; // Bật lại anti-cheat chỉ khi hủy\r\n                return;\r\n            }\r\n            // Không reset isSubmitDialogOpen khi đồng ý nộp - giữ = true để block anti-cheat suốt quá trình nộp`,
    'Giữ isSubmitDialogOpen=true khi xác nhận nộp'
);

// FIX 2: Reset isSubmitDialogOpen = false sau khi nộp bài thành công (trước redirect)
html = replaceOnce(html,
    `            showToast(isAuto ? 'Hết giờ! Hệ thống đã tự động nộp bài.' : 'Nộp bài thành công!', 'success');\r\n            setTimeout(() => {\r\n                window.location.href = \`/Student/QuizResult/\${res.userExamId}\`;\r\n            }, 1000);`,
    `            isSubmitDialogOpen = true; // Giữ block anti-cheat trong suốt quá trình cleanup\r\n            showToast(isAuto ? 'Hết giờ! Hệ thống đã tự động nộp bài.' : 'Nộp bài thành công!', 'success');\r\n            setTimeout(() => {\r\n                window.location.href = \`/Student/QuizResult/\${res.userExamId}\`;\r\n            }, 1000);`,
    'Block anti-cheat trước khi redirect'
);

// FIX 3: Trong auto-submit khi hết giờ (isAuto=true), đảm bảo block anti-cheat 
// Khi hết giờ hệ thống tự nộp, cũng cần block fullscreenchange
html = replaceOnce(html,
    `        if (!isAuto) {\n            isSubmitDialogOpen = true; // Tắt anti-cheat khi hộp thoại đang mở`,
    `        isSubmitDialogOpen = true; // Block anti-cheat trong suốt quá trình nộp bài\r\n        if (!isAuto) {`,
    'Block anti-cheat sớm hơn (kể cả khi isAuto=true)'
);

fs.writeFileSync('Views/Student/Quiz.cshtml', html, 'utf8');
console.log(`\nDone! ${count}/3 fixes applied.`);
