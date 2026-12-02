// =============================================================
// Bài 2: Quẹt thẻ RFID đúng -> mở chốt 4 giây. Sai -> còi báo.
// Giữ nguyên Bài 1 (nút + relay), thêm RC522 và buzzer.
//
// Nút xanh lúc này đóng vai NÚT EXIT (mở cửa từ bên trong).
// =============================================================
#include <SPI.h>
#include <MFRC522.h>

// --- Chân -----------------------------------------------------------------
const int PIN_NUT    = 32;
const int PIN_RELAY  = 26;
const int PIN_COI    = 25;
const int PIN_RC_SS  = 5;    // RC522 chân SDA (thực chất là chân chọn chip SPI)
const int PIN_RC_RST = 27;
// SCK=18, MOSI=23, MISO=19 là chân SPI mặc định của ESP32, SPI.begin() tự dùng.

const int RELAY_HUT = HIGH;            // xem giải thích jumper H/L ở Bài 1
const int RELAY_NHA = !RELAY_HUT;

const unsigned long THOI_GIAN_MO = 4000;
const unsigned long CHONG_DOI    = 30;
const unsigned long NGHI_GIUA_2_LAN_QUET = 1000;  // giữ thẻ trên đầu đọc không bị tính nhiều lần

// --- Danh sách thẻ được phép ---------------------------------------------
// Thẻ XANH DƯƠNG trên Wokwi có UID đặt trong diagram.json (thuộc tính "uid").
// Muốn thêm thẻ khác: quẹt thử, đọc UID in ra Serial, chép vào đây.
const char* THE_HOP_LE[] = {
  "A1:B2:C3:D4",   // Thẻ xanh dương — "Nguyễn Văn A"
};
const int SO_THE = sizeof(THE_HOP_LE) / sizeof(THE_HOP_LE[0]);

MFRC522 rfid(PIN_RC_SS, PIN_RC_RST);

bool cuaDangMo = false;
unsigned long lucMo = 0;
unsigned long lucQuetGanNhat = 0;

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

// --- Còi ------------------------------------------------------------------
// tone(chân, tần số, thời gian) KHÔNG chặn chương trình: còi tự tắt khi hết giờ.
void coiDung() { tone(PIN_COI, 2000, 120); }   // "bíp" cao, ngắn
void coiSai()  { tone(PIN_COI, 300, 700); }    // "bùuu" trầm, dài

// --- Chốt -----------------------------------------------------------------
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

// --- RFID -----------------------------------------------------------------
// Đổi 4 byte UID thành chuỗi "A1:B2:C3:D4" để dễ in và so sánh
String uidThanhChuoi(const MFRC522::Uid& uid) {
  String s;
  for (byte i = 0; i < uid.size; i++) {
    if (i > 0) s += ':';
    if (uid.uidByte[i] < 0x10) s += '0';
    s += String(uid.uidByte[i], HEX);
  }
  s.toUpperCase();
  return s;
}

bool laTheHopLe(const String& uid) {
  for (int i = 0; i < SO_THE; i++) {
    if (uid == THE_HOP_LE[i]) return true;
  }
  return false;
}

// Trả về chuỗi UID nếu vừa có thẻ mới, chuỗi rỗng nếu không có gì
String docTheMoi() {
  if (millis() - lucQuetGanNhat < NGHI_GIUA_2_LAN_QUET) return "";
  if (!rfid.PICC_IsNewCardPresent()) return "";   // có thẻ nào trong vùng sóng không?
  if (!rfid.PICC_ReadCardSerial())   return "";   // đọc được UID không?

  String uid = uidThanhChuoi(rfid.uid);
  rfid.PICC_HaltA();        // bảo thẻ "ngủ" để không bị đọc lặp
  rfid.PCD_StopCrypto1();
  lucQuetGanNhat = millis();
  return uid;
}

// --------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);

  pinMode(PIN_NUT, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);            // pinMode trước, digitalWrite sau (xem Bài 1)
  digitalWrite(PIN_RELAY, RELAY_NHA);
  delay(50);
  giaTriOnDinh = lanDocTruoc = digitalRead(PIN_NUT);   // tránh tự mở cửa lúc khởi động

  SPI.begin();
  rfid.PCD_Init();

  Serial.println("Bai 2 — quet the de mo cua");
  Serial.println("Wokwi: bam vao dau doc RC522 de chon the, roi bam the de quet");
  khoaCua();
}

void loop() {
  // 1) Quẹt thẻ
  String uid = docTheMoi();
  if (uid.length() > 0) {
    Serial.print("Quet the UID = ");
    Serial.println(uid);

    if (laTheHopLe(uid)) {
      coiDung();
      moCua("The hop le");
    } else {
      coiSai();
      Serial.println("[TU CHOI] The khong co trong danh sach");
    }
  }

  // 2) Nút Exit bên trong
  if (nutVuaNhan()) {
    coiDung();
    moCua("Nut Exit ben trong");
  }

  // 3) Hết giờ thì tự khóa
  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) {
    khoaCua();
  }
}
