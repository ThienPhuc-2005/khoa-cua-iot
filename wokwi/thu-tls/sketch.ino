// =============================================================
// THỬ TLS TRÊN VELXIO (giai đoạn A3 của đồ án) — không phải bài học, không phải firmware nộp.
//
// Câu hỏi: ESP32 chạy trong Velxio (QEMU) có nối được broker riêng 10.89.0.10:8883 qua TLS
// (WiFiClientSecure + setCACert + PubSubClient + user/pass) không? Tốn bao lâu, bao nhiêu heap, stack?
// Kết quả quyết định firmware bản nộp dùng kênh nào trên Velxio: TLS 8883 hay 1883 + mật khẩu.
//
// Chạy: python tao-cau-hinh.py   (sinh cau-hinh.h từ khoa-cua/bi-mat/, đã .gitignore)
//       python ../chay-velxio.py thu-tls --cho "KET THUC" --giay 300
//       (song song) python do-khu-hoi.py   — phía server: nghe tin thử, gửi lệnh đo khứ hồi
//
// Kịch bản (mọi thứ chạy trong MỘT tác vụ FreeRTOS stack 16 KB, giống kiến trúc Bài 5/6):
//   1. Nối WiFi, lấy giờ NTP (nếu có Internet; TLS ở đây KHÔNG cần giờ, xem README).
//   1b. Thử âm: ESP32 phải TỪ CHỐI broker có chứng chỉ của CA lạ (giả "fake control server"),
//       chứng chỉ đúng CA nhưng sai tên, và broker phải từ chối mật khẩu sai.
//   2. TLS 8883: thử SO_LAN_THU lần, mỗi lần đo TCP / bắt tay TLS / MQTT CONNECT, heap, stack;
//      gửi 1 tin thử lên .../nhatky, đăng ký .../lenh.
//   3. 1883 + mật khẩu: thử như trên để so sánh.
//   4. Giữ kết nối ở kênh tốt nhất (TLS nếu được), trả lời mọi lệnh bằng .../phanhoi để server đo
//      khứ hồi; lệnh "ket_thuc" -> in tổng kết + "[THU] KET THUC".
// Mỗi kết quả in một dòng "[KQ] ..." dạng khoa=gia-tri để script đọc lại được.
// =============================================================
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <time.h>
#include <esp_heap_caps.h>

// Phải là #define tên có chữ SSID và nằm ngay trong sketch.ino: Velxio chỉ đổi sang mạng ảo khi thấy dạng này
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_PASS ""

#include "cau-hinh.h"   // MQTT_IP, cổng, tài khoản, CA_CERT — sang-velxio.py chép nội dung vào đây

// CA lạ cho phép thử âm: CA ECDSA P-256 tự ký sinh một lần bằng openssl, khóa riêng đã vứt ngay lúc tạo
// (-keyout /dev/null) -> không ai ký được gì bằng nó. Chứng chỉ công khai, commit được.
static const char CA_LA[] = R"PEM(
-----BEGIN CERTIFICATE-----
MIIBmjCCAUGgAwIBAgIUbQWRhkkRubWeyRRFjy05FiVaB2AwCgYIKoZIzj0EAwIw
IzEhMB8GA1UEAwwYQ0EgZ2lhIC0gdGh1IGFtIGtob2EgY3VhMB4XDTI2MTAxMTE3
MDI1MloXDTM2MTAwODE3MDI1MlowIzEhMB8GA1UEAwwYQ0EgZ2lhIC0gdGh1IGFt
IGtob2EgY3VhMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEue8aoKkuhkphV9mp
YmId/NZm7LtkqjU5rdqUtyPQw/SJQHdJypf5URmLl/IKM0RMw6JTOB9gSrelXboe
/vptoqNTMFEwHQYDVR0OBBYEFPtDtuA8Q7b8KMVivCLnyWDhTRGiMB8GA1UdIwQY
MBaAFPtDtuA8Q7b8KMVivCLnyWDhTRGiMA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZI
zj0EAwIDRwAwRAIgV2nOT/BtiSKeN2y6creZgGsX5m3LESs7ajv+ZImfMjMCIExP
el/DEIqQVKTU/AAEHMmz36iHsdmq2Crzy0YRESG2
-----END CERTIFICATE-----
)PEM";

const int SO_LAN_THU = 3;
const uint32_t STACK_MANG = 16384;                 // byte (FreeRTOS của ESP-IDF tính stack theo byte)
const unsigned long HAN_BAT_TAY_S = 30;            // quá 30 s chưa xong bắt tay TLS thì bỏ
const unsigned long CHO_TIN_THU_MS = 1500;         // sau khi gửi tin thử, nghe thêm chút rồi ngắt

enum Kenh { TLS8883 = 0, MK1883 = 1 };
const char* TEN_KENH[] = {"tls8883", "mk1883"};

char topicNhatKy[96], topicLenh[96], topicPhanHoi[96];

// Kết quả một lần nối. Khai báo trước mọi hàm: Arduino chèn nguyên mẫu hàm lên trên hàm đầu tiên
struct KetQua {
  bool ok;
  long msTcp, msTls, msMqtt;
  uint32_t heapTruoc, heapSauNoi, heapSauDong;
  int loiTls, maMqtt;
};
TaskHandle_t tacVuMang = NULL;

// WiFiClientSecure giấu ngữ cảnh mbedTLS (protected) -> lớp con nhỏ để đọc phiên bản + bộ mã đã chọn
class TlsDo : public WiFiClientSecure {
 public:
  const char* phienBan() { return mbedtls_ssl_get_version(&sslclient->ssl_ctx); }
  const char* boMa() { return mbedtls_ssl_get_ciphersuite(&sslclient->ssl_ctx); }
};

// ----------------------------------------------------------------------------
// Đo đạc
// ----------------------------------------------------------------------------
uint32_t stackCon() { return uxTaskGetStackHighWaterMark(NULL); }   // byte CHƯA từng dùng tới

void inBoNho(const char* luc) {
  Serial.printf("[MEM] %-22s heap_trong=%lu heap_min=%lu khoi_lon_nhat=%lu stack_con=%lu/%lu\n", luc,
                (unsigned long)ESP.getFreeHeap(), (unsigned long)ESP.getMinFreeHeap(),
                (unsigned long)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT),
                (unsigned long)stackCon(), (unsigned long)STACK_MANG);
}

void inGio() {
  time_t bay_gio = time(nullptr);
  if (bay_gio < 1700000000) {
    Serial.printf("[GIO] chua co gio thuc (time=%ld), millis=%lu\n", (long)bay_gio, millis());
    return;
  }
  struct tm t;
  gmtime_r(&bay_gio, &t);
  char chu[32];
  strftime(chu, sizeof(chu), "%Y-%m-%d %H:%M:%S", &t);
  Serial.printf("[GIO] %s UTC, millis=%lu\n", chu, millis());
}

// ----------------------------------------------------------------------------
// Lệnh tới: callback chỉ chép ra (PubSubClient dùng chung bộ đệm nhận/gửi), xử lý sau mqtt.loop()
// ----------------------------------------------------------------------------
bool coLenh = false;
char lenhId[32], lenhTen[24];
unsigned long lucLenhToi = 0, soLenh = 0;

// Lấy "ten":"gia tri" trong JSON phẳng — đủ cho tin thử, khỏi kéo ArduinoJson vào
bool layTruong(const char* json, const char* ten, char* ra, size_t co) {
  char mau[32];
  snprintf(mau, sizeof(mau), "\"%s\"", ten);
  const char* p = strstr(json, mau);
  if (!p) return false;
  p += strlen(mau);
  while (*p == ' ') p++;                     // chịu cả {"id": "x"} (json.dumps của Python có dấu cách)
  if (*p++ != ':') return false;
  while (*p == ' ') p++;
  if (*p++ != '"') return false;
  size_t i = 0;
  while (*p && *p != '"' && i + 1 < co) ra[i++] = *p++;
  ra[i] = 0;
  return *p == '"';
}

void khiCoLenh(char* topic, byte* duLieu, unsigned int doDai) {
  char json[256];
  unsigned int n = doDai < sizeof(json) - 1 ? doDai : sizeof(json) - 1;
  memcpy(json, duLieu, n);
  json[n] = 0;
  if (!layTruong(json, "id", lenhId, sizeof(lenhId))) return;   // tin rỗng / không có id -> bỏ
  if (!layTruong(json, "lenh", lenhTen, sizeof(lenhTen))) strcpy(lenhTen, "?");
  lucLenhToi = millis();
  coLenh = true;
  soLenh++;
}

// ----------------------------------------------------------------------------
// Một lần nối: TCP thử -> (TLS) -> MQTT CONNECT -> gửi tin thử -> đăng ký lệnh
// giuLai = true: trả về client đang nối (pha 4); false: ngắt và giải phóng ngay
// ----------------------------------------------------------------------------
WiFiClient* clientMang = NULL;   // tạo mới mỗi lần nối để đo được heap TLS chiếm rồi trả lại
WiFiClient clientRong;           // không bao giờ nối: mqtt trỏ vào đây khi clientMang đã bị xóa
PubSubClient mqtt(clientRong);

void dongKetNoi() {
  if (mqtt.connected()) mqtt.disconnect();
  mqtt.setClient(clientRong);    // đừng để mqtt giữ con trỏ tới client sắp xóa
  if (clientMang) {
    clientMang->stop();
    delete clientMang;
    clientMang = NULL;
  }
}

KetQua thuMotLan(Kenh kenh, int lan, bool giuLai) {
  KetQua kq = {false, -1, -1, -1, 0, 0, 0, 0, 0};
  uint16_t cong = kenh == TLS8883 ? MQTT_CONG_TLS : MQTT_CONG_MK;
  Serial.printf("\n[THU] ===== %s lan %d: %s:%u =====\n", TEN_KENH[kenh], lan, MQTT_IP_CHU, cong);
  kq.heapTruoc = ESP.getFreeHeap();

  // TCP thuần tới cùng cổng: tách thời gian mạng khỏi thời gian bắt tay TLS
  {
    WiFiClient tcp;
    unsigned long t0 = millis();
    if (tcp.connect(MQTT_IP, cong, 10000)) kq.msTcp = millis() - t0;
    tcp.stop();
  }
  Serial.printf("[THU] TCP %s (%ld ms)\n", kq.msTcp >= 0 ? "noi duoc" : "KHONG noi duoc", kq.msTcp);

  if (kenh == TLS8883) {
    TlsDo* tls = new TlsDo();
    tls->setCACert(CA_CERT);                   // chỉ tin CA của nhóm; tên kiểm bằng IP (SAN IP:10.89.0.10)
    tls->setHandshakeTimeout(HAN_BAT_TAY_S);
    unsigned long t0 = millis();
    int r = tls->connect(MQTT_IP, cong);       // TCP + bắt tay TLS + kiểm chứng chỉ
    kq.msTls = millis() - t0;
    if (r != 1) {
      char loi[128];
      kq.loiTls = tls->lastError(loi, sizeof(loi));
      Serial.printf("[THU] TLS THAT BAI sau %ld ms: mbedtls -0x%04X %s\n", kq.msTls, -kq.loiTls, loi);
      delete tls;
      Serial.printf("[KQ] kenh=%s lan=%d ok=0 buoc=tls tcp_ms=%ld tls_ms=%ld loi_tls=-0x%04X heap_truoc=%lu stack_con=%lu\n",
                    TEN_KENH[kenh], lan, kq.msTcp, kq.msTls, -kq.loiTls, (unsigned long)kq.heapTruoc,
                    (unsigned long)stackCon());
      return kq;
    }
    Serial.printf("[THU] TLS xong %ld ms: %s %s\n", kq.msTls, tls->phienBan(), tls->boMa());
    clientMang = tls;
  } else {
    WiFiClient* tcp = new WiFiClient();
    if (!tcp->connect(MQTT_IP, cong, 10000)) {
      delete tcp;
      Serial.printf("[KQ] kenh=%s lan=%d ok=0 buoc=tcp\n", TEN_KENH[kenh], lan);
      return kq;
    }
    clientMang = tcp;
  }

  // PubSubClient: client đã nối sẵn -> connect() chỉ gửi gói CONNECT (user/pass) rồi chờ CONNACK
  mqtt.setClient(*clientMang);
  mqtt.setServer(MQTT_IP, cong);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(30);
  mqtt.setSocketTimeout(15);
  mqtt.setCallback(khiCoLenh);
  char maMay[40];
  snprintf(maMay, sizeof(maMay), "thu-tls-%08lx", (unsigned long)esp_random());
  unsigned long t1 = millis();
  bool noi = mqtt.connect(maMay, MQTT_TEN, MQTT_MAT_KHAU);
  kq.msMqtt = millis() - t1;
  kq.maMqtt = mqtt.state();
  if (!noi) {
    Serial.printf("[THU] MQTT CONNECT that bai, state=%d (5 = sai mat khau/khong duoc phep)\n", kq.maMqtt);
    dongKetNoi();
    Serial.printf("[KQ] kenh=%s lan=%d ok=0 buoc=mqtt mqtt_state=%d tcp_ms=%ld tls_ms=%ld\n", TEN_KENH[kenh], lan,
                  kq.maMqtt, kq.msTcp, kq.msTls);
    return kq;
  }
  kq.heapSauNoi = ESP.getFreeHeap();
  Serial.printf("[THU] MQTT CONNACK 0 sau %ld ms (id %s, user %s)\n", kq.msMqtt, maMay, MQTT_TEN);

  char tin[200];
  snprintf(tin, sizeof(tin),
           "{\"loai\":\"thu-tls\",\"kenh\":\"%s\",\"lan\":%d,\"tcp_ms\":%ld,\"tls_ms\":%ld,\"mqtt_ms\":%ld,"
           "\"heap\":%lu,\"stack_con\":%lu}",
           TEN_KENH[kenh], lan, kq.msTcp, kq.msTls, kq.msMqtt, (unsigned long)kq.heapSauNoi,
           (unsigned long)stackCon());
  bool gui = mqtt.publish(topicNhatKy, tin);
  bool dk = mqtt.subscribe(topicLenh, 1);
  Serial.printf("[THU] publish nhatky %s, subscribe lenh %s\n", gui ? "OK" : "LOI", dk ? "OK" : "LOI");
  kq.ok = gui && dk;

  if (!giuLai) {
    unsigned long t2 = millis();
    while (millis() - t2 < CHO_TIN_THU_MS && mqtt.connected()) { mqtt.loop(); vTaskDelay(pdMS_TO_TICKS(10)); }
    dongKetNoi();
    vTaskDelay(pdMS_TO_TICKS(200));            // cho lwIP trả bộ đệm trước khi đo heap
  }
  kq.heapSauDong = ESP.getFreeHeap();
  Serial.printf("[KQ] kenh=%s lan=%d ok=%d tcp_ms=%ld tls_ms=%ld mqtt_ms=%ld heap_truoc=%lu heap_sau_noi=%lu "
                "heap_sau_dong=%lu heap_min=%lu stack_con=%lu\n",
                TEN_KENH[kenh], lan, kq.ok, kq.msTcp, kq.msTls, kq.msMqtt, (unsigned long)kq.heapTruoc,
                (unsigned long)kq.heapSauNoi, (unsigned long)kq.heapSauDong, (unsigned long)ESP.getMinFreeHeap(),
                (unsigned long)stackCon());
  return kq;
}

// ----------------------------------------------------------------------------
// Pha 1b: thử âm — mỗi ca ĐẠT khi kết nối bị từ chối đúng chỗ
// ----------------------------------------------------------------------------
bool thuAmTls(const char* ten, const char* ca, const char* tenMay) {
  TlsDo* tls = new TlsDo();
  tls->setHandshakeTimeout(HAN_BAT_TAY_S);
  unsigned long t0 = millis();
  int r;
  if (tenMay) {
    r = tls->connect(MQTT_IP, MQTT_CONG_TLS, tenMay, ca, NULL, NULL);   // kiểm tên bằng tenMay thay vì IP
  } else {
    tls->setCACert(ca);
    r = tls->connect(MQTT_IP, MQTT_CONG_TLS);
  }
  long ms = millis() - t0;
  char loi[128] = "";
  int ma = tls->lastError(loi, sizeof(loi));
  tls->stop();
  delete tls;
  bool dat = r != 1;
  Serial.printf("[AM] %-24s %s sau %ld ms: mbedtls -0x%04X %s\n", ten, dat ? "BI TU CHOI (DAT)" : "VAN NOI DUOC (HONG!)",
                ms, -ma, loi);
  Serial.printf("[KQ] am=%s dat=%d ms=%ld loi_tls=-0x%04X\n", ten, dat, ms, -ma);
  return dat;
}

bool thuAmMatKhau() {
  TlsDo* tls = new TlsDo();
  tls->setCACert(CA_CERT);
  tls->setHandshakeTimeout(HAN_BAT_TAY_S);
  bool dat = false;
  int state = 99;
  if (tls->connect(MQTT_IP, MQTT_CONG_TLS) == 1) {
    PubSubClient m(*tls);
    m.setServer(MQTT_IP, MQTT_CONG_TLS);
    m.setSocketTimeout(15);
    bool noi = m.connect("thu-am-mk", MQTT_TEN, "mat-khau-sai-hoan-toan");
    state = m.state();
    dat = !noi && (state == 4 || state == 5);   // CONNACK 4 = sai user/pass, 5 = không được phép
    if (noi) m.disconnect();
  }
  tls->stop();
  delete tls;
  Serial.printf("[AM] %-24s %s: state=%d (4 = sai user/pass, 5 = khong duoc phep)\n", "mat-khau-sai-qua-tls",
                dat ? "BI TU CHOI (DAT)" : "HONG!", state);
  Serial.printf("[KQ] am=mat-khau-sai-qua-tls dat=%d mqtt_state=%d\n", dat, state);
  return dat;
}

int thuAm() {
  Serial.println("\n[THU] ===== thu am: ESP32 phai tu choi broker gia / ten sai, broker phai tu choi mat khau sai =====");
  int dat = 0;
  dat += thuAmTls("ca-la(broker-gia)", CA_LA, NULL);
  dat += thuAmTls("dung-ca-sai-ten", CA_CERT, "khoacua-sai.example");
  dat += thuAmMatKhau();
  Serial.printf("[KQ] tong am=%d/3\n", dat);
  return dat;
}

// ----------------------------------------------------------------------------
// Pha 4: giữ kết nối, trả lời lệnh để server đo khứ hồi
// ----------------------------------------------------------------------------
void giuKetNoi(Kenh kenh) {
  Serial.printf("\n[THU] ===== giu ket noi %s, tra loi lenh o %s =====\n", TEN_KENH[kenh], topicPhanHoi);
  unsigned long lucIn = millis(), soNoiLai = 0;
  bool xong = false;
  if (!thuMotLan(kenh, 0, true).ok) Serial.println("[THU] Noi pha giu ket noi that bai, se thu lai");
  Serial.println("[THU] SAN SANG NHAN LENH");
  while (!xong) {
    if (!mqtt.connected()) {
      dongKetNoi();
      soNoiLai++;
      Serial.printf("[THU] mat ket noi (state=%d), noi lai lan %lu\n", mqtt.state(), soNoiLai);
      vTaskDelay(pdMS_TO_TICKS(2000));
      thuMotLan(kenh, 100 + soNoiLai, true);
      continue;
    }
    mqtt.loop();
    if (coLenh) {
      coLenh = false;
      unsigned long xuLy = millis() - lucLenhToi;
      char tin[200];
      snprintf(tin, sizeof(tin),
               "{\"id\":\"%s\",\"ok\":true,\"lenh\":\"%s\",\"kenh\":\"%s\",\"xu_ly_ms\":%lu,\"heap\":%lu,\"stack_con\":%lu}",
               lenhId, lenhTen, TEN_KENH[kenh], xuLy, (unsigned long)ESP.getFreeHeap(), (unsigned long)stackCon());
      bool gui = mqtt.publish(topicPhanHoi, tin);
      Serial.printf("[LENH] #%lu id=%s lenh=%s -> phanhoi %s\n", soLenh, lenhId, lenhTen, gui ? "OK" : "LOI");
      if (strcmp(lenhTen, "ket_thuc") == 0) xong = true;
    }
    if (millis() - lucIn >= 15000) {
      lucIn = millis();
      inBoNho("dang giu ket noi");
    }
    vTaskDelay(pdMS_TO_TICKS(5));
  }
  inBoNho("tong ket");
  Serial.printf("[KQ] pha=giu kenh=%s so_lenh=%lu noi_lai=%lu heap_min=%lu stack_con=%lu\n", TEN_KENH[kenh], soLenh,
                soNoiLai, (unsigned long)ESP.getMinFreeHeap(), (unsigned long)stackCon());
  dongKetNoi();
  Serial.println("[THU] KET THUC");
}

void tacVuThu(void*) {
  snprintf(topicNhatKy, sizeof(topicNhatKy), "khoacua/%s/%s/nhatky", MQTT_NHA, MQTT_TEN);
  snprintf(topicLenh, sizeof(topicLenh), "khoacua/%s/%s/lenh", MQTT_NHA, MQTT_TEN);
  snprintf(topicPhanHoi, sizeof(topicPhanHoi), "khoacua/%s/%s/phanhoi", MQTT_NHA, MQTT_TEN);
  inBoNho("dau tac vu");

  unsigned long t0 = millis();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) vTaskDelay(pdMS_TO_TICKS(100));
  Serial.printf("[WIFI] Da noi sau %lu ms, IP %s, gateway %s\n", millis() - t0, WiFi.localIP().toString().c_str(),
                WiFi.gatewayIP().toString().c_str());

#ifndef BO_NTP   // chay-velxio.py -D BO_NTP: thử như lúc demo không có Internet (đồng hồ ESP32 = 1970)
  configTime(0, 0, "pool.ntp.org", "time.google.com");
  for (int i = 0; i < 50 && time(nullptr) < 1700000000; i++) vTaskDelay(pdMS_TO_TICKS(100));
#else
  Serial.println("[GIO] BO_NTP: khong lay gio NTP — TLS van phai chay (mbedTLS o day khong kiem han chung chi)");
#endif
  inGio();
  inBoNho("sau WiFi");

  int datAm = thuAm();
  inBoNho("sau thu am");

  int okTls = 0, okMk = 0;
  for (int lan = 1; lan <= SO_LAN_THU; lan++) {
    if (thuMotLan(TLS8883, lan, false).ok) okTls++;
    vTaskDelay(pdMS_TO_TICKS(500));
  }
  inBoNho("sau cac lan TLS");
  for (int lan = 1; lan <= SO_LAN_THU; lan++) {
    if (thuMotLan(MK1883, lan, false).ok) okMk++;
    vTaskDelay(pdMS_TO_TICKS(500));
  }
  inBoNho("sau cac lan 1883");
  inGio();
  Serial.printf("[KQ] tong tls8883=%d/%d mk1883=%d/%d am=%d/3\n", okTls, SO_LAN_THU, okMk, SO_LAN_THU, datAm);

  giuKetNoi(okTls > 0 ? TLS8883 : MK1883);
  for (;;) vTaskDelay(pdMS_TO_TICKS(1000));
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n[THU] Thu TLS tren Velxio — khoa-cua/wokwi/thu-tls");
  Serial.printf("[THU] broker %s, tai khoan %s, nha %s\n", MQTT_IP_CHU, MQTT_TEN, MQTT_NHA);
  inGio();
  xTaskCreate(tacVuThu, "mang", STACK_MANG, NULL, 1, &tacVuMang);
}

void loop() {
  vTaskDelay(pdMS_TO_TICKS(1000));   // mọi việc nằm trong tác vụ "mang"
}
