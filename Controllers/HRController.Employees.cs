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


    // API: Danh sách nhân viên để phân công & quản lý
    [HttpGet("/api/hr/employees")]
    public async Task<IActionResult> GetEmployees(int? departmentId)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        int currentDeptId = GetCurrentDeptId();
        int currentUserId = GetCurrentUserId();
        var query = _db.Users
            .Include(u => u.Department)
            .Where(u => u.UserId != currentUserId)
            .AsQueryable();

        var isTrainingCenter = IsTrainingCenter();
        if (currentDeptId > 0 && !isTrainingCenter)
            query = query.Where(u => u.DepartmentId == currentDeptId);
        else if (departmentId.HasValue && departmentId.Value > 0)
            query = query.Where(u => u.DepartmentId == departmentId.Value);

        var employees = await query
            .Select(u => new
            {
                userId = u.UserId,
                fullName = u.FullName,
                department = u.Department != null ? u.Department.DepartmentName : "N/A",
                employeeCode = u.EmployeeCode,
                email = u.Email,
                status = u.Status,
                assignedCount = _db.TrainingAssignments.Count(ta => ta.UserId == u.UserId),
                completedCount = _db.Enrollments.Count(e => e.UserId == u.UserId && e.Status == "Completed")
            })
            .OrderBy(u => u.fullName)
            .ToListAsync();

        return Json(employees);
    }

    // NEW: API Lấy chi tiết Hồ sơ năng lực (Profile) của 1 nhân viên
    [HttpGet("/api/hr/employees/{id}/profile")]
    public async Task<IActionResult> GetEmployeeProfile(int id)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var user = await _db.Users
            .Include(u => u.Department)
            .Include(u => u.JobTitle)
            .FirstOrDefaultAsync(u => u.UserId == id);

        if (user == null) return NotFound("User not found");

        int myDeptId = GetCurrentDeptId();
        if (!IsTrainingCenter() && myDeptId > 0 && user.DepartmentId != myDeptId)
            return Forbid();

        var assignmentsList = await _db.TrainingAssignments
            .Include(ta => ta.Course)
            .Where(ta => ta.UserId == id)
            .ToListAsync();

        var enrollmentsList = await _db.Enrollments
            .Include(e => e.Course)
            .Where(e => e.UserId == id)
            .ToListAsync();

        var allCourses = new List<object>();
        var seenCourseIds = new HashSet<int>();

        var groupedAssignments = assignmentsList
            .Where(ta => ta.CourseId.HasValue)
            .GroupBy(ta => ta.CourseId.Value)
            .Select(g => g.OrderByDescending(ta => ta.DueDate ?? DateTime.MaxValue).First())
            .ToList();

        foreach (var ta in groupedAssignments)
        {
            var enroll = enrollmentsList.FirstOrDefault(e => e.CourseId == ta.CourseId.Value);
            allCourses.Add(new {
                courseId = ta.CourseId.Value,
                title = ta.Course?.Title ?? "Khóa học",
                progress = enroll?.ProgressPercent ?? 0,
                status = enroll?.Status ?? "NotStarted",
                assignmentId = (int?)ta.AssignmentId,
                dueDate = ta.DueDate
            });
            seenCourseIds.Add(ta.CourseId.Value);
        }

        foreach (var e in enrollmentsList)
        {
            if (e.CourseId.HasValue && !seenCourseIds.Contains(e.CourseId.Value))
            {
                allCourses.Add(new {
                    courseId = e.CourseId.Value,
                    title = e.Course?.Title ?? "Khóa học",
                    progress = e.ProgressPercent ?? 0,
                    status = e.Status ?? "NotStarted",
                    assignmentId = (int?)null,
                    dueDate = (DateTime?)null
                });
            }
        }

        var skills = await _db.UserSkills
            .Include(s => s.Skill)
            .Where(s => s.UserId == id)
            .Select(s => new {
                skillName = s.Skill!.SkillName,
                score = s.LevelScore,
                lastEvaluated = s.LastAssessed
            })
            .ToListAsync();

        return Json(new {
            fullName = user.FullName,
            email = user.Email,
            employeeCode = user.EmployeeCode,
            departmentName = user.Department?.DepartmentName ?? "N/A",
            jobTitle = user.JobTitle?.TitleName ?? "N/A",
            status = user.Status,
            courses = allCourses,
            skills = skills
        });
    }

    // NEW: Manager vô hiệu hóa nhân viên trong phòng
    [HttpPatch("/api/hr/employees/{id}/status")]
    public async Task<IActionResult> UpdateEmployeeStatus(int id, [FromBody] string status)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var user = await _db.Users.FindAsync(id);
        if (user == null) return NotFound();

        // Security: Manager chỉ được sửa người trong phòng mình
        int myDeptId = GetCurrentDeptId();
        if (!IsTrainingCenter() && myDeptId > 0 && user.DepartmentId != myDeptId)
            return Forbid();

        user.Status = status == "Active" ? "Active" : "Inactive";
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // NEW: Tạo nhân viên mới trong phòng ban
    [HttpPost("/api/hr/employees")]
    public async Task<IActionResult> CreateEmployee([FromBody] CreateEmployeeDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        if (deptId == 0) return BadRequest("Chỉ Trưởng phòng mới có thể tạo nhân sự.");

        GenerateEmailAndUsername(dto.FullName, dto.EmployeeCode, out string username, out string email);

        if (await _db.Users.AnyAsync(u => u.Email == email || u.Username == username))
            return BadRequest("Email hoặc Username đã tồn tại.");

        var user = new User
        {
            Username = username,
            PasswordHash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes("123456")),
            FullName = dto.FullName,
            Email = email,
            EmployeeCode = dto.EmployeeCode,
            DepartmentId = deptId,
            IsItadmin = false,
            Status = "Active"
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, userId = user.UserId });
    }
}
