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
    [HttpGet("/api/hr/courses")]
    public async Task<IActionResult> GetCourses(string? search)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        var currentDept = await _db.Departments.FindAsync(deptId);
        bool isTrainingCenter = currentDept?.DepartmentName == "Trung tâm Đào tạo Nội bộ";

        var query = _db.Courses.Where(c => c.Status != "Deleted");
        if (!isTrainingCenter)
        {
            query = query.Where(c => c.IsForAllDepartments == true 
                                  || c.TargetDepartmentId == null 
                                  || c.TargetDepartmentId == deptId 
                                  || c.OwnerDepartmentId == deptId);
        }

        var pendingQuery = _db.DocumentLibraries.AsQueryable();
        if (!isTrainingCenter)
        {
            pendingQuery = pendingQuery.Where(d => d.SharedByDeptId == deptId);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var clean = search.Trim().ToLower();
            query = query.Where(c => c.Title.ToLower().Contains(clean) || (c.CourseCode != null && c.CourseCode.ToLower().Contains(clean)));
            pendingQuery = pendingQuery.Where(d => d.Title != null && d.Title.ToLower().Contains(clean));
        }

        var courses = await query
            .Select(c => new { 
                c.CourseId, 
                c.CourseCode,
                c.Title, 
                c.IsMandatory,
                c.Status,
                c.Thumbnail,
                c.Level,
                c.CategoryId,
                c.Description,
                c.StartDate,
                c.EndDate,
                c.TargetDepartmentId,
                c.TargetDepartmentIds,
                moduleCount = c.CourseModules.Count(),
                lessonCount = c.CourseModules.SelectMany(m => m.Lessons).Count(),
                examCount = c.Exams.Count(),
                isOwned = isTrainingCenter || c.OwnerDepartmentId == deptId,
                isGlobal = c.IsForAllDepartments == true
            })
            .ToListAsync();

        var pendingCourses = await pendingQuery
            .Where(d => d.TargetType == "course" && d.ApprovalStatus == "Pending")
            .Select(d => new {
                CourseId = 0,
                CourseCode = "PENDING",
                Title = d.Title,
                IsMandatory = (bool?)false, 
                Status = "Pending",
                Thumbnail = (string?)null,
                Level = (int?)1,
                CategoryId = (int?)null,
                Description = (string?)null,
                StartDate = (DateTime?)null,
                EndDate = (DateTime?)null,
                TargetDepartmentId = (int?)null,
                TargetDepartmentIds = (string?)null,
                moduleCount = 0,
                lessonCount = 0,
                examCount = 0,
                isOwned = true,
                isGlobal = false
            })
            .ToListAsync();

        return Json(courses.Concat(pendingCourses));
    }

    [HttpPost("/api/hr/courses")]
    public async Task<IActionResult> CreateDeptCourse([FromBody] ItCreateCourseDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        if (string.IsNullOrWhiteSpace(dto.Title)) return BadRequest("Title is required");
        if (string.IsNullOrWhiteSpace(dto.CourseCode)) return BadRequest(new { error = "Mã khóa học là bắt buộc." });

        if (dto.StartDate.HasValue)
        {
            var today = DateTime.Today;
            if (dto.StartDate.Value.Date < today)
            {
                return BadRequest(new { error = $"Ngày bắt đầu không được ở quá khứ (phải từ ngày {today:dd/MM/yyyy} trở đi)." });
            }
        }
        if (dto.StartDate.HasValue && dto.EndDate.HasValue && dto.EndDate.Value.Date < dto.StartDate.Value.Date)
        {
            return BadRequest(new { error = "Ngày kết thúc không được trước ngày bắt đầu." });
        }

        var normalizedTitle = dto.Title.Trim().ToLower();
        var normalizedCode = dto.CourseCode.Trim().ToUpper();
        if (await _db.Courses.AnyAsync(c => c.Title != null && c.Title.ToLower() == normalizedTitle))
            return BadRequest(new { error = $"Khóa học {dto.Title.Trim()} đã tồn tại, không thể thêm." });
        if (await _db.Courses.AnyAsync(c => c.CourseCode != null && c.CourseCode.ToUpper() == normalizedCode))
            return BadRequest(new { error = $"Mã khóa học {dto.CourseCode.Trim()} đã tồn tại, không thể thêm." });

        int deptId = GetCurrentDeptId();
        var course = new Course
        {
            CourseCode = dto.CourseCode.Trim(),
            Title = dto.Title,
            Description = dto.Description,
            Thumbnail = dto.Thumbnail,
            Level = NormalizeLevel(dto.Level),
            CategoryId = dto.CategoryId,
            Status = dto.Status ?? "Active",
            IsMandatory = dto.IsMandatory,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            OwnerDepartmentId = deptId > 0 ? deptId : null,
            TargetDepartmentId = dto.TargetDepartmentIds != null && dto.TargetDepartmentIds.Any() ? dto.TargetDepartmentIds.First() : null,
            TargetDepartmentIds = dto.TargetDepartmentIds != null ? string.Join(",", dto.TargetDepartmentIds) : null,
            CreatedAt = DateTime.Now,
            CreatedBy = GetCurrentUserId()
        };

        _db.Courses.Add(course);
        await _db.SaveChangesAsync();

        if (dto.TargetDepartmentIds != null && dto.TargetDepartmentIds.Any() && course.IsMandatory == true)
        {
            var deptUsers = await _db.Users.Where(u => u.DepartmentId.HasValue && dto.TargetDepartmentIds.Contains(u.DepartmentId.Value) && u.Status == "Active").ToListAsync();
            foreach (var u in deptUsers)
            {
                _db.TrainingAssignments.Add(new TrainingAssignment
                {
                    CourseId = course.CourseId,
                    UserId = u.UserId,
                    AssignedBy = course.CreatedBy,
                    AssignedDate = DateTime.Now,
                    DueDate = course.EndDate ?? DateTime.Now.AddDays(30),
                    Priority = "High"
                });
            }
            await _db.SaveChangesAsync();
        }

        return Ok(new { success = true, id = course.CourseId, courseId = course.CourseId });
    }

    [HttpPut("/api/hr/courses/{id}")]
    public async Task<IActionResult> UpdateDeptCourse(int id, [FromBody] ItCreateCourseDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        var course = await _db.Courses.FindAsync(id);
        if (course == null) return NotFound();

        int deptId = GetCurrentDeptId();
        if (deptId > 0 && !IsTrainingCenter() && course.OwnerDepartmentId != deptId) return Forbid();

        if (dto.StartDate.HasValue)
        {
            var today = DateTime.Today;
            if (dto.StartDate.Value.Date < today)
            {
                return BadRequest(new { error = $"Ngày bắt đầu không được ở quá khứ (phải từ ngày {today:dd/MM/yyyy} trở đi)." });
            }
        }
        var effectiveStartDate = dto.StartDate ?? course.StartDate;
        var effectiveEndDate = dto.EndDate ?? course.EndDate;
        if (effectiveStartDate.HasValue && effectiveEndDate.HasValue && effectiveEndDate.Value.Date < effectiveStartDate.Value.Date)
        {
            return BadRequest(new { error = "Ngày kết thúc không được trước ngày bắt đầu." });
        }

        var normalizedTitle = dto.Title?.Trim().ToLower();
        var normalizedCode = dto.CourseCode?.Trim().ToUpper();
        if (!string.IsNullOrWhiteSpace(normalizedTitle) &&
            await _db.Courses.AnyAsync(c => c.CourseId != id && c.Title != null && c.Title.ToLower() == normalizedTitle))
            return BadRequest(new { error = $"Khóa học {dto.Title!.Trim()} đã tồn tại, không thể cập nhật trùng." });
        if (!string.IsNullOrWhiteSpace(normalizedCode) &&
            await _db.Courses.AnyAsync(c => c.CourseId != id && c.CourseCode != null && c.CourseCode.ToUpper() == normalizedCode))
            return BadRequest(new { error = $"Mã khóa học {dto.CourseCode!.Trim()} đã tồn tại, không thể cập nhật trùng." });

        course.CourseCode = dto.CourseCode ?? course.CourseCode;
        course.Title = dto.Title ?? course.Title;
        course.Description = dto.Description;
        course.Thumbnail = dto.Thumbnail ?? course.Thumbnail;
        course.Level = NormalizeLevel(dto.Level);
        course.CategoryId = dto.CategoryId;
        course.Status = dto.Status ?? course.Status;
        course.IsMandatory = dto.IsMandatory;
        course.StartDate = dto.StartDate;
        course.EndDate = dto.EndDate;
        course.TargetDepartmentId = dto.TargetDepartmentIds != null && dto.TargetDepartmentIds.Any() ? dto.TargetDepartmentIds.First() : null;
        course.TargetDepartmentIds = dto.TargetDepartmentIds != null ? string.Join(",", dto.TargetDepartmentIds) : null;

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/courses/upload-thumbnail")]
    public async Task<IActionResult> UploadCourseThumbnail(IFormFile file)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        if (file == null || file.Length == 0) return BadRequest(new { error = "Chưa chọn tệp ảnh." });

        var uploadsRoot = Path.Combine(_env.WebRootPath, "uploads", "thumbnails");
        Directory.CreateDirectory(uploadsRoot);

        var ext = Path.GetExtension(file.FileName);
        var safeFileName = $"thumb_{Guid.NewGuid():N}{ext}";
        var fullPath = Path.Combine(uploadsRoot, safeFileName);

        using (var stream = new FileStream(fullPath, FileMode.Create))
        {
            await file.CopyToAsync(stream);
        }

        var relativePath = $"/uploads/thumbnails/{safeFileName}";
        return Ok(new { success = true, filePath = relativePath });
    }

    [HttpDelete("/api/hr/courses/{id}")]
    public async Task<IActionResult> DeleteDeptCourse(int id)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        await EnsureCompatibilitySchemaAsync();

        var course = await _db.Courses.FindAsync(id);
        if (course == null) return NotFound();

        int deptId = GetCurrentDeptId();
        if (deptId > 0 && !IsTrainingCenter() && course.OwnerDepartmentId != deptId) return Forbid();

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    var lessonsToDelete = await _db.Lessons
                        .AsNoTracking()
                        .Include(l => l.LessonAttachments)
                        .Where(l => l.Module != null && l.Module.CourseId == id)
                        .Select(l => new { l.VideoUrl, FilePaths = l.LessonAttachments.Select(a => a.FilePath).ToList() })
                        .ToListAsync();

                    foreach (var lessonInfo in lessonsToDelete)
                    {
                        if (!string.IsNullOrEmpty(lessonInfo.VideoUrl))
                        {
                            DeleteUploadIfOwned(lessonInfo.VideoUrl);
                        }
                        foreach (var path in lessonInfo.FilePaths)
                        {
                            if (!string.IsNullOrEmpty(path))
                            {
                                DeleteUploadIfOwned(path);
                            }
                        }
                    }

                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM UserAnswers WHERE UserExamID IN (SELECT UserExamID FROM UserExams WHERE ExamID IN (SELECT ExamID FROM Exams WHERE CourseID = {0}))", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM QuizSessionStates WHERE UserExamID IN (SELECT UserExamID FROM UserExams WHERE ExamID IN (SELECT ExamID FROM Exams WHERE CourseID = {0}))", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM UserExams WHERE ExamID IN (SELECT ExamID FROM Exams WHERE CourseID = {0})", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM ExamQuestions WHERE ExamID IN (SELECT ExamID FROM Exams WHERE CourseID = {0})", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM Exams WHERE CourseID = {0}", id);

                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM UserLessonLogs WHERE LessonID IN (SELECT LessonID FROM Lessons WHERE ModuleID IN (SELECT ModuleID FROM CourseModules WHERE CourseID = {0}))", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM LessonAttachments WHERE LessonID IN (SELECT LessonID FROM Lessons WHERE ModuleID IN (SELECT ModuleID FROM CourseModules WHERE CourseID = {0}))", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM Lessons WHERE ModuleID IN (SELECT ModuleID FROM CourseModules WHERE CourseID = {0})", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM CourseModules WHERE CourseID = {0}", id);

                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM Enrollments WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM Certificates WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM CourseFeedback WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM CourseCosts WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM PathCourses WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM TrainingAssignments WHERE CourseID = {0}", id);

                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM AttendanceLogs WHERE EventID IN (SELECT EventID FROM OfflineTrainingEvents WHERE CourseID = {0})", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM OfflineTrainingEvents WHERE CourseID = {0}", id);
                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM DocumentLibrary WHERE CourseID = {0}", id);

                    await _db.Database.ExecuteSqlRawAsync("DELETE FROM Courses WHERE CourseID = {0}", id);

                    await transaction.CommitAsync();
                    return Ok(new { success = true });
                }
                catch (Exception)
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi xóa khóa học và dữ liệu liên quan: " + ex.Message });
        }
    }



    [HttpPost("/api/hr/courses/{courseId}/publish")]
    public async Task<IActionResult> PublishCourse(int courseId, [FromBody] HrPublishCourseDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        var course = await _db.Courses
            .Include(c => c.CourseModules)
                .ThenInclude(m => m.Lessons)
            .FirstOrDefaultAsync(c => c.CourseId == courseId);
        if (course == null) return NotFound();
        if (deptId > 0 && !IsTrainingCenter() && course.OwnerDepartmentId != deptId) return Forbid();

        var totalLessons = course.CourseModules.SelectMany(m => m.Lessons).Count();
        if (dto.Publish == true && totalLessons == 0)
            return BadRequest(new { error = "Khóa học phải có ít nhất 1 bài học trước khi publish cho student." });

        course.Status = dto.Publish == true ? "Published" : "Draft";
        await _db.SaveChangesAsync();
        return Ok(new { success = true, status = course.Status });
    }

    // NEW: Broadcast khóa học cho tất cả phòng ban
    [HttpPost("/api/hr/broadcast")]
    public async Task<IActionResult> BroadcastCourse([FromBody] int courseId)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var course = await _db.Courses.FindAsync(courseId);
        if (course == null) return NotFound();

        course.IsForAllDepartments = true;
        course.IsMandatory = true;
        
        await _db.SaveChangesAsync();

        // Gửi thông báo email tới tất cả phòng ban
        var depts = await _db.Departments.ToListAsync();
        await _emailService.NotifyAllDepartmentsAsync(course, depts);

        return Ok(new { success = true });
    }

    // NEW: Gọi AI tạo nội dung khóa học (Trả về JSON preview cho frontend)
    [HttpPost("/api/hr/ai-generate-course")]
    public async Task<IActionResult> GenerateCourseAI([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        var topic = dto.Prompt?.Trim() ?? "Kỹ năng mới";
        var generatedData = await _aiService.GenerateCourseContentAsync(topic);

        return Ok(generatedData);
    }

    // NEW: Nút bấm "Tạo và Lưu tự động", AI làm hết mọi việc tạo DB (Phương án tốt nhất)
    [HttpPost("/api/hr/ai-create-full-course")]
    public async Task<IActionResult> CreateFullCourseAI([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        if (deptId == 0) return BadRequest("Chỉ Trưởng phòng mới có quyền này.");

        var topic = dto.Prompt?.Trim() ?? "Giải quyết vấn đề";
        var generatedData = await _aiService.GenerateCourseContentAsync(topic);

        // Lưu vào cơ sở dữ liệu
        var course = new Course
        {
            Title = generatedData.Title,
            Description = generatedData.Description,
            OwnerDepartmentId = deptId,
            TargetDepartmentId = deptId,
            IsMandatory = false,
            Status = "Published",
            CreatedAt = DateTime.Now,
            CreatedBy = GetCurrentUserId()
        };
        _db.Courses.Add(course);
        await _db.SaveChangesAsync();

        int moduleOrder = 1;
        foreach (var mod in generatedData.Modules)
        {
            var module = new CourseModule
            {
                CourseId = course.CourseId,
                Title = mod.Title,
                SortOrder = moduleOrder++
            };
            _db.CourseModules.Add(module);
            await _db.SaveChangesAsync();

            int lessonOrder = 1;
            foreach (var lessonTitle in mod.LessonTitles)
            {
                var lesson = new Lesson
                {
                    ModuleId = module.ModuleId,
                    Title = lessonTitle,
                    ContentType = "Document",
                    ContentBody = $"Nội dung bài học {lessonTitle} sẽ được HR bổ sung sau.",
                    SortOrder = lessonOrder++
                };
                _db.Lessons.Add(lesson);
            }
            await _db.SaveChangesAsync();
        }

        return Ok(new { success = true, courseId = course.CourseId, title = course.Title, modulesCreated = generatedData.Modules.Count });
    }

    [HttpPost("/api/hr/ai-create-course-from-word")]
    public async Task<IActionResult> CreateCourseFromWord([FromBody] ImportCourseFileDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return Json(new { error = "Unauthorized" });

        int deptId = GetCurrentDeptId();
        if (deptId == 0) return BadRequest("Chỉ Trưởng phòng mới có quyền này.");

        if (string.IsNullOrEmpty(dto.Base64Data)) return BadRequest("Dữ liệu file trống.");

        try
        {
            byte[] fileBytes = Convert.FromBase64String(dto.Base64Data);
            string wordText = "";

            using (var ms = new System.IO.MemoryStream(fileBytes))
            {
                using (var doc = Xceed.Words.NET.DocX.Load(ms))
                {
                    var linesList = new List<string>();
                    foreach (var p in doc.Paragraphs)
                    {
                        var t = p.Text.Trim();
                        if (!string.IsNullOrEmpty(t)) linesList.Add(t);
                    }
                    foreach (var table in doc.Tables)
                    {
                        foreach (var row in table.Rows)
                        {
                            foreach (var cell in row.Cells)
                            {
                                foreach (var p in cell.Paragraphs)
                                {
                                    var t = p.Text.Trim();
                                    if (!string.IsNullOrEmpty(t)) linesList.Add(t);
                                }
                            }
                        }
                    }
                    wordText = string.Join("\n", linesList);
                }
            }

            if (string.IsNullOrWhiteSpace(wordText))
            {
                return BadRequest("Không trích xuất được nội dung từ file Word.");
            }

            // Gọi AI phân tích và sinh cấu trúc khóa học bao gồm bài học
            var generatedData = await _aiService.GenerateCourseFromWordTextAsync(wordText);

            // Lưu khóa học vào DB
            var course = new Course
            {
                Title = generatedData.Title,
                Description = generatedData.Description,
                CourseCode = await GenerateUniqueCourseCode(generatedData.Title),
                OwnerDepartmentId = deptId,
                TargetDepartmentId = deptId,
                IsMandatory = false,
                Status = "Published",
                CreatedAt = DateTime.Now,
                CreatedBy = GetCurrentUserId()
            };
            _db.Courses.Add(course);
            await _db.SaveChangesAsync();

            int moduleOrder = 1;
            foreach (var mod in generatedData.Modules)
            {
                var module = new CourseModule
                {
                    CourseId = course.CourseId,
                    Title = mod.Title,
                    SortOrder = moduleOrder++
                };
                _db.CourseModules.Add(module);
                await _db.SaveChangesAsync();

                int lessonOrder = 1;
                var lessonContents = new StringBuilder();
                foreach (var lessonData in mod.Lessons)
                {
                    var lesson = new Lesson
                    {
                        ModuleId = module.ModuleId,
                        Title = lessonData.Title,
                        ContentType = "Document",
                        ContentBody = lessonData.ContentBody,
                        SortOrder = lessonOrder++
                    };
                    _db.Lessons.Add(lesson);
                    lessonContents.AppendLine($"<h3>{lessonData.Title}</h3>");
                    lessonContents.AppendLine(lessonData.ContentBody);
                }
                await _db.SaveChangesAsync();

                // Sinh quiz tự động cho chương này nếu có bài học
                if (mod.Lessons.Count > 0)
                {
                    try
                    {
                        var quizData = await _aiService.GenerateQuizFromLessonsAsync(mod.Title, lessonContents.ToString());
                        var exam = new Exam
                        {
                            CourseId = course.CourseId,
                            ModuleId = module.ModuleId,
                            ExamTitle = quizData.ExamTitle,
                            DurationMinutes = quizData.DurationMinutes,
                            PassScore = 80,
                            MaxAttempts = 3,
                            StartDate = DateTime.Now,
                            EndDate = DateTime.Now.AddYears(1),
                            TargetDepartmentId = deptId
                        };
                        _db.Exams.Add(exam);
                        await _db.SaveChangesAsync();

                        foreach (var qDto in quizData.Questions)
                        {
                            var question = new QuestionBank
                            {
                                QuestionText = qDto.QuestionText,
                                QuestionType = qDto.QuestionType,
                                Difficulty = "Medium"
                            };
                            _db.QuestionBanks.Add(question);
                            await _db.SaveChangesAsync();

                            if (qDto.QuestionType == "MultipleChoice")
                            {
                                foreach (var optDto in qDto.Options)
                                {
                                    var option = new QuestionOption
                                    {
                                        QuestionId = question.QuestionId,
                                        OptionText = optDto.OptionText,
                                        IsCorrect = optDto.IsCorrect
                                    };
                                    _db.QuestionOptions.Add(option);
                                }
                            }
                            else if (qDto.QuestionType == "FillInTheBlank")
                            {
                                var option = new QuestionOption
                                {
                                    QuestionId = question.QuestionId,
                                    OptionText = qDto.Options.Count > 0 ? qDto.Options[0].OptionText : "",
                                    IsCorrect = true
                                };
                                _db.QuestionOptions.Add(option);
                            }

                            var eq = new ExamQuestion
                            {
                                ExamId = exam.ExamId,
                                QuestionId = question.QuestionId,
                                Points = qDto.Points
                            };
                            _db.ExamQuestions.Add(eq);
                        }
                        await _db.SaveChangesAsync();
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine($"Lỗi tự động sinh quiz cho chương {mod.Title}: {ex.Message}");
                    }
                }
            }

            return Ok(new { success = true, courseId = course.CourseId, title = course.Title, code = course.CourseCode });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi nhập khóa học từ Word: " + ex.Message });
        }
    }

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

    [HttpPost("/api/hr/courses/{courseId}/exams")]
    public async Task<IActionResult> CreateExam(int courseId, [FromBody] ItCreateExamDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        if (string.IsNullOrWhiteSpace(dto.ExamTitle))
            return BadRequest(new { error = "Tên quiz là bắt buộc." });

        if (dto.PassScore < 0)
            return BadRequest(new { error = "Điểm đỗ của quiz không được phép âm." });

        if (dto.MaxAttempts.HasValue && dto.MaxAttempts.Value < 0)
            return BadRequest(new { error = "Số lần làm bài tối đa không được phép âm." });

        if (dto.DurationMinutes < 0)
            return BadRequest(new { error = "Thời gian làm bài không được phép âm." });

        var vnNow = DateTime.UtcNow.AddHours(7);
        if (dto.StartDate.HasValue)
        {
            if (dto.StartDate.Value < vnNow.AddMinutes(-5))
            {
                return BadRequest(new { error = "Ngày bắt đầu không được ở trong quá khứ." });
            }
        }

        if (dto.EndDate.HasValue)
        {
            if (dto.EndDate.Value < vnNow.AddMinutes(-5))
            {
                return BadRequest(new { error = "Ngày kết thúc không được ở trong quá khứ." });
            }
        }

        if (dto.StartDate.HasValue && dto.EndDate.HasValue && dto.EndDate.Value < dto.StartDate.Value)
        {
            return BadRequest(new { error = "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." });
        }

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    int? effectiveCourseId = courseId > 0 ? courseId : null;
                    
                    if (await _db.Exams.AnyAsync(e => e.ExamTitle != null && e.ExamTitle.ToLower() == dto.ExamTitle.Trim().ToLower()))
                    {
                       return BadRequest(new { error = $"Không thể tạo: Tiêu đề quiz '{dto.ExamTitle.Trim()}' đã tồn tại trong hệ thống. Vui lòng chọn tên khác." });
                    }

                    var exam = new Exam 
                    { 
                        CourseId = effectiveCourseId, 
                        ExamTitle = dto.ExamTitle.Trim(), 
                        DurationMinutes = dto.DurationMinutes, 
                        PassScore = dto.PassScore, 
                        Level = dto.Level, 
                        MaxAttempts = dto.MaxAttempts, 
                        StartDate = dto.StartDate, 
                        EndDate = dto.EndDate, 
                        TargetDepartmentId = dto.TargetDepartmentId 
                    };
                    
                    _db.Exams.Add(exam);
                    await _db.SaveChangesAsync();

                    if (dto.AiQuestions != null && dto.AiQuestions.Any())
                    {
                        foreach (var qDto in dto.AiQuestions)
                        {
                            if (string.IsNullOrWhiteSpace(qDto.QuestionText)) continue;

                            var q = new QuestionBank { 
                                QuestionText = qDto.QuestionText.Trim(), 
                                QuestionType = qDto.QuestionType ?? "MultipleChoice",
                                Difficulty = "Medium" 
                            };
                            _db.QuestionBanks.Add(q);
                            await _db.SaveChangesAsync();

                            if (qDto.Options != null)
                            {
                                foreach (var opt in qDto.Options)
                                {
                                    if (string.IsNullOrWhiteSpace(opt.OptionText)) continue;
                                    _db.QuestionOptions.Add(new QuestionOption { 
                                        QuestionId = q.QuestionId, 
                                        OptionText = opt.OptionText.Trim(), 
                                        IsCorrect = opt.IsCorrect 
                                    });
                                }
                            }
                            
                            _db.ExamQuestions.Add(new ExamQuestion { 
                                ExamId = exam.ExamId, 
                                QuestionId = q.QuestionId, 
                                Points = qDto.Points 
                            });
                        }
                        await _db.SaveChangesAsync();
                    }

                    // Send notification to target employees
                    var targetUserIds = new List<int>();
                    if (exam.TargetDepartmentId.HasValue && exam.TargetDepartmentId.Value > 0)
                    {
                        targetUserIds = await _db.Users
                            .Where(u => u.DepartmentId == exam.TargetDepartmentId.Value && u.Status == "Active")
                            .Select(u => u.UserId)
                            .ToListAsync();
                    }
                    else if (exam.CourseId.HasValue && exam.CourseId.Value > 0)
                    {
                        targetUserIds = await _db.Enrollments
                            .Where(e => e.CourseId == exam.CourseId.Value && e.User != null && e.User.Status == "Active")
                            .Select(e => e.UserId.Value)
                            .ToListAsync();
                    }
                    else
                    {
                        int userDeptId = GetCurrentDeptId();
                        bool isTrainingCenter = IsTrainingCenter();
                        if (!isTrainingCenter && userDeptId > 0)
                        {
                            targetUserIds = await _db.Users
                                .Where(u => u.DepartmentId == userDeptId && u.Status == "Active")
                                .Select(u => u.UserId)
                                .ToListAsync();
                        }
                        else
                        {
                            targetUserIds = await _db.Users
                                .Where(u => u.Status == "Active")
                                .Select(u => u.UserId)
                                .ToListAsync();
                        }
                    }

                    string notifTitle = $"Bạn có lịch thi mới: '{exam.ExamTitle}'" + 
                                        (exam.StartDate.HasValue ? $" bắt đầu từ {exam.StartDate.Value.ToString("dd/MM/yyyy HH:mm")}" : "") +
                                        (exam.EndDate.HasValue ? $" đến {exam.EndDate.Value.ToString("dd/MM/yyyy HH:mm")}." : ".");
                    if (notifTitle.Length > 255) notifTitle = notifTitle.Substring(0, 252) + "...";

                    int nextNotifId = 1;
                    if (await _db.Notifications.AnyAsync())
                    {
                        nextNotifId = await _db.Notifications.MaxAsync(n => n.Id) + 1;
                    }

                    foreach (var uid in targetUserIds)
                    {
                        _db.Notifications.Add(new Notification
                        {
                            Id = nextNotifId++,
                            UserId = uid,
                            Title = notifTitle,
                            IsRead = false
                        });
                    }
                    await _db.SaveChangesAsync();

                    await transaction.CommitAsync();
                    return Ok(new { success = true, examId = exam.ExamId });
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
            return StatusCode(500, new { error = "Đã xảy ra lỗi hệ thống: " + ex.Message });
        }
    }

    // ============================================================
    // API: KHO TÀI LIỆU & BỘ XÂY DỰNG KÉO THẢ ĐỒNG BỘ TỪ IT
    // ============================================================
    private async Task EnsureCompatibilitySchemaAsync()
    {
        await _db.Database.ExecuteSqlRawAsync(DatabaseCompatibility.SchemaPatchSql);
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

    [HttpGet("/api/hr/courses/{courseId}/content")]
    public async Task<IActionResult> GetCourseContent(int courseId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var modules = await _db.CourseModules
            .Where(m => m.CourseId == courseId)
            .OrderBy(m => m.SortOrder)
            .Select(m => new {
                m.ModuleId, m.Title, m.SortOrder, m.Level,
                Lessons = m.Lessons.OrderBy(l => l.SortOrder)
                    .Select(l => new
                    {
                        l.LessonId,
                        l.Title,
                        l.ContentType,
                        l.VideoUrl,
                        l.ContentBody,
                        l.Level,
                        Attachments = l.LessonAttachments.Select(a => new { a.AttachmentId, a.FileName, a.FilePath }).ToList()
                    }).ToList()
            }).ToListAsync();
        
        var exams = await _db.Exams
            .Where(e => e.CourseId == courseId)
            .Select(e => new {
                e.ExamId, e.ExamTitle, e.DurationMinutes, e.PassScore, e.Level,
                e.MaxAttempts, e.StartDate, e.EndDate, e.TargetDepartmentId,
                QuestionsCount = _db.ExamQuestions.Count(q => q.ExamId == e.ExamId)
            }).ToListAsync();

        var documents = modules
            .SelectMany(m => m.Lessons.SelectMany(l => l.Attachments.Select(a => new
            {
                moduleId = m.ModuleId,
                moduleTitle = m.Title,
                lessonId = l.LessonId,
                lessonTitle = l.Title,
                attachmentId = a.AttachmentId,
                fileName = a.FileName,
                filePath = a.FilePath
            })))
            .ToList();

        return Json(new { modules, exams, documents });
    }

    [HttpGet("/api/hr/content-library")]
    public async Task<IActionResult> GetContentLibrary()
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var courses = await _db.Courses
            .AsNoTracking()
            .Where(c => c.Status != "Deleted")
            .OrderBy(c => c.Title)
            .Select(c => new
            {
                c.CourseId,
                c.Title,
                c.CourseCode,
                c.Level,
                c.IsForAllDepartments,
                c.TargetDepartmentId,
                c.TargetDepartmentIds
            })
            .ToListAsync();

        var modules = await _db.CourseModules
            .AsNoTracking()
            .Include(m => m.Course)
            .Include(m => m.Lessons)
            .Where(m => m.Course == null || m.Course.Status != "Deleted")
            .OrderBy(m => m.Course != null ? m.Course.Title : string.Empty)
            .ThenBy(m => m.SortOrder)
            .ThenBy(m => m.Title)
            .Select(m => new
            {
                m.ModuleId,
                m.Title,
                m.Level,
                m.SortOrder,
                m.CourseId,
                CourseTitle = m.Course != null ? m.Course.Title : null,
                CourseCode = m.Course != null ? m.Course.CourseCode : null,
                LessonsCount = m.Lessons.Count
            })
            .ToListAsync();

        var lessons = await _db.Lessons
            .AsNoTracking()
            .Include(l => l.Module)
                .ThenInclude(m => m!.Course)
            .Include(l => l.LessonAttachments)
            .Where(l => l.Module == null || l.Module.Course == null || l.Module.Course.Status != "Deleted")
            .OrderBy(l => l.Module != null && l.Module.Course != null ? l.Module.Course.Title : string.Empty)
            .ThenBy(l => l.Module != null ? l.Module.Title : string.Empty)
            .ThenBy(l => l.SortOrder)
            .ThenBy(l => l.Title)
            .Select(l => new
            {
                l.LessonId,
                l.Title,
                l.Level,
                l.ContentType,
                l.VideoUrl,
                l.ContentBody,
                l.ModuleId,
                ModuleTitle = l.Module != null ? l.Module.Title : null,
                CourseId = l.Module != null ? l.Module.CourseId : null,
                CourseTitle = l.Module != null && l.Module.Course != null ? l.Module.Course.Title : null,
                CourseCode = l.Module != null && l.Module.Course != null ? l.Module.Course.CourseCode : null,
                AttachmentsCount = l.LessonAttachments.Count,
                Attachments = l.LessonAttachments
                    .OrderBy(a => a.AttachmentId)
                    .Select(a => new { a.AttachmentId, a.FileName, a.FilePath })
                    .ToList()
            })
            .ToListAsync();

        var exams = await _db.Exams
            .AsNoTracking()
            .Include(e => e.Course)
            .Include(e => e.ExamQuestions)
            .Where(e => e.Course == null || e.Course.Status != "Deleted")
            .OrderBy(e => e.Course != null ? e.Course.Title : string.Empty)
            .ThenBy(e => e.ExamTitle)
            .Select(e => new
            {
                e.ExamId,
                e.ExamTitle,
                e.Level,
                e.DurationMinutes,
                e.PassScore,
                e.CourseId,
                e.MaxAttempts,
                e.StartDate,
                e.EndDate,
                e.TargetDepartmentId,
                CourseTitle = e.Course != null ? e.Course.Title : null,
                CourseCode = e.Course != null ? e.Course.CourseCode : null,
                QuestionsCount = e.ExamQuestions.Count
            })
            .ToListAsync();

        var questions = await _db.QuestionBanks
            .AsNoTracking()
            .Include(q => q.QuestionOptions)
            .OrderByDescending(q => q.QuestionId)
            .Select(q => new
            {
                q.QuestionId,
                q.QuestionText,
                q.Difficulty,
                q.QuestionType,
                q.CategoryId,
                Options = q.QuestionOptions.OrderBy(o => o.OptionId).Select(o => new
                {
                    o.OptionId,
                    o.OptionText,
                    o.IsCorrect
                }).ToList()
            })
            .ToListAsync();

        return Json(new { courses, modules, lessons, exams, questions });
    }

    [HttpPut("/api/hr/modules/{moduleId}")]
    public async Task<IActionResult> UpdateModule(int moduleId, [FromBody] ItCreateModuleDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var mod = await _db.CourseModules.FindAsync(moduleId);
        if (mod == null) return NotFound();
        if (!string.IsNullOrWhiteSpace(dto.Title) &&
            await _db.CourseModules.AnyAsync(m => m.ModuleId != moduleId && m.CourseId == mod.CourseId && m.Title != null && m.Title.ToLower() == dto.Title.Trim().ToLower()))
            return BadRequest(new { error = $"Chương {dto.Title.Trim()} đã tồn tại trong khóa học này." });
        if (!string.IsNullOrWhiteSpace(dto.Title)) mod.Title = dto.Title;
        if (dto.SortOrder.HasValue) mod.SortOrder = dto.SortOrder.Value;
        mod.Level = NormalizeLevel(dto.Level);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/hr/modules/{moduleId}")]
    public async Task<IActionResult> DeleteModule(int moduleId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var mod = await _db.CourseModules
            .Include(m => m.Lessons)
            .FirstOrDefaultAsync(m => m.ModuleId == moduleId);
        if (mod == null) return NotFound();

        foreach (var lesson in mod.Lessons)
        {
            lesson.ModuleId = null;
        }

        _db.CourseModules.Remove(mod);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/modules/{moduleId}/lessons")]
    [RequestFormLimits(MultipartBodyLengthLimit = 1024L * 1024L * 1024L)]
    [RequestSizeLimit(1024L * 1024L * 1024L)]
    public async Task<IActionResult> CreateLesson(int moduleId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();
        var dto = await ReadLessonRequestAsync();

        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { error = "Tên bài học là bắt buộc." });
        if (await _db.Lessons.AnyAsync(l => l.ModuleId == moduleId && l.Title != null && l.Title.ToLower() == dto.Title.Trim().ToLower()))
            return BadRequest(new { error = $"Bài học '{dto.Title.Trim()}' đã tồn tại trong chương này." });

        if (IsVideoRequest(dto) && (dto.VideoFile == null || dto.VideoFile.Length == 0) && string.IsNullOrWhiteSpace(dto.VideoUrl))
            return BadRequest(new { error = "Bài video cần chọn file video hoặc nhập link video." });
        if (IsTextRequest(dto) && string.IsNullOrWhiteSpace(dto.ContentBody))
            return BadRequest(new { error = "Bài văn bản cần có nội dung." });

        var lesson = new Lesson
        {
            ModuleId = moduleId,
            Title = dto.Title.Trim(),
            ContentType = string.IsNullOrWhiteSpace(dto.ContentType) ? "Document" : dto.ContentType,
            VideoUrl = string.IsNullOrWhiteSpace(dto.VideoUrl) ? null : dto.VideoUrl.Trim(),
            ContentBody = string.IsNullOrWhiteSpace(dto.ContentBody) ? null : dto.ContentBody,
            SortOrder = dto.SortOrder ?? 0,
            Level = NormalizeLevel(dto.Level)
        };
        _db.Lessons.Add(lesson);
        await _db.SaveChangesAsync();
        await ApplyLessonAssetsAsync(lesson, dto, isUpdate: false);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, id = lesson.LessonId, videoUrl = lesson.VideoUrl, contentType = lesson.ContentType });
    }

    [HttpPut("/api/hr/lessons/{lessonId}")]
    [RequestFormLimits(MultipartBodyLengthLimit = 1024L * 1024L * 1024L)]
    [RequestSizeLimit(1024L * 1024L * 1024L)]
    public async Task<IActionResult> UpdateLesson(int lessonId)
    {
        try
        {
            var auth = RequireManager();
            if (auth != null) return auth;

            await EnsureCompatibilitySchemaAsync();
            var dto = await ReadLessonRequestAsync();

            var lesson = await _db.Lessons.FindAsync(lessonId);
            if (lesson == null) return NotFound();
            if (!string.IsNullOrWhiteSpace(dto.Title) &&
                await _db.Lessons.AnyAsync(l => l.LessonId != lessonId && l.ModuleId == lesson.ModuleId && l.Title != null && l.Title.ToLower() == dto.Title.Trim().ToLower()))
                return BadRequest(new { error = $"Bài học {dto.Title.Trim()} đã tồn tại trong chương này." });

            bool isClearingVideo = dto.HasVideoUrlField && string.IsNullOrWhiteSpace(dto.VideoUrl) && (dto.VideoFile == null || dto.VideoFile.Length == 0);

            if (IsVideoRequest(dto) && !isClearingVideo && string.IsNullOrWhiteSpace(lesson.VideoUrl) && (dto.VideoFile == null || dto.VideoFile.Length == 0) && string.IsNullOrWhiteSpace(dto.VideoUrl))
                return BadRequest(new { error = "Bài video cần chọn file video hoặc nhập link video." });
            if (IsTextRequest(dto) && string.IsNullOrWhiteSpace(dto.ContentBody) && string.IsNullOrWhiteSpace(lesson.ContentBody))
                return BadRequest(new { error = "Bài văn bản cần có nội dung." });

            if (!string.IsNullOrWhiteSpace(dto.Title)) lesson.Title = dto.Title.Trim();
            if (dto.SortOrder.HasValue) lesson.SortOrder = dto.SortOrder.Value;
            lesson.Level = NormalizeLevel(dto.Level);
            await ApplyLessonAssetsAsync(lesson, dto, isUpdate: true);
            if (!string.IsNullOrWhiteSpace(dto.ContentType) && string.IsNullOrWhiteSpace(lesson.VideoUrl) && string.IsNullOrWhiteSpace(lesson.ContentBody))
                lesson.ContentType = dto.ContentType;
            await _db.SaveChangesAsync();
            return Ok(new { success = true, videoUrl = lesson.VideoUrl, contentType = lesson.ContentType });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi cập nhật bài học: " + ex.Message });
        }
    }

    [HttpDelete("/api/hr/lessons/{id}")]
    public async Task<IActionResult> DeleteLesson(int id)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        try {
            var lesson = await _db.Lessons
                .Include(l => l.LessonAttachments)
                .FirstOrDefaultAsync(l => l.LessonId == id);
            
            if (lesson != null)
            {
                // Xóa file video trên đĩa
                if (!string.IsNullOrEmpty(lesson.VideoUrl))
                {
                    DeleteUploadIfOwned(lesson.VideoUrl);
                }

                // Xóa các file đính kèm trên đĩa trước khi xóa bản ghi DB
                if (lesson.LessonAttachments != null && lesson.LessonAttachments.Any())
                {
                    foreach (var att in lesson.LessonAttachments)
                    {
                        if (!string.IsNullOrEmpty(att.FilePath))
                        {
                            DeleteUploadIfOwned(att.FilePath);
                        }
                    }
                    _db.LessonAttachments.RemoveRange(lesson.LessonAttachments);
                }

                var logs = await _db.UserLessonLogs.Where(l => l.LessonId == id).ToListAsync();
                if (logs.Any()) _db.UserLessonLogs.RemoveRange(logs);

                _db.Lessons.Remove(lesson);
                await _db.SaveChangesAsync();
            }
            return Ok(new { success = true });
        } catch (Exception ex) {
            return StatusCode(500, new { error = "Lỗi khi xóa dữ liệu liên quan: " + ex.Message });
        }
    }

    [HttpPut("/api/hr/exams/{examId}")]
    public async Task<IActionResult> UpdateExam(int examId, [FromBody] ItCreateExamDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var exam = await _db.Exams.FindAsync(examId);
        if (exam == null) return NotFound();

        if (dto.PassScore < 0)
            return BadRequest(new { error = "Điểm đỗ của quiz không được phép âm." });

        if (dto.MaxAttempts.HasValue && dto.MaxAttempts.Value < 0)
            return BadRequest(new { error = "Số lần làm bài tối đa không được phép âm." });

        if (dto.DurationMinutes < 0)
            return BadRequest(new { error = "Thời gian làm bài không được phép âm." });

        var vnNow = DateTime.UtcNow.AddHours(7);
        if (dto.StartDate.HasValue)
        {
            if (dto.StartDate.Value < vnNow.AddMinutes(-5))
            {
                return BadRequest(new { error = "Ngày bắt đầu không được ở trong quá khứ." });
            }
        }

        if (dto.EndDate.HasValue)
        {
            if (dto.EndDate.Value < vnNow.AddMinutes(-5))
            {
                return BadRequest(new { error = "Ngày kết thúc không được ở trong quá khứ." });
            }
        }

        if (dto.StartDate.HasValue && dto.EndDate.HasValue && dto.EndDate.Value < dto.StartDate.Value)
        {
            return BadRequest(new { error = "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." });
        }
        if (!string.IsNullOrWhiteSpace(dto.ExamTitle) &&
            await _db.Exams.AnyAsync(e => e.ExamId != examId && e.CourseId == exam.CourseId && e.ExamTitle != null && e.ExamTitle.ToLower() == dto.ExamTitle.Trim().ToLower()))
            return BadRequest(new { error = $"Quiz {dto.ExamTitle.Trim()} đã tồn tại trong khóa học này." });

        if (!string.IsNullOrWhiteSpace(dto.ExamTitle)) exam.ExamTitle = dto.ExamTitle;
        exam.DurationMinutes = dto.DurationMinutes;
        exam.PassScore = dto.PassScore;
        exam.Level = NormalizeLevel(dto.Level);
        exam.MaxAttempts = dto.MaxAttempts;
        exam.StartDate = dto.StartDate;
        exam.EndDate = dto.EndDate;
        exam.TargetDepartmentId = dto.TargetDepartmentId;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("/api/hr/exams/{examId}")]
    public async Task<IActionResult> DeleteExam(int examId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var exam = await _db.Exams
            .Include(e => e.ExamQuestions)
            .Include(e => e.UserExams)
            .FirstOrDefaultAsync(e => e.ExamId == examId);

        if (exam == null) return NotFound();

        try
        {
            // 1. Clear related Student data first
            var userExamIds = exam.UserExams.Select(ue => ue.UserExamId).ToList();
            if (userExamIds.Any())
            {
                var answers = await _db.UserAnswers.Where(a => userExamIds.Contains(a.UserExamId)).ToListAsync();
                _db.UserAnswers.RemoveRange(answers);

                var sessions = await _db.QuizSessionStates.Where(s => userExamIds.Contains(s.UserExamId)).ToListAsync();
                _db.QuizSessionStates.RemoveRange(sessions);
            }

            // 2. Clear Exam links and results
            _db.ExamQuestions.RemoveRange(exam.ExamQuestions);
            _db.UserExams.RemoveRange(exam.UserExams);

            // 3. Delete the exam object
            _db.Exams.Remove(exam);

            await _db.SaveChangesAsync();
            return Ok(new { success = true });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi khi xóa dữ liệu liên quan: " + ex.Message });
        }
    }

    [HttpPost("/api/hr/exams/{examId}/link-to-course/{courseId}")]
    public async Task<IActionResult> LinkExamToCourse(int examId, int courseId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var exam = await _db.Exams.FindAsync(examId);
        if (exam == null) return NotFound("Không tìm thấy bài thi");

        if (exam.CourseId == courseId && courseId > 0)
        {
            return Ok(new { success = true, info = "Quiz này đã có sẵn trong khóa học này." });
        }

        exam.CourseId = courseId > 0 ? courseId : null;
        await _db.SaveChangesAsync();
        return Ok(new { success = true, title = exam.ExamTitle });
    }

    [HttpPost("/api/hr/modules/{moduleId}/link-to-course/{courseId}")]
    public async Task<IActionResult> LinkModuleToCourse(int moduleId, int courseId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var mod = await _db.CourseModules.FindAsync(moduleId);
        if (mod == null) return NotFound("Không tìm thấy chương");

        mod.CourseId = courseId;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/lessons/{lessonId}/link-to-module/{moduleId}")]
    public async Task<IActionResult> LinkLessonToModule(int lessonId, int moduleId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var lesson = await _db.Lessons.FindAsync(lessonId);
        if (lesson == null) return NotFound("Không tìm thấy bài giảng");

        lesson.ModuleId = moduleId;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/lessons/{id}/unlink")]
    [HttpPost("/api/hr/lessons/{id}/unlink-from-module")]
    public async Task<IActionResult> UnlinkLesson(int id)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var lesson = await _db.Lessons.FindAsync(id);
        if (lesson == null) return NotFound();
        lesson.ModuleId = null;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/modules/{id}/unlink")]
    [HttpPost("/api/hr/modules/{id}/unlink-from-course/{courseId}")]
    public async Task<IActionResult> UnlinkModule(int id)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var mod = await _db.CourseModules.FindAsync(id);
        if (mod == null) return NotFound();
        mod.CourseId = null;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/exams/{examId}/unlink-from-course/{courseId}")]
    public async Task<IActionResult> UnlinkExamFromCourse(int examId, int courseId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var exam = await _db.Exams.FindAsync(examId);
        if (exam == null) return NotFound(new { error = "Không tìm thấy bài thi." });

        exam.CourseId = null;
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/lessons/{lessonId}/attachments/upload")]
    public async Task<IActionResult> UploadLessonAttachment(int lessonId, IFormFile? file)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        if (file == null || file.Length == 0)
            return BadRequest(new { error = "Bạn chưa chọn file tài liệu." });

        var lesson = await _db.Lessons.FindAsync(lessonId);
        if (lesson == null) return NotFound(new { error = "Không tìm thấy bài học." });

        var uploadsRoot = Path.Combine(_env.WebRootPath, "uploads", "lessons", lessonId.ToString());
        Directory.CreateDirectory(uploadsRoot);

        var safeFileName = $"{DateTime.Now:yyyyMMddHHmmss}_{Path.GetFileName(file.FileName)}";
        var fullPath = Path.Combine(uploadsRoot, safeFileName);

        await using (var stream = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(stream);
        }

        var attachment = new LessonAttachment
        {
            LessonId = lessonId,
            FileName = file.FileName,
            FilePath = $"/uploads/lessons/{lessonId}/{safeFileName}"
        };

        _db.LessonAttachments.Add(attachment);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, attachmentId = attachment.AttachmentId, fileName = attachment.FileName, filePath = attachment.FilePath });
    }

    [HttpPost("/api/hr/lessons/{lessonId}/attachments/link")]
    public async Task<IActionResult> CreateLessonAttachmentLink(int lessonId, [FromBody] LessonAttachmentLinkDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        if (string.IsNullOrWhiteSpace(dto.Url))
            return BadRequest(new { error = "Link tài liệu không được để trống." });

        var lesson = await _db.Lessons.FindAsync(lessonId);
        if (lesson == null) return NotFound(new { error = "Không tìm thấy bài học." });

        var attachment = new LessonAttachment
        {
            LessonId = lessonId,
            FileName = string.IsNullOrWhiteSpace(dto.FileName) ? dto.Url.Trim() : dto.FileName.Trim(),
            FilePath = dto.Url.Trim()
        };

        _db.LessonAttachments.Add(attachment);
        await _db.SaveChangesAsync();
        return Ok(new { success = true, attachmentId = attachment.AttachmentId });
    }

    [HttpDelete("/api/hr/attachments/{id}")]
    public async Task<IActionResult> DeleteLessonAttachment(int id)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        await EnsureCompatibilitySchemaAsync();

        var attachment = await _db.LessonAttachments.FindAsync(id);
        if (attachment == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(attachment.FilePath) && attachment.FilePath.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            var physicalPath = Path.Combine(_env.WebRootPath, attachment.FilePath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
            if (System.IO.File.Exists(physicalPath))
                System.IO.File.Delete(physicalPath);
        }

        _db.LessonAttachments.Remove(attachment);
        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/exams/{examId}/questions/batch")]
    public async Task<IActionResult> SaveExamQuestionsBatch(int examId, [FromBody] List<ItCreateQuestionDto>? questions)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        if (questions == null || questions.Count == 0)
            return BadRequest(new { error = "Danh sách câu hỏi trống." });

        try
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<IActionResult>(async () =>
            {
                using var transaction = await _db.Database.BeginTransactionAsync();
                try
                {
                    if (!await _db.Exams.AnyAsync(e => e.ExamId == examId))
                        return NotFound(new { error = "Không tìm thấy bài kiểm tra." });

                    var oldExamQuestions = await _db.ExamQuestions.Where(eq => eq.ExamId == examId).ToListAsync();
                    if (oldExamQuestions.Count > 0)
                    {
                        _db.ExamQuestions.RemoveRange(oldExamQuestions);
                        await _db.SaveChangesAsync();
                    }

                    foreach (var dto in questions.Where(q => !string.IsNullOrWhiteSpace(q.QuestionText)))
                    {
                        var question = new QuestionBank
                        {
                            QuestionText = dto.QuestionText.Trim(),
                            QuestionType = dto.QuestionType ?? "MultipleChoice",
                            Difficulty = "Medium"
                        };
                        _db.QuestionBanks.Add(question);
                        await _db.SaveChangesAsync();

                        if (dto.Options != null)
                        {
                            foreach (var opt in dto.Options.Where(o => !string.IsNullOrWhiteSpace(o.OptionText)))
                            {
                                _db.QuestionOptions.Add(new QuestionOption
                                {
                                    QuestionId = question.QuestionId,
                                    OptionText = opt.OptionText.Trim(),
                                    IsCorrect = opt.IsCorrect
                                });
                            }
                        }

                        _db.ExamQuestions.Add(new ExamQuestion
                        {
                            ExamId = examId,
                            QuestionId = question.QuestionId,
                            Points = dto.Points
                        });
                        await _db.SaveChangesAsync();
                    }

                    await transaction.CommitAsync();
                    return Ok(new { success = true });
                }
                catch (Exception)
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Lỗi lưu bộ câu hỏi: " + ex.Message });
        }
    }

    [HttpDelete("/api/hr/exams/{examId}/questions/{questionId}")]
    public async Task<IActionResult> DeleteExamQuestion(int examId, int questionId)
    {
        var auth = RequireManager();
        if (auth != null) return auth;

        var eq = await _db.ExamQuestions.FirstOrDefaultAsync(x => x.ExamId == examId && x.QuestionId == questionId);
        if (eq != null) {
            _db.ExamQuestions.Remove(eq);
            await _db.SaveChangesAsync();
        }
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/exams/generate")]
    public async Task<IActionResult> GenerateExam([FromBody] PromptDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;
        if (string.IsNullOrWhiteSpace(dto.Prompt)) return BadRequest("Prompt required");

        try
        {
            var quizData = await _aiService.GenerateQuizAsync(dto.Prompt);
            return Ok(quizData);
        }
        catch (Exception ex)
        {
            return StatusCode(500, ex.Message);
        }
    }

    [HttpPost("/api/hr/exams/generate-from-file")]
    public async Task<IActionResult> GenerateExamFromFile([FromBody] PromptFileDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;
        if (string.IsNullOrWhiteSpace(dto.Base64Data)) return BadRequest("File data required");

        try
        {
            var quizData = await _aiService.GenerateQuizFromDocumentAsync(dto.Base64Data, dto.MimeType);
            return Ok(quizData);
        }
        catch (Exception ex)
        {
            return StatusCode(500, ex.Message);
        }
    }

    [HttpPost("/api/hr/exams/generate-from-lesson")]
    public async Task<IActionResult> GenerateExamFromLesson([FromBody] GenerateFromLessonDto dto)
    {
        var auth = RequireManager();
        if (auth != null) return auth;
        if (dto.LessonId <= 0) return BadRequest("LessonId required");

        try
        {
            var lesson = await _db.Lessons.FindAsync(dto.LessonId);
            if (lesson == null) return NotFound("Lesson not found");

            var quizData = await _aiService.GenerateQuizFromLessonsAsync(lesson.Title ?? "Bài học", lesson.ContentBody ?? "");
            return Ok(quizData);
        }
        catch (Exception ex)
        {
            return StatusCode(500, ex.Message);
        }
    }
}
