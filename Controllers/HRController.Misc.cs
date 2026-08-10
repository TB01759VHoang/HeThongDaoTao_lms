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

public partial class HRController : Controller
{


    // API: KPIs tổng quan HR
    [HttpGet("/api/hr/stats")]
    public async Task<IActionResult> Stats()
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        int deptId = GetCurrentDeptId();
        var query = _db.Users.Where(u => u.Status == "Active");
        if (deptId > 0) query = query.Where(u => u.DepartmentId == deptId);

        var totalEmployees = await query.CountAsync();
        
        var assignmentQuery = _db.TrainingAssignments.AsQueryable();
        if (deptId > 0) assignmentQuery = assignmentQuery.Where(ta => ta.User != null && ta.User.DepartmentId == deptId);
        var totalAssignments = await assignmentQuery.CountAsync();

        var enrollmentQuery = _db.Enrollments.AsQueryable();
        if (deptId > 0) enrollmentQuery = enrollmentQuery.Where(e => e.User != null && e.User.DepartmentId == deptId);
        var completedTrainings = await enrollmentQuery.CountAsync(e => e.Status == "Completed");

        var certQuery = _db.Certificates.AsQueryable();
        if (deptId > 0) certQuery = certQuery.Where(c => c.User != null && c.User.DepartmentId == deptId);
        var totalCertificates = await certQuery.CountAsync();

        var budgetData = await _db.DeptTrainingBudgets
            .Where(b => b.Year == DateTime.Now.Year && (deptId == 0 || b.DeptId == deptId))
            .SumAsync(b => (decimal?)b.TotalBudget) ?? 0;

        var spentData = await _db.DeptTrainingBudgets
            .Where(b => b.Year == DateTime.Now.Year && (deptId == 0 || b.DeptId == deptId))
            .SumAsync(b => (decimal?)b.SpentAmount) ?? 0;

        string deptName = "Hệ thống";
        string deptPrefix = "HR";
        if (deptId > 0)
        {
            var dept = await _db.Departments.FirstOrDefaultAsync(d => d.DepartmentId == deptId);
            if (dept != null)
            {
                deptName = dept.DepartmentName;
                deptPrefix = GetDeptPrefix(deptName);
            }
        }

        return Json(new
        {
            totalEmployees,
            totalAssignments,
            completedTrainings,
            totalCertificates,
            totalBudget = budgetData,
            spentBudget = spentData,
            budgetUsagePercent = budgetData > 0 ? Math.Round(spentData / budgetData * 100, 1) : 0,
            deptName,
            deptPrefix
        });
    }

    // API: Ngân sách theo phòng ban
    [HttpGet("/api/hr/budget")]
    public async Task<IActionResult> GetBudget(int? year)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        int targetYear = year ?? DateTime.Now.Year;
        int deptId = GetCurrentDeptId();

        var budgets = await _db.DeptTrainingBudgets
            .Include(b => b.Dept)
            .Where(b => b.Year == targetYear && (deptId == 0 || b.DeptId == deptId))
            .Select(b => new
            {
                budgetId = b.BudgetId,
                department = b.Dept != null ? b.Dept.DepartmentName : "N/A",
                year = b.Year,
                totalBudget = b.TotalBudget,
                spentAmount = b.SpentAmount,
                remaining = (b.TotalBudget ?? 0) - (b.SpentAmount ?? 0),
                usagePercent = b.TotalBudget > 0
                    ? Math.Round((double)(b.SpentAmount ?? 0) / (double)b.TotalBudget! * 100, 1)
                    : 0.0
            })
            .OrderByDescending(b => b.totalBudget)
            .ToListAsync();

        return Json(budgets);
    }

    // API: Báo cáo kỹ năng theo phòng ban
    [HttpGet("/api/hr/skills")]
    public async Task<IActionResult> SkillReport(int? departmentId)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var query = _db.UserSkills
            .Include(us => us.User)
                .ThenInclude(u => u.Department)
            .Include(us => us.Skill)
            .AsQueryable();

        if (departmentId.HasValue)
            query = query.Where(us => us.User.DepartmentId == departmentId);

        var skillData = await query
            .GroupBy(us => us.Skill.SkillName)
            .Select(g => new
            {
                skillName = g.Key,
                averageScore = Math.Round(g.Average(us => (double)(us.LevelScore ?? 0)), 1),
                employeeCount = g.Count()
            })
            .OrderByDescending(s => s.averageScore)
            .ToListAsync();

        // Danh sách departments để filter
        var departments = await _db.Departments
            .Select(d => new { d.DepartmentId, d.DepartmentName })
            .ToListAsync();

        return Json(new { skillData, departments });
    }

    // API: Tiến độ học tập theo phòng ban (cho biểu đồ)
    [HttpGet("/api/hr/training-progress")]
    public async Task<IActionResult> TrainingProgress()
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var data = await _db.Enrollments
            .Include(e => e.User)
                .ThenInclude(u => u!.Department)
            .Where(e => e.User != null && e.User.Department != null)
            .GroupBy(e => e.User!.Department!.DepartmentName)
            .Select(g => new
            {
                department = g.Key,
                total = g.Count(),
                completed = g.Count(e => e.Status == "Completed"),
                inProgress = g.Count(e => e.Status == "InProgress"),
                notStarted = g.Count(e => e.Status == "NotStarted"),
                completionRate = g.Count() > 0
                    ? Math.Round((double)g.Count(e => e.Status == "Completed") / g.Count() * 100, 1)
                    : 0.0
            })
            .ToListAsync();

        return Json(data);
    }

    // API: Danh sách departments
    [HttpGet("/api/hr/departments")]
    public async Task<IActionResult> GetDepartments()
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var depts = await _db.Departments
            .Select(d => new { d.DepartmentId, d.DepartmentName })
            .ToListAsync();
        return Json(depts);
    }

    [HttpGet("/api/hr/documents")]
    public async Task<IActionResult> GetDeptDocuments()
    {
        int deptId = GetCurrentDeptId();
        if (deptId <= 0) return Unauthorized();

        var docs = await (from d in _db.DocumentLibraries
                          where d.SharedByDeptId == deptId
                          orderby d.Id descending
                          join c in _db.Courses on d.CourseId equals c.CourseId into cj
                          from c in cj.DefaultIfEmpty()
                          join m in _db.CourseModules on d.ModuleId equals m.ModuleId into mj
                          from m in mj.DefaultIfEmpty()
                          join l in _db.Lessons on d.LessonId equals l.LessonId into lj
                          from l in lj.DefaultIfEmpty()
                          join e in _db.Exams on d.ExamId equals e.ExamId into ej
                          from e in ej.DefaultIfEmpty()
                          select new
                          {
                              id = d.Id,
                              title = d.Title,
                              filePath = d.FilePath,
                              approvalStatus = d.ApprovalStatus ?? "Pending",
                              rejectionReason = d.RejectionReason,
                              targetType = d.TargetType,
                              courseName = c != null ? c.Title : null,
                              moduleName = m != null ? m.Title : null,
                              lessonName = l != null ? l.Title : null,
                              examName = e != null ? e.ExamTitle : null
                          }).ToListAsync();

        return Json(docs);
    }

    [HttpPost("/api/hr/documents")]
    public async Task<IActionResult> UploadDocument([FromBody] UploadDocDto dto)
    {
        int deptId = GetCurrentDeptId();
        int userId = GetCurrentUserId();
        if (deptId <= 0 || userId <= 0) return Unauthorized();

        if (string.IsNullOrWhiteSpace(dto.Title)) return BadRequest(new { error = "Tiêu đề không được trống." });

        if (dto.TargetType != "course" && dto.CourseId <= 0) return BadRequest(new { error = "Bạn phải chọn một Khóa học." });
        
        // New flow: PendingData & TargetType are sufficient
        bool hasNewContent = !string.IsNullOrWhiteSpace(dto.TargetType) && !string.IsNullOrWhiteSpace(dto.PendingData);

        bool hasTarget = hasNewContent || dto.ModuleId.HasValue || dto.ExamId.HasValue || 
                          !string.IsNullOrWhiteSpace(dto.NewModuleName) || 
                          !string.IsNullOrWhiteSpace(dto.NewLessonName) || 
                          !string.IsNullOrWhiteSpace(dto.NewExamName);

        if (!hasTarget) 
            return BadRequest(new { error = "Bạn phải cung cấp thông tin để tạo nội dung mới." });

        var doc = new DocumentLibrary
        {
            Title = dto.Title,
            FilePath = dto.FilePath,
            CourseId = dto.CourseId,
            ModuleId = dto.ModuleId,
            LessonId = dto.LessonId,
            ExamId = dto.ExamId,
            NewModuleName = dto.NewModuleName,
            NewLessonName = dto.NewLessonName,
            NewExamName = dto.NewExamName,
            PendingData = dto.PendingData,
            TargetType = dto.TargetType,
            SharedByDeptId = deptId,
            ApprovalStatus = "Pending",
            CreatedBy = userId
        };

        try {
            _db.DocumentLibraries.Add(doc);
            await _db.SaveChangesAsync();
            return Ok(new { success = true });
        } catch (Exception ex) {
            return StatusCode(500, new { error = "Lỗi lưu tài liệu: " + ex.Message, detail = ex.InnerException?.Message });
        }
    }

    [HttpPost("/api/hr/upload-temp")]
    public async Task<IActionResult> UploadTempFile(IFormFile? file)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (file == null || file.Length == 0) return BadRequest(new { error = "File không hợp lệ hoặc rỗng." });

        var uploadsRoot = Path.Combine(_env.WebRootPath, "uploads", "temp");
        Directory.CreateDirectory(uploadsRoot);

        var safeFileName = $"{DateTime.Now:yyyyMMddHHmmss}_{Path.GetFileName(file.FileName)}";
        var fullPath = Path.Combine(uploadsRoot, safeFileName);

        await using (var stream = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(stream);
        }

        return Ok(new { filePath = $"/uploads/temp/{safeFileName}" });
    }

    [HttpPost("/api/hr/generate-quiz-ai")]
    public async Task<IActionResult> GenerateQuizAI([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var topic = dto.Prompt?.Trim() ?? "Bài tập tổng quát";
        var generatedData = await _aiService.GenerateQuizAsync(topic);

        return Ok(generatedData);
    }

    [HttpPost("/api/hr/generate-module-ai")]
    public async Task<IActionResult> GenerateModuleAI([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });
        var result = await _aiService.GenerateModuleAsync(dto.Prompt ?? "Chương mới");
        return Ok(result);
    }

    [HttpPost("/api/hr/generate-lesson-ai")]
    public async Task<IActionResult> GenerateLessonAI([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });
        var result = await _aiService.GenerateLessonAsync(dto.Prompt ?? "Bài học mới");
        return Ok(result);
    }

    [HttpPost("/api/hr/generate-quiz-from-file")]
    public async Task<IActionResult> GenerateQuizFromFileAI([FromBody] PromptFileDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (string.IsNullOrEmpty(dto.Base64Data)) return BadRequest("File data is required");
        
        var generatedData = await _aiService.GenerateQuizFromDocumentAsync(dto.Base64Data, dto.MimeType);
        return Ok(generatedData);
    }

    // ============================================================
    // NEW API: QUẢN LÝ TIẾN ĐỘ & ĐIỂM DANH (GIẢNG VIÊN / HR)
    // ============================================================

    [HttpGet("/api/hr/staff-progress")]
    public async Task<IActionResult> GetStaffProgress()
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        int deptId = GetCurrentDeptId();

        var users = await _db.Users
            .Where(u => u.Status == "Active" && (deptId == 0 || u.DepartmentId == deptId))
            .ToListAsync();

        var resultList = new List<object>();

        foreach (var u in users)
        {
            // Lấy các phân công khóa học (TrainingAssignments) của nhân viên này
            var userAssignments = await _db.TrainingAssignments
                .Where(ta => ta.UserId == u.UserId)
                .ToListAsync();

            // Get enrolled courses for this user
            var enrolledCourseIds = await _db.Enrollments
                .Where(e => e.UserId == u.UserId)
                .Select(e => e.CourseId)
                .ToListAsync();

            // Find all exams in these enrolled courses
            var exams = await _db.Exams
                .Where(e => e.CourseId != null && enrolledCourseIds.Contains(e.CourseId.Value))
                .ToListAsync();

            var incompleteQuizzes = new List<object>();
            foreach (var exam in exams)
            {
                var attempts = await _db.UserExams
                    .Where(ue => ue.UserId == u.UserId && ue.ExamId == exam.ExamId)
                    .ToListAsync();

                var finishedAttemptsCount = attempts.Count(ue => ue.IsFinish == true);
                var bestScore = attempts.Any(ue => ue.IsFinish == true) 
                    ? attempts.Where(ue => ue.IsFinish == true).Max(ue => ue.Score ?? 0) 
                    : 0m;
                var hasUnfinished = attempts.Any(ue => ue.IsFinish != true);

                var requiredScore = exam.PassScore ?? 50m;
                
                // An exam is incomplete if the student hasn't passed it with the required score
                if (bestScore < requiredScore)
                {
                    var ta = userAssignments
                        .Where(a => a.CourseId == exam.CourseId)
                        .OrderByDescending(a => a.DueDate ?? DateTime.MaxValue)
                        .FirstOrDefault();
                    var isOverdue = ta != null && ta.DueDate.HasValue && ta.DueDate.Value < DateTime.Now;

                    incompleteQuizzes.Add(new
                    {
                        examId = exam.ExamId,
                        title = exam.ExamTitle ?? "N/A",
                        courseId = exam.CourseId,
                        attemptsCount = finishedAttemptsCount,
                        maxAttempts = exam.MaxAttempts,
                        bestScore = bestScore,
                        hasUnfinished = hasUnfinished,
                        passScore = requiredScore,
                        isOverdue = isOverdue,
                        dueDate = ta?.DueDate,
                        assignmentId = ta?.AssignmentId
                    });
                }
            }

            var enrollments = await _db.Enrollments
                .Include(e => e.Course)
                .Where(e => e.UserId == u.UserId && e.Status != "Completed")
                .ToListAsync();

            var missingLessons = new List<object>();
            foreach (var e in enrollments)
            {
                var ta = userAssignments
                    .Where(a => a.CourseId == e.CourseId)
                    .OrderByDescending(a => a.DueDate ?? DateTime.MaxValue)
                    .FirstOrDefault();
                var isOverdue = ta != null && ta.DueDate.HasValue && ta.DueDate.Value < DateTime.Now;

                missingLessons.Add(new
                {
                    courseId = e.CourseId,
                    title = e.Course?.Title ?? "N/A",
                    isOverdue = isOverdue,
                    dueDate = ta?.DueDate,
                    assignmentId = ta?.AssignmentId
                });
            }

            resultList.Add(new
            {
                userId = u.UserId,
                fullName = u.FullName,
                incompleteQuizzes,
                missingLessons
            });
        }

        return Json(resultList);
    }

    [HttpPost("/api/hr/notify-staff")]
    public async Task<IActionResult> NotifyStaff([FromBody] NotifyStaffDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var user = await _db.Users.FindAsync(dto.UserId);
        if (user == null) return NotFound();

        int nextNotifId = 1;
        if (await _db.Notifications.AnyAsync())
        {
            nextNotifId = await _db.Notifications.MaxAsync(n => n.Id) + 1;
        }

        var notification = new Notification
        {
            Id = nextNotifId,
            UserId = dto.UserId,
            Title = "Nhắc nhở học tập: " + dto.Message,
            IsRead = false
        };
        _db.Notifications.Add(notification);
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    [HttpGet("/api/hr/notifications")]
    public async Task<IActionResult> GetHrNotifications()
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var userId = GetCurrentUserId();
        var notifications = await _db.Notifications
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.Id)
            .Take(50)
            .Select(n => new
            {
                id = n.Id,
                title = n.Title,
                isRead = n.IsRead ?? false
            })
            .ToListAsync();

        return Json(notifications);
    }

    [HttpPost("/api/hr/notifications/{id}/read")]
    public async Task<IActionResult> MarkHrNotificationRead(int id)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var userId = GetCurrentUserId();
        var notif = await _db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId);
        if (notif == null) return NotFound();

        notif.IsRead = true;
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/notifications/read-all")]
    public async Task<IActionResult> MarkAllHrNotificationsRead()
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var userId = GetCurrentUserId();
        var unread = await _db.Notifications.Where(n => n.UserId == userId && n.IsRead != true).ToListAsync();
        foreach (var n in unread)
        {
            n.IsRead = true;
        }
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }
    [HttpDelete("/api/hr/documents/{id}")]
    public async Task<IActionResult> DeleteDocument(int id)
    {
        int deptId = GetCurrentDeptId();
        if (deptId <= 0) return Unauthorized();

        var doc = await _db.DocumentLibraries.FirstOrDefaultAsync(d => d.Id == id && d.SharedByDeptId == deptId);
        if (doc == null) return NotFound("Không tìm thấy tài liệu hoặc không có quyền xóa.");

        _db.DocumentLibraries.Remove(doc);
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    private async Task<int> RecalculateProgressInternalAsync(int userId, int courseId)
    {
        var enrollment = await _db.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (enrollment == null) return 0;

        var totalLessons = await _db.Lessons
            .Where(l => _db.CourseModules.Any(m => m.ModuleId == l.ModuleId && m.CourseId == courseId))
            .CountAsync();
            
        var totalExams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .CountAsync();
            
        var totalItems = totalLessons + totalExams;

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

        await _db.SaveChangesAsync();
        return progressPercent;
    }

    public static void GenerateEmailAndUsername(string fullName, string employeeCode, out string username, out string email)
    {
        if (string.IsNullOrWhiteSpace(fullName))
        {
            username = "user" + Guid.NewGuid().ToString("N").Substring(0, 8);
            email = username + "@gmail.com";
            return;
        }

        string unsignedName = RemoveSign4VietnameseString(fullName.Trim());
        var parts = unsignedName.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);

        if (parts.Length == 0)
        {
            username = "user" + Guid.NewGuid().ToString("N").Substring(0, 8);
            email = username + "@gmail.com";
            return;
        }

        string ten = parts[parts.Length - 1].ToLower();

        string hoDemChars = "";
        for (int i = 0; i < parts.Length - 1; i++)
        {
            if (parts[i].Length > 0)
            {
                hoDemChars += parts[i].Substring(0, 1).ToLower();
            }
        }

        string normalizedEmpCode = (employeeCode ?? "").Trim().ToLower();

        username = ten + hoDemChars + normalizedEmpCode;
        email = username + "@gmail.com";
    }

    private static readonly string[] VietNameseSigns = new string[]
    {
        "aAeEoOuUiIdDyY",
        "áàạảãâấầậẩẫăắằặẳẵ",
        "ÁÀẠẢÃÂẤẦẬẨẪĂẮẰẶẲẴ",
        "éèẹẻẽêếềệểễ",
        "ÉÈẸẺẼÊẾỀỆỂỄ",
        "óòọỏõôốồộổỗơớờợởỡ",
        "ÓÒỌỎÕÔỐỒỘỔỖƠỚỜỢỞỠ",
        "úùụủũưứừựửữ",
        "ÚÙỤỦŨƯỨỪỰỬỮ",
        "íìịỉĩ",
        "ÍÌỊỈĨ",
        "đ",
        "Đ",
        "ýỳỵỷỹ",
        "ÝỲỴỶỸ"
    };

    public static string RemoveSign4VietnameseString(string str)
    {
        for (int i = 1; i < VietNameseSigns.Length; i++)
        {
            for (int j = 0; j < VietNameseSigns[i].Length; j++)
                str = str.Replace(VietNameseSigns[i][j], VietNameseSigns[0][i - 1]);
        }
        return str;
    }

    [HttpGet("/api/hr/questions-pool")]
    public async Task<IActionResult> GetQuestionsPool()
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var questions = await _db.QuestionBanks
            .Include(q => q.QuestionOptions)
            .OrderByDescending(q => q.QuestionId)
            .Select(q => new
            {
                questionId = q.QuestionId,
                questionText = q.QuestionText,
                questionType = q.QuestionType ?? "MultipleChoice",
                difficulty = q.Difficulty ?? "Medium",
                options = q.QuestionOptions.OrderBy(o => o.OptionId).Select(o => new
                {
                    optionId = o.OptionId,
                    optionText = o.OptionText,
                    isCorrect = o.IsCorrect ?? false
                }).ToList()
            })
            .ToListAsync();

        return Json(questions);
    }

    [HttpPost("/api/hr/questions-pool")]
    public async Task<IActionResult> CreateQuestionInPool([FromBody] QuestionPoolItemDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        if (string.IsNullOrWhiteSpace(dto.QuestionText))
            return BadRequest(new { error = "Nội dung câu hỏi là bắt buộc." });

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    var q = new QuestionBank
                    {
                        QuestionText = dto.QuestionText.Trim(),
                        QuestionType = dto.QuestionType ?? "MultipleChoice",
                        Difficulty = dto.Difficulty ?? "Medium"
                    };
                    _db.QuestionBanks.Add(q);
                    await _db.SaveChangesAsync();

                    if (dto.Options != null && (dto.QuestionType == "MultipleChoice" || dto.QuestionType == "FillInTheBlank"))
                    {
                        foreach (var opt in dto.Options)
                        {
                            if (string.IsNullOrWhiteSpace(opt.OptionText)) continue;
                            _db.QuestionOptions.Add(new QuestionOption
                            {
                                QuestionId = q.QuestionId,
                                OptionText = opt.OptionText.Trim(),
                                IsCorrect = opt.IsCorrect
                            });
                        }
                        await _db.SaveChangesAsync();
                    }

                    await transaction.CommitAsync();
                    return Ok(new { success = true, questionId = q.QuestionId });
                }
                catch
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi tạo câu hỏi: " + ex.Message });
        }
    }

    [HttpPut("/api/hr/questions-pool/{id}")]
    public async Task<IActionResult> UpdateQuestionInPool(int id, [FromBody] QuestionPoolItemDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var q = await _db.QuestionBanks.Include(x => x.QuestionOptions).FirstOrDefaultAsync(x => x.QuestionId == id);
        if (q == null) return NotFound();

        if (string.IsNullOrWhiteSpace(dto.QuestionText))
            return BadRequest(new { error = "Nội dung câu hỏi là bắt buộc." });

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    q.QuestionText = dto.QuestionText.Trim();
                    q.QuestionType = dto.QuestionType ?? "MultipleChoice";
                    q.Difficulty = dto.Difficulty ?? "Medium";

                    // Remove old options
                    _db.QuestionOptions.RemoveRange(q.QuestionOptions);
                    await _db.SaveChangesAsync();

                    if (dto.Options != null && (dto.QuestionType == "MultipleChoice" || dto.QuestionType == "FillInTheBlank"))
                    {
                        foreach (var opt in dto.Options)
                        {
                            if (string.IsNullOrWhiteSpace(opt.OptionText)) continue;
                            _db.QuestionOptions.Add(new QuestionOption
                            {
                                QuestionId = q.QuestionId,
                                OptionText = opt.OptionText.Trim(),
                                IsCorrect = opt.IsCorrect
                            });
                        }
                        await _db.SaveChangesAsync();
                    }

                    await transaction.CommitAsync();
                    return Ok(new { success = true });
                }
                catch
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi cập nhật câu hỏi: " + ex.Message });
        }
    }

    [HttpDelete("/api/hr/questions-pool/{id}")]
    public async Task<IActionResult> DeleteQuestionInPool(int id)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var q = await _db.QuestionBanks.FindAsync(id);
        if (q == null) return NotFound();

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    // Remove options
                    var options = await _db.QuestionOptions.Where(o => o.QuestionId == id).ToListAsync();
                    _db.QuestionOptions.RemoveRange(options);

                    // Remove links to exams
                    var links = await _db.ExamQuestions.Where(eq => eq.QuestionId == id).ToListAsync();
                    _db.ExamQuestions.RemoveRange(links);

                    // Remove student answers
                    var answers = await _db.UserAnswers.Where(a => a.QuestionId == id).ToListAsync();
                    _db.UserAnswers.RemoveRange(answers);

                    _db.QuestionBanks.Remove(q);
                    await _db.SaveChangesAsync();

                    await transaction.CommitAsync();
                    return Ok(new { success = true });
                }
                catch
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi xóa câu hỏi: " + ex.Message });
        }
    }

    [HttpGet("/api/hr/exams-with-stats")]
    public async Task<IActionResult> GetExamsWithStats()
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var userDeptId = GetCurrentDeptId();
        var isTrainingCenter = IsTrainingCenter();

        var exams = await _db.Exams
            .Include(e => e.Course)
            .Include(e => e.ExamQuestions)
            .Include(e => e.UserExams)
                .ThenInclude(ue => ue.User)
            .OrderByDescending(e => e.ExamId)
            .Select(e => new
            {
                examId = e.ExamId,
                examTitle = e.ExamTitle,
                durationMinutes = e.DurationMinutes ?? 30,
                passScore = e.PassScore ?? 50m,
                maxAttempts = e.MaxAttempts,
                courseId = e.CourseId,
                courseTitle = e.Course != null ? e.Course.Title : null,
                questionsCount = e.ExamQuestions.Count,
                passedCount = e.UserExams.Count(ue => ue.IsFinish == true && (ue.Score ?? 0) >= (e.PassScore ?? 50m) && (isTrainingCenter || (ue.User != null && ue.User.DepartmentId == userDeptId))),
                failedCount = e.UserExams.Count(ue => ue.IsFinish == true && (ue.Score ?? 0) < (e.PassScore ?? 50m) && (isTrainingCenter || (ue.User != null && ue.User.DepartmentId == userDeptId)))
            })
            .ToListAsync();

        return Json(exams);
    }

    [HttpGet("/api/hr/categories")]
    public async Task<IActionResult> GetCategories()
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var cats = await _db.Categories
            .Select(c => new
            {
                categoryId = c.CategoryId,
                categoryName = c.CategoryName
            })
            .ToListAsync();
        return Json(cats);
    }

    [HttpGet("/api/hr/exams/{examId}/questions")]
    public async Task<IActionResult> GetExamQuestions(int examId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var questions = await _db.ExamQuestions
            .Include(eq => eq.Question)
                .ThenInclude(q => q.QuestionOptions)
            .Where(eq => eq.ExamId == examId)
            .Select(eq => new {
                eq.QuestionId, 
                eq.Points,
                questionText = eq.Question.QuestionText,
                questionType = eq.Question.QuestionType ?? "MultipleChoice",
                Options = eq.Question.QuestionOptions.Select(o => new { o.OptionId, o.OptionText, o.IsCorrect }).ToList()
            }).ToListAsync();

        return Json(questions);
    }

    [HttpPost("/api/hr/exams/{examId}/save-structure")]
    public async Task<IActionResult> SaveExamStructure(int examId, [FromBody] List<int> questionIds)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var exam = await _db.Exams.FindAsync(examId);
        if (exam == null) return NotFound(new { error = "Không tìm thấy bài thi." });

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    var oldLinks = await _db.ExamQuestions.Where(eq => eq.ExamId == examId).ToListAsync();
                    _db.ExamQuestions.RemoveRange(oldLinks);
                    await _db.SaveChangesAsync();

                    foreach (var qId in questionIds)
                    {
                        _db.ExamQuestions.Add(new ExamQuestion
                        {
                            ExamId = examId,
                            QuestionId = qId,
                            Points = 10 // Default points per question
                        });
                    }
                    await _db.SaveChangesAsync();

                    await transaction.CommitAsync();
                    return Ok(new { success = true });
                }
                catch
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi lưu cấu trúc bài thi: " + ex.Message });
        }
    }

    [HttpGet("/api/hr/exams/{examId}/participants")]
    public async Task<IActionResult> GetExamParticipants(int examId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var exam = await _db.Exams.Include(e => e.Course).FirstOrDefaultAsync(e => e.ExamId == examId);
        if (exam == null) return NotFound(new { error = "Không tìm thấy bài thi." });

        var courseId = exam.CourseId;
        
        var userExams = await _db.UserExams
            .Include(ue => ue.User)
                .ThenInclude(u => u.Department)
            .Where(ue => ue.ExamId == examId)
            .ToListAsync();

        var enrollments = new List<Enrollment>();
        if (courseId.HasValue)
        {
            enrollments = await _db.Enrollments
                .Include(e => e.User)
                    .ThenInclude(u => u.Department)
                .Where(e => e.CourseId == courseId && e.User != null && e.User.Status == "Active")
                .ToListAsync();
        }

        int userDeptId = GetCurrentDeptId();
        bool isTrainingCenter = IsTrainingCenter();
        if (!isTrainingCenter)
        {
            enrollments = enrollments.Where(e => e.User != null && e.User.DepartmentId == userDeptId).ToList();
            userExams = userExams.Where(ue => ue.User != null && ue.User.DepartmentId == userDeptId).ToList();
        }

        var allUsersMap = new Dictionary<int, User>();
        foreach (var e in enrollments)
        {
            if (e.User != null && !allUsersMap.ContainsKey(e.User.UserId))
            {
                allUsersMap[e.User.UserId] = e.User;
            }
        }
        foreach (var ue in userExams)
        {
            if (ue.User != null && !allUsersMap.ContainsKey(ue.User.UserId))
            {
                allUsersMap[ue.User.UserId] = ue.User;
            }
        }

        var passScore = exam.PassScore ?? 50m;
        var sortedUsers = allUsersMap.Values.OrderBy(u => u.FullName ?? "").ToList();
        var participants = new List<object>();

        foreach (var user in sortedUsers)
        {
            var attempts = userExams.Where(ue => ue.UserId == user.UserId).ToList();
            
            string statusText = "Chưa làm";
            string statusClass = "secondary";
            decimal? score = null;
            DateTime? endTime = null;

            if (attempts.Any(a => a.IsFinish == true))
            {
                var finishedAttempts = attempts.Where(a => a.IsFinish == true).ToList();
                var bestAttempt = finishedAttempts.OrderByDescending(a => a.Score).First();
                score = bestAttempt.Score;
                endTime = bestAttempt.EndTime;

                if (score >= passScore)
                {
                    statusText = "Đạt";
                    statusClass = "success";
                }
                else
                {
                    statusText = "Không đạt";
                    statusClass = "danger";
                }
            }
            else if (attempts.Any())
            {
                statusText = "Đang làm";
                statusClass = "warning";
            }

            participants.Add(new
            {
                employeeCode = user.EmployeeCode,
                fullName = user.FullName ?? "N/A",
                departmentName = user.Department?.DepartmentName ?? "N/A",
                score = score,
                statusText = statusText,
                statusClass = statusClass,
                endTime = endTime
            });
        }

        return Json(participants);
    }

    // ============================================================
    // API: APPROVALS (PHÊ DUYỆT TÀI LIỆU) - PHÒNG ĐÀO TẠO
    // ============================================================
    [HttpGet("/api/hr/approvals")]
    public async Task<IActionResult> GetApprovals()
    {
        var auth = RequireTrainingCenterManagerApi();
        if (auth != null) return auth;

        var docs = await (from d in _db.DocumentLibraries
                          join c in _db.Courses on d.CourseId equals c.CourseId into cj
                          from c in cj.DefaultIfEmpty()
                          join m in _db.CourseModules on d.ModuleId equals m.ModuleId into mj
                          from m in mj.DefaultIfEmpty()
                          join l in _db.Lessons on d.LessonId equals l.LessonId into lj
                          from l in lj.DefaultIfEmpty()
                          join e in _db.Exams on d.ExamId equals e.ExamId into ej
                          from e in ej.DefaultIfEmpty()
                          orderby d.Id descending
                          select new
                          {
                              id = d.Id,
                              title = d.Title,
                              filePath = d.FilePath,
                              createdBy = d.CreatedBy,
                              approvalStatus = d.ApprovalStatus,
                              rejectionReason = d.RejectionReason,
                              courseName = c != null ? c.Title : null,
                              moduleName = m != null ? m.Title : null,
                              lessonName = l != null ? l.Title : null,
                              examName = e != null ? e.ExamTitle : null,
                              newModuleName = d.NewModuleName,
                              newLessonName = d.NewLessonName,
                              newExamName = d.NewExamName,
                              pendingData = d.PendingData,
                              targetType = d.TargetType
                          }).ToListAsync();

        return Json(docs);
    }

    [HttpPost("/api/hr/approvals/{id}/approve")]
    public async Task<IActionResult> ApproveDocument(int id)
    {
        var auth = RequireTrainingCenterManagerApi();
        if (auth != null) return auth;

        var doc = await _db.DocumentLibraries.FindAsync(id);
        if (doc == null) return NotFound();
        if (doc.ApprovalStatus == "Approved") return BadRequest(new { error = "Tài liệu này đã được phê duyệt thành công. Không thể nhấp lại để tránh tạo dữ liệu trùng lặp." });

        // Create new content if requested using PendingData
        if (!string.IsNullOrWhiteSpace(doc.PendingData))
        {
            var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
            
            if (doc.TargetType == "module")
            {
                var data = JsonSerializer.Deserialize<HrCreateModuleDto>(doc.PendingData, options);
                if (data != null)
                {
                    var newMod = new CourseModule { 
                        Title = data.Title, 
                        CourseId = doc.CourseId,
                        Level = data.Level,
                        SortOrder = (_db.CourseModules.Where(m => m.CourseId == doc.CourseId).Max(m => (int?)m.SortOrder) ?? 0) + 1
                    };
                    _db.CourseModules.Add(newMod);
                    await _db.SaveChangesAsync();
                    doc.ModuleId = newMod.ModuleId;
                }
            }
            else if (doc.TargetType == "lesson")
            {
                var data = JsonSerializer.Deserialize<PendingLessonData>(doc.PendingData, options);
                if (data != null)
                {
                    // If creating a new module for this lesson
                    if (!string.IsNullOrWhiteSpace(data.NewModuleName))
                    {
                        var newMod = new CourseModule { 
                            Title = data.NewModuleName, 
                            CourseId = doc.CourseId,
                            SortOrder = (_db.CourseModules.Where(m => m.CourseId == doc.CourseId).Max(m => (int?)m.SortOrder) ?? 0) + 1
                        };
                        _db.CourseModules.Add(newMod);
                        await _db.SaveChangesAsync();
                        doc.ModuleId = newMod.ModuleId;
                    }
                    else if (data.ModuleId.HasValue)
                    {
                        doc.ModuleId = data.ModuleId;
                    }

                    var newLesson = new Lesson { 
                        Title = data.Title, 
                        ModuleId = doc.ModuleId,
                        ContentType = data.ContentType,
                        ContentBody = data.ContentBody,
                        VideoUrl = data.VideoUrl,
                        Level = data.Level,
                        SortOrder = (_db.Lessons.Where(l => l.ModuleId == doc.ModuleId).Max(l => (int?)l.SortOrder) ?? 0) + 1
                    };
                    _db.Lessons.Add(newLesson);
                    await _db.SaveChangesAsync();
                    doc.LessonId = newLesson.LessonId;

                    // Link the file as an attachment
                    var attachment = new LessonAttachment {
                        LessonId = newLesson.LessonId,
                        FileName = doc.Title ?? "Attachment",
                        FilePath = doc.FilePath ?? ""
                    };
                    _db.LessonAttachments.Add(attachment);
                }
            }
            else if (doc.TargetType == "quiz")
            {
                var data = JsonSerializer.Deserialize<PendingExamData>(doc.PendingData, options);
                if (data != null)
                {
                    var newExam = new Exam { 
                        ExamTitle = data.ExamTitle, 
                        CourseId = doc.CourseId,
                        DurationMinutes = data.DurationMinutes,
                        PassScore = data.PassScore,
                        MaxAttempts = data.MaxAttempts,
                        Level = data.Level
                    };
                    _db.Exams.Add(newExam);
                    await _db.SaveChangesAsync();
                    doc.ExamId = newExam.ExamId;

                    if (data.Questions != null)
                    {
                        foreach (var q in data.Questions)
                        {
                            // 1. Create the base question in QuestionBank
                            var qb = new QuestionBank {
                                QuestionText = q.QuestionText,
                                QuestionType = q.QuestionType ?? "MultipleChoice",
                                Difficulty = data.Level?.ToString() ?? "1"
                            };
                            _db.QuestionBanks.Add(qb);
                            await _db.SaveChangesAsync();

                            // 2. Link QuestionBank to this Exam
                            var eq = new ExamQuestion {
                                ExamId = newExam.ExamId,
                                QuestionId = qb.QuestionId,
                                Points = 10 // Default points
                            };
                            _db.ExamQuestions.Add(eq);

                            // 3. Add Options
                            if (q.Options != null)
                            {
                                foreach (var opt in q.Options)
                                {
                                    _db.QuestionOptions.Add(new QuestionOption {
                                        QuestionId = qb.QuestionId,
                                        OptionText = opt.OptionText,
                                        IsCorrect = opt.IsCorrect
                                    });
                                }
                            }
                        }
                        await _db.SaveChangesAsync();
                    }
                }
            }
        }
        else 
        {
            // Fallback to simple name creation if PendingData is missing (for backward compatibility during dev)
            if (!string.IsNullOrWhiteSpace(doc.NewModuleName))
            {
                var newMod = new CourseModule { Title = doc.NewModuleName, CourseId = doc.CourseId };
                _db.CourseModules.Add(newMod); await _db.SaveChangesAsync(); doc.ModuleId = newMod.ModuleId;
            }
            if (!string.IsNullOrWhiteSpace(doc.NewLessonName))
            {
                var newLesson = new Lesson { Title = doc.NewLessonName, ModuleId = doc.ModuleId, ContentType = "Document" };
                _db.Lessons.Add(newLesson); await _db.SaveChangesAsync(); doc.LessonId = newLesson.LessonId;
                _db.LessonAttachments.Add(new LessonAttachment { LessonId = newLesson.LessonId, FileName = doc.Title ?? "Doc", FilePath = doc.FilePath ?? "" });
            }
            if (!string.IsNullOrWhiteSpace(doc.NewExamName))
            {
                var newExam = new Exam { ExamTitle = doc.NewExamName, CourseId = doc.CourseId };
                _db.Exams.Add(newExam); await _db.SaveChangesAsync(); doc.ExamId = newExam.ExamId;
            }
        }

        doc.ApprovalStatus = "Approved";
        doc.ApprovedBy = int.Parse(HttpContext.Session.GetString("UserID") ?? "1");
        doc.ApprovedAt = DateTime.Now;

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/approvals/{id}/reject")]
    public async Task<IActionResult> RejectDocument(int id, [FromBody] RejectDocumentDto dto)
    {
        var auth = RequireTrainingCenterManagerApi();
        if (auth != null) return auth;

        var doc = await _db.DocumentLibraries.FindAsync(id);
        if (doc == null) return NotFound();
        if (doc.ApprovalStatus == "Approved") return BadRequest(new { error = "Tài liệu này đã được phê duyệt thành công. Không thể thu hồi bằng nút Hủy." });

        doc.ApprovalStatus = "Rejected";
        doc.RejectionReason = dto?.Reason;
        doc.ApprovedBy = int.Parse(HttpContext.Session.GetString("UserID") ?? "1");
        doc.ApprovedAt = DateTime.Now;

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
