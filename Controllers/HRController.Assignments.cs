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


    // API: Danh sách phân công đào tạo
    [HttpGet("/api/hr/assignments")]
    public async Task<IActionResult> GetAssignments(string? search, string? priority, int page = 1, int pageSize = 15)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        int deptId = GetCurrentDeptId();
        var query = _db.TrainingAssignments
            .Include(ta => ta.User)
                .ThenInclude(u => u!.Department)
            .Include(ta => ta.Course)
            .Include(ta => ta.AssignedByNavigation)
            .AsQueryable();

        if (deptId > 0)
            query = query.Where(ta => ta.User != null && ta.User.DepartmentId == deptId);

        if (!string.IsNullOrEmpty(search))
            query = query.Where(ta => (ta.User != null && ta.User.FullName!.Contains(search))
                                   || (ta.Course != null && ta.Course.Title!.Contains(search)));

        if (!string.IsNullOrEmpty(priority) && priority != "all")
            query = query.Where(ta => ta.Priority == priority);

        var total = await query.CountAsync();
        var assignments = await query
            .OrderByDescending(ta => ta.AssignedDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(ta => new
            {
                assignmentId = ta.AssignmentId,
                employeeName = ta.User != null ? ta.User.FullName : "N/A",
                department = ta.User != null && ta.User.Department != null ? ta.User.Department.DepartmentName : "N/A",
                courseName = ta.Course != null ? ta.Course.Title : "N/A",
                assignedBy = ta.AssignedByNavigation != null ? ta.AssignedByNavigation.FullName : "N/A",
                assignedDate = ta.AssignedDate,
                dueDate = ta.DueDate,
                priority = ta.Priority
            })
            .ToListAsync();

        return Json(new { total, page, assignments });
    }

    // API: Tạo phân công đào tạo mới
    [HttpPost("/api/hr/assignments")]
    public async Task<IActionResult> CreateAssignment([FromBody] CreateAssignmentDto dto)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        if (dto.DueDate.HasValue)
        {
            var today = DateTime.Today;
            if (dto.DueDate.Value.Date < today)
            {
                return BadRequest(new { error = "Hạn chót hoàn thành không được ở quá khứ (phải từ ngày " + today.ToString("dd/MM/yyyy") + " trở đi)." });
            }
        }

        var existing = await _db.TrainingAssignments.AnyAsync(ta => ta.UserId == dto.UserId && ta.CourseId == dto.CourseId);
        if (existing)
        {
            return BadRequest(new { error = "Khóa học này đã được giao cho nhân viên từ trước." });
        }

        if (dto.UserId == GetCurrentUserId())
        {
            return BadRequest(new { error = "Trưởng phòng không được phép tự phân công khóa học cho chính mình." });
        }

        var assignment = new TrainingAssignment
        {
            UserId = dto.UserId,
            CourseId = dto.CourseId,
            AssignedBy = GetCurrentUserId(),
            AssignedDate = DateTime.Now,
            DueDate = dto.DueDate,
            Priority = dto.Priority ?? "Normal"
        };

        _db.TrainingAssignments.Add(assignment);

        // Tự động tạo Enrollment nếu chưa có
        var existingEnrollment = await _db.Enrollments
            .FirstOrDefaultAsync(e => e.UserId == dto.UserId && e.CourseId == dto.CourseId);

        if (existingEnrollment == null)
        {
            _db.Enrollments.Add(new Enrollment
            {
                UserId = dto.UserId,
                CourseId = dto.CourseId,
                EnrollDate = DateTime.Now,
                ProgressPercent = 0,
                Status = "NotStarted"
            });
        }

        await _db.SaveChangesAsync();

        // Gửi email thông báo đã được giao khóa học
        var user = await _db.Users.FindAsync(dto.UserId);
        var course = await _db.Courses.FindAsync(dto.CourseId);
        if (user != null && course != null && !string.IsNullOrWhiteSpace(user.Email))
        {   
            string emailSubject = $"[Xôi Ngô Education] Bạn vừa được giao khóa học mới: {course.Title}";
            string emailBody = $@"
                <html>
                <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                    <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                        <h2 style='color: #1a73e8; margin-top: 0; font-size: 20px; font-weight: 600; margin-bottom: 20px;'>Khóa học mới được giao</h2>
                        <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{user.FullName}</strong>,</p>
                        <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Bạn vừa được giao khóa học mới trên hệ thống.</p>
                        <table style='width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;'>
                            <tr style='border-bottom: 1px solid #f1f3f4;'>
                                <td style='padding: 12px 0; font-weight: 600; color: #202124; width: 150px;'>Khóa học:</td>
                                <td style='padding: 12px 0; color: #3c4043;'>{course.Title}</td>
                            </tr>
                            <tr style='border-bottom: 1px solid #f1f3f4;'>
                                <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Độ ưu tiên:</td>
                                <td style='padding: 12px 0; color: #3c4043;'>{dto.Priority ?? "Normal"}</td>
                            </tr>
                            <tr style='border-bottom: 1px solid #f1f3f4;'>
                                <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Hạn hoàn thành:</td>
                                <td style='padding: 12px 0; color: #d93025; font-weight: 600;'>{(dto.DueDate.HasValue ? dto.DueDate.Value.ToString("dd/MM/yyyy HH:mm") : "Không giới hạn")}</td>
                            </tr>
                        </table>
                        <p style='font-size: 15px; color: #333333; margin-bottom: 30px;'>Vui lòng đăng nhập hệ thống để hoàn thành khóa học đúng hạn.</p>
                        <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-bottom: 20px;' />
                        <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                    </div>
                </body>
                </html>";
            _ = Task.Run(async () =>
            {
                try
                {
                    await _emailService.SendEmailAsync(user.Email, emailSubject, emailBody);

                    // Gửi email cảnh báo cận hạn ngay lập tức nếu hạn hoàn thành dưới 3 ngày!
                    var now = DateTime.Now;
                    if (dto.DueDate.HasValue && dto.DueDate.Value <= now.AddDays(3))
                    {
                        string todayStr = now.ToString("yyyy-MM-dd");
                        string courseNotifTitle = $"[CẢNH BÁO HẠN CHÓT] Khóa học {course.CourseId} nhắc nhở ngày {todayStr}";

                        using var scope = _serviceProvider.CreateScope();
                        var scopedDb = scope.ServiceProvider.GetRequiredService<CorporateLmsProContext>();
                        var scopedEmail = scope.ServiceProvider.GetRequiredService<KhoaHoc.Services.IEmailService>();

                        var alreadyNotified = await scopedDb.Notifications
                            .AnyAsync(n => n.UserId == user.UserId && n.Title == courseNotifTitle);

                        if (!alreadyNotified)
                        {
                            string warningSubject = $"[Xôi Ngô Education] Cảnh báo: Bạn có công việc/bài thi sắp hết hạn";
                            string warningBody = $@"
                                <html>
                                <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                                    <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                                        <h2 style='color: #d32f2f; border-bottom: 2px solid #d32f2f; padding-bottom: 8px; margin-top: 0; font-size: 20px; font-weight: 600;'>Nhắc Nhở Hạn Hoàn Thành</h2>
                                        <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{user.FullName}</strong>,</p>
                                        <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Hệ thống ghi nhận bạn có khóa học sắp đến hạn hoàn thành cần lưu ý:</p>
                                        <h3 style='color: #1a73e8; margin-top: 20px; font-size: 16px; font-weight: 600;'>📚 Khóa học sắp hết hạn</h3>
                                        <table style='width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 14px; border: 1px solid #e0e0e0;'>
                                            <thead>
                                                <tr style='background-color: #f5f5f5; border-bottom: 1px solid #e0e0e0;'>
                                                    <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124;'>Tên khóa học</th>
                                                    <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124; width: 150px;'>Hạn hoàn thành</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                <tr style='border-bottom: 1px solid #f1f3f4;'>
                                                    <td style='padding: 12px; color: #3c4043;'>{course.Title}</td>
                                                    <td style='padding: 12px; color: #d93025; font-weight: 600;'>{dto.DueDate.Value:dd/MM/yyyy HH:mm}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                        <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-top: 30px; margin-bottom: 20px;' />
                                        <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                                    </div>
                                </body>
                                </html>";
                            
                            await scopedEmail.SendEmailAsync(user.Email, warningSubject, warningBody);

                            var maxNotifId = await scopedDb.Notifications.AnyAsync() ? await scopedDb.Notifications.MaxAsync(n => n.Id) : 0;
                            scopedDb.Notifications.Add(new Notification
                            {
                                Id = maxNotifId + 1,
                                UserId = user.UserId,
                                Title = courseNotifTitle,
                                IsRead = false
                            });
                            await scopedDb.SaveChangesAsync();
                        }
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Error sending assignment/warning email: " + ex.Message);
                }
            });
        }

        return Ok(new { success = true, assignmentId = assignment.AssignmentId });
    }

    // NEW: Hủy giao khóa học
    [HttpDelete("/api/hr/assignments/{id}")]
    public async Task<IActionResult> DeleteAssignment(int id)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var assignment = await _db.TrainingAssignments.FindAsync(id);
        if (assignment == null) return NotFound("Phân công không tồn tại.");

        var user = await _db.Users.FindAsync(assignment.UserId);
        int myDeptId = GetCurrentDeptId();
        if (!IsTrainingCenter() && myDeptId > 0 && user != null && user.DepartmentId != myDeptId)
        {
            return Forbid();
        }

        var allRelated = await _db.TrainingAssignments
            .Where(ta => ta.UserId == assignment.UserId && ta.CourseId == assignment.CourseId)
            .ToListAsync();
        _db.TrainingAssignments.RemoveRange(allRelated);
        await _db.SaveChangesAsync();

        return Ok(new { success = true });
    }

    // NEW: Gia hạn khóa học
    [HttpPost("/api/hr/assignments/{id}/extend")]
    public async Task<IActionResult> ExtendAssignment(int id, [FromBody] ExtendAssignmentDto dto)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        if (dto.NewDueDate.HasValue)
        {
            var today = DateTime.Today;
            if (dto.NewDueDate.Value.Date < today)
            { 
                return BadRequest(new { error = "Hạn chót gia hạn không được ở quá khứ (phải từ ngày " + today.ToString("dd/MM/yyyy") + " trở đi)." });
            }
        }

        var assignment = await _db.TrainingAssignments.FindAsync(id);
        if (assignment == null) return NotFound("Phân công không tồn tại.");

        var user = await _db.Users.FindAsync(assignment.UserId);
        int myDeptId = GetCurrentDeptId();
        if (!IsTrainingCenter() && myDeptId > 0 && user != null && user.DepartmentId != myDeptId)
        {
            return Forbid();
        }

        var allRelated = await _db.TrainingAssignments
            .Where(ta => ta.UserId == assignment.UserId && ta.CourseId == assignment.CourseId)
            .ToListAsync();
        foreach (var ta in allRelated)
        {
            ta.DueDate = dto.NewDueDate;
        }
        await _db.SaveChangesAsync();

        // Gửi thông báo cho học viên biết họ đã được gia hạn
        var course = await _db.Courses.FindAsync(assignment.CourseId);
        var notifTitle = $"Bạn đã được gia hạn khóa học '{course?.Title}' đến ngày {(dto.NewDueDate.HasValue ? dto.NewDueDate.Value.ToString("dd/MM/yyyy HH:mm") : "Không giới hạn")}.";
        if (notifTitle.Length > 255)
        {
            notifTitle = notifTitle.Substring(0, 252) + "...";
        }
        int nextNotifId = 1;
        if (await _db.Notifications.AnyAsync())
        {
            nextNotifId = await _db.Notifications.MaxAsync(n => n.Id) + 1;
        }

        var notification = new Notification
        {
            Id = nextNotifId,
            UserId = assignment.UserId,
            Title = notifTitle,
            IsRead = false
        };
        _db.Notifications.Add(notification);
        await _db.SaveChangesAsync();

        // Gửi email thông báo gia hạn hạn chót
        var userObj = await _db.Users.FindAsync(assignment.UserId);
        var courseObj = await _db.Courses.FindAsync(assignment.CourseId);
        if (userObj != null && courseObj != null && !string.IsNullOrWhiteSpace(userObj.Email))
        {   
            string emailSubject = $"[Xôi Ngô Education] Cập nhật hạn hoàn thành mới cho khóa học: {courseObj.Title}";
            string emailBody = $@"
                <html>
                <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                    <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                        <h2 style='color: #1a73e8; margin-top: 0; font-size: 20px; font-weight: 600; margin-bottom: 20px;'>Cập nhật hạn hoàn thành khóa học</h2>
                        <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{userObj.FullName}</strong>,</p>
                        <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Hạn hoàn thành khóa học bắt buộc của bạn vừa được thay đổi bởi Quản lý.</p>
                        <table style='width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;'>
                            <tr style='border-bottom: 1px solid #f1f3f4;'>
                                <td style='padding: 12px 0; font-weight: 600; color: #202124; width: 150px;'>Khóa học:</td>
                                <td style='padding: 12px 0; color: #3c4043;'>{courseObj.Title}</td>
                            </tr>
                            <tr style='border-bottom: 1px solid #f1f3f4;'>
                                <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Hạn hoàn thành mới:</td>
                                <td style='padding: 12px 0; color: #d93025; font-weight: 600;'>{(dto.NewDueDate.HasValue ? dto.NewDueDate.Value.ToString("dd/MM/yyyy HH:mm") : "Không giới hạn")}</td>
                            </tr>
                        </table>
                        <p style='font-size: 15px; color: #333333; margin-bottom: 30px;'>Vui lòng đăng nhập hệ thống để hoàn thành khóa học đúng hạn.</p>
                        <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-bottom: 20px;' />
                        <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                    </div>
                </body>
                </html>";
            _ = Task.Run(async () =>
            {
                try
                {
                    await _emailService.SendEmailAsync(userObj.Email, emailSubject, emailBody);

                    // Gửi email cảnh báo cận hạn ngay lập tức nếu hạn gia hạn mới dưới 3 ngày!
                    var now = DateTime.Now;
                    if (dto.NewDueDate.HasValue && dto.NewDueDate.Value <= now.AddDays(3))
                    {
                        string todayStr = now.ToString("yyyy-MM-dd");
                        string courseNotifTitle = $"[CẢNH BÁO HẠN CHÓT] Khóa học {courseObj.CourseId} nhắc nhở ngày {todayStr}";

                        using var scope = _serviceProvider.CreateScope();
                        var scopedDb = scope.ServiceProvider.GetRequiredService<CorporateLmsProContext>();
                        var scopedEmail = scope.ServiceProvider.GetRequiredService<KhoaHoc.Services.IEmailService>();

                        var alreadyNotified = await scopedDb.Notifications
                            .AnyAsync(n => n.UserId == userObj.UserId && n.Title == courseNotifTitle);

                        if (!alreadyNotified)
                        {
                            string warningSubject = $"[Xôi Ngô Education] Cảnh báo: Bạn có công việc/bài thi sắp hết hạn";
                            string warningBody = $@"
                                <html>
                                <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                                    <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                                        <h2 style='color: #d32f2f; border-bottom: 2px solid #d32f2f; padding-bottom: 8px; margin-top: 0; font-size: 20px; font-weight: 600;'>Nhắc Nhở Hạn Hoàn Thành</h2>
                                        <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{userObj.FullName}</strong>,</p>
                                        <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Hệ thống ghi nhận bạn có khóa học sắp đến hạn hoàn thành cần lưu ý:</p>
                                        <h3 style='color: #1a73e8; margin-top: 20px; font-size: 16px; font-weight: 600;'>📚 Khóa học sắp hết hạn</h3>
                                        <table style='width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 14px; border: 1px solid #e0e0e0;'>
                                            <thead>
                                                <tr style='background-color: #f5f5f5; border-bottom: 1px solid #e0e0e0;'>
                                                    <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124;'>Tên khóa học</th>
                                                    <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124; width: 150px;'>Hạn hoàn thành</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                <tr style='border-bottom: 1px solid #f1f3f4;'>
                                                    <td style='padding: 12px; color: #3c4043;'>{courseObj.Title}</td>
                                                    <td style='padding: 12px; color: #d93025; font-weight: 600;'>{dto.NewDueDate.Value:dd/MM/yyyy HH:mm}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                        <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-top: 30px; margin-bottom: 20px;' />
                                        <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                                    </div>
                                </body>
                                </html>";
                            
                            await scopedEmail.SendEmailAsync(userObj.Email, warningSubject, warningBody);

                            var maxNotifId = await scopedDb.Notifications.AnyAsync() ? await scopedDb.Notifications.MaxAsync(n => n.Id) : 0;
                            scopedDb.Notifications.Add(new Notification
                            {
                                Id = maxNotifId + 1,
                                UserId = userObj.UserId,
                                Title = courseNotifTitle,
                                IsRead = false
                            });
                            await scopedDb.SaveChangesAsync();
                        }
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Error sending extension/warning email: " + ex.Message);
                }
            });
        }

        return Ok(new { success = true });
    }

    // NEW: Giao khóa học cho toàn bộ nhân viên trong phòng
    [HttpPost("/api/hr/assign-dept")]
    public async Task<IActionResult> AssignToDept([FromBody] AssignDeptDto dto)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        if (dto.DueDate.HasValue)
        {
            var today = DateTime.Today;
            if (dto.DueDate.Value.Date < today)
            {
                return BadRequest(new { error = "Hạn chót hoàn thành không được ở quá khứ (phải từ ngày " + today.ToString("dd/MM/yyyy") + " trở đi)." });
            }
        }

        int userDeptId = GetCurrentDeptId();
        var currentDept = await _db.Departments.FindAsync(userDeptId);
        bool isTrainingCenter = currentDept?.DepartmentName == "Trung tâm Đào tạo Nội bộ";

        int targetDeptId = (isTrainingCenter && dto.DepartmentId > 0) ? dto.DepartmentId : userDeptId;
        int currentUserId = GetCurrentUserId();

        var users = await _db.Users
            .Where(u => u.DepartmentId == targetDeptId && u.Status == "Active" && u.UserId != currentUserId)
            .ToListAsync();

        var courseObj = await _db.Courses.FindAsync(dto.CourseId);
        foreach (var user in users)
        {
            var existing = await _db.TrainingAssignments
                .AnyAsync(ta => ta.UserId == user.UserId && ta.CourseId == dto.CourseId);
            
            if (!existing)
            {
                _db.TrainingAssignments.Add(new TrainingAssignment
                {
                    UserId = user.UserId,
                    CourseId = dto.CourseId,
                    AssignedBy = GetCurrentUserId(),
                    AssignedDate = DateTime.Now,
                    DueDate = dto.DueDate,
                    Priority = "High"
                });

                if (!await _db.Enrollments.AnyAsync(e => e.UserId == user.UserId && e.CourseId == dto.CourseId))
                {
                    _db.Enrollments.Add(new Enrollment { UserId = user.UserId, CourseId = dto.CourseId, EnrollDate = DateTime.Now, ProgressPercent = 0, Status = "NotStarted" });
                }

                if (courseObj != null && !string.IsNullOrWhiteSpace(user.Email))
                {   
                    string emailSubject = $"[Xôi Ngô Education] Bạn vừa được giao khóa học mới: {courseObj.Title}";
                    string emailBody = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                            <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                                <h2 style='color: #1a73e8; margin-top: 0; font-size: 20px; font-weight: 600; margin-bottom: 20px;'>Khóa học mới được giao</h2>
                                <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{user.FullName}</strong>,</p>
                                <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Bạn vừa được giao khóa học mới trên hệ thống.</p>
                                <table style='width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;'>
                                    <tr style='border-bottom: 1px solid #f1f3f4;'>
                                        <td style='padding: 12px 0; font-weight: 600; color: #202124; width: 150px;'>Khóa học:</td>
                                        <td style='padding: 12px 0; color: #3c4043;'>{courseObj.Title}</td>
                                    </tr>
                                    <tr style='border-bottom: 1px solid #f1f3f4;'>
                                        <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Độ ưu tiên:</td>
                                        <td style='padding: 12px 0; color: #3c4043;'>High</td>
                                    </tr>
                                    <tr style='border-bottom: 1px solid #f1f3f4;'>
                                        <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Hạn hoàn thành:</td>
                                        <td style='padding: 12px 0; color: #d93025; font-weight: 600;'>{(dto.DueDate.HasValue ? dto.DueDate.Value.ToString("dd/MM/yyyy HH:mm") : "Không giới hạn")}</td>
                                    </tr>
                                </table>
                                <p style='font-size: 15px; color: #333333; margin-bottom: 30px;'>Vui lòng đăng nhập hệ thống để hoàn thành khóa học đúng hạn.</p>
                                <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-bottom: 20px;' />
                                <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                            </div>
                        </body>
                        </html>";
                    var emailTo = user.Email;
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await _emailService.SendEmailAsync(emailTo, emailSubject, emailBody);
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine("Error sending department assignment email: " + ex.Message);
                        }
                    });
                }
            }
        }

        // Cập nhật TargetDepartmentId và TargetDepartmentIds của khóa học để học viên mới sau này tự động được giao / xem thấy
        var course = await _db.Courses.FindAsync(dto.CourseId);
        if (course != null)
        {
            if (course.TargetDepartmentId == null || course.TargetDepartmentId == userDeptId)
            {
                course.TargetDepartmentId = targetDeptId;
            }

            var deptIds = new List<int>();
            if (!string.IsNullOrEmpty(course.TargetDepartmentIds))
            {
                var parts = course.TargetDepartmentIds.Split(',', StringSplitOptions.RemoveEmptyEntries);
                foreach (var part in parts)
                {
                    if (int.TryParse(part, out int parsedId))
                    {
                        deptIds.Add(parsedId);
                    }
                }
            }
            if (!deptIds.Contains(targetDeptId))
            {
                deptIds.Add(targetDeptId);
                course.TargetDepartmentIds = string.Join(",", deptIds);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("/api/hr/reset-attempts")]
    public async Task<IActionResult> ResetAttempts([FromBody] ResetAttemptsDto dto)
    {
        var auth = RequireDepartmentManagerApi();
        if (auth != null) return auth;

        var exam = await _db.Exams.FindAsync(dto.ExamId);
        if (exam == null) return NotFound(new { error = "Không tìm thấy bài thi" });

        // Delete user answers
        await _db.Database.ExecuteSqlRawAsync(
            "DELETE FROM UserAnswers WHERE UserExamID IN (SELECT UserExamID FROM UserExams WHERE UserID = {0} AND ExamID = {1})", 
            dto.UserId, dto.ExamId);

        // Delete quiz session states
        await _db.Database.ExecuteSqlRawAsync(
            "DELETE FROM QuizSessionStates WHERE UserExamID IN (SELECT UserExamID FROM UserExams WHERE UserID = {0} AND ExamID = {1})", 
            dto.UserId, dto.ExamId);

        // Delete user exams
        await _db.Database.ExecuteSqlRawAsync(
            "DELETE FROM UserExams WHERE UserID = {0} AND ExamID = {1}", 
            dto.UserId, dto.ExamId);

        // Recalculate progress
        if (exam.CourseId.HasValue)
        {
            await RecalculateProgressInternalAsync(dto.UserId, exam.CourseId.Value);
        }

        return Json(new { success = true, message = "Đã reset lượt làm bài thi thành công." });
    }
}
