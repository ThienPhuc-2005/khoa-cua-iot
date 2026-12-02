// =============================================================
// Bài 5: Bài 4 + MQTT — khóa cửa thành thiết bị IoT
//   - Mỗi lần mở / từ chối / quản trị -> gửi 1 tin JSON lên topic "nhatky"
//   - Sự kiện đáng lo (khóa tạm, khởi động lại, đổi thẻ...) -> thêm 1 bản lên "canhbao"
//   - Trạng thái cửa -> "trangthai" (giữ lại), online/offline -> "ketnoi" (di chúc LWT)
//   - Nhận lệnh từ xa trên "lenh": mo | trang_thai | huy_khoa_tam -> trả lời ở "phanhoi"
// Thiết kế topic + định dạng tin: khoa-cua/mqtt/README.md
//
// QUY TẮC VÀNG: cửa không bao giờ chờ mạng. WiFi + MQTT chạy trong tác vụ FreeRTOS riêng;
// loop() chỉ bỏ tin vào hàng đợi rồi đi tiếp -> mất mạng, broker treo, nút Exit vẫn mở ngay.
//
// Lệnh Serial giữ nguyên Bài 4: dk <id> | xoa <id> | ds | the | xoathe | reset
// =============================================================
#include <SPI.h>
#include <MFRC522.h>
#include <Adafruit_Fingerprint.h>
#include <Preferences.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>

// --- Mạng (MỚI) ---------------------------------------------------------------
// Wokwi/Velxio: mạng ảo có sẵn, không mật khẩu. Mạch thật: điền WiFi nhà mình.
// Phải là #define tên có chữ SSID: Velxio chỉ tự đổi sang mạng ảo của nó khi thấy dạng này
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_PASS ""
const char* MQTT_MAY  = "broker.hivemq.com";  // broker công cộng: ai biết topic cũng đọc/gửi được
const int   MQTT_CONG = 1883;
const char* GOC_TOPIC = "khoacua/nhom3-a7f2/cua-chinh";   // ĐỔI "nhom3-a7f2" thành chuỗi riêng của nhóm
const char* PHIEN_BAN = "bai5-1.1";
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

// --- Trạng thái ---------------------------------------------------------------
enum CheDo { THUONG, QUAN_TRI, KHOA_TAM };
const char* TEN_CHE_DO[] = {"thuong", "quan_tri", "khoa_tam"};
CheDo cheDo = THUONG;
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
  giaTriOnDinh = lanDocTruoc = digitalRead(PIN_NUT);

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

  // MỚI: hàng đợi + tác vụ mạng. Cửa đã chạy được từ đây, có mạng hay không
  hangGui = xQueueCreate(30, sizeof(TinGui));
  khoaHang = xSemaphoreCreateMutex();
  hangLenh = xQueueCreate(5, sizeof(LenhDen));
  xTaskCreate(tacVuMang, "mang", 8192, NULL, 1, NULL);
  ghiNhatKy("khoi_dong", "he_thong", nullptr, lyDoKhoiDong(), true);   // xếp hàng, nối được sẽ gửi

  Serial.printf("Bai 5 — the / van tay / nut Exit + MQTT %s/#\n", GOC_TOPIC);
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
}
