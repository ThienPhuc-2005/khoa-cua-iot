// =============================================================
// Bài 3: Quét vân tay đúng -> mở chốt 4 giây. Sai -> còi báo.
// Giữ khung Bài 2 (nút Exit + relay + còi), thay RC522 bằng AS608.
//
// AS608 nói chuyện qua UART (Serial2), 57600 baud, theo gói tin EF 01...
// Thư viện Adafruit Fingerprint lo phần gói tin; code này chỉ gọi hàm.
//
// Đăng ký / xóa vân tay: gõ vào Serial Monitor
//   dk 2    -> đăng ký vân tay mới vào ID 2 (đặt ngón 2 lần)
//   xoa 2   -> xóa ID 2
//   ds      -> đếm số vân tay đã lưu
// =============================================================
#include <Adafruit_Fingerprint.h>

// --- Chân -----------------------------------------------------------------
const int PIN_NUT   = 32;
const int PIN_RELAY = 26;
const int PIN_COI   = 25;
const int PIN_VT_RX = 16;   // ESP32 nhận  <- TX cảm biến
const int PIN_VT_TX = 17;   // ESP32 gửi   -> RX cảm biến

const int RELAY_HUT = HIGH;
const int RELAY_NHA = !RELAY_HUT;

const unsigned long THOI_GIAN_MO  = 4000;
const unsigned long CHONG_DOI     = 30;
const unsigned long CHU_KY_QUET   = 100;    // hỏi cảm biến 10 lần/giây là đủ nhanh
const unsigned long CHO_NGON_TOI_DA = 10000; // lúc đăng ký: chờ đặt ngón tối đa 10 giây

Adafruit_Fingerprint van_tay(&Serial2);

bool cuaDangMo = false;
unsigned long lucMo = 0;
unsigned long lucQuetGanNhat = 0;
bool choNhacNgon = false;      // vừa xử lý 1 ngón -> chờ nhấc ra mới quét tiếp
String dongLenh;               // chữ đang gõ trong Serial Monitor

// --- Nút (giống Bài 1) ----------------------------------------------------
int giaTriOnDinh = HIGH, lanDocTruoc = HIGH;
unsigned long lucThayDoi = 0;

bool nutVuaNhan() {
  int doc = digitalRead(PIN_NUT);
  if (doc != lanDocTruoc) { lanDocTruoc = doc; lucThayDoi = millis(); }
  if (millis() - lucThayDoi >= CHONG_DOI && doc != giaTriOnDinh) {
    giaTriOnDinh = doc;
    return giaTriOnDinh == LOW;
  }
  return false;
}

// --- Còi và chốt (giống Bài 2) ---------------------------------------------
void coiDung() { tone(PIN_COI, 2000, 120); }
void coiSai()  { tone(PIN_COI, 300, 700); }

void moCua(const char* lyDo) {
  digitalWrite(PIN_RELAY, RELAY_HUT);
  lucMo = millis();
  cuaDangMo = true;
  Serial.print("[MO]   ");
  Serial.println(lyDo);
}

void khoaCua() {
  digitalWrite(PIN_RELAY, RELAY_NHA);
  cuaDangMo = false;
  Serial.println("[KHOA] Chot da khoa");
}

// --- Vân tay: quét để mở cửa (không chặn chương trình) -----------------------
// Trả về: -1 = không có ngón / chưa tới lượt quét, 0 = ngón lạ, >0 = ID tìm thấy
int quetVanTay() {
  if (millis() - lucQuetGanNhat < CHU_KY_QUET) return -1;
  lucQuetGanNhat = millis();

  uint8_t p = van_tay.getImage();            // 1) chụp ảnh ngón tay
  if (choNhacNgon) {                         // chờ người dùng nhấc ngón cũ ra
    if (p == FINGERPRINT_NOFINGER) choNhacNgon = false;
    return -1;
  }
  if (p != FINGERPRINT_OK) return -1;        // chưa có ngón nào
  choNhacNgon = true;

  if (van_tay.image2Tz(1) != FINGERPRINT_OK) return 0;   // 2) ảnh -> đặc trưng
  if (van_tay.fingerSearch() != FINGERPRINT_OK) return 0; // 3) tìm trong kho mẫu
  return van_tay.fingerID;
}

// --- Vân tay: đăng ký (CÓ chặn chương trình, chỉ dùng lúc quản trị) ------------
// Chờ tới khi getImage() trả về `muonGi`, hoặc hết giờ
bool choCamBien(uint8_t muonGi) {
  unsigned long batDau = millis();
  while (millis() - batDau < CHO_NGON_TOI_DA) {
    if (van_tay.getImage() == muonGi) return true;
    delay(50);
  }
  return false;
}

void dangKy(int id) {
  if (cuaDangMo) khoaCua();                  // đang đăng ký thì không để cửa mở
  Serial.printf("[DK] Dang ky ID %d. Dat ngon tay len cam bien...\n", id);
  if (!choCamBien(FINGERPRINT_OK))        { Serial.println("[DK] Het gio, huy"); return; }
  if (van_tay.image2Tz(1) != FINGERPRINT_OK) { Serial.println("[DK] Anh xau, huy"); return; }

  Serial.println("[DK] Nhac ngon ra...");
  if (!choCamBien(FINGERPRINT_NOFINGER))  { Serial.println("[DK] Het gio, huy"); return; }

  Serial.println("[DK] Dat LAI cung ngon do...");
  if (!choCamBien(FINGERPRINT_OK))        { Serial.println("[DK] Het gio, huy"); return; }
  if (van_tay.image2Tz(2) != FINGERPRINT_OK) { Serial.println("[DK] Anh xau, huy"); return; }

  uint8_t p = van_tay.createModel();        // ghép 2 lần quét thành 1 mẫu
  if (p == FINGERPRINT_ENROLLMISMATCH)    { Serial.println("[DK] 2 lan quet khong khop, huy"); coiSai(); return; }
  if (p != FINGERPRINT_OK)                { Serial.println("[DK] Loi ghep mau"); return; }
  if (van_tay.storeModel(id) != FINGERPRINT_OK) { Serial.println("[DK] Loi luu"); return; }

  Serial.printf("[DK] Xong! Da luu vao ID %d\n", id);
  coiDung();
  choNhacNgon = true;                        // ngón vẫn đang đặt -> đừng mở cửa ngay
}

// --- Lệnh gõ trong Serial Monitor ---------------------------------------------
void xuLyLenh(String lenh) {
  lenh.trim();
  if (lenh.startsWith("dk ")) {
    int id = lenh.substring(3).toInt();
    if (id >= 1 && id < 300) dangKy(id); else Serial.println("ID phai tu 1 den 299");
  } else if (lenh.startsWith("xoa ")) {
    int id = lenh.substring(4).toInt();
    Serial.println(van_tay.deleteModel(id) == FINGERPRINT_OK ? "[XOA] Da xoa" : "[XOA] Loi");
  } else if (lenh == "ds") {
    van_tay.getTemplateCount();
    Serial.printf("[DS] Dang luu %d van tay\n", van_tay.templateCount);
  } else if (lenh.length() > 0) {
    Serial.println("Lenh: dk <id> | xoa <id> | ds");
  }
}

void docSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') { xuLyLenh(dongLenh); dongLenh = ""; }
    else dongLenh += c;
  }
}

// --------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  pinMode(PIN_NUT, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_NHA);
  delay(50);
  giaTriOnDinh = lanDocTruoc = digitalRead(PIN_NUT);

  // PHẢI chỉ rõ chân: ESP32 core 3.x đổi chân mặc định của Serial2 thành RX=4, TX=25
  // (TX=25 còn trùng chân còi!). begin() của thư viện giữ nguyên chân đã đặt ở đây.
  Serial2.begin(57600, SERIAL_8N1, PIN_VT_RX, PIN_VT_TX);
  van_tay.begin(57600);
  delay(100);
  if (van_tay.verifyPassword()) {
    van_tay.getParameters();
    van_tay.getTemplateCount();
    Serial.printf("Cam bien van tay OK: suc chua %d, dang luu %d mau\n",
                  van_tay.capacity, van_tay.templateCount);
  } else {
    Serial.println("KHONG thay cam bien van tay! Kiem tra day TX/RX (dao cheo) va nguon.");
  }

  Serial.println("Bai 3 — dat ngon tay de mo cua. Go 'dk 2' de dang ky ngon moi.");
  khoaCua();
}

void loop() {
  // 1) Vân tay
  int id = quetVanTay();
  if (id > 0) {
    Serial.printf("Van tay ID %d (do tin cay %d)\n", id, van_tay.confidence);
    coiDung();
    moCua("Van tay hop le");
  } else if (id == 0) {
    coiSai();
    Serial.println("[TU CHOI] Van tay khong co trong kho");
  }

  // 2) Nút Exit bên trong
  if (nutVuaNhan()) {
    coiDung();
    moCua("Nut Exit ben trong");
  }

  // 3) Lệnh quản trị qua Serial
  docSerial();

  // 4) Hết giờ thì tự khóa
  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) {
    khoaCua();
  }
}
