# Dashboard khóa cửa — server + web app (Part 3)

Một tiến trình Node chạy **bên trong server của Vite** (plugin `may-chu/plugin-vite.ts`, dùng cả `npm run dev` lẫn
`npm run preview` cổng 5320) làm hai việc: phục vụ giao diện React và chạy các đường `/api`. **Trình duyệt không nối
broker, không giữ mật khẩu MQTT hay khóa HMAC** (bundle không còn mqtt.js): mọi dữ liệu đi qua server cùng origin.

```
trình duyệt ─HTTP + SSE─► gacApi (Host / Origin / X-Khoa-Cua / JSON) ► phiên đăng nhập ► /api/*
server ── MỘT client MQTT, tài khoản may-chu, TLS 127.0.0.1:8883 ──► broker Mosquitto (../broker/)
          ├─► máy ghi SQLite (du-lieu/nhat-ky.sqlite)        ├─► bộ ký lệnh v2 (HMAC-SHA256 + nonce, sổ nonce)
          └─► SSE /api/su-kien (đẩy tin xuống trình duyệt)    └─► thiết bị giả TS (tiến trình con, tài khoản cua-gia)
```

Hợp đồng tin: [`../mqtt/README.md`](../mqtt/README.md) (giao thức v2). Kiến trúc cả hệ thống:
[`../bao-cao/kien-truc.md`](../bao-cao/kien-truc.md).

```bash
cd khoa-cua/dashboard
npm install                  # lần đầu
npm run build && npm run preview     # http://localhost:5320 (bản demo); hoặc npm run dev khi sửa giao diện
npm test && npm run typecheck        # test chạy trên Node, không cần broker
```

**Chỉ một server được giữ quyền ký** (`../bi-mat/may-ky.lock`, luật 10 của giao thức): đừng chạy hai server cùng
lúc, kể cả khác cổng. Server vừa bật phải chờ 100 s mới ký lệnh đầu tiên (luật 8). Cách dùng hằng ngày là bấm icon
"Khoa Cua" (`../Khoa-Cua.exe`, xem `../launcher/README.md`): launcher bật broker, Velxio, server và mở cửa sổ app.

Cần một cửa để xem: firmware bản nộp trên Velxio (tab Mô phỏng, hoặc `../wokwi/chay-velxio.py`), hoặc **thiết bị giả
TS** bật ở tab Thiết bị giả (cùng giao thức v2). Công cụ Python `../mqtt/thiet-bi-gia.py` là bản Bài 5 (giao thức v1,
broker công cộng): server bản nộp không thấy nó.

## Có gì

- **Đăng nhập** (`may-chu/dang-nhap.ts`): không có mật khẩu mặc định (tạo ở lần chạy đầu), băm scrypt, hai vai trò
  quản trị / chỉ xem, sai 5 lần khóa 5 phút, cookie `khoacua_phien` HttpOnly + SameSite=Strict, hết hạn sau 12 giờ.
- **Lớp gác** (`may-chu/gac-api.ts`): Host phải là localhost đúng cổng (chặn DNS rebinding); yêu cầu ghi phải có
  Origin đúng, header `X-Khoa-Cua: 1` và Content-Type JSON (chống CSRF); chặn `Sec-Fetch-Site: same-site / cross-site`;
  mọi trang trả `X-Frame-Options: DENY`.
- **8 tab** (`src/trang/`): Điều khiển (ô cửa từng cửa + nhật ký trực tiếp), Mô phỏng (Velxio nhúng iframe), Thiết bị
  giả, Thống kê & Phân tích (SQL thật trên SQLite, nhận xét theo luật, CSV), Người dùng & Thẻ (tên người lưu ở server;
  thêm / xóa thẻ, vân tay, 2 lớp bằng lệnh có ký), Bảo mật (cảnh báo của server, phản hồi từ chối của thiết bị),
  Tài liệu (README của đồ án), Cài đặt.
- **Lệnh từ xa**: nút Mở cần bấm 2 lần trong 5 s (có chặn nhấp đúp < 400 ms); server ký lệnh (`/api/lenh`), chờ `phanhoi` có chữ ký đúng id tối đa
  10 s, không bao giờ tự ký lại khi gặp `nonce_cu`. Cửa offline thì khóa nút.
- **Nhật ký**: xếp theo **giờ xảy ra** (tin gửi bù sau khi rớt mạng vẫn nằm đúng chỗ), lọc theo loại / cửa / mã thẻ.
  Dòng **⚠ Thiếu tin** khi `stt` nhảy cóc. Bản **gửi lại** của firmware `nop-2.3` (`"gui_lai": true`, gửi lại tin
  của khoảng mù sau khi nối lại — `../mqtt/README.md`) mang nhãn "gửi lại"; bản gửi lại trùng tin đã nhận bị **server**
  bỏ (`may-chu/cong-mqtt.ts`: cùng cửa + kênh + boot + stt + nội dung, trong 24 giờ / 15 phút nếu `t` = null) trước khi
  tới máy ghi và SSE; bản gửi lại tới muộn thì lấp đúng ô trong dòng "Thiếu tin".
- **Tin sai hợp đồng**: mọi tin đều qua Zod ở server; tin lệch định dạng không vào giao diện mà vào khung riêng.
- **Máy ghi** (`may-chu/may-ghi.ts`, `so-ghi.ts`): cất nguyên văn `nhatky` / `canhbao` vào SQLite, ghi cả khi không mở
  cửa sổ app, miễn server còn chạy. Bảng `tin`, `nha_ghi`, `ket_noi`, `phanhoi`, `lenh_gui`, `the_nguoi`, `bao_mat`,
  `thiet_bi` (lược đồ v2; sơ đồ quan hệ: `../bao-cao/hinh/erd-csdl.svg`). Mở CSDL v1 cũ thì tự nâng lên v2 và chép bản
  sao `nhat-ky.sqlite.truoc-v2.bak` trước.
- **Thiết bị đã đăng ký** (bảng `thiet_bi`, tab Cài đặt): cửa trong cấu hình = thiết bị đã đăng ký; nút **Thu hồi**
  (`POST /api/thiet-bi {cua, hanh_dong: "thu_hoi"|"khoi_phuc", ly_do?}`, chỉ quản trị) làm server bỏ mọi tin của cửa đó
  (ghi một cảnh báo `tin_thiet_bi_thu_hoi` mỗi phút) và trả 409 `da_thu_hoi` cho lệnh tới nó. Tài khoản broker của cửa
  vẫn phải gỡ riêng (`../bao-mat/README.md`, quy trình gỡ tài khoản) — server không chạm vào broker.

## Cấu trúc

| File                                       | Vai trò                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/hop-dong.ts`                      | Hợp đồng MQTT bằng Zod + nhãn tiếng Việt. Sửa `mqtt/README.md` thì sửa đây                                                                                                                                                                                                                                                                                                                                                      |
| `src/lib/kho.ts`                           | `xuLy(kho, viec)` thuần: nhận tin, gộp `canhbao`, phát hiện thiếu tin, lệnh chờ                                                                                                                                                                                                                                                                                                                                                 |
| `src/lib/dung-mqtt.ts`                     | Hook dữ liệu (tên giữ từ bản cũ): mở SSE `/api/su-kien`, nạp `/api/lich-su`, gửi `POST /api/lenh` — **không** nối broker                                                                                                                                                                                                                                                                                                        |
| `src/components/TheCua.tsx`                | Thẻ một cửa + nút lệnh                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/components/NhatKy.tsx`                | Nhật ký, bộ lọc, tóm tắt hôm nay                                                                                                                                                                                                                                                                                                                                                                                                |
| `may-chu/so-ghi.ts`                        | Sổ SQLite (`node:sqlite` có sẵn trong Node ≥ 22.5): cất nguyên văn tin, đọc, xóa                                                                                                                                                                                                                                                                                                                                                |
| `may-chu/may-ghi.ts`                       | Client MQTT ngầm + đường HTTP `/api/lich-su` (JSON, `DELETE`, `.csv`)                                                                                                                                                                                                                                                                                                                                                           |
| `may-chu/ky-lenh.ts`                       | Giao thức v2: ký / kiểm lệnh và phanhoi (HMAC-SHA256 + nonce, `node:crypto`), đọc K_goc (`docKGoc`), đọc payload `lenh` thô như firmware (`docTinLenh`, `kiemLenhTho`), nhịp đổi nonce (`toiNhipDoiNonce`), sổ nonce mỗi cửa: tập đã ký, tuổi nonce, chờ sau khởi động (`nhoNonceDaKy`), khóa chỉ một tiến trình ký (`giuQuyenKy`), luật kết luận phanhoi (`ketLuanPhanHoi`). Chỉ chạy phía server — trình duyệt không giữ khóa |
| `vite.config.ts`, `may-chu/plugin-vite.ts` | Plugin chạy toàn bộ server (`may-chu/may-chu.ts`) trong server dev / preview của Vite                                                                                                                                                                                                                                                                                                                                           |
| `tests/kho.test.ts`                        | `npm test` — luật kho: gộp cảnh báo, thiếu tin, đổi boot, tin trùng, xếp giờ, lệnh…                                                                                                                                                                                                                                                                                                                                             |
| `tests/may-ghi.test.ts`                    | sổ ghi, phát lại lịch sử, CSV, đường HTTP                                                                                                                                                                                                                                                                                                                                                                                       |
| `tests/ky-lenh.test.ts`                    | bộ ký khớp `../mqtt/vector-thu.json` (sinh bằng Python), tin giả / phát lại / sai dạng bị từ chối, tin thô (7.0, khóa trùng) đọc như firmware, tin rác trùng id không đóng được lệnh, nhịp đổi nonce đếm từ lần đổi cuối, luật phía server (không tự thử lại, nhớ tập nonce đã ký, tuổi nonce, khởi động lại, phanhoi cũ phát lại không đổi nonce, chỉ một tiến trình ký)                                                       |

Kho dữ liệu là hàm thuần nên test chạy trên Node, không cần broker.

### Máy ghi lưu gì, vì sao

Lưu **nguyên văn** tin (topic + nội dung + giờ nhận), kèm vài cột tách sẵn (`boot`, `stt`, `t`,
`su_kien`, `cach`, `ma`) để truy vấn SQL khi viết báo cáo. Dashboard nạp lịch sử bằng cách **phát lại**
các tin đó qua đúng `xuLy` như tin sống (`nap_lich_su` trong `kho.ts`) — luật gộp cảnh báo / báo thiếu
tin chỉ có một chỗ. Trong lúc chờ lịch sử, tin sống được giữ lại rồi mới đẩy vào sau, để mốc `stt`
không bị lệch. Hỏi lịch sử một mã nhà mới (đổi trong Cài đặt) = máy ghi bắt đầu ghi nhà đó từ giờ.

Đổi broker/nhà mặc định của máy ghi: biến môi trường `KHOA_CUA_BROKER_TCP` (vd `mqtt://192.168.1.5:1883`)
và `KHOA_CUA_NHA` trước khi `npm run dev`.

## Hạn chế (ghi vào báo cáo)

- Máy ghi ở chế độ demo 1 máy chỉ ghi khi **máy tính này bật và server dashboard đang chạy**; triển khai 24/7 dùng
  server độc lập `may-chu/chay-doc-lap.ts` (`npm run server`) đứng sau Nginx HTTPS trên VPS (`../trien-khai-vps/`).
- Mặc định server chỉ nghe loopback (`127.0.0.1:5320`), chỉ mở thêm một origin HTTPS duy nhất khi cấu hình `origin_tu_xa`
  / `KHOA_CUA_ORIGIN_TU_XA`.
- Xác thực hai chiều `v2.4` (đã xử lý rủi ro #1): mọi tin đi lên (`nhatky`, `canhbao`, `trangthai`) đều được kiểm chữ ký
  HMAC-SHA256 theo chế độ fail-closed và lọc chống phát lại trước khi vào SQLite / SSE; danh sách thiết bị và nút
  **Thu hồi / Khôi phục** nằm ở tab Cài đặt (bảng `thiet_bi`). Chỉ di chúc LWT tĩnh `ketnoi` vẫn phụ thuộc lớp bảo vệ broker.
- HT27 (tuổi trạng thái, đếm ngược khóa tạm tính theo giờ thiết bị) đã sửa ngày 12/10: tin `trangthai` sống tính tuổi
  theo lúc server nhận, chỉ tin giữ lại mới dùng `t` (`../bao-cao/bang-test.md`). Giờ của sự kiện trong nhật ký vẫn là
  giờ thiết bị `t`, nên với Velxio (đồng hồ chậm ≈ 5 %) giờ hiển thị chậm dần so với đồng hồ treo tường.
- Đổi `THOI_GIAN_KHOA_TAM` trong firmware thì đổi hằng số tương ứng trong `src/lib/hop-dong.ts`.
