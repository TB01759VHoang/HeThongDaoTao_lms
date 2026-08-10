# Code Style — Hệ thống đào tạo nội bộ (DAN08)

- Ngôn ngữ/framework chính: C# / ASP.NET Core MVC (kết hợp Razor Pages/CSHTML, JavaScript, CSS).
- Convention đặt tên: 
  - C#: PascalCase cho Class, Method, Property, Interface (tiền tố `I`). camelCase cho tham số (parameter) và biến cục bộ.
  - JS/CSS: camelCase cho biến JS, kebab-case cho class CSS hoặc tên file tĩnh.
- Cấu trúc thư mục hiện tại: Tuân thủ cấu trúc chuẩn của ASP.NET Core (Controllers, Models, Views, wwwroot, Services, Infrastructure).
- Quy tắc về module/feature: Mỗi feature nằm trong thư mục riêng (chia theo folder feature trong Services hoặc Controllers), không gộp chung logic của nhiều feature vào cùng 1 file.
- Testing: Bắt buộc viết unit test cho mọi hàm xử lý logic nghiệp vụ (không bắt buộc cho code UI thuần).
- Bảo mật: Không hardcode API key, secret, connection string trong code — luôn dùng biến môi trường hoặc cấu hình từ `appsettings.json`.
- Validation: Validate input ở mọi entrypoint (API endpoint, Controller actions) trước khi xử lý (sử dụng `ModelState`, Data Annotations hoặc FluentValidation).
