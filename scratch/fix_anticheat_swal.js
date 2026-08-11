const fs = require('fs');
let html = fs.readFileSync('Views/Student/Quiz.cshtml', 'utf8');

// 1. Thêm biến isSubmitDialogOpen vào khối khai báo biến
const varTarget = `let violationCount = 0;\r\n      let lastViolationTime = 0;`;
const varReplace = `let violationCount = 0;\r\n      let lastViolationTime = 0;\r\n      let isSubmitDialogOpen = false; // Tạm dừng anti-cheat khi hộp thoại nộp bài đang mở`;

// 2. Thêm kiểm tra isSubmitDialogOpen vào event blur
const blurTarget = `window.addEventListener('blur', () => {\r\n            triggerCheatingViolation('WindowBlur', 'Học viên rời khỏi tiêu điểm màn hình thi!');\r\n        });`;
const blurReplace = `window.addEventListener('blur', () => {\r\n            if (isSubmitDialogOpen) return; // Bỏ qua khi đang mở hộp thoại nộp bài\r\n            triggerCheatingViolation('WindowBlur', 'Học viên rời khỏi tiêu điểm màn hình thi!');\r\n        });`;

// 3. Thêm kiểm tra isSubmitDialogOpen vào event visibilitychange
const visTarget = `document.addEventListener('visibilitychange', () => {\r\n            if (document.visibilityState === 'hidden') {\r\n                triggerCheatingViolation('TabSwitch', 'Học viên chuyển tab hoặc ẩn cửa sổ làm bài!');\r\n            }\r\n        });`;
const visReplace = `document.addEventListener('visibilitychange', () => {\r\n            if (isSubmitDialogOpen) return; // Bỏ qua khi đang mở hộp thoại nộp bài\r\n            if (document.visibilityState === 'hidden') {\r\n                triggerCheatingViolation('TabSwitch', 'Học viên chuyển tab hoặc ẩn cửa sổ làm bài!');\r\n            }\r\n        });`;

// 4. Cập nhật submitQuiz để set isSubmitDialogOpen = true trước khi mở Swal
const swalTarget = `const confirmResult = await Swal.fire({`;
const swalReplace = `isSubmitDialogOpen = true; // Tắt anti-cheat khi hộp thoại đang mở\r\n            const confirmResult = await Swal.fire({`;

// 5. Sau khi Swal đóng, bật lại anti-cheat
const swalAfterTarget = `if (!confirmResult.isConfirmed) return;`;
const swalAfterReplace = `isSubmitDialogOpen = false; // Bật lại anti-cheat\r\n            if (!confirmResult.isConfirmed) return;`;

let count = 0;
function replaceOnce(src, from, to, label) {
    if (src.includes(from)) {
        count++;
        console.log(`✓ [${label}] replaced`);
        return src.replace(from, to);
    } else {
        console.error(`✗ [${label}] NOT FOUND`);
        return src;
    }
}

html = replaceOnce(html, varTarget, varReplace, 'Add isSubmitDialogOpen var');
html = replaceOnce(html, blurTarget, blurReplace, 'Patch blur event');
html = replaceOnce(html, visTarget, visReplace, 'Patch visibilitychange event');
html = replaceOnce(html, swalTarget, swalReplace, 'Set isSubmitDialogOpen before Swal');
html = replaceOnce(html, swalAfterTarget, swalAfterReplace, 'Reset isSubmitDialogOpen after Swal');

fs.writeFileSync('Views/Student/Quiz.cshtml', html, 'utf8');
console.log(`\nDone! ${count}/5 replacements applied.`);
