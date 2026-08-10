using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace KhoaHoc.Models;

[PrimaryKey(nameof(CategoryId), nameof(DepartmentId))]
public partial class CategoryDepartment
{
    [Column("CategoryID")]
    public int CategoryId { get; set; }

    [Column("DepartmentID")]
    public int DepartmentId { get; set; }

    [ForeignKey("CategoryId")]
    [InverseProperty("CategoryDepartments")]
    public virtual Category Category { get; set; } = null!;

    [ForeignKey("DepartmentId")]
    [InverseProperty("CategoryDepartments")]
    public virtual Department Department { get; set; } = null!;
}
