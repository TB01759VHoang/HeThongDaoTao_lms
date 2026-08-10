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

    // API: Thống kê tổng quan hệ thống
    [HttpGet("/api/it/stats")]
    public async Task<IActionResult> Stats()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var totalUsers = await _db.Users.CountAsync();
        var activeUsers = await _db.Users.CountAsync(u => u.Status == "Active");
        var totalDepartments = await _db.Departments.CountAsync();

        var firstDayOfMonth = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 1);
        var createdThisMonth = await _db.AuditLogs
            .CountAsync(a => a.TableName == "Users" && a.ActionType == "INSERT" && a.CreatedAt >= firstDayOfMonth);

        var userRoleDist = await _db.Roles
            .AsNoTracking()
            .Select(r => new
            {
                role = r.RoleName ?? "Chưa gán role",
                count = r.Users.Count()
            })
            .Where(x => x.count > 0)
            .OrderByDescending(x => x.count)
            .ToDictionaryAsync(x => x.role, x => x.count);

        if (!userRoleDist.Any())
        {
            userRoleDist["IT Admin"] = await _db.Users.CountAsync(u => u.IsItadmin == true);
            userRoleDist["Học viên"] = await _db.Users.CountAsync(u => u.IsItadmin != true);
        }

        return Json(new
        {
            totalUsers,
            activeUsers,
            totalDepartments,
            createdThisMonth,
            userRoleDist
        });
    }

    // API: System settings
    [HttpGet("/api/it/settings")]
    public async Task<IActionResult> GetSettings()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var settings = await _db.SystemSettings
            .Select(s => new { s.SettingKey, s.SettingValue, s.ModifiedAt, Description = (string?)null })
            .ToListAsync();
        return Json(settings);
    }

    // API: Cập nhật setting
    [HttpPut("/api/it/settings/{key}")]
    public async Task<IActionResult> UpdateSetting(string key, [FromBody] string value)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var setting = await _db.SystemSettings.FirstOrDefaultAsync(s => s.SettingKey == key);
        if (setting == null) return NotFound();

        setting.SettingValue = value;
        setting.ModifiedAt = DateTime.Now;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // API: Audit logs
    [HttpGet("/api/it/auditlogs")]
    public async Task<IActionResult> GetAuditLogs(string? actionType, int page = 1, int pageSize = 20)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var query = _db.AuditLogs
            .Include(a => a.User)
            .AsQueryable();

        if (!string.IsNullOrEmpty(actionType))
            query = query.Where(a => a.ActionType == actionType);

        var total = await query.CountAsync();
        var logs = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                logId = a.LogId,
                userName = a.User != null ? a.User.FullName : "Hệ thống",
                actionType = a.ActionType,
                tableName = a.TableName,
                description = a.Description,
                ipAddress = a.Ipaddress,
                createdAt = a.CreatedAt
            })
            .ToListAsync();

        return Json(new { total, page, logs });
    }

    public class ItBulkAbsentDto
    {
        public int EventId { get; set; }
    }

    public class ItUpdateAttendanceDto
    {
        public int EventId { get; set; }
        public int UserId { get; set; }
        public string Status { get; set; } = "Absent";
    }

    // ============================================================
    // API: LẦN ĐĂNG NHẬP GẦN NHẤT / ACTIVE USERS
    // ============================================================
    [HttpGet("/api/it/users/active-stats")]
    public async Task<IActionResult> GetActiveUserStats()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var thirtyDaysAgo = DateTime.Now.AddDays(-30);
        var recentActive = await _db.Users
            .Where(u => u.LastLogin >= thirtyDaysAgo && u.Status == "Active")
            .CountAsync();
        var neverLoggedIn = await _db.Users.CountAsync(u => u.LastLogin == null && u.Status == "Active");

        return Json(new
        {
            recentlyActive = recentActive,
            neverLoggedIn,
            totalActive = await _db.Users.CountAsync(u => u.Status == "Active")
        });
    }
}
