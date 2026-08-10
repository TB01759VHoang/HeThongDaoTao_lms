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


    [HttpGet("/api/hr/schedules")]
    public async Task<IActionResult> GetHrSchedules()
    {
        var auth = RequireManager();
        if (auth != null) return Json(new List<object>());

        int deptId = GetCurrentDeptId();

        var schedules = await _db.OfflineTrainingEvents
            .AsNoTracking()
            .Include(e => e.Course)
            .Where(e => deptId <= 0 || e.DepartmentId == null || e.DepartmentId == deptId)
            .OrderByDescending(e => e.StartTime)
            .Select(e => new
            {
                eventId = e.EventId,
                title = e.Title ?? (e.Course != null ? e.Course.Title : "Lịch học"),
                courseTitle = e.Course != null ? e.Course.Title : "N/A",
                location = e.Location,
                startTime = e.StartTime,
                endTime = e.EndTime,
                status = e.Status ?? (e.EndTime < DateTime.Now ? "Đã kết thúc" : "Sắp diễn ra")
            })
            .ToListAsync();

        return Json(schedules);
    }

    [HttpGet("/api/hr/schedules/{id}/attendance")]
    public async Task<IActionResult> GetScheduleAttendance(int id)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        if (deptId <= 0) return Unauthorized();

        var schedule = await _db.OfflineTrainingEvents.FindAsync(id);
        if (schedule == null) return NotFound();

        // Lấy tất cả user trong phòng ban
        var users = await _db.Users
            .Where(u => u.DepartmentId == deptId && u.Status == "Active")
            .ToListAsync();

        var logs = await _db.AttendanceLogs
            .Where(a => a.EventId == id)
            .ToListAsync();

        var resultLogs = users.Select(u => {
            var log = logs.FirstOrDefault(l => l.UserId == u.UserId);
            return new {
                userId = u.UserId,
                fullName = u.FullName ?? u.Username,
                status = log?.AttendanceStatus ?? "Absent",
                checkInTime = log?.CheckInTime,
                cancelReason = log?.CancelReason
            };
        }).ToList();

        return Json(new { schedule, logs = resultLogs });
    }

    [HttpPost("/api/hr/attendance/cancel")]
    public async Task<IActionResult> CancelAttendance([FromBody] CancelAttendanceDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var log = await _db.AttendanceLogs.FirstOrDefaultAsync(a => a.EventId == dto.EventId && a.UserId == dto.UserId);
        if (log == null) return NotFound();

        log.AttendanceStatus = "Cancelled";
        log.Status = false;
        log.CancelReason = dto.Reason;
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }
}
