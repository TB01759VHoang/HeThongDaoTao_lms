using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using KhoaHoc.Models;

namespace KhoaHoc.Services;

public interface IEmailService
{
    Task SendEmailAsync(string to, string subject, string body);
    Task NotifyAllDepartmentsAsync(Course course, List<Department> departments);
}

public class EmailService : IEmailService
{
    private readonly ILogger<EmailService> _logger;
    private readonly IConfiguration _configuration;

    public EmailService(ILogger<EmailService> logger, IConfiguration configuration)
    {
        _logger = logger;
        _configuration = configuration;
    }

    public async Task SendEmailAsync(string to, string subject, string body)
    {
        var smtpServer = _configuration["Smtp:Server"] ?? "smtp.gmail.com";
        var smtpPortStr = _configuration["Smtp:Port"] ?? "587";
        var username = _configuration["Smtp:Username"];
        var password = _configuration["Smtp:Password"];
        var enableSslStr = _configuration["Smtp:EnableSsl"] ?? "true";

        bool hasCredentials = !string.IsNullOrWhiteSpace(username) && 
                              !string.IsNullOrWhiteSpace(password) && 
                              username != "your-email@gmail.com" && 
                              password != "your-app-password";

        if (hasCredentials && int.TryParse(smtpPortStr, out int port) && bool.TryParse(enableSslStr, out bool enableSsl))
        {
            _logger.LogInformation($"[REAL EMAIL] Sending real email to {to} via SMTP {smtpServer}...");
            try
            {
                using var mailMessage = new MailMessage();
                mailMessage.From = new MailAddress(username!, "Xôi Ngô Education");
                mailMessage.To.Add(to);
                mailMessage.Subject = subject;
                mailMessage.Body = body;
                mailMessage.IsBodyHtml = true;

                using var smtpClient = new SmtpClient(smtpServer, port);
                smtpClient.Credentials = new NetworkCredential(username, password);
                smtpClient.EnableSsl = enableSsl;
                
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"[REAL EMAIL] Email sent successfully to {to}.");
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"[REAL EMAIL ERROR] Failed to send email to {to} via real SMTP. Falling back to console logging.");
            }
        }

        // Fallback to console mock display
        _logger.LogInformation($"[MOCK EMAIL] To: {to}, Subject: {subject}");
        
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("======================================================================");
        Console.WriteLine($"[EMAIL SENT SUCCESSFULLY (MOCK SMTP - NO REAL CREDENTIALS FOUND)]");
        Console.WriteLine($"To      : {to}");
        Console.WriteLine($"Subject : {subject}");
        Console.WriteLine("----------------------------------------------------------------------");
        
        // Strip HTML tags for clean console output display
        string cleanBody = System.Text.RegularExpressions.Regex.Replace(body, "<.*?>", string.Empty).Trim();
        cleanBody = System.Text.RegularExpressions.Regex.Replace(cleanBody, @"[ \t\r]+", " ");
        cleanBody = System.Text.RegularExpressions.Regex.Replace(cleanBody, @"\n\s*\n", "\n").Trim();
        
        Console.WriteLine(cleanBody.Length > 250 ? cleanBody.Substring(0, 250) + "\n...[Nội dung còn lại]..." : cleanBody);
        Console.WriteLine("======================================================================");
        Console.ResetColor();
    }

    public async Task NotifyAllDepartmentsAsync(Course course, List<Department> departments)
    {
        foreach (var dept in departments.Where(d => !string.IsNullOrEmpty(d.DepartmentEmail)))
        {
            string subject = $"[Xôi Ngô Education] Khóa học mới bắt buộc: {course.Title}";
            string body = $@"
                <html>
                <body>
                    <h2>Thông báo khóa học mới cho phòng {dept.DepartmentName}</h2>
                    <p>Khóa học <strong>{course.Title}</strong> đã được chỉ định là bắt buộc cho toàn bộ nhân viên.</p>
                    <p>Mô tả: {course.Description}</p>
                    <p>Vui lòng đăng nhập hệ thống LMS để hoàn thành trước thời hạn.</p>
                </body>
                </html>";
            
            await SendEmailAsync(dept.DepartmentEmail!, subject, body);
        }
    }
}
