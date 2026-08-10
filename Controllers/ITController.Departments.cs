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


    // API: Danh sách departments
    [HttpGet("/api/it/departments")]
    public async Task<IActionResult> GetDepartments()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var departments = await _db.Departments
            .Select(d => new {
                d.DepartmentId,
                d.DepartmentName,
                parentId = d.ParentDeptId,
                userCount = d.Users.Count(),
                managerId = d.ManagerId,
                managerName = _db.Users.Where(u => u.UserId == d.ManagerId).Select(u => u.FullName).FirstOrDefault()
            })
            .ToListAsync();
        return Json(departments);
    }

    [HttpGet("/api/it/departments/{id}")]
    public async Task<IActionResult> GetDepartmentDetails(int id)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var department = await _db.Departments.FirstOrDefaultAsync(d => d.DepartmentId == id);
        if (department == null) return NotFound(new { error = "Khong tim thay phong ban." });

        var employees = await _db.Users
            .Include(u => u.JobTitle)
            .Include(u => u.Roles)
            .Where(u => u.DepartmentId == id)
            .OrderBy(u => u.FullName)
            .Select(u => new
            {
                userId = u.UserId,
                fullName = u.FullName,
                username = u.Username,
                email = u.Email,
                employeeCode = u.EmployeeCode,
                status = u.Status,
                jobTitle = u.JobTitle != null ? u.JobTitle.TitleName : null,
                isDepartmentManager = department.ManagerId == u.UserId,
                roles = u.Roles.Select(r => new { r.RoleId, r.RoleName }).ToList()
            })
            .ToListAsync();

        return Json(new
        {
            departmentId = department.DepartmentId,
            departmentName = department.DepartmentName,
            managerId = department.ManagerId,
            employees
        });
    }

    [HttpPut("/api/it/departments/{id}/manager")]
    public async Task<IActionResult> AssignDepartmentManager(int id, [FromBody] AssignDepartmentManagerDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var department = await _db.Departments.FindAsync(id);
        if (department == null) return NotFound(new { error = "Khong tim thay phong ban." });

        var user = await _db.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == dto.UserId);
        if (user == null) return NotFound(new { error = "Khong tim thay nhan vien." });

        user.DepartmentId = id;
        user.IsDeptAdmin = true;
        department.ManagerId = user.UserId;

        var managerRole = await _db.Roles.FirstOrDefaultAsync(r => r.RoleName != null && r.RoleName.ToUpper() == "MANAGER");
        if (managerRole == null)
        {
            managerRole = new Role { RoleName = "Manager" };
            _db.Roles.Add(managerRole);
            await _db.SaveChangesAsync();
        }

        if (!user.Roles.Any(r => r.RoleId == managerRole.RoleId))
            user.Roles.Add(managerRole);

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ======================================
    // API: DEPARTMENTS MANAGEMENT
    // ======================================

    [HttpPost("/api/it/departments")]
    public async Task<IActionResult> CreateItDepartment([FromBody] CreateDepartmentDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (string.IsNullOrWhiteSpace(dto.DepartmentName)) return BadRequest("Name required");
        if (await _db.Departments.AnyAsync(d => d.DepartmentName.ToLower() == dto.DepartmentName.Trim().ToLower()))
            return BadRequest(new { error = $"Ph?ng ban {dto.DepartmentName.Trim()} d? t?n t?i." });
        
        var dept = new Department { DepartmentName = dto.DepartmentName, ParentDeptId = dto.ParentDeptId };
        _db.Departments.Add(dept);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPut("/api/it/departments/{id}")]
    public async Task<IActionResult> UpdateItDepartment(int id, [FromBody] CreateDepartmentDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var dept = await _db.Departments.FindAsync(id);
        if (dept == null) return NotFound();

        if (await _db.Departments.AnyAsync(d => d.DepartmentId != id && d.DepartmentName.ToLower() == dto.DepartmentName.Trim().ToLower()))
            return BadRequest(new { error = $"Ph?ng ban {dto.DepartmentName.Trim()} d? t?n t?i." });

        dept.DepartmentName = dto.DepartmentName;
        dept.ParentDeptId = dto.ParentDeptId;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/it/departments/{id}")]
    public async Task<IActionResult> DeleteItDepartment(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var dept = await _db.Departments.FindAsync(id);
        if (dept == null) return NotFound();

        _db.Departments.Remove(dept);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}

