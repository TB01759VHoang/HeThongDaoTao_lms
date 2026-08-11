const fs = require('fs');

function extractBetween(text, startStr, endStr) {
    const start = text.indexOf(startStr);
    if (start === -1) return null;
    const end = text.indexOf(endStr, start);
    if (end === -1) return null;
    return text.substring(start, end + endStr.length);
}

function main() {
    const oldQuiz = fs.readFileSync('D:\\DATN\\DAN08\\hethongdaotaonoibo-lh1\\hethongdaotaonoibo-lh1\\hethongdaotaonoibo-lh1\\hethongdaotaonoibo\\Views\\Student\\Quiz.cshtml', 'utf8');
    let newQuiz = fs.readFileSync('d:\\DATN\\DAN08\\hethongdaotaonoibo\\Views\\Student\\Quiz.cshtml', 'utf8');

    const overlaysStart = "<!-- Setup proctoring overlay -->";
    const overlaysEnd = '<div class="shell">';
    let oldOverlaysHtml = extractBetween(oldQuiz, overlaysStart, overlaysEnd);
    if (oldOverlaysHtml) {
        oldOverlaysHtml = oldOverlaysHtml.replace('<div class="shell">', '');
    }
    
    const scriptStart = "<script>";
    const scriptEnd = "</script>";
    const oldScript = extractBetween(oldQuiz, scriptStart, scriptEnd);

    if (!oldOverlaysHtml || !oldScript) {
        console.error("Could not extract from old quiz");
        return;
    }

    const idxAiOverlay = newQuiz.indexOf('<!-- AI Proctoring Overlay -->');
    if (idxAiOverlay !== -1) {
        newQuiz = newQuiz.substring(0, idxAiOverlay);
    }

    const idxBody = newQuiz.indexOf('<body>');
    if (idxBody !== -1) {
        newQuiz = newQuiz.substring(0, idxBody + 6) + '\n' + oldOverlaysHtml + newQuiz.substring(idxBody + 6);
    }
    
    const idxScript = newQuiz.indexOf('<script>');
    const idxScriptEnd = newQuiz.lastIndexOf('</script>');
    if (idxScript !== -1 && idxScriptEnd !== -1) {
        newQuiz = newQuiz.substring(0, idxScript) + oldScript + newQuiz.substring(idxScriptEnd + 9);
    }

    fs.writeFileSync('d:\\DATN\\DAN08\\hethongdaotaonoibo\\Views\\Student\\Quiz.cshtml', newQuiz, 'utf8');
    console.log("Successfully updated Quiz.cshtml");
}

main();
