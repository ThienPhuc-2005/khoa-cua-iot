"""Vá bản THỬ (KHÔNG phải bản nộp) để giả lập 2 việc không làm được trên Velxio:
  - rút / cắm lại dây cảm biến vân tay (lệnh Serial `rutvt` / `camvt`; giữ qua ESP.restart bằng NVS "thu"),
    cảm biến "rút" thì getImage chờ 1 s rồi trả FINGERPRINT_PACKETRECIEVEERR, verifyPassword chờ 1 s trả false
    — đúng như thư viện Adafruit làm khi không có gói trả lời (DEFAULTTIMEOUT 1000 ms);
  - mất mạng N giây (lệnh Serial `matmang <giay>`): tác vụ mạng cắt TLS đột ngột (không DISCONNECT -> broker
    đăng di chúc offline) và không nối lại tới hết N giây.
Phần còn lại của firmware giữ nguyên từng byte.
Dùng (luôn trên BẢN CHÉP của thư mục firmware, không vá firmware-ban-nop/ thật):
  cp -r ../firmware-ban-nop /tmp/fw-thu && python va-thu.py /tmp/fw-thu/sketch.ino
  cd ../wokwi && python chay-velxio.py /tmp/fw-thu --giay 600 --dieu-khien 8799
Dùng ở bằng chứng firmware-velxio.txt mục 8.3 (mất mạng 130 s) và 8.4 (2 lớp + mất cảm biến vân tay).
Bản đầu chạy trên nop-2.1/2.2 (12/10, khi đó nằm ngoài kho); vòng sửa 2 đưa vào kiem-thu/ và chỉnh điểm chèn
"mất mạng" theo vòng mạng của nop-2.3 (dòng `bool coWifi` thay dòng `mucMang` cũ)."""
import sys

p = sys.argv[1]
s = open(p, encoding="utf-8").read()

ham = r'''
// ===== [VA THU] giả lập rút dây vân tay + mất mạng — CHỈ bản thử (kiem-thu/va-thu.py) =====
volatile unsigned long thuMatMangDen = 0;
int8_t thuVtRut = -1;                     // -1 = chưa đọc NVS
bool thuDocRut() {
  if (thuVtRut < 0) { Preferences t; t.begin("thu", true); thuVtRut = t.getUChar("rut", 0); t.end(); }
  return thuVtRut == 1;
}
void thuDatRut(bool rut) {
  thuVtRut = rut; Preferences t; t.begin("thu", false); t.putUChar("rut", rut); t.end();
  Serial.printf("[VA THU] cam bien van tay %s\n", rut ? "RUT DAY" : "CAM LAI");
}
uint8_t thuGetImage() { if (thuDocRut()) { delay(1000); return FINGERPRINT_PACKETRECIEVEERR; } return van_tay.getImage(); }
bool thuVerify() { if (thuDocRut()) { delay(1000); return false; } return van_tay.verifyPassword(); }
// ===== [VA THU] het =====
'''
thay = [
    ("void hmacSha256(", None),   # chỉ để kiểm vị trí — không dùng
]
diem = "int hmacSha256("
assert s.count(diem) == 1
s = s.replace(diem, ham + "\n" + diem, 1)

cap = [
    ("  if (van_tay.verifyPassword()) doiCoVanTay(true, \"\");", "  if (thuVerify()) doiCoVanTay(true, \"\");"),
    ("  coVanTay = van_tay.verifyPassword();", "  coVanTay = thuVerify();"),
    ("    bool coWifi = WiFi.status() == WL_CONNECTED;\n",
     "    if ((long)(thuMatMangDen - millis()) > 0) {\n"
     "      if (mqtt.connected() || tls.connected()) { tls.stop(); Serial.println(\"[VA THU] cat TLS dot ngot\"); }\n"
     "      mucMang = 1; vTaskDelay(pdMS_TO_TICKS(200)); continue;\n"
     "    }\n"
     "    bool coWifi = WiFi.status() == WL_CONNECTED;\n"),
    ("  } else if (lenh == \"bonho\") {",
     "  } else if (lenh == \"rutvt\") { thuDatRut(true);\n"
     "  } else if (lenh == \"camvt\") { thuDatRut(false);\n"
     "  } else if (lenh.startsWith(\"matmang \")) {\n"
     "    unsigned long g = lenh.substring(8).toInt(); thuMatMangDen = millis() + g * 1000UL;\n"
     "    Serial.printf(\"[VA THU] mat mang %lu giay\\n\", g);\n"
     "  } else if (lenh == \"bonho\") {"),
]
for a, b in cap:
    assert s.count(a) == 1, a
    s = s.replace(a, b)
n = s.count("uint8_t p = van_tay.getImage();")
assert n == 2, n
s = s.replace("uint8_t p = van_tay.getImage();", "uint8_t p = thuGetImage();")
open(p, "w", encoding="utf-8", newline="\n").write(s)
print("da va ban thu:", p)
