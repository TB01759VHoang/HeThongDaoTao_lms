const fs = require('fs');
let quizHtml = fs.readFileSync('Views/Student/Quiz.cshtml', 'utf8');

const targetStr = `if (!isAuto && !confirm('Xác nhận nộp bài? Bạn không thể chỉnh sửa sau khi nộp.')) return;`;
const replaceStr = `if (!isAuto) {
            const confirmResult = await Swal.fire({
                title: 'Xác nhận nộp bài?',
                text: "Bạn không thể chỉnh sửa sau khi nộp.",
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#3b82f6',
                cancelButtonColor: '#ef4444',
                confirmButtonText: 'Đồng ý nộp',
                cancelButtonText: 'Hủy'
            });
            if (!confirmResult.isConfirmed) return;
        }`;

if (quizHtml.includes(targetStr)) {
    quizHtml = quizHtml.replace(targetStr, replaceStr);
    fs.writeFileSync('Views/Student/Quiz.cshtml', quizHtml, 'utf8');
    console.log("Successfully replaced confirm dialog");
} else {
    console.error("Could not find the target confirm string");
}
