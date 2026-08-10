using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using KhoaHoc.Models;

namespace KhoaHoc.Services;

public class EmailNotificationBackgroundService : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<EmailNotificationBackgroundService> _logger;

    public EmailNotificationBackgroundService(IServiceProvider serviceProvider, ILogger<EmailNotificationBackgroundService> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("Email Notification Background Service started.");

        // Chờ 15 giây sau khi ứng dụng khởi chạy rồi quét lần đầu
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                _logger.LogInformation("Checking for email notifications...");
                await SendNotificationsAsync();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error occurred executing Email Notification Background Service.");
            }

            // Chạy định kỳ mỗi 10 phút
            await Task.Delay(TimeSpan.FromMinutes(10), stoppingToken);
        }
    }

    private async Task SendNotificationsAsync()
    {
        using var scope = _serviceProvider.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CorporateLmsProContext>();
        var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

        var now = DateTime.Now;
        var threeDaysAhead = now.AddDays(3);
        var todayStr = now.ToString("yyyy-MM-dd");

        // Lấy tất cả người dùng hoạt động có email
        var users = await db.Users
            .Where(u => u.Status == "Active" && u.Email != null && u.Email != "")
            .ToListAsync();

        foreach (var user in users)
        {
            if (string.IsNullOrWhiteSpace(user.Email)) continue;

            // 1. Tìm các khóa học sắp hết hạn của user này (hạn trong vòng 3 ngày tới, chưa hoàn thành)
            var approachingAssignments = await db.TrainingAssignments
                .Include(ta => ta.Course)
                .Where(ta => ta.UserId == user.UserId && ta.DueDate.HasValue && ta.DueDate.Value >= now && ta.DueDate.Value <= threeDaysAhead)
                .ToListAsync();

            // 2. Gửi email thông báo đã quá hạn hoàn thành (chỉ gửi 1 lần duy nhất khi hết hạn trong vòng 2 ngày gần đây để tránh gửi dồn các khóa học cũ từ lâu)
            var expiredAssignments = await db.TrainingAssignments
                .Include(ta => ta.Course)
                .Where(ta => ta.UserId == user.UserId && ta.DueDate.HasValue && ta.DueDate.Value < now && ta.DueDate.Value >= now.AddDays(-2))
                .ToListAsync();

            foreach (var ta in expiredAssignments)
            {
                if (!ta.DueDate.HasValue) continue;

                var progressVal = await db.Enrollments
                    .Where(e => e.UserId == user.UserId && e.CourseId == ta.CourseId)
                    .Select(e => (int?)e.ProgressPercent)
                    .FirstOrDefaultAsync() ?? 0;

                if (progressVal < 100)
                {
                    string expiredNotifTitle = $"[ĐÃ HẾT HẠN] Khóa học {ta.CourseId} đã quá hạn ngày {ta.DueDate.Value:yyyy-MM-dd}";
                    var alreadyNotifiedExpired = await db.Notifications.AnyAsync(n => n.UserId == user.UserId && n.Title == expiredNotifTitle);
                    if (!alreadyNotifiedExpired)
                    {
                        // Gửi email báo quá hạn
                        string expiredSubject = $"[Xôi Ngô Education] Cảnh báo: Khóa học '{ta.Course?.Title}' của bạn đã quá hạn hoàn thành";
                        string expiredBody = $@"
                            <html>
                            <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                                <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                                    <h2 style='color: #d32f2f; margin-top: 0; font-size: 20px; font-weight: 600; border-bottom: 2px solid #d32f2f; padding-bottom: 8px;'>Thông báo: Khóa học đã quá hạn</h2>
                                    <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{user.FullName}</strong>,</p>
                                    <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Hệ thống ghi nhận bạn đã quá hạn hoàn thành khóa học bắt buộc sau:</p>
                                    <table style='width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;'>
                                        <tr style='border-bottom: 1px solid #f1f3f4;'>
                                            <td style='padding: 12px 0; font-weight: 600; color: #202124; width: 150px;'>Khóa học:</td>
                                            <td style='padding: 12px 0; color: #3c4043;'>{ta.Course?.Title}</td>
                                        </tr>
                                        <tr style='border-bottom: 1px solid #f1f3f4;'>
                                            <td style='padding: 12px 0; font-weight: 600; color: #202124;'>Hạn hoàn thành:</td>
                                            <td style='padding: 12px 0; color: #d93025; font-weight: 600;'>{ta.DueDate.Value:dd/MM/yyyy HH:mm}</td>
                                        </tr>
                                    </table>
                                    <p style='font-size: 15px; color: #d32f2f; font-weight: bold; margin-bottom: 30px;'>Bạn đã hết hạn làm bài. Vui lòng liên hệ với Giáo viên hoặc Trưởng phòng đào tạo để được hỗ trợ.</p>
                                    <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-top: 30px; margin-bottom: 20px;' />
                                    <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                                </div>
                            </body>
                            </html>";
                        try
                        { 
                            await emailService.SendEmailAsync(user.Email, expiredSubject, expiredBody);
                            var maxNotifId = await db.Notifications.AnyAsync() ? await db.Notifications.MaxAsync(n => n.Id) : 0;
                            db.Notifications.Add(new Notification
                            {
                                Id = maxNotifId + 1,
                                UserId = user.UserId,
                                Title = expiredNotifTitle,
                                IsRead = false
                            });
                            await db.SaveChangesAsync();
                        }
                        catch (Exception ex)
                        {
                            _logger.LogError(ex, $"Failed to send expired email for course {ta.CourseId} to {user.Email}");
                        }
                    }
                }
            }

            var uncompletedAssignments = new List<TrainingAssignment>();
            foreach (var ta in approachingAssignments)
            {
                if (ta.Course == null) continue;
                var completed = await db.Enrollments.AnyAsync(e => e.UserId == user.UserId && e.CourseId == ta.CourseId && e.Status == "Completed");
                if (!completed)
                {
                    // TRÁNH SPAM: Mỗi ngày chỉ gửi tối đa 1 email cảnh báo cho mỗi khóa học cụ thể
                    string courseNotifTitle = $"[CẢNH BÁO HẠN CHÓT] Khóa học {ta.CourseId} nhắc nhở ngày {todayStr}";
                    var alreadyNotifiedThisCourse = await db.Notifications.AnyAsync(n => n.UserId == user.UserId && n.Title == courseNotifTitle);
                    if (!alreadyNotifiedThisCourse)
                    {
                        uncompletedAssignments.Add(ta);
                    }
                }
            }

            // 2. Tìm các bài thi sắp diễn ra hoặc sắp hết hạn của user này
            var activeExams = await db.Exams.Include(e => e.Course).ToListAsync();
            var approachingExams = new List<(Exam Exam, string StatusType, DateTime TargetDate)>();

            foreach (var exam in activeExams)
            {
                // Kiểm tra xem user có thuộc đối tượng thi không
                bool isTarget = false;
                if (exam.TargetDepartmentId.HasValue)
                {
                    isTarget = (user.DepartmentId == exam.TargetDepartmentId.Value);
                }
                else if (exam.CourseId.HasValue)
                {
                    isTarget = await db.Enrollments.AnyAsync(e => e.CourseId == exam.CourseId.Value && e.UserId == user.UserId);
                }
                else
                {
                    isTarget = true; // Toàn bộ công ty
                }

                if (!isTarget) continue;

                // Kiểm tra xem đã thi xong chưa
                var finished = await db.UserExams.AnyAsync(ue => ue.ExamId == exam.ExamId && ue.UserId == user.UserId && ue.IsFinish == true);
                if (finished) continue;

                // TRÁNH SPAM: Mỗi ngày chỉ gửi tối đa 1 email cảnh báo cho mỗi bài thi cụ thể
                string examNotifTitle = $"[CẢNH BÁO HẠN CHÓT] Bài thi {exam.ExamId} nhắc nhở ngày {todayStr}";
                var alreadyNotifiedThisExam = await db.Notifications.AnyAsync(n => n.UserId == user.UserId && n.Title == examNotifTitle);
                if (alreadyNotifiedThisExam) continue;

                // A. Sắp diễn ra (StartDate trong vòng 3 ngày tới)
                if (exam.StartDate.HasValue && exam.StartDate.Value > now && exam.StartDate.Value <= threeDaysAhead)
                {
                    approachingExams.Add((exam, "Sắp diễn ra", exam.StartDate.Value));
                }
                // B. Sắp hết hạn nộp (EndDate trong vòng 3 ngày tới)
                else if (exam.EndDate.HasValue && exam.EndDate.Value >= now && exam.EndDate.Value <= threeDaysAhead)
                {
                    approachingExams.Add((exam, "Sắp hết hạn nộp", exam.EndDate.Value));
                }
            }

            // Nếu không có nội dung nào cần cảnh báo thì không gửi email
            if (uncompletedAssignments.Count == 0 && approachingExams.Count == 0) continue;

            // Xây dựng nội dung email tổng hợp duy nhất
            string subject = $"[Xôi Ngô Education] Cảnh báo: Bạn có công việc/bài thi sắp hết hạn";
            
            var sb = new StringBuilder();
            sb.Append($@"
                <html>
                <body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f4f6f9; padding: 20px;'>
                    <div style='max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.05);'>
                        <h2 style='color: #d32f2f; border-bottom: 2px solid #d32f2f; padding-bottom: 8px; margin-top: 0; font-size: 20px; font-weight: 600;'>Nhắc Nhở Hạn Hoàn Thành</h2>
                        <p style='font-size: 15px; margin-bottom: 8px; color: #333333;'>Chào <strong>{user.FullName}</strong>,</p>
                        <p style='font-size: 15px; margin-bottom: 24px; color: #5f6368;'>Hệ thống ghi nhận bạn có một số khóa học hoặc bài thi/quiz sắp đến hạn hoàn thành cần lưu ý:</p>");

            if (uncompletedAssignments.Count > 0)
            {
                sb.Append(@"
                    <h3 style='color: #1a73e8; margin-top: 20px; font-size: 16px; font-weight: 600;'>📚 Khóa học sắp hết hạn</h3>
                    <table style='width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 14px; border: 1px solid #e0e0e0;'>
                        <thead>
                            <tr style='background-color: #f5f5f5; border-bottom: 1px solid #e0e0e0;'>
                                <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124;'>Tên khóa học</th>
                                <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124; width: 150px;'>Hạn hoàn thành</th>
                            </tr>
                        </thead>
                        <tbody>");
                foreach (var ta in uncompletedAssignments)
                {
                    sb.Append($@"
                        <tr style='border-bottom: 1px solid #f1f3f4;'>
                            <td style='padding: 12px; color: #3c4043;'>{ta.Course!.Title}</td>
                            <td style='padding: 12px; color: #d93025; font-weight: 600;'>{ta.DueDate!.Value:dd/MM/yyyy HH:mm}</td>
                        </tr>");
                }
                sb.Append("</tbody></table>");
            }

            if (approachingExams.Count > 0)
            {
                sb.Append(@"
                    <h3 style='color: #e65100; margin-top: 20px; font-size: 16px; font-weight: 600;'>📝 Bài kiểm tra / Quiz sắp tới</h3>
                    <table style='width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 14px; border: 1px solid #e0e0e0;'>
                        <thead>
                            <tr style='background-color: #f5f5f5; border-bottom: 1px solid #e0e0e0;'>
                                <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124;'>Tên bài thi</th>
                                <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124; width: 120px;'>Trạng thái</th>
                                <th style='padding: 12px; text-align: left; font-weight: 600; color: #202124; width: 150px;'>Mốc thời gian</th>
                            </tr>
                        </thead>
                        <tbody>");
                foreach (var item in approachingExams)
                {
                    sb.Append($@"
                        <tr style='border-bottom: 1px solid #f1f3f4;'>
                            <td style='padding: 12px; color: #3c4043;'>{item.Exam.ExamTitle}</td>
                            <td style='padding: 12px; color: #5f6368; font-style: italic;'>{item.StatusType}</td>
                            <td style='padding: 12px; color: #d93025; font-weight: 600;'>{item.TargetDate:dd/MM/yyyy HH:mm}</td>
                        </tr>");
                }
                sb.Append("</tbody></table>");
            }

            sb.Append($@"
                        <p style='color: #d32f2f; font-weight: bold; margin-top: 20px; font-size: 14px;'>Lưu ý: Vui lòng đăng nhập hệ thống để hoàn thành đúng hạn để tránh ảnh hưởng tới kết quả đào tạo nội bộ.</p>
                        <hr style='border: 0; border-top: 1px solid #f1f3f4; margin-top: 30px; margin-bottom: 20px;'/>
                        <p style='font-size: 11px; color: #70757a; text-align: center; line-height: 1.6;'>Đây là email tự động từ Hệ thống Đào tạo Nội bộ Xôi Ngô Education. Vui lòng không phản hồi email này.</p>
                    </div>
                </body>
                </html>");

            try
            {
                await emailService.SendEmailAsync(user.Email, subject, sb.ToString());

                // Lưu lịch sử thông báo hôm nay cho từng khóa học
                foreach (var ta in uncompletedAssignments)
                {
                    var maxNotifId = await db.Notifications.AnyAsync() ? await db.Notifications.MaxAsync(n => n.Id) : 0;
                    db.Notifications.Add(new Notification
                    {
                        Id = maxNotifId + 1,
                        UserId = user.UserId,
                        Title = $"[CẢNH BÁO HẠN CHÓT] Khóa học {ta.CourseId} nhắc nhở ngày {todayStr}",
                        IsRead = false
                    });
                    await db.SaveChangesAsync();
                }

                // Lưu lịch sử thông báo hôm nay cho từng bài thi
                foreach (var item in approachingExams)
                {
                    var maxNotifId = await db.Notifications.AnyAsync() ? await db.Notifications.MaxAsync(n => n.Id) : 0;
                    db.Notifications.Add(new Notification
                    {
                        Id = maxNotifId + 1,
                        UserId = user.UserId,
                        Title = $"[CẢNH BÁO HẠN CHÓT] Bài thi {item.Exam.ExamId} nhắc nhở ngày {todayStr}",
                        IsRead = false
                    });
                    await db.SaveChangesAsync();
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Failed to send consolidated email to {user.Email}");
            }
        }
    }
}
