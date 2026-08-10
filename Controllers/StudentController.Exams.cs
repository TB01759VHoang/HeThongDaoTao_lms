using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using KhoaHoc.Infrastructure;
using KhoaHoc.Models;
using System.Text.RegularExpressions;
using System.IO;
using System.Linq;

namespace KhoaHoc.Controllers;

public partial class StudentController : Controller
{


    [HttpGet("/Student/Quiz/{courseId}/{examId}")]
    public async Task<IActionResult> Quiz(int courseId, int examId)
    {
        var auth = RequireAuth();
        if (auth != null) return auth;

        var userId = GetCurrentUserId();
        var user = await _db.Users.FindAsync(userId);
        
        var exam = await _db.Exams
            .Include(e => e.Course)
            .FirstOrDefaultAsync(e => e.ExamId == examId);
        if (exam == null) return NotFound();

        // Check permission: either course enrollment, or targeting department, or admin/owner.
        bool hasAccess = false;
        int effectiveCourseId = exam.CourseId ?? 0;

        if (exam.CourseId.HasValue && exam.CourseId.Value > 0)
        {
            var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == exam.CourseId.Value);
            if (isEnrolled)
            {
                hasAccess = true;
                // Check for course expiration and locked
                var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == exam.CourseId.Value);
                var assignment = await _db.TrainingAssignments.FirstOrDefaultAsync(ta => ta.UserId == userId && ta.CourseId == exam.CourseId.Value);
                if (assignment != null && assignment.DueDate.HasValue && assignment.DueDate.Value < DateTime.Now)
                {
                    var progress = enrollment?.ProgressPercent ?? 0;
                    if (progress < 100)
                    {
                        TempData["ErrorMessage"] = "Khóa học này đã quá hạn hoàn thành và bị khóa. Vui lòng liên hệ Trưởng phòng để được mở lại/gia hạn.";
                        return RedirectToAction("Index", "Student");
                    }
                }
            }
        }
        else if (exam.TargetDepartmentId.HasValue && exam.TargetDepartmentId.Value > 0)
        {
            if (user != null && user.DepartmentId == exam.TargetDepartmentId.Value)
            {
                hasAccess = true;
            }
        }
        else
        {
            // If neither course nor department, it's a global exam.
            hasAccess = true;
        }

        if (!hasAccess)
        {
            TempData["ErrorMessage"] = "Bạn không có quyền thực hiện bài kiểm tra này.";
            return RedirectToAction("Index", "Student");
        }

        // Check if the user cheated on this exam
        var hasCheated = await _db.UserExams.AnyAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsCheated == true);
        if (hasCheated)
        {
            ViewBag.CourseId = effectiveCourseId;
            ViewBag.ExamTitle = exam.ExamTitle;
            return View("LockedExam");
        }

        // Check attempts limit

        // Check attempts limit
        var attemptsCount = await _db.UserExams.CountAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsFinish == true);
        var activeSession = await _db.UserExams.AnyAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsFinish != true);
        if (exam.MaxAttempts.HasValue && attemptsCount >= exam.MaxAttempts.Value && !activeSession)
        {
            if (effectiveCourseId > 0)
                return RedirectToAction("Learn", "Student", new { courseId = effectiveCourseId });
            else
                return RedirectToAction("Index", "Student");
        }

        // Check sequential chapter locks
        if (exam.ModuleId.HasValue && effectiveCourseId > 0)
        {
            var modulesList = await _db.CourseModules
                .Where(m => m.CourseId == effectiveCourseId)
                .OrderBy(m => m.SortOrder)
                .ToListAsync();
            
            var currentMod = modulesList.FirstOrDefault(m => m.ModuleId == exam.ModuleId.Value);
            if (currentMod != null)
            {
                var courseExams = await _db.Exams
                    .Where(e => e.CourseId == effectiveCourseId)
                    .ToListAsync();

                var courseExamIds = courseExams.Select(ce => ce.ExamId).ToList();

                var userExams = await _db.UserExams
                    .Where(ue => ue.UserId == userId && ue.IsFinish == true && ue.ExamId.HasValue && courseExamIds.Contains(ue.ExamId.Value))
                    .ToListAsync();

                bool isLocked = false;
                var currentIndex = modulesList.IndexOf(currentMod);
                for (int j = 0; j < currentIndex; j++)
                {
                    var prevMod = modulesList[j];
                    var prevModExam = courseExams.FirstOrDefault(e => e.ModuleId == prevMod.ModuleId);
                    if (prevModExam != null)
                    {
                        var bestScore = userExams
                            .Where(ue => ue.ExamId == prevModExam.ExamId)
                            .Select(ue => ue.Score ?? 0)
                            .DefaultIfEmpty(0m)
                            .Max();
                        
                        var passScore = prevModExam.PassScore ?? 50m;
                        if (bestScore < passScore)
                        {
                            isLocked = true;
                            break;
                        }
                    }
                }

                if (isLocked)
                {
                    return RedirectToAction("Learn", "Student", new { courseId = effectiveCourseId });
                }
            }
        }

        ViewBag.CourseId = effectiveCourseId;
        ViewBag.CourseTitle = exam.Course?.Title ?? "Bài kiểm tra phòng ban";
        ViewBag.ExamId = examId;
        ViewBag.ExamTitle = exam.ExamTitle;

        return View();
    }

    [HttpGet("/Student/QuizResult/{userExamId}")]
    public async Task<IActionResult> QuizResult(int userExamId)
    {
        var auth = RequireAuth();
        if (auth != null) return auth;

        var userId = GetCurrentUserId();
        var userExam = await _db.UserExams
            .Include(ue => ue.Exam)
            .FirstOrDefaultAsync(ue => ue.UserExamId == userExamId && ue.UserId == userId);
        if (userExam == null) return RedirectToAction("Index", "Student");

        ViewBag.UserExamId = userExamId;
        ViewBag.ExamTitle = userExam.Exam?.ExamTitle;

        return View();
    }

    [HttpGet("/api/student/quizzes/{examId}")]
    public async Task<IActionResult> GetQuizSession(int examId)
    {
        try
        {
            var userId = GetCurrentUserId();
            if (userId == null) return Unauthorized();

            var exam = await _db.Exams
                .Include(e => e.Course)
                .Include(e => e.ExamQuestions)
                    .ThenInclude(eq => eq.Question)
                        .ThenInclude(q => q.QuestionOptions)
                .FirstOrDefaultAsync(e => e.ExamId == examId);
            
            if (exam == null) return NotFound(new { error = "Khong tim thay bai thi." });
            // Check permission: either course enrollment, targeting department, or global.
            bool hasAccess = false;
            if (exam.CourseId.HasValue && exam.CourseId.Value > 0)
            {
                var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == exam.CourseId.Value);
                if (isEnrolled) hasAccess = true;
            }
            else if (exam.TargetDepartmentId.HasValue && exam.TargetDepartmentId.Value > 0)
            {
                var user = await _db.Users.FindAsync(userId.Value);
                if (user != null && user.DepartmentId == exam.TargetDepartmentId.Value)
                {
                    hasAccess = true;
                }
            }
            else if (!exam.CourseId.HasValue && !exam.TargetDepartmentId.HasValue)
            {
                hasAccess = true;
            }

            if (!hasAccess)
            {
                return Forbid();
            }

            // Check if they cheated
            var hasCheatedSession = await _db.UserExams.AnyAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsCheated == true);
            if (hasCheatedSession)
            {
                return BadRequest(new { error = "Bài thi của bạn đã bị khóa do vi phạm quy chế." });
            }

            // Check max attempts
            var attemptsCount = await _db.UserExams.CountAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsFinish == true);
            var activeSession = await _db.UserExams.AnyAsync(ue => ue.UserId == userId && ue.ExamId == examId && ue.IsFinish != true);
            if (exam.MaxAttempts.HasValue && attemptsCount >= exam.MaxAttempts.Value && !activeSession)
            {
                return BadRequest(new { error = "Bạn đã hết số lần làm bài kiểm tra này." });
            }

            // Check if the exam's module is locked
            if (exam.ModuleId.HasValue)
            {
                var courseId = exam.CourseId.Value;
                var modulesList = await _db.CourseModules
                    .Where(m => m.CourseId == courseId)
                    .OrderBy(m => m.SortOrder)
                    .ToListAsync();
                
                var currentMod = modulesList.FirstOrDefault(m => m.ModuleId == exam.ModuleId.Value);
                if (currentMod != null)
                {
                    var courseExams = await _db.Exams
                        .Where(e => e.CourseId == courseId)
                        .ToListAsync();

                    var courseExamIds = courseExams.Select(ce => ce.ExamId).ToList();

                    var userExams = await _db.UserExams
                        .Where(ue => ue.UserId == userId && ue.IsFinish == true && ue.ExamId.HasValue && courseExamIds.Contains(ue.ExamId.Value))
                        .ToListAsync();

                    bool isLocked = false;
                    string lockReason = "";
                    
                    var currentIndex = modulesList.IndexOf(currentMod);
                    for (int j = 0; j < currentIndex; j++)
                    {
                        var prevMod = modulesList[j];
                        var prevModExam = courseExams.FirstOrDefault(e => e.ModuleId == prevMod.ModuleId);
                        if (prevModExam != null)
                        {
                            var bestScore = userExams
                                .Where(ue => ue.ExamId == prevModExam.ExamId)
                                .Select(ue => ue.Score ?? 0)
                                .DefaultIfEmpty(0m)
                                .Max();
                            
                            var passScore = prevModExam.PassScore ?? 50m;
                            if (bestScore < passScore)
                            {
                                isLocked = true;
                                lockReason = $"Cần hoàn thành bài thi '{prevModExam.ExamTitle}' của chương trước đạt {passScore}%";
                                break;
                            }
                        }
                    }

                    if (isLocked)
                    {
                        return BadRequest(new { error = lockReason });
                    }
                }
            }

            var session = await GetOrCreateQuizSessionAsync(userId.Value, exam);
            var answers = await _db.UserAnswers.Where(a => a.UserExamId == session.UserExam.UserExamId).ToListAsync();
            var answerMap = answers.ToDictionary(a => a.QuestionId, a => a);

            var questions = exam.ExamQuestions
                .OrderBy(eq => eq.QuestionId)
                .Select((eq, index) => {
                    answerMap.TryGetValue(eq.QuestionId, out var ans);
                    return new
                    {
                        index,
                        questionId = eq.QuestionId,
                        questionText = eq.Question?.QuestionText ?? "Cau hoi khong co noi dung",
                        questionType = eq.Question?.QuestionType ?? "MultipleChoice",
                        points = eq.Points ?? 0,
                        selectedOptionId = ans?.OptionId,
                        selectedTextResponse = ans?.TextResponse,
                        options = (eq.Question?.QuestionOptions ?? new List<QuestionOption>())
                            .OrderBy(o => o.OptionId)
                            .Select(o => new
                            {
                                optionId = o.OptionId,
                                optionText = o.OptionText
                            }).ToList()
                    };
                }).ToList();

            return Json(new
            {
                userExamId = session.UserExam.UserExamId,
                courseId = exam.CourseId,
                courseTitle = exam.Course?.Title ?? "Khoa hoc",
                examId = exam.ExamId,
                examTitle = exam.ExamTitle ?? "Bai kiem tra",
                durationMinutes = exam.DurationMinutes ?? 30,
                passScore = exam.PassScore ?? 50,
                currentQuestionIndex = session.State.CurrentQuestionIndex,
                remainingSeconds = session.State.RemainingSeconds,
                answeredCount = session.State.AnsweredCount,
                savedAt = session.State.LastSavedAt,
                questions
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error in GetQuizSession: " + ex.Message);
            return StatusCode(500, new { error = "Loi may chu: " + ex.Message, stackTrace = ex.StackTrace });
        }
    }

    [HttpPost("/api/student/save-quiz-state")]
    public async Task<IActionResult> SaveQuizState([FromBody] SaveQuizStateDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var userExam = await _db.UserExams
            .Include(ue => ue.Exam)
            .FirstOrDefaultAsync(ue => ue.UserExamId == dto.UserExamId && ue.UserId == userId);
        if (userExam?.ExamId == null) return NotFound();
        if (userExam.IsFinish == true) return BadRequest(new { error = "Bai kiem tra nay da duoc nop." });

        var normalizedAnswers = NormalizeAnswers(dto.Answers);
        await SyncUserAnswersAsync(userExam.UserExamId, normalizedAnswers, dto.TextAnswers);

        var session = await _db.QuizSessionStates.FirstOrDefaultAsync(s => s.UserExamId == userExam.UserExamId);
        if (session == null)
        {
            session = new QuizSessionState { UserExamId = userExam.UserExamId };
            _db.QuizSessionStates.Add(session);
        }

        session.CurrentQuestionIndex = Math.Max(dto.CurrentQuestionIndex, 0);
        session.RemainingSeconds = Math.Max(dto.RemainingSeconds, 0);
        session.AnsweredCount = normalizedAnswers.Count + (dto.TextAnswers?.Count ?? 0);
        session.SavedAnswersJson = JsonSerializer.Serialize(new { OptionAnswers = normalizedAnswers, TextAnswers = dto.TextAnswers });
        session.LastActivityAt = DateTime.Now;
        session.LastSavedAt = DateTime.Now;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            savedAt = session.LastSavedAt,
            answeredCount = session.AnsweredCount
        });
    }

    [HttpPost("/api/student/submit-quiz")]
    public async Task<IActionResult> SubmitQuiz([FromBody] SubmitQuizDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var userExam = await _db.UserExams
            .Include(ue => ue.Exam)
                .ThenInclude(e => e!.ExamQuestions)
                    .ThenInclude(eq => eq.Question)
                        .ThenInclude(q => q.QuestionOptions)
            .FirstOrDefaultAsync(ue => ue.UserExamId == dto.UserExamId && ue.UserId == userId);
        if (userExam?.Exam == null) return NotFound();

        var normalizedAnswers = NormalizeAnswers(dto.Answers);
        await SyncUserAnswersAsync(userExam.UserExamId, normalizedAnswers, dto.TextAnswers);

        var userAnswers = await _db.UserAnswers.Where(a => a.UserExamId == userExam.UserExamId).ToListAsync();
        var userAnswerMap = userAnswers.ToDictionary(a => a.QuestionId, a => a);

        decimal totalPoints = 0;
        decimal earnedPoints = 0;
        int correctCount = 0;
        foreach (var examQuestion in userExam.Exam.ExamQuestions)
        {
            var questionPoints = examQuestion.Points ?? 0;
            totalPoints += questionPoints;
            if (userAnswerMap.TryGetValue(examQuestion.QuestionId, out var answer) && answer.IsCorrect == true)
            {
                earnedPoints += questionPoints;
                correctCount++;
            }
        }

        var score = totalPoints > 0 
            ? Math.Round(earnedPoints / totalPoints * 100, 2) 
            : (userExam.Exam.ExamQuestions.Count > 0 ? Math.Round((decimal)correctCount / userExam.Exam.ExamQuestions.Count * 100, 2) : 0m);
        
        // Ensure we don't exceed 100% just in case
        if (score > 100) score = 100;
        
        if (dto.ForceZeroForCheating == true)
        {
            score = 0;
            userExam.IsCheated = true;

            try
            {
                var student = await _db.Users
                    .Include(u => u.Department)
                    .FirstOrDefaultAsync(u => u.UserId == userId);

                var examTitle = userExam.Exam?.ExamTitle ?? "Bài thi";
                var studentName = student?.FullName ?? student?.Username ?? "Học viên";
                var notifTitle = $"[GIAN LẬN - EXAM_ID:{userExam.ExamId} - USER_EXAM_ID:{userExam.UserExamId}] Học viên {studentName} đã bị đình chỉ làm {examTitle} do vi phạm quy chế.";
                
                if (notifTitle.Length > 255) notifTitle = notifTitle.Substring(0, 252) + "...";


                // 1. Notify Department Manager
                if (student?.Department?.ManagerId.HasValue == true)
                {
                    _db.Notifications.Add(new Notification
                    {
                        UserId = student.Department.ManagerId.Value,
                        Title = notifTitle,
                        IsRead = false
                    });
                }

                // 2. Notify Training Center
                var managers = await _db.Users
                    .Where(u => u.IsItadmin == true || u.IsDeptAdmin == true || u.Roles.Any(r => r.RoleName != null && (r.RoleName.Contains("HR") || r.RoleName.Contains("MANAGER") || r.RoleName.Contains("ADMIN"))))
                    .Select(u => u.UserId)
                    .ToListAsync();

                foreach (var mId in managers)
                {
                    if (student?.Department?.ManagerId.HasValue == true && mId == student.Department.ManagerId.Value)
                        continue;

                    _db.Notifications.Add(new Notification
                    {
                        UserId = mId,
                        Title = notifTitle,
                        IsRead = false
                    });
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send cheating suspension notification to manager/training center");
            }
        }

        userExam.Score = score;
        userExam.IsFinish = true;
        userExam.EndTime = DateTime.Now;

        var state = await _db.QuizSessionStates.FirstOrDefaultAsync(s => s.UserExamId == userExam.UserExamId);
        if (state == null)
        {
            state = new QuizSessionState { UserExamId = userExam.UserExamId };
            _db.QuizSessionStates.Add(state);
        }

        state.CurrentQuestionIndex = Math.Max(dto.CurrentQuestionIndex, 0);
        state.RemainingSeconds = Math.Max(dto.RemainingSeconds, 0);
        state.AnsweredCount = normalizedAnswers.Count + (dto.TextAnswers?.Count ?? 0);
        state.SavedAnswersJson = JsonSerializer.Serialize(new { OptionAnswers = normalizedAnswers, TextAnswers = dto.TextAnswers });
        state.LastActivityAt = DateTime.Now;
        state.LastSavedAt = DateTime.Now;
        state.SubmittedAt = DateTime.Now;

        await _db.SaveChangesAsync();

        // Cập nhật lại tiến độ tổng quát (bao gồm cả bài thi vừa xong)
        if (userExam.Exam?.CourseId != null)
        {
            await RecalculateEnrollmentProgressAsync(userId.Value, userExam.Exam.CourseId.Value);
            await _db.SaveChangesAsync();

            // Kiểm tra cấp chứng chỉ sau khi nộp bài thi
            await CheckAndIssueCertificateAsync(userId.Value, userExam.Exam.CourseId.Value);
        }

        return Ok(new { success = true, userExamId = userExam.UserExamId, score });
    }

    [HttpGet("/api/student/quiz-results/{userExamId}")]
    public async Task<IActionResult> QuizResultData(int userExamId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var userExam = await _db.UserExams
            .Include(ue => ue.Exam)
                .ThenInclude(e => e!.Course)
            .Include(ue => ue.Exam)
                .ThenInclude(e => e!.ExamQuestions)
                    .ThenInclude(eq => eq.Question)
                        .ThenInclude(q => q.QuestionOptions)
            .FirstOrDefaultAsync(ue => ue.UserExamId == userExamId && ue.UserId == userId);
        if (userExam?.Exam == null) return NotFound();
        
        // Check permission: either course enrollment, targeting department, or global.
        bool hasAccess = false;
        var exam = userExam.Exam;
        if (exam.CourseId.HasValue && exam.CourseId.Value > 0)
        {
            var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == exam.CourseId.Value);
            if (isEnrolled) hasAccess = true;
        }
        else if (exam.TargetDepartmentId.HasValue && exam.TargetDepartmentId.Value > 0)
        {
            var user = await _db.Users.FindAsync(userId.Value);
            if (user != null && user.DepartmentId == exam.TargetDepartmentId.Value)
            {
                hasAccess = true;
            }
        }
        else if (!exam.CourseId.HasValue && !exam.TargetDepartmentId.HasValue)
        {
            hasAccess = true;
        }

        if (!hasAccess)
        {
            return Forbid();
        }

        var enrollment = exam.CourseId.HasValue 
            ? await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == exam.CourseId.Value)
            : null;

        var answers = await _db.UserAnswers.Where(a => a.UserExamId == userExamId).ToListAsync();
        var answerMap = answers.ToDictionary(a => a.QuestionId, a => a);

        decimal totalPoints = 0;
        decimal correctPoints = 0;
        var details = new List<object>();
        var correctCount = 0;
        var incorrectCount = 0;
        var unansweredCount = 0;

        foreach (var examQuestion in userExam.Exam.ExamQuestions.OrderBy(eq => eq.QuestionId))
        {
            totalPoints += examQuestion.Points ?? 0;
            answerMap.TryGetValue(examQuestion.QuestionId, out var answer);
            var selectedOptionId = answer?.OptionId;
            var correctOption = examQuestion.Question.QuestionOptions.FirstOrDefault(o => o.IsCorrect == true);
            var isCorrect = answer?.IsCorrect == true;
            var isAnswered = selectedOptionId.HasValue || !string.IsNullOrWhiteSpace(answer?.TextResponse);

            if (isCorrect)
            {
                correctCount++;
                correctPoints += examQuestion.Points ?? 0;
            }
            else if (isAnswered)
            {
                incorrectCount++;
            }
            else
            {
                unansweredCount++;
            }

            details.Add(new
            {
                questionId = examQuestion.QuestionId,
                questionText = examQuestion.Question.QuestionText,
                questionType = examQuestion.Question.QuestionType ?? "MultipleChoice",
                points = examQuestion.Points ?? 0,
                isCorrect,
                isAnswered,
                selectedOptionId,
                selectedTextResponse = answer?.TextResponse,
                correctOptionId = correctOption?.OptionId,
                correctOptionText = examQuestion.Question.QuestionType == "FillInTheBlank"
                    ? string.Join(", ", examQuestion.Question.QuestionOptions.Where(o => o.IsCorrect == true).Select(o => o.OptionText))
                    : correctOption?.OptionText,
                options = examQuestion.Question.QuestionOptions.OrderBy(o => o.OptionId).Select(o => new
                {
                    optionId = o.OptionId,
                    optionText = o.OptionText,
                    isCorrect = o.IsCorrect,
                    isSelected = selectedOptionId == o.OptionId
                })
            });
        }

        var currentScore = userExam.Score ?? 0;
        var threshold = userExam.Exam.PassScore ?? 50;
        var passedExam = currentScore >= threshold;

        object evaluationObj = null;
        if (exam.CourseId.HasValue && enrollment != null)
        {
            var finishedScores = await _db.UserExams
                .Include(ue => ue.Exam)
                .Where(ue => ue.UserId == userId && ue.Exam != null && ue.Exam.CourseId == exam.CourseId.Value && ue.IsFinish == true)
                .Select(ue => ue.Score ?? 0)
                .ToListAsync();

            var evaluation = BuildCourseEvaluation(enrollment.ProgressPercent ?? 0, finishedScores);
            evaluationObj = new
            {
                progressWeight = 40,
                quizWeight = 60,
                lessonCompletionPercent = evaluation.ProgressPercent,
                quizAverage = evaluation.QuizAverage,
                weightedScore = evaluation.WeightedScore,
                ranking = evaluation.Ranking,
                isPassed = evaluation.IsPassed,
                note = evaluation.Note
            };
        }
        else
        {
            evaluationObj = new
            {
                progressWeight = 0,
                quizWeight = 100,
                lessonCompletionPercent = 100m,
                quizAverage = currentScore,
                weightedScore = currentScore,
                ranking = currentScore >= threshold ? "Đạt" : "Không đạt",
                isPassed = passedExam,
                note = "Bài thi kiểm tra đột xuất/đánh giá bộ phận"
            };
        }

        return Json(new
        {
            userExamId = userExam.UserExamId,
            courseId = userExam.Exam.CourseId,
            courseTitle = userExam.Exam.Course?.Title ?? "Khoa hoc",
            examId = userExam.ExamId,
            examTitle = userExam.Exam.ExamTitle ?? "Bai kiem tra",
            score = currentScore,
            isPassed = passedExam,
            passScore = threshold,
            startTime = userExam.StartTime,
            endTime = userExam.EndTime,
            questions = details,
            totalQuestions = userExam.Exam.ExamQuestions.Count,
            correctCount,
            incorrectCount,
            unansweredCount,
            totalPoints,
            correctPoints,
            evaluation = evaluationObj,
            details,
            isCheated = userExam.IsCheated ?? false
        });
    }

    // ============================================================
    // API: L?CH S? THI (ALL EXAM ATTEMPTS)
    // ============================================================
    [HttpGet("/api/student/exam-history")]
    public async Task<IActionResult> ExamHistory()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var history = await _db.UserExams
            .Include(ue => ue.Exam)
                .ThenInclude(e => e!.Course)
            .Where(ue => ue.UserId == userId)
            .OrderByDescending(ue => ue.StartTime)
            .Select(ue => new
            {
                userExamId = ue.UserExamId,
                examTitle = ue.Exam != null ? ue.Exam.ExamTitle : "N/A",
                courseTitle = ue.Exam != null && ue.Exam.Course != null ? ue.Exam.Course.Title : "N/A",
                courseId = ue.Exam != null ? ue.Exam.CourseId : null,
                score = ue.Score ?? 0,
                passScore = ue.Exam != null ? (ue.Exam.PassScore ?? 50) : 50,
                isPassed = (ue.Score ?? 0) >= (ue.Exam != null ? (ue.Exam.PassScore ?? 50) : 50),
                isFinish = ue.IsFinish ?? false,
                startTime = ue.StartTime,
                endTime = ue.EndTime
            })
            .ToListAsync();

        return Json(history);
    }

    // ============================================================
    // AI PROCTORING & ANTI-CHEAT ENDPOINTS
    // ============================================================

    public class ProctoringAnalysisDto
    {
        public string ReferencePhoto { get; set; } = "";
        public string CurrentPhoto { get; set; } = "";
    }

    [HttpPost("/api/student/analyze-proctoring")]
    public async Task<IActionResult> AnalyzeProctoring([FromBody] ProctoringAnalysisDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        if (string.IsNullOrEmpty(dto.CurrentPhoto))
        {
            return BadRequest(new { error = "Current photo is required." });
        }

        var resultJson = await CallGeminiProctoringAsync(dto.ReferencePhoto, dto.CurrentPhoto);
        return Content(resultJson, "application/json");
    }

    [HttpPost("/api/student/cheating-report")]
    public async Task<IActionResult> SaveCheatingReport(
        [FromForm] int userExamId,
        [FromForm] string violationType,
        [FromForm] string? aiAnalysisResult,
        [FromForm] Microsoft.AspNetCore.Http.IFormFile? screenVideo,
        [FromForm] Microsoft.AspNetCore.Http.IFormFile? cameraVideo)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var userExam = await _db.UserExams
            .Include(ue => ue.Exam)
            .FirstOrDefaultAsync(ue => ue.UserExamId == userExamId && ue.UserId == userId);
        
        if (userExam == null) return NotFound(new { error = "User exam session not found." });

        var student = await _db.Users
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        string? localScreenPath = null;
        string? localCameraPath = null;
        string? driveScreenUrl = null;
        string? driveCameraUrl = null;

        var uploadsDir = Path.Combine(_env.WebRootPath, "uploads", "cheating_videos");
        if (!Directory.Exists(uploadsDir))
        {
            Directory.CreateDirectory(uploadsDir);
        }

        var timestamp = DateTime.Now.ToString("yyyyMMdd_HHmmss");

        if (screenVideo != null && screenVideo.Length > 0)
        {
            var fileName = $"screen_userexam_{userExamId}_{timestamp}.webm";
            var filePath = Path.Combine(uploadsDir, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await screenVideo.CopyToAsync(stream);
            }
            localScreenPath = $"/uploads/cheating_videos/{fileName}";

            try
            {
                var fileBytes = await System.IO.File.ReadAllBytesAsync(filePath);
                driveScreenUrl = await UploadToGoogleDriveAsync(fileBytes, fileName, "video/webm", "1mxWbVHXecor26fs3R0IkLkpsO2utXB5u");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to upload screen video to Google Drive");
            }
        }

        if (cameraVideo != null && cameraVideo.Length > 0)
        {
            var fileName = $"camera_userexam_{userExamId}_{timestamp}.webm";
            var filePath = Path.Combine(uploadsDir, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await cameraVideo.CopyToAsync(stream);
            }
            localCameraPath = $"/uploads/cheating_videos/{fileName}";

            try
            {
                var fileBytes = await System.IO.File.ReadAllBytesAsync(filePath);
                driveCameraUrl = await UploadToGoogleDriveAsync(fileBytes, fileName, "video/webm", "19OsZeuJcBabEDa_c8-THdln9_yjpV3m1");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to upload camera video to Google Drive");
            }
        }

        var log = new ExamCheatingLog
        {
            UserExamId = userExamId,
            UserId = userId,
            ExamId = userExam.ExamId,
            ViolationType = violationType,
            Timestamp = DateTime.Now,
            AIAnalysisResult = aiAnalysisResult ?? "Không có kết quả phân tích AI",
            LocalScreenVideoPath = localScreenPath,
            LocalCameraVideoPath = localCameraPath,
            GoogleDriveScreenVideoUrl = driveScreenUrl,
            GoogleDriveCameraVideoUrl = driveCameraUrl
        };

        _db.ExamCheatingLogs.Add(log);
        await _db.SaveChangesAsync();

        // --- NEW: NOTIFY MANAGER & TRAINING CENTER (HR/MANAGERS) ---
        try
        {
            var examTitle = userExam.Exam?.ExamTitle ?? "Bài thi";
            var studentName = student?.FullName ?? student?.Username ?? "Học viên";
            var violationText = violationType == "TabSwitch" ? "Chuyển tab / Ẩn trang" :
                                 violationType == "ExitFullscreen" ? "Thoát toàn màn hình" :
                                 violationType == "WindowBlur" ? "Rời tiêu điểm cửa sổ" :
                                 violationType == "StopScreenSharing" ? "Tắt chia sẻ màn hình" :
                                 violationType == "AI_Face_Check_Violation" ? "Nghi vấn Camera (AI)" : violationType;

            var notifTitle = $"Cảnh báo: Nhân viên {studentName} ({(student?.Department?.DepartmentName ?? "N/A")}) gian lận bài thi '{examTitle}' (Lỗi: {violationText}).";
            if (notifTitle.Length > 255) notifTitle = notifTitle.Substring(0, 252) + "...";

            int currentMaxId = 0;
            if (await _db.Notifications.AnyAsync())
            {
                currentMaxId = await _db.Notifications.MaxAsync(n => n.Id);
            }

            // 1. Notify Department Manager (Trưởng phòng)
            if (student?.Department?.ManagerId.HasValue == true)
            {
                currentMaxId++;
                _db.Notifications.Add(new Notification
                {
                    Id = currentMaxId,
                    UserId = student.Department.ManagerId.Value,
                    Title = notifTitle,
                    IsRead = false
                });
            }

            // 2. Notify Training Center (Managers / HR admins / IT admins)
            var managers = await _db.Users
                .Where(u => u.IsItadmin == true || u.IsDeptAdmin == true || u.Roles.Any(r => r.RoleName != null && (r.RoleName.Contains("HR") || r.RoleName.Contains("MANAGER") || r.RoleName.Contains("ADMIN"))))
                .Select(u => u.UserId)
                .ToListAsync();

            foreach (var mId in managers)
            {
                if (student?.Department?.ManagerId.HasValue == true && mId == student.Department.ManagerId.Value)
                    continue;

                currentMaxId++;
                _db.Notifications.Add(new Notification
                {
                    Id = currentMaxId,
                    UserId = mId,
                    Title = notifTitle,
                    IsRead = false
                });
            }

            await _db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send cheating notification to manager/training center");
        }

        return Ok(new { success = true, logId = log.CheatingLogId, localScreenPath, localCameraPath, driveScreenUrl, driveCameraUrl });
    }

    private static string CleanBase64(string base64)
    {
        if (string.IsNullOrEmpty(base64)) return "";
        var commaIndex = base64.IndexOf(',');
        if (commaIndex >= 0)
        {
            return base64.Substring(commaIndex + 1);
        }
        return base64;
    }

    private async Task<string> CallGeminiProctoringAsync(string referenceBase64, string currentBase64)
    {
        var config = HttpContext.RequestServices.GetRequiredService<IConfiguration>();
        var apiKey = config["GeminiAI:ApiKey"];
        var model = config["GeminiAI:Model"] ?? "gemini-1.5-flash";

        if (string.IsNullOrEmpty(apiKey))
        {
            return "{\"status\":\"Normal\",\"reason\":\"Mock: Gemini API Key is missing. Simulation mode bypass.\"}";
        }

        try
        {
            using var client = new HttpClient();
            var url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";

            var cleanRef = CleanBase64(referenceBase64);
            var cleanCur = CleanBase64(currentBase64);

            var prompt = @"Bạn là hệ thống Giám thị AI giám sát thi cử trực tuyến.
Hãy phân tích ảnh camera để phát hiện gian lận.
Ảnh 1 (nếu được cung cấp) là ảnh Selfie gốc lúc bắt đầu bài thi (tham chiếu).
Ảnh 2 (hoặc duy nhất nếu chỉ có 1 ảnh) là ảnh chụp hiện tại trong lúc thi.

Nhiệm vụ của bạn:
1. Đếm số người xuất hiện trong ảnh chụp hiện tại. Nếu có 0 người (vắng mặt) hoặc nhiều hơn 1 người (có người đứng kế bên chỉ bài), đây là hành vi nghi vấn gian lận.
2. Kiểm tra xem người trong ảnh hiện tại có phải là người trong ảnh tham chiếu hay không (nếu có ảnh tham chiếu).
3. Đánh giá mức độ nghi vấn. Trả về trạng thái:
   - 'Normal': Mọi thứ bình thường (chỉ có đúng 1 khuôn mặt, khớp với ảnh tham chiếu và đang tập trung làm bài).
   - 'Suspicious' hoặc 'Violation': Có dấu hiệu bất thường (không có người, có 2 người trở lên, khuôn mặt khác, hoặc có người đứng kế bên chỉ bài).

Bắt buộc trả về kết quả dưới định dạng JSON thô duy nhất, không dùng code block markdown, cực kỳ nghiêm ngặt như mẫu sau:
{
  ""status"": ""Normal"" hoặc ""Suspicious"" hoặc ""Violation"",
  ""personCount"": 1,
  ""isSamePerson"": true,
  ""reason"": ""Mô tả ngắn gọn lý do bằng tiếng Việt""
}";

            var partsList = new List<object>
            {
                new { text = prompt }
            };

            if (!string.IsNullOrEmpty(cleanRef))
            {
                partsList.Add(new { inlineData = new { mimeType = "image/jpeg", data = cleanRef } });
            }

            if (!string.IsNullOrEmpty(cleanCur))
            {
                partsList.Add(new { inlineData = new { mimeType = "image/jpeg", data = cleanCur } });
            }

            var requestBody = new
            {
                contents = new[]
                {
                    new { parts = partsList.ToArray() }
                }
            };

            var requestJson = JsonSerializer.Serialize(requestBody);
            var content = new StringContent(requestJson, Encoding.UTF8, "application/json");
            var response = await client.PostAsync(url, content);

            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync();
                return $"{{\"status\":\"Normal\",\"reason\":\"Gemini API error: {err}. Safe fallback to Normal.\"}}";
            }

            var responseJson = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(responseJson);
            var textResult = doc.RootElement
                                .GetProperty("candidates")[0]
                                .GetProperty("content")
                                .GetProperty("parts")[0]
                                .GetProperty("text")
                                .GetString();

            if (string.IsNullOrEmpty(textResult))
            {
                return "{\"status\":\"Normal\",\"reason\":\"No content from Gemini API\"}";
            }

            var cleanJson = textResult.Trim();
            if (cleanJson.StartsWith("```"))
            {
                var match = Regex.Match(cleanJson, @"```(?:json)?\s*([\s\S]*?)\s*```");
                if (match.Success)
                {
                    cleanJson = match.Groups[1].Value.Trim();
                }
            }

            return cleanJson;
        }
        catch (Exception ex)
        {
            return $"{{\"status\":\"Normal\",\"reason\":\"Error calling Gemini: {ex.Message}. Falling back to normal.\"}}";
        }
    }

    private async Task<string?> UploadToGoogleDriveAsync(byte[] fileBytes, string fileName, string contentType, string folderId)
    {
        string? serviceAccountJson = null;
        try
        {
            var setting = await _db.SystemSettings.FirstOrDefaultAsync(s => s.SettingKey == "GoogleDriveServiceAccountJson");
            serviceAccountJson = setting?.SettingValue;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to read GoogleDriveServiceAccountJson from SystemSettings database table");
        }

        if (string.IsNullOrEmpty(serviceAccountJson))
        {
            _logger.LogWarning("Google Drive Service Account JSON is not configured in SystemSettings. Saving locally only.");
            return null;
        }

        try
        {
            using var credentialDoc = JsonDocument.Parse(serviceAccountJson);
            var root = credentialDoc.RootElement;
            var clientEmail = root.GetProperty("client_email").GetString();
            var privateKeyPem = root.GetProperty("private_key").GetString();
            var tokenUri = root.GetProperty("token_uri").GetString();

            if (string.IsNullOrEmpty(clientEmail) || string.IsNullOrEmpty(privateKeyPem) || string.IsNullOrEmpty(tokenUri))
            {
                throw new Exception("Invalid Google Service Account JSON structure.");
            }

            var headerJson = "{\"alg\":\"RS256\",\"typ\":\"JWT\"}";
            var nowSeconds = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var payloadJson = $"{{\"iss\":\"{clientEmail}\",\"scope\":\"https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/drive.file\",\"aud\":\"{tokenUri}\",\"exp\":{nowSeconds + 3600},\"iat\":{nowSeconds}}}";

            var headerBase64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(headerJson)).Replace("+", "-").Replace("/", "_").Replace("=", "");
            var payloadBase64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(payloadJson)).Replace("+", "-").Replace("/", "_").Replace("=", "");

            var signatureSource = $"{headerBase64}.{payloadBase64}";
            var signatureSourceBytes = Encoding.UTF8.GetBytes(signatureSource);

            byte[] signatureBytes;
            using (var rsa = RSA.Create())
            {
                rsa.ImportFromPem(privateKeyPem);
                signatureBytes = rsa.SignData(signatureSourceBytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            }

            var signatureBase64 = Convert.ToBase64String(signatureBytes).Replace("+", "-").Replace("/", "_").Replace("=", "");
            var assertion = $"{signatureSource}.{signatureBase64}";

            using var httpClient = new HttpClient();
            var exchangeContent = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                { "grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer" },
                { "assertion", assertion }
            });

            var tokenResponse = await httpClient.PostAsync(tokenUri, exchangeContent);
            if (!tokenResponse.IsSuccessStatusCode)
            {
                var tokenErr = await tokenResponse.Content.ReadAsStringAsync();
                throw new Exception($"Failed to exchange JWT assertion for token: {tokenErr}");
            }

            var tokenResponseJson = await tokenResponse.Content.ReadAsStringAsync();
            using var tokenDoc = JsonDocument.Parse(tokenResponseJson);
            var accessToken = tokenDoc.RootElement.GetProperty("access_token").GetString();

            if (string.IsNullOrEmpty(accessToken))
            {
                throw new Exception("Access token was empty.");
            }

            httpClient.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);

            var metadata = new
            {
                name = fileName,
                parents = new[] { folderId }
            };

            var multipartContent = new MultipartContent("related");
            
            var metadataContent = new StringContent(JsonSerializer.Serialize(metadata), Encoding.UTF8, "application/json");
            multipartContent.Add(metadataContent);
            
            var fileContent = new ByteArrayContent(fileBytes);
            fileContent.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(contentType);
            multipartContent.Add(fileContent);

            var uploadUrl = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
            var uploadResponse = await httpClient.PostAsync(uploadUrl, multipartContent);

            if (!uploadResponse.IsSuccessStatusCode)
            {
                var uploadErr = await uploadResponse.Content.ReadAsStringAsync();
                throw new Exception($"Upload failed: {uploadErr}");
            }

            var uploadResponseJson = await uploadResponse.Content.ReadAsStringAsync();
            using var uploadDoc = JsonDocument.Parse(uploadResponseJson);
            var fileId = uploadDoc.RootElement.GetProperty("id").GetString();

            return $"https://drive.google.com/file/d/{fileId}/view?usp=drivesdk";
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to upload to Google Drive");
            return null;
        }
    }

}
