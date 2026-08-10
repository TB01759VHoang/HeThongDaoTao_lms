$connString = "Server=s103-d186.interdata.vn;Database=daotaonoibo;User Id=HieuDao;Password=DuyHieu@662008;Encrypt=True;TrustServerCertificate=True;"
$conn = New-Object System.Data.SqlClient.SqlConnection
$conn.ConnectionString = $connString
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = "SELECT FullName, Email FROM Users WHERE FullName LIKE N'%Nam%'"
$reader = $cmd.ExecuteReader()
while ($reader.Read()) {
    Write-Output ("User: " + $reader[0] + " - " + $reader[1])
}
$conn.Close()
