// =============================================================
// Bài 6: Bài 5 + màn TFT — người đứng ở cửa thấy được chuyện gì đang xảy ra
//   - Ô trạng thái lớn: DA KHOA / DANG MO / KHOA TAM (đếm ngược) / QUAN TRI (đếm ngược)
//   - Sự kiện gần nhất (giờ, loại, thẻ/vân tay, lý do) — lấy đúng từ ghiNhatKy() của Bài 5
//   - Số lần sai, số thẻ, số vân tay; chấm báo mạng MQTT/WiFi; đồng hồ giờ Việt Nam
// Mạch thật: ST7735 1.8" 128x160. Velxio chỉ có ILI9341 240x320 -> bản Velxio (`#define VELXIO`,
// sang-velxio.py tự thêm) dùng ILI9341 nhưng chỉ vẽ trong khung 128x160 ở góc trên trái.
// Mọi thứ còn lại giữ nguyên Bài 5 (MQTT, hợp đồng tin: khoa-cua/mqtt/README.md).
//
// Lệnh Serial: dk <id> | xoa <id> | ds | the | xoathe | reset
// =============================================================
#include <SPI.h>
#include <MFRC522.h>
#include <Adafruit_Fingerprint.h>
#include <Preferences.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include <Adafruit_GFX.h>
#ifdef VELXIO
#include <Adafruit_ILI9341.h>
#else
#include <Adafruit_ST7735.h>
#endif

// --- Mạng (MỚI) ---------------------------------------------------------------
// Wokwi/Velxio: mạng ảo có sẵn, không mật khẩu. Mạch thật: điền WiFi nhà mình.
// Phải là #define tên có chữ SSID: Velxio chỉ tự đổi sang mạng ảo của nó khi thấy dạng này
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_PASS ""
const char* MQTT_MAY  = "broker.hivemq.com";  // broker công cộng: ai biết topic cũng đọc/gửi được
const int   MQTT_CONG = 1883;
const char* GOC_TOPIC = "khoacua/nhom3-a7f2/cua-chinh";   // ĐỔI "nhom3-a7f2" thành chuỗi riêng của nhóm
const char* PHIEN_BAN = "bai6-1.0";
const unsigned long CHO_THU_LAI_MQTT = 5000;  // nối MQTT hỏng thì 5 giây sau thử lại
// Lệnh từ xa tới mà quá 8 giây loop() chưa làm (đang bận, vd đăng ký vân tay) thì BỎ: dashboard chờ
// 10 giây rồi báo "không trả lời" — làm muộn hơn là mở cửa lúc người dùng đã tưởng lệnh hỏng.
const unsigned long HAN_LENH = 8000;

// --- Chân (khớp sơ đồ chân chung của đồ án) ---------------------------------
const int PIN_NUT    = 32;
const int PIN_RELAY  = 26;
const int PIN_COI    = 25;
const int PIN_RC_SS  = 5;
const int PIN_RC_RST = 27;
const int PIN_VT_RX  = 16;   // vân tay: ESP32 nhận <- TX cảm biến
const int PIN_VT_TX  = 17;   // vân tay: ESP32 gửi  -> RX cảm biến
const int PIN_TFT_CS  = 15;  // màn TFT dùng chung SPI (SCK 18, MOSI 23) với RC522, khác chân CS
const int PIN_TFT_DC  = 2;
const int PIN_TFT_RST = 4;

const int RELAY_HUT = HIGH;
const int RELAY_NHA = !RELAY_HUT;

// --- Thời gian ---------------------------------------------------------------
const unsigned long THOI_GIAN_MO     = 4000;
const unsigned long CHONG_DOI        = 30;
const unsigned long NGHI_QUET_THE    = 1000;
const unsigned long CHU_KY_QUET_VT   = 100;
const unsigned long THOI_GIAN_QUAN_TRI = 10000;
const unsigned long THOI_GIAN_KHOA_TAM = 30000;
const int SAI_TOI_DA = 5;
const unsigned long CHO_NGON_TOI_DA  = 10000;

// --- Thẻ ---------------------------------------------------------------------
const uint8_t THE_MASTER[4] = {0xA1, 0xB2, 0xC3, 0xD4};
const int SO_THE_TOI_DA = 20;

uint8_t danhSachThe[SO_THE_TOI_DA][4];
int soThe = 0;

MFRC522 rfid(PIN_RC_SS, PIN_RC_RST);
Adafruit_Fingerprint van_tay(&Serial2);
Preferences boNho;
#ifdef VELXIO
Adafruit_ILI9341 tft(PIN_TFT_CS, PIN_TFT_DC, PIN_TFT_RST);   // Velxio chỉ có ILI9341
#else
Adafruit_ST7735 tft(PIN_TFT_CS, PIN_TFT_DC, PIN_TFT_RST);    // mạch thật: ST7735 1.8"
#endif

// --- Trạng thái ---------------------------------------------------------------
enum CheDo { THUONG, QUAN_TRI, KHOA_TAM };
const char* TEN_CHE_DO[] = {"thuong", "quan_tri", "khoa_tam"};
CheDo cheDo = THUONG;
// Ảnh chụp những gì màn TFT đang hiện (Bài 6). Phải khai báo ở đây, trước mọi hàm: Arduino tự sinh
// khai báo hàm lên đầu file, hàm nhận AnhMan& mà struct khai báo sau là lỗi "does not name a type".
struct AnhMan { int mang; bool mo; int cheDo; int giayCon; int sai; int soThe; int soVt; long phut; };
unsigned long lucVaoCheDo = 0;
int soLanSai = 0;

bool cuaDangMo = false;
unsigned long lucMo = 0;
unsigned long lucQuetTheGanNhat = 0;
unsigned long lucQuetVtGanNhat = 0;
bool choNhacNgon = false;
bool coVanTay = false;
String dongLenh;

// ============================================================================
// MQTT (MỚI) — phần chung giữa loop() và tác vụ mạng: 2 hàng đợi + 1 cờ
// ============================================================================
enum Kenh : uint8_t { NHAT_KY, CANH_BAO, TRANG_THAI, PHAN_HOI };
const char* TEN_KENH[] = {"nhatky", "canhbao", "trangthai", "phanhoi"};

struct TinGui  { uint32_t so; Kenh kenh; char json[300]; };          // loop() -> tác vụ mạng
struct LenhDen { unsigned long luc; char id[24]; char lenh[16]; };     // tác vụ mạng -> loop()

QueueHandle_t hangGui;               // 30 tin = bộ đệm khi mất mạng
SemaphoreHandle_t khoaHang;          // giữ vài micro giây khi vứt/lấy tin — KHÔNG giữ lúc gửi mạng
uint32_t soTin = 0;                  // đánh số mỗi tin xếp hàng, để tác vụ mạng nhận ra tin của mình
QueueHandle_t hangLenh;
volatile bool canGuiTrangThai = false;   // tác vụ mạng bật khi vừa nối MQTT
volatile uint8_t mucMang = 0;            // 0 mất WiFi, 1 có WiFi chưa MQTT, 2 đã nối MQTT — cho màn

uint32_t soLanBat = 0;               // lần khởi động thứ mấy (NVS)
uint32_t stt = 0;                    // số thứ tự sự kiện trong lần khởi động này

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// Bỏ tin vào hàng đợi, KHÔNG chờ. Hàng đầy (mất mạng lâu) -> vứt tin cũ nhất.
void xepHang(Kenh kenh, JsonDocument& doc) {
  TinGui tin;
  tin.so = ++soTin;
  tin.kenh = kenh;
  if (measureJson(doc) >= sizeof(tin.json)) { Serial.println("[MQTT] Tin qua dai, bo"); return; }
  serializeJson(doc, tin.json, sizeof(tin.json));
  xSemaphoreTake(khoaHang, portMAX_DELAY);
  if (xQueueSend(hangGui, &tin, 0) != pdTRUE) {
    TinGui cu;
    xQueueReceive(hangGui, &cu, 0);
    xQueueSend(hangGui, &tin, 0);
  }
  xSemaphoreGive(khoaHang);
}

void datGio(JsonDocument& doc) {
  time_t bayGio = time(nullptr);
  if (bayGio > 1700000000) doc["t"] = (uint32_t)bayGio;   // đã có giờ NTP
  else doc["t"] = nullptr;                                 // chưa có -> null, dashboard dùng giờ nhận
}

void manHinhSuKien(const char* suKien, const char* cach, const char* ma, const char* lyDo);

// Một sự kiện = 1 tin "nhatky" (+ 1 bản "canhbao" nếu đáng lo). cach/ma có thể nullptr.
void ghiNhatKy(const char* suKien, const char* cach, const char* ma, const char* lyDo, bool canhBao = false) {
  JsonDocument doc;
  doc["boot"] = soLanBat;
  doc["stt"] = ++stt;
  datGio(doc);
  doc["su_kien"] = suKien;
  if (cach) doc["cach"] = cach;
  if (ma) doc["ma"] = ma;
  if (lyDo) doc["lydo"] = lyDo;
  doc["sai"] = soLanSai;
  xepHang(NHAT_KY, doc);
  if (canhBao) xepHang(CANH_BAO, doc);
  manHinhSuKien(suKien, cach, ma, lyDo);   // MỚI Bài 6: sự kiện nào lên MQTT thì cũng lên màn
}

void guiTrangThai() {
  JsonDocument doc;
  datGio(doc);
  doc["boot"] = soLanBat;
  doc["cua"] = cuaDangMo ? "mo" : "khoa";
  doc["che_do"] = TEN_CHE_DO[cheDo];
  doc["sai"] = soLanSai;
  doc["so_the"] = soThe;
  doc["van_tay"] = coVanTay;
  doc["so_van_tay"] = coVanTay ? van_tay.templateCount : 0;
  if (WiFi.status() == WL_CONNECTED) {    // chưa nối WiFi thì bỏ 2 trường này
    doc["ip"] = WiFi.localIP().toString();
    doc["rssi"] = WiFi.RSSI();
  }
  doc["fw"] = PHIEN_BAN;
  xepHang(TRANG_THAI, doc);
}

void phanHoi(const char* id, bool ok, const char* lyDo) {
  JsonDocument doc;
  doc["id"] = id;
  doc["ok"] = ok;
  doc["lydo"] = lyDo;
  datGio(doc);
  xepHang(PHAN_HOI, doc);
}

// Trạng thái là "ảnh chụp": cứ cái gì đổi thì gửi lại cả ảnh, khỏi rải lệnh gửi khắp code
void guiTrangThaiNeuDoi() {
  static int cuaCu = -1, cheDoCu = -1, saiCu = -1, theCu = -1;
  bool doi = cuaDangMo != cuaCu || cheDo != cheDoCu || soLanSai != saiCu || soThe != theCu;
  if (!doi && !canGuiTrangThai) return;
  canGuiTrangThai = false;
  cuaCu = cuaDangMo; cheDoCu = cheDo; saiCu = soLanSai; theCu = soThe;
  guiTrangThai();
}

// ----------------------------------------------------------------------------
// Tác vụ mạng: chạy song song với loop(), chỉ nó đụng tới WiFi/MQTT
// ----------------------------------------------------------------------------
char topicKetNoi[80], topicLenh[80];

void khiCoLenh(char* topic, byte* duLieu, unsigned int doDai) {
  JsonDocument doc;
  if (deserializeJson(doc, duLieu, doDai)) return;    // tin rỗng / không phải JSON -> bỏ qua
  LenhDen l;
  strlcpy(l.id, doc["id"] | "", sizeof(l.id));
  strlcpy(l.lenh, doc["lenh"] | "", sizeof(l.lenh));
  l.luc = millis();                                   // lúc tới, để loop() biết lệnh đã cũ chưa
  xQueueSend(hangLenh, &l, 0);                        // loop() sẽ làm, ở đây không đụng chân/biến cửa
}

bool noiMqtt() {
  // Client ID phải khác nhau trên cả broker. MAC thôi chưa đủ: mọi ESP32 trên Velxio/QEMU cùng một MAC
  // -> 2 người cùng chạy mô phỏng sẽ đá nhau liên tục. Thêm số ngẫu nhiên (mỗi lần nối một số mới).
  char maMay[40];
  snprintf(maMay, sizeof(maMay), "khoacua-%012llx-%08lx", (unsigned long long)ESP.getEfuseMac(),
           (unsigned long)esp_random());
  Serial.printf("[MQTT] Dang noi %s:%d (id %s) ...\n", MQTT_MAY, MQTT_CONG, maMay);
  // Di chúc (LWT): mình rớt đột ngột thì broker tự đăng "offline" (giữ lại) vào topic ketnoi
  if (!mqtt.connect(maMay, topicKetNoi, 1, true, "offline")) {
    Serial.printf("[MQTT] Loi %d, thu lai sau %lu giay\n", mqtt.state(), CHO_THU_LAI_MQTT / 1000);
    return false;
  }
  mqtt.publish(topicKetNoi, "online", true);
  mqtt.publish(topicLenh, "", true);    // xóa lệnh lỡ bị gửi kiểu "giữ lại" -> cửa không tự mở khi nối lại
  mqtt.subscribe(topicLenh, 1);
  canGuiTrangThai = true;
  Serial.printf("[MQTT] Da noi. Nghe lenh o %s\n", topicLenh);
  return true;
}

void tacVuMang(void*) {
  snprintf(topicKetNoi, sizeof(topicKetNoi), "%s/ketnoi", GOC_TOPIC);
  snprintf(topicLenh, sizeof(topicLenh), "%s/lenh", GOC_TOPIC);
  mqtt.setServer(MQTT_MAY, MQTT_CONG);
  mqtt.setBufferSize(512);              // mặc định 256 byte, tin trạng thái dài hơn
  mqtt.setCallback(khiCoLenh);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);        // rớt WiFi thì core tự nối lại
  bool daCaiGio = false;
  unsigned long lucThuMqtt = 0;
  bool lanDau = true;

  for (;;) {
    mucMang = WiFi.status() != WL_CONNECTED ? 0 : mqtt.connected() ? 2 : 1;
    if (WiFi.status() != WL_CONNECTED) { vTaskDelay(pdMS_TO_TICKS(200)); continue; }
    if (!daCaiGio) {
      Serial.printf("[WIFI] Da noi, IP %s\n", WiFi.localIP().toString().c_str());
      configTime(0, 0, "pool.ntp.org", "time.google.com");   // giờ UTC, dashboard tự đổi sang giờ VN
      daCaiGio = true;
    }
    if (!mqtt.connected()) {
      if (!lanDau && millis() - lucThuMqtt < CHO_THU_LAI_MQTT) { vTaskDelay(pdMS_TO_TICKS(100)); continue; }
      lanDau = false;
      lucThuMqtt = millis();
      if (!noiMqtt()) continue;
    }
    mqtt.loop();                        // nhận lệnh, giữ kết nối

    // Gửi hết hàng đợi. Xem trước (peek), gửi được mới lấy ra -> rớt mạng giữa chừng không mất tin.
    // Lúc đang gửi, loop() có thể đã vứt chính tin này (hàng đầy) -> chỉ lấy ra nếu đầu hàng vẫn là nó.
    TinGui tin, dau;
    while (mqtt.connected() && xQueuePeek(hangGui, &tin, 0) == pdTRUE) {
      char topic[80];
      snprintf(topic, sizeof(topic), "%s/%s", GOC_TOPIC, TEN_KENH[tin.kenh]);
      if (!mqtt.publish(topic, tin.json, tin.kenh == TRANG_THAI)) break;   // chỉ trangthai giữ lại
      xSemaphoreTake(khoaHang, portMAX_DELAY);
      if (xQueuePeek(hangGui, &dau, 0) == pdTRUE && dau.so == tin.so) xQueueReceive(hangGui, &dau, 0);
      xSemaphoreGive(khoaHang);
      Serial.printf("[MQTT] -> %s %s\n", TEN_KENH[tin.kenh], tin.json);
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

// ============================================================================
// Màn TFT (MỚI Bài 6). Vẽ trong khung 128x160 = đúng cỡ ST7735 1.8" của mạch thật.
// Chỉ loop() vẽ: màn chung bus SPI với RC522, cùng một tác vụ thì không bao giờ giành bus.
//
// VẼ VÀO "GIẤY NHÁP" RỒI ĐẨY MỘT LẦN: Adafruit GFX vẽ chữ từng điểm, mỗi điểm một giao dịch SPI.
// Mạch thật vẫn nhanh, nhưng trên Velxio một vùng sự kiện mất 3 GIÂY -> loop() kẹt, lỡ thẻ/nút.
// Nên mỗi vùng được vẽ vào `nhap` (mảng điểm trong RAM, ~13 KB) rồi đẩy lên màn bằng MỘT lệnh
// drawRGBBitmap. Mạch thật được thêm cái lợi: không còn nháy (không thấy cảnh tô nền rồi mới hiện chữ).
// ============================================================================
const int MAN_RONG = 128, MAN_CAO = 160;
const uint16_t DEN = 0x0000, TRANG = 0xFFFF, XAM = 0x8410, NEN_DAU = 0x18E3,
               XANH_LA = 0x07E0, VANG = 0xFFE0, DO = 0xF800, XANH_NHAT = 0x5D1F,
               NEN_KHOA = 0x2945, NEN_MO = 0x0360, NEN_KHOA_TAM = 0x8800, NEN_QUAN_TRI = 0x0012;
// Các vùng màn (y, cao). Mọi vùng rộng hết 128 điểm -> đẩy giấy nháp lên bằng một lệnh.
const int Y_DAU = 0, CAO_DAU = 14;            // "KHOA CUA" + chấm báo mạng
const int Y_TT = 16, CAO_TT = 48;             // ô trạng thái lớn
const int Y_SK = 66, CAO_SK = 52;             // sự kiện gần nhất
const int Y_SL = 120, CAO_SL = 10;            // sai / thẻ / vân tay
const int Y_DH = 146, CAO_DH = 14;            // đồng hồ

GFXcanvas16 nhap(MAN_RONG, CAO_SK);           // vùng cao nhất là 52 hàng
bool manDaBat = false;
AnhMan anhMan = {-1, false, -1, -1, -1, -1, -1, -2};   // -1/-2 = chưa vẽ lần nào -> lần đầu vẽ hết

// Đẩy `cao` hàng đầu của giấy nháp lên màn tại hàng y; báo nếu chậm (để biết loop() bị chặn bao lâu)
void dayLenMan(int y, int cao) {
  unsigned long t0 = millis();
  tft.drawRGBBitmap(0, y, nhap.getBuffer(), MAN_RONG, cao);
  unsigned long mat = millis() - t0;
  if (mat > 200) Serial.printf("[MAN] Day vung y=%d mat %lu ms (loop bi chan)\n", y, mat);
}

void chuNhap(const char* chu, int x, int y, uint16_t mau, uint8_t co = 1) {
  nhap.setTextSize(co);
  nhap.setTextColor(mau);
  nhap.setCursor(x, y);
  nhap.print(chu);
}

void chuGiuaNhap(const char* chu, int y, uint16_t mau, uint8_t co) {
  chuNhap(chu, max(0, (MAN_RONG - (int)strlen(chu) * 6 * co) / 2), y, mau, co);
}

// Giờ Việt Nam (UTC+7) từ NTP; chưa có giờ thì false
bool gioVN(struct tm& g) {
  time_t bayGio = time(nullptr);
  if (bayGio < 1700000000) return false;
  bayGio += 7 * 3600;
  gmtime_r(&bayGio, &g);
  return true;
}

void batManHinh() {
#ifdef VELXIO
  tft.begin();
#else
  tft.initR(INITR_BLACKTAB);   // màn 1.8" "tab đen". Màu sai / lệch 1-2 hàng điểm thì thử INITR_GREENTAB
#endif
  tft.setRotation(0);
  tft.fillScreen(DEN);
  nhap.setTextWrap(false);     // chữ dài thì cắt, không tràn xuống dòng dưới
#ifdef VELXIO
  // ILI9341 to hơn màn thật: vạch khung 128x160 để thấy đúng phần màn thật sẽ hiện
  tft.drawFastVLine(MAN_RONG, 0, MAN_CAO + 1, XAM);
  tft.drawFastHLine(0, MAN_CAO, MAN_RONG + 1, XAM);
  tft.setTextSize(1);
  tft.setTextColor(XAM);
  tft.setCursor(0, MAN_CAO + 6);
  tft.print("Khung tren = man ST7735 that");
#endif
  manDaBat = true;
}

void veDau(int muc) {
  static const char* NHAN[] = {"MAT MANG", "WIFI", "MQTT"};
  static const uint16_t MAU[] = {DO, VANG, XANH_LA};
  nhap.fillRect(0, 0, MAN_RONG, CAO_DAU, NEN_DAU);
  chuNhap("KHOA CUA", 4, 3, TRANG);
  nhap.fillCircle(MAN_RONG - 7, 7, 3, MAU[muc]);
  chuNhap(NHAN[muc], MAN_RONG - 14 - strlen(NHAN[muc]) * 6, 3, MAU[muc]);
  dayLenMan(Y_DAU, CAO_DAU);
}

void veTrangThai(const AnhMan& a) {
  uint16_t nen = NEN_KHOA;
  const char* dong1 = "DA KHOA";
  char dong2[12] = "";
  if (a.mo) {                          // cửa đang mở thật (kể cả Exit lúc khóa tạm) -> ưu tiên báo
    nen = NEN_MO;
    dong1 = "DANG MO";
  } else if (a.cheDo == KHOA_TAM) {
    nen = NEN_KHOA_TAM;
    dong1 = "KHOA TAM";
    snprintf(dong2, sizeof(dong2), "%d s", a.giayCon);
  } else if (a.cheDo == QUAN_TRI) {
    nen = NEN_QUAN_TRI;
    dong1 = "QUAN TRI";
    snprintf(dong2, sizeof(dong2), "%d s", a.giayCon);
  }
  nhap.fillRect(0, 0, MAN_RONG, CAO_TT, nen);
  chuGiuaNhap(dong1, dong2[0] ? 6 : 16, TRANG, 2);
  if (dong2[0]) chuGiuaNhap(dong2, 26, TRANG, 2);
  dayLenMan(Y_TT, CAO_TT);
}

void veSoLieu(const AnhMan& a) {
  char trai[12], phai[16];
  snprintf(trai, sizeof(trai), "Sai %d/%d", a.sai, SAI_TOI_DA);
  snprintf(phai, sizeof(phai), "The %d VT %d", a.soThe, a.soVt);
  nhap.fillRect(0, 0, MAN_RONG, CAO_SL, DEN);
  chuNhap(trai, 2, 1, a.sai > 0 ? VANG : XAM);
  chuNhap(phai, MAN_RONG - 2 - strlen(phai) * 6, 1, XAM);
  dayLenMan(Y_SL, CAO_SL);
}

void veDongHo() {
  char chu[40] = "cho gio NTP...";
  struct tm g;
  if (gioVN(g))
    snprintf(chu, sizeof(chu), "%02d:%02d   %02d/%02d/%04d", g.tm_hour, g.tm_min, g.tm_mday, g.tm_mon + 1,
             g.tm_year + 1900);
  nhap.fillRect(0, 0, MAN_RONG, CAO_DH, NEN_DAU);
  chuNhap(chu, 4, 3, TRANG);
  dayLenMan(Y_DH, CAO_DH);
}

const char* nhanSuKienMan(const char* sk) {
  static const char* MA[]   = {"khoi_dong", "mo", "tu_choi", "khoa_tam", "het_khoa_tam",
                               "quan_tri", "them_the", "xoa_the", "dk_van_tay", "xoa_van_tay"};
  static const char* NHAN[] = {"KHOI DONG", "MO CUA", "TU CHOI", "KHOA TAM", "HET KHOA TAM",
                               "THE MASTER", "THEM THE", "XOA THE", "DK VAN TAY", "XOA VAN TAY"};
  for (int i = 0; i < 10; i++) if (strcmp(sk, MA[i]) == 0) return NHAN[i];
  return sk;
}

const char* nhanCachMan(const char* cach) {
  static const char* MA[]   = {"the", "van_tay", "nut", "tu_xa", "serial", "he_thong"};
  static const char* NHAN[] = {"The", "Van tay", "Nut Exit", "Tu xa", "Serial", "He thong"};
  for (int i = 0; i < 6; i++) if (strcmp(cach, MA[i]) == 0) return NHAN[i];
  return cach;
}

// Gọi từ ghiNhatKy(): vùng giữa màn hiện sự kiện vừa xảy ra (giờ, loại - cách, mã, lý do)
void manHinhSuKien(const char* suKien, const char* cach, const char* ma, const char* lyDo) {
  if (!manDaBat) return;
  uint16_t mau = TRANG;
  if (strcmp(suKien, "mo") == 0) mau = XANH_LA;
  else if (strcmp(suKien, "tu_choi") == 0) mau = DO;
  else if (strcmp(suKien, "khoa_tam") == 0) mau = VANG;
  else if (strcmp(suKien, "khoi_dong") != 0 && strcmp(suKien, "het_khoa_tam") != 0) mau = XANH_NHAT;

  char dong[40];
  nhap.fillRect(0, 0, MAN_RONG, CAO_SK, DEN);
  struct tm g;
  if (gioVN(g)) snprintf(dong, sizeof(dong), "%02d:%02d:%02d", g.tm_hour, g.tm_min, g.tm_sec);
  else strlcpy(dong, "--:--:--", sizeof(dong));
  chuNhap(dong, 2, 3, XAM);

  if (cach) snprintf(dong, sizeof(dong), "%s - %s", nhanSuKienMan(suKien), nhanCachMan(cach));
  else strlcpy(dong, nhanSuKienMan(suKien), sizeof(dong));
  chuNhap(dong, 2, 15, mau);

  dong[0] = '\0';
  bool laVanTay = cach && strcmp(cach, "van_tay") == 0;
  if (laVanTay && ma && strcmp(ma, "0") == 0) strlcpy(dong, "Ngon la", sizeof(dong));   // AS608 không tìm thấy -> ID 0
  else if (laVanTay && ma) snprintf(dong, sizeof(dong), "ID %s", ma);
  else if (ma) strlcpy(dong, ma, sizeof(dong));
  chuNhap(dong, 2, 27, TRANG);

  if (lyDo) chuNhap(lyDo, 2, 39, XAM);         // dài quá 21 ký tự thì bị cắt (setTextWrap false)
  dayLenMan(Y_SK, CAO_SK);
}

// Cuối mỗi vòng loop(): so với lần vẽ trước, phần nào đổi thì vẽ lại phần đó
void capNhatManHinh() {
  if (!manDaBat) return;
  AnhMan a;
  a.mang = mucMang;
  a.mo = cuaDangMo;
  a.cheDo = cheDo;
  long con = 0;
  if (cheDo == KHOA_TAM) con = (long)THOI_GIAN_KHOA_TAM - (long)(millis() - lucVaoCheDo);
  if (cheDo == QUAN_TRI) con = (long)THOI_GIAN_QUAN_TRI - (long)(millis() - lucVaoCheDo);
  a.giayCon = con > 0 ? (con + 999) / 1000 : 0;
  a.sai = soLanSai;
  a.soThe = soThe;
  a.soVt = coVanTay ? van_tay.templateCount : 0;
  time_t bayGio = time(nullptr);
  a.phut = bayGio > 1700000000 ? bayGio / 60 : -1;

  if (a.mang != anhMan.mang) veDau(a.mang);
  if (a.mo != anhMan.mo || a.cheDo != anhMan.cheDo || a.giayCon != anhMan.giayCon) veTrangThai(a);
  if (a.sai != anhMan.sai || a.soThe != anhMan.soThe || a.soVt != anhMan.soVt) veSoLieu(a);
  if (a.phut != anhMan.phut) veDongHo();
  anhMan = a;
}

// ============================================================================
// Nút, còi, chốt — giống các bài trước
// ============================================================================
// Nút Exit BẮT BẰNG NGẮT (MỚI Bài 6). Bài 1-5 đọc nút mỗi vòng loop() là đủ; nhưng giờ loop() còn
// phải vẽ màn — một lần bấm ngắn hơn lúc loop() đang vẽ sẽ lọt mất. Nút an toàn thì không được lọt:
// ngắt ghi lại lúc nhấn/nhả NGAY KHI xảy ra, loop() xử lý sau.
// Chống dội + chống nhiễu: chỉ tính lần nhấn giữ được >= CHONG_DOI (30 ms). Xung nhiễu (vd lúc relay
// đóng cắt chốt) ngắn hơn thế bị bỏ — không thì nhiễu tự mở cửa.
volatile unsigned long lucExitXuong = 0;   // lúc nút xuống (0 = đang nhả)
volatile bool exitDaTinh = false;          // lần nhấn hiện tại đã mở cửa rồi
volatile bool exitChoXuLy = false;         // có một lần nhấn trọn vẹn xảy ra lúc loop() bận

// ARDUINO_ISR_ATTR (không phải IRAM_ATTR): lõi ESP32 tự chọn đúng theo cách nó đăng ký ngắt
void ARDUINO_ISR_ATTR khiNutExitDoi() {
  if (digitalRead(PIN_NUT) == LOW) {
    lucExitXuong = millis();
    exitDaTinh = false;
  } else {
    if (lucExitXuong && !exitDaTinh && millis() - lucExitXuong >= CHONG_DOI) exitChoXuLy = true;
    lucExitXuong = 0;
  }
}

bool nutVuaNhan() {
  bool coBam = false;
  noInterrupts();                          // đọc + sửa 3 biến chung với ngắt cho trọn
  if (exitChoXuLy) {                       // đã nhấn rồi nhả trong lúc loop() bận
    exitChoXuLy = false;
    coBam = true;
  } else if (lucExitXuong && !exitDaTinh && millis() - lucExitXuong >= CHONG_DOI) {
    exitDaTinh = true;                     // đang giữ đủ lâu -> mở ngay, không đợi nhả tay
    coBam = true;
  }
  interrupts();
  return coBam;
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
// Đếm sai và khóa tạm — giờ nhận thêm "cach" và "ma" để ghi nhật ký
// ============================================================================
void moThanhCong(const char* cach, const char* ma, const char* lyDo) {
  soLanSai = 0;
  coiDung();
  moCua(lyDo);
  ghiNhatKy("mo", cach, ma, lyDo);
}

void ghiNhanSai(const char* cach, const char* ma, const char* lyDo) {
  soLanSai++;
  coiSai();
  Serial.printf("[TU CHOI] %s (sai %d/%d)\n", lyDo, soLanSai, SAI_TOI_DA);
  ghiNhatKy("tu_choi", cach, ma, lyDo);
  if (soLanSai >= SAI_TOI_DA) {
    cheDo = KHOA_TAM;
    lucVaoCheDo = millis();
    Serial.printf("[KHOA TAM] Sai %d lan lien tiep -> tu choi moi the/van tay trong %lu giay\n",
                  SAI_TOI_DA, THOI_GIAN_KHOA_TAM / 1000);
    char lyDoKhoa[48];
    snprintf(lyDoKhoa, sizeof(lyDoKhoa), "Sai %d lan lien tiep, khoa %lu giay", SAI_TOI_DA, THOI_GIAN_KHOA_TAM / 1000);
    ghiNhatKy("khoa_tam", cach, ma, lyDoKhoa, true);
  }
}

// ============================================================================
// Danh sách thẻ trong NVS (như Bài 4) + đếm số lần khởi động
// ============================================================================
void napDanhSachThe() {
  boNho.begin("khoacua", false);
  size_t n = boNho.isKey("the") ? boNho.getBytesLength("the") : 0;
  soThe = min((int)(n / 4), SO_THE_TOI_DA);
  if (soThe > 0) boNho.getBytes("the", danhSachThe, soThe * 4);
  soLanBat = boNho.getUInt("boot", 0) + 1;     // MỚI: lần bật thứ mấy -> (boot, stt) không bao giờ trùng
  boNho.putUInt("boot", soLanBat);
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
    if (memcmp(danhSachThe[i], uid, 4) == 0) return i;
  return -1;
}

void uidRaChuoi(const uint8_t uid[4], char ra[12]) {
  snprintf(ra, 12, "%02X:%02X:%02X:%02X", uid[0], uid[1], uid[2], uid[3]);
}

void themHoacXoaThe(const uint8_t uid[4], const char* ma) {
  int i = timThe(uid);
  bool laXoa = i >= 0;
  if (laXoa) {
    memmove(danhSachThe[i], danhSachThe[i + 1], (soThe - i - 1) * 4);
    soThe--;
  } else if (soThe < SO_THE_TOI_DA) {
    memcpy(danhSachThe[soThe++], uid, 4);
  } else {
    Serial.println("[QUAN TRI] Danh sach day!");
    return;
  }
  luuDanhSachThe();
  Serial.printf("[QUAN TRI] Da %s the %s (con %d the)\n", laXoa ? "XOA" : "THEM", ma, soThe);
  ghiNhatKy(laXoa ? "xoa_the" : "them_the", "the", ma, laXoa ? "Xoa the bang the master" : "Them the bang the master", true);
  coiQuanTri();
  cheDo = THUONG;
}

// ============================================================================
// Đọc thẻ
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
  char ma[12];
  uidRaChuoi(uid, ma);
  Serial.printf("Quet the %s\n", ma);
  bool laMaster = memcmp(uid, THE_MASTER, 4) == 0;

  if (cheDo == KHOA_TAM) {
    coiSai();
    Serial.println("[KHOA TAM] Dang khoa tam, thu lai sau");
    ghiNhatKy("tu_choi", "the", ma, "Dang khoa tam");     // không cộng thêm lần sai
    return;
  }
  if (laMaster) {
    cheDo = QUAN_TRI;
    lucVaoCheDo = millis();
    coiQuanTri();
    Serial.printf("[QUAN TRI] Quet the can them/xoa trong %lu giay\n", THOI_GIAN_QUAN_TRI / 1000);
    ghiNhatKy("quan_tri", "the", ma, "Vao che do quan tri", true);
    return;
  }
  if (cheDo == QUAN_TRI) { themHoacXoaThe(uid, ma); return; }

  if (timThe(uid) >= 0) moThanhCong("the", ma, "The hop le");
  else ghiNhanSai("the", ma, "The khong co trong danh sach");
}

// ============================================================================
// Vân tay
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
  char ma[8];
  snprintf(ma, sizeof(ma), "%d", id);     // 0 = ngón lạ
  if (cheDo == KHOA_TAM) {
    coiSai();
    Serial.println("[KHOA TAM] Dang khoa tam, thu lai sau");
    ghiNhatKy("tu_choi", "van_tay", ma, "Dang khoa tam");
    return;
  }
  if (id > 0) {
    Serial.printf("Van tay ID %d (do tin cay %d)\n", id, van_tay.confidence);
    moThanhCong("van_tay", ma, "Van tay hop le");
  } else {
    ghiNhanSai("van_tay", ma, "Van tay khong co trong kho");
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
  van_tay.getTemplateCount();
  char ma[8];
  snprintf(ma, sizeof(ma), "%d", id);
  ghiNhatKy("dk_van_tay", "serial", ma, "Dang ky van tay", true);
  canGuiTrangThai = true;               // so_van_tay đổi
  coiQuanTri();
  choNhacNgon = true;
}

// ============================================================================
// Lệnh từ xa qua MQTT (MỚI) — chạy trong loop(), cùng chỗ với thẻ/vân tay
// ============================================================================
void xuLyLenhTuXa() {
  static char idCuoi[24] = "";
  LenhDen l;
  if (xQueueReceive(hangLenh, &l, 0) != pdTRUE) return;
  if (l.id[0] && strcmp(l.id, idCuoi) == 0) return;     // broker gửi lại (QoS 1) -> bỏ
  strlcpy(idCuoi, l.id, sizeof(idCuoi));
  unsigned long tuoi = millis() - l.luc;
  if (tuoi > HAN_LENH) {
    Serial.printf("[LENH] '%s' (id %s) qua han %lu ms -> BO\n", l.lenh, l.id, tuoi);
    phanHoi(l.id, false, "Lenh qua han, khong lam");
    return;
  }
  Serial.printf("[LENH] '%s' (id %s)\n", l.lenh, l.id);

  if (strcmp(l.lenh, "mo") == 0) {
    coiDung();                          // không xóa đếm sai: mở từ xa không chứng minh người ở cửa đúng
    moCua("Mo tu xa (MQTT)");
    ghiNhatKy("mo", "tu_xa", l.id, "Mo tu xa");
    phanHoi(l.id, true, "Da mo cua");
  } else if (strcmp(l.lenh, "trang_thai") == 0) {
    canGuiTrangThai = true;
    phanHoi(l.id, true, "Da gui trang thai");
  } else if (strcmp(l.lenh, "huy_khoa_tam") == 0) {
    if (cheDo != KHOA_TAM) { phanHoi(l.id, false, "Khong dang khoa tam"); return; }
    cheDo = THUONG;
    soLanSai = 0;
    Serial.println("[KHOA TAM] Huy tu xa");
    ghiNhatKy("het_khoa_tam", "tu_xa", l.id, "Huy khoa tam tu xa");
    phanHoi(l.id, true, "Da huy khoa tam");
  } else {
    phanHoi(l.id, false, "Lenh khong biet");
  }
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
    int id = lenh.substring(4).toInt();
    bool ok = van_tay.deleteModel(id) == FINGERPRINT_OK;
    Serial.println(ok ? "[XOA] Da xoa" : "[XOA] Loi");
    if (ok) {
      van_tay.getTemplateCount();
      char ma[8];
      snprintf(ma, sizeof(ma), "%d", id);
      ghiNhatKy("xoa_van_tay", "serial", ma, "Xoa van tay", true);
      canGuiTrangThai = true;
    }
  } else if (lenh == "ds") {
    van_tay.getTemplateCount();
    Serial.printf("[DS] Dang luu %d van tay\n", van_tay.templateCount);
  } else if (lenh == "the") {
    Serial.printf("[THE] %d the trong NVS:\n", soThe);
    char ma[12];
    for (int i = 0; i < soThe; i++) { uidRaChuoi(danhSachThe[i], ma); Serial.printf("  %s\n", ma); }
  } else if (lenh == "xoathe") {
    soThe = 0; luuDanhSachThe();
    Serial.println("[THE] Da xoa het the");
    ghiNhatKy("xoa_the", "serial", nullptr, "Xoa het the", true);
  } else if (lenh == "reset") {
    Serial.println("[RESET] Khoi dong lai (giong mat dien roi co dien lai)...");
    delay(300);                         // cho tác vụ mạng kịp gửi nốt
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

const char* lyDoKhoiDong() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:  return "Bat dien";
    case ESP_RST_SW:       return "Khoi dong lai bang phan mem";
    case ESP_RST_PANIC:    return "Loi chuong trinh (panic)";
    case ESP_RST_BROWNOUT: return "Sut ap nguon";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT:      return "Watchdog (treo)";
    case ESP_RST_EXT:      return "Nut reset";
    default:               return "Khac";
  }
}

// ============================================================================
void setup() {
  Serial.begin(115200);
  pinMode(PIN_NUT, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_NHA);
  delay(50);
  // Gắn ngắt SAU khi chân đã ổn định: lúc mới cấp điện chân nút có thể đọc LOW thoáng qua (bẫy 3)
  attachInterrupt(digitalPinToInterrupt(PIN_NUT), khiNutExitDoi, CHANGE);

  pinMode(PIN_TFT_CS, OUTPUT);           // MỚI: màn chưa bật thì CS phải ở mức cao,
  digitalWrite(PIN_TFT_CS, HIGH);        // không thì màn "nghe lỏm" lệnh gửi RC522
  SPI.begin();
  rfid.PCD_Init();

  Serial2.begin(57600, SERIAL_8N1, PIN_VT_RX, PIN_VT_TX);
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
  Serial.printf("Doc NVS: %d the da luu, khoi dong lan %lu\n", soThe, (unsigned long)soLanBat);
  khoaCua();
  batManHinh();                          // MỚI Bài 6

  // Hàng đợi + tác vụ mạng (Bài 5). Cửa đã chạy được từ đây, có mạng hay không
  hangGui = xQueueCreate(30, sizeof(TinGui));
  khoaHang = xSemaphoreCreateMutex();
  hangLenh = xQueueCreate(5, sizeof(LenhDen));
  xTaskCreate(tacVuMang, "mang", 8192, NULL, 1, NULL);
  ghiNhatKy("khoi_dong", "he_thong", nullptr, lyDoKhoiDong(), true);   // xếp hàng, nối được sẽ gửi

  Serial.printf("Bai 6 — the / van tay / nut Exit + MQTT %s/# + man TFT\n", GOC_TOPIC);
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
    ghiNhatKy("het_khoa_tam", "he_thong", nullptr, "Het thoi gian khoa tam");
  }

  // 2) Thẻ
  uint8_t uid[4];
  if (docTheMoi(uid)) xuLyThe(uid);

  // 3) Vân tay
  int id = quetVanTay();
  if (id >= 0) xuLyVanTay(id);

  // 4) Nút Exit — LUÔN mở được, kể cả đang khóa tạm hay mất mạng
  if (nutVuaNhan()) {
    coiDung();
    moCua("Nut Exit ben trong");
    ghiNhatKy("mo", "nut", nullptr, "Nut Exit ben trong");
  }

  // 5) Lệnh quản trị qua Serial + lệnh từ xa qua MQTT
  docSerial();
  xuLyLenhTuXa();

  // 6) Hết giờ thì tự khóa
  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) khoaCua();

  // 7) Trạng thái đổi thì gửi
  guiTrangThaiNeuDoi();

  // 8) Màn TFT: vẽ lại phần vừa đổi (MỚI Bài 6)
  capNhatManHinh();
}
