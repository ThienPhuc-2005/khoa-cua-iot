# Khoa-Cua.exe — một icon mở cả đồ án

Bấm đúp icon **Khoa Cua** (Desktop hoặc Start Menu) là đủ, không gõ lệnh nào. Khoa-Cua.exe sẽ:

1. **Chạy ngầm trong WSL** (`bat-nen.sh`, lần lượt):
   1. chờ Docker;
   2. `docker start velxio`, rồi `wokwi/tao-lai-velxio.sh`: Velxio phải chỉ publish `127.0.0.1:3080` (rủi ro 21).
      Container tạo theo hướng dẫn cũ (`-p 3080:80`, tức `0.0.0.0`) được tạo lại một lần, giữ nguyên image và
      volume (mất chừng 10-60 s); đã đúng thì bước này thoát ngay;
   3. `broker/chay-broker.sh`: broker MQTT TLS, nối Velxio vào mạng `khoacua`;
   4. `wokwi/cho-nhung-velxio.sh`: chờ Velxio sẵn sàng, rồi cho app nhúng Velxio.

   Broker chạy trước bước nhúng vì broker không cần Velxio sẵn sàng, còn bước nhúng có thể chờ 1-2 phút sau khi
   bật máy. Nhờ vậy dashboard và thiết bị giả có MQTT ngay, không phải chờ Velxio.

2. **Cùng lúc lo dashboard**:
   - thiếu `node_modules` thì `npm install` (lần đầu **cần mạng**);
   - code trong `src/`, `may-chu/`, `vite.config.ts`, `index.html`, `package.json` mới hơn `dist/index.html` thì
     `npm run build`;
   - rồi chạy `npm run preview` (cổng 5320, kèm máy ghi nhật ký).

   Tất cả chạy ẩn. Build lỗi mà đã có bản build cũ thì app vẫn mở bằng bản cũ và báo ngay khi mở app.

3. **Chờ cổng 5320 trả lời** rồi mở dashboard thành **cửa sổ app** (Chrome `--app`, không có Chrome thì Edge).
   Launcher gọi trình duyệt bằng đường dẫn đầy đủ, vì trên máy này lệnh `chrome` trỏ sang GPM Chromium.

Trong lúc chờ có một ô nhỏ "Đang bật..." ghi bước đang làm và số giây. Nếu Velxio đã xong trong 10 s sau khi
dashboard lên thì app mở cùng lúc với Velxio; chậm hơn thì app mở trước, Velxio bật tiếp ở nền, ô tự đóng khi
xong. Cảnh báo không phụ thuộc WSL (thiếu `.wslconfig`, build lỗi nên đang chạy bản cũ, exe cũ hơn `launcher.cs`)
hiện **ngay khi mở app**. Lỗi của phần WSL hiện khi phần đó xong, kèm vài dòng log.

| Việc                                       | Cách                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| Tắt hết (server 5320, Velxio, broker)      | bấm đúp `khoa-cua\tat-khoa-cua.bat`                                               |
| **Sau mỗi lần `git pull`**                 | chạy lại `khoa-cua\tao-shortcut.bat`: exe cũ thì build lại, tạo lại icon (**)     |
| Tạo lại icon (xóa 2 icon cũ nếu còn)       | `khoa-cua\tao-shortcut.bat`                                                       |
| Build lại exe sau khi sửa `launcher.cs`    | `launcher\build.bat` (csc 4.8 có sẵn trong Windows, C# 5; tắt Khoa-Cua.exe trước) |
| Xem log từng bước                          | `%TEMP%\khoa-cua\` — `wsl.log`, `npm-install.log`, `build.log`, `preview.log`     |
| Chạy tay phần WSL để xem lỗi               | `wsl -d Ubuntu --cd C:\dev\iot-hoc\khoa-cua -- bash launcher/bat-nen.sh`          |
| Icon cũ "Velxio mo phong" / "Thiet bi gia" | vẫn chạy (tham số `velxio` / `gia`), mở app với `#mo-phong` / `#thiet-bi-gia` (*) |

Ghi chú:

- Server đang chạy sẵn thì Khoa-Cua.exe chỉ mở thêm một cửa sổ, **không build lại**. Muốn chạy code mới:
  `tat-khoa-cua.bat` rồi mở lại.
- Bấm đúp lần hai khi lần một còn đang bật: lần hai chỉ chờ server lên rồi mở cửa sổ (có mutex, không build hai
  lần cùng lúc).
- Ô "Đang bật..." chỉ nằm trên cùng 20 s đầu. Bấm nút thu nhỏ (hoặc X, Alt+F4) khi chưa mở app thì ô chỉ thu
  xuống taskbar, việc vẫn chạy tiếp. Đã mở app thì X chỉ **ẩn** ô: launcher vẫn chờ phần WSL ở nền, phần đó lỗi
  thì ô hiện lại kèm hộp báo. Lần hai mà lần một báo lỗi rồi thoát thì lần hai cũng dừng ngay, không chờ
  đủ 5 phút.
- (*) Vỏ app đọc tab từ `location.hash` (`dashboard/src/lib/dinh-tuyen.ts`, tab `mo-phong`, `thiet-bi-gia` có
  trong bảng `TAB`). Vỏ app chỉ dựng sau khi đăng nhập và màn đăng nhập không đổi hash, nên icon cũ mở đúng tab kể
  cả khi phải đăng nhập trước. Đổi tên tab thì sửa luôn hai dòng `#mo-phong` / `#thiet-bi-gia` trong
  `launcher.cs`.
- (**) `Khoa-Cua.exe` bị `.gitignore`, nên `git pull` không cập nhật nó: exe cũ vẫn chạy launcher cũ (vd không
  bật broker, không cho nhúng Velxio). `tao-shortcut.bat` build lại exe (1-2 s) khi chưa có exe hoặc exe cũ hơn
  `launcher\launcher.cs` / `launcher\khoa-cua.ico`. `git pull` ghi lại `launcher.cs` nên giờ sửa của file là lúc
  pull: exe cũ luôn cũ hơn và được build lại. Exe đã mới thì script không build, để khỏi báo lỗi oan khi
  Khoa-Cua.exe đang mở (csc không ghi đè được exe đang chạy). Muốn ép build thì chạy `launcher\build.bat`.
  Build lỗi mà còn exe cũ (thường do Khoa-Cua.exe đang mở) thì script cảnh báo và vẫn tạo icon. Exe nào cũ hơn
  `launcher.cs` cũng tự cảnh báo khi mở.

## Máy mới (thành viên nhóm)

1. Cài WSL Ubuntu (distro tên `Ubuntu`), Docker trong WSL, Node.js 22.5 trở lên, Chrome hoặc Edge. Cần có sẵn
   container tên `velxio` (image `ghcr.io/davidmonterocrespo24/velxio:master`, cổng **`127.0.0.1:3080`**); launcher
   `docker start` nó chứ không tạo mới. Tạo lần đầu trong WSL (5 volume giữ thư viện, cache biên dịch, dữ liệu):

   ```bash
   docker run -d --name velxio --restart unless-stopped -p 127.0.0.1:3080:80 \
     -v velxio-arduino-libs:/root/.arduino15 -v velxio-arduino-user-libs:/root/Arduino \
     -v velxio-ccache:/var/cache/ccache -v velxio-build:/var/lib/velxio-build -v velxio-data:/app/data \
     ghcr.io/davidmonterocrespo24/velxio:master
   ```

   Lỡ tạo với `-p 3080:80` (nghe mọi địa chỉ) thì launcher tự tạo lại bằng `wokwi/tao-lai-velxio.sh`. Broker MQTT
   cần thư mục `bi-mat/` của nhóm (tài khoản, CA): làm theo `broker/README.md` một lần, sau đó launcher tự gọi
   `broker/chay-broker.sh` mỗi lần bật.

2. **Bắt buộc một lần cho cả máy:** tạo file `%USERPROFILE%\.wslconfig` (hoặc thêm vào file đã có):

   ```ini
   [general]
   instanceIdleTimeout=-1

   [wsl2]
   vmIdleTimeout=-1
   ```

   rồi chạy `wsl --shutdown`. Thiếu bước này thì WSL tự tắt vài giây đến một phút sau khi Khoa-Cua.exe xong,
   vì phần WSL chỉ là một `wsl.exe` tạm và sau đó không còn phiên nào giữ WSL sống. Velxio và broker MQTT
   tắt theo, tab Mô phỏng hỏng và dashboard mất kết nối mà không báo gì. Khoa-Cua.exe kiểm file này mỗi lần
   bật và cảnh báo nếu thiếu, nhưng không tự sửa (đó là cấu hình WSL của cả máy). Muốn bỏ thì xóa hai dòng rồi
   `wsl --shutdown`.

3. Chạy `tao-shortcut.bat`. Script build `Khoa-Cua.exe` (`launcher\build.bat`; exe bị `.gitignore`) nếu chưa
   có hoặc cũ hơn `launcher.cs`, rồi tạo icon. Script thoát mã 1 nếu chưa có exe mà build lỗi, hoặc tạo icon lỗi. Sau mỗi lần `git pull`,
   chạy lại script này.
