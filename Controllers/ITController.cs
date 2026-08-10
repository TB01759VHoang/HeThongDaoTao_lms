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
    private sealed record PermissionCatalogItem(string Key, string Description, string Category, params string[] DefaultRoles);

    private readonly CorporateLmsProContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly KhoaHoc.Services.IAIService _aiService;
    private readonly ILogger<ITController> _logger;

    public ITController(CorporateLmsProContext db, IWebHostEnvironment env, KhoaHoc.Services.IAIService aiService, ILogger<ITController> logger)
    {
        _db = db;
        _env = env;
        _aiService = aiService;
        _logger = logger;
    }

    private IActionResult? RequireIT()
    {
        var role = HttpContext.Session.GetString("Role");
        if (HttpContext.Session.GetString("UserID") == null)
            return RedirectToAction("Login", "Auth");
        if (role != "IT")
            return RedirectToAction("Login", "Auth");
        return null;
    }

    private IActionResult? RequireITApi()
    {
        if (HttpContext.Session.GetString("UserID") == null)
            return Unauthorized(new { error = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." });

        var role = HttpContext.Session.GetString("Role");
        // Cho phép IT và Manager (HR) truy cập các API quản lý nội dung
        if (role != "IT" && role != "Manager")
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "Bạn không có quyền truy cập chức năng này." });

        return null;
    }

    private static int? NormalizeLevel(int? level)
    {
        if (!level.HasValue) return null;
        return level.Value is >= 1 and <= 3 ? level.Value : null;
    }

    private static int? ParseNullableInt(string? raw)
    {
        return int.TryParse(raw, out var value) ? value : null;
    }

    private sealed class LessonRequestData
    {
        public string Title { get; set; } = "";
        public string? ContentType { get; set; }
        public string? VideoUrl { get; set; }
        public bool HasVideoUrlField { get; set; }
        public string? ContentBody { get; set; }
        public bool HasContentBodyField { get; set; }
        public int? Level { get; set; }
        public int? SortOrder { get; set; }
        public IFormFile? VideoFile { get; set; }
        public IFormFile? DocumentFile { get; set; }
    }

    private async Task<LessonRequestData> ReadLessonRequestAsync()
    {
        if (Request.HasFormContentType)
        {
            var form = await Request.ReadFormAsync();
            return new LessonRequestData
            {
                Title = form["title"].ToString(),
                ContentType = form.TryGetValue("contentType", out var contentType) ? contentType.ToString() : null,
                VideoUrl = form.TryGetValue("videoUrl", out var videoUrl) ? videoUrl.ToString() : null,
                HasVideoUrlField = form.ContainsKey("videoUrl"),
                ContentBody = form.TryGetValue("contentBody", out var contentBody) ? contentBody.ToString() : null,
                HasContentBodyField = form.ContainsKey("contentBody"),
                Level = ParseNullableInt(form["level"].ToString()),
                SortOrder = ParseNullableInt(form["sortOrder"].ToString()),
                VideoFile = form.Files.GetFile("videoFile"),
                DocumentFile = form.Files.GetFile("documentFile")
            };
        }

        var dto = await JsonSerializer.DeserializeAsync<ItCreateLessonDto>(Request.Body, new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true
        }) ?? new ItCreateLessonDto();

        return new LessonRequestData
        {
            Title = dto.Title,
            ContentType = dto.ContentType,
            VideoUrl = dto.VideoUrl,
            HasVideoUrlField = dto.VideoUrl != null,
            ContentBody = dto.ContentBody,
            HasContentBodyField = dto.ContentBody != null,
            Level = dto.Level,
            SortOrder = dto.SortOrder
        };
    }

    private async Task<string> SaveLessonUploadAsync(int lessonId, IFormFile file, string subFolder)
    {
        var uploadsRoot = Path.Combine(_env.WebRootPath, "uploads", "lessons", lessonId.ToString(), subFolder);
        Directory.CreateDirectory(uploadsRoot);

        var safeFileName = $"{DateTime.Now:yyyyMMddHHmmss}_{Path.GetFileName(file.FileName)}";
        var fullPath = Path.Combine(uploadsRoot, safeFileName);

        await using var stream = System.IO.File.Create(fullPath);
        await file.CopyToAsync(stream);
        return $"/uploads/lessons/{lessonId}/{subFolder}/{safeFileName}";
    }

    private void DeleteUploadIfOwned(string? filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath) || !filePath.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            return;

        var physicalPath = Path.Combine(_env.WebRootPath, filePath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
        if (System.IO.File.Exists(physicalPath))
        {
            System.IO.File.Delete(physicalPath);
        }
    }

    private async Task ApplyLessonAssetsAsync(Lesson lesson, LessonRequestData request, bool isUpdate)
    {
        var hasVideoFile = request.VideoFile != null && request.VideoFile.Length > 0;
        var hasDocumentFile = request.DocumentFile != null && request.DocumentFile.Length > 0;
        var hasVideoUrl = !string.IsNullOrWhiteSpace(request.VideoUrl);
        var hasContentBody = !string.IsNullOrWhiteSpace(request.ContentBody);

        // Priority 1: New Video File Upload
        if (hasVideoFile)
        {
            DeleteUploadIfOwned(lesson.VideoUrl);
            lesson.VideoUrl = await SaveLessonUploadAsync(lesson.LessonId, request.VideoFile!, "video");
            lesson.ContentType = "Video";
            lesson.ContentBody = null;
        }
        // Priority 2: New Document File Upload
        else if (hasDocumentFile)
        {
            DeleteUploadIfOwned(lesson.VideoUrl);
            lesson.VideoUrl = await SaveLessonUploadAsync(lesson.LessonId, request.DocumentFile!, "attachments");
            lesson.ContentType = "Document";
            lesson.ContentBody = null;
        }
        // Priority 3: Explicit clear URL/Video action
        else if (request.HasVideoUrlField && string.IsNullOrWhiteSpace(request.VideoUrl) && isUpdate)
        {
            DeleteUploadIfOwned(lesson.VideoUrl);
            lesson.VideoUrl = null;
        }
        // Priority 4: URL Link (Video or Document)
        else if (hasVideoUrl)
        {
            DeleteUploadIfOwned(lesson.VideoUrl);
            lesson.VideoUrl = request.VideoUrl!.Trim();
            lesson.ContentType = request.ContentType ?? "Video";
            lesson.ContentBody = null;
        }
        // Priority 5: AI / Text Body
        else if (hasContentBody)
        {
            DeleteUploadIfOwned(lesson.VideoUrl);
            lesson.VideoUrl = null;
            lesson.ContentType = "Text";
            lesson.ContentBody = request.ContentBody;
        }
        // Fallback: If just updating metadata but keeping existing assets
        else if (isUpdate)
        {
             if (!string.IsNullOrWhiteSpace(request.ContentType)) lesson.ContentType = request.ContentType;
        }
    }

    private static bool IsVideoRequest(LessonRequestData request)
    {
        return string.Equals(request.ContentType, "Video", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsTextRequest(LessonRequestData request)
    {
        return string.Equals(request.ContentType, "Text", StringComparison.OrdinalIgnoreCase);
    }

    private static IReadOnlyList<PermissionCatalogItem> GetPermissionCatalog() =>
    [
        new("dashboard.view", "Xem dashboard", "Tổng quan", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("users.manage", "Quản lý người dùng", "Quản trị hệ thống", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("departments.manage", "Quản lý phòng ban", "Quản trị hệ thống", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("courses.manage", "Quản lý khóa học", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("course.levels.manage", "Quản lý level khóa học", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("content.modules.manage", "QL kho chương", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("content.lessons.manage", "QL bài học", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("content.documents.manage", "QL kho tài liệu", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("content.quizzes.manage", "QL kho quiz", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("categories.manage", "Quản lý danh mục", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("faqs.manage", "Quản lý FAQ", "Nội dung đào tạo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("jobtitles.manage", "Quản lý chức danh", "Nhân sự", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("schedules.manage", "Quản lý lịch học", "Đào tạo offline", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("attendance.manage", "Quản lý điểm danh", "Đào tạo offline", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("analytics.view", "Xem phân tích nâng cao", "Phân tích & báo cáo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("reports.export", "Xuất báo cáo", "Phân tích & báo cáo", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR", "Manager", "Dept Admin"),
        new("auditlogs.view", "Xem nhật ký hoạt động", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin"),
        new("backup.manage", "Quản lý backup", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin"),
        new("permissions.manage", "Phân quyền hệ thống", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin"),
        new("newsletter.manage", "Quản lý newsletter", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin", "HR Manager", "HR"),
        new("settings.manage", "Quản lý cài đặt hệ thống", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin"),
        new("system.admin", "Toàn quyền hệ thống", "Bảo mật & hệ thống", "IT", "IT Admin", "Administrator", "Admin")
    ];

    private static bool RoleMatches(string? actualRoleName, string expectedRole)
    {
        if (string.IsNullOrWhiteSpace(actualRoleName)) return false;
        return string.Equals(actualRoleName.Trim(), expectedRole, StringComparison.OrdinalIgnoreCase);
    }

    private static HashSet<string> GetDefaultPermissionKeysForRole(string? roleName)
    {
        var catalog = GetPermissionCatalog();
        if (string.IsNullOrWhiteSpace(roleName)) return [];

        if (RoleMatches(roleName, "IT") || RoleMatches(roleName, "IT Admin") || RoleMatches(roleName, "Administrator") || RoleMatches(roleName, "Admin"))
            return catalog.Select(p => p.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);

        return catalog
            .Where(item => item.DefaultRoles.Any(r => RoleMatches(roleName, r)))
            .Select(item => item.Key)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private async Task EnsureCompatibilitySchemaAsync()
    {
        await _db.Database.ExecuteSqlRawAsync(DatabaseCompatibility.SchemaPatchSql);
    }

    private async Task EnsureDefaultPermissionsAsync()
    {
        await EnsureCompatibilitySchemaAsync();
        var catalog = GetPermissionCatalog();
        var existingPermissions = await _db.Permissions.ToListAsync();
        var existingByKey = existingPermissions
            .Where(p => !string.IsNullOrWhiteSpace(p.PermissionKey))
            .GroupBy(p => p.PermissionKey!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        foreach (var item in catalog)
        {
            if (existingByKey.TryGetValue(item.Key, out var permission))
            {
                permission.Description = item.Description;
            }
            else
            {
                _db.Permissions.Add(new Permission
                {
                    PermissionKey = item.Key,
                    Description = item.Description
                });
            }
        }

        await _db.SaveChangesAsync();

        var permissions = await _db.Permissions.ToListAsync();
        var permissionsByKey = permissions
            .Where(p => !string.IsNullOrWhiteSpace(p.PermissionKey))
            .ToDictionary(p => p.PermissionKey!, StringComparer.OrdinalIgnoreCase);

        var roles = await _db.Roles.Include(r => r.Permissions).ToListAsync();
        foreach (var role in roles)
        {
            var defaultKeys = GetDefaultPermissionKeysForRole(role.RoleName);
            foreach (var key in defaultKeys)
            {
                if (!permissionsByKey.TryGetValue(key, out var permission))
                    continue;

                if (!role.Permissions.Any(p => p.PermissionId == permission.PermissionId))
                    role.Permissions.Add(permission);
            }
        }

        await _db.SaveChangesAsync();
    }

    // Dashboard chính IT
    [HttpGet("/IT")]
    [HttpGet("/IT/{page}")]
    public async Task<IActionResult> Index(string page)
    {
        var auth = RequireIT();
        if (auth != null) return auth;
        return View("Index");
    }

    
}
// DTOs
public class RejectDocumentDto
{
    public string? Reason { get; set; }
}

public class CreateUserDto
{
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string? EmployeeCode { get; set; }
    public int? DepartmentId { get; set; }
    public bool? IsItAdmin { get; set; }
}

public class UpdateUserDto
{
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string? Status { get; set; }
    public int? DepartmentId { get; set; }
    public bool? IsItAdmin { get; set; }
    public string? NewPassword { get; set; }
}

public class ItCreateCourseDto
{
    public string CourseCode { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? Thumbnail { get; set; }
    public int? Level { get; set; }
    public int? CategoryId { get; set; }
    public string? Status { get; set; }
    public bool IsMandatory { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public List<int>? TargetDepartmentIds { get; set; }
}

public class CreateDepartmentDto
{
    public string DepartmentName { get; set; } = "";
    public int? ParentDeptId { get; set; }
}

public class AssignDepartmentManagerDto
{
    public int UserId { get; set; }
}

public class ItCreateModuleDto
{
    public string Title { get; set; } = "";
    public int? Level { get; set; }
    public int? SortOrder { get; set; }
    public int? TargetDepartmentId { get; set; }
}

public class ItCreateLessonDto
{
    public string Title { get; set; } = "";
    public string ContentType { get; set; } = "Video";
    public string? VideoUrl { get; set; }
    public string? ContentBody { get; set; }
    public int? Level { get; set; }
    public int? SortOrder { get; set; }
}

public class ItCreateExamDto
{
    public string ExamTitle { get; set; } = "";
    public int DurationMinutes { get; set; } = 30;
    public decimal PassScore { get; set; } = 50;
    public int? Level { get; set; }
    /// <summary>Số lần làm tối đa (null = không giới hạn)</summary>
    public int? MaxAttempts { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    /// <summary>Phòng ban được làm bài kiểm tra (null = tất cả)</summary>
    public int? TargetDepartmentId { get; set; }
    /// <summary>Danh s?ch c?u h?i do AI t?o (n?u c?)</summary>
    public List<ItCreateQuestionDto>? AiQuestions { get; set; }
}

public class ItCreateQuestionDto
{
    public string QuestionText { get; set; } = "";
    public string? QuestionType { get; set; }
    public decimal Points { get; set; } = 10;
    public List<ItCreateOptionDto>? Options { get; set; }
}

public class ItCreateOptionDto
{
    public string OptionText { get; set; } = "";
    public bool IsCorrect { get; set; }
}

public class CategoryDto
{
    public string CategoryName { get; set; } = "";
    public int? OwnerDeptId { get; set; }
    public int[]? DepartmentIds { get; set; }
    public int[]? CourseIds { get; set; }
}

public class FaqDto
{
    public string Question { get; set; } = "";
    public string? Answer { get; set; }
    public int? CategoryId { get; set; }
}

public class CreateBackupDto
{
    public string BackupType { get; set; } = "Manual";
}

public class UpdateNewsletterDto
{
    public bool IsSubscribed { get; set; }
}

public class UpdatePermissionRolesDto
{
    public List<int>? RoleIds { get; set; }
}

public class LessonAttachmentLinkDto
{
    public string? FileName { get; set; }
    public string Url { get; set; } = "";
}

public class ScheduleDto
{
    public int CourseId { get; set; }
    public string? Title { get; set; }
    public string? Instructor { get; set; }
    public string? Location { get; set; }
    public DateTime? StartTime { get; set; }
    public DateTime? EndTime { get; set; }
    public int? DepartmentId { get; set; }
    public DateTime? AttendanceStartTime { get; set; }
    public DateTime? AttendanceEndTime { get; set; }
    public string? Notes { get; set; }
    public string? Shift { get; set; }
    public string? Session { get; set; }
    public string? Status { get; set; }
}

public class JobTitleDto
{
    public string TitleName { get; set; } = "";
    public int? GradeLevel { get; set; }
}

public class PendingLessonData
{
    public string Title { get; set; } = "";
    public int? ModuleId { get; set; }
    public string? NewModuleName { get; set; }
    public string ContentType { get; set; } = "Document";
    public string? ContentBody { get; set; }
    public string? VideoUrl { get; set; }
    public int? Level { get; set; }
}

public class PendingExamData
{
    public string ExamTitle { get; set; } = "";
    public int DurationMinutes { get; set; }
    public decimal PassScore { get; set; }
    public int? MaxAttempts { get; set; }
    public int? Level { get; set; }
    public List<PendingQuestionData>? Questions { get; set; }
}

public class PendingQuestionData
{
    public string QuestionText { get; set; } = "";
    public string QuestionType { get; set; } = "MultipleChoice";
    public List<PendingOptionData>? Options { get; set; }
}

public class PendingOptionData
{
    public string OptionText { get; set; } = "";
    public bool IsCorrect { get; set; }
}

public class PromptFileDto
{
    public string Base64Data { get; set; } = "";
    public string MimeType { get; set; } = "application/pdf";
}

public class GenerateQuizFromCourseDto
{
    public int CourseId { get; set; }
    public int? ModuleId { get; set; }
}

