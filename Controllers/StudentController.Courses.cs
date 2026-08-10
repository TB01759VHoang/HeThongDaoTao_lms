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


    [HttpGet("/api/student/courses")]
    public async Task<IActionResult> Courses(string? search, int? categoryId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var departmentId = GetCurrentDepartmentId();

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
                            var notification = new Notification
                            {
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
            Console.WriteLine($"ERROR: Failed to save overdue notifications in Courses: {ex.Message}\n{ex.InnerException?.Message}");
        }

        try
        {
            int uid = userId.Value; // Dùng int (non-nullable) để EF Core translate được sang SQL
            var query = ApplyStudentCourseScope(_db.Courses
                .Include(c => c.Category)
                .Include(c => c.Enrollments.Where(e => e.UserId == uid))
                .Include(c => c.Exams)
                .Include(c => c.TrainingAssignments.Where(ta => ta.UserId == uid)), uid, departmentId);

            if (!string.IsNullOrWhiteSpace(search))
            {
                query = query.Where(c => c.Title != null && c.Title.Contains(search));
            }

            if (categoryId.HasValue)
            {
                query = query.Where(c => c.CategoryId == categoryId);
            }

            // Lấy danh sách các bài thi mà học viên này đã gian lận (vi phạm >= 3 lần)
            var cheatedExamIds = await _db.ExamCheatingLogs
                .Where(log => log.UserId == uid && log.ExamId.HasValue)
                .GroupBy(log => log.UserExamId)
                .Where(g => g.Count() >= 3)
                .Select(g => g.First().ExamId!.Value)
                .ToListAsync();

            var cheatedCourseIds = await _db.Exams
                .Where(e => e.CourseId.HasValue && (cheatedExamIds.Contains(e.ExamId) || e.UserExams.Any(ue => ue.UserId == uid && ue.IsCheated == true)))
                .Select(e => e.CourseId!.Value)
                .Distinct()
                .ToListAsync();

            var coursesList = await query.ToListAsync();
            var courses = coursesList.Select(c => {
                var progressVal = c.Enrollments.Where(e => e.UserId == uid).Select(e => e.ProgressPercent).FirstOrDefault() ?? 0;
                var isOverdue = c.TrainingAssignments.Any(ta => ta.UserId == uid && ta.DueDate.HasValue && ta.DueDate.Value < DateTime.Now) && progressVal < 100;
                var isCheatedLocked = cheatedCourseIds.Contains(c.CourseId);

                return new
                {
                    courseId = c.CourseId,
                    courseCode = c.CourseCode,
                    title = c.Title,
                    description = c.Description,
                    category = c.Category != null ? c.Category.CategoryName : "Chung",
                    isMandatory = c.IsMandatory,
                    thumbnail = c.Thumbnail,
                    status = c.Status,
                    enrolled = c.Enrollments.Any(e => e.UserId == uid),
                    progress = progressVal,
                    quizCount = c.Exams.Count,
                    dueDate = c.TrainingAssignments.Where(ta => ta.UserId == uid).Select(ta => ta.DueDate).FirstOrDefault(),
                    isLocked = isOverdue || isCheatedLocked
                };
            }).ToList();

            return Json(courses);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"ERROR /api/student/courses: {ex.Message}\n{ex.InnerException?.Message}\n{ex.StackTrace}");
            return StatusCode(500, new { error = "Loi Courses: " + ex.Message, inner = ex.InnerException?.Message });
        }
    }




    [HttpGet("/api/student/courses/{id}")]
    public async Task<IActionResult> CourseDetails(int id)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var departmentId = GetCurrentDepartmentId();

        var course = await ApplyStudentCourseScope(_db.Courses
            .Include(c => c.Category)
            .Include(c => c.CourseModules)
                .ThenInclude(m => m.Lessons)
            .Include(c => c.Exams)
            .Include(c => c.Enrollments.Where(e => e.UserId == userId))
            .Include(c => c.TrainingAssignments.Where(ta => ta.UserId == userId)), userId.Value, departmentId)
            .FirstOrDefaultAsync(c => c.CourseId == id);

        if (course == null) return NotFound();

        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.CourseId == id && e.UserId == userId);
        var progress = course.Enrollments.FirstOrDefault()?.ProgressPercent ?? 0;
        var dueDate = course.TrainingAssignments.FirstOrDefault()?.DueDate;

        // Kiểm tra xem khóa học có bị khóa do gian lận không
        var examIdsForCheating = await _db.Exams.Where(e => e.CourseId == id).Select(e => e.ExamId).ToListAsync();
        var isCheatedLockedForDetail = await _db.ExamCheatingLogs
            .Where(log => log.UserId == userId && log.ExamId.HasValue && examIdsForCheating.Contains(log.ExamId.Value))
            .GroupBy(log => log.UserExamId)
            .AnyAsync(g => g.Count() >= 3);

        var isOverdueForDetail = course.TrainingAssignments.Any(ta => ta.UserId == userId && ta.DueDate.HasValue && ta.DueDate.Value < DateTime.Now) && progress < 100;

        return Json(new
        {
            courseId = course.CourseId,
            title = course.Title,
            description = course.Description,
            category = course.Category?.CategoryName ?? "Chung",
            isMandatory = course.IsMandatory,
            thumbnail = course.Thumbnail,
            enrolled = isEnrolled,
            progress = progress,
            dueDate = dueDate,
            totalModules = course.CourseModules.Count,
            totalLessons = course.CourseModules.SelectMany(m => m.Lessons).Count(),
            totalQuizzes = course.Exams.Count,
            isLocked = isOverdueForDetail || isCheatedLockedForDetail
        });
    }

    [HttpPost("/api/student/enroll")]
    public async Task<IActionResult> Enroll([FromBody] int courseId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var departmentId = GetCurrentDepartmentId();

        var existing = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (existing != null) return BadRequest(new { error = "Ban da dang ky khoa hoc nay roi." });

        // Kiểm tra gian lận thi cử
        var examIdsForEnroll = await _db.Exams.Where(e => e.CourseId == courseId).Select(e => e.ExamId).ToListAsync();
        var hasCheatedForEnroll = await _db.ExamCheatingLogs
            .Where(log => log.UserId == userId && log.ExamId.HasValue && examIdsForEnroll.Contains(log.ExamId.Value))
            .GroupBy(log => log.UserExamId)
            .AnyAsync(g => g.Count() >= 3);

        if (hasCheatedForEnroll)
        {
            return BadRequest(new { error = "Khóa học này đã bị khóa do tài khoản vi phạm quy chế thi (gian lận từ 3 lần trở lên)." });
        }

        var course = await ApplyStudentCourseScope(_db.Courses
            .Include(c => c.Enrollments.Where(e => e.UserId == userId))
            .Include(c => c.TrainingAssignments.Where(ta => ta.UserId == userId)), userId.Value, departmentId)
            .FirstOrDefaultAsync(c => c.CourseId == courseId);
        if (course == null) return NotFound();

        var enrollment = new Enrollment
        {
            UserId = userId.Value,
            CourseId = courseId,
            EnrollDate = DateTime.Now,
            ProgressPercent = 0,
            Status = "NotStarted"
        };
        _db.Enrollments.Add(enrollment);
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    [HttpGet("/Student/Learn/{courseId}")]
    public async Task<IActionResult> Learn(int courseId)
    {
        var auth = RequireAuth();
        if (auth != null) return auth;

        var userId = GetCurrentUserId();
        var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (enrollment == null) return RedirectToAction("Index", "Student");

        // Kiểm tra xem khóa học có quá hạn và bị khóa hay không
        var assignment = await _db.TrainingAssignments.FirstOrDefaultAsync(ta => ta.UserId == userId && ta.CourseId == courseId);
        if (assignment != null && assignment.DueDate.HasValue && assignment.DueDate.Value < DateTime.Now)
        {
            var progress = enrollment.ProgressPercent ?? 0;
            if (progress < 100)
            {
                TempData["ErrorMessage"] = "Khóa học này đã quá hạn hoàn thành và bị khóa. Vui lòng liên hệ Trưởng phòng để được mở lại/gia hạn.";
                return RedirectToAction("Index", "Student");
            }
        }

        // Kiểm tra xem học viên có bị khóa do gian lận thi cử (vi phạm từ 3 lần trở lên) hay không
        var examIds = await _db.Exams.Where(e => e.CourseId == courseId).Select(e => e.ExamId).ToListAsync();
        var hasCheated = await _db.ExamCheatingLogs
            .Where(log => log.UserId == userId && log.ExamId.HasValue && examIds.Contains(log.ExamId.Value))
            .GroupBy(log => log.UserExamId)
            .AnyAsync(g => g.Count() >= 3);

        if (hasCheated)
        {
            TempData["ErrorMessage"] = "Khóa học này đã bị khóa do tài khoản vi phạm quy chế thi (gian lận từ 3 lần trở lên). Vui lòng liên hệ Trưởng phòng để được hỗ trợ mở khóa.";
            return RedirectToAction("Index", "Student");
        }

        var course = await _db.Courses.FindAsync(courseId);
        if (course == null) return NotFound();

        ViewBag.CourseId = courseId;
        ViewBag.CourseTitle = course.Title;
        // Tự động tính toán lại tiến độ để đảm bảo luôn chính xác khi mở trang
        ViewBag.Progress = await RecalculateEnrollmentProgressAsync(userId ?? 0, courseId);

        return View();
    }

    [HttpGet("/api/student/curriculum/{courseId}")]
    public async Task<IActionResult> Curriculum(int courseId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        // Kiểm tra xem có bị khóa do gian lận không
        var examIds = await _db.Exams.Where(e => e.CourseId == courseId).Select(e => e.ExamId).ToListAsync();
        var hasCheated = await _db.ExamCheatingLogs
            .Where(log => log.UserId == userId && log.ExamId.HasValue && examIds.Contains(log.ExamId.Value))
            .GroupBy(log => log.UserExamId)
            .AnyAsync(g => g.Count() >= 3);

        if (hasCheated)
        {
            return Forbid();
        }

        var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (enrollment == null)
        {
            var hasAssignment = await _db.TrainingAssignments.AnyAsync(ta => ta.UserId == userId && ta.CourseId == courseId);
            if (hasAssignment)
            {
                enrollment = new Enrollment
                {
                    UserId = userId.Value,
                    CourseId = courseId,
                    EnrollDate = DateTime.Now,
                    ProgressPercent = 0,
                    Status = "NotStarted"
                };
                _db.Enrollments.Add(enrollment);
                await _db.SaveChangesAsync();
            }
            else
            {
                return Forbid();
            }
        }

        // Luôn tính toán lại tiến độ để đồng bộ tuyệt đối giữa Dashboard và Learn
        await RecalculateEnrollmentProgressAsync(userId.Value, courseId);
        await _db.SaveChangesAsync();

        // Kiểm tra và cấp chứng chỉ nếu đủ điều kiện
        await CheckAndIssueCertificateAsync(userId.Value, courseId);

        var departmentId = GetCurrentDepartmentId();

        var completedLessonIds = await _db.UserLessonLogs
            .Where(l => l.UserId == userId && l.Status == "Completed" && l.LessonId.HasValue)
            .Select(l => l.LessonId!.Value)
            .ToListAsync();

        var modulesList = await _db.CourseModules
            .Include(m => m.Lessons)
            .Where(m => m.CourseId == courseId)
            .OrderBy(m => m.SortOrder)
            .ToListAsync();

        var courseExams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .ToListAsync();

        var courseExamIds = courseExams.Select(ce => ce.ExamId).ToList();

        var userExams = await _db.UserExams
            .Where(ue => ue.UserId == userId && ue.IsFinish == true && ue.ExamId.HasValue && courseExamIds.Contains(ue.ExamId.Value))
            .ToListAsync();

        // Calculate locks
        var moduleLocks = new Dictionary<int, (bool IsLocked, string Reason)>();
        for (int i = 0; i < modulesList.Count; i++)
        {
            var currentMod = modulesList[i];
            bool isLocked = false;
            string lockReason = "";

            // Check previous modules
            for (int j = 0; j < i; j++)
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
                        var hasCheatedOnPrev = userExams.Any(ue => ue.ExamId == prevModExam.ExamId && ue.IsCheated == true);
                        if (!hasCheatedOnPrev)
                        {
                            isLocked = true;
                            lockReason = $"Cần hoàn thành bài thi '{prevModExam.ExamTitle}' của chương trước đạt {passScore}%";
                            break;
                        }
                    }
                }
            }
            moduleLocks[currentMod.ModuleId] = (isLocked, lockReason);
        }

        var modules = modulesList.Select(m => {
            var lockInfo = moduleLocks.TryGetValue(m.ModuleId, out var val) ? val : (false, "");
            return new
            {
                moduleId = m.ModuleId,
                title = m.Title,
                isLocked = lockInfo.Item1,
                lockReason = lockInfo.Item2,
                lessons = m.Lessons.OrderBy(l => l.SortOrder).Select(l => new
                {
                    lessonId = l.LessonId,
                    title = l.Title,
                    videoUrl = l.VideoUrl,
                    contentBody = l.ContentBody,
                    contentType = l.ContentType,
                    isCompleted = completedLessonIds.Contains((int)l.LessonId),
                    isLocked = lockInfo.Item1,
                    lockReason = lockInfo.Item2
                }).ToList()
            };
        }).ToList();

        var exams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .OrderBy(e => e.ExamId)
            .Select(e => new
            {
                examId = e.ExamId,
                moduleId = e.ModuleId,
                title = e.ExamTitle,
                durationMinutes = e.DurationMinutes ?? 30,
                passScore = e.PassScore ?? 50,
                questionCount = e.ExamQuestions.Count,
                maxAttempts = e.MaxAttempts,
                endDate = e.EndDate,
                attemptsCount = e.UserExams.Count(ue => ue.UserId == userId && ue.IsFinish == true),
                lastAttempt = e.UserExams
                    .Where(ue => ue.UserId == userId)
                    .OrderByDescending(ue => ue.StartTime)
                    .Select(ue => new
                    {
                        userExamId = ue.UserExamId,
                        score = ue.Score ?? 0,
                        isFinish = ue.IsFinish ?? false,
                        isCheated = ue.IsCheated ?? false,
                        startTime = ue.StartTime,
                        endTime = ue.EndTime
                    })
                    .FirstOrDefault()
            })
            .ToListAsync();

        // Cấu trúc lại để thêm isLocked và lockReason
        var mappedExams = exams.Select(e => {
            var dbExam = courseExams.FirstOrDefault(ce => ce.ExamId == e.examId);
            var isModuleLocked = false;
            var moduleLockReason = "";
            if (dbExam?.ModuleId != null && moduleLocks.TryGetValue(dbExam.ModuleId.Value, out var mLock))
            {
                isModuleLocked = mLock.IsLocked;
                moduleLockReason = mLock.Reason;
            }

            var hasCheated = dbExam?.UserExams.Any(ue => ue.UserId == userId && ue.IsCheated == true) ?? false;
            var isLocked = isModuleLocked || hasCheated || (e.maxAttempts != null && e.attemptsCount >= e.maxAttempts) || (e.endDate != null && DateTime.Now > e.endDate);
            var lockReason = "";
            if (isModuleLocked) lockReason = moduleLockReason;
            else if (hasCheated) lockReason = "Bài thi đã bị khóa do vi phạm quy chế";
            else if (e.endDate != null && DateTime.Now > e.endDate) lockReason = "Đã hết hạn làm bài";
            else if (e.maxAttempts != null && e.attemptsCount >= e.maxAttempts) lockReason = "Đã hết số lần làm bài tối đa";

            return new {
                e.examId,
                e.moduleId,
                e.title,
                e.durationMinutes,
                e.passScore,
                e.questionCount,
                e.maxAttempts,
                e.endDate,
                e.attemptsCount,
                e.lastAttempt,
                isLocked,
                lockReason,
                isCheated = hasCheated
            };
        }).ToList();

        // Tính điểm trung bình Quiz chính xác (tính cả những bài chưa làm là 0đ)
        var allExams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .Select(e => new { e.ExamId })
            .ToListAsync();

        var bestScores = new List<decimal>();
        foreach (var ex in allExams)
        {
            var bestScore = await _db.UserExams
                .Where(ue => ue.UserId == userId && ue.ExamId == ex.ExamId && ue.IsFinish == true)
                .OrderByDescending(ue => ue.Score)
                .Select(ue => ue.Score ?? 0)
                .FirstOrDefaultAsync();
            bestScores.Add(bestScore);
        }

        var evaluation = BuildCourseEvaluation(enrollment.ProgressPercent ?? 0, bestScores);

        return Json(new
        {
            debug = new { courseId, userId, modulesCount = modules.Count, examsCount = mappedExams.Count },
            modules,
            exams = mappedExams,
            progressPercent = enrollment.ProgressPercent ?? 0,
            evaluation = new
            {
                progressWeight = 40,
                quizWeight = 60,
                lessonCompletionPercent = evaluation.ProgressPercent,
                quizAverage = evaluation.QuizAverage,
                weightedScore = evaluation.WeightedScore,
                ranking = evaluation.Ranking,
                isPassed = evaluation.IsPassed,
                note = evaluation.Note
            }
        });
    }

    [HttpGet("/api/student/modules/{moduleId}/summary-ai")]
    public async Task<IActionResult> GetModuleSummaryAI(int moduleId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var module = await _db.CourseModules
            .Include(m => m.Lessons)
            .FirstOrDefaultAsync(m => m.ModuleId == moduleId);

        if (module == null) return NotFound();

        // Kiểm tra xem user có đang enroll khóa học chứa module này không
        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == module.CourseId);
        if (!isEnrolled) return Forbid();

        var lessonsText = string.Join("\n\n", module.Lessons.OrderBy(l => l.SortOrder).Select(l => 
            $"--- Bài: {l.Title} ---\n{l.ContentBody}"));

        var summary = await _aiService.SummarizeModuleAsync(module.Title ?? "Chương học", lessonsText);

        return Ok(new { summary });
    }

    [HttpPost("/api/student/complete-lesson")]
    public async Task<IActionResult> CompleteLesson([FromBody] int lessonId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var lesson = await _db.Lessons.Include(l => l.Module).FirstOrDefaultAsync(l => l.LessonId == lessonId);
        if (lesson?.Module?.CourseId == null) return NotFound();

        var log = await _db.UserLessonLogs.FirstOrDefaultAsync(l => l.LessonId == lessonId && l.UserId == userId);
        if (log == null)
        {
            log = new UserLessonLog { UserId = userId, LessonId = lessonId, Status = "Completed", DurationSpent = 0 };
            _db.UserLessonLogs.Add(log);
        }
        else
        {
            log.Status = "Completed";
        }

        var progressPercent = await RecalculateEnrollmentProgressAsync(userId.Value, lesson.Module.CourseId.Value);
        await _db.SaveChangesAsync();

        // Kiểm tra và cấp chứng chỉ ngay khi hoàn thành bài học cuối cùng
        await CheckAndIssueCertificateAsync(userId.Value, lesson.Module.CourseId.Value);

        // Lấy thêm thông tin Quiz để tính toán lại Xếp loại ngay lập tức
        var quizScores = await _db.UserExams
            .Where(ue => ue.UserId == userId && ue.IsFinish == true && 
                        _db.Exams.Any(e => e.ExamId == ue.ExamId && e.CourseId == lesson.Module.CourseId))
            .Select(ue => ue.Score ?? 0)
            .ToListAsync();
        
        var eval = BuildCourseEvaluation(progressPercent, quizScores.Select(s => (decimal)s));

        return Ok(new { 
            success = true, 
            progressPercent,
            evaluation = new {
                progressWeight = 40,
                quizWeight = 60,
                lessonCompletionPercent = eval.ProgressPercent,
                quizAverage = eval.QuizAverage,
                weightedScore = eval.WeightedScore,
                ranking = eval.Ranking,
                isPassed = eval.IsPassed,
                note = eval.Note
            }
        });
    }

    // ============================================================
    // API: T�I LI?U ��NH K�M B�I H?C (LESSON ATTACHMENTS)
    // ============================================================
    [HttpGet("/api/student/lessons/{lessonId}/attachments")]
    public async Task<IActionResult> GetLessonAttachments(int lessonId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        // Ki?m tra h?c vi�n c� dang k� kh�a h?c ch?a b�i h?c n�y kh�ng
        var lesson = await _db.Lessons.Include(l => l.Module).FirstOrDefaultAsync(l => l.LessonId == lessonId);
        if (lesson?.Module?.CourseId == null) return NotFound();

        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == lesson.Module.CourseId);
        if (!isEnrolled) return Forbid();

        var attachments = await _db.LessonAttachments
            .Where(a => a.LessonId == lessonId)
            .Select(a => new
            {
                attachmentId = a.AttachmentId,
                fileName = a.FileName,
                filePath = a.FilePath
            })
            .ToListAsync();

        return Json(attachments);
    }

    // ============================================================
    // API: TẢI XUỐNG TÀI LIỆU ĐÍNH KÈM (DOWNLOAD LESSON ATTACHMENT)
    // ============================================================
    [HttpGet("/Student/DownloadAttachment/{id}")]
    public async Task<IActionResult> DownloadAttachment(int id)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return RedirectToAction("Login", "Auth");

        var attachment = await _db.LessonAttachments
            .Include(a => a.Lesson)
                .ThenInclude(l => l!.Module)
            .FirstOrDefaultAsync(a => a.AttachmentId == id);

        if (attachment == null) return NotFound("Không tìm thấy tài liệu.");

        // Kiểm tra quyền truy cập: Học viên đã đăng ký khóa học chứa bài học này chưa
        if (attachment.Lesson?.Module?.CourseId != null)
        {
            var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == attachment.Lesson.Module.CourseId);
            if (!isEnrolled) return Forbid();
        }

        var filePath = attachment.FilePath;
        if (string.IsNullOrEmpty(filePath)) return NotFound("Đường dẫn tài liệu trống.");

        // Nếu là link ngoài (Google Drive, http...) thì redirect sang link đó
        if (filePath.StartsWith("http", StringComparison.OrdinalIgnoreCase))
        {
            var redirectUrl = filePath;
            if (filePath.Contains("drive.google.com"))
            {
                redirectUrl = GetGoogleDriveDownloadUrlInternal(filePath);
            }
            return Redirect(redirectUrl);
        }

        // Nếu là file cục bộ, resolve path vật lý và trả về File Result
        var physicalPath = Path.Combine(_env.WebRootPath, filePath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));

        if (!System.IO.File.Exists(physicalPath))
        {
            try
            {
                var directory = Path.GetDirectoryName(physicalPath);
                if (!string.IsNullOrEmpty(directory) && !Directory.Exists(directory))
                {
                    Directory.CreateDirectory(directory);
                }

                var ext = Path.GetExtension(physicalPath).ToLower();
                if (ext == ".pdf")
                {
                    // Sinh file PDF hợp lệ tối giản
                    string pdfTemplate = "%PDF-1.4\n" +
                                         "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
                                         "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
                                         "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>\nendobj\n" +
                                         "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n" +
                                         "5 0 obj\n<< /Length 80 >>\nstream\nBT\n/F1 14 Tf\n50 750 Td\n(Tai lieu hoc tap mau: " + ConvertToAscii(attachment.FileName ?? "Tai lieu") + ") Tj\nET\nendstream\nendobj\n" +
                                         "xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000223 00000 n \n0000000292 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\n" +
                                         "startxref\n395\n%%EOF";
                    System.IO.File.WriteAllText(physicalPath, pdfTemplate, Encoding.ASCII);
                }
                else
                {
                    // Sinh file text đơn giản cho các định dạng khác
                    string textTemplate = $"TÀI LIỆU HỌC TẬP MẪU\n\nNội dung cho tài liệu: {attachment.FileName}\nLoại tài liệu: {ext.ToUpper()}\n\nĐây là nội dung mẫu của tài liệu học tập.";
                    System.IO.File.WriteAllText(physicalPath, textTemplate, Encoding.UTF8);
                }
            }
            catch (Exception)
            {
                // Nếu lỗi ghi file (ví dụ do quyền ghi thư mục), ta vẫn cho tải về bằng cách sinh mảng byte trực tiếp trong RAM mà không lưu xuống đĩa
                if (Path.GetExtension(physicalPath).ToLower() == ".pdf")
                {
                    byte[] pdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>\nendobj\n4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n5 0 obj\n<< /Length 40 >>\nstream\nBT\n/F1 14 Tf\n50 750 Td\n(Tai lieu hoc tap) Tj\nET\nendstream\nendobj\ntrailer\n<< /Size 6 /Root 1 0 R >>\n%%EOF");
                    return File(pdfBytes, "application/pdf", attachment.FileName ?? "document.pdf");
                }
                else
                {
                    byte[] textBytes = Encoding.UTF8.GetBytes($"Tài liệu học tập mẫu: {attachment.FileName}");
                    return File(textBytes, "text/plain", attachment.FileName ?? "document.txt");
                }
            }
        }

        var provider = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
        if (!provider.TryGetContentType(physicalPath, out var contentType))
        {
            contentType = "application/octet-stream";
        }

        var downloadName = attachment.FileName ?? Path.GetFileName(physicalPath);
        return PhysicalFile(physicalPath, contentType, downloadName);
    }

    private string ConvertToAscii(string unicodeString)
    {
        if (string.IsNullOrEmpty(unicodeString)) return "Tai lieu";
        var normalizedString = unicodeString.Normalize(NormalizationForm.FormD);
        var stringBuilder = new StringBuilder();

        foreach (var c in normalizedString)
        {
            var unicodeCategory = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c);
            if (unicodeCategory != System.Globalization.UnicodeCategory.NonSpacingMark)
            {
                if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == ' ' || c == '.' || c == '-' || c == '_')
                {
                    stringBuilder.Append(c);
                }
                else if (c == 'đ')
                {
                    stringBuilder.Append('d');
                }
                else if (c == 'Đ')
                {
                    stringBuilder.Append('D');
                }
            }
        }

        return stringBuilder.ToString().Normalize(NormalizationForm.FormC);
    }

    private string GetGoogleDriveDownloadUrlInternal(string url)
    {
        if (string.IsNullOrEmpty(url)) return url;
        string fileId = "";
        if (url.Contains("/file/d/"))
        {
            var parts = url.Split("/file/d/");
            if (parts.Length > 1)
            {
                fileId = parts[1].Split('/')[0].Split('?')[0];
            }
        }
        else if (url.Contains("?id=") || url.Contains("&id="))
        {
            var parts = url.Split(new[] { "?id=", "&id=" }, StringSplitOptions.None);
            if (parts.Length > 1)
            {
                fileId = parts[1].Split('&')[0];
            }
        }
        if (!string.IsNullOrEmpty(fileId))
        {
            return $"https://drive.google.com/uc?export=download&id={fileId}";
        }
        return url;
    }

    // ============================================================
    // API: B�NH LU?N B�I H?C (LESSON COMMENTS)
    // ============================================================
    [HttpGet("/api/student/lessons/{lessonId}/comments")]
    public async Task<IActionResult> GetLessonComments(int lessonId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var comments = await _db.LessonComments
            .Include(c => c.UserId != null ? _db.Users.FirstOrDefault(u => u.UserId == c.UserId) : null)
            .Where(c => c.LessonId == lessonId)
            .OrderByDescending(c => c.Id)
            .Take(50)
            .ToListAsync();

        // L?y t�n user ri�ng
        var userIds = comments.Select(c => c.UserId).Where(id => id.HasValue).Select(id => id!.Value).Distinct().ToList();
        var users = await _db.Users.Where(u => userIds.Contains(u.UserId)).ToDictionaryAsync(u => u.UserId, u => u.FullName ?? u.Username ?? "?n danh");

        var result = comments.Select(c => new
        {
            id = c.Id,
            content = c.Content,
            userName = c.UserId.HasValue && users.ContainsKey(c.UserId.Value) ? users[c.UserId.Value] : "?n danh",
            isOwn = c.UserId == userId.Value
        });

        return Json(result);
    }

    [HttpPost("/api/student/lessons/{lessonId}/comments")]
    public async Task<IActionResult> AddLessonComment(int lessonId, [FromBody] AddCommentDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var lesson = await _db.Lessons.Include(l => l.Module).FirstOrDefaultAsync(l => l.LessonId == lessonId);
        if (lesson?.Module?.CourseId == null) return NotFound();

        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == lesson.Module.CourseId);
        if (!isEnrolled) return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Content))
            return BadRequest(new { error = "Noi dung binh luan khong duoc trong." });

        var comment = new LessonComment
        {
            LessonId = lessonId,
            UserId = userId.Value,
            Content = dto.Content.Trim()
        };
        _db.LessonComments.Add(comment);
        await _db.SaveChangesAsync();

        var user = await _db.Users.FindAsync(userId.Value);
        return Ok(new { success = true, id = comment.Id, userName = user?.FullName ?? "Bạn" });
    }

    // ============================================================
    // API: PH?N H?I KH�A H?C (COURSE FEEDBACK / RATING)
    // ============================================================
    [HttpGet("/api/student/courses/{courseId}/feedback")]
    public async Task<IActionResult> GetCourseFeedback(int courseId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var myFeedback = await _db.CourseFeedbacks
            .FirstOrDefaultAsync(f => f.CourseId == courseId && f.UserId == userId);

        var avgRating = await _db.CourseFeedbacks
            .Where(f => f.CourseId == courseId && f.Rating != null)
            .AverageAsync(f => (double?)f.Rating) ?? 0;

        var totalReviews = await _db.CourseFeedbacks.CountAsync(f => f.CourseId == courseId);

        var recentReviews = await _db.CourseFeedbacks
            .Include(f => f.User)
            .Where(f => f.CourseId == courseId)
            .OrderByDescending(f => f.CreatedAt)
            .Take(10)
            .Select(f => new
            {
                rating = f.Rating,
                comment = f.Comment,
                userName = f.User != null ? f.User.FullName : "?n danh",
                createdAt = f.CreatedAt
            })
            .ToListAsync();

        return Json(new
        {
            myRating = myFeedback?.Rating,
            myComment = myFeedback?.Comment,
            hasReviewed = myFeedback != null,
            avgRating = Math.Round(avgRating, 1),
            totalReviews,
            recentReviews
        });
    }

    [HttpPost("/api/student/courses/{courseId}/feedback")]
    public async Task<IActionResult> SubmitCourseFeedback(int courseId, [FromBody] CourseFeedbackDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (!isEnrolled) return Forbid();

        if (dto.Rating < 1 || dto.Rating > 5)
            return BadRequest(new { error = "Danh gia phai tu 1 den 5 sao." });

        var existing = await _db.CourseFeedbacks.FirstOrDefaultAsync(f => f.CourseId == courseId && f.UserId == userId);
        if (existing != null)
        {
            existing.Rating = dto.Rating;
            existing.Comment = dto.Comment;
            existing.CreatedAt = DateTime.Now;
        }
        else
        {
            _db.CourseFeedbacks.Add(new CourseFeedback
            {
                CourseId = courseId,
                UserId = userId.Value,
                Rating = dto.Rating,
                Comment = dto.Comment,
                CreatedAt = DateTime.Now
            });
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
