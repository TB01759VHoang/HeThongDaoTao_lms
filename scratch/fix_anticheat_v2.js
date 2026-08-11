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

// FIX 1: Thêm isSubmitDialogOpen check vào fullscreenchange event
// Đây là vấn đề CHÍNH - khi SweetAlert mở nó thoát fullscreen, kích hoạt vi phạm
html = replaceOnce(html,
    `document.addEventListener('fullscreenchange', () => {\r\n            if (!document.fullscreenElement) {\r\n                const overlay = document.getElementById('fullscreenLockOverlay');\r\n                if (overlay) overlay.style.display = 'flex';\r\n                triggerCheatingViolation('ExitFullscreen', 'Học viên đã thoát khỏi chế độ toàn màn hình!');\r\n            }\r\n        });`,
    `document.addEventListener('fullscreenchange', () => {\r\n            if (!document.fullscreenElement) {\r\n                if (isSubmitDialogOpen) return; // Bỏ qua khi đang mở hộp thoại nộp bài\r\n                const overlay = document.getElementById('fullscreenLockOverlay');\r\n                if (overlay) overlay.style.display = 'flex';\r\n                triggerCheatingViolation('ExitFullscreen', 'Học viên đã thoát khỏi chế độ toàn màn hình!');\r\n            }\r\n        });`,
    'Block fullscreenchange khi dialog open'
);

// FIX 2: Thay native alert() bằng Swal để không bị thoát fullscreen khi cảnh báo hiện lên
// alert() gốc buộc thoát fullscreen → kích hoạt fullscreenchange → vi phạm tiếp theo
html = replaceOnce(html,
    `        } else {\r\n            alert('⚠️ CẢNH BÁO VI PHẠM (Lần ' + violationCount + '/3):\\n' + reason + '\\n\\nLưu ý: Nếu vi phạm quá 3 lần, bài thi sẽ bị chấm 0 điểm và kết thúc ngay lập tức!');\r\n        }`,
    `        } else {\r\n            // Dùng SweetAlert thay vì alert() gốc để tránh thoát fullscreen\r\n            isSubmitDialogOpen = true; // Tạm dừng anti-cheat khi dialog cảnh báo đang mở\r\n            Swal.fire({\r\n                icon: 'warning',\r\n                title: '⚠️ CẢNH BÁO VI PHẠM (Lần ' + violationCount + '/3)',\r\n                html: '<b>' + reason + '</b><br><br><span style=\"color:#ef4444\">Lưu ý: Nếu vi phạm quá 3 lần, bài thi sẽ bị chấm 0 điểm và kết thúc ngay lập tức!</span>',\r\n                confirmButtonText: 'Tôi hiểu, tiếp tục làm bài',\r\n                confirmButtonColor: '#3b82f6',\r\n                allowOutsideClick: false,\r\n                allowEscapeKey: false,\r\n            }).then(() => {\r\n                isSubmitDialogOpen = false; // Bật lại anti-cheat sau khi đóng cảnh báo\r\n                // Reset debounce để anti-cheat hoạt động bình thường sau khi đóng dialog\r\n                lastViolationTime = Date.now();\r\n            });\r\n        }`,
    'Thay alert() bằng Swal trong triggerCheatingViolation'
);

// FIX 3: Tăng debounce time lên 5 giây để tránh double-trigger
html = replaceOnce(html,
    `if (now - lastViolationTime < 3000) {`,
    `if (now - lastViolationTime < 5000) {`,
    'Tăng debounce 3s → 5s'
);

fs.writeFileSync('Views/Student/Quiz.cshtml', html, 'utf8');
console.log(`\nDone! ${count}/3 fixes applied.`);
