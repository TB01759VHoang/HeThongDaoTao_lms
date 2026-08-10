using System.Text;
using System.Text.Json;
using KhoaHoc.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Hosting;

namespace KhoaHoc.Controllers;

public partial class StudentController : Controller
{
    private static readonly string[] VisibleCourseStatuses = ["Published", "Active"];

    private readonly CorporateLmsProContext _db;
    private readonly KhoaHoc.Services.IAIService _aiService;
    private readonly ILogger<StudentController> _logger;
    private readonly IWebHostEnvironment _env;

    public StudentController(CorporateLmsProContext db, KhoaHoc.Services.IAIService aiService, ILogger<StudentController> logger, IWebHostEnvironment env)
    {
        _db = db;
        _aiService = aiService;
        _logger = logger;
        _env = env;
    }

    private int? GetCurrentUserId()
    {
        var idStr = HttpContext.Session.GetString("UserID");
        return int.TryParse(idStr, out var id) ? id : null;
    }

    private int? GetCurrentDepartmentId()
    {
        var deptIdStr = HttpContext.Session.GetString("DepartmentID");
        return int.TryParse(deptIdStr, out var deptId) ? deptId : null;
    }

    private IQueryable<Course> ApplyStudentCourseScope(IQueryable<Course> query, int userId, int? departmentId)
    {
        // Pre-compute outside LINQ so EF Core can translate to SQL
        bool hasDept = departmentId.HasValue && departmentId.Value > 0;
        int deptId = hasDept ? departmentId!.Value : 0;
        string deptIdPattern = hasDept ? "%," + deptId + ",%" : "";
        string deptIdStr = hasDept ? "," + deptId + "," : "";
        var visibleStatuses = new List<string> { "Published", "Active" };

        if (hasDept)
        {
            return query.Where(c =>
                c.Status != null &&
                visibleStatuses.Contains(c.Status) &&
                (
                    c.Enrollments.Any(e => e.UserId == userId) ||
                    c.TrainingAssignments.Any(ta => ta.UserId == userId) ||
                    c.IsForAllDepartments == true ||
                    c.TargetDepartmentId == deptId ||
                    (c.TargetDepartmentIds != null && EF.Functions.Like("," + c.TargetDepartmentIds + ",", deptIdPattern))
                )
            );
        }
        else
        {
            return query.Where(c =>
                c.Status != null &&
                visibleStatuses.Contains(c.Status) &&
                (
                    c.Enrollments.Any(e => e.UserId == userId) ||
                    c.TrainingAssignments.Any(ta => ta.UserId == userId) ||
                    c.IsForAllDepartments == true
                )
            );
        }
    }


    private IActionResult RequireAuth()
    {
        if (HttpContext.Session.GetString("UserID") == null)
        {
            return RedirectToAction("Login", "Auth");
        }

        return null!;
    }

    [Route("Student/{*page}")]
    public async Task<IActionResult> Index()
    {
        var auth = RequireAuth();
        if (auth != null) return auth;
        return View();
    }

    [HttpGet("/api/student/dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        try {
            Console.WriteLine("DEBUG: Entering Dashboard API");
            var userId = GetCurrentUserId();
            if (userId == null) {
                Console.WriteLine("DEBUG: UserId is null");
                return Unauthorized();
            }

            try
            {
                // Quét các khóa học quá hạn mà học viên chưa hoàn thành để gửi thông báo cho Trưởng phòng
                var overdueAssignments = await _db.TrainingAssignments
                    .Include(ta => ta.Course)
                    .Include(ta => ta.User)
                    .Where(ta => ta.UserId == userId && ta.DueDate.HasValue && ta.DueDate.Value < DateTime.Now)
                    .ToListAsync();

                if (overdueAssignments.Any())
                {
                    bool hasNewNotif = false;
                    int currentMaxId = await _db.Notifications.AnyAsync() ? await _db.Notifications.MaxAsync(n => n.Id) : 0;
                    foreach (var ta in overdueAssignments)
                    {
                        var progress = await _db.Enrollments
                            .Where(e => e.UserId == userId && e.CourseId == ta.CourseId)
                            .Select(e => (int?)e.ProgressPercent)
                            .FirstOrDefaultAsync() ?? 0;

                        if (progress < 100 && ta.AssignedBy.HasValue)
                        {
                            var studentName = ta.User?.FullName ?? ta.User?.Username ?? "Nhân viên";
                            var courseTitle = ta.Course?.Title ?? "Khóa học";
                            var notifTitle = $"[QUÁ HẠN] Nhân viên {studentName} chưa hoàn thành khóa học '{courseTitle}'.";
                            if (notifTitle.Length > 255)
                            {
                                notifTitle = notifTitle.Substring(0, 252) + "...";
                            }

                            var alreadyNotified = await _db.Notifications
                                .AnyAsync(n => n.UserId == ta.AssignedBy.Value && n.Title == notifTitle);

                            if (!alreadyNotified)
                            {
                                currentMaxId++;
                                var notification = new Notification
                                {
                                    Id = currentMaxId,
                                    UserId = ta.AssignedBy.Value,
                                    Title = notifTitle,
                                    IsRead = false
                                };
                                _db.Notifications.Add(notification);
                                hasNewNotif = true;
                            }
                        }
                    }
                    if (hasNewNotif)
                    {
                        await _db.SaveChangesAsync();
                    }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"ERROR: Failed to save overdue notifications in Dashboard: {ex.Message}\n{ex.InnerException?.Message}");
            }

            var enrollments = await _db.Enrollments
                .Include(e => e.Course)
                .Where(e => e.UserId == userId)
                .ToListAsync();

            var certificates = await _db.Certificates
                .Where(c => c.UserId == userId)
                .CountAsync();

            var assignmentsList = await _db.TrainingAssignments
                .Where(ta => ta.UserId == userId && ta.CourseId.HasValue)
                .Select(ta => new { CourseId = ta.CourseId.Value, ta.DueDate })
                .ToListAsync();

            var assignments = new Dictionary<int, DateTime?>();
            foreach (var ta in assignmentsList)
            {
                var cid = ta.CourseId;
                if (!assignments.ContainsKey(cid))
                {
                    assignments[cid] = ta.DueDate;
                }
                else
                {
                    if (ta.DueDate.HasValue && (!assignments[cid].HasValue || ta.DueDate.Value > assignments[cid].Value))
                    {
                        assignments[cid] = ta.DueDate;
                    }
                }
            }

            Console.WriteLine($"DEBUG: Found {enrollments.Count} enrollments");

            // Lấy danh sách các bài thi mà học viên này đã gian lận (vi phạm >= 3 lần)
            var cheatedExamIds = await _db.ExamCheatingLogs
                .Where(log => log.UserId == userId && log.ExamId.HasValue)
                .GroupBy(log => log.UserExamId)
                .Where(g => g.Count() >= 3)
                .Select(g => g.First().ExamId!.Value)
                .ToListAsync();

            var cheatedCourseIds = await _db.Exams
                .Where(e => e.CourseId.HasValue && (cheatedExamIds.Contains(e.ExamId) || e.UserExams.Any(ue => ue.UserId == userId && ue.IsCheated == true)))
                .Select(e => e.CourseId!.Value)
                .Distinct()
                .ToListAsync();

            return Json(new
            {
                totalEnrolled = enrollments.Count,
                inProgress = enrollments.Count(e => e.Status == "InProgress"),
                completed = enrollments.Count(e => e.Status == "Completed"),
                certificates = certificates,
                totalPoints = 0, // Simplified for debug
                badges = 0,
                recentCourses = enrollments
                    .OrderByDescending(e => e.EnrollDate)
                    .Take(4)
                    .Select(e => {
                        var cid = e.CourseId ?? 0;
                        var progressVal = e.ProgressPercent ?? 0;
                        var dDate = (e.CourseId.HasValue && assignments.ContainsKey(cid)) ? assignments[cid] : null;
                        var isOverdue = dDate.HasValue && dDate.Value < DateTime.Now && progressVal < 100;
                        var isCheatedLocked = cheatedCourseIds.Contains(cid);

                        return new
                        {
                            courseId = e.CourseId,
                            title = e.Course?.Title ?? "N/A",
                            progress = progressVal,
                            status = e.Status,
                            dueDate = dDate,
                            isLocked = isOverdue || isCheatedLocked
                        };
                    })
            });
        } catch (Exception ex) {
            Console.WriteLine($"DEBUG: Dashboard Error: {ex.Message}\n{ex.StackTrace}");
            return StatusCode(500, new { error = "Lỗi Dashboard: " + ex.Message });
        }
    }

    private async Task<int> RecalculateEnrollmentProgressAsync(int userId, int courseId)
    {
        var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (enrollment == null) return 0;

        // Tổng số mục cần hoàn thành = Bài học + Bài thi
        var totalLessons = await _db.Lessons
            .Where(l => _db.CourseModules.Any(m => m.ModuleId == l.ModuleId && m.CourseId == courseId))
            .CountAsync();
            
        var totalExams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .CountAsync();
            
        var totalItems = totalLessons + totalExams;

        // Đã hoàn thành (Bài học + Bài thi đã nộp)
        var completedLessons = await _db.UserLessonLogs
            .Where(l => l.UserId == userId && l.Status == "Completed" && 
                       _db.Lessons.Any(ls => ls.LessonId == l.LessonId && 
                                            _db.CourseModules.Any(m => m.ModuleId == ls.ModuleId && m.CourseId == courseId)))
            .CountAsync();
            
        var completedExams = await _db.UserExams
            .Where(ue => ue.UserId == userId && ue.IsFinish == true &&
                         _db.Exams.Any(e => e.ExamId == ue.ExamId && e.CourseId == courseId && 
                                           ue.Score >= (e.PassScore ?? 50)))
            .Select(ue => ue.ExamId)
            .Distinct()
            .CountAsync();

        var completedItems = completedLessons + completedExams;
        var progressPercent = totalItems > 0 ? (int)Math.Round((double)completedItems / totalItems * 100) : 0;
        
        enrollment.ProgressPercent = progressPercent;
        enrollment.Status = progressPercent switch
        {
            >= 100 => "Completed",
            > 0 => "InProgress",
            _ => "NotStarted"
        };

        return progressPercent;
    }

    private async Task<(UserExam UserExam, QuizSessionState State)> GetOrCreateQuizSessionAsync(int userId, Exam exam)
    {
        var userExam = await _db.UserExams
            .OrderByDescending(ue => ue.StartTime)
            .FirstOrDefaultAsync(ue => ue.UserId == userId && ue.ExamId == exam.ExamId && ue.IsFinish != true);

        if (userExam == null)
        {
            userExam = new UserExam
            {
                UserId = userId,
                ExamId = exam.ExamId,
                Score = 0,
                IsFinish = false,
                StartTime = DateTime.Now
            };
            _db.UserExams.Add(userExam);
            await _db.SaveChangesAsync();
        }

        var state = await _db.QuizSessionStates.FirstOrDefaultAsync(s => s.UserExamId == userExam.UserExamId);
        if (state == null)
        {
            state = new QuizSessionState
            {
                UserExamId = userExam.UserExamId,
                CurrentQuestionIndex = 0,
                RemainingSeconds = Math.Max((exam.DurationMinutes ?? 30) * 60, 0),
                AnsweredCount = 0,
                SavedAnswersJson = "{}",
                LastActivityAt = DateTime.Now,
                LastSavedAt = DateTime.Now
            };
            _db.QuizSessionStates.Add(state);
            await _db.SaveChangesAsync();
        }

        return (userExam, state);
    }

    private async Task SyncUserAnswersAsync(int userExamId, Dictionary<int, int?>? answers, Dictionary<int, string>? textAnswers)
    {
        var existingAnswers = await _db.UserAnswers.Where(a => a.UserExamId == userExamId).ToDictionaryAsync(a => a.QuestionId);

        var questionIds = new List<int>();
        if (answers != null) questionIds.AddRange(answers.Keys);
        if (textAnswers != null) questionIds.AddRange(textAnswers.Keys);
        questionIds = questionIds.Distinct().ToList();

        var questions = await _db.QuestionBanks
            .Include(q => q.QuestionOptions)
            .Where(q => questionIds.Contains(q.QuestionId))
            .ToDictionaryAsync(q => q.QuestionId);

        foreach (var qId in questionIds)
        {
            if (!questions.TryGetValue(qId, out var q)) continue;

            int? optionId = null;
            string? textResponse = null;
            bool? isCorrect = false;

            if (q.QuestionType == "Essay" || q.QuestionType == "FillInTheBlank")
            {
                if (textAnswers != null && textAnswers.TryGetValue(qId, out var tr))
                {
                    textResponse = tr;
                    if (q.QuestionType == "FillInTheBlank")
                    {
                        var correctOpts = q.QuestionOptions.Where(o => o.IsCorrect == true).Select(o => o.OptionText?.Trim().ToLower()).ToList();
                        isCorrect = !string.IsNullOrWhiteSpace(textResponse) && correctOpts.Any(opt => opt != null && opt == textResponse.Trim().ToLower());
                    }
                    else if (q.QuestionType == "Essay")
                    {
                        isCorrect = !string.IsNullOrWhiteSpace(textResponse);
                    }
                }
            }
            else
            {
                if (answers != null && answers.TryGetValue(qId, out var optId) && optId.HasValue)
                {
                    optionId = optId.Value;
                    var opt = q.QuestionOptions.FirstOrDefault(o => o.OptionId == optionId.Value);
                    isCorrect = opt?.IsCorrect == true;
                }
            }

            if (existingAnswers.TryGetValue(qId, out var existing))
            {
                existing.OptionId = optionId;
                existing.TextResponse = textResponse;
                existing.IsCorrect = isCorrect;
            }
            else
            {
                _db.UserAnswers.Add(new UserAnswer
                {
                    UserExamId = userExamId,
                    QuestionId = qId,
                    OptionId = optionId,
                    TextResponse = textResponse,
                    IsCorrect = isCorrect
                });
            }
        }

        var qIdsSet = questionIds.ToHashSet();
        foreach (var existingKey in existingAnswers.Keys)
        {
            if (!qIdsSet.Contains(existingKey))
            {
                _db.UserAnswers.Remove(existingAnswers[existingKey]);
            }
        }
    }

    private static Dictionary<int, int?> NormalizeAnswers(Dictionary<int, int?>? rawAnswers)
    {
        if (rawAnswers == null) return [];
        return rawAnswers
            .Where(kvp => kvp.Key > 0 && kvp.Value.GetValueOrDefault() >= 0)
            .ToDictionary(kvp => kvp.Key, kvp => kvp.Value);
    }

    private static CourseEvaluationResult BuildCourseEvaluation(int progressPercent, IEnumerable<decimal> quizScores)
    {
        var scoreList = quizScores.ToList();
        var quizAverage = scoreList.Count > 0 ? Math.Round(scoreList.Average(), 2) : 0;
        // Tiến độ đóng góp 50%, Điểm thi đóng góp 50%
        var weightedScore = Math.Round(progressPercent * 0.5m + quizAverage * 0.5m, 2);

        string ranking;
        if (weightedScore >= 90) ranking = "Xuất sắc";
        else if (weightedScore >= 80) ranking = "Giỏi";
        else if (weightedScore >= 70) ranking = "Khá";
        else if (weightedScore >= 50) ranking = "Trung bình";
        else ranking = "Không đạt";

        var isPassed = weightedScore >= 50;
        var note = isPassed 
            ? $"Chúc mừng! Bạn đã hoàn thành khóa học với xếp loại: {ranking}."
            : "Bạn cần cố gắng hơn để đạt mức điểm hoàn thành khóa học (50%).";

        return new CourseEvaluationResult(progressPercent, quizAverage, weightedScore, ranking, isPassed, note);
    }

    private async Task CheckAndIssueCertificateAsync(int userId, int courseId)
    {
        var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (enrollment == null || enrollment.ProgressPercent < 100) return;

        // Tính toán điểm trung bình quiz chính xác
        var allExams = await _db.Exams.Where(e => e.CourseId == courseId).Select(e => e.ExamId).ToListAsync();
        var quizScores = new List<decimal>();
        foreach (var exId in allExams)
        {
            var best = await _db.UserExams
                .Where(ue => ue.UserId == userId && ue.ExamId == exId && ue.IsFinish == true)
                .OrderByDescending(ue => ue.Score)
                .Select(ue => ue.Score ?? 0)
                .FirstOrDefaultAsync();
            quizScores.Add(best);
        }
        
        var eval = BuildCourseEvaluation(enrollment.ProgressPercent ?? 0, quizScores.Select(s => (decimal)s));
        
        // Điều kiện cấp chứng chỉ: Tiến độ 100% và Điểm tổng kết đạt (>= 50)
        if (eval.IsPassed)
        {
            var hasCert = await _db.Certificates.AnyAsync(c => c.UserId == userId && c.CourseId == courseId);
            if (!hasCert)
            {
                // 1. Tạo chứng chỉ
                var cert = new Certificate
                {
                    UserId = userId,
                    CourseId = courseId,
                    IssueDate = DateTime.Now,
                    CertCode = $"CERT-{courseId}-{userId}-{DateTime.Now.Ticks.ToString().Substring(10)}"
                };
                _db.Certificates.Add(cert);

                // 2. Cộng điểm thưởng (ví dụ 100 điểm)
                var userPoint = await _db.UserPoints.FirstOrDefaultAsync(up => up.UserId == userId);
                if (userPoint == null)
                {
                    userPoint = new UserPoint { UserId = userId, TotalPoints = 100, LastUpdated = DateTime.Now };
                    _db.UserPoints.Add(userPoint);
                }
                else
                {
                    userPoint.TotalPoints = (userPoint.TotalPoints ?? 0) + 100;
                    userPoint.LastUpdated = DateTime.Now;
                }

                // 3. Gửi thông báo (Sử dụng các trường hiện có trong DB của bạn)
                _db.Notifications.Add(new Notification
                {
                    UserId = userId,
                    Title = $"Chúc mừng! Bạn đã hoàn thành khóa học và được cấp chứng chỉ mới.",
                    IsRead = false
                });

                await _db.SaveChangesAsync();
            }
        }
    }
}

public class StudentQuestionDto
{
    public int CourseId { get; set; }
    public int LessonId { get; set; }
    public string Question { get; set; } = "";
}

public class SaveQuizStateDto
{
    public int UserExamId { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public int RemainingSeconds { get; set; }
    public Dictionary<int, int?>? Answers { get; set; }
    public Dictionary<int, string>? TextAnswers { get; set; }
}

public class SubmitQuizDto
{
    public int UserExamId { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public int RemainingSeconds { get; set; }
    public Dictionary<int, int?>? Answers { get; set; }
    public Dictionary<int, string>? TextAnswers { get; set; }
    public bool? ForceZeroForCheating { get; set; }
}

public record CourseEvaluationResult(
    int ProgressPercent,
    decimal QuizAverage,
    decimal WeightedScore,
    string Ranking,
    bool IsPassed,
    string Note);

public class ChangePasswordDto
{
    public string OldPassword { get; set; } = "";
    public string NewPassword { get; set; } = "";
}

public class UpdateProfileDto
{
    public string? FullName { get; set; }
    public string? Email { get; set; }
}

public class AddCommentDto
{
    public string Content { get; set; } = "";
}

public class SurveySubmitDto
{
    public string? AnswerData { get; set; }
}

public class CourseFeedbackDto
{
    public int Rating { get; set; }
    public string? Comment { get; set; }
}

public class RequestExtensionDto
{
    public string Reason { get; set; } = "";
}

