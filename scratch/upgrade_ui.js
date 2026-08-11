const fs = require('fs');

function main() {
    let quizHtml = fs.readFileSync('d:\\DATN\\DAN08\\hethongdaotaonoibo\\Views\\Student\\Quiz.cshtml', 'utf8');

    const startMarker = '<div id="proctorSetupOverlay"';
    const endMarker = '<!-- Floating webcam preview -->';
    
    const startIndex = quizHtml.indexOf(startMarker);
    const endIndex = quizHtml.indexOf(endMarker);
    
    if (startIndex === -1 || endIndex === -1) {
        console.error("Could not find markers for proctorSetupOverlay");
        return;
    }

    const newHtml = `<div id="proctorSetupOverlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background: linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,41,59,0.98)); backdrop-filter: blur(20px); z-index:99999; display:flex; align-items:center; justify-content:center; padding:20px; color:#fff;">
    <div style="position:absolute; top: -100px; left: 50%; transform: translateX(-50%); width: 400px; height: 400px; background: radial-gradient(circle, rgba(59, 130, 246, 0.4) 0%, transparent 70%); filter: blur(40px); z-index: -1;"></div>
    
    <div class="proctor-card" style="max-width:640px; width:100%; text-align:center; padding:48px; background: rgba(255, 255, 255, 0.03); box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255,255,255,0.1); border: 1px solid rgba(255, 255, 255, 0.05); border-radius:32px; animation: fadeInUp 0.7s cubic-bezier(0.16, 1, 0.3, 1);">
        
        <div style="width: 80px; height: 80px; margin: 0 auto 24px auto; background: linear-gradient(135deg, #3b82f6, #2563eb); border-radius: 24px; display: flex; align-items: center; justify-content: center; box-shadow: 0 10px 25px rgba(59, 130, 246, 0.4); border: 1px solid rgba(255,255,255,0.2);">
            <svg width="40" height="40" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" style="color:#fff;">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
            </svg>
        </div>
        <h2 style="font-size:28px; font-weight:800; margin-bottom:12px; background: linear-gradient(to right, #fff, #94a3b8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: -0.5px;">YÊU CẦU GIÁM SÁT THI CỬ</h2>
        <p style="color:#94a3b8; font-size:15px; line-height:1.6; margin-bottom:32px; font-weight: 500;">Để đảm bảo tính công bằng, hệ thống yêu cầu truy cập Camera và Màn hình nhằm phát hiện gian lận tự động bằng AI.</p>
        
        <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:32px;">
            <button id="btnReqCam" onclick="requestCam()" style="width:100%; display:flex; align-items:center; justify-content:center; gap: 12px; padding:18px; border-radius: 16px; background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.2); color: #60a5fa; font-weight: 700; font-size: 16px; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 6px rgba(0,0,0,0.1);" onmouseover="this.style.background='rgba(59, 130, 246, 0.2)'" onmouseout="this.style.background='rgba(59, 130, 246, 0.1)'">
                <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                Cấp quyền sử dụng Camera
            </button>
            <button id="btnReqScreen" onclick="requestScreen()" style="width:100%; display:flex; align-items:center; justify-content:center; gap: 12px; padding:18px; border-radius: 16px; background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.2); color: #60a5fa; font-weight: 700; font-size: 16px; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 6px rgba(0,0,0,0.1);" onmouseover="this.style.background='rgba(59, 130, 246, 0.2)'" onmouseout="this.style.background='rgba(59, 130, 246, 0.1)'">
                <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                Chia sẻ Toàn bộ Màn hình
            </button>
        </div>

        <div style="background: rgba(239, 68, 68, 0.05); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 16px; padding: 20px; text-align: left; margin-bottom: 32px; box-shadow: inset 0 2px 4px rgba(0,0,0,0.05);">
            <div style="display:flex; align-items:center; gap: 8px; margin-bottom: 12px;">
                <svg width="20" height="20" fill="none" stroke="#ef4444" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <strong style="color:#ef4444; font-size:14px; text-transform: uppercase; letter-spacing: 0.5px;">Quy định nghiêm ngặt</strong>
            </div>
            <ul style="margin:0 0 0 24px; padding:0; color:#cbd5e1; font-size: 13px; line-height: 1.7;">
                <li>Bắt buộc giữ chế độ <span style="color:#fff; font-weight:600;">Toàn màn hình (Fullscreen)</span> liên tục.</li>
                <li>Tuyệt đối <span style="color:#fff; font-weight:600;">không chuyển tab, thu nhỏ</span> hoặc mở ứng dụng khác.</li>
                <li>Đảm bảo <span style="color:#fff; font-weight:600;">không có người thứ 2</span> trong khung hình camera.</li>
                <li>Hệ thống tự động ghi lại <span style="color:#fff; font-weight:600;">Video 6 giây</span> khi phát hiện vi phạm và gửi về cán bộ đào tạo.</li>
            </ul>
        </div>

        <button class="btn btn-primary" id="btnStartQuiz" onclick="startProctoredQuiz()" disabled style="width:100%; display:flex; align-items:center; justify-content:center; gap: 8px; padding:20px; font-size:18px; font-weight:800; border-radius:16px; background: linear-gradient(135deg, #3b82f6, #2563eb); color: #fff; border: none; cursor: not-allowed; opacity: 0.4; transition: all 0.3s; box-shadow: 0 10px 20px rgba(37, 99, 235, 0.3);">
            <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
            Bắt đầu làm bài
        </button>
    </div>
</div>
`;

    const updatedHtml = quizHtml.substring(0, startIndex) + newHtml + quizHtml.substring(endIndex);
    fs.writeFileSync('d:\\DATN\\DAN08\\hethongdaotaonoibo\\Views\\Student\\Quiz.cshtml', updatedHtml, 'utf8');
    console.log("Successfully upgraded UI");
}

main();
