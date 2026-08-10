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

    [HttpGet("/IT/CategoryCreate")]
    public IActionResult CategoryCreate()
    {
        var auth = RequireIT();
        if (auth != null) return auth;
        return View();
    }

    [HttpGet("/IT/CategoryEdit/{id}")]
    public IActionResult CategoryEdit(int id)
    {
        var auth = RequireIT();
        if (auth != null) return auth;
        ViewBag.CategoryId = id;
        return View();
    }

    [HttpGet("/api/it/categories")]
    public async Task<IActionResult> GetCategories()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var cats = await _db.Categories
            .Include(c => c.CategoryDepartments)
            .Select(c => new
            {
                categoryId = c.CategoryId,
                categoryName = c.CategoryName,
                departmentCount = c.CategoryDepartments.Count(),
                isGlobal = c.CategoryDepartments.Count() == 0,
                departmentIds = c.CategoryDepartments.Select(cd => cd.DepartmentId).ToArray(),
                // keep these so UI doesn't crash if they are referenced
                ownerDeptId = c.OwnerDeptId,
                ownerDeptName = c.OwnerDept != null ? c.OwnerDept.DepartmentName : null,
                courseCount = c.Courses.Count(),
                faqCount = c.Faqs.Count(),
                questionBankCount = c.QuestionBanks.Count()
            })
            .ToListAsync();
        return Json(cats);
    }

    [HttpGet("/api/it/categories/{id}/departments")]
    public async Task<IActionResult> GetCategoryDepartments(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var departments = await _db.CategoryDepartments
            .Include(cd => cd.Department)
            .Where(cd => cd.CategoryId == id)
            .Select(cd => new
            {
                departmentId = cd.DepartmentId,
                departmentName = cd.Department != null ? cd.Department.DepartmentName : "Không rõ"
            })
            .ToListAsync();

        return Json(departments);
    }

    [HttpGet("/api/it/categories/{id}/courses")]
    public async Task<IActionResult> GetCategoryCourses(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var courses = await _db.Courses
            .Where(c => c.CategoryId == id)
            .Select(c => new
            {
                courseId = c.CourseId,
                title = c.Title,
                status = c.Status,
                enrolledCount = c.Enrollments.Count()
            })
            .ToListAsync();

        return Json(courses);
    }

    [HttpPost("/api/it/seed-categories-safe")]
    public async Task<IActionResult> SeedCategoriesSafe()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var newCategories = new[]
        {
            new { Name = "Định hướng & Hội nhập (Onboarding)", Dept = "Phòng Nhân sự & Đào tạo" },
            new { Name = "Kiến trúc Hệ thống & Lập trình", Dept = "Phòng Công nghệ thông tin" },
            new { Name = "Kỹ năng Chăm sóc Khách hàng", Dept = "Phòng Kinh doanh & Marketing" },
            new { Name = "Ngoại ngữ Giao tiếp Công sở", Dept = "Trung tâm Đào tạo Nội bộ" },
            new { Name = "Quản trị Dự án Agile / Scrum", Dept = "Phòng Công nghệ thông tin" },
            new { Name = "Văn hóa Doanh nghiệp & Đạo đức", Dept = "Ban Giám đốc" }
        };

        var depts = await _db.Departments.ToListAsync();
        int addedCount = 0;

        foreach (var nc in newCategories)
        {
            bool exists = await _db.Categories.AnyAsync(c => c.CategoryName == nc.Name);
            if (!exists)
            {
                var dept = depts.FirstOrDefault(d => d.DepartmentName == nc.Dept);
                if (dept != null)
                {
                    _db.Categories.Add(new Category { CategoryName = nc.Name, OwnerDeptId = dept.DepartmentId });
                    addedCount++;
                }
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã thêm thành công {addedCount} danh mục mới một cách an toàn!" });
    }

    [HttpPost("/api/it/reset-training-safe")]
    public async Task<IActionResult> ResetTrainingSafe()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        try
        {
            // Clear only training tables safely
            var sql = @"
                ALTER TABLE [ExamQuestions] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [UserExams] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [UserLessonLogs] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [Enrollments] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [LessonAttachments] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [QuestionOptions] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [QuestionBanks] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [Exams] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [Lessons] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [CourseModules] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [Courses] NOCHECK CONSTRAINT ALL;
                ALTER TABLE [Categories] NOCHECK CONSTRAINT ALL;
                
                DELETE FROM [ExamQuestions];
                DELETE FROM [UserExams];
                DELETE FROM [UserLessonLogs];
                DELETE FROM [Enrollments];
                DELETE FROM [LessonAttachments];
                DELETE FROM [QuestionOptions];
                DELETE FROM [QuestionBanks];
                DELETE FROM [Exams];
                DELETE FROM [Lessons];
                DELETE FROM [CourseModules];
                DELETE FROM [Courses];
                DELETE FROM [Categories];

                ALTER TABLE [Categories] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [Courses] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [CourseModules] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [Lessons] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [Exams] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [QuestionBanks] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [QuestionOptions] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [LessonAttachments] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [Enrollments] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [UserLessonLogs] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [UserExams] WITH CHECK CHECK CONSTRAINT ALL;
                ALTER TABLE [ExamQuestions] WITH CHECK CHECK CONSTRAINT ALL;
            ";
            await _db.Database.ExecuteSqlRawAsync(sql);
            
            // Run seeder (it will skip users/depts but seed training data)
            await DatabaseSeeder.SeedAsync(_db, false);

            return Ok(new { success = true, message = "Đã cập nhật dữ liệu khóa học và danh mục thành công (không xóa tài khoản)!" });
        }
        catch (Exception ex)
        {
            return Json(new { error = ex.Message });
        }
    }

    [HttpPost("/api/it/categories")]
    public async Task<IActionResult> CreateCategory([FromBody] CategoryDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        dto.CategoryName = dto.CategoryName?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(dto.CategoryName))
            return BadRequest(new { error = "Category name is required." });
        if (dto.CategoryName.Length > 255)
            return BadRequest(new { error = "Category name must not exceed 255 characters." });
        if (await _db.Categories.AnyAsync(c => c.CategoryName == dto.CategoryName))
            return Conflict(new { error = "Category name already exists." });

        dto.DepartmentIds = (dto.DepartmentIds ?? Array.Empty<int>()).Distinct().ToArray();
        if (dto.DepartmentIds.Length > 0 &&
            await _db.Departments.CountAsync(d => dto.DepartmentIds.Contains(d.DepartmentId)) != dto.DepartmentIds.Length)
            return BadRequest(new { error = "One or more departments do not exist." });

        var courseIds = (dto.CourseIds ?? Array.Empty<int>()).Distinct().ToArray();
        var coursesToAssign = courseIds.Length == 0
            ? new List<Course>()
            : await _db.Courses.Where(c => courseIds.Contains(c.CourseId)).ToListAsync();
        if (coursesToAssign.Count != courseIds.Length)
            return BadRequest(new { error = "One or more courses do not exist." });

        if (string.IsNullOrWhiteSpace(dto.CategoryName))
            return BadRequest(new { error = "Tên danh mục không được trống." });

        var cat = new Category { CategoryName = dto.CategoryName, OwnerDeptId = dto.OwnerDeptId };
        
        if (dto.DepartmentIds != null && dto.DepartmentIds.Length > 0)
        {
            foreach (var deptId in dto.DepartmentIds)
            {
                cat.CategoryDepartments.Add(new CategoryDepartment { DepartmentId = deptId });
            }
        }
        else if (dto.OwnerDeptId.HasValue) // fallback
        {
            cat.CategoryDepartments.Add(new CategoryDepartment { DepartmentId = dto.OwnerDeptId.Value });
        }

        _db.Categories.Add(cat);
        await _db.SaveChangesAsync();

        if (coursesToAssign.Count > 0)
        {
            foreach (var course in coursesToAssign)
                course.CategoryId = cat.CategoryId;
            await _db.SaveChangesAsync();
        }
        return Ok(new { success = true, categoryId = cat.CategoryId });
    }

    [HttpPut("/api/it/categories/{id}")]
    public async Task<IActionResult> UpdateCategory(int id, [FromBody] CategoryDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var cat = await _db.Categories.Include(c => c.CategoryDepartments).FirstOrDefaultAsync(c => c.CategoryId == id);
        if (cat == null) return NotFound();

        dto.CategoryName = dto.CategoryName?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(dto.CategoryName))
            return BadRequest(new { error = "Category name is required." });
        if (dto.CategoryName.Length > 255)
            return BadRequest(new { error = "Category name must not exceed 255 characters." });
        if (await _db.Categories.AnyAsync(c => c.CategoryId != id && c.CategoryName == dto.CategoryName))
            return Conflict(new { error = "Category name already exists." });

        if (!string.IsNullOrWhiteSpace(dto.CategoryName)) cat.CategoryName = dto.CategoryName;
        cat.OwnerDeptId = dto.OwnerDeptId;

        if (dto.DepartmentIds != null)
        {
            var existingDeptIds = cat.CategoryDepartments.Select(cd => cd.DepartmentId).ToList();
            var newDeptIds = dto.DepartmentIds.ToList();

            var toRemove = cat.CategoryDepartments.Where(cd => !newDeptIds.Contains(cd.DepartmentId)).ToList();
            var toAdd = newDeptIds.Where(id => !existingDeptIds.Contains(id)).ToList();

            _db.CategoryDepartments.RemoveRange(toRemove);
            foreach (var deptId in toAdd)
            {
                cat.CategoryDepartments.Add(new CategoryDepartment { CategoryId = cat.CategoryId, DepartmentId = deptId });
            }
        }
        else if (dto.OwnerDeptId.HasValue) // fallback
        {
            var existing = cat.CategoryDepartments.Select(c => c.DepartmentId).ToList();
            if (existing.Count != 1 || existing[0] != dto.OwnerDeptId.Value) 
            {
                _db.CategoryDepartments.RemoveRange(cat.CategoryDepartments);
                cat.CategoryDepartments.Add(new CategoryDepartment { CategoryId = cat.CategoryId, DepartmentId = dto.OwnerDeptId.Value });
            }
        }
        else 
        {
            _db.CategoryDepartments.RemoveRange(cat.CategoryDepartments);
        }

        // Handle CourseIds
        if (dto.CourseIds != null)
        {
            var existingCourses = await _db.Courses.Where(c => c.CategoryId == id).ToListAsync();
            var newCourseIds = dto.CourseIds.Distinct().ToArray();
            var toAddCourses = await _db.Courses.Where(c => newCourseIds.Contains(c.CourseId)).ToListAsync();
            if (toAddCourses.Count != newCourseIds.Length)
                return BadRequest(new { error = "One or more courses do not exist." });

            foreach (var c in existingCourses)
            {
                if (!newCourseIds.Contains(c.CourseId)) c.CategoryId = null; // Unassign
            }

            foreach (var c in toAddCourses)
            {
                c.CategoryId = id; // Assign
            }
        }
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/it/categories/{id}")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var cat = await _db.Categories.FindAsync(id);
        if (cat == null) return NotFound();

        // These optional relationships must be cleared explicitly because the
        // database foreign keys otherwise prevent the category from being deleted.
        _db.CategoryDepartments.RemoveRange(_db.CategoryDepartments.Where(cd => cd.CategoryId == id));
        await _db.Courses.Where(c => c.CategoryId == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(c => c.CategoryId, (int?)null));
        await _db.Faqs.Where(f => f.CategoryId == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(f => f.CategoryId, (int?)null));
        await _db.QuestionBanks.Where(q => q.CategoryId == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(q => q.CategoryId, (int?)null));
        _db.Categories.Remove(cat);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: FAQ MANAGEMENT
    // ============================================================
    [HttpGet("/api/it/faqs")]
    public async Task<IActionResult> GetFaqs(string? search)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var query = _db.Faqs.Include(f => f.Category).AsQueryable();
        if (!string.IsNullOrEmpty(search))
            query = query.Where(f => (f.Question != null && f.Question.Contains(search)) || (f.Answer != null && f.Answer.Contains(search)));

        var faqs = await query
            .OrderByDescending(f => f.Faqid)
            .Select(f => new
            {
                faqId = f.Faqid,
                question = f.Question,
                answer = f.Answer,
                categoryId = f.CategoryId,
                categoryName = f.Category != null ? f.Category.CategoryName : "Chung"
            })
            .ToListAsync();
        return Json(faqs);
    }

    [HttpPost("/api/it/faqs")]
    public async Task<IActionResult> CreateFaq([FromBody] FaqDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (string.IsNullOrWhiteSpace(dto.Question)) return BadRequest(new { error = "C?u h?i kh?ng du?c tr?ng." });

        var faq = new Faq { Question = dto.Question, Answer = dto.Answer, CategoryId = dto.CategoryId };
        _db.Faqs.Add(faq);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, faqId = faq.Faqid });
    }

    [HttpPut("/api/it/faqs/{id}")]
    public async Task<IActionResult> UpdateFaq(int id, [FromBody] FaqDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var faq = await _db.Faqs.FindAsync(id);
        if (faq == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(dto.Question)) faq.Question = dto.Question;
        faq.Answer = dto.Answer;
        faq.CategoryId = dto.CategoryId;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/it/faqs/{id}")]
    public async Task<IActionResult> DeleteFaq(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var faq = await _db.Faqs.FindAsync(id);
        if (faq == null) return NotFound();

        _db.Faqs.Remove(faq);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: BACKUP LOG
    // ============================================================
    [HttpGet("/api/it/backuplogs")]
    public async Task<IActionResult> GetBackupLogs()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var logs = await _db.BackupLogs
            .OrderByDescending(b => b.CreatedAt)
            .Take(50)
            .Select(b => new
            {
                backupId = b.BackupId,
                fileName = b.FileName,
                backupType = b.BackupType,
                createdAt = b.CreatedAt
            })
            .ToListAsync();
        return Json(logs);
    }

    [HttpPost("/api/it/backuplogs")]
    public async Task<IActionResult> CreateBackup([FromBody] CreateBackupDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var fileName = $"LMS_Backup_{dto.BackupType}_{DateTime.Now:yyyyMMdd_HHmmss}.sql";
        var backup = new BackupLog
        {
            FileName = fileName,
            BackupType = dto.BackupType ?? "Manual",
            CreatedAt = DateTime.Now
        };
        _db.BackupLogs.Add(backup);
        await _db.SaveChangesAsync();

        // Write physical SQL backup file to disk under wwwroot/backups
        try
        {
            var backupDir = Path.Combine(_env.WebRootPath ?? "wwwroot", "backups");
            if (!Directory.Exists(backupDir))
            {
                Directory.CreateDirectory(backupDir);
            }
            var filePath = Path.Combine(backupDir, fileName);

            var sqlContent = await GenerateSqlDumpAsync();
            await System.IO.File.WriteAllTextAsync(filePath, sqlContent, Encoding.UTF8);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating physical backup file: " + fileName);
        }

        return Ok(new { success = true, fileName, backupId = backup.BackupId });
    }

    [HttpGet("/api/it/backuplogs/download/{id}")]
    public async Task<IActionResult> DownloadBackup(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var backup = await _db.BackupLogs.FindAsync(id);
        if (backup == null || string.IsNullOrEmpty(backup.FileName)) return NotFound(new { error = "Không tìm thấy bản backup hoặc tên file trống" });

        // Ensure file name matches .sql or keep original
        var downloadFileName = backup.FileName;
        if (downloadFileName.EndsWith(".bak", StringComparison.OrdinalIgnoreCase))
        {
            downloadFileName = Path.ChangeExtension(downloadFileName, ".sql");
        }

        var backupDir = Path.Combine(_env.WebRootPath ?? "wwwroot", "backups");
        var filePath = Path.Combine(backupDir, backup.FileName);

        if (!System.IO.File.Exists(filePath))
        {
            try
            {
                if (!Directory.Exists(backupDir))
                {
                    Directory.CreateDirectory(backupDir);
                }
                var sqlContent = await GenerateSqlDumpAsync();
                await System.IO.File.WriteAllTextAsync(filePath, sqlContent, Encoding.UTF8);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error regenerating backup file on the fly: " + backup.FileName);
            }
        }

        if (System.IO.File.Exists(filePath))
        {
            var bytes = await System.IO.File.ReadAllBytesAsync(filePath);
            return File(bytes, "text/plain", downloadFileName);
        }

        return NotFound(new { error = "Không thể sinh hoặc tìm thấy file backup vật lý" });
    }

    [HttpDelete("/api/it/backuplogs/{id}")]
    public async Task<IActionResult> DeleteBackup(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var backup = await _db.BackupLogs.FindAsync(id);
        if (backup == null || string.IsNullOrEmpty(backup.FileName)) return NotFound(new { error = "Không tìm thấy bản backup" });

        var backupDir = Path.Combine(_env.WebRootPath ?? "wwwroot", "backups");
        var filePath = Path.Combine(backupDir, backup.FileName);

        if (System.IO.File.Exists(filePath))
        {
            try
            {
                System.IO.File.Delete(filePath);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting backup file: " + filePath);
            }
        }

        _db.BackupLogs.Remove(backup);
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    private async Task<string> GenerateSqlDumpAsync()
    {
        var sb = new StringBuilder();
        sb.AppendLine("-- ========================================================");
        sb.AppendLine($"-- LMS Corporate Database Backup SQL Dump");
        sb.AppendLine($"-- Generated At: {DateTime.Now:yyyy-MM-dd HH:mm:ss}");
        sb.AppendLine($"-- Host database: db48874.public.databaseasp.net");
        sb.AppendLine("-- ========================================================");
        sb.AppendLine();

        // Disable constraint checks to allow inserting out-of-order safely
        sb.AppendLine("EXEC sp_MSforeachtable \"ALTER TABLE ? NOCHECK CONSTRAINT all\";");
        sb.AppendLine();

        try
        {
            sb.Append(GenerateTableInserts(await _db.SystemSettings.ToListAsync(), "SystemSettings"));
            sb.Append(GenerateTableInserts(await _db.Roles.ToListAsync(), "Roles"));
            sb.Append(GenerateTableInserts(await _db.Departments.ToListAsync(), "Departments"));
            sb.Append(GenerateTableInserts(await _db.JobTitles.ToListAsync(), "JobTitles"));
            sb.Append(GenerateTableInserts(await _db.Users.ToListAsync(), "Users"));
            sb.Append(GenerateTableInserts(await _db.Permissions.ToListAsync(), "Permissions"));
            sb.Append(GenerateTableInserts(await _db.UserPermissions.ToListAsync(), "UserPermissions"));
            sb.Append(GenerateTableInserts(await _db.Categories.ToListAsync(), "Categories"));
            sb.Append(GenerateTableInserts(await _db.Courses.ToListAsync(), "Courses"));
            sb.Append(GenerateTableInserts(await _db.CourseModules.ToListAsync(), "CourseModules"));
            sb.Append(GenerateTableInserts(await _db.Lessons.ToListAsync(), "Lessons"));
            sb.Append(GenerateTableInserts(await _db.LessonAttachments.ToListAsync(), "LessonAttachments"));
            sb.Append(GenerateTableInserts(await _db.Exams.ToListAsync(), "Exams"));
            sb.Append(GenerateTableInserts(await _db.ExamQuestions.ToListAsync(), "ExamQuestions"));
            sb.Append(GenerateTableInserts(await _db.QuestionOptions.ToListAsync(), "QuestionOptions"));
            sb.Append(GenerateTableInserts(await _db.Enrollments.ToListAsync(), "Enrollments"));
            sb.Append(GenerateTableInserts(await _db.UserExams.ToListAsync(), "UserExams"));
            sb.Append(GenerateTableInserts(await _db.UserAnswers.ToListAsync(), "UserAnswers"));
            sb.Append(GenerateTableInserts(await _db.UserLessonLogs.ToListAsync(), "UserLessonLogs"));
            sb.Append(GenerateTableInserts(await _db.TrainingAssignments.ToListAsync(), "TrainingAssignments"));
            sb.Append(GenerateTableInserts(await _db.Faqs.ToListAsync(), "Faqs"));
            sb.Append(GenerateTableInserts(await _db.OfflineTrainingEvents.ToListAsync(), "OfflineTrainingEvents"));
            sb.Append(GenerateTableInserts(await _db.AttendanceLogs.ToListAsync(), "AttendanceLogs"));
            sb.Append(GenerateTableInserts(await _db.DocumentLibraries.ToListAsync(), "DocumentLibrary"));
            sb.Append(GenerateTableInserts(await _db.Badges.ToListAsync(), "Badges"));
            sb.Append(GenerateTableInserts(await _db.UserBadges.ToListAsync(), "UserBadges"));
            sb.Append(GenerateTableInserts(await _db.Certificates.ToListAsync(), "Certificates"));
            sb.Append(GenerateTableInserts(await _db.Skills.ToListAsync(), "Skills"));
            sb.Append(GenerateTableInserts(await _db.UserSkills.ToListAsync(), "UserSkills"));
            sb.Append(GenerateTableInserts(await _db.DeptRequiredSkills.ToListAsync(), "DeptRequiredSkills"));
            sb.Append(GenerateTableInserts(await _db.LearningPaths.ToListAsync(), "LearningPaths"));
            sb.Append(GenerateTableInserts(await _db.PathCourses.ToListAsync(), "PathCourses"));
            sb.Append(GenerateTableInserts(await _db.UserPathProgresses.ToListAsync(), "UserPathProgresses"));
            sb.Append(GenerateTableInserts(await _db.Surveys.ToListAsync(), "Surveys"));
            sb.Append(GenerateTableInserts(await _db.SurveyResults.ToListAsync(), "SurveyResults"));
            sb.Append(GenerateTableInserts(await _db.NewsletterSubscriptions.ToListAsync(), "NewsletterSubscriptions"));
        }
        catch (Exception ex)
        {
            sb.AppendLine($"-- ERROR during backup generation: {ex.Message}");
            _logger.LogError(ex, "Error generating tables data inserts in SQL backup");
        }

        sb.AppendLine();
        // Re-enable constraint checks
        sb.AppendLine("EXEC sp_MSforeachtable \"ALTER TABLE ? WITH CHECK CHECK CONSTRAINT all\";");

        return sb.ToString();
    }

    private string GenerateTableInserts<T>(List<T> items, string tableName)
    {
        if (items == null || !items.Any()) return $"-- Table {tableName} is empty\n\n";

        var sb = new StringBuilder();
        var type = typeof(T);

        // Get properties that map to database columns and are not NotMapped
        var properties = type.GetProperties()
            .Where(p => {
                var t = Nullable.GetUnderlyingType(p.PropertyType) ?? p.PropertyType;
                var isPrimitiveOrBasic = t.IsPrimitive ||
                       t == typeof(string) ||
                       t == typeof(DateTime) ||
                       t == typeof(decimal) ||
                       t == typeof(Guid);
                if (!isPrimitiveOrBasic) return false;

                var isNotMapped = p.GetCustomAttributes(typeof(System.ComponentModel.DataAnnotations.Schema.NotMappedAttribute), true).Any();
                return !isNotMapped;
            })
            .ToList();

        if (!properties.Any()) return $"-- Table {tableName} has no mapable columns\n\n";

        // Map property name to column name using ColumnAttribute if present
        var columnMappings = properties.Select(p => {
            var colAttr = p.GetCustomAttributes(typeof(System.ComponentModel.DataAnnotations.Schema.ColumnAttribute), true)
                .FirstOrDefault() as System.ComponentModel.DataAnnotations.Schema.ColumnAttribute;
            return new { Property = p, ColumnName = colAttr?.Name ?? p.Name };
        }).ToList();

        var columnsList = string.Join(", ", columnMappings.Select(c => $"[{c.ColumnName}]"));

        // Determine if table has an identity column using EF Core Metadata
        string? identityColumnName = null;
        try
        {
            var entityType = _db.Model.FindEntityType(type);
            var primaryKey = entityType?.FindPrimaryKey();
            var hasIdentity = primaryKey?.Properties.Any(p => p.ValueGenerated == Microsoft.EntityFrameworkCore.Metadata.ValueGenerated.OnAdd) ?? false;
            if (hasIdentity && primaryKey != null && primaryKey.Properties.Any())
            {
                var keyProp = primaryKey.Properties.First();
                var propInfo = type.GetProperty(keyProp.Name);
                var colAttr = propInfo?.GetCustomAttributes(typeof(System.ComponentModel.DataAnnotations.Schema.ColumnAttribute), true)
                    .FirstOrDefault() as System.ComponentModel.DataAnnotations.Schema.ColumnAttribute;
                identityColumnName = colAttr?.Name ?? keyProp.Name;
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error detecting identity column for " + tableName);
        }

        sb.AppendLine($"-- Table: {tableName}");
        if (!string.IsNullOrEmpty(identityColumnName))
        {
            sb.AppendLine($"SET IDENTITY_INSERT [{tableName}] ON;");
        }

        foreach (var item in items)
        {
            var valuesList = new List<string>();
            foreach (var mapping in columnMappings)
            {
                var val = mapping.Property.GetValue(item);
                if (val == null)
                {
                    valuesList.Add("NULL");
                }
                else
                {
                    var underlyingType = Nullable.GetUnderlyingType(mapping.Property.PropertyType) ?? mapping.Property.PropertyType;
                    if (underlyingType == typeof(string))
                    {
                        var str = val.ToString()!.Replace("'", "''");
                        valuesList.Add($"N'{str}'");
                    }
                    else if (underlyingType == typeof(DateTime))
                    {
                        var dt = (DateTime)val;
                        valuesList.Add($"'{dt:yyyy-MM-dd HH:mm:ss.fff}'");
                    }
                    else if (underlyingType == typeof(bool))
                    {
                        valuesList.Add((bool)val ? "1" : "0");
                    }
                    else if (underlyingType == typeof(decimal) || underlyingType == typeof(double) || underlyingType == typeof(float))
                    {
                        valuesList.Add(Convert.ToString(val, System.Globalization.CultureInfo.InvariantCulture)!);
                    }
                    else
                    {
                        valuesList.Add(val.ToString()!);
                    }
                }
            }
            var values = string.Join(", ", valuesList);
            sb.AppendLine($"INSERT INTO [{tableName}] ({columnsList}) VALUES ({values});");
        }

        if (!string.IsNullOrEmpty(identityColumnName))
        {
            sb.AppendLine($"SET IDENTITY_INSERT [{tableName}] OFF;");
        }
        sb.AppendLine();

        return sb.ToString();
    }

    // ============================================================
    // API: NEWSLETTER SUBSCRIPTIONS
    // ============================================================
    [HttpGet("/api/it/newsletter")]
    public async Task<IActionResult> GetNewsletterSubscriptions()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var subs = await _db.NewsletterSubscriptions
            .Include(s => s.User)
            .Select(s => new
            {
                subId = s.SubId,
                userId = s.UserId,
                fullName = s.User != null ? s.User.FullName : "N/A",
                email = s.User != null ? s.User.Email : "N/A",
                isSubscribed = s.IsSubscribed ?? false
            })
            .ToListAsync();

        return Json(new
        {
            total = subs.Count,
            subscribed = subs.Count(s => s.isSubscribed),
            unsubscribed = subs.Count(s => !s.isSubscribed),
            subscriptions = subs
        });
    }

    [HttpPut("/api/it/newsletter/{id}")]
    public async Task<IActionResult> UpdateNewsletterSub(int id, [FromBody] UpdateNewsletterDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var sub = await _db.NewsletterSubscriptions.FindAsync(id);
        if (sub == null) return NotFound();
        sub.IsSubscribed = dto.IsSubscribed;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // ============================================================
    // API: TH?NG K? N?NG CAO (ANALYTICS)
    // ============================================================
    [HttpGet("/api/it/analytics")]
    public async Task<IActionResult> GetAnalytics([FromQuery] bool mock = false)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (mock)
        {
            var now = DateTime.Now;
            return Json(new
            {
                userByDept = new[]
                {
                    new { department = "Phòng Kinh doanh", userCount = 120 },
                    new { department = "Phòng Marketing", userCount = 95 },
                    new { department = "Phòng CSKH", userCount = 110 },
                    new { department = "Phòng Vận hành", userCount = 85 },
                    new { department = "Phòng IT", userCount = 45 },
                    new { department = "Phòng Kế toán", userCount = 25 },
                    new { department = "Phòng Nhân sự", userCount = 20 },
                    new { department = "Ban Giám đốc", userCount = 15 }
                },
                courseByCategory = new[]
                {
                    new { category = "Phát triển bản thân", courseCount = 25 },
                    new { category = "Nghiệp vụ", courseCount = 22 },
                    new { category = "Kỹ năng mềm", courseCount = 24 },
                    new { category = "Quy trình", courseCount = 20 },
                    new { category = "Văn hóa Cty", courseCount = 18 },
                    new { category = "Công nghệ", courseCount = 17 }
                },
                enrollmentByMonth = new[]
                {
                    new { year = now.AddMonths(-5).Year, month = now.AddMonths(-5).Month, count = 120 },
                    new { year = now.AddMonths(-4).Year, month = now.AddMonths(-4).Month, count = 280 },
                    new { year = now.AddMonths(-3).Year, month = now.AddMonths(-3).Month, count = 150 },
                    new { year = now.AddMonths(-2).Year, month = now.AddMonths(-2).Month, count = 390 },
                    new { year = now.AddMonths(-1).Year, month = now.AddMonths(-1).Month, count = 210 },
                    new { year = now.Year, month = now.Month, count = 350 }
                },
                topCourses = new[]
                {
                    new { title = "Kỹ năng giao tiếp hiệu quả", enrollments = 340 },
                    new { title = "Quy trình Onboarding", enrollments = 285 },
                    new { title = "An toàn thông tin", enrollments = 210 },
                    new { title = "Lãnh đạo và quản lý", enrollments = 150 },
                    new { title = "Hướng dẫn dùng CRM", enrollments = 85 }
                },
                examStats = new
                {
                    total = 2000,
                    passed = 1500,
                    failed = 500,
                    passRate = 75.0
                }
            });
        }

        // Ph?n b? user theo ph?ng ban
        var userByDept = await _db.Departments
            .Select(d => new
            {
                department = d.DepartmentName,
                userCount = d.Users.Count()
            })
            .OrderByDescending(d => d.userCount)
            .Take(10)
            .ToListAsync();

        // Ph?n b? kh?a h?c theo category
        var courseByCategory = await _db.Categories
            .Select(c => new
            {
                category = c.CategoryName,
                courseCount = c.Courses.Count()
            })
            .Where(c => c.courseCount > 0)
            .ToListAsync();

        // Tổng số enrollment theo tháng (6 tháng gần nhất)
        var sixMonthsAgo = DateTime.Now.AddMonths(-6);
        var enrollmentByMonth = await _db.Enrollments
            .Where(e => e.EnrollDate >= sixMonthsAgo)
            .GroupBy(e => new { e.EnrollDate!.Value.Year, e.EnrollDate!.Value.Month })
            .Select(g => new
            {
                year = g.Key.Year,
                month = g.Key.Month,
                count = g.Count()
            })
            .OrderBy(g => g.year).ThenBy(g => g.month)
            .ToListAsync();

        // Top 5 khóa học có nhiều enrollment nhất
        var topCourses = await _db.Courses
            .Select(c => new
            {
                title = c.Title,
                enrollments = c.Enrollments.Count()
            })
            .OrderByDescending(c => c.enrollments)
            .Take(5)
            .ToListAsync();

        // Tỷ lệ pass/fail quiz
        var totalExamAttempts = await _db.UserExams.CountAsync(ue => ue.IsFinish == true);
        var passedAttempts = await _db.UserExams
            .Include(ue => ue.Exam)
            .CountAsync(ue => ue.IsFinish == true && ue.Exam != null && ue.Score >= ue.Exam.PassScore);

        return Json(new
        {
            userByDept,
            courseByCategory,
            enrollmentByMonth,
            topCourses,
            examStats = new
            {
                total = totalExamAttempts,
                passed = passedAttempts,
                failed = totalExamAttempts - passedAttempts,
                passRate = totalExamAttempts > 0 ? Math.Round((double)passedAttempts / totalExamAttempts * 100, 1) : 0
            }
        });
    }

    // ============================================================
    // API: JOB TITLE MANAGEMENT (CRUD)
    // ============================================================
    [HttpGet("/api/it/jobtitles")]
    public async Task<IActionResult> GetJobTitles()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var titles = await _db.JobTitles
            .Select(j => new
            {
                jobTitleId = j.JobTitleId,
                titleName = j.TitleName,
                gradeLevel = j.GradeLevel,
                userCount = j.Users.Count()
            })
            .OrderBy(j => j.gradeLevel)
            .ThenBy(j => j.titleName)
            .ToListAsync();

        return Json(titles);
    }

    [HttpPost("/api/it/jobtitles")]
    public async Task<IActionResult> CreateJobTitle([FromBody] JobTitleDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (string.IsNullOrWhiteSpace(dto.TitleName))
            return BadRequest(new { error = "Ten chuc danh khong duoc trong." });

        if (await _db.JobTitles.AnyAsync(j => j.TitleName == dto.TitleName))
            return BadRequest(new { error = "Chuc danh nay da ton tai." });

        var jobTitle = new JobTitle { TitleName = dto.TitleName, GradeLevel = dto.GradeLevel };
        _db.JobTitles.Add(jobTitle);
        await _db.SaveChangesAsync();

        var uid = int.Parse(HttpContext.Session.GetString("UserID") ?? "1");
        _db.AuditLogs.Add(new AuditLog { UserId = uid, ActionType = "INSERT", TableName = "JobTitles", Description = "Tao chuc danh: " + dto.TitleName, Ipaddress = HttpContext.Connection.RemoteIpAddress?.ToString(), CreatedAt = DateTime.Now });
        await _db.SaveChangesAsync();

        return Ok(new { success = true, jobTitleId = jobTitle.JobTitleId });
    }

    [HttpPut("/api/it/jobtitles/{id}")]
    public async Task<IActionResult> UpdateJobTitle(int id, [FromBody] JobTitleDto dto)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var jt = await _db.JobTitles.FindAsync(id);
        if (jt == null) return NotFound(new { error = "Khong tim thay chuc danh." });

        if (!string.IsNullOrWhiteSpace(dto.TitleName)) jt.TitleName = dto.TitleName;
        jt.GradeLevel = dto.GradeLevel;
        await _db.SaveChangesAsync();

        var uid = int.Parse(HttpContext.Session.GetString("UserID") ?? "1");
        _db.AuditLogs.Add(new AuditLog { UserId = uid, ActionType = "UPDATE", TableName = "JobTitles", Description = "Cap nhat chuc danh ID " + id, Ipaddress = HttpContext.Connection.RemoteIpAddress?.ToString(), CreatedAt = DateTime.Now });
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    [HttpDelete("/api/it/jobtitles/{id}")]
    public async Task<IActionResult> DeleteJobTitle(int id)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var jt = await _db.JobTitles.Include(j => j.Users).FirstOrDefaultAsync(j => j.JobTitleId == id);
        if (jt == null) return NotFound(new { error = "Khong tim thay chuc danh." });

        if (jt.Users.Any())
            return BadRequest(new { error = "Khong the xoa! Con " + jt.Users.Count + " nhan vien dung chuc danh nay." });

        _db.JobTitles.Remove(jt);
        await _db.SaveChangesAsync();

        var uid = int.Parse(HttpContext.Session.GetString("UserID") ?? "1");
        _db.AuditLogs.Add(new AuditLog { UserId = uid, ActionType = "DELETE", TableName = "JobTitles", Description = "Xoa chuc danh: " + jt.TitleName + " (ID " + id + ")", Ipaddress = HttpContext.Connection.RemoteIpAddress?.ToString(), CreatedAt = DateTime.Now });
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    // ============================================================
    // API: EXPORT EXCEL
    // ============================================================

    [HttpGet("/api/it/export/users")]
    public async Task<IActionResult> ExportUsers(string? search, string? status)
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var query = _db.Users.Include(u => u.Department).Include(u => u.JobTitle).Include(u => u.Roles).AsQueryable();
        if (!string.IsNullOrEmpty(search))
            query = query.Where(u => (u.FullName != null && u.FullName.Contains(search))
                || (u.Username != null && u.Username.Contains(search))
                || (u.Email != null && u.Email.Contains(search))
                || (u.EmployeeCode != null && u.EmployeeCode.Contains(search)));
        if (!string.IsNullOrEmpty(status)) query = query.Where(u => u.Status == status);

        var users = await query.OrderBy(u => u.Department != null ? u.Department.DepartmentName : "").ThenBy(u => u.FullName).ToListAsync();

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Nhan Vien");

        ws.Cell(1, 1).Value = "DANH SACH NHAN VIEN - " + DateTime.Now.ToString("dd/MM/yyyy");
        ws.Range(1, 1, 1, 10).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 13;
        ws.Cell(1, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(1, 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#1e40af");
        ws.Cell(1, 1).Style.Font.FontColor = XLColor.White;

        var hdrs = new[] { "STT", "Ma NV", "Ho va Ten", "Ten Dang Nhap", "Email", "Phong Ban", "Chuc Danh", "Roles", "Trang Thai", "Dang Nhap Cuoi" };
        for (int i = 0; i < hdrs.Length; i++)
        {
            ws.Cell(2, i + 1).Value = hdrs[i];
            ws.Cell(2, i + 1).Style.Font.Bold = true;
            ws.Cell(2, i + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#1d4ed8");
            ws.Cell(2, i + 1).Style.Font.FontColor = XLColor.White;
            ws.Cell(2, i + 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        }

        for (int i = 0; i < users.Count; i++)
        {
            var u = users[i]; var row = i + 3;
            ws.Cell(row, 1).Value = i + 1;
            ws.Cell(row, 2).Value = u.EmployeeCode ?? "";
            ws.Cell(row, 3).Value = u.FullName ?? "";
            ws.Cell(row, 4).Value = u.Username ?? "";
            ws.Cell(row, 5).Value = u.Email ?? "";
            ws.Cell(row, 6).Value = u.Department?.DepartmentName ?? "";
            ws.Cell(row, 7).Value = u.JobTitle?.TitleName ?? "";
            ws.Cell(row, 8).Value = string.Join(", ", u.Roles.Select(r => r.RoleName ?? ""));
            ws.Cell(row, 9).Value = u.Status ?? "";
            ws.Cell(row, 10).Value = u.LastLogin.HasValue ? u.LastLogin.Value.ToString("dd/MM/yyyy HH:mm") : "Chua dang nhap";
            if (i % 2 == 1) ws.Range(row, 1, row, hdrs.Length).Style.Fill.BackgroundColor = XLColor.FromHtml("#f0f4ff");
            ws.Cell(row, 9).Style.Font.FontColor = u.Status == "Active" ? XLColor.FromHtml("#16a34a") : XLColor.FromHtml("#dc2626");
        }

        ws.Columns().AdjustToContents();
        if (users.Count > 0) {
            ws.Range(2, 1, users.Count + 2, hdrs.Length).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            ws.Range(2, 1, users.Count + 2, hdrs.Length).Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return File(ms.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "DanhSach_NhanVien_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".xlsx");
    }

    [HttpGet("/api/it/export/training-report")]
    public async Task<IActionResult> ExportTrainingReport()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var data = await _db.TrainingAssignments
            .Include(a => a.User).ThenInclude(u => u!.Department)
            .Include(a => a.User).ThenInclude(u => u!.JobTitle)
            .Include(a => a.Course)
            .OrderBy(a => a.User != null ? a.User.Department!.DepartmentName : "")
            .ThenBy(a => a.User != null ? a.User.FullName : "")
            .ToListAsync();

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Dao Tao");

        ws.Cell(1, 1).Value = "BAO CAO DAO TAO - " + DateTime.Now.ToString("dd/MM/yyyy");
        ws.Range(1, 1, 1, 10).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true; ws.Cell(1, 1).Style.Font.FontSize = 13;
        ws.Cell(1, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(1, 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#1e3a8a");
        ws.Cell(1, 1).Style.Font.FontColor = XLColor.White;

        var hdrs = new[] { "STT", "Ma NV", "Ho va Ten", "Phong Ban", "Chuc Danh", "Khoa Hoc", "Ngay Giao", "Han Hoan Thanh", "Trang Thai", "Uu Tien" };
        for (int i = 0; i < hdrs.Length; i++)
        {
            ws.Cell(2, i + 1).Value = hdrs[i];
            ws.Cell(2, i + 1).Style.Font.Bold = true;
            ws.Cell(2, i + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#1d4ed8");
            ws.Cell(2, i + 1).Style.Font.FontColor = XLColor.White;
            ws.Cell(2, i + 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        }

        for (int i = 0; i < data.Count; i++)
        {
            var a = data[i]; var row = i + 3;
            var isOverdue = a.DueDate.HasValue && a.DueDate.Value < DateTime.Now;
            ws.Cell(row, 1).Value = i + 1;
            ws.Cell(row, 2).Value = a.User?.EmployeeCode ?? "";
            ws.Cell(row, 3).Value = a.User?.FullName ?? "";
            ws.Cell(row, 4).Value = a.User?.Department?.DepartmentName ?? "";
            ws.Cell(row, 5).Value = a.User?.JobTitle?.TitleName ?? "";
            ws.Cell(row, 6).Value = a.Course?.Title ?? "";
            ws.Cell(row, 7).Value = a.AssignedDate.HasValue ? a.AssignedDate.Value.ToString("dd/MM/yyyy") : "";
            ws.Cell(row, 8).Value = a.DueDate.HasValue ? a.DueDate.Value.ToString("dd/MM/yyyy") : "";
            ws.Cell(row, 9).Value = isOverdue ? "Qua Han" : (a.DueDate.HasValue ? "Chua Hoan Thanh" : "Chua Co Han");
            ws.Cell(row, 10).Value = a.Priority ?? "";
            if (i % 2 == 1) ws.Range(row, 1, row, hdrs.Length).Style.Fill.BackgroundColor = XLColor.FromHtml("#eff6ff");
            var sc = isOverdue ? XLColor.FromHtml("#dc2626") : XLColor.FromHtml("#9ca3af");
            ws.Cell(row, 9).Style.Font.FontColor = sc;
            if (isOverdue) { ws.Cell(row, 8).Style.Font.FontColor = XLColor.FromHtml("#dc2626"); ws.Cell(row, 8).Style.Font.Bold = true; }
        }

        ws.Columns().AdjustToContents();
        if (data.Count > 0) {
            ws.Range(2, 1, data.Count + 2, hdrs.Length).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            ws.Range(2, 1, data.Count + 2, hdrs.Length).Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return File(ms.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "BaoCao_DaoTao_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".xlsx");
    }

    [HttpGet("/api/it/export/exam-results")]
    public async Task<IActionResult> ExportExamResults()
    {
        var auth = RequireIT();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var results = await _db.UserExams
            .Include(ue => ue.User).ThenInclude(u => u!.Department)
            .Include(ue => ue.Exam).ThenInclude(e => e!.Course)
            .Where(ue => ue.IsFinish == true)
            .OrderBy(ue => ue.User != null ? ue.User.Department!.DepartmentName : "")
            .ThenBy(ue => ue.User != null ? ue.User.FullName : "")
            .ToListAsync();

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Ket Qua Thi");

        ws.Cell(1, 1).Value = "KET QUA BAI KIEM TRA - " + DateTime.Now.ToString("dd/MM/yyyy");
        ws.Range(1, 1, 1, 9).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true; ws.Cell(1, 1).Style.Font.FontSize = 13;
        ws.Cell(1, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(1, 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#7c2d12");
        ws.Cell(1, 1).Style.Font.FontColor = XLColor.White;

        var hdrs = new[] { "STT", "Ma NV", "Ho va Ten", "Phong Ban", "Khoa Hoc", "Bai Kiem Tra", "Diem So", "Diem Do", "Ket Qua" };
        for (int i = 0; i < hdrs.Length; i++)
        {
            ws.Cell(2, i + 1).Value = hdrs[i];
            ws.Cell(2, i + 1).Style.Font.Bold = true;
            ws.Cell(2, i + 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#9a3412");
            ws.Cell(2, i + 1).Style.Font.FontColor = XLColor.White;
            ws.Cell(2, i + 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        }

        for (int i = 0; i < results.Count; i++)
        {
            var ue = results[i]; var row = i + 3;
            var passed = ue.Exam != null && ue.Score >= ue.Exam.PassScore;
            ws.Cell(row, 1).Value = i + 1;
            ws.Cell(row, 2).Value = ue.User?.EmployeeCode ?? "";
            ws.Cell(row, 3).Value = ue.User?.FullName ?? "";
            ws.Cell(row, 4).Value = ue.User?.Department?.DepartmentName ?? "";
            ws.Cell(row, 5).Value = ue.Exam?.Course?.Title ?? "";
            ws.Cell(row, 6).Value = ue.Exam?.ExamTitle ?? "";
            ws.Cell(row, 7).Value = ue.Score.HasValue ? (double)ue.Score.Value : 0;
            ws.Cell(row, 8).Value = (ue.Exam != null && ue.Exam.PassScore.HasValue) ? (double)ue.Exam.PassScore.Value : 0;
            ws.Cell(row, 9).Value = passed ? "DAT" : "KHONG DAT";
            if (i % 2 == 1) ws.Range(row, 1, row, hdrs.Length).Style.Fill.BackgroundColor = XLColor.FromHtml("#fff7ed");
            ws.Cell(row, 9).Style.Font.Bold = true;
            ws.Cell(row, 9).Style.Font.FontColor = passed ? XLColor.FromHtml("#16a34a") : XLColor.FromHtml("#dc2626");
        }

        ws.Columns().AdjustToContents();
        if (results.Count > 0) {
            ws.Range(2, 1, results.Count + 2, hdrs.Length).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            ws.Range(2, 1, results.Count + 2, hdrs.Length).Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return File(ms.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "KetQua_BaiKiemTra_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".xlsx");
    }

    [HttpPost("/api/it/generate-quiz-ai")]
    public async Task<IActionResult> GenerateQuizAI([FromBody] PromptDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var topic = dto.Prompt?.Trim() ?? "Bài tập tổng quát";
        var generatedData = await _aiService.GenerateQuizAsync(topic);

        return Ok(generatedData);
    }

    [HttpPost("/api/it/generate-module-ai")]
    public async Task<IActionResult> GenerateModuleAI([FromBody] PromptDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;
        var result = await _aiService.GenerateModuleAsync(dto.Prompt ?? "Chương mới");
        return Ok(result);
    }

    [HttpPost("/api/it/generate-lesson-ai")]
    public async Task<IActionResult> GenerateLessonAI([FromBody] PromptDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;
        var result = await _aiService.GenerateLessonAsync(dto.Prompt ?? "Bài học mới");
        return Ok(result);
    }

    [HttpPost("/api/it/generate-quiz-from-file")]
    public async Task<IActionResult> GenerateQuizFromFileAI([FromBody] PromptFileDto dto)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        if (string.IsNullOrEmpty(dto.Base64Data)) return BadRequest("File data is required");
        
        var generatedData = await _aiService.GenerateQuizFromDocumentAsync(dto.Base64Data, dto.MimeType);
        return Ok(generatedData);
    }

    private string CalculateSession(DateTime? startTime)
    {
        if (!startTime.HasValue) return "Sáng";
        var hour = startTime.Value.Hour;
        if (hour >= 5 && hour < 12) return "Sáng";
        if (hour >= 12 && hour < 18) return "Chiều";
        return "Tối";
    }
    // ============================================================
    // API: APPROVALS (PHÊ DUYỆT TÀI LIỆU)
    // ============================================================
    [HttpGet("/api/it/approvals")]
    public async Task<IActionResult> GetApprovals()
    {
        var auth = RequireITApi();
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

    [HttpPost("/api/it/approvals/{id}/approve")]
    public async Task<IActionResult> ApproveDocument(int id)
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var doc = await _db.DocumentLibraries.FindAsync(id);
        if (doc == null) return NotFound();
        if (doc.ApprovalStatus == "Approved") return BadRequest(new { error = "Tài liệu này đã được phê duyệt thành công. Không thể nhấp lại để tránh tạo dữ liệu trùng lặp." });

        // Create new content if requested using PendingData
        if (!string.IsNullOrWhiteSpace(doc.PendingData))
        {
            var options = new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true };
            
            if (doc.TargetType == "module")
            {
                var data = System.Text.Json.JsonSerializer.Deserialize<HrCreateModuleDto>(doc.PendingData, options);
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
                var data = System.Text.Json.JsonSerializer.Deserialize<PendingLessonData>(doc.PendingData, options);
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
                var data = System.Text.Json.JsonSerializer.Deserialize<PendingExamData>(doc.PendingData, options);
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

    [HttpPost("/api/it/approvals/{id}/reject")]
    public async Task<IActionResult> RejectDocument(int id, [FromBody] RejectDocumentDto dto)
    {
        var auth = RequireITApi();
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

    [HttpGet("/api/it/exams-with-stats")]
    public async Task<IActionResult> GetExamsWithStats()
    {
        var auth = RequireITApi();
        if (auth != null) return auth;

        var exams = await _db.Exams
            .Include(e => e.Course)
            .Include(e => e.ExamQuestions)
            .Include(e => e.UserExams)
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
                passedCount = e.UserExams.Count(ue => ue.IsFinish == true && (ue.Score ?? 0) >= (e.PassScore ?? 50m)),
                failedCount = e.UserExams.Count(ue => ue.IsFinish == true && (ue.Score ?? 0) < (e.PassScore ?? 50m)),
                startDate = e.StartDate,
                endDate = e.EndDate,
                targetDepartmentId = e.TargetDepartmentId,
                level = e.Level
            })
            .ToListAsync();

        return Json(exams);
    }

    [HttpGet("/api/it/questions-pool")]
    public async Task<IActionResult> GetQuestionsPool()
    {
        var auth = RequireITApi();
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

    [HttpPost("/api/it/questions-pool")]
    public async Task<IActionResult> CreateQuestionInPool([FromBody] QuestionPoolItemDto dto)
    {
        var auth = RequireITApi();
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

    [HttpPut("/api/it/questions-pool/{id}")]
    public async Task<IActionResult> UpdateQuestionInPool(int id, [FromBody] QuestionPoolItemDto dto)
    {
        var auth = RequireITApi();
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

    [HttpDelete("/api/it/questions-pool/{id}")]
    public async Task<IActionResult> DeleteQuestionInPool(int id)
    {
        var auth = RequireITApi();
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

    [HttpGet("/api/it/exams/{examId}/participants")]
    public async Task<IActionResult> GetExamParticipants(int examId)
    {
        var auth = RequireITApi();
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

    [HttpPost("/api/it/exams/{examId}/save-structure")]
    public async Task<IActionResult> SaveExamStructure(int examId, [FromBody] List<int> questionIds)
    {
        var auth = RequireITApi();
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

    private int GetCurrentUserId()
    {
        var raw = HttpContext.Session.GetString("UserID") ?? "0";
        if (int.TryParse(raw, out int id))
            return id;

        if (raw.StartsWith("demo-"))
        {
            var username = HttpContext.Session.GetString("Username");
            if (!string.IsNullOrEmpty(username))
            {
                var user = _db.Users.FirstOrDefault(u => u.Username == username);
                if (user != null)
                {
                    HttpContext.Session.SetString("UserID", user.UserId.ToString());
                    return user.UserId;
                }
            }
        }
        return 0;
    }

    private int GetCurrentDeptId() =>
        int.Parse(HttpContext.Session.GetString("DepartmentID") ?? "0");

    private bool IsTrainingCenter() =>
        HttpContext.Session.GetString("DepartmentName") == "Trung tâm Đào tạo Nội bộ";

    private async Task<string> GenerateUniqueCourseCode(string title)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            title = "Course";
        }

        string cleanTitle = title.Normalize(System.Text.NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder();
        foreach (var c in cleanTitle)
        {
            var uc = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c);
            if (uc != System.Globalization.UnicodeCategory.NonSpacingMark)
            {
                sb.Append(c);
            }
        }
        string asciiTitle = sb.ToString().Replace("đ", "d").Replace("Đ", "D");

        var words = asciiTitle.Split(new[] { ' ', '-', '_', '/' }, StringSplitOptions.RemoveEmptyEntries);
        var initialsBuilder = new System.Text.StringBuilder();
        foreach (var w in words)
        {
            if (w.Length > 0 && char.IsLetterOrDigit(w[0]))
            {
                initialsBuilder.Append(char.ToUpper(w[0]));
            }
        }

        string prefix = initialsBuilder.ToString();
        if (string.IsNullOrWhiteSpace(prefix))
        {
            prefix = "CRSE";
        }
        
        if (prefix.Length > 6)
        {
            prefix = prefix.Substring(0, 6);
        }

        int counter = 101;
        string candidateCode = $"{prefix}{counter}";
        while (await _db.Courses.AnyAsync(c => c.CourseCode == candidateCode))
        {
            counter++;
            candidateCode = $"{prefix}{counter}";
        }

        return candidateCode;
    }

    [HttpPost("/api/it/generate-test-files")]
    public IActionResult GenerateTestFiles()
    {
        return Ok(new { success = true, message = "Các file mẫu đã được chuẩn bị sẵn trong thư mục wwwroot/sample-data/" });
    }
}
