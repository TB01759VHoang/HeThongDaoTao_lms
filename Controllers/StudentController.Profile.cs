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


    [HttpGet("/api/student/certificates")]
    public async Task<IActionResult> Certificates()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var certs = await _db.Certificates
            .Include(c => c.Course)
            .Where(c => c.UserId == userId)
            .OrderByDescending(c => c.IssueDate)
            .Select(c => new
            {
                certId = c.CertId,
                certCode = c.CertCode,
                courseName = c.Course != null ? c.Course.Title : "N/A",
                issueDate = c.IssueDate
            })
            .ToListAsync();

        return Json(certs);
    }

    [HttpGet("/api/student/achievements")]
    public async Task<IActionResult> Achievements()
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var userPoint = await _db.UserPoints
            .FirstOrDefaultAsync(up => up.UserId == userId);

        var badges = await _db.UserBadges
            .Include(ub => ub.Badge)
            .Where(ub => ub.UserId == userId)
            .OrderByDescending(ub => ub.EarnedDate)
            .Select(ub => new
            {
                badgeName = ub.Badge.BadgeName,
                description = ub.Badge.RequirementDescription,
                iconUrl = ub.Badge.ImageUrl,
                earnedDate = ub.EarnedDate
            })
            .ToListAsync();

        var leaderboard = await _db.UserPoints
            .Include(up => up.User)
            .OrderByDescending(up => up.TotalPoints)
            .Take(10)
            .Select(up => new
            {
                userId = up.UserId,
                fullName = up.User.FullName,
                totalPoints = up.TotalPoints
            })
            .ToListAsync();

        return Json(new
        {
            totalPoints = userPoint?.TotalPoints ?? 0,
            badges,
            leaderboard
        });
    }

    // ============================================================
    // API: �?I M?T KH?U
    // ============================================================
    [HttpPost("/api/student/change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var user = await _db.Users.FindAsync(userId.Value);
        if (user == null) return NotFound();

        // Ki?m tra m?t kh?u cu
        var oldHash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(dto.OldPassword));
        if (!Convert.ToHexString(user.PasswordHash ?? []).Equals(Convert.ToHexString(oldHash), StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = "Mat khau cu khong chinh xac." });

        if (string.IsNullOrWhiteSpace(dto.NewPassword) || dto.NewPassword.Length < 6)
            return BadRequest(new { error = "Mat khau moi phai co it nhat 6 ky tu." });

        user.PasswordHash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(dto.NewPassword));
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: C?P NH?T H? SO C� NH�N
    // ============================================================
    [HttpGet("/api/student/profile")]
    public async Task<IActionResult> GetProfile()
    {
        try {
            var userId = GetCurrentUserId();
            if (userId == null) return Unauthorized();

            var user = await _db.Users
                .Include(u => u.Department)
                .Include(u => u.JobTitle)
                .FirstOrDefaultAsync(u => u.UserId == userId.Value);

            if (user == null) return NotFound();

            return Json(new
            {
                userId = user.UserId,
                username = user.Username,
                fullName = user.FullName,
                email = user.Email,
                department = user.Department?.DepartmentName ?? "N/A",
                jobTitle = user.JobTitle?.TitleName ?? "N/A",
                employeeCode = user.EmployeeCode,
                status = user.Status
            });
        } catch (Exception ex) {
            _logger.LogError(ex, "Profile Error");
            return StatusCode(500, new { error = "Lỗi Profile: " + ex.Message });
        }
    }

    [HttpPut("/api/student/profile")]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto dto)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var user = await _db.Users.FindAsync(userId.Value);
        if (user == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(dto.FullName)) user.FullName = dto.FullName;
        if (!string.IsNullOrWhiteSpace(dto.Email))
        {
            user.Email = dto.Email.Trim().ToLower();
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
