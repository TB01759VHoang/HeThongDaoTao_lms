import re

def extract_between(text, start_str, end_str):
    start = text.find(start_str)
    if start == -1: return None
    end = text.find(end_str, start)
    if end == -1: return None
    return text[start:end+len(end_str)]

def main():
    with open(r'D:\DATN\DAN08\hethongdaotaonoibo-lh1\hethongdaotaonoibo-lh1\hethongdaotaonoibo-lh1\hethongdaotaonoibo\Views\Student\Quiz.cshtml', 'r', encoding='utf-8') as f:
        old_quiz = f.read()
    
    with open(r'd:\DATN\DAN08\hethongdaotaonoibo\Views\Student\Quiz.cshtml', 'r', encoding='utf-8') as f:
        new_quiz = f.read()

    # 1. Extract Old Overlays HTML (from <!-- Setup proctoring overlay --> down to <div class="shell">)
    overlays_start = "<!-- Setup proctoring overlay -->"
    overlays_end = '<div class="shell">'
    old_overlays_html = extract_between(old_quiz, overlays_start, overlays_end)
    if old_overlays_html:
        old_overlays_html = old_overlays_html.replace('<div class="shell">', '') # Strip the end marker
    
    # 2. Extract Old Script
    script_start = "<script>"
    script_end = "</script>"
    old_script = extract_between(old_quiz, script_start, script_end)

    if not old_overlays_html or not old_script:
        print("Could not extract from old quiz")
        return

    # 3. Remove New Proctoring Overlay from new_quiz
    idx_ai_overlay = new_quiz.find('<!-- AI Proctoring Overlay -->')
    if idx_ai_overlay != -1:
        new_quiz = new_quiz[:idx_ai_overlay]

    # We insert old_overlays_html right after <body>
    idx_body = new_quiz.find('<body>')
    if idx_body != -1:
        new_quiz = new_quiz[:idx_body + 6] + '\n' + old_overlays_html + new_quiz[idx_body + 6:]
    
    # We replace the script
    idx_script = new_quiz.find('<script>')
    idx_script_end = new_quiz.rfind('</script>')
    if idx_script != -1 and idx_script_end != -1:
        new_quiz = new_quiz[:idx_script] + old_script + new_quiz[idx_script_end + 9:]

    with open(r'd:\DATN\DAN08\hethongdaotaonoibo\Views\Student\Quiz.cshtml', 'w', encoding='utf-8') as f:
        f.write(new_quiz)
    print("Successfully updated Quiz.cshtml")

if __name__ == '__main__':
    main()
