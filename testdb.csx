using System;
using System.Data.SqlClient;

string connStr = "Server=s103-d186.interdata.vn;Database=daotaonoibo;User Id=HieuDao;Password=DuyHieu@662008;Encrypt=True;TrustServerCertificate=True;";
using (var conn = new SqlConnection(connStr))
{
    conn.Open();
    using (var cmd = conn.CreateCommand())
    {
        cmd.CommandText = "SELECT COUNT(*) FROM LearningPaths";
        var pathsCount = cmd.ExecuteScalar();
        Console.WriteLine($"Total LearningPaths: {pathsCount}");

        cmd.CommandText = "SELECT COUNT(*) FROM Users WHERE FullName LIKE N'%Nguyễn Hoàng Nam%'";
        var userCount = cmd.ExecuteScalar();
        Console.WriteLine($"Total users named Nguyễn Hoàng Nam: {userCount}");
        
        cmd.CommandText = "SELECT UserID, DepartmentID FROM Users WHERE FullName LIKE N'%Nguyễn Hoàng Nam%'";
        using (var reader = cmd.ExecuteReader())
        {
            while (reader.Read())
            {
                Console.WriteLine($"Nam ID: {reader[0]}, DeptID: {reader[1]}");
            }
        }
    }
}
