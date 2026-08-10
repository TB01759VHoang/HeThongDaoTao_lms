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

public partial class ITController : Controller
{


    [HttpGet("/api/it/schedules")]
    public async Task<IActionResult> GetSchedules()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var schedules = await _db.OfflineTrainingEvents
            .AsNoTracking()
            .Include(e => e.Course)
            .Include(e => e.AttendanceLogs)
            .OrderBy(e => e.StartTime)
            .Select(e => new
            {
                eventId = e.EventId,
                title = e.Title ?? (e.Course != null ? e.Course.Title : "Lịch học"),
                courseId = e.CourseId,
                courseTitle = e.Course != null ? e.Course.Title : "N/A",
                instructor = e.Instructor,
                location = e.Location,
                startTime = e.StartTime,
                endTime = e.EndTime,
                departmentId = e.DepartmentId,
                attendanceStartTime = e.AttendanceStartTime,
                attendanceEndTime = e.AttendanceEndTime,
                currentParticipants = e.AttendanceLogs.Count(),
                notes = e.Notes,
                shift = e.Shift,
                session = e.Session,
                status = e.Status ?? (e.EndTime < DateTime.Now ? "Đã kết thúc" : (e.StartTime > DateTime.Now ? "Sắp diễn ra" : "Đang diễn ra"))
            })
            .ToListAsync();

        var courseOptions = await _db.Courses
            .AsNoTracking()
            .Where(c => c.Status != "Deleted")
            .OrderBy(c => c.Title)
            .Select(c => new { c.CourseId, c.Title })
            .ToListAsync();

        var deptOptions = await _db.Departments
            .AsNoTracking()
            .OrderBy(d => d.DepartmentName)
            .Select(d => new { d.DepartmentId, d.DepartmentName })
            .ToListAsync();

        return Json(new { schedules, courseOptions, deptOptions });
    }

    [HttpPost("/api/it/schedules")]
    public async Task<IActionResult> CreateSchedule([FromBody] ScheduleDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        if (dto.CourseId <= 0) return BadRequest(new { error = "Bạn phải chọn khóa học." });
        if (dto.StartTime == null || dto.EndTime == null || dto.EndTime <= dto.StartTime)
            return BadRequest(new { error = "Thời gian lịch học không hợp lệ." });

        var schedule = new OfflineTrainingEvent
        {
            CourseId = dto.CourseId,
            Title = dto.Title?.Trim(),
            Instructor = dto.Instructor?.Trim(),
            Location = dto.Location?.Trim(),
            StartTime = dto.StartTime,
            EndTime = dto.EndTime,
            DepartmentId = dto.DepartmentId,
            AttendanceStartTime = dto.AttendanceStartTime,
            AttendanceEndTime = dto.AttendanceEndTime,
            Notes = dto.Notes?.Trim(),
            Shift = dto.Shift?.Trim(),
            Session = dto.Session?.Trim() ?? CalculateSession(dto.StartTime),
            Status = dto.Status?.Trim() ?? (dto.EndTime < DateTime.Now ? "Đã kết thúc" : (dto.StartTime > DateTime.Now ? "Sắp diễn ra" : "Đang diễn ra")),
            CreatedBy = int.Parse(HttpContext.Session.GetString("UserID") ?? "1"),
            CreatedAt = DateTime.Now
        };

        _db.OfflineTrainingEvents.Add(schedule);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, eventId = schedule.EventId });
    }

    [HttpPut("/api/it/schedules/{id}")]
    public async Task<IActionResult> UpdateSchedule(int id, [FromBody] ScheduleDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        var schedule = await _db.OfflineTrainingEvents.FindAsync(id);
        if (schedule == null) return NotFound();
        if (dto.CourseId <= 0) return BadRequest(new { error = "Bạn phải chọn khóa học." });
        if (dto.StartTime == null || dto.EndTime == null || dto.EndTime <= dto.StartTime)
            return BadRequest(new { error = "Thời gian lịch học không hợp lệ." });

        schedule.CourseId = dto.CourseId;
        schedule.Title = dto.Title?.Trim();
        schedule.Instructor = dto.Instructor?.Trim();
        schedule.Location = dto.Location?.Trim();
        schedule.StartTime = dto.StartTime;
        schedule.EndTime = dto.EndTime;
        schedule.DepartmentId = dto.DepartmentId;
        schedule.AttendanceStartTime = dto.AttendanceStartTime;
        schedule.AttendanceEndTime = dto.AttendanceEndTime;
        schedule.Notes = dto.Notes?.Trim();
        schedule.Shift = dto.Shift?.Trim();
        schedule.Session = dto.Session?.Trim() ?? CalculateSession(dto.StartTime);
        schedule.Status = dto.Status?.Trim() ?? (dto.EndTime < DateTime.Now ? "Đã kết thúc" : (dto.StartTime > DateTime.Now ? "Sắp diễn ra" : "Đang diễn ra"));

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/it/schedules/{id}")]
    public async Task<IActionResult> DeleteSchedule(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        var schedule = await _db.OfflineTrainingEvents
            .Include(e => e.AttendanceLogs)
            .FirstOrDefaultAsync(e => e.EventId == id);
        if (schedule == null) return NotFound();

        _db.AttendanceLogs.RemoveRange(schedule.AttendanceLogs);
        _db.OfflineTrainingEvents.Remove(schedule);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ======================================
    // API: ATTENDANCE MANAGEMENT (FOR IT ADMIN)
    // ======================================
    [HttpGet("/api/it/attendance")]
    public async Task<IActionResult> GetAttendance(int? eventId, int? departmentId)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        if (eventId.HasValue && eventId.Value > 0)
        {
            var ev = await _db.OfflineTrainingEvents.FindAsync(eventId.Value);
            if (ev == null) return NotFound();

            var targetDeptId = departmentId ?? ev.DepartmentId;

            var userQuery = _db.Users.Where(u => u.Status == "Active");
            if (targetDeptId.HasValue && targetDeptId.Value > 0)
                userQuery = userQuery.Where(u => u.DepartmentId == targetDeptId.Value);

            var users = await userQuery.ToListAsync();
            var logs = await _db.AttendanceLogs.Where(a => a.EventId == eventId.Value).ToListAsync();

            var result = users.Select(u => {
                var log = logs.FirstOrDefault(l => l.UserId == u.UserId);
                return new {
                    userId = u.UserId,
                    eventId = eventId.Value,
                    fullName = u.FullName ?? u.Username,
                    employeeCode = u.EmployeeCode,
                    departmentName = _db.Departments.Where(d => d.DepartmentId == u.DepartmentId).Select(d => d.DepartmentName).FirstOrDefault() ?? "N/A",
                    eventName = ev.Title,
                    checkInTime = log?.CheckInTime,
                    status = log?.AttendanceStatus ?? "Absent",
                    cancelReason = log?.CancelReason
                };
            }).ToList();

            return Json(result);
        }
        else
        {
            var query = _db.AttendanceLogs
                .Include(a => a.User)
                    .ThenInclude(u => u.Department)
                .Include(a => a.Event)
                .AsQueryable();

            if (departmentId.HasValue && departmentId.Value > 0)
                query = query.Where(a => a.User.DepartmentId == departmentId.Value);

            var logs = await query
                .OrderByDescending(a => a.CheckInTime)
                .Take(200)
                .Select(a => new {
                    userId = a.UserId,
                    eventId = a.EventId,
                    fullName = a.User.FullName,
                    employeeCode = a.User.EmployeeCode,
                    departmentName = a.User.Department != null ? a.User.Department.DepartmentName : "N/A",
                    eventName = a.Event.Title,
                    checkInTime = a.CheckInTime,
                    status = a.AttendanceStatus,
                    cancelReason = a.CancelReason
                })
                .ToListAsync();

            return Json(logs);
        }
    }

    [HttpPost("/api/it/attendance/update")]
    public async Task<IActionResult> UpdateAttendanceStatus([FromBody] ItUpdateAttendanceDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var schedule = await _db.OfflineTrainingEvents.FindAsync(dto.EventId);
        if (schedule == null) return NotFound(new { error = "Sự kiện không tồn tại." });

        var log = await _db.AttendanceLogs.FirstOrDefaultAsync(a => a.EventId == dto.EventId && a.UserId == dto.UserId);

        if (dto.Status == "Present" && schedule.AttendanceEndTime.HasValue && DateTime.Now > schedule.AttendanceEndTime.Value)
        {
            if (log == null || log.AttendanceStatus != "Present")
            {
                return BadRequest(new { error = "Đã quá thời gian điểm danh, không thể đánh dấu Có mặt." });
            }
        }

        if (log == null)
        {
            log = new AttendanceLog {
                EventId = dto.EventId,
                UserId = dto.UserId,
                Status = dto.Status == "Present",
                AttendanceStatus = dto.Status,
                CheckInTime = dto.Status == "Present" ? DateTime.Now : null
            };
            _db.AttendanceLogs.Add(log);
        }
        else
        {
            log.Status = dto.Status == "Present";
            log.AttendanceStatus = dto.Status;
            if (dto.Status == "Present" && log.CheckInTime == null) log.CheckInTime = DateTime.Now;
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/it/attendance/bulk-absent")]
    public async Task<IActionResult> BulkMarkAbsent([FromBody] ItBulkAbsentDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var logs = await _db.AttendanceLogs
            .Where(a => a.EventId == dto.EventId && (a.AttendanceStatus == "Registered" || a.AttendanceStatus == null))
            .ToListAsync();

        foreach (var log in logs)
        {
            log.Status = false;
            log.AttendanceStatus = "Absent";
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true, count = logs.Count });
    }
}
