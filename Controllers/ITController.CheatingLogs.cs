using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace KhoaHoc.Controllers;

public partial class ITController
{
    [HttpGet("/api/it/cheating-logs")]
    public async Task<IActionResult> GetCheatingLogs(
        string? search,
        string? violationType,
        int page = 1,
        int pageSize = 10)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);
        search = search?.Trim();
        violationType = violationType?.Trim();

        var query = _db.ExamCheatingLogs.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(log =>
                (log.User != null &&
                    ((log.User.FullName != null && log.User.FullName.Contains(search)) ||
                     (log.User.Username != null && log.User.Username.Contains(search)))) ||
                (log.Exam != null && log.Exam.ExamTitle != null && log.Exam.ExamTitle.Contains(search)));
        }

        var rows = await query
            .Select(log => new
            {
                log.CheatingLogId,
                log.UserExamId,
                log.ViolationType,
                log.Timestamp,
                log.AIAnalysisResult,
                log.LocalScreenVideoPath,
                log.LocalCameraVideoPath,
                log.GoogleDriveScreenVideoUrl,
                log.GoogleDriveCameraVideoUrl,
                FullName = log.User != null ? log.User.FullName : null,
                Username = log.User != null ? log.User.Username : null,
                ExamTitle = log.Exam != null ? log.Exam.ExamTitle : null
            })
            .ToListAsync();

        // A row in the dashboard represents one exam attempt; its violations are
        // kept together so the detail modal can switch between the captured videos.
        var grouped = rows
            .GroupBy(log => log.UserExamId.HasValue ? log.UserExamId.Value : -log.CheatingLogId)
            .Where(group => string.IsNullOrWhiteSpace(violationType) ||
                            group.Any(log => log.ViolationType == violationType))
            .Select(group =>
            {
                var violations = group
                    .OrderByDescending(log => log.Timestamp)
                    .Select(log => new
                    {
                        log.CheatingLogId,
                        log.ViolationType,
                        log.Timestamp,
                        log.AIAnalysisResult,
                        log.LocalScreenVideoPath,
                        log.LocalCameraVideoPath,
                        log.GoogleDriveScreenVideoUrl,
                        log.GoogleDriveCameraVideoUrl
                    })
                    .ToList();
                var latest = group.OrderByDescending(log => log.Timestamp).First();

                return new
                {
                    cheatingLogId = latest.CheatingLogId,
                    fullName = latest.FullName ?? "Không rõ",
                    username = latest.Username ?? "N/A",
                    examTitle = latest.ExamTitle ?? "Bài kiểm tra",
                    violationCount = violations.Count,
                    timestamp = latest.Timestamp,
                    violations
                };
            })
            .OrderByDescending(log => log.timestamp)
            .ToList();

        var totalCount = grouped.Count;
        var items = grouped.Skip((page - 1) * pageSize).Take(pageSize);

        return Json(new { items, totalCount, page, pageSize });
    }

    [HttpPost("/api/it/cheating-logs/{id:int}/allow-retake")]
    public async Task<IActionResult> AllowRetakeAfterCheating(int id)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var log = await _db.ExamCheatingLogs.AsNoTracking()
            .FirstOrDefaultAsync(item => item.CheatingLogId == id);
        if (log == null) return NotFound(new { error = "Không tìm thấy nhật ký vi phạm." });
        if (!log.UserExamId.HasValue)
            return BadRequest(new { error = "Nhật ký này không gắn với một lượt thi để có thể cho thi lại." });

        var userExamId = log.UserExamId.Value;
        var userExam = await _db.UserExams.FindAsync(userExamId);
        if (userExam == null)
            return NotFound(new { error = "Không tìm thấy lượt thi cần mở lại." });

        // Remove only data belonging to the flagged attempt.  Other attempts,
        // users, exams and their results are left untouched.
        var logs = await _db.ExamCheatingLogs
            .Where(item => item.UserExamId == userExamId)
            .ToListAsync();
        var answers = await _db.UserAnswers
            .Where(item => item.UserExamId == userExamId)
            .ToListAsync();
        var sessionState = await _db.QuizSessionStates.FindAsync(userExamId);

        _db.ExamCheatingLogs.RemoveRange(logs);
        _db.UserAnswers.RemoveRange(answers);
        if (sessionState != null) _db.QuizSessionStates.Remove(sessionState);
        _db.UserExams.Remove(userExam);
        await _db.SaveChangesAsync();

        return Ok(new { success = true, message = "Đã xóa lượt thi vi phạm và cho phép học viên thi lại." });
    }
}
