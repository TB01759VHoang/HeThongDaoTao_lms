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


    [HttpPost("/api/student/courses/{courseId}/request-extension")]
    public async Task<IActionResult> RequestExtension(int courseId, [FromBody] RequestExtensionDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var student = await _db.Users.FindAsync(userId);
        if (student == null) return NotFound("Học viên không tồn tại.");

        var assignment = await _db.TrainingAssignments
            .Include(ta => ta.Course)
            .FirstOrDefaultAsync(ta => ta.CourseId == courseId && ta.UserId == userId);

        if (assignment == null)
        {
            return BadRequest(new { error = "Không tìm thấy phân công đào tạo của khóa học này để gia hạn." });
        }

        var courseTitle = assignment.Course?.Title ?? "Khóa học";
        var studentName = student.FullName ?? student.Username ?? "Học viên";

        var managerId = assignment.AssignedBy;
        if (!managerId.HasValue || managerId == 0)
        {
            var deptManager = await _db.Users
                .Include(u => u.Roles)
                .FirstOrDefaultAsync(u => u.DepartmentId == student.DepartmentId && 
                    (u.IsDeptAdmin == true || u.Roles.Any(r => r.RoleName == "Manager" || r.RoleName == "DEPT ADMIN" || r.RoleName == "HR MANAGER")));
            managerId = deptManager?.UserId;
        }

        if (!managerId.HasValue || managerId == 0)
        {
            var fallbackManager = await _db.Users
                .Include(u => u.Roles)
                .FirstOrDefaultAsync(u => u.IsItadmin == true || u.IsDeptAdmin == true || 
                    u.Roles.Any(r => r.RoleName == "IT" || r.RoleName == "Manager" || r.RoleName == "DEPT ADMIN" || r.RoleName == "HR" || r.RoleName == "HR MANAGER"));
            managerId = fallbackManager?.UserId;
        }

        if (!managerId.HasValue || managerId == 0)
        {
            return BadRequest(new { error = "Không tìm thấy Trưởng phòng/Quản trị viên để gửi thông báo." });
        }

        var reason = string.IsNullOrWhiteSpace(dto.Reason) ? "Không có lý do cụ thể" : dto.Reason;
        var prefix = $"[GIA HẠN - ID:{assignment.AssignmentId}] {studentName} xin gia hạn '{courseTitle}'. Lý do: ";
        var notifTitle = prefix + reason;
        if (notifTitle.Length > 255)
        {
            notifTitle = notifTitle.Substring(0, 252) + "...";
        }

        int nextId = 1;
        if (await _db.Notifications.AnyAsync())
        {
            nextId = await _db.Notifications.MaxAsync(n => n.Id) + 1;
        }

        var notification = new Notification
        {
            Id = nextId,
            UserId = managerId.Value,
            Title = notifTitle,
            IsRead = false
        };

        _db.Notifications.Add(notification);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            var innerMsg = ex.InnerException?.Message ?? ex.Message;
            Console.WriteLine($"[ERROR] SaveChanges error in RequestExtension: {innerMsg}");
            return StatusCode(500, new { error = $"Lỗi cơ sở dữ liệu: {innerMsg}" });
        }

        return Ok(new { success = true });
    }

    [HttpPost("/api/student/ask-ai")]
    public async Task<IActionResult> AskAI([FromBody] StudentQuestionDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var isEnrolled = await _db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == dto.CourseId);
        if (!isEnrolled) return Forbid();

        var course = await _db.Courses.FindAsync(dto.CourseId);
        var lesson = await _db.Lessons.FindAsync(dto.LessonId);

        var courseTitle = course?.Title ?? "Khoa hoc";
        var lessonContext = lesson?.Title ?? "Kien thuc chung";
        if (lesson != null && !string.IsNullOrEmpty(lesson.ContentBody))
        {
            lessonContext += " - Noi dung tom tat: " + lesson.ContentBody;
        }

        if (lessonContext.Length > 2000) lessonContext = lessonContext[..2000];

        var answer = await _aiService.AnswerStudentQuestionAsync(courseTitle, lessonContext, dto.Question);
        return Ok(new { answer });
    }

    // ============================================================
    // API: L? TR�NH H?C (LEARNING PATHS)
    // ============================================================
    [HttpGet("/api/student/learning-paths")]
    public async Task<IActionResult> GetLearningPaths()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var paths = await _db.LearningPaths
            .Include(p => p.PathCourses)
                .ThenInclude(pc => pc.Course)
            .Include(p => p.UserPathProgresses.Where(upp => upp.UserId == userId.Value))
            .ToListAsync();

        var result = paths.Select(p =>
        {
            var progress = p.UserPathProgresses.FirstOrDefault();
            var courses = p.PathCourses.OrderBy(pc => pc.StepOrder).Select(pc => new
            {
                courseId = pc.CourseId,
                title = pc.Course?.Title ?? "N/A",
                stepOrder = pc.StepOrder
            });
            return new
            {
                pathId = p.PathId,
                pathName = p.PathName,
                description = p.Description,
                totalCourses = p.PathCourses.Count,
                status = progress?.Status ?? "NotStarted",
                percentComplete = progress?.PercentComplete ?? 0,
                courses
            };
        });

        return Json(result);
    }

    [HttpPost("/api/student/learning-paths/{pathId}/start")]
    public async Task<IActionResult> StartLearningPath(int pathId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var path = await _db.LearningPaths.FindAsync(pathId);
        if (path == null) return NotFound();

        var existing = await _db.UserPathProgresses.FindAsync(userId.Value, pathId);
        if (existing == null)
        {
            _db.UserPathProgresses.Add(new UserPathProgress
            {
                UserId = userId.Value,
                PathId = pathId,
                Status = "InProgress",
                PercentComplete = 0
            });
            await _db.SaveChangesAsync();
        }

        return Ok(new { success = true });
    }

    // ============================================================
    // API: TH�NG B�O (NOTIFICATIONS)
    // ============================================================
    [HttpGet("/api/student/notifications")]
    public async Task<IActionResult> GetNotifications()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        try
        {
            var user = await _db.Users.FindAsync(userId.Value);
            int? userDeptId = user?.DepartmentId;

            var enrolledCourseIds = await _db.Enrollments
                .Where(e => e.UserId == userId.Value && e.Status != "Completed")
                .Select(e => e.CourseId)
                .ToListAsync();

            var examsToday = await _db.Exams
                .Where(e => 
                    (
                        (e.CourseId.HasValue && enrolledCourseIds.Contains(e.CourseId)) || 
                        (e.TargetDepartmentId.HasValue && e.TargetDepartmentId.Value == userDeptId) ||
                        (!e.CourseId.HasValue && !e.TargetDepartmentId.HasValue)
                    )
                    && e.StartDate <= DateTime.Now 
                    && (e.EndDate == null || e.EndDate >= DateTime.Now)
                )
                .ToListAsync();

            bool hasNew = false;
            foreach (var exam in examsToday)
            {
                var isFinished = await _db.UserExams.AnyAsync(ue => ue.ExamId == exam.ExamId && ue.UserId == userId.Value && ue.IsFinish == true);
                if (isFinished) continue;

                string todayTitle = $"Hôm nay bạn có lịch thi bài '{exam.ExamTitle}'!";
                if (todayTitle.Length > 255) todayTitle = todayTitle.Substring(0, 252) + "...";

                var exists = await _db.Notifications.AnyAsync(n => n.UserId == userId.Value && n.Title == todayTitle);
                if (!exists)
                {
                    _db.Notifications.Add(new Notification
                    {
                        UserId = userId.Value,
                        Title = todayTitle,
                        IsRead = false
                    });
                    hasNew = true;
                }
            }
            if (hasNew)
            {
                await _db.SaveChangesAsync();
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error checking today's exams: {ex.Message}");
        }

        var notifications = await _db.Notifications
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.Id)
            .Take(30)
            .Select(n => new
            {
                id = n.Id,
                title = n.Title,
                isRead = n.IsRead ?? false
            })
            .ToListAsync();

        var unreadCount = notifications.Count(n => !n.isRead);

        return Json(new { notifications, unreadCount });
    }

    [HttpPost("/api/student/notifications/{id}/read")]
    public async Task<IActionResult> MarkNotificationRead(int id)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var notif = await _db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId);
        if (notif == null) return NotFound();

        notif.IsRead = true;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/student/notifications/read-all")]
    public async Task<IActionResult> MarkAllNotificationsRead()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var unread = await _db.Notifications.Where(n => n.UserId == userId && n.IsRead != true).ToListAsync();
        foreach (var n in unread) n.IsRead = true;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: SỰ KIỆN ĐÀO TẠO OFFLINE
    // ============================================================
    [HttpGet("/api/student/offline-events")]
    public async Task<IActionResult> GetOfflineEvents()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var events = await _db.OfflineTrainingEvents
            .Include(e => e.Course)
            .Include(e => e.AttendanceLogs)
            .OrderBy(e => e.StartTime)
            .Select(e => new
            {
                eventId = e.EventId,
                title = e.Title,
                courseTitle = e.Course != null ? e.Course.Title : "N/A",
                location = e.Location,
                instructor = e.Instructor,
                shift = e.Shift,
                startTime = e.StartTime,
                endTime = e.EndTime,
                attendanceStartTime = e.AttendanceStartTime,
                attendanceEndTime = e.AttendanceEndTime,
                departmentId = e.DepartmentId,
                isRegistered = e.AttendanceLogs.Any(a => a.UserId == userId.Value),
                attendanceStatus = e.AttendanceLogs.Where(a => a.UserId == userId.Value).Select(a => a.AttendanceStatus).FirstOrDefault()
            })
            .ToListAsync();

        return Json(events);
    }

    [HttpPost("/api/student/checkin/{eventId}")]
    public async Task<IActionResult> Checkin(int eventId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var ev = await _db.OfflineTrainingEvents.FindAsync(eventId);
        if (ev == null) return NotFound();

        var now = DateTime.Now;
        if (ev.AttendanceStartTime.HasValue && now < ev.AttendanceStartTime.Value)
            return BadRequest(new { error = "Chưa đến giờ điểm danh." });
        if (ev.AttendanceEndTime.HasValue && now > ev.AttendanceEndTime.Value)
            return BadRequest(new { error = "Đã hết giờ điểm danh." });

        var log = await _db.AttendanceLogs.FirstOrDefaultAsync(a => a.EventId == eventId && a.UserId == userId.Value);
        if (log == null)
        {
            log = new AttendanceLog { 
                EventId = eventId, 
                UserId = userId.Value, 
                Status = true, 
                AttendanceStatus = "Present",
                CheckInTime = DateTime.Now
            };
            _db.AttendanceLogs.Add(log);
        }
        else
        {
            if (log.AttendanceStatus == "Present") return BadRequest(new { error = "Bạn đã điểm danh rồi." });
            log.Status = true;
            log.AttendanceStatus = "Present";
            log.CancelReason = null;
            log.CheckInTime = DateTime.Now;
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/student/offline-events/{eventId}/register")]
    public async Task<IActionResult> RegisterOfflineEvent(int eventId)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var ev = await _db.OfflineTrainingEvents
            .Include(e => e.AttendanceLogs)
            .FirstOrDefaultAsync(e => e.EventId == eventId);
        if (ev == null) return NotFound();

        if (ev.AttendanceLogs.Any(a => a.UserId == userId.Value))
            return BadRequest(new { error = "Bạn đã đăng ký sự kiện này rồi." });

        var userDeptId = HttpContext.Session.GetString("DepartmentID");
        if (ev.DepartmentId.HasValue && userDeptId != null && ev.DepartmentId.Value.ToString() != userDeptId)
            return BadRequest(new { error = "Sự kiện này chỉ dành cho phòng ban khác." });

        _db.AttendanceLogs.Add(new AttendanceLog
        {
            EventId = eventId,
            UserId = userId.Value,
            Status = true,
            AttendanceStatus = "Registered"
        });
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: KH?O S�T (SURVEYS)
    // ============================================================
    // NEW: API Lấy lịch làm bài kiểm tra
    [HttpGet("/api/student/upcoming-quizzes")]
    public async Task<IActionResult> GetUpcomingQuizzes()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var user = await _db.Users.FindAsync(userId.Value);
        int? userDeptId = user?.DepartmentId;

        var enrolledCourseIds = await _db.Enrollments
            .Where(e => e.UserId == userId.Value && e.Status != "Completed")
            .Select(e => e.CourseId)
            .ToListAsync();

        var exams = await _db.Exams
            .Include(e => e.Course)
            .Where(e => 
                (
                    (e.CourseId.HasValue && enrolledCourseIds.Contains(e.CourseId)) || 
                    (e.TargetDepartmentId.HasValue && e.TargetDepartmentId.Value == userDeptId) ||
                    (!e.CourseId.HasValue && !e.TargetDepartmentId.HasValue)
                ) 
                && (e.EndDate == null || e.EndDate > DateTime.Now)
            )
            .Select(e => new
            {
                examId = e.ExamId,
                title = e.ExamTitle,
                courseTitle = e.Course != null ? e.Course.Title : "Kiểm tra phòng ban",
                courseId = e.CourseId ?? 0,
                startTime = e.StartDate,
                endTime = e.EndDate,
                passScore = e.PassScore,
                duration = e.DurationMinutes
            })
            .ToListAsync();

        return Json(exams);
    }

    [HttpGet("/api/student/surveys")]
    public async Task<IActionResult> GetSurveys()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var surveys = await _db.Surveys
            .Include(s => s.SurveyResults)
            .OrderByDescending(s => s.SurveyId)
            .Select(s => new
            {
                surveyId = s.SurveyId,
                title = s.Title,
                description = s.Description,
                expiredDate = s.ExpiredDate,
                isCompleted = s.SurveyResults.Any(r => r.UserId == userId.Value),
                isExpired = s.ExpiredDate != null && s.ExpiredDate < DateTime.Now
            })
            .ToListAsync();

        return Json(surveys);
    }

    [HttpPost("/api/student/surveys/{surveyId}/submit")]
    public async Task<IActionResult> SubmitSurvey(int surveyId, [FromBody] SurveySubmitDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var survey = await _db.Surveys.FindAsync(surveyId);
        if (survey == null) return NotFound();

        if (survey.ExpiredDate.HasValue && survey.ExpiredDate < DateTime.Now)
            return BadRequest(new { error = "Khao sat da het han." });

        var existing = await _db.SurveyResults.FirstOrDefaultAsync(r => r.SurveyId == surveyId && r.UserId == userId);
        if (existing != null)
            return BadRequest(new { error = "Ban da hoan thanh khao sat nay roi." });

        _db.SurveyResults.Add(new SurveyResult
        {
            SurveyId = surveyId,
            UserId = userId.Value,
            AnswerData = dto.AnswerData,
            SubmittedAt = DateTime.Now
        });
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
