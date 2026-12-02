// =============================================================
// Bài 1: Nhấn nút -> relay mở chốt 4 giây -> tự khóa lại
// Board: ESP32 DevKit V1 (30 chân) — giống board nhóm mua
//
// Trên Wokwi:  đèn ĐỎ  = cửa đang khóa (relay nghỉ, COM nối NC)
//              đèn XANH = cửa đang mở  (relay hút, COM nối NO)
// Mạch thật:   thay đèn xanh bằng chốt khóa 12V (nhớ diode 1N5406)
// =============================================================

const int PIN_NUT   = 32;   // nút nhấn, nối xuống GND, dùng điện trở kéo lên bên trong
const int PIN_RELAY = 26;   // chân IN của module relay

// Module relay thật có jumper H/L: đặt H thì HIGH là hút, đặt L thì LOW là hút.
// Nếu thấy đèn xanh sáng ngay khi chưa nhấn nút -> đổi HIGH thành LOW ở dòng dưới.
const int RELAY_HUT  = HIGH;
const int RELAY_NHA  = !RELAY_HUT;

const unsigned long THOI_GIAN_MO = 4000;  // ms — chốt điện không được cấp điện lâu
const unsigned long CHONG_DOI    = 30;    // ms — lọc rung tiếp điểm của nút

bool cuaDangMo = false;
unsigned long lucMo = 0;

// --- Chống dội nút (debounce) -------------------------------------------
// Tiếp điểm cơ khí khi nhấn sẽ "nảy" vài ms: đọc thấy LOW-HIGH-LOW-HIGH...
// Chỉ tin giá trị mới khi nó đứng yên đủ CHONG_DOI ms.
int giaTriOnDinh = HIGH;          // INPUT_PULLUP: không nhấn = HIGH
int lanDocTruoc  = HIGH;
unsigned long lucThayDoi = 0;

bool nutVuaNhan() {
  int doc = digitalRead(PIN_NUT);

  if (doc != lanDocTruoc) {       // vừa có thay đổi -> bấm giờ lại từ đầu
    lanDocTruoc = doc;
    lucThayDoi = millis();
  }

  if (millis() - lucThayDoi >= CHONG_DOI && doc != giaTriOnDinh) {
    giaTriOnDinh = doc;
    return giaTriOnDinh == LOW;   // chỉ báo đúng 1 lần, ở cạnh xuống (lúc vừa nhấn)
  }
  return false;
}

// --- Điều khiển chốt ------------------------------------------------------
void moCua() {
  digitalWrite(PIN_RELAY, RELAY_HUT);
  lucMo = millis();               // nhấn lại khi đang mở thì tính lại 4 giây
  if (!cuaDangMo) Serial.println("[MO]   Chot da mo, tu khoa sau 4 giay");
  cuaDangMo = true;
}

void khoaCua() {
  digitalWrite(PIN_RELAY, RELAY_NHA);
  cuaDangMo = false;
  Serial.println("[KHOA] Chot da khoa");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_NUT, INPUT_PULLUP);

  // ESP32 core 3.x bỏ qua digitalWrite() gọi trước pinMode(), nên phải bật OUTPUT trước
  // rồi ghi mức "nhả" ngay sau đó. (Mạch thật: chọn jumper H để mức mặc định LOW = nhả.)
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_NHA);

  // Lấy trạng thái nút HIỆN TẠI làm mốc. Nếu để mặc định HIGH mà lúc khởi động
  // chân đọc ra LOW thoáng qua, code sẽ tưởng có người nhấn -> cửa tự mở khi có điện lại.
  delay(50);                      // chờ điện trở kéo lên ổn định (chỉ chạy 1 lần lúc khởi động)
  giaTriOnDinh = lanDocTruoc = digitalRead(PIN_NUT);

  Serial.println("Bai 1 — nhan nut xanh de mo cua");
  khoaCua();
}

void loop() {
  // Không dùng delay(): loop chạy hàng nghìn lần mỗi giây,
  // mỗi lần chỉ hỏi "có việc gì cần làm chưa?" rồi đi tiếp.
  if (nutVuaNhan()) {
    moCua();
  }

  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) {
    khoaCua();
  }
}
