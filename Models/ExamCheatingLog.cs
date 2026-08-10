using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace KhoaHoc.Models;

[Table("ExamCheatingLogs")]
public partial class ExamCheatingLog
{
    [Key]
    [Column("CheatingLogID")]
    public int CheatingLogId { get; set; }

    [Column("UserExamID")]
    public int? UserExamId { get; set; }

    [Column("UserID")]
    public int? UserId { get; set; }

    [Column("ExamID")]
    public int? ExamId { get; set; }

    [StringLength(50)]
    public string? ViolationType { get; set; }

    [Column(TypeName = "datetime")]
    public DateTime? Timestamp { get; set; }

    public string? AIAnalysisResult { get; set; }

    [StringLength(500)]
    public string? LocalScreenVideoPath { get; set; }

    [StringLength(500)]
    public string? LocalCameraVideoPath { get; set; }

    [StringLength(1000)]
    public string? GoogleDriveScreenVideoUrl { get; set; }

    [StringLength(1000)]
    public string? GoogleDriveCameraVideoUrl { get; set; }

    [ForeignKey("UserExamId")]
    public virtual UserExam? UserExam { get; set; }

    [ForeignKey("UserId")]
    public virtual User? User { get; set; }

    [ForeignKey("ExamId")]
    public virtual Exam? Exam { get; set; }
}
