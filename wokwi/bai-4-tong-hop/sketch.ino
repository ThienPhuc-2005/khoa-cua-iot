// =============================================================
// Bài 4: Gộp tất cả — thẻ RFID + vân tay + nút Exit, thêm 3 lớp an ninh:
//   1. Thẻ MASTER: quẹt -> 10 giây quản trị, quẹt thẻ nào thì thêm/xóa thẻ đó
//   2. Danh sách thẻ lưu trong NVS (bộ nhớ flash) -> mất điện không mất
//   3. Sai 5 lần liên tiếp (thẻ hoặc vân tay) -> khóa tạm 30 giây
//
// Lệnh Serial (vân tay, như Bài 3): dk <id> | xoa <id> | ds
// Lệnh Serial (thẻ):                 the (liệt kê) | xoathe (xóa hết thẻ)
// Lệnh Serial khác:                  reset (khởi động lại, để thấy NVS còn giữ thẻ)
// =============================================================
#include <SPI.h>
#include <MFRC522.h>
#include <Adafruit_Fingerprint.h>
#include <Preferences.h>

// --- Chân (khớp sơ đồ chân chung của đồ án) ---------------------------------
const int PIN_NUT    = 32;
const int PIN_RELAY  = 26;
const int PIN_COI    = 25;
const int PIN_RC_SS  = 5;
const int PIN_RC_RST = 27;
const int PIN_VT_RX  = 16;   // vân tay: ESP32 nhận <- TX cảm biến
const int PIN_VT_TX  = 17;   // vân tay: ESP32 gửi  -> RX cảm biến

const int RELAY_HUT = HIGH;
const int RELAY_NHA = !RELAY_HUT;

// --- Thời gian ---------------------------------------------------------------
const unsigned long THOI_GIAN_MO     = 4000;
const unsigned long CHONG_DOI        = 30;
const unsigned long NGHI_QUET_THE    = 1000;
const unsigned long CHU_KY_QUET_VT   = 100;
const unsigned long THOI_GIAN_QUAN_TRI = 10000;  // chế độ thêm/xóa thẻ kéo dài 10 giây
const unsigned long THOI_GIAN_KHOA_TAM = 30000;  // sai quá nhiều -> khóa 30 giây
const int SAI_TOI_DA = 5;
const unsigned long CHO_NGON_TOI_DA  = 10000;

// --- Thẻ ---------------------------------------------------------------------
// Thẻ MASTER chỉ dùng để quản trị, KHÔNG mở cửa. Đồ án thật: đổi thành UID thẻ của nhóm.
const uint8_t THE_MASTER[4] = {0xA1, 0xB2, 0xC3, 0xD4};
const int SO_THE_TOI_DA = 20;

uint8_t danhSachThe[SO_THE_TOI_DA][4];
int soThe = 0;

MFRC522 rfid(PIN_RC_SS, PIN_RC_RST);
Adafruit_Fingerprint van_tay(&Serial2);
Preferences boNho;            // NVS: vùng flash dạng "khóa -> giá trị", giữ được khi mất điện

// --- Trạng thái ---------------------------------------------------------------
enum CheDo { THUONG, QUAN_TRI, KHOA_TAM };
CheDo cheDo = THUONG;
unsigned long lucVaoCheDo = 0;
int soLanSai = 0;

bool cuaDangMo = false;
unsigned long lucMo = 0;
unsigned long lucQuetTheGanNhat = 0;
unsigned long lucQuetVtGanNhat = 0;
bool choNhacNgon = false;
bool coVanTay = false;        // cảm biến vân tay có trả lời lúc khởi động không
String dongLenh;

// ============================================================================
// Nút, còi, chốt — giống các bài trước
// ============================================================================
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

void coiDung()    { tone(PIN_COI, 2000, 120); }
void coiSai()     { tone(PIN_COI, 300, 700); }
void coiQuanTri() { tone(PIN_COI, 1200, 400); }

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

// ============================================================================
// Đếm sai và khóa tạm
// ============================================================================
void moThanhCong(const char* lyDo) {
  soLanSai = 0;                               // đúng 1 lần là xóa số lần sai
  coiDung();
  moCua(lyDo);
}

void ghiNhanSai(const char* lyDo) {
  soLanSai++;
  coiSai();
  Serial.printf("[TU CHOI] %s (sai %d/%d)\n", lyDo, soLanSai, SAI_TOI_DA);
  if (soLanSai >= SAI_TOI_DA) {
    cheDo = KHOA_TAM;
    lucVaoCheDo = millis();
    Serial.printf("[KHOA TAM] Sai %d lan lien tiep -> tu choi moi the/van tay trong %lu giay\n",
                  SAI_TOI_DA, THOI_GIAN_KHOA_TAM / 1000);
  }
}

// ============================================================================
// Danh sách thẻ trong NVS
// ============================================================================
void napDanhSachThe() {
  // false = đọc-ghi. Mở "chỉ đọc" lần đầu (vùng "khoacua" chưa tồn tại) sẽ báo lỗi NOT_FOUND
  boNho.begin("khoacua", false);
  size_t n = boNho.isKey("the") ? boNho.getBytesLength("the") : 0;   // lần đầu chưa có khóa "the"
  soThe = min((int)(n / 4), SO_THE_TOI_DA);
  if (soThe > 0) boNho.getBytes("the", danhSachThe, soThe * 4);
  boNho.end();
}

void luuDanhSachThe() {
  boNho.begin("khoacua", false);
  if (soThe > 0) boNho.putBytes("the", danhSachThe, soThe * 4);
  else boNho.remove("the");
  boNho.end();
}

int timThe(const uint8_t uid[4]) {
  for (int i = 0; i < soThe; i++)
    if (memcmp(danhSachThe[i], uid, 4) == 0) return i;   // so 4 byte, không cần đổi ra chuỗi
  return -1;
}

void inUid(const uint8_t uid[4]) {
  Serial.printf("%02X:%02X:%02X:%02X", uid[0], uid[1], uid[2], uid[3]);
}

// Chế độ quản trị: thẻ đã có thì xóa, chưa có thì thêm
void themHoacXoaThe(const uint8_t uid[4]) {
  int i = timThe(uid);
  if (i >= 0) {
    memmove(danhSachThe[i], danhSachThe[i + 1], (soThe - i - 1) * 4);
    soThe--;
    Serial.print("[QUAN TRI] Da XOA the "); inUid(uid);
  } else if (soThe < SO_THE_TOI_DA) {
    memcpy(danhSachThe[soThe++], uid, 4);
    Serial.print("[QUAN TRI] Da THEM the "); inUid(uid);
  } else {
    Serial.println("[QUAN TRI] Danh sach day!");
    return;
  }
  luuDanhSachThe();
  Serial.printf(" (con %d the)\n", soThe);
  coiQuanTri();
  cheDo = THUONG;                             // mỗi lần quản trị chỉ thêm/xóa 1 thẻ
}

// ============================================================================
// Đọc thẻ (như Bài 2, nhưng trả về 4 byte thay vì chuỗi)
// ============================================================================
bool docTheMoi(uint8_t uid[4]) {
  if (millis() - lucQuetTheGanNhat < NGHI_QUET_THE) return false;
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return false;
  bool du4Byte = rfid.uid.size == 4;
  if (du4Byte) memcpy(uid, rfid.uid.uidByte, 4);
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  lucQuetTheGanNhat = millis();
  if (!du4Byte) Serial.println("Chi ho tro the UID 4 byte");
  return du4Byte;
}

void xuLyThe(const uint8_t uid[4]) {
  Serial.print("Quet the "); inUid(uid); Serial.println();
  bool laMaster = memcmp(uid, THE_MASTER, 4) == 0;

  if (cheDo == KHOA_TAM) { coiSai(); Serial.println("[KHOA TAM] Dang khoa tam, thu lai sau"); return; }

  if (laMaster) {
    cheDo = QUAN_TRI;
    lucVaoCheDo = millis();
    coiQuanTri();
    Serial.printf("[QUAN TRI] Quet the can them/xoa trong %lu giay\n", THOI_GIAN_QUAN_TRI / 1000);
    return;
  }
  if (cheDo == QUAN_TRI) { themHoacXoaThe(uid); return; }

  if (timThe(uid) >= 0) moThanhCong("The hop le");
  else ghiNhanSai("The khong co trong danh sach");
}

// ============================================================================
// Vân tay (như Bài 3)
// ============================================================================
int quetVanTay() {
  if (!coVanTay || millis() - lucQuetVtGanNhat < CHU_KY_QUET_VT) return -1;
  lucQuetVtGanNhat = millis();
  uint8_t p = van_tay.getImage();
  if (choNhacNgon) { if (p == FINGERPRINT_NOFINGER) choNhacNgon = false; return -1; }
  if (p != FINGERPRINT_OK) return -1;
  choNhacNgon = true;
  if (van_tay.image2Tz(1) != FINGERPRINT_OK) return 0;
  if (van_tay.fingerSearch() != FINGERPRINT_OK) return 0;
  return van_tay.fingerID;
}

void xuLyVanTay(int id) {
  if (cheDo == KHOA_TAM) { coiSai(); Serial.println("[KHOA TAM] Dang khoa tam, thu lai sau"); return; }
  if (id > 0) {
    Serial.printf("Van tay ID %d (do tin cay %d)\n", id, van_tay.confidence);
    moThanhCong("Van tay hop le");
  } else {
    ghiNhanSai("Van tay khong co trong kho");
  }
}

bool choCamBien(uint8_t muonGi) {
  unsigned long batDau = millis();
  while (millis() - batDau < CHO_NGON_TOI_DA) {
    if (van_tay.getImage() == muonGi) return true;
    delay(50);
  }
  return false;
}

void dangKyVanTay(int id) {
  if (cuaDangMo) khoaCua();
  Serial.printf("[DK] Dang ky ID %d. Dat ngon tay len cam bien...\n", id);
  if (!choCamBien(FINGERPRINT_OK) || van_tay.image2Tz(1) != FINGERPRINT_OK) { Serial.println("[DK] Huy"); return; }
  Serial.println("[DK] Nhac ngon ra...");
  if (!choCamBien(FINGERPRINT_NOFINGER)) { Serial.println("[DK] Huy"); return; }
  Serial.println("[DK] Dat LAI cung ngon do...");
  if (!choCamBien(FINGERPRINT_OK) || van_tay.image2Tz(2) != FINGERPRINT_OK) { Serial.println("[DK] Huy"); return; }
  if (van_tay.createModel() != FINGERPRINT_OK) { Serial.println("[DK] 2 lan quet khong khop"); coiSai(); return; }
  if (van_tay.storeModel(id) != FINGERPRINT_OK) { Serial.println("[DK] Loi luu"); return; }
  Serial.printf("[DK] Xong! Da luu vao ID %d\n", id);
  coiQuanTri();
  choNhacNgon = true;
}

// ============================================================================
// Lệnh Serial
// ============================================================================
void xuLyLenh(String lenh) {
  lenh.trim();
  if (lenh.startsWith("dk ")) {
    int id = lenh.substring(3).toInt();
    if (coVanTay && id >= 1 && id < 300) dangKyVanTay(id); else Serial.println("ID 1..299, can cam bien van tay");
  } else if (lenh.startsWith("xoa ")) {
    Serial.println(van_tay.deleteModel(lenh.substring(4).toInt()) == FINGERPRINT_OK ? "[XOA] Da xoa" : "[XOA] Loi");
  } else if (lenh == "ds") {
    van_tay.getTemplateCount();
    Serial.printf("[DS] Dang luu %d van tay\n", van_tay.templateCount);
  } else if (lenh == "the") {
    Serial.printf("[THE] %d the trong NVS:\n", soThe);
    for (int i = 0; i < soThe; i++) { Serial.print("  "); inUid(danhSachThe[i]); Serial.println(); }
  } else if (lenh == "xoathe") {
    soThe = 0; luuDanhSachThe();
    Serial.println("[THE] Da xoa het the");
  } else if (lenh == "reset") {
    Serial.println("[RESET] Khoi dong lai (giong mat dien roi co dien lai)...");
    delay(100);
    ESP.restart();
  } else if (lenh.length() > 0) {
    Serial.println("Lenh: dk <id> | xoa <id> | ds | the | xoathe | reset");
  }
}

void docSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') { xuLyLenh(dongLenh); dongLenh = ""; }
    else dongLenh += c;
  }
}

// ============================================================================
void setup() {
  Serial.begin(115200);
  pinMode(PIN_NUT, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_NHA);
  delay(50);
  giaTriOnDinh = lanDocTruoc = digitalRead(PIN_NUT);

  SPI.begin();
  rfid.PCD_Init();

  Serial2.begin(57600, SERIAL_8N1, PIN_VT_RX, PIN_VT_TX);   // chỉ rõ chân (xem Bài 3)
  van_tay.begin(57600);
  delay(100);
  coVanTay = van_tay.verifyPassword();
  if (coVanTay) {
    van_tay.getTemplateCount();
    Serial.printf("Van tay OK: %d mau\n", van_tay.templateCount);
  } else {
    Serial.println("KHONG thay cam bien van tay — chi dung the + nut Exit");
  }

  napDanhSachThe();
  Serial.printf("Doc NVS: %d the da luu\n", soThe);
  Serial.println("Bai 4 — the / van tay / nut Exit. Quet the MASTER de them/xoa the.");
  khoaCua();
}

void loop() {
  // 1) Hết hạn chế độ quản trị / khóa tạm
  if (cheDo == QUAN_TRI && millis() - lucVaoCheDo >= THOI_GIAN_QUAN_TRI) {
    cheDo = THUONG;
    Serial.println("[QUAN TRI] Het gio, quay ve binh thuong");
  }
  if (cheDo == KHOA_TAM && millis() - lucVaoCheDo >= THOI_GIAN_KHOA_TAM) {
    cheDo = THUONG;
    soLanSai = 0;
    Serial.println("[KHOA TAM] Het khoa tam");
  }

  // 2) Thẻ
  uint8_t uid[4];
  if (docTheMoi(uid)) xuLyThe(uid);

  // 3) Vân tay
  int id = quetVanTay();
  if (id >= 0) xuLyVanTay(id);

  // 4) Nút Exit — LUÔN mở được, kể cả đang khóa tạm (an toàn khi cháy, kẹt người bên trong)
  if (nutVuaNhan()) {
    coiDung();
    moCua("Nut Exit ben trong");
  }

  // 5) Lệnh quản trị qua Serial
  docSerial();

  // 6) Hết giờ thì tự khóa
  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) khoaCua();
}
