using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using KhoaHoc.Models;
using System.Text;
using System.Text.RegularExpressions;
using System.IO;
using System.Linq;
using System.Text.Json;
using KhoaHoc.Infrastructure;

namespace KhoaHoc.Controllers;

public partial class HRController : Controller
{
    private readonly CorporateLmsProContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly KhoaHoc.Services.IEmailService _emailService;
    private readonly KhoaHoc.Services.IAIService _aiService;
    private readonly IServiceProvider _serviceProvider;

    public HRController(CorporateLmsProContext db, IWebHostEnvironment env, KhoaHoc.Services.IEmailService emailService, KhoaHoc.Services.IAIService aiService, IServiceProvider serviceProvider)
    {
        _db = db;
        _env = env;
        _emailService = emailService;
        _aiService = aiService;
        _serviceProvider = serviceProvider;
    }

    private IActionResult? RequireManager()
    {
        var role = HttpContext.Session.GetString("Role");
        if (HttpContext.Session.GetString("UserID") == null)
            return RedirectToAction("Login", "Auth");
        if (role != "Manager" && role != "IT" && role != "Trainer" && role != "Lecturer")
            return RedirectToAction("Login", "Auth");
        return null;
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

    private IActionResult? RequireTrainingCenterManagerApi()
    {
        var auth = RequireManager();
        if (auth != null)
            return Json(new { error = "Unauthorized" });

        var role = HttpContext.Session.GetString("Role");
        if (role != "Manager" || !IsTrainingCenter())
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "Chỉ Trưởng phòng Đào tạo mới có quyền thực hiện thao tác này." });

        return null;
    }

    private IActionResult? RequireDepartmentManagerApi()
    {
        var auth = RequireManager();
        if (auth != null)
            return Json(new { error = "Unauthorized" });

        var role = HttpContext.Session.GetString("Role");
        if ((role != "Manager" && role != "IT") || GetCurrentDeptId() <= 0)
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "Chỉ trưởng phòng mới có quyền thực hiện thao tác này." });

        return null;
    }

    private static string GetDeptPrefix(string? name)
    {
        if (string.IsNullOrEmpty(name)) return "NV";
        var lower = name.ToLower().Normalize(System.Text.NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder();
        foreach (var c in lower)
        {
            var uc = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c);
            if (uc != System.Globalization.UnicodeCategory.NonSpacingMark)
            {
                sb.Append(c);
            }
        }
        var clean = sb.ToString().Replace("đ", "d");
        
        if (clean.Contains("giam doc")) return "GD";
        if (clean.Contains("nhan su")) return "HR";
        if (clean.Contains("ky thuat") || clean.Contains("san xuat")) return "KT";
        if (clean.Contains("kinh doanh") || clean.Contains("marketing")) return "KD";
        if (clean.Contains("tai chinh") || clean.Contains("ke toan")) return "TC";
        if (clean.Contains("cong nghe") || clean.Contains("thong tin") || clean.Contains("it")) return "IT";
        if (clean.Contains("dao tao") || clean.Contains("giang vien")) return "GV";
        return "NV";
    }

    // Dashboard chính HR
    [Route("HR/{*page}")]
    public async Task<IActionResult> Index()
    {
        var auth = RequireManager();
        if (auth != null) return auth;
        return View();
    }
}

public class GenerateFromLessonDto
{
    public int LessonId { get; set; }
}

// DTOs
public class ResetAttemptsDto
{
    public int UserId { get; set; }
    public int ExamId { get; set; }
}

public class NotifyStaffDto
{
    public int UserId { get; set; }
    public string Message { get; set; } = "";
}

public class CancelAttendanceDto
{
    public int EventId { get; set; }
    public int UserId { get; set; }
    public string Reason { get; set; } = "";
}

public class AssignDeptDto
{
    public int CourseId { get; set; }
    public int DepartmentId { get; set; }
    public DateTime? DueDate { get; set; }
}

public class CreateCourseDto
{
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public bool IsMandatory { get; set; }
}

public class CreateAssignmentDto
{
    public int UserId { get; set; }
    public int CourseId { get; set; }
    public DateTime? DueDate { get; set; }
    public string? Priority { get; set; }
}

public class CreateEmployeeDto
{
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string EmployeeCode { get; set; } = "";
}

public class PromptDto
{
    public string Prompt { get; set; } = "";
}

public class UploadDocDto
{
    public string Title { get; set; } = "";
    public string? FilePath { get; set; }
    public int CourseId { get; set; }
    public int? ModuleId { get; set; }
    public int? LessonId { get; set; }
    public int? ExamId { get; set; }
    public string? NewModuleName { get; set; }
    public string? NewLessonName { get; set; }
    public string? NewExamName { get; set; }
    public string? PendingData { get; set; }
    public string? TargetType { get; set; }
}

public class AssignDeptCourseDto
{
    public int CourseId { get; set; }
    public string Priority { get; set; } = "Normal";
    public DateTime? DueDate { get; set; }
}

public class UpdateHrCourseDto
{
    public string? Title { get; set; }
    public string? Description { get; set; }
    public bool? IsMandatory { get; set; }
    public string? Status { get; set; }
}

public class HrCreateModuleDto
{
    public string Title { get; set; } = "";
    public int? Level { get; set; }
    public int? SortOrder { get; set; }
}

public class HrCreateLessonDto
{
    public string Title { get; set; } = "";
    public string? ContentType { get; set; }
    public string? ContentBody { get; set; }
    public string? VideoUrl { get; set; }
    public int? Level { get; set; }
    public int? SortOrder { get; set; }
}

public class HrPublishCourseDto
{
    public bool Publish { get; set; }
}

public class ExtendAssignmentDto
{
    public DateTime? NewDueDate { get; set; }
}

public class QuestionPoolItemDto
{
    public string QuestionText { get; set; } = "";
    public string QuestionType { get; set; } = "MultipleChoice";
    public string Difficulty { get; set; } = "Medium";
    public List<QuestionPoolOptionDto>? Options { get; set; }
}

public class QuestionPoolOptionDto
{
    public string OptionText { get; set; } = "";
    public bool IsCorrect { get; set; }
}

public class ImportCourseFileDto
{
    public string Base64Data { get; set; } = "";
}

