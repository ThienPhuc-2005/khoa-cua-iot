// =============================================================
// FIRMWARE BẢN NỘP — khóa cửa vân tay + RFID (đồ án IT4735, nhóm 3)
//
// Đi từ Bài 6 (giữ mọi tính năng: thẻ + master, vân tay, nút Exit bằng ngắt, màn TFT, MQTT trong tác vụ
// riêng, hàng đợi gửi bù) + GIAO THỨC v2 CÓ BẢO MẬT (khoa-cua/mqtt/README.md, mục "Giao thức v2"):
//   - MQTT qua TLS 1.2 tới broker riêng (WiFiClientSecure + CA của nhóm + tài khoản riêng của cửa),
//     phiên sạch, di chúc "offline", nối lại giãn dần 2 s -> 60 s
//   - mọi lệnh từ xa ký HMAC-SHA256 (K_cua) + nonce 64 bit dùng một lần, kiểm đúng thứ tự 10 bước,
//     chữ ký kiểm trong loop() (nơi sở hữu nonce), so thời gian hằng định; phanhoi cũng ký
//   - nonce đổi ở 3 lúc: mỗi lần nối MQTT, khi đủ 60 s tuổi (nhịp trangthai), ngay sau lệnh hợp lệ
//   - trangthai v2: nonce, uptime, heap, rssi, con_lai, muc_khoa, hai_lop, fw
// Thêm cho bản nộp:
//   - khóa tạm TĂNG DẦN 30 s -> 60 s -> 5 phút, lưu NVS (chỉ ghi khi đổi); khởi động lại giữa lúc khóa
//     thì khóa lại đủ thời gian của bậc đó và phát lại sự kiện khoa_tam
//   - chế độ 2 lớp: quẹt thẻ hợp lệ rồi đặt vân tay hợp lệ trong 10 s; bật/tắt bằng lệnh che_do_2_lop.
//     Mất cảm biến vân tay thì ĐÓNG AN TOÀN (không tự tắt 2 lớp; thẻ không mở; Exit / lệnh ký vẫn mở)
//   - theo dõi cảm biến vân tay lúc chạy: 3 lần liền không trả lời -> mất (canhbao), 30 s thử lại
//   - trangthai: không xếp hàng lúc mất mạng, tối đa 1 bản trong hàng, bản mang nonce cũ không bao giờ gửi
//   - client id MQTT cố định (ngẫu nhiên, lưu NVS): nối lại không để di chúc "offline" cũ đè lên "online"
//   - thêm / xóa thẻ, đăng ký / xóa vân tay từ xa (đăng ký vân tay KHÔNG chặn loop())
//   - tiết kiệm năng lượng: modem sleep, CPU 80 MHz (mạch thật; bản Velxio 240 MHz), tắt đèn nền màn sau 30 s
//   - lệnh Serial `tukiem`: chạy 52 ca vector thử nhúng (vector-nhung.h) bằng đúng bộ kiểm của firmware
//   - watchdog (TWDT) cho loop(), hạn 10 s, có panic: treo lúc chốt đang hút -> khởi động lại, relay nhả
//     (bảo mật rủi ro 18); lệnh Serial `treo` để thử
//   - gửi lại sau khi nối lại (nop-2.3, sửa HT18): giữ bản sao 16 nhatky/canhbao vừa gửi; mất kết nối thì
//     tin gửi trong 75 s cuối (khoảng mù của keepalive) được gửi lại kèm "gui_lai":true, server bỏ bản trùng
// Sơ đồ 5 tác vụ, bảng chân, máy trạng thái, cách nạp mạch thật: README.md cùng thư mục.
//
// Lệnh Serial: dk <id> | xoa <id> | ds | the | xoathe | tukiem | bonho | treo | reset
// =============================================================
#include <SPI.h>
#include <MFRC522.h>
#include <Adafruit_Fingerprint.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include <esp_timer.h>
#include <esp_heap_caps.h>
#include <esp_task_wdt.h>
#include <esp_log.h>
#include <mbedtls/md.h>
#include <Adafruit_GFX.h>
#ifdef VELXIO
#include <Adafruit_ILI9341.h>
#else
#include <Adafruit_ST7735.h>
#endif

// --- Mạng ----------------------------------------------------------------------
// Phải là #define tên có chữ SSID và nằm NGAY TRONG sketch.ino: Velxio chỉ đổi sang mạng ảo của nó khi thấy
// dạng này ở sketch chính (bẫy 7). Mạch thật: điền WiFi 2,4 GHz của nhà mình (README, "Nạp mạch thật").
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_PASS ""

// Broker, tài khoản MQTT, K_cua, thẻ master, CA — BÍ MẬT, sinh bằng `python tao-cau-hinh.py` (gitignore)
#include "cau-hinh.h"
#if !defined(CAU_HINH_BAN_NOP) || CAU_HINH_BAN_NOP < 2
#error "cau-hinh.h cu hoac sai: chay python tao-cau-hinh.py trong firmware-ban-nop/"
#endif
// Vector thử công khai cho `tukiem` (sinh bằng tao-vector-nhung.py từ mqtt/vector-thu.json)
#include "vector-nhung.h"

// Tiết kiệm năng lượng: 80 MHz là mức thấp nhất WiFi còn chạy. CHƯA kiểm trên mạch thật: đo bắt tay TLS +
// thời gian vẽ màn ở 80 MHz trên ESP32 thật rồi mới chốt (README, "Hạn chế"). Velxio KHÔNG mô phỏng tần số
// CPU (QEMU chạy lệnh như nhau ở 80 hay 240 MHz — bắt tay TLS đo ra như nhau), nên Velxio không chứng minh
// được gì cho 80 MHz; ngược lại ở 80 MHz chính Velxio khởi động chậm hẳn (lần bật đầu chậm ~4 lần, có lần
// sau `reset` mất gần 1 phút).
// -> Bản Velxio chạy 240 MHz cho demo/kiểm khỏi chờ; logic firmware không phụ thuộc tần số.
// Muốn thử 80 MHz trên Velxio: chay-velxio.py -D TAN_SO_CPU_MHZ=80
#if defined(VELXIO) && !defined(TAN_SO_CPU_MHZ)
#define TAN_SO_CPU_MHZ 240
#endif
#ifndef TAN_SO_CPU_MHZ
#define TAN_SO_CPU_MHZ 80
#endif

SET_LOOP_TASK_STACK_SIZE(12 * 1024);    // loop(): đọc JSON + HMAC + ArduinoJson; dư nhiều, xem `bonho`

const char* PHIEN_BAN = "nop-2.4";
const uint32_t STACK_MANG = 16384;                 // byte (FreeRTOS của ESP-IDF tính stack theo byte)
const unsigned long CHO_NOI_LAI_DAU = 2000;        // nối hỏng: chờ 2 s, 4 s, 8 s ... tối đa 60 s (+ ngẫu nhiên)
const unsigned long CHO_NOI_LAI_TOI_DA = 60000;
const uint16_t KEEPALIVE_S = 30;                   // MQTT keepalive: rớt đột ngột -> broker đăng di chúc sau ~45 s
const uint16_t HAN_SOCKET_S = 15;                  // PubSubClient chờ gói tối đa 15 s
// Gửi lại sau khi nối lại (sửa HT18): firmware chỉ biết đường truyền đã chết nhờ keepalive — PubSubClient gửi
// PINGREQ sau KEEPALIVE_S im lặng rồi chờ thêm KEEPALIVE_S, đo được 35,6–60,9 s. Trong khoảng mù đó publish()
// QoS 0 vẫn báo "được". Nên giữ bản sao SO_O_GUI_LAI tin nhatky/canhbao vừa gửi; lúc thấy mất kết nối thì tin
// nào gửi trong CUA_SO_MU_MS cuối được đánh dấu, nối lại thì gửi lại chúng (kèm "gui_lai":true) TRƯỚC hàng đợi.
// Server bỏ bản trùng (mqtt/README.md, "Gửi lại sau khi nối lại"). 16 ô = 16 tin trong 75 s: quá số đó thì tin
// cũ nhất mất thật và server báo "thiếu stt" như trước (HT28).
const int SO_O_GUI_LAI = 16;
const unsigned long CUA_SO_MU_MS = (2UL * KEEPALIVE_S + HAN_SOCKET_S) * 1000UL;   // 75 s
const unsigned long HAN_LENH = 8000;               // lệnh tới quá 8 s mới tới lượt -> qua_han (bước 9)
const unsigned long NHIP_NONCE_MS = 60000UL;       // nonce đủ 60 s tuổi -> đổi + gửi trangthai (heartbeat)
const size_t MAX_TIN_LENH = 512;                   // payload `lenh` dài hơn -> sai_dinh_dang, id ""
// Lồng sâu hơn (tính cả object gốc) -> không đọc được -> sai_dinh_dang, id "". Lệnh hợp lệ chỉ có 1 tầng.
// Bộ đọc đệ quy: 8 tầng giữ stack loop() gần như không đổi (32 tầng từng ăn thêm ~2,6 KB — README "Hạn chế")
const int TANG_JSON_TOI_DA = 8;
// Watchdog (TWDT) cho tác vụ chạy loop(): loop() không quay lại trong HAN_WATCHDOG_MS -> panic -> khởi động lại,
// chân relay về mặc định -> chốt nhả (bảo mật rủi ro 18: CPU treo đúng lúc chốt đang hút thì cửa mở mãi).
// Hạn phải dài hơn lần chặn loop() dài nhất CÓ THẬT: đăng ký vân tay không còn chặn loop(); việc dài nhất là
// một bước vân tay khi cảm biến trả lời chậm — mỗi lệnh AS608 chờ tối đa 1 s (DEFAULTTIMEOUT của thư viện),
// bước lưu mẫu gọi 4 lệnh liền (getImage, image2Tz, createModel, storeModel) -> ~4 s. 10 s = hơn gấp đôi, vẫn
// ngắn so với "mở mãi". Đo thật: `bonho` in khoảng cách lớn nhất giữa hai lần cho ăn (vong_max).
const uint32_t HAN_WATCHDOG_MS = 10000;

// --- Chân (khớp sơ đồ chân chung của đồ án + chân đèn nền mới) -----------------------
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
const int PIN_TFT_DEN = 21;  // MỚI: chân LED (đèn nền) của màn — tắt sau 30 s không dùng
// Mức chân 21 làm SÁNG đèn nền. Nối thẳng LED → GPIO21 (dòng ≤ ~12 mA): HIGH. Dòng lớn: P-MOSFET phía
// nguồn (AO3401, S→3V3, D→LED, G→GPIO21 qua 100 Ω, 10 kΩ G–S): LOW. KHÔNG dùng NPN/N-MOSFET phía GND (đa số
// module nối sẵn cực âm đèn nền về GND, khóa phía GND không tắt được). Xem lap-mach/README.md chú thích ¹.
const int DEN_NEN_SANG = HIGH;

const int RELAY_HUT = HIGH;
const int RELAY_NHA = !RELAY_HUT;

// --- Thời gian ---------------------------------------------------------------
const unsigned long THOI_GIAN_MO     = 4000;
const unsigned long CHONG_DOI        = 30;
const unsigned long NGHI_QUET_THE    = 1000;
const unsigned long CHU_KY_QUET_THE  = 50;         // hỏi RC522 20 lần/giây là đủ nhanh, đỡ bận SPI + CPU
const unsigned long NHIP_LOOP        = 5;          // mỗi vòng loop() nghỉ 5 ms: CPU rảnh (ngắt Exit vẫn bắt ngay)
const unsigned long CHU_KY_QUET_VT   = 100;
const unsigned long THOI_GIAN_QUAN_TRI = 10000;
const int SAI_TOI_DA = 5;
const unsigned long CHO_LOP_2        = 10000;      // chế độ 2 lớp: sau thẻ có 10 s để đặt vân tay
const unsigned long HAN_DANG_KY      = 30000;      // đăng ký vân tay: đặt ngón 2 lần trong 30 s
const unsigned long TAT_DEN_NEN      = 30000;      // màn tắt đèn nền sau 30 s không dùng

// --- Thẻ ---------------------------------------------------------------------
const uint8_t THE_MASTER[4] = THE_MASTER_CAU_HINH;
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

// ============================================================================
// KIỂU DỮ LIỆU — khai báo hết ở đây, trước mọi hàm: Arduino/Velxio tự sinh khai báo hàm lên ngay trước hàm
// đầu tiên, hàm nhận một struct khai báo sau chỗ đó là lỗi "does not name a type" (bẫy Bài 6).
// ============================================================================
enum CheDo { THUONG, QUAN_TRI, KHOA_TAM };
const char* TEN_CHE_DO[] = {"thuong", "quan_tri", "khoa_tam"};

enum BuocDk : uint8_t { DK_NGHI, DK_NGON_1, DK_NHAC, DK_NGON_2 };   // đăng ký vân tay không chặn loop()

// Ảnh chụp những gì màn đang hiện — so với lần trước, đổi phần nào vẽ phần đó
struct AnhMan { int mang; bool mo; int cheDo; int giayCon; int sai; int soThe; int soVt; long phut;
                int lop2; int dk; bool haiLop; int muc; };

enum Kenh : uint8_t { NHAT_KY, CANH_BAO, TRANG_THAI, PHAN_HOI };
const char* TEN_KENH[] = {"nhatky", "canhbao", "trangthai", "phanhoi"};
// loop() -> tác vụ mạng. theHe = thế hệ nonce lúc xếp (theHeNonce): trangthai mang thế hệ cũ = nonce cũ -> bỏ
// json 448 byte: trangthai v2.4 kèm "ky" (64 hex) ~360 byte
struct TinGui { uint32_t so; uint32_t theHe; Kenh kenh; char json[448]; };
// Bản sao một nhatky/canhbao ĐÃ publish (vòng đệm gửi lại, chỉ tác vụ mạng dùng). luc = millis() lúc publish.
// json 384 byte: nhatky dài nhất ~230 byte + "ky" 72 byte + 15 byte đuôi ,"gui_lai":true
struct TinDaGui { uint32_t so; unsigned long luc; Kenh kenh; bool coTin; bool canGuiLai; char json[384]; };

enum LoaiDen : uint8_t { TIN_LENH, TIN_VUA_NOI };
// tác vụ mạng -> loop(): payload THÔ (chữ ký kiểm trong loop), hoặc sự kiện "vừa nối MQTT"
struct LenhDen { LoaiDen loai; bool quaDai; unsigned long luc; uint16_t doDai; char tho[MAX_TIN_LENH + 1]; };

// Bộ đọc JSON chặt cho tin `lenh` (bước 1). Chỉ giữ các trường ở tầng ngoài cùng.
enum KieuGt : uint8_t { GT_CHUOI, GT_SO_NGUYEN, GT_SO_THUC, GT_DUNG, GT_SAI, GT_NULL, GT_OBJECT, GT_MANG };
struct TruongTin {
  char ten[16]; bool tenLa;       // tenLa: tên dài quá / có byte 0 -> chắc chắn là trường lạ
  KieuGt kieu;
  char chuoi[72]; bool chuoiLa;   // giá trị chuỗi đã giải escape; chuoiLa: dài quá 71 byte / có byte 0
  long soNguyen; bool soTran;     // số nguyên (viết không có . hay e) + cờ quá 9 chữ số
};
const int TOI_DA_TRUONG = 12;
struct TinDoc {
  bool laObject, coId, coLenh, quaNhieu;
  TruongTin id, lenh;               // hai trường cần cho bước 1-3, ở vị trí nào trong tin cũng giữ
  int soTruong; TruongTin truong[TOI_DA_TRUONG];
};

// Kết quả bước 1-7 ("Thứ tự kiểm ở thiết bị"). Thuần: không đổi trạng thái — tukiem dùng lại y nguyên.
enum LoaiKetQua : uint8_t { KQ_HOP_LE, KQ_TRUNG_ID, KQ_TU_CHOI };
struct NguCanhKiem { const uint8_t* kCua; const char* nha; const char* cua; const char* nonce; const char* idCuoi; };
struct KetQua {
  LoaiKetQua loai; const char* lydo; char id[24];
  int lenh; char uid[12]; int vt; bool bat; char chuoiChuan[200];
};
struct MoTaLenh { const char* ten; const char* thamSo; };
const MoTaLenh BANG_LENH[] = {
  {"mo", nullptr}, {"trang_thai", nullptr}, {"huy_khoa_tam", nullptr}, {"them_the", "uid"},
  {"xoa_the", "uid"}, {"dk_van_tay", "vt"}, {"xoa_van_tay", "vt"}, {"che_do_2_lop", "bat"},
};
enum MaLenh { L_MO, L_TRANG_THAI, L_HUY_KHOA_TAM, L_THEM_THE, L_XOA_THE, L_DK_VAN_TAY, L_XOA_VAN_TAY, L_CHE_DO_2_LOP };
const int SO_LENH = sizeof(BANG_LENH) / sizeof(BANG_LENH[0]);
const char* const LYDO_XONG[] = {"da_mo", "da_gui_trang_thai", "da_huy_khoa_tam", "da_them_the", "da_xoa_the",
                                 "cho_dat_ngon", "da_xoa_van_tay", "da_doi_che_do"};

struct GiaTriNvs { uint8_t sai, muc, dangKhoa, haiLop; };

// WiFiClientSecure giấu ngữ cảnh mbedTLS (protected) -> lớp con nhỏ để in phiên bản + bộ mã đã chọn
class TlsDo : public WiFiClientSecure {
 public:
  const char* phienBan() { return mbedtls_ssl_get_version(&sslclient->ssl_ctx); }
  const char* boMa() { return mbedtls_ssl_get_ciphersuite(&sslclient->ssl_ctx); }
};

// ============================================================================
// TRẠNG THÁI
// ============================================================================
CheDo cheDo = THUONG;
unsigned long lucVaoCheDo = 0;
unsigned long thoiGianKhoa = 30000;      // độ dài lần khóa tạm hiện tại (theo bậc)
int soLanSai = 0;
uint8_t mucKhoa = 0;                     // bậc khóa tạm: 0 = chưa bị khóa; 1 -> 30 s, 2 -> 60 s, >= 3 -> 5 phút
bool haiLop = false;                     // chế độ 2 lớp
bool choLop2 = false;                    // đã quẹt thẻ đúng, đang chờ vân tay
unsigned long lucChoLop2 = 0;
char theLop2[12] = "";
GiaTriNvs nvsDaLuu = {0, 0, 0, 0};       // những gì đang nằm trong NVS — chỉ ghi khi khác

bool cuaDangMo = false;
unsigned long lucMo = 0;
unsigned long lucQuetTheGanNhat = 0;
unsigned long lucHoiThe = 0;
unsigned long lucQuetVtGanNhat = 0;
bool choNhacNgon = false;
bool coVanTay = false;                   // cảm biến vân tay đang trả lời (xét lúc boot + theo dõi lúc chạy)
uint8_t soLanVtLoi = 0;                  // số lần LIỀN cảm biến không trả lời gói nào (rời dây / chập chờn)
unsigned long lucThuLaiVt = 0;           // mất cảm biến: lần thử lại gần nhất (30 s một lần)
const uint8_t VT_LOI_TOI_DA = 3;         // 3 lần liền không trả lời -> coi như mất cảm biến
const unsigned long THU_LAI_VT = 30000;
String dongLenh;

BuocDk buocDk = DK_NGHI;                 // đăng ký vân tay đang ở bước nào
int idDk = 0;
const char* cachDk = "serial";
unsigned long lucBatDauDk = 0;

// Nonce: chỉ loop() đọc/ghi (một luồng) -> bước 7-8 không có tranh chấp
char nonceHienTai[17] = "";
bool coNonce = false;                    // chưa nối MQTT lần nào thì chưa có nonce (không sinh lúc boot)
unsigned long lucDoiNonce = 0;
char idCuoi[24] = "";                    // id tin `lenh` vừa xét (lọc bản gửi lại của QoS 1)

QueueHandle_t hangGui;                   // 30 tin = bộ đệm khi mất mạng (tác vụ "buffer")
SemaphoreHandle_t khoaHang;              // giữ vài micro giây khi vứt/lấy tin — KHÔNG giữ lúc gửi mạng
uint32_t soTin = 0;
QueueHandle_t hangLenh;                  // tin lệnh thô + "vừa nối", GIỮ THỨ TỰ
TinDaGui vongDem[SO_O_GUI_LAI];          // vòng đệm gửi lại (HT18) — CHỈ tác vụ mạng đọc/ghi, không cần khóa
uint32_t soDaNho = 0;                    // tổng số tin đã nhớ; ô ghi kế tiếp (= ô cũ nhất) = soDaNho % SO_O_GUI_LAI
int soCanGuiLai = 0;                     // số ô đang đánh dấu chờ gửi lại
volatile bool canGuiTrangThai = false;
volatile uint8_t mucMang = 0;            // 0 mất WiFi, 1 có WiFi chưa MQTT, 2 đã nối MQTT — cho màn + gác trangthai
// trangthai mang nonce CŨ không bao giờ được gửi (server sẽ tưởng nonce chết còn sống, hoặc báo động nhầm
// "nonce_qua_tuoi" khi bản cũ trong hàng đợi được xả sau lúc nối lại). Hai bộ đếm, mỗi bộ chỉ MỘT tác vụ ghi:
volatile uint32_t theHeNonce = 0;        // loop() tăng mỗi lần đổi nonce; TinGui.theHe khác số này = nonce cũ
volatile uint32_t soLanNoi = 0;          // tác vụ mạng tăng khi xếp "vừa nối"
volatile uint32_t soLanNoiDaXet = 0;     // loop() tăng khi đã xét "vừa nối" (đã đổi nonce). Khác nhau = còn chờ
TaskHandle_t tacVuMangXu = NULL;

uint32_t soLanBat = 0;                   // lần khởi động thứ mấy (NVS)
uint32_t stt = 0;                        // số thứ tự sự kiện trong lần khởi động này

TlsDo tls;
PubSubClient mqtt(tls);
char topicKetNoi[80], topicLenh[80];

// Bộ đọc JSON (chỉ loop() dùng)
static const char* jS = nullptr;
static size_t jN = 0, jI = 0;
static uint16_t khoaViTri[128];          // vị trí các khóa của những object đang mở (bắt khóa trùng)
static int soKhoa = 0;
static char giaiMaA[MAX_TIN_LENH + 8], giaiMaB[MAX_TIN_LENH + 8];
static TinDoc tinDoc;

// Màn
const int MAN_RONG = 128, MAN_CAO = 160;
const uint16_t DEN = 0x0000, TRANG = 0xFFFF, XAM = 0x8410, NEN_DAU = 0x18E3,
               XANH_LA = 0x07E0, VANG = 0xFFE0, DO = 0xF800, XANH_NHAT = 0x5D1F,
               NEN_KHOA = 0x2945, NEN_MO = 0x0360, NEN_KHOA_TAM = 0x8800, NEN_QUAN_TRI = 0x0012,
               NEN_CHO = 0x4208;
const int Y_DAU = 0, CAO_DAU = 14;            // "KHOA CUA" + chấm báo mạng
const int Y_TT = 16, CAO_TT = 48;             // ô trạng thái lớn
const int Y_SK = 66, CAO_SK = 52;             // sự kiện gần nhất
const int Y_SL = 120, CAO_SL = 10;            // sai / thẻ / vân tay
const int Y_DH = 146, CAO_DH = 14;            // đồng hồ
GFXcanvas16 nhap(MAN_RONG, CAO_SK);           // "giấy nháp" (Bài 6): vẽ trong RAM rồi đẩy lên màn một lần
bool manDaBat = false;
AnhMan anhMan = {-1, false, -1, -1, -1, -1, -1, -2, -1, -1, false, -1};
bool denNenBat = true;
unsigned long lucHoatDong = 0;

// Watchdog loop() (chỉ loop() đọc/ghi)
bool watchdogBat = false;
unsigned long lucChoAnWdt = 0;           // lần cho ăn gần nhất (đầu mỗi vòng loop())
unsigned long vongMaxMs = 0;             // khoảng cách lớn nhất giữa hai lần cho ăn từ lúc bật = cái TWDT thấy

// Nút Exit (ngắt)
volatile unsigned long lucExitXuong = 0;
volatile bool exitDaTinh = false;
volatile bool exitChoXuLy = false;

// ============================================================================
// MẬT MÃ: HMAC-SHA256 (mbedTLS có sẵn trong ESP-IDF), so thời gian hằng định, nonce
// ============================================================================
// Trả 0 = được. mbedtls_md_hmac CÓ cấp phát (hết heap -> MBEDTLS_ERR_MD_ALLOC_FAILED và KHÔNG ghi gì vào ra):
// xóa ra trước để không bao giờ đem rác còn trên stack (thường là HMAC của lần trước) đi so chữ ký hay ký
// phanhoi. Người gọi PHẢI xét mã trả về: kiểm lệnh lỗi -> từ chối (đóng an toàn), ký phanhoi lỗi -> không gửi.
int hmacSha256(const uint8_t* khoa, size_t doDaiKhoa, const char* chuoi, size_t n, uint8_t ra[32]) {
  memset(ra, 0, 32);
  const mbedtls_md_info_t* md = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  int ma = md ? mbedtls_md_hmac(md, khoa, doDaiKhoa, (const unsigned char*)chuoi, n, ra) : -1;
  if (ma != 0) {
    memset(ra, 0, 32);
    Serial.printf("[HMAC] Loi mbedtls -0x%04X (het heap?)\n", (unsigned)-ma);
  }
  return ma;
}

void raHex(const uint8_t* b, size_t n, char* ra) {
  static const char HEX_THUONG[] = "0123456789abcdef";
  for (size_t i = 0; i < n; i++) { ra[2 * i] = HEX_THUONG[b[i] >> 4]; ra[2 * i + 1] = HEX_THUONG[b[i] & 15]; }
  ra[2 * n] = 0;
}

// Hai chữ ký hex 64 ký tự (đã qua kiểm mẫu): gộp XOR từng byte bằng OR, KHÔNG dừng ở byte khác đầu tiên —
// strcmp / memcmp dừng sớm, đo thời gian là đoán dần được chữ ký (README, "Khóa").
bool cungChuKy(const char* a, const char* b) {
  uint8_t khac = 0;
  for (int i = 0; i < 64; i++) khac |= (uint8_t)(a[i] ^ b[i]);
  return khac == 0;
}

// "Dấu" của K_cua = 8 hex đầu SHA-256(K_cua): so với tao-cau-hinh.py / server mà không lộ khóa
void dauKhoa(const uint8_t k[32], char ra[9]) {
  uint8_t bam[32];
  mbedtls_md(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), k, 32, bam);
  raHex(bam, 4, ra);
}

// Nonce 64 bit từ RNG phần cứng (esp_random). RNG chỉ ngẫu nhiên thật khi RF đang chạy — nonce chỉ sinh
// sau khi đã nối WiFi + MQTT (luật 1), nên luôn có RF.
void doiNonce(const char* viSao) {
  uint32_t a = esp_random(), b = esp_random();
  snprintf(nonceHienTai, sizeof(nonceHienTai), "%08lx%08lx", (unsigned long)a, (unsigned long)b);
  coNonce = true;
  lucDoiNonce = millis();                 // đồng hồ nhịp đếm từ lần ĐỔI NONCE cuối, không từ lần gửi trangthai
  theHeNonce = theHeNonce + 1;            // trangthai còn trong hàng mang nonce cũ -> tác vụ mạng bỏ, không gửi
  canGuiTrangThai = true;                 // nonce mới luôn tới server bằng một trangthai MỚI (ảnh cũ bị bỏ)
  Serial.printf("[NONCE] Doi nonce (%s): %s\n", viSao, nonceHienTai);
}

bool laMaXong(const char* lydo) {
  for (const char* m : LYDO_XONG) if (strcmp(m, lydo) == 0) return true;
  return false;
}

// "v1|ph|<nha>|<cua>|<id>|<ok 1/0>|<lydo>|<nonce_moi>" — chuỗi chuẩn của phanhoi (tukiem dùng lại)
int chuoiPhanHoi(char* ra, size_t co, const char* nha, const char* cua, const char* id, const char* lydo,
                 const char* nonceMoi) {
  return snprintf(ra, co, "v1|ph|%s|%s|%s|%d|%s|%s", nha, cua, id, laMaXong(lydo) ? 1 : 0, lydo, nonceMoi);
}

// "v1|sk|<nha>|<cua>|<boot>|<stt>|<t>|<su_kien>|<cach>|<ma>|<sai>|<lydo>" — chuỗi chuẩn của nhatky/canhbao (v2.4)
int chuoiSuKien(char* ra, size_t co, const char* nha, const char* cua, uint32_t boot, uint32_t sttSo, bool coT,
                uint32_t tVal, const char* suKien, const char* cach, const char* ma, int sai, const char* lyDo) {
  char tStr[16] = "";
  if (coT) snprintf(tStr, sizeof(tStr), "%lu", (unsigned long)tVal);
  return snprintf(ra, co, "v1|sk|%s|%s|%lu|%lu|%s|%s|%s|%s|%d|%s", nha, cua, (unsigned long)boot,
                  (unsigned long)sttSo, tStr, suKien, cach ? cach : "", ma ? ma : "", sai, lyDo ? lyDo : "");
}

// "v1|tt|<nha>|<cua>|<boot>|<t>|<cua_tt>|<che_do>|<sai>|<so_the>|<van_tay>|<so_vt>|<nonce>|<muc>|<hai_lop>|<con_lai>"
int chuoiTrangThai(char* ra, size_t co, const char* nha, const char* cua, uint32_t boot, bool coT, uint32_t tVal,
                   const char* cuaTt, const char* cheDoStr, int sai, int soTheSo, bool vanTay, int soVt,
                   const char* nonce, int muc, bool haiLopBat, unsigned long conLai) {
  char tStr[16] = "";
  if (coT) snprintf(tStr, sizeof(tStr), "%lu", (unsigned long)tVal);
  return snprintf(ra, co, "v1|tt|%s|%s|%lu|%s|%s|%s|%d|%d|%d|%d|%s|%d|%d|%lu", nha, cua, (unsigned long)boot,
                  tStr, cuaTt, cheDoStr, sai, soTheSo, vanTay ? 1 : 0, soVt, nonce, muc, haiLopBat ? 1 : 0, conLai);
}

// ============================================================================
// HÀNG ĐỢI GỬI (tác vụ "buffer") + các tin đi ra
// ============================================================================
// Bỏ mọi trangthai đang nằm trong hàng gửi. CHỈ GỌI KHI ĐANG GIỮ khoaHang. Quay đúng một vòng: lấy từng tin
// ra, tin khác trangthai xếp lại vào cuối -> các tin còn lại giữ nguyên thứ tự (tác vụ mạng đang gửi dở tin
// đầu hàng thì sau vòng quay tin đó vẫn ở đầu, nó lấy ra đúng như cũ).
void boTrangThaiTrongHang() {
  static TinGui t;                        // static: chỉ chạy khi giữ khoaHang, khỏi tốn 350 byte stack
  UBaseType_t n = uxQueueMessagesWaiting(hangGui);
  for (UBaseType_t i = 0; i < n; i++) {
    if (xQueueReceive(hangGui, &t, 0) != pdTRUE) break;
    if (t.kenh != TRANG_THAI) xQueueSend(hangGui, &t, 0);
  }
}

// Bỏ tin vào hàng đợi, KHÔNG chờ. Hàng đầy (mất mạng lâu) -> vứt tin cũ nhất.
void xepHang(Kenh kenh, JsonDocument& doc) {
  TinGui tin;
  tin.so = ++soTin;
  tin.theHe = theHeNonce;
  tin.kenh = kenh;
  if (measureJson(doc) >= sizeof(tin.json)) { Serial.println("[MQTT] Tin qua dai, bo"); return; }
  serializeJson(doc, tin.json, sizeof(tin.json));
  xSemaphoreTake(khoaHang, portMAX_DELAY);
  // trangthai là ẢNH CHỤP: chỉ bản mới nhất có nghĩa (và chỉ nó mang nonce hiện tại). Giữ tối đa MỘT bản trong
  // hàng -> nhịp 60 s / đổi trạng thái lúc mạng chập chờn không đẩy được nhatky/canhbao ra khỏi 30 ô.
  if (kenh == TRANG_THAI) boTrangThaiTrongHang();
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
  else doc["t"] = nullptr;                                 // chưa có (vd demo không Internet) -> null
}

void manHinhSuKien(const char* suKien, const char* cach, const char* ma, const char* lyDo);
void danhThucMan();

// Một sự kiện = 1 tin "nhatky" (+ 1 bản "canhbao" nếu đáng lo) + lên màn. cach/ma có thể nullptr.
// Ký HMAC-SHA256 bằng K_cua (v2.4 — đóng rủi ro #1 / OWASP I4); gui_lai không nằm trong chữ ký.
void ghiNhatKy(const char* suKien, const char* cach, const char* ma, const char* lyDo, bool canhBao) {
  uint32_t sttMoi = ++stt;
  time_t bayGio = time(nullptr);
  bool coT = bayGio > 1700000000;
  uint32_t tVal = coT ? (uint32_t)bayGio : 0;

  JsonDocument doc;
  doc["boot"] = soLanBat;
  doc["stt"] = sttMoi;
  if (coT) doc["t"] = tVal;
  else doc["t"] = nullptr;
  doc["su_kien"] = suKien;
  if (cach) doc["cach"] = cach;
  if (ma) doc["ma"] = ma;
  if (lyDo) doc["lydo"] = lyDo;
  doc["sai"] = soLanSai;

  char chuoi[320], ky[65];
  uint8_t mac[32];
  int n = chuoiSuKien(chuoi, sizeof(chuoi), MQTT_NHA, MQTT_TEN, soLanBat, sttMoi, coT, tVal, suKien, cach, ma,
                      soLanSai, lyDo);
  if (n > 0 && n < (int)sizeof(chuoi) && hmacSha256(K_CUA, 32, chuoi, n, mac) == 0) {
    raHex(mac, 32, ky);
    doc["ky"] = ky;
  }
  xepHang(NHAT_KY, doc);
  if (canhBao) xepHang(CANH_BAO, doc);
  manHinhSuKien(suKien, cach, ma, lyDo);
  danhThucMan();
}

unsigned long giayKhoaConLai() {
  if (cheDo != KHOA_TAM) return 0;
  long con = (long)thoiGianKhoa - (long)(millis() - lucVaoCheDo);
  return con > 0 ? (con + 999) / 1000 : 0;
}

// trangthai v2.4 — chỉ gửi khi đã có nonce (sau lần nối MQTT đầu), ký HMAC-SHA256 bằng K_cua
void guiTrangThai() {
  if (!coNonce) return;
  time_t bayGio = time(nullptr);
  bool coT = bayGio > 1700000000;
  uint32_t tVal = coT ? (uint32_t)bayGio : 0;
  const char* cuaStr = cuaDangMo ? "mo" : "khoa";
  const char* cheDoStr = TEN_CHE_DO[cheDo];
  int soVt = coVanTay ? van_tay.templateCount : 0;
  unsigned long conLai = giayKhoaConLai();

  JsonDocument doc;
  if (coT) doc["t"] = tVal;
  else doc["t"] = nullptr;
  doc["boot"] = soLanBat;
  doc["cua"] = cuaStr;
  doc["che_do"] = cheDoStr;
  doc["sai"] = soLanSai;
  doc["so_the"] = soThe;
  doc["van_tay"] = coVanTay;
  doc["so_van_tay"] = soVt;
  if (WiFi.status() == WL_CONNECTED) {
    doc["ip"] = WiFi.localIP().toString();
    doc["rssi"] = WiFi.RSSI();
  }
  doc["fw"] = PHIEN_BAN;
  doc["nonce"] = nonceHienTai;
  doc["uptime"] = (uint32_t)(esp_timer_get_time() / 1000000ULL);
  doc["heap"] = ESP.getFreeHeap();
  doc["con_lai"] = conLai;
  doc["muc_khoa"] = (int)mucKhoa;
  doc["hai_lop"] = haiLop;

  char chuoi[240], ky[65];
  uint8_t mac[32];
  int n = chuoiTrangThai(chuoi, sizeof(chuoi), MQTT_NHA, MQTT_TEN, soLanBat, coT, tVal, cuaStr, cheDoStr,
                         soLanSai, soThe, coVanTay, soVt, nonceHienTai, (int)mucKhoa, haiLop, conLai);
  if (n > 0 && n < (int)sizeof(chuoi) && hmacSha256(K_CUA, 32, chuoi, n, mac) == 0) {
    raHex(mac, 32, ky);
    doc["ky"] = ky;
  }
  xepHang(TRANG_THAI, doc);
}

// "Ảnh chụp": trường trạng thái nào đổi thì gửi lại cả ảnh. Gửi vì đổi trạng thái thì GIỮ nonce và KHÔNG
// dời nhịp 60 s (nhịp đếm từ lúc đổi nonce, xem kiemNhipNonce).
// Chưa nối MQTT thì KHÔNG xếp ảnh: nó sẽ mang nonce sắp chết (nối lại là đổi nonce). Giữ nguyên
// canGuiTrangThai + các giá trị *Cu -> nối lại thì "vừa nối" đổi nonce rồi gửi đúng MỘT ảnh mới, đủ mọi thay
// đổi lúc mất mạng (nhật ký các sự kiện đó vẫn xếp hàng gửi bù như thường).
void guiTrangThaiNeuDoi() {
  static int cuaCu = -1, cheDoCu = -1, saiCu = -1, theCu = -1, vtCu = -1, mucCu = -1, haiLopCu = -1;
  if (!coNonce || mucMang != 2) return;
  int vt = coVanTay ? van_tay.templateCount : 0;
  bool doi = cuaDangMo != cuaCu || cheDo != cheDoCu || soLanSai != saiCu || soThe != theCu || vt != vtCu ||
             mucKhoa != mucCu || haiLop != haiLopCu;
  if (!doi && !canGuiTrangThai) return;
  canGuiTrangThai = false;
  cuaCu = cuaDangMo; cheDoCu = cheDo; saiCu = soLanSai; theCu = soThe; vtCu = vt; mucCu = mucKhoa; haiLopCu = haiLop;
  guiTrangThai();
}

// phanhoi v2: lydo là MÃ, nonce_moi = nonce SAU khi xử lý tin, ký bằng K_cua
void guiPhanHoi(const char* id, const char* lydo) {
  if (!coNonce) doiNonce("phong ho: chua co nonce");   // không xảy ra: "vừa nối" luôn được xét trước mọi lệnh
  char chuoi[200], ky[65];
  int n = chuoiPhanHoi(chuoi, sizeof(chuoi), MQTT_NHA, MQTT_TEN, id, lydo, nonceHienTai);
  uint8_t mac[32];
  if (n < 0 || n >= (int)sizeof(chuoi) || hmacSha256(K_CUA, 32, chuoi, n, mac) != 0) {
    Serial.printf("[HMAC] Khong ky duoc phanhoi id '%s' (%s) -> khong gui (server tu het gio)\n", id, lydo);
    return;                               // đừng ký bằng rác; server chờ hết 10 s -> "không trả lời"
  }
  raHex(mac, 32, ky);
  JsonDocument doc;
  doc["id"] = id;
  doc["ok"] = laMaXong(lydo);
  doc["lydo"] = lydo;
  datGio(doc);
  doc["nonce_moi"] = nonceHienTai;
  doc["ky"] = ky;
  xepHang(PHAN_HOI, doc);
}

// Bản nhẹ (nhịp 60 s): heap trống / thấp nhất + stack — chỉ đọc bộ đếm, không đi qua heap.
// Bản đầy đủ (lệnh Serial `bonho`): thêm KIỂM TOÀN VẸN heap trước (heap_caps_check_integrity_all in ra địa chỉ
// khối hỏng thay vì chết trong tlsf_walk_pool như lần panic đã gặp trên Velxio — README "Hạn chế"), rồi khối
// liền lớn nhất (đi hết heap) và stack các tác vụ phụ: toneTask (của tone()), chepNut (chỉ có trên Velxio).
// Lưu ý: trên Velxio loop() chạy trong main_task 8 KB ở lõi 0 (SET_LOOP_TASK_STACK_SIZE bị bỏ qua), mạch thật
// là loopTask 12 KB ở lõi 1 -> stack_loop_con đo trên Velxio THẤP hơn mạch thật.
void inBoNho(const char* luc, bool dayDu) {
  Serial.printf("[MEM] %s: heap=%lu heap_min=%lu stack_mang_con=%lu/%lu stack_loop_con=%lu vong_max=%lu ms (wdt %s %lu ms)\n",
                luc, (unsigned long)ESP.getFreeHeap(), (unsigned long)ESP.getMinFreeHeap(),
                (unsigned long)(tacVuMangXu ? uxTaskGetStackHighWaterMark(tacVuMangXu) : 0), (unsigned long)STACK_MANG,
                (unsigned long)uxTaskGetStackHighWaterMark(NULL), vongMaxMs, watchdogBat ? "bat" : "TAT",
                (unsigned long)HAN_WATCHDOG_MS);
  if (!dayDu) return;
  bool lanh = heap_caps_check_integrity_all(true);
  if (!lanh) {                            // đừng đi tiếp qua heap hỏng (largest_free_block sẽ panic)
    Serial.println("[MEM] HEAP HONG: xem dong CORRUPT HEAP ngay tren (dia chi khoi hong)");
    return;
  }
  TaskHandle_t coi = xTaskGetHandle("toneTask"), chep = xTaskGetHandle("chepNut");
  Serial.printf("[MEM] heap lanh (kiem toan ven OK) khoi_lon_nhat=%lu stack_toneTask_con=%ld stack_chepNut_con=%ld\n",
                (unsigned long)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT),
                coi ? (long)uxTaskGetStackHighWaterMark(coi) : -1L, chep ? (long)uxTaskGetStackHighWaterMark(chep) : -1L);
}

// ============================================================================
// TÁC VỤ "network": chạy song song với loop(), chỉ nó đụng tới WiFi / TLS / MQTT
// ============================================================================
// Callback của PubSubClient (trong tác vụ mạng): chỉ chép payload THÔ vào hàng lệnh. Đọc JSON, kiểm chữ
// ký, kiểm nonce đều ở loop() — nơi duy nhất giữ nonce.
void khiCoLenh(char* topic, byte* duLieu, unsigned int doDai) {
  static LenhDen l;                       // 530 byte: static cho khỏi đè stack tác vụ mạng
  l.loai = TIN_LENH;
  l.luc = millis();                       // lúc TỚI, cho hạn 8 s (bước 9)
  l.quaDai = doDai > MAX_TIN_LENH;
  l.doDai = l.quaDai ? 0 : doDai;
  if (!l.quaDai) memcpy(l.tho, duLieu, doDai);
  l.tho[l.doDai] = 0;
  if (xQueueSend(hangLenh, &l, 0) != pdTRUE) Serial.println("[MQTT] Hang lenh day -> bo mot tin lenh");
}

// Client ID CỐ ĐỊNH của thiết bị: "khoacua-<cua>-<16 hex ngẫu nhiên>", sinh MỘT lần rồi giữ trong NVS
// (namespace "khoacua-id") — giống nhau ở mọi lần nối lại và mọi lần khởi động lại. Vì sao:
//  - nối lại (rớt WiFi, mất điện, reset) mà phiên cũ còn treo ở broker (nửa mở, chờ hết keepalive ~45 s):
//    cùng id -> broker đóng phiên cũ, đăng di chúc "offline" NGAY rồi thiết bị đăng "online" -> giữ lại đúng
//    "online". Bản trước sinh id ngẫu nhiên MỖI lần nối: ~45 s sau di chúc "offline" (retain) của phiên cũ
//    ĐÈ lên "online" -> server thấy cửa offline mãi, từ chối mọi lệnh (gui-lenh.ts: cua_offline);
//  - phần ngẫu nhiên (không dùng MAC): MAC lộ qua sóng WiFi, id đoán được thì bất kỳ tài khoản MQTT hợp lệ
//    nào cũng nối bằng id đó để đá cửa ra liên tục (broker/README.md, "Giới hạn đã biết" 2).
// Sinh lúc nối MQTT lần đầu (WiFi đã bật -> esp_random ngẫu nhiên thật). Chỉ tác vụ mạng gọi.
const char* layMaMay() {
  static char maMay[48] = "";
  if (maMay[0]) return maMay;
  char ngauNhien[17] = "";
  Preferences p;                          // handle riêng của tác vụ mạng (NVS an toàn đa luồng)
  p.begin("khoacua-id", false);
  // getString trả độ dài TÍNH CẢ byte 0 (nvs_get_str) -> kiểm bằng strlen
  if (p.isKey("cid") && p.getString("cid", ngauNhien, sizeof(ngauNhien)) > 0 && strlen(ngauNhien) == 16) {
    // dùng lại id đã có
  } else {
    snprintf(ngauNhien, sizeof(ngauNhien), "%08lx%08lx", (unsigned long)esp_random(), (unsigned long)esp_random());
    p.putString("cid", ngauNhien);
    Serial.println("[MQTT] Sinh client id moi (luu NVS)");
  }
  p.end();
  snprintf(maMay, sizeof(maMay), "khoacua-%s-%s", MQTT_TEN, ngauNhien);
  return maMay;
}

bool noiMqtt() {
  const char* maMay = layMaMay();
  tls.stop();                             // dọn phiên TLS cũ (nếu còn) trước khi bắt tay lại
  Serial.printf("[MQTT] Dang noi TLS %s:%d (tai khoan %s, client id %s) ...\n", MQTT_IP_CHU, MQTT_CONG_TLS, MQTT_TEN,
                maMay);
  uint32_t heapTruoc = ESP.getFreeHeap();
  unsigned long t0 = millis();
#ifdef MQTT_HOST
  if (!tls.connect(MQTT_HOST, MQTT_CONG_TLS)) {  // TCP + bắt tay TLS + kiểm chứng chỉ (CA nhóm, SAN = DNS)
#else
  if (!tls.connect(MQTT_IP, MQTT_CONG_TLS)) {    // TCP + bắt tay TLS + kiểm chứng chỉ (CA nhóm, SAN = IP)
#endif
    char loi[100] = "";
    int ma = tls.lastError(loi, sizeof(loi));
    Serial.printf("[MQTT] TLS that bai sau %lu ms: mbedtls -0x%04X %s\n", millis() - t0, -ma, loi);
    return false;
  }
  unsigned long msTls = millis() - t0;
  uint32_t heapTls = ESP.getFreeHeap();
  // Client đã nối sẵn -> connect() chỉ gửi CONNECT (tài khoản + di chúc) rồi chờ CONNACK.
  // cleanSession để mặc định = true: PHIÊN SẠCH, bắt buộc ở v2 (README, "Nonce" lúc đổi 1).
  t0 = millis();
  if (!mqtt.connect(maMay, MQTT_TEN, MQTT_MAT_KHAU, topicKetNoi, 1, true, "offline")) {
    Serial.printf("[MQTT] CONNECT bi tu choi, state=%d (5 = sai mat khau / khong duoc phep)\n", mqtt.state());
    tls.stop();
    return false;
  }
  unsigned long msMqtt = millis() - t0;
  // ĐÃ CÓ CONNACK: xếp "vừa nối" vào hàng lệnh TRƯỚC lần mqtt.loop() đầu tiên. PubSubClient chỉ đọc tin tới
  // trong loop(), nên mọi tin `lenh` của kết nối này đứng SAU "vừa nối" -> loop() đổi nonce trước khi xét
  // bất kỳ lệnh nào (kể cả tin retained cài sẵn vào `lenh`). Không xếp được thì ngắt, không đi tiếp.
  // Từ đây tới lúc loop() xét "vừa nối", mọi trangthai trong hàng gửi mang nonce CŨ -> vòng gửi bỏ chúng
  // (soLanNoi != soLanNoiDaXet). mucMang = 2 ngay: trangthai của "vừa nối" xếp được luôn, không chờ vòng sau.
  static LenhDen vuaNoi;
  vuaNoi.loai = TIN_VUA_NOI; vuaNoi.quaDai = false; vuaNoi.luc = millis(); vuaNoi.doDai = 0; vuaNoi.tho[0] = 0;
  soLanNoi = soLanNoi + 1;                // TRƯỚC khi xếp: loop() không thể xét xong một "vừa nối" chưa đếm
  mucMang = 2;
  if (xQueueSend(hangLenh, &vuaNoi, pdMS_TO_TICKS(35000)) != pdTRUE) {
    soLanNoi = soLanNoi - 1;
    mucMang = 1;
    Serial.println("[MQTT] Hang lenh day, khong xep duoc 'vua noi' -> ngat, noi lai sau");
    mqtt.disconnect();
    tls.stop();
    return false;
  }
  mqtt.publish(topicKetNoi, "online", true);
  // v2 KHÔNG publish chuỗi rỗng retained vào `lenh` như v1: thừa (nonce đổi khi nối) và ACL chặn
  mqtt.subscribe(topicLenh, 1);
  Serial.printf("[MQTT] Da noi %s %s: bat tay TLS %lu ms, CONNECT %lu ms, TLS chiem %ld byte heap\n",
                tls.phienBan(), tls.boMa(), msTls, msMqtt, (long)heapTruoc - (long)heapTls);
  Serial.printf("[MQTT] Nghe lenh o %s (QoS 1)\n", topicLenh);
  return true;
}

// ---- Vòng đệm gửi lại (sửa HT18) — chỉ tác vụ mạng gọi -------------------------------------------------
const char DUOI_GUI_LAI[] = ",\"gui_lai\":true}";   // thay dấu } cuối của tin

// Nhớ bản sao một nhatky/canhbao vừa publish. Ô cũ nhất bị ghi đè; ô đó còn chờ gửi lại = mất thật (báo Serial).
// In tin vừa gửi lên web thành câu đọc được, thay cho chuỗi JSON thô (người xem Serial không đọc JSON).
// Nội dung gửi đi KHÔNG đổi, chỉ đổi dòng in. kiem-thu/thu-he-thong.mjs đếm các dòng "[GUI WEB] Nhat ky so"
// (tin gửi lần đầu) và "(gui lai)" (tin gửi lại) — đổi chữ ở đây thì sửa regex bên đó.
const char* chuSuKien(const char* s) {
  static const char* const BANG[][2] = {
    {"mo", "Mo cua"},           {"tu_choi", "Tu choi"},         {"khoa_tam", "Khoa tam"},
    {"het_khoa_tam", "Het khoa tam"}, {"quan_tri", "Vao che do quan tri"}, {"them_the", "Them the"},
    {"xoa_the", "Xoa the"},     {"khoi_dong", "Khoi dong"},     {"dk_van_tay", "Dang ky van tay"},
    {"xoa_van_tay", "Xoa van tay"}};
  for (auto& d : BANG) if (strcmp(s, d[0]) == 0) return d[1];
  return s;
}
const char* chuCach(const char* c) {
  if (strcmp(c, "the") == 0) return "bang the";
  if (strcmp(c, "van_tay") == 0) return "bang van tay ID";
  if (strcmp(c, "nut") == 0) return "bang nut Exit";
  if (strcmp(c, "tu_xa") == 0) return "tu web";
  if (strcmp(c, "he_thong") == 0) return "do he thong";
  if (strcmp(c, "serial") == 0) return "bang lenh Serial";
  return c;
}

void inTinGui(Kenh kenh, const char* json, bool guiLai) {
  const char* nhan = guiLai ? " (gui lai)" : "";
  JsonDocument d;
  if (deserializeJson(d, json)) { Serial.printf("[GUI WEB] %s%s %s\n", TEN_KENH[kenh], nhan, json); return; }
  if (kenh == NHAT_KY || kenh == CANH_BAO) {
    const char* cach = d["cach"] | "";
    const char* ma = d["ma"] | "";
    const char* lydo = d["lydo"] | "";
    Serial.printf("[GUI WEB] %s%s so %lu: %s%s%s%s%s%s%s\n", kenh == NHAT_KY ? "Nhat ky" : "Canh bao", nhan,
                  (unsigned long)(d["stt"] | 0UL), chuSuKien(d["su_kien"] | "?"), *cach ? " " : "",
                  *cach ? chuCach(cach) : "", *ma ? " " : "", ma, *lydo ? ". Ly do: " : "", lydo);
  } else if (kenh == TRANG_THAI) {
    char conLai[24] = "";
    if ((d["con_lai"] | 0) > 0) snprintf(conLai, sizeof(conLai), ", con %d giay", (int)(d["con_lai"] | 0));
    Serial.printf("[GUI WEB] Trang thai: cua %s, che do %s%s, %d the, sai %d/%d\n",
                  strcmp(d["cua"] | "", "mo") == 0 ? "MO" : "KHOA", d["che_do"] | "?", conLai, (int)(d["so_the"] | 0),
                  (int)(d["sai"] | 0), SAI_TOI_DA);
  } else {
    Serial.printf("[GUI WEB] Tra loi lenh %s: %s (%s)\n", d["id"] | "?", d["lydo"] | "?",
                  (d["ok"] | false) ? "da lam" : "khong lam");
  }
}

void nhoTinDaGui(const TinGui& tin) {
  if (tin.kenh != NHAT_KY && tin.kenh != CANH_BAO) return;
  size_t n = strlen(tin.json);
  if (n < 2 || tin.json[n - 1] != '}' || n - 1 + sizeof(DUOI_GUI_LAI) > sizeof(vongDem[0].json)) {
    Serial.printf("[MQTT] Tin so %lu dai %u byte: khong giu ban gui lai\n", (unsigned long)tin.so, (unsigned)n);
    return;
  }
  TinDaGui& o = vongDem[soDaNho % SO_O_GUI_LAI];
  if (o.coTin && o.canGuiLai) {
    soCanGuiLai--;
    Serial.printf("[MQTT] Vong dem gui lai day: tin so %lu chua gui lai bi de -> mat (server bao thieu stt)\n",
                  (unsigned long)o.so);
  }
  o.so = tin.so; o.luc = millis(); o.kenh = tin.kenh; o.coTin = true; o.canGuiLai = false;
  memcpy(o.json, tin.json, n + 1);
  soDaNho++;
}

// Vừa thấy mất kết nối MQTT: mọi tin publish trong CUA_SO_MU_MS cuối có thể đã rơi vào kết nối TCP chết
// (publish QoS 0 không có xác nhận) -> đánh dấu gửi lại. Ô đã đánh dấu từ lần trước giữ nguyên dấu.
void danhDauGuiLai() {
  unsigned long bayGio = millis();
  int n = 0;
  for (int i = 0; i < SO_O_GUI_LAI; i++) {
    TinDaGui& o = vongDem[i];
    if (o.coTin && !o.canGuiLai && bayGio - o.luc <= CUA_SO_MU_MS) o.canGuiLai = true;
    if (o.coTin && o.canGuiLai) n++;
  }
  soCanGuiLai = n;
  Serial.printf("[MQTT] Mat ket noi MQTT: %d tin nhatky/canhbao gui trong %lu s cuoi co the chua toi -> gui lai khi noi lai\n",
                n, CUA_SO_MU_MS / 1000);
}

// Gửi lại các ô đã đánh dấu, cũ -> mới (giữ thứ tự stt), TRƯỚC mọi tin trong hàng đợi. Trả true khi không còn
// ô nào chờ; false = publish hỏng / mất kết nối giữa chừng (ô chưa gửi giữ dấu, vòng sau thử tiếp, hàng đợi chờ).
bool guiLaiVongDem() {
  if (soCanGuiLai <= 0) return true;
  static char ban[sizeof(vongDem[0].json)];
  char topic[80];
  for (int k = 0; k < SO_O_GUI_LAI; k++) {
    TinDaGui& o = vongDem[(soDaNho + k) % SO_O_GUI_LAI];   // ô (soDaNho % N) là ô cũ nhất
    if (!o.coTin || !o.canGuiLai) continue;
    if (!mqtt.connected()) return false;
    size_t n = strlen(o.json);
    memcpy(ban, o.json, n - 1);                             // bỏ dấu } cuối (nhoTinDaGui đã kiểm)
    memcpy(ban + n - 1, DUOI_GUI_LAI, sizeof(DUOI_GUI_LAI)); // ,"gui_lai":true} + byte 0
    snprintf(topic, sizeof(topic), "khoacua/%s/%s/%s", MQTT_NHA, MQTT_TEN, TEN_KENH[o.kenh]);
    if (!mqtt.publish(topic, ban, false)) return false;
    o.canGuiLai = false;
    o.luc = millis();                     // kết nối mới cũng có thể chết lặng: khoảng mù tính lại từ lúc này
    soCanGuiLai--;
    inTinGui(o.kenh, ban, true);
  }
  soCanGuiLai = 0;
  return true;
}

void tacVuMang(void*) {
  snprintf(topicKetNoi, sizeof(topicKetNoi), "khoacua/%s/%s/ketnoi", MQTT_NHA, MQTT_TEN);
  snprintf(topicLenh, sizeof(topicLenh), "khoacua/%s/%s/lenh", MQTT_NHA, MQTT_TEN);
  tls.setCACert(CA_CERT);                 // chỉ tin CA của nhóm (chặn "fake control server")
#ifdef VELXIO
  tls.setHandshakeTimeout(60);
#else
  tls.setHandshakeTimeout(30);
#endif
#ifdef MQTT_HOST
  mqtt.setServer(MQTT_HOST, MQTT_CONG_TLS);
#else
  mqtt.setServer(MQTT_IP, MQTT_CONG_TLS);
#endif
  mqtt.setBufferSize(1024);
  mqtt.setKeepAlive(KEEPALIVE_S);         // rớt đột ngột -> broker đăng di chúc sau tối đa ~45 s
  mqtt.setSocketTimeout(HAN_SOCKET_S);
  mqtt.setCallback(khiCoLenh);

  WiFi.mode(WIFI_STA);
  // Modem sleep (WIFI_PS_MIN_MODEM): radio ngủ giữa các beacon DTIM, vẫn giữ kết nối. Tiết kiệm năng lượng
  // đổi lại trễ nhận tin thêm tới ~1 khoảng DTIM (~100-300 ms) — chấp nhận được với cửa (README).
#ifdef VELXIO
  WiFi.setSleep(false);
#else
  WiFi.setSleep(true);
#endif
  WiFi.begin(WIFI_SSID, WIFI_PASS);       // rớt WiFi thì core tự nối lại
  bool daCaiGio = false;
  unsigned long choLai = CHO_NOI_LAI_DAU, lucThuTiep = 0;
  bool lanDau = true;
  bool daNoiMqtt = false;                 // vòng trước còn nối MQTT (theo hiểu biết của firmware)

  for (;;) {
    bool coWifi = WiFi.status() == WL_CONNECTED;
    bool noi = coWifi && mqtt.connected();
    if (daNoiMqtt && !noi) danhDauGuiLai();   // VỪA biết mất kết nối (keepalive hết hạn / rớt WiFi)
    daNoiMqtt = noi;
    mucMang = !coWifi ? 0 : noi ? 2 : 1;
    if (!coWifi) { vTaskDelay(pdMS_TO_TICKS(200)); continue; }
    if (!daCaiGio) {
      Serial.printf("[WIFI] Da noi, IP %s, modem sleep %s\n", WiFi.localIP().toString().c_str(),
                    WiFi.getSleep() ? "BAT" : "tat");
      configTime(0, 0, "pool.ntp.org", "time.google.com");   // giờ UTC; không có Internet thì t = null
      daCaiGio = true;
    }
    if (!mqtt.connected()) {
      if (!lanDau && (long)(millis() - lucThuTiep) < 0) { vTaskDelay(pdMS_TO_TICKS(100)); continue; }
      lanDau = false;
      if (noiMqtt()) {
        choLai = CHO_NOI_LAI_DAU;
      } else {
        // Nối lại GIÃN DẦN + ngẫu nhiên 0-20%: broker sập thì nhiều cửa không cùng dội vào một lúc
        unsigned long cho = choLai + esp_random() % (choLai / 5 + 1);
        lucThuTiep = millis() + cho;
        Serial.printf("[MQTT] Thu lai sau %lu ms\n", cho);
        choLai = min(choLai * 2, CHO_NOI_LAI_TOI_DA);
        continue;
      }
    }
    mqtt.loop();                          // nhận lệnh, giữ kết nối (PINGREQ)

    // Gửi lại các tin có thể đã rơi vào kết nối cũ (đánh dấu lúc thấy mất kết nối) TRƯỚC hàng đợi: stt tới
    // server theo đúng thứ tự. Chưa gửi lại xong thì chưa gửi hàng đợi.
    if (!guiLaiVongDem()) { vTaskDelay(pdMS_TO_TICKS(10)); continue; }

    // Gửi hết hàng đợi. Xem trước (peek), publish báo được mới lấy ra -> publish báo lỗi thì tin không mất.
    // Trong khoảng mù trước khi firmware phát hiện mất kết nối (keepalive, tới ~2 x 30 s) publish() QoS 0 của
    // PubSubClient vẫn trả true khi byte vào bộ đệm TCP -> tin rời hàng đợi; vì vậy mỗi nhatky/canhbao gửi đi
    // được nhớ vào vòng đệm gửi lại (nhoTinDaGui) — HT18 đã sửa bằng cách này (nop-2.3).
    // Lúc đang gửi, loop() có thể đã vứt chính tin này (hàng đầy) -> chỉ lấy ra nếu đầu hàng vẫn là nó.
    // trangthai mang nonce CŨ (nonce đã đổi sau lúc xếp, hoặc vừa nối mà loop() chưa đổi nonce) thì BỎ, không
    // gửi: server sẽ đặt nonce hiện tại = một nonce đã chết (lệnh ký lúc đó ra nonce_cu), hay báo động nhầm
    // "nonce_qua_tuoi" nếu đó là nonce nó đã thấy trước lúc mất mạng. Không mất gì: đổi nonce luôn kèm một
    // trangthai mới (doiNonce đặt canGuiTrangThai), mà trangthai là ảnh chụp đủ mọi trường.
    // Xem đầu hàng DƯỚI khoaHang: loop() quay hàng (boTrangThaiTrongHang) cũng giữ khóa này, nên không bao giờ
    // thấy hàng đang quay dở (đầu hàng tạm là tin giữa hàng -> gửi sai thứ tự rồi gửi trùng lần nữa).
    TinGui tin, dau;
    for (;;) {
      if (!mqtt.connected()) break;
      xSemaphoreTake(khoaHang, portMAX_DELAY);
      bool coTin = xQueuePeek(hangGui, &tin, 0) == pdTRUE;
      xSemaphoreGive(khoaHang);
      if (!coTin) break;
      bool nonceCu = tin.kenh == TRANG_THAI && (soLanNoi != soLanNoiDaXet || tin.theHe != theHeNonce);
      if (!nonceCu) {
        char topic[80];
        snprintf(topic, sizeof(topic), "khoacua/%s/%s/%s", MQTT_NHA, MQTT_TEN, TEN_KENH[tin.kenh]);
        if (!mqtt.publish(topic, tin.json, tin.kenh == TRANG_THAI)) break;   // chỉ trangthai giữ lại
        nhoTinDaGui(tin);                 // nhatky/canhbao: giữ bản sao phòng kết nối đã chết lặng
      }
      xSemaphoreTake(khoaHang, portMAX_DELAY);
      if (xQueuePeek(hangGui, &dau, 0) == pdTRUE && dau.so == tin.so) xQueueReceive(hangGui, &dau, 0);
      xSemaphoreGive(khoaHang);
      if (nonceCu) Serial.printf("[MQTT] Bo trangthai mang nonce cu (tin so %lu), ban moi theo sau\n", (unsigned long)tin.so);
      else inTinGui(tin.kenh, tin.json, false);
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

// ============================================================================
// BỘ ĐỌC JSON CHẶT cho tin `lenh` — bước 1 của "Thứ tự kiểm"
// Phải ra cùng kết quả với docTinLenh() (TS) và doc_tin_lenh() (Python). "Không đọc được" = UTF-8 hỏng,
// BOM ở đầu, JSON hỏng (dấu phẩy cuối, NaN / Infinity, số 007...), KHÓA TRÙNG ở bất kỳ tầng nào (so sau
// khi giải escape: "id" trùng "id"). Số có phần thập phân / số mũ (7.0, 7e0) đọc được nhưng là số
// THỰC. Tự viết thay ArduinoJson vì ArduinoJson có thể không báo khóa trùng, nhận cả NaN, chuỗi nháy đơn.
// Giới hạn riêng của firmware: payload > 512 byte, lồng > 8 tầng, > 128 khóa -> không đọc được (id "").
// Payload > 984 byte (topic .../cua-chinh/lenh, QoS 1: bộ đệm 1024 phải chứa cả đầu gói + topic + mã gói) thì
// PubSubClient vứt trước khi tới khiCoLenh, không PUBACK: không có phanhoi nào.
// ============================================================================
void boTrang() {
  while (jI < jN && (jS[jI] == ' ' || jS[jI] == '\t' || jS[jI] == '\n' || jS[jI] == '\r')) jI++;
}

int giaTriHex(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

bool doc4Hex(uint32_t* ra) {
  if (jI + 4 > jN) return false;
  uint32_t v = 0;
  for (int k = 0; k < 4; k++) {
    int h = giaTriHex(jS[jI + k]);
    if (h < 0) return false;
    v = v * 16 + h;
  }
  jI += 4;
  *ra = v;
  return true;
}

// Ghi một mã Unicode ra UTF-8. Nửa surrogate lẻ (\ud800 một mình) ghi kiểu 3 byte như mọi mã khác: hai
// chuỗi khác nhau vẫn khác nhau (JS cũng coi chúng khác nhau); không chuỗi nào như thế khớp được mẫu nào.
void ghiUtf8(uint32_t cp, char* ra, size_t* k) {
  if (cp < 0x80) { ra[(*k)++] = (char)cp; }
  else if (cp < 0x800) { ra[(*k)++] = (char)(0xC0 | (cp >> 6)); ra[(*k)++] = (char)(0x80 | (cp & 0x3F)); }
  else if (cp < 0x10000) {
    ra[(*k)++] = (char)(0xE0 | (cp >> 12)); ra[(*k)++] = (char)(0x80 | ((cp >> 6) & 0x3F));
    ra[(*k)++] = (char)(0x80 | (cp & 0x3F));
  } else {
    ra[(*k)++] = (char)(0xF0 | (cp >> 18)); ra[(*k)++] = (char)(0x80 | ((cp >> 12) & 0x3F));
    ra[(*k)++] = (char)(0x80 | ((cp >> 6) & 0x3F)); ra[(*k)++] = (char)(0x80 | (cp & 0x3F));
  }
}

// Đọc chuỗi JSON tại jS[jI] == '"', giải mã vào ra (đủ chỗ: bản giải mã không bao giờ dài hơn bản thô).
// *doDai = số byte đã giải (có thể chứa byte 0 do "\u0000"). false = chuỗi hỏng.
bool docChuoiJson(char* ra, size_t* doDai) {
  size_t k = 0;
  jI++;                                   // bỏ dấu "
  while (jI < jN) {
    uint8_t c = (uint8_t)jS[jI];
    if (c == '"') { jI++; ra[k] = 0; *doDai = k; return true; }
    if (c < 0x20) return false;           // ký tự điều khiển phải viết escape
    if (c == '\\') {
      if (jI + 1 >= jN) return false;
      char e = jS[jI + 1];
      jI += 2;
      switch (e) {
        case '"': ra[k++] = '"'; break;
        case '\\': ra[k++] = '\\'; break;
        case '/': ra[k++] = '/'; break;
        case 'b': ra[k++] = '\b'; break;
        case 'f': ra[k++] = '\f'; break;
        case 'n': ra[k++] = '\n'; break;
        case 'r': ra[k++] = '\r'; break;
        case 't': ra[k++] = '\t'; break;
        case 'u': {
          uint32_t cp;
          if (!doc4Hex(&cp)) return false;
          if (cp >= 0xD800 && cp <= 0xDBFF && jI + 6 <= jN && jS[jI] == '\\' && jS[jI + 1] == 'u') {
            size_t luu = jI;
            jI += 2;
            uint32_t thap;
            if (doc4Hex(&thap) && thap >= 0xDC00 && thap <= 0xDFFF) cp = 0x10000 + ((cp - 0xD800) << 10) + (thap - 0xDC00);
            else jI = luu;                // không phải cặp: giữ nửa lẻ, đọc escape sau như thường
          }
          ghiUtf8(cp, ra, &k);
          break;
        }
        default: return false;
      }
      continue;
    }
    if (c < 0x80) { ra[k++] = (char)c; jI++; continue; }
    // UTF-8 nhiều byte: kiểm đúng chuẩn (không overlong, không surrogate, <= U+10FFFF)
    int them; uint8_t thapNhat = 0x80, caoNhat = 0xBF;
    if (c >= 0xC2 && c <= 0xDF) them = 1;
    else if (c == 0xE0) { them = 2; thapNhat = 0xA0; }
    else if ((c >= 0xE1 && c <= 0xEC) || c == 0xEE || c == 0xEF) them = 2;
    else if (c == 0xED) { them = 2; caoNhat = 0x9F; }
    else if (c == 0xF0) { them = 3; thapNhat = 0x90; }
    else if (c >= 0xF1 && c <= 0xF3) them = 3;
    else if (c == 0xF4) { them = 3; caoNhat = 0x8F; }
    else return false;
    if (jI + them >= jN) return false;
    for (int t = 1; t <= them; t++) {
      uint8_t d = (uint8_t)jS[jI + t];
      uint8_t lo = t == 1 ? thapNhat : 0x80, hi = t == 1 ? caoNhat : 0xBF;
      if (d < lo || d > hi) return false;
    }
    for (int t = 0; t <= them; t++) ra[k++] = jS[jI + t];
    jI += them + 1;
  }
  return false;                           // hết dữ liệu mà chưa đóng chuỗi
}

bool laChuSo(size_t i) { return i < jN && jS[i] >= '0' && jS[i] <= '9'; }

// Số JSON đúng ngữ pháp RFC 8259: -?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?
bool docSo(TruongTin* dich) {
  size_t bd = jI;
  bool am = jS[jI] == '-';
  if (am) jI++;
  if (!laChuSo(jI)) return false;
  if (jS[jI] == '0') jI++;
  else while (laChuSo(jI)) jI++;
  size_t hetNguyen = jI;
  bool thuc = false;
  if (jI < jN && jS[jI] == '.') {
    thuc = true; jI++;
    if (!laChuSo(jI)) return false;
    while (laChuSo(jI)) jI++;
  }
  if (jI < jN && (jS[jI] == 'e' || jS[jI] == 'E')) {
    thuc = true; jI++;
    if (jI < jN && (jS[jI] == '+' || jS[jI] == '-')) jI++;
    if (!laChuSo(jI)) return false;
    while (laChuSo(jI)) jI++;
  }
  if (dich) {
    dich->kieu = thuc ? GT_SO_THUC : GT_SO_NGUYEN;
    size_t dau = bd + (am ? 1 : 0), soChuSo = hetNguyen - dau;
    dich->soTran = soChuSo > 9;           // > 9 chữ số: ngoài mọi khoảng hợp lệ (vt 1..299)
    long v = 0;
    if (!dich->soTran) for (size_t i = dau; i < hetNguyen; i++) v = v * 10 + (jS[i] - '0');
    dich->soNguyen = am ? -v : v;
  }
  return true;
}

bool docTu(const char* tu) {              // true / false / null
  size_t n = strlen(tu);
  if (jI + n > jN || strncmp(jS + jI, tu, n) != 0) return false;
  jI += n;
  return true;
}

// Giải mã lại khóa thô ở vị trí viTri (vào giaiMaB) rồi so với khóa vừa đọc (giaiMaA, dài nA)
bool cungKhoa(uint16_t viTri, size_t nA) {
  size_t luu = jI, nB;
  jI = viTri;
  bool ok = docChuoiJson(giaiMaB, &nB);
  jI = luu;
  return ok && nA == nB && memcmp(giaiMaA, giaiMaB, nA) == 0;
}

void chepChuoi(char* ra, size_t co, const char* tu, size_t n, bool* la) {
  bool coSo0 = memchr(tu, 0, n) != nullptr;
  *la = coSo0 || n >= co;
  size_t m = n < co - 1 ? n : co - 1;
  memcpy(ra, tu, m);
  ra[m] = 0;
}

bool docGiaTri(int tang, TruongTin* dich, bool laGoc);

bool docObject(int tang, TruongTin* dich, bool laGoc) {
  if (tang > TANG_JSON_TOI_DA) return false;
  if (dich) dich->kieu = GT_OBJECT;
  jI++;                                   // bỏ {
  int dauKhoa = soKhoa;                   // khóa của object này: khoaViTri[dauKhoa .. soKhoa)
  boTrang();
  if (jI < jN && jS[jI] == '}') { jI++; return true; }
  for (;;) {
    boTrang();
    if (jI >= jN || jS[jI] != '"') return false;
    size_t viTri = jI, nA;
    if (!docChuoiJson(giaiMaA, &nA)) return false;
    for (int k = dauKhoa; k < soKhoa; k++) if (cungKhoa(khoaViTri[k], nA)) return false;   // khóa trùng
    if (soKhoa >= 128) return false;
    khoaViTri[soKhoa++] = (uint16_t)viTri;
    TruongTin* o = nullptr;
    if (laGoc) {                          // tầng ngoài cùng: giữ id, lenh và tối đa 12 trường khác
      TinDoc& t = tinDoc;
      if (nA == 2 && memcmp(giaiMaA, "id", 2) == 0) { o = &t.id; t.coId = true; }
      else if (nA == 4 && memcmp(giaiMaA, "lenh", 4) == 0) { o = &t.lenh; t.coLenh = true; }
      else if (t.soTruong < TOI_DA_TRUONG) {
        o = &t.truong[t.soTruong++];
        chepChuoi(o->ten, sizeof(o->ten), giaiMaA, nA, &o->tenLa);
      } else t.quaNhieu = true;
    }
    boTrang();
    if (jI >= jN || jS[jI] != ':') return false;
    jI++;
    if (!docGiaTri(tang, o, false)) return false;
    boTrang();
    if (jI < jN && jS[jI] == ',') { jI++; continue; }
    if (jI < jN && jS[jI] == '}') { jI++; soKhoa = dauKhoa; return true; }
    return false;
  }
}

bool docMang(int tang, TruongTin* dich) {
  if (tang > TANG_JSON_TOI_DA) return false;
  if (dich) dich->kieu = GT_MANG;
  jI++;                                   // bỏ [
  boTrang();
  if (jI < jN && jS[jI] == ']') { jI++; return true; }
  for (;;) {
    if (!docGiaTri(tang, nullptr, false)) return false;
    boTrang();
    if (jI < jN && jS[jI] == ',') { jI++; continue; }
    if (jI < jN && jS[jI] == ']') { jI++; return true; }
    return false;
  }
}

bool docGiaTri(int tang, TruongTin* dich, bool laGoc) {
  boTrang();
  if (jI >= jN) return false;
  char c = jS[jI];
  if (c == '{') return docObject(tang + 1, dich, laGoc);
  if (c == '[') return docMang(tang + 1, dich);
  if (c == '"') {
    size_t n;
    if (!docChuoiJson(giaiMaB, &n)) return false;
    if (dich) { dich->kieu = GT_CHUOI; chepChuoi(dich->chuoi, sizeof(dich->chuoi), giaiMaB, n, &dich->chuoiLa); }
    return true;
  }
  if (c == '-' || (c >= '0' && c <= '9')) return docSo(dich);
  if (c == 't') { if (!docTu("true")) return false; if (dich) dich->kieu = GT_DUNG; return true; }
  if (c == 'f') { if (!docTu("false")) return false; if (dich) dich->kieu = GT_SAI; return true; }
  if (c == 'n') { if (!docTu("null")) return false; if (dich) dich->kieu = GT_NULL; return true; }
  return false;                           // NaN, Infinity, nháy đơn, chú thích... đều không phải JSON
}

// Đọc cả payload. false = không đọc được (bước 1 -> phanhoi id "", sai_dinh_dang).
bool docTinLenh(const char* tho, size_t n) {
  memset(&tinDoc, 0, sizeof(tinDoc));
  jS = tho; jN = n; jI = 0; soKhoa = 0;
  boTrang();
  if (jI >= jN) return false;
  tinDoc.laObject = jS[jI] == '{';
  if (!docGiaTri(0, nullptr, true)) return false;
  boTrang();
  return jI == jN;                        // sau giá trị gốc chỉ được có khoảng trắng
}

// ============================================================================
// KIỂM LỆNH — bước 1-7 của bảng "Thứ tự kiểm ở thiết bị" (mqtt/README.md). Thuần, không đổi trạng thái.
// ============================================================================
bool chuoiDung(const TruongTin& t) { return t.kieu == GT_CHUOI && !t.chuoiLa; }

bool mauId(const char* s) {               // [a-z0-9]{1,23}
  size_t n = strlen(s);
  if (n < 1 || n > 23) return false;
  for (size_t i = 0; i < n; i++) if (!((s[i] >= 'a' && s[i] <= 'z') || (s[i] >= '0' && s[i] <= '9'))) return false;
  return true;
}

bool mauHexThuong(const char* s, size_t can) {   // [0-9a-f]{can}
  if (strlen(s) != can) return false;
  for (size_t i = 0; i < can; i++) if (!((s[i] >= '0' && s[i] <= '9') || (s[i] >= 'a' && s[i] <= 'f'))) return false;
  return true;
}

bool mauUid(const char* s) {              // [0-9A-F]{2}(:[0-9A-F]{2}){3} — viết hoa, thiết bị không tự sửa
  if (strlen(s) != 11) return false;
  for (int i = 0; i < 11; i++) {
    if (i % 3 == 2) { if (s[i] != ':') return false; }
    else if (!((s[i] >= '0' && s[i] <= '9') || (s[i] >= 'A' && s[i] <= 'F'))) return false;
  }
  return true;
}

void tuChoi(KetQua& kq, const char* id, const char* lydo) {
  kq.loai = KQ_TU_CHOI;
  strlcpy(kq.id, id, sizeof(kq.id));
  kq.lydo = lydo;
}

void kiemLenhTho(const char* tho, size_t n, const NguCanhKiem& nc, KetQua& kq) {
  memset(&kq, 0, sizeof(kq));
  kq.lenh = -1;
  TinDoc& t = tinDoc;
  // 1. đọc được, là object, id đúng mẫu — không thì không có id để trả lời
  if (!docTinLenh(tho, n) || !t.laObject || !t.coId || !chuoiDung(t.id) || !mauId(t.id.chuoi)) {
    tuChoi(kq, "", "sai_dinh_dang");
    return;
  }
  strlcpy(kq.id, t.id.chuoi, sizeof(kq.id));
  // 2. trùng id tin vừa xét = bản gửi lại của QoS 1: bỏ im lặng. Xét TRƯỚC nonce (lần đầu đã đổi nonce)
  if (nc.idCuoi && strcmp(kq.id, nc.idCuoi) == 0) { kq.loai = KQ_TRUNG_ID; return; }
  // 3. tên lệnh
  if (!t.coLenh || t.lenh.kieu != GT_CHUOI) { tuChoi(kq, kq.id, "sai_dinh_dang"); return; }
  int L = -1;
  if (!t.lenh.chuoiLa) for (int i = 0; i < SO_LENH; i++) if (strcmp(t.lenh.chuoi, BANG_LENH[i].ten) == 0) L = i;
  if (L < 0) { tuChoi(kq, kq.id, "khong_ho_tro"); return; }
  kq.lenh = L;
  // 4. CHỈ loại trường lạ (không đếm số trường: thiếu tham số là bước 5); nonce, ky có và đúng mẫu
  const char* tenThamSo = BANG_LENH[L].thamSo;
  const TruongTin *nonce = nullptr, *ky = nullptr, *thamSo = nullptr;
  bool coTruongLa = t.quaNhieu;
  for (int i = 0; i < t.soTruong; i++) {
    const TruongTin& f = t.truong[i];
    if (f.tenLa) coTruongLa = true;
    else if (strcmp(f.ten, "nonce") == 0) nonce = &f;
    else if (strcmp(f.ten, "ky") == 0) ky = &f;
    else if (tenThamSo && strcmp(f.ten, tenThamSo) == 0) thamSo = &f;
    else coTruongLa = true;
  }
  if (coTruongLa) { tuChoi(kq, kq.id, "sai_dinh_dang"); return; }
  if (!nonce || !chuoiDung(*nonce) || !mauHexThuong(nonce->chuoi, 16)) { tuChoi(kq, kq.id, "sai_dinh_dang"); return; }
  if (!ky || !chuoiDung(*ky) || !mauHexThuong(ky->chuoi, 64)) { tuChoi(kq, kq.id, "sai_dinh_dang"); return; }
  // 5. tham số: có đủ, đúng kiểu, đúng dạng chuẩn -> <thamso> chuẩn đem ký
  char thamSoChuan[16] = "";
  if (tenThamSo) {
    if (!thamSo) { tuChoi(kq, kq.id, "sai_tham_so"); return; }
    if (strcmp(tenThamSo, "uid") == 0) {
      if (!chuoiDung(*thamSo) || !mauUid(thamSo->chuoi)) { tuChoi(kq, kq.id, "sai_tham_so"); return; }
      strlcpy(kq.uid, thamSo->chuoi, sizeof(kq.uid));
      strlcpy(thamSoChuan, thamSo->chuoi, sizeof(thamSoChuan));
    } else if (strcmp(tenThamSo, "vt") == 0) {
      // số nguyên JSON 1..299 — 7.0 / 7e0 là số thực, "7" là chuỗi: đều sai_tham_so
      if (thamSo->kieu != GT_SO_NGUYEN || thamSo->soTran || thamSo->soNguyen < 1 || thamSo->soNguyen > 299) {
        tuChoi(kq, kq.id, "sai_tham_so");
        return;
      }
      kq.vt = (int)thamSo->soNguyen;
      snprintf(thamSoChuan, sizeof(thamSoChuan), "%d", kq.vt);
    } else {
      if (thamSo->kieu != GT_DUNG && thamSo->kieu != GT_SAI) { tuChoi(kq, kq.id, "sai_tham_so"); return; }
      kq.bat = thamSo->kieu == GT_DUNG;
      strlcpy(thamSoChuan, kq.bat ? "1" : "0", sizeof(thamSoChuan));
    }
  }
  // 6. chữ ký: HMAC-SHA256(K_cua, "v1|<nha>|<cua>|<id>|<lenh>|<nonce>|<thamso>"), so thời gian hằng định
  int m = snprintf(kq.chuoiChuan, sizeof(kq.chuoiChuan), "v1|%s|%s|%s|%s|%s|%s", nc.nha, nc.cua, kq.id,
                   BANG_LENH[L].ten, nonce->chuoi, thamSoChuan);
  uint8_t mac[32];
  char hex[65];
  // Không tính được HMAC (hết heap) = không kiểm được chữ ký -> từ chối (ĐÓNG an toàn), không so với rác
  if (m < 0 || m >= (int)sizeof(kq.chuoiChuan) || hmacSha256(nc.kCua, 32, kq.chuoiChuan, m, mac) != 0) {
    tuChoi(kq, kq.id, "ky_sai");
    return;
  }
  raHex(mac, 32, hex);
  if (!cungChuKy(hex, ky->chuoi)) { tuChoi(kq, kq.id, "ky_sai"); return; }
  // 7. nonce: chữ ký đúng mà nonce khác = tin thật bị phát lại / nonce đã đổi theo nhịp hay vì nối lại
  if (!nc.nonce || strcmp(nonce->chuoi, nc.nonce) != 0) { tuChoi(kq, kq.id, "nonce_cu"); return; }
  kq.loai = KQ_HOP_LE;
}

// ============================================================================
// MÀN TFT (Bài 6) — vẽ trong khung 128x160 = đúng cỡ ST7735 1.8". Chỉ loop() vẽ (chung SPI với RC522).
// Mỗi vùng vẽ vào `nhap` rồi đẩy một lần (drawRGBBitmap): Velxio vẽ từng điểm cực chậm (bẫy 10).
// ============================================================================
void dayLenMan(int y, int cao) {
  unsigned long t0 = millis();
  tft.drawRGBBitmap(0, y, nhap.getBuffer(), MAN_RONG, cao);
  unsigned long mat = millis() - t0;
  if (mat > 800) Serial.printf("[MAN] Day vung y=%d mat %lu ms (loop bi chan)\n", y, mat);
}

void chuNhap(const char* chu, int x, int y, uint16_t mau, uint8_t co) {
  nhap.setTextSize(co);
  nhap.setTextColor(mau);
  nhap.setCursor(x, y);
  nhap.print(chu);
}

void chuGiuaNhap(const char* chu, int y, uint16_t mau, uint8_t co) {
  chuNhap(chu, max(0, (MAN_RONG - (int)strlen(chu) * 6 * co) / 2), y, mau, co);
}

bool gioVN(struct tm& g) {                // giờ Việt Nam (UTC+7) từ NTP; chưa có giờ thì false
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
  nhap.setTextWrap(false);
#ifdef VELXIO
  tft.drawFastVLine(MAN_RONG, 0, MAN_CAO + 1, XAM);   // ILI9341 to hơn: vạch khung 128x160 của màn thật
  tft.drawFastHLine(0, MAN_CAO, MAN_RONG + 1, XAM);
  tft.setTextSize(1);
  tft.setTextColor(XAM);
  tft.setCursor(0, MAN_CAO + 6);
  tft.print("Khung tren = man ST7735 that");
#endif
  manDaBat = true;
}

void veDau(int muc, bool hl) {
  static const char* NHAN[] = {"MAT MANG", "WIFI", "MQTT"};
  static const uint16_t MAU[] = {DO, VANG, XANH_LA};
  nhap.fillRect(0, 0, MAN_RONG, CAO_DAU, NEN_DAU);
  chuNhap(hl ? "CUA 2 LOP" : "KHOA CUA", 4, 3, hl ? VANG : TRANG, 1);
  nhap.fillCircle(MAN_RONG - 7, 7, 3, MAU[muc]);
  chuNhap(NHAN[muc], MAN_RONG - 14 - strlen(NHAN[muc]) * 6, 3, MAU[muc], 1);
  dayLenMan(Y_DAU, CAO_DAU);
}

void veTrangThai(const AnhMan& a) {
  static const char* BUOC[] = {"", "NGON 1", "NHAC RA", "NGON 2"};
  uint16_t nen = NEN_KHOA;
  char dong1[12] = "DA KHOA", dong2[12] = "";
  if (a.mo) {                          // cửa đang mở thật (kể cả Exit lúc khóa tạm) -> ưu tiên báo
    nen = NEN_MO; strlcpy(dong1, "DANG MO", sizeof(dong1));
  } else if (a.cheDo == KHOA_TAM) {
    nen = NEN_KHOA_TAM; strlcpy(dong1, "KHOA TAM", sizeof(dong1));
    snprintf(dong2, sizeof(dong2), "%ds M%d", a.giayCon, a.muc);      // M = bậc khóa tăng dần
  } else if (a.dk) {
    nen = NEN_CHO; snprintf(dong1, sizeof(dong1), "DK VT %d", idDk);
    strlcpy(dong2, BUOC[a.dk], sizeof(dong2));
  } else if (a.lop2) {
    nen = NEN_CHO; strlcpy(dong1, "DAT NGON", sizeof(dong1));
    snprintf(dong2, sizeof(dong2), "%d s", a.lop2);
  } else if (a.cheDo == QUAN_TRI) {
    nen = NEN_QUAN_TRI; strlcpy(dong1, "QUAN TRI", sizeof(dong1));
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
  chuNhap(trai, 2, 1, a.sai > 0 ? VANG : XAM, 1);
  chuNhap(phai, MAN_RONG - 2 - strlen(phai) * 6, 1, XAM, 1);
  dayLenMan(Y_SL, CAO_SL);
}

void veDongHo() {
  char chu[40] = "cho gio NTP...";
  struct tm g;
  if (gioVN(g))
    snprintf(chu, sizeof(chu), "%02d:%02d   %02d/%02d/%04d", g.tm_hour, g.tm_min, g.tm_mday, g.tm_mon + 1,
             g.tm_year + 1900);
  nhap.fillRect(0, 0, MAN_RONG, CAO_DH, NEN_DAU);
  chuNhap(chu, 4, 3, TRANG, 1);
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
  chuNhap(dong, 2, 3, XAM, 1);
  if (cach) snprintf(dong, sizeof(dong), "%s - %s", nhanSuKienMan(suKien), nhanCachMan(cach));
  else strlcpy(dong, nhanSuKienMan(suKien), sizeof(dong));
  chuNhap(dong, 2, 15, mau, 1);
  dong[0] = '\0';
  bool laVanTay = cach && strcmp(cach, "van_tay") == 0;
  if (laVanTay && ma && strcmp(ma, "0") == 0) strlcpy(dong, "Ngon la", sizeof(dong));
  else if (laVanTay && ma) snprintf(dong, sizeof(dong), "ID %s", ma);
  else if (ma) strlcpy(dong, ma, sizeof(dong));
  chuNhap(dong, 2, 27, TRANG, 1);
  if (lyDo) chuNhap(lyDo, 2, 39, XAM, 1);  // dài quá 21 ký tự thì bị cắt
  dayLenMan(Y_SK, CAO_SK);
}

void capNhatManHinh() {
  if (!manDaBat) return;
  AnhMan a;
  a.mang = mucMang;
  a.mo = cuaDangMo;
  a.cheDo = cheDo;
  long con = 0;
  if (cheDo == KHOA_TAM) con = (long)thoiGianKhoa - (long)(millis() - lucVaoCheDo);
  if (cheDo == QUAN_TRI) con = (long)THOI_GIAN_QUAN_TRI - (long)(millis() - lucVaoCheDo);
  a.giayCon = con > 0 ? (con + 999) / 1000 : 0;
  a.sai = soLanSai;
  a.soThe = soThe;
  a.soVt = coVanTay ? van_tay.templateCount : 0;
  time_t bayGio = time(nullptr);
  a.phut = bayGio > 1700000000 ? bayGio / 60 : -1;
  long conLop2 = choLop2 ? (long)CHO_LOP_2 - (long)(millis() - lucChoLop2) : 0;
  a.lop2 = conLop2 > 0 ? (conLop2 + 999) / 1000 : 0;
  a.dk = buocDk;
  a.haiLop = haiLop;
  a.muc = mucKhoa;

  if (a.mang != anhMan.mang || a.haiLop != anhMan.haiLop) veDau(a.mang, a.haiLop);
  if (a.mo != anhMan.mo || a.cheDo != anhMan.cheDo || a.giayCon != anhMan.giayCon || a.lop2 != anhMan.lop2 ||
      a.dk != anhMan.dk || a.muc != anhMan.muc) veTrangThai(a);
  if (a.sai != anhMan.sai || a.soThe != anhMan.soThe || a.soVt != anhMan.soVt) veSoLieu(a);
  if (a.phut != anhMan.phut) veDongHo();
  anhMan = a;
}

// Đèn nền: phần tốn điện nhất của màn. Tắt sau 30 s không ai dùng, bật lại khi có sự kiện / quẹt / Exit.
void danhThucMan() {
  lucHoatDong = millis();
  if (!denNenBat) {
    digitalWrite(PIN_TFT_DEN, DEN_NEN_SANG);
    denNenBat = true;
    Serial.println("[MAN] Bat lai den nen");
  }
}

void capNhatDenNen() {
  if (denNenBat && millis() - lucHoatDong >= TAT_DEN_NEN) {
    digitalWrite(PIN_TFT_DEN, !DEN_NEN_SANG);
    denNenBat = false;
    Serial.printf("[MAN] Tat den nen (%lu s khong dung) - tiet kiem nang luong\n", TAT_DEN_NEN / 1000);
  }
}

// ============================================================================
// NÚT EXIT (ngắt, Bài 6), CÒI, CHỐT
// ============================================================================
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
  noInterrupts();
  if (exitChoXuLy) {
    exitChoXuLy = false;
    coBam = true;
  } else if (lucExitXuong && !exitDaTinh && millis() - lucExitXuong >= CHONG_DOI) {
    exitDaTinh = true;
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
// NVS: thẻ, số lần bật, đếm sai, bậc khóa, đang khóa, chế độ 2 lớp. CHỈ GHI KHI ĐỔI (flash có hạn ghi).
// ============================================================================
void napNvs() {
  boNho.begin("khoacua", false);
  size_t n = boNho.isKey("the") ? boNho.getBytesLength("the") : 0;
  soThe = min((int)(n / 4), SO_THE_TOI_DA);
  if (soThe > 0) boNho.getBytes("the", danhSachThe, soThe * 4);
  soLanBat = boNho.getUInt("boot", 0) + 1;
  boNho.putUInt("boot", soLanBat);         // mỗi lần bật ghi một lần: (boot, stt) là khóa sự kiện
  nvsDaLuu.sai = boNho.getUChar("sai", 0);
  nvsDaLuu.muc = boNho.getUChar("muc", 0);
  nvsDaLuu.dangKhoa = boNho.getUChar("khoa", 0);
  nvsDaLuu.haiLop = boNho.getUChar("hailop", 0);
  boNho.end();
  soLanSai = nvsDaLuu.sai;                 // rút điện sau 4 lần sai KHÔNG được thêm lượt thử
  mucKhoa = nvsDaLuu.muc;
  haiLop = nvsDaLuu.haiLop;
}

void luuNvsNeuDoi() {
  GiaTriNvs moi = {(uint8_t)min(soLanSai, 255), mucKhoa, (uint8_t)(cheDo == KHOA_TAM), (uint8_t)haiLop};
  if (memcmp(&moi, &nvsDaLuu, sizeof(moi)) == 0) return;
  boNho.begin("khoacua", false);
  if (moi.sai != nvsDaLuu.sai) boNho.putUChar("sai", moi.sai);
  if (moi.muc != nvsDaLuu.muc) boNho.putUChar("muc", moi.muc);
  if (moi.dangKhoa != nvsDaLuu.dangKhoa) boNho.putUChar("khoa", moi.dangKhoa);
  if (moi.haiLop != nvsDaLuu.haiLop) boNho.putUChar("hailop", moi.haiLop);
  boNho.end();
  Serial.printf("[NVS] Ghi: sai=%u muc_khoa=%u dang_khoa=%u hai_lop=%u\n", moi.sai, moi.muc, moi.dangKhoa, moi.haiLop);
  nvsDaLuu = moi;
}

void luuDanhSachThe() {
  boNho.begin("khoacua", false);
  if (soThe > 0) boNho.putBytes("the", danhSachThe, soThe * 4);
  else boNho.remove("the");
  boNho.end();
}

// ============================================================================
// KHÓA TẠM TĂNG DẦN + đếm sai
// ============================================================================
unsigned long thoiGianCuaMuc(uint8_t muc) { return muc <= 1 ? 30000UL : muc == 2 ? 60000UL : 300000UL; }

// doKhoiDong = true: khởi động lại giữa lúc khóa -> khóa lại ĐỦ thời gian của bậc hiện tại, không lên bậc
void vaoKhoaTam(const char* cach, const char* ma, bool doKhoiDong) {
  if (!doKhoiDong && mucKhoa < 255) mucKhoa++;
  cheDo = KHOA_TAM;
  lucVaoCheDo = millis();
  thoiGianKhoa = thoiGianCuaMuc(mucKhoa);
  choLop2 = false;
  char lyDo[64];
  if (doKhoiDong)
    snprintf(lyDo, sizeof(lyDo), "Khoi dong lai luc khoa tam: khoa lai %lu giay (muc %u)", thoiGianKhoa / 1000, mucKhoa);
  else
    snprintf(lyDo, sizeof(lyDo), "Sai %d lan lien tiep, khoa %lu giay (muc %u)", SAI_TOI_DA, thoiGianKhoa / 1000, mucKhoa);
  Serial.printf("[KHOA TAM] %s\n", lyDo);
  ghiNhatKy("khoa_tam", cach, ma, lyDo, true);
  luuNvsNeuDoi();                          // ghi NGAY: mất điện ngay sau đây vẫn khóa lại khi bật
}

// Người ở cửa chứng minh được (thẻ / vân tay / đủ 2 lớp): xóa đếm sai và bậc khóa
void moThanhCong(const char* cach, const char* ma, const char* lyDo) {
  soLanSai = 0;
  mucKhoa = 0;
  coiDung();
  moCua(lyDo);
  ghiNhatKy("mo", cach, ma, lyDo, false);
}

void ghiNhanSai(const char* cach, const char* ma, const char* lyDo) {
  if (soLanSai < 255) soLanSai++;
  coiSai();
  Serial.printf("[TU CHOI] %s (sai %d/%d)\n", lyDo, soLanSai, SAI_TOI_DA);
  ghiNhatKy("tu_choi", cach, ma, lyDo, false);
  if (soLanSai >= SAI_TOI_DA) vaoKhoaTam(cach, ma, false);
}

// ============================================================================
// THẺ
// ============================================================================
int timThe(const uint8_t uid[4]) {
  for (int i = 0; i < soThe; i++)
    if (memcmp(danhSachThe[i], uid, 4) == 0) return i;
  return -1;
}

void uidRaChuoi(const uint8_t uid[4], char ra[12]) {
  snprintf(ra, 12, "%02X:%02X:%02X:%02X", uid[0], uid[1], uid[2], uid[3]);
}

bool chuoiRaUid(const char* s, uint8_t uid[4]) {   // "DE:AD:BE:EF" (đã qua mauUid)
  for (int i = 0; i < 4; i++) {
    int h = giaTriHex(s[3 * i]), l = giaTriHex(s[3 * i + 1]);
    if (h < 0 || l < 0) return false;
    uid[i] = (uint8_t)(h * 16 + l);
  }
  return true;
}

void themHoacXoaThe(const uint8_t uid[4], const char* ma) {    // thẻ master -> chế độ quản trị (Bài 4)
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

bool docTheMoi(uint8_t uid[4]) {
  if (millis() - lucQuetTheGanNhat < NGHI_QUET_THE || millis() - lucHoiThe < CHU_KY_QUET_THE) return false;
  lucHoiThe = millis();
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return false;
  bool du4Byte = rfid.uid.size == 4;
  if (du4Byte) memcpy(uid, rfid.uid.uidByte, 4);
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  lucQuetTheGanNhat = millis();
  danhThucMan();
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
    ghiNhatKy("tu_choi", "the", ma, "Dang khoa tam", false);     // không cộng thêm lần sai
    return;
  }
  if (laMaster) {
    choLop2 = false;
    cheDo = QUAN_TRI;
    lucVaoCheDo = millis();
    coiQuanTri();
    Serial.printf("[QUAN TRI] Quet the can them/xoa trong %lu giay\n", THOI_GIAN_QUAN_TRI / 1000);
    ghiNhatKy("quan_tri", "the", ma, "Vao che do quan tri", true);
    return;
  }
  if (cheDo == QUAN_TRI) { themHoacXoaThe(uid, ma); return; }

  if (timThe(uid) < 0) { choLop2 = false; ghiNhanSai("the", ma, "The khong co trong danh sach"); return; }
  if (!haiLop) { moThanhCong("the", ma, "The hop le"); return; }
  if (!coVanTay) {
    // 2 lớp mà mất cảm biến vân tay: ĐÓNG AN TOÀN — thẻ đúng vẫn chưa đủ (lớp 2 không thể có). Không tính
    // là sai (thẻ thật). Vào bằng nút Exit, lệnh `mo` ký từ xa, hoặc tắt 2 lớp từ xa (xem doiCoVanTay).
    coiSai();
    Serial.printf("[2 LOP] The %s dung nhung MAT cam bien van tay -> khong mo (dong an toan)\n", ma);
    ghiNhatKy("tu_choi", "the", ma, "Hai lop: mat cam bien van tay, the khong du", false);
    return;
  }
  // Chế độ 2 lớp: thẻ đúng mới là lớp 1 — chờ vân tay hợp lệ trong 10 s
  choLop2 = true;
  lucChoLop2 = millis();
  strlcpy(theLop2, ma, sizeof(theLop2));
  coiDung();
  Serial.printf("[2 LOP] The %s dung -> dat van tay trong %lu giay\n", ma, CHO_LOP_2 / 1000);
}

// Thêm / xóa thẻ từ xa — trả mã lydo (bảng mã trong mqtt/README.md)
const char* themTheTuXa(const char* uidChu, const char* id) {
  uint8_t uid[4];
  if (!chuoiRaUid(uidChu, uid)) return "loi_cam_bien";      // không xảy ra: uid đã qua mauUid
  if (memcmp(uid, THE_MASTER, 4) == 0) return "the_master";
  if (cheDo == QUAN_TRI || buocDk != DK_NGHI) return "dang_ban";
  if (timThe(uid) >= 0) return "the_da_co";
  if (soThe >= SO_THE_TOI_DA) return "the_day";
  memcpy(danhSachThe[soThe++], uid, 4);
  luuDanhSachThe();
  Serial.printf("[TU XA] Them the %s (lenh %s, con %d the)\n", uidChu, id, soThe);
  ghiNhatKy("them_the", "tu_xa", uidChu, "Them the tu xa (lenh ky)", true);
  return "da_them_the";
}

const char* xoaTheTuXa(const char* uidChu, const char* id) {
  uint8_t uid[4];
  if (!chuoiRaUid(uidChu, uid)) return "loi_cam_bien";
  if (memcmp(uid, THE_MASTER, 4) == 0) return "the_master";
  if (cheDo == QUAN_TRI || buocDk != DK_NGHI) return "dang_ban";
  int i = timThe(uid);
  if (i < 0) return "the_khong_co";
  memmove(danhSachThe[i], danhSachThe[i + 1], (soThe - i - 1) * 4);
  soThe--;
  luuDanhSachThe();
  Serial.printf("[TU XA] Xoa the %s (lenh %s, con %d the)\n", uidChu, id, soThe);
  ghiNhatKy("xoa_the", "tu_xa", uidChu, "Xoa the tu xa (lenh ky)", true);
  return "da_xoa_the";
}

// ============================================================================
// VÂN TAY: quét không chặn + đăng ký KHÔNG CHẶN loop() (máy trạng thái DK_NGON_1 -> DK_NHAC -> DK_NGON_2)
// ============================================================================
// Cảm biến mất (rời dây / hỏng / chập chờn) hoặc có lại -> nhật ký + canhbao để quản trị biết.
// Chế độ 2 lớp ĐÓNG AN TOÀN: KHÔNG tự tắt, cài đặt trong NVS không đổi. Kẻ ở ngoài rút dây AS608 (gắn phía
// ngoài cửa) rồi gây một lần khởi động lại cũng KHÔNG hạ được cửa xuống "chỉ cần thẻ". Trong lúc mất cảm biến,
// thẻ đúng không mở (xuLyThe); người nhà vào bằng nút Exit (bên trong), lệnh `mo` ký từ xa, hoặc quản trị tắt
// 2 lớp từ xa (`che_do_2_lop` false — tắt luôn được, bật thì cần cảm biến). Cảm biến về -> tự bật lại.
// su_kien "khoi_dong" + cach "he_thong": hợp đồng chưa có loại sự kiện "cảm biến" riêng (README, "Hạn chế").
// Sức chứa cảm biến -> van_tay.capacity. fingerSearch() chỉ tìm trong ô 0 .. capacity-1 (gửi PageNum =
// capacity), mà thư viện Adafruit để capacity = 64 cho tới khi getParameters() đọc từ cảm biến. Không gọi thì
// mẫu lưu ở ID >= 64 vẫn lưu được nhưng KHÔNG BAO GIỜ khớp: mỗi lần người đó quét = 1 lần sai -> khóa tạm.
// Gọi mỗi lần thấy cảm biến (boot, cắm lại). Đọc hỏng 2 lần -> coi là 300 (sức chứa AS608, linh kiện đồ án).
void docSucChuaVanTay() {
  uint8_t r = van_tay.getParameters();
  if (r != FINGERPRINT_OK || van_tay.capacity == 0) r = van_tay.getParameters();
  if (r != FINGERPRINT_OK || van_tay.capacity == 0) {
    van_tay.capacity = 300;
    Serial.println("[VAN TAY] Khong doc duoc suc chua cam bien -> coi la 300 (AS608)");
    return;
  }
  int idCaoNhat = (int)van_tay.capacity - 1;
  if (idCaoNhat > 299) idCaoNhat = 299;   // lệnh / Serial chỉ nhận ID 1..299
  Serial.printf("[VAN TAY] Suc chua cam bien %u mau -> dung ID 1..%d\n", (unsigned)van_tay.capacity, idCaoNhat);
}

// ID nằm trong sức chứa cảm biến (đã qua kiểm 1..299)
bool vtTrongSucChua(int vt) { return vt < (int)van_tay.capacity; }

void doiCoVanTay(bool co, const char* luc) {
  coVanTay = co;
  soLanVtLoi = 0;
  lucThuLaiVt = millis();
  char lyDo[80];
  if (co) {
    docSucChuaVanTay();
    van_tay.getTemplateCount();
    snprintf(lyDo, sizeof(lyDo), "Co lai cam bien van tay (%u mau)", van_tay.templateCount);
  } else {
    choLop2 = false;                      // đang chờ lớp 2 thì thôi chờ (không tính sai cho người cầm thẻ đúng)
    snprintf(lyDo, sizeof(lyDo), "Mat cam bien van tay %s%s", luc, haiLop ? " - 2 lop: the khong mo duoc" : "");
  }
  Serial.printf("[VAN TAY] %s\n", lyDo);
  ghiNhatKy("khoi_dong", "he_thong", nullptr, lyDo, true);
}

// Gói trả lời của cảm biến: FINGERPRINT_PACKETRECIEVEERR = không có gói (thư viện chờ hết DEFAULTTIMEOUT 1 s
// rồi mới trả) hoặc gói hỏng. Cảm biến rời dây mà cứ hỏi mỗi 100 ms thì mỗi vòng loop() mất 1 s: thẻ / Exit /
// lệnh từ xa trễ hẳn. 3 lần LIỀN -> coi như mất cảm biến, thôi hỏi; 30 s thử lại một lần (thuLaiVanTay).
// Trả true nếu gói tới bình thường.
bool ghiNhanGoiVt(uint8_t p) {
  if (p != FINGERPRINT_PACKETRECIEVEERR) { soLanVtLoi = 0; return true; }
  if (++soLanVtLoi >= VT_LOI_TOI_DA) doiCoVanTay(false, "(khong tra loi)");
  return false;
}

// Mất cảm biến (hoặc lúc boot không thấy): 30 s hỏi lại một lần — verifyPassword chờ tối đa 1 s nếu vẫn mất
void thuLaiVanTay() {
  if (coVanTay || millis() - lucThuLaiVt < THU_LAI_VT) return;
  lucThuLaiVt = millis();
  if (van_tay.verifyPassword()) doiCoVanTay(true, "");
}

int quetVanTay() {
  if (!coVanTay || millis() - lucQuetVtGanNhat < CHU_KY_QUET_VT) return -1;
  lucQuetVtGanNhat = millis();
  uint8_t p = van_tay.getImage();
  if (!ghiNhanGoiVt(p)) return -1;
  if (choNhacNgon) { if (p == FINGERPRINT_NOFINGER) choNhacNgon = false; return -1; }
  if (p != FINGERPRINT_OK) return -1;
  choNhacNgon = true;
  danhThucMan();
  // Lỗi đường truyền (không có gói) KHÔNG phải ngón lạ: bỏ qua lần quét này, không tính một lần sai
  uint8_t r = van_tay.image2Tz(1);
  if (!ghiNhanGoiVt(r)) return -1;
  if (r != FINGERPRINT_OK) return 0;
  r = van_tay.fingerSearch();
  if (!ghiNhanGoiVt(r)) return -1;
  if (r != FINGERPRINT_OK) return 0;
  return van_tay.fingerID;
}

void xuLyVanTay(int id) {
  char ma[8];
  snprintf(ma, sizeof(ma), "%d", id);     // 0 = ngón lạ
  if (cheDo == KHOA_TAM) {
    coiSai();
    Serial.println("[KHOA TAM] Dang khoa tam, thu lai sau");
    ghiNhatKy("tu_choi", "van_tay", ma, "Dang khoa tam", false);
    return;
  }
  if (id <= 0) { choLop2 = false; ghiNhanSai("van_tay", ma, "Van tay khong co trong kho"); return; }
  Serial.printf("Van tay ID %d (do tin cay %d)\n", id, van_tay.confidence);
  if (!haiLop) { moThanhCong("van_tay", ma, "Van tay hop le"); return; }
  if (!choLop2) {
    // Vân tay đúng nhưng chưa có lớp thẻ: không mở, KHÔNG tính là sai (người thật quên quẹt thẻ)
    coiSai();
    Serial.println("[2 LOP] Van tay dung nhung chua quet the -> quet the truoc");
    ghiNhatKy("tu_choi", "van_tay", ma, "Hai lop: quet the truoc", false);
    return;
  }
  choLop2 = false;
  char lyDo[48];
  snprintf(lyDo, sizeof(lyDo), "Hai lop: the %s + van tay", theLop2);
  moThanhCong("van_tay", ma, lyDo);
}

// Đăng ký hỏng (quá 30 s, ảnh hỏng, 2 lần không khớp, lỗi lưu, mất cảm biến). Đăng ký TỪ XA thì lệnh đã trả
// "cho_dat_ngon" (ok) từ trước và người bấm chờ kết quả trong nhật ký: ghi nhatky + canhbao "tu_choi" (cach
// tu_xa, ma = ID), không thì họ chờ mãi. Đăng ký qua Serial: người đó đang nhìn Serial, chỉ in.
void huyDangKy(const char* viSao) {
  Serial.printf("[DK] Huy dang ky ID %d: %s\n", idDk, viSao);
  buocDk = DK_NGHI;
  choNhacNgon = true;                      // ngón còn trên cảm biến không bị coi là lần quét mở cửa
  coiSai();
  if (strcmp(cachDk, "tu_xa") == 0) {
    char ma[8], lyDo[80];
    snprintf(ma, sizeof(ma), "%d", idDk);
    snprintf(lyDo, sizeof(lyDo), "Dang ky van tay ID %d that bai: %s", idDk, viSao);
    ghiNhatKy("tu_choi", "tu_xa", ma, lyDo, true);
  }
}

void batDauDangKy(int id, const char* cach) {
  if (cuaDangMo) khoaCua();
  idDk = id;
  cachDk = cach;
  buocDk = DK_NGON_1;
  lucBatDauDk = millis();
  choLop2 = false;
  danhThucMan();
  Serial.printf("[DK] Dang ky ID %d (%s). Dat ngon tay len cam bien (2 lan, trong %lu giay)...\n", id, cach,
                HAN_DANG_KY / 1000);
}

void chayDangKy() {
  if (!coVanTay) { huyDangKy("mat cam bien van tay"); return; }
  if (millis() - lucBatDauDk > HAN_DANG_KY) { huyDangKy("qua 30 giay"); return; }
  if (millis() - lucQuetVtGanNhat < CHU_KY_QUET_VT) return;
  lucQuetVtGanNhat = millis();
  uint8_t p = van_tay.getImage();
  if (!ghiNhanGoiVt(p)) return;           // 3 lần liền không trả lời -> mất cảm biến -> vòng sau hủy đăng ký
  if (buocDk == DK_NGON_1 && p == FINGERPRINT_OK) {
    if (van_tay.image2Tz(1) != FINGERPRINT_OK) { huyDangKy("anh lan 1 hong"); return; }
    buocDk = DK_NHAC;
    Serial.println("[DK] Nhac ngon ra...");
  } else if (buocDk == DK_NHAC && p == FINGERPRINT_NOFINGER) {
    buocDk = DK_NGON_2;
    Serial.println("[DK] Dat LAI cung ngon do...");
  } else if (buocDk == DK_NGON_2 && p == FINGERPRINT_OK) {
    if (van_tay.image2Tz(2) != FINGERPRINT_OK) { huyDangKy("anh lan 2 hong"); return; }
    if (van_tay.createModel() != FINGERPRINT_OK) { huyDangKy("2 lan quet khong khop"); return; }
    if (van_tay.storeModel(idDk) != FINGERPRINT_OK) { huyDangKy("loi luu"); return; }
    buocDk = DK_NGHI;
    choNhacNgon = true;
    van_tay.getTemplateCount();
    Serial.printf("[DK] Xong! Da luu vao ID %d\n", idDk);
    char ma[8];
    snprintf(ma, sizeof(ma), "%d", idDk);
    ghiNhatKy("dk_van_tay", cachDk, ma, strcmp(cachDk, "tu_xa") == 0 ? "Dang ky van tay (lenh ky)" : "Dang ky van tay", true);
    coiQuanTri();
  }
}

// Xóa mẫu: AS608 (và chip Velxio) trả OK cả khi ô trống -> so số mẫu trước / sau để biết vt_khong_co
const char* xoaVanTay(int vt, const char* cach) {
  if (!coVanTay) return "khong_co_cam_bien";
  if (buocDk != DK_NGHI || cheDo == QUAN_TRI) return "dang_ban";
  if (!vtTrongSucChua(vt)) return "vt_khong_co";   // ô vượt sức chứa cảm biến không thể có mẫu
  if (van_tay.getTemplateCount() != FINGERPRINT_OK) return "loi_cam_bien";
  uint16_t truoc = van_tay.templateCount;
  if (van_tay.deleteModel(vt) != FINGERPRINT_OK) return "loi_cam_bien";
  if (van_tay.getTemplateCount() != FINGERPRINT_OK) return "loi_cam_bien";
  if (van_tay.templateCount == truoc) return "vt_khong_co";
  char ma[12];                            // đủ cho mọi int (bản dựng mạch thật cảnh báo -Wformat-truncation với 8)
  snprintf(ma, sizeof(ma), "%d", vt);
  Serial.printf("[XOA] Da xoa van tay ID %d (%s), con %d mau\n", vt, cach, van_tay.templateCount);
  ghiNhatKy("xoa_van_tay", cach, ma, strcmp(cach, "tu_xa") == 0 ? "Xoa van tay (lenh ky)" : "Xoa van tay", true);
  return "da_xoa_van_tay";
}

// ============================================================================
// LỆNH TỪ XA (tác vụ "control" phía cửa) — bước 8-10, chạy trong loop()
// ============================================================================
const char* lamLenh(const KetQua& kq) {
  switch (kq.lenh) {
    case L_MO:                            // mở 4 s kể cả đang khóa tạm; KHÔNG xóa đếm sai (không chứng minh
      coiDung();                          // người ở cửa đúng)
      moCua("Mo tu xa (lenh ky)");
      ghiNhatKy("mo", "tu_xa", kq.id, "Mo tu xa (lenh ky)", false);
      return "da_mo";
    case L_TRANG_THAI:
      canGuiTrangThai = true;
      return "da_gui_trang_thai";
    case L_HUY_KHOA_TAM:
      if (cheDo != KHOA_TAM) return "khong_khoa_tam";
      cheDo = THUONG;
      soLanSai = 0;
      mucKhoa = 0;                        // quản trị đã xem xét -> bậc khóa về 0
      Serial.println("[KHOA TAM] Huy tu xa");
      ghiNhatKy("het_khoa_tam", "tu_xa", kq.id, "Huy khoa tam tu xa (lenh ky)", false);
      return "da_huy_khoa_tam";
    case L_THEM_THE:
      return themTheTuXa(kq.uid, kq.id);
    case L_XOA_THE:
      return xoaTheTuXa(kq.uid, kq.id);
    case L_DK_VAN_TAY:
      if (!coVanTay) return "khong_co_cam_bien";
      if (buocDk != DK_NGHI || cheDo == QUAN_TRI) return "dang_ban";
      // ID vượt sức chứa cảm biến (bản clone ít ô hơn 300): báo NGAY, đừng để người dùng đặt ngón 2 lần rồi
      // mới hỏng ở storeModel. Mã nhóm "không làm" (nonce đã tiêu ở bước 8), KHÔNG dùng sai_tham_so: mã từ
      // chối cho chính lệnh server ký bị server coi là tin giả trùng id (ketLuanPhanHoi -> nghi_gia), chờ hết giờ.
      if (!vtTrongSucChua(kq.vt)) {
        Serial.printf("[DK] ID %d vuot suc chua cam bien (%u mau) -> loi_cam_bien\n", kq.vt, (unsigned)van_tay.capacity);
        return "loi_cam_bien";
      }
      batDauDangKy(kq.vt, "tu_xa");       // trả lời ngay: đăng ký mất tới 30 s > 10 s server chờ
      return "cho_dat_ngon";
    case L_XOA_VAN_TAY:
      return xoaVanTay(kq.vt, "tu_xa");
    case L_CHE_DO_2_LOP:
      if (kq.bat && !coVanTay) return "khong_co_cam_bien";
      haiLop = kq.bat;
      choLop2 = false;
      Serial.printf("[2 LOP] Che do 2 lop %s (lenh %s)\n", haiLop ? "BAT" : "TAT", kq.id);
      return "da_doi_che_do";
  }
  return "khong_ho_tro";                  // không tới được: bước 3 đã lọc
}

// Mỗi vòng loop() lấy MỘT tin (sau khi đã xét nhịp nonce) — đúng thứ tự tới
void xuLyLenhTuXa() {
  static LenhDen l;
  if (xQueueReceive(hangLenh, &l, 0) != pdTRUE) return;
  if (l.loai == TIN_VUA_NOI) {            // nonce lúc đổi 1: mỗi lần nối, trước mọi lệnh của kết nối này
    doiNonce("vua noi MQTT");             // + đặt canGuiTrangThai: ảnh mới mang nonce mới đi ngay vòng này
    soLanNoiDaXet = soLanNoiDaXet + 1;    // SAU doiNonce: từ giờ trangthai xếp hàng mang nonce mới
    return;
  }
  KetQua kq;
  NguCanhKiem nc = {K_CUA, MQTT_NHA, MQTT_TEN, coNonce ? nonceHienTai : nullptr, idCuoi[0] ? idCuoi : nullptr};
  if (l.quaDai) {
    memset(&kq, 0, sizeof(kq));
    tuChoi(kq, "", "sai_dinh_dang");
  } else {
    kiemLenhTho(l.tho, l.doDai, nc, kq);
  }
  if (kq.id[0]) strlcpy(idCuoi, kq.id, sizeof(idCuoi));   // mọi tin qua được bước 1, kể cả bị từ chối sau
  if (kq.loai == KQ_TRUNG_ID) { Serial.printf("[LENH] id %s trung tin truoc (QoS 1 gui lai) -> bo im lang\n", kq.id); return; }
  if (kq.loai == KQ_TU_CHOI) {
    Serial.printf("[LENH] TU CHOI id='%s': %s (nonce giu nguyen)\n", kq.id, kq.lydo);
    guiPhanHoi(kq.id, kq.lydo);
    return;
  }
  // 8. HỢP LỆ -> đổi nonce NGAY (kể cả khi sau đó không làm được), trangthai mới gửi ở cuối vòng này
  doiNonce("sau lenh hop le");
  danhThucMan();
  // 9. hạn 8 s tính từ lúc tới
  unsigned long tuoi = millis() - l.luc;
  if (tuoi > HAN_LENH) {
    Serial.printf("[LENH] '%s' (id %s) toi qua %lu ms -> qua_han, khong lam\n", BANG_LENH[kq.lenh].ten, kq.id, tuoi);
    guiPhanHoi(kq.id, "qua_han");
    return;
  }
  // 10. làm
  const char* lydo = lamLenh(kq);
  Serial.printf("[LENH] '%s' (id %s, cho %lu ms) -> %s\n", BANG_LENH[kq.lenh].ten, kq.id, tuoi, lydo);
  guiPhanHoi(kq.id, lydo);
}

// Nonce lúc đổi 2: đủ 60 s tuổi -> đổi + gửi trangthai (nhịp 60 s = heartbeat tầng ứng dụng). Gọi ĐẦU
// loop(), TRƯỚC khi lấy lệnh kế tiếp. Đồng hồ = tuổi nonce (lucDoiNonce), không phải lần gửi trangthai.
void kiemNhipNonce() {
  if (coNonce && millis() - lucDoiNonce >= NHIP_NONCE_MS) {
    doiNonce("nhip 60 s");                // + canGuiTrangThai (mất mạng thì ảnh chờ tới lúc nối lại)
    inBoNho("nhip 60 s", false);          // bản nhẹ: không đi qua heap mỗi phút
  }
}

// ============================================================================
// TỰ KIỂM: chạy 52 ca vector thử nhúng bằng ĐÚNG hàm kiemLenhTho / chuoiPhanHoi của firmware
// ============================================================================
const uint8_t* khoaThu(const char* cua) {
  for (const VtKhoa& k : VT_KHOA) if (strcmp(k.cua, cua) == 0) return k.k;
  return nullptr;
}

void tuKiem() {
  Serial.println("[TUKIEM] === Chay vector thu giao thuc v2 (mqtt/vector-thu.json, khoa THU cong khai) ===");
  int dat = 0, tong = 0;
  KetQua kq;
  for (const VtLenh& v : VT_LENH) {        // lệnh hợp lệ: so chuỗi chuẩn + kết quả hop_le
    NguCanhKiem nc = {khoaThu(v.cua), VT_NHA, v.cua, v.nonce, nullptr};
    kiemLenhTho(v.tho, strlen(v.tho), nc, kq);
    bool ok = kq.loai == KQ_HOP_LE && strcmp(kq.chuoiChuan, v.chuoiChuan) == 0;
    tong++; dat += ok;
    Serial.printf("[TUKIEM] %s %2d [lenh] %s%s\n", ok ? "OK  " : "FAIL", tong, v.ten, ok ? "" : " -> khong hop_le / lech chuoi chuan");
  }
  for (const VtPhanHoi& v : VT_PHAN_HOI) {  // phanhoi: so chuỗi chuẩn + chữ ký
    char chuoi[200], ky[65];
    uint8_t mac[32];
    int n = chuoiPhanHoi(chuoi, sizeof(chuoi), VT_NHA, v.cua, v.id, v.lydo, v.nonceMoi);
    bool hmacDuoc = hmacSha256(khoaThu(v.cua), 32, chuoi, n, mac) == 0;
    raHex(mac, 32, ky);
    bool ok = hmacDuoc && strcmp(chuoi, v.chuoiChuan) == 0 && strcmp(ky, v.ky) == 0;
    tong++; dat += ok;
    Serial.printf("[TUKIEM] %s %2d [phan_hoi] %s\n", ok ? "OK  " : "FAIL", tong, v.ten);
  }
  for (const VtSuKien& v : VT_SU_KIEN) {    // nhatky/canhbao đi lên: so chuỗi chuẩn + chữ ký (v2.4)
    char chuoi[320], ky[65];
    uint8_t mac[32];
    int n = chuoiSuKien(chuoi, sizeof(chuoi), VT_NHA, v.cua, v.boot, v.stt, v.coT, v.t, v.suKien, v.cach, v.ma,
                        v.sai, v.lyDo);
    bool hmacDuoc = n > 0 && n < (int)sizeof(chuoi) && hmacSha256(khoaThu(v.cua), 32, chuoi, n, mac) == 0;
    raHex(mac, 32, ky);
    bool ok = hmacDuoc && strcmp(chuoi, v.chuoiChuan) == 0 && strcmp(ky, v.ky) == 0;
    tong++; dat += ok;
    Serial.printf("[TUKIEM] %s %2d [su_kien] %s\n", ok ? "OK  " : "FAIL", tong, v.ten);
  }
  for (const VtTrangThai& v : VT_TRANG_THAI) { // trangthai đi lên: so chuỗi chuẩn + chữ ký (v2.4)
    char chuoi[240], ky[65];
    uint8_t mac[32];
    int n = chuoiTrangThai(chuoi, sizeof(chuoi), VT_NHA, v.cua, v.boot, v.coT, v.t, v.cuaTt, v.cheDo, v.sai,
                           v.soThe, v.vanTay, v.soVt, v.nonce, v.mucKhoa, v.haiLop, v.conLai);
    bool hmacDuoc = n > 0 && n < (int)sizeof(chuoi) && hmacSha256(khoaThu(v.cua), 32, chuoi, n, mac) == 0;
    raHex(mac, 32, ky);
    bool ok = hmacDuoc && strcmp(chuoi, v.chuoiChuan) == 0 && strcmp(ky, v.ky) == 0;
    tong++; dat += ok;
    Serial.printf("[TUKIEM] %s %2d [trang_thai] %s\n", ok ? "OK  " : "FAIL", tong, v.ten);
  }
  for (const VtCa& v : VT_CA) {            // ca sai + tin thô: so mã kết quả VÀ id phanhoi phải mang
    NguCanhKiem nc = {khoaThu(v.cua), VT_NHA, v.cua, v.nonce, v.idCuoi};
    kiemLenhTho(v.tho, strlen(v.tho), nc, kq);
    const char* ra = kq.loai == KQ_HOP_LE ? "hop_le" : kq.loai == KQ_TRUNG_ID ? "trung_id" : kq.lydo;
    const char* idRa = kq.loai == KQ_TRUNG_ID ? nullptr : kq.id;
    bool idDung = (idRa == nullptr && v.idTraLoi == nullptr) ||
                  (idRa != nullptr && v.idTraLoi != nullptr && strcmp(idRa, v.idTraLoi) == 0);
    bool ok = strcmp(ra, v.ketQua) == 0 && idDung;
    tong++; dat += ok;
    if (ok) Serial.printf("[TUKIEM] OK   %2d %s\n", tong, v.ten);
    else Serial.printf("[TUKIEM] FAIL %2d %s -> ra %s/id '%s', phai %s/id '%s'\n", tong, v.ten, ra,
                       idRa ? idRa : "(khong tra loi)", v.ketQua, v.idTraLoi ? v.idTraLoi : "(khong tra loi)");
  }
  char dau[9];
  dauKhoa(K_CUA, dau);
  Serial.printf("[TUKIEM] Tong: %d/%d OK%s\n", dat, tong, dat == tong ? " - TAT CA DAT" : " - CO CA HONG");
  Serial.printf("[TUKIEM] Dau K_cua that (8 hex dau SHA-256) = %s | cua %s nha %s\n", dau, MQTT_TEN, MQTT_NHA);
  if (coNonce) Serial.printf("[TUKIEM] Nonce hien tai = %s (tuoi %lu ms)\n", nonceHienTai, millis() - lucDoiNonce);
  else Serial.println("[TUKIEM] Nonce hien tai = (chua co: chua noi MQTT lan nao)");
}

// ============================================================================
// LỆNH SERIAL (cổng USB — chỉ người cầm mạch, ở trong nhà)
// ============================================================================
void xuLyLenh(String lenh) {
  lenh.trim();
  if (lenh.startsWith("dk ")) {
    int id = lenh.substring(3).toInt();
    if (!coVanTay || id < 1 || id > 299) Serial.println("ID 1..299, can cam bien van tay");
    else if (!vtTrongSucChua(id))
      Serial.printf("ID %d vuot suc chua cam bien (%u mau: ID 1..%u)\n", id, (unsigned)van_tay.capacity,
                    (unsigned)van_tay.capacity - 1);
    else if (buocDk != DK_NGHI || cheDo == QUAN_TRI) Serial.println("Dang ban (dang dang ky / quan tri)");
    else batDauDangKy(id, "serial");
  } else if (lenh.startsWith("xoa ")) {
    int id = lenh.substring(4).toInt();
    Serial.printf("[XOA] %s\n", id >= 1 && id <= 299 ? xoaVanTay(id, "serial") : "ID 1..299");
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
  } else if (lenh == "tukiem") {
    tuKiem();
  } else if (lenh == "bonho") {
    inBoNho("lenh bonho", true);
  } else if (lenh == "reset") {
    Serial.println("[RESET] Khoi dong lai (giong mat dien roi co dien lai)...");
    delay(300);                           // cho tác vụ mạng kịp gửi nốt
    ESP.restart();
  } else if (lenh == "treo") {
    // PHÉP THỬ watchdog (bảo mật rủi ro 18): hút relay (chốt mở) rồi TREO loop() — không bao giờ quay lại, không
    // nhả CPU. Watchdog phải khởi động lại sau ~HAN_WATCHDOG_MS: chân relay về mặc định -> chốt nhả, setup() in
    // "[KHOA] Chot da khoa", sự kiện khoi_dong mang lydo "Watchdog (treo)". Chỉ qua Serial (người cầm mạch).
    Serial.printf("[TREO] Thu watchdog: hut relay roi treo loop() (watchdog %s, han %lu ms)\n",
                  watchdogBat ? "BAT" : "TAT - se treo mai", (unsigned long)HAN_WATCHDOG_MS);
    moCua("Thu treo (watchdog)");
    volatile uint32_t dem = 0;
    for (;;) dem = dem + 1;               // volatile: trình biên dịch không được bỏ vòng lặp
  } else if (lenh.length() > 0) {
    Serial.println("Lenh: dk <id> | xoa <id> | ds | the | xoathe | tukiem | bonho | treo | reset");
  }
}

void docSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') { xuLyLenh(dongLenh); dongLenh = ""; }
    else if (dongLenh.length() < 64) dongLenh += c;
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

// Bật TWDT cho tác vụ đang chạy setup()/loop(): mạch thật là loopTask (lõi 1), Velxio là main_task (Velxio tự
// gọi setup()/loop() từ app_main nên loopTaskHandle = NULL -> enableLoopWDT() của Arduino không làm gì ở đó).
// Vì vậy dùng thẳng API ESP-IDF, chạy được ở cả hai:
//  - mạch thật (Arduino IDE): TWDT đã khởi tạo sẵn (CONFIG_ESP_TASK_WDT_INIT, hạn 5 s) -> esp_task_wdt_reconfigure;
//  - Velxio: TWDT có trong bản dựng (CONFIG_ESP_TASK_WDT_EN) nhưng KHÔNG khởi tạo (sdkconfig của Velxio tắt
//    INIT cho QEMU) -> esp_task_wdt_init.
// trigger_panic = true LUÔN: không có cờ này thì TWDT chỉ in cảnh báo, không reset — cửa vẫn mở mãi. Giữ nguyên
// việc canh tác vụ idle mà bản dựng đã cấu hình (macro CHECK_IDLE_TASK_CPUx), không thêm, không bớt.
// Gọi CUỐI setup(): việc chậm lúc bật (vân tay, màn, NVS) không tính.
void batWatchdog() {
#if CONFIG_ESP_TASK_WDT_EN
  esp_task_wdt_config_t ch;
  ch.timeout_ms = HAN_WATCHDOG_MS;
  ch.idle_core_mask = 0;
#ifdef CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU0
  ch.idle_core_mask |= 1 << 0;
#endif
#ifdef CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU1
  ch.idle_core_mask |= 1 << 1;
#endif
  ch.trigger_panic = true;
  // Chọn lúc biên dịch theo sdkconfig (gọi reconfigure khi TWDT chưa khởi tạo thì ESP-IDF in một dòng lỗi E)
#if CONFIG_ESP_TASK_WDT_INIT
  const char* cach = "doi cau hinh TWDT co san";
  esp_err_t r = esp_task_wdt_reconfigure(&ch);
#else
  const char* cach = "tu khoi tao TWDT";
  esp_err_t r = esp_task_wdt_init(&ch);
#endif
  if (r == ESP_ERR_INVALID_STATE) {      // phòng hờ: ai đó đã tắt / bật TWDT trước mình
    r = esp_task_wdt_reconfigure(&ch);
    if (r == ESP_ERR_INVALID_STATE) r = esp_task_wdt_init(&ch);
  }
  if (r == ESP_OK) r = esp_task_wdt_add(NULL);
  watchdogBat = r == ESP_OK;
  if (watchdogBat)
    Serial.printf("[WDT] Watchdog loop(): han %lu ms, treo -> panic -> khoi dong lai (%s, canh idle 0x%lx)\n",
                  (unsigned long)HAN_WATCHDOG_MS, cach, (unsigned long)ch.idle_core_mask);
  else
    Serial.printf("[WDT] KHONG bat duoc watchdog loop() (%s): loi 0x%x\n", cach, (unsigned)r);
#else
  Serial.println("[WDT] Ban dung khong co TWDT (CONFIG_ESP_TASK_WDT_EN tat) -> loop() KHONG co watchdog");
#endif
  lucChoAnWdt = millis();
}

// Đầu mỗi vòng loop(): cho watchdog ăn + đo khoảng cách giữa hai lần (đúng cái TWDT canh)
void choAnWatchdog() {
  unsigned long bayGio = millis();
  if (bayGio - lucChoAnWdt > vongMaxMs) vongMaxMs = bayGio - lucChoAnWdt;
  lucChoAnWdt = bayGio;
#if CONFIG_ESP_TASK_WDT_EN
  if (watchdogBat) esp_task_wdt_reset();  // chưa đăng ký mà gọi thì ESP-IDF in lỗi mỗi vòng -> có cờ
#endif
}

// Hết hạn: chế độ quản trị, khóa tạm, chờ lớp 2
void kiemHetHan() {
  if (cheDo == QUAN_TRI && millis() - lucVaoCheDo >= THOI_GIAN_QUAN_TRI) {
    cheDo = THUONG;
    Serial.println("[QUAN TRI] Het gio, quay ve binh thuong");
  }
  if (cheDo == KHOA_TAM && millis() - lucVaoCheDo >= thoiGianKhoa) {
    cheDo = THUONG;
    soLanSai = 0;
    char lyDo[48];
    snprintf(lyDo, sizeof(lyDo), "Het khoa tam %lu giay (muc %u)", thoiGianKhoa / 1000, mucKhoa);
    Serial.printf("[KHOA TAM] %s\n", lyDo);
    ghiNhatKy("het_khoa_tam", "he_thong", nullptr, lyDo, false);
  }
  if (choLop2 && millis() - lucChoLop2 >= CHO_LOP_2) {
    choLop2 = false;
    ghiNhanSai("the", theLop2, "Hai lop: qua 10 s khong dat van tay");
  }
}

// ============================================================================
void setup() {
  Serial.begin(115200);
#ifdef VELXIO
  // Velxio (QEMU) không giả lập xung clock của PHY WiFi nên ESP-IDF in "W (..) periph_ctrl: phy module clock
  // bits 0x0, required 0x8f8f" mỗi giây, đè hết dòng của firmware. Hạ mọi log ESP-IDF xuống chỉ còn lỗi (E):
  // dòng Serial.printf của firmware không qua esp_log nên vẫn in đủ. Mạch thật giữ nguyên mức log.
  esp_log_level_set("*", ESP_LOG_ERROR);
#endif
  setCpuFrequencyMhz(TAN_SO_CPU_MHZ);    // tiết kiệm năng lượng (README); WiFi cần >= 80 MHz
  pinMode(PIN_NUT, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_NHA);     // pinMode TRƯỚC digitalWrite (bẫy 2)
  pinMode(PIN_TFT_DEN, OUTPUT);
  digitalWrite(PIN_TFT_DEN, DEN_NEN_SANG);
  delay(50);
  attachInterrupt(digitalPinToInterrupt(PIN_NUT), khiNutExitDoi, CHANGE);   // sau khi chân ổn định (bẫy 3)

  pinMode(PIN_TFT_CS, OUTPUT);            // màn chưa bật thì CS phải ở mức cao,
  digitalWrite(PIN_TFT_CS, HIGH);         // không thì màn "nghe lỏm" lệnh gửi RC522
  SPI.begin();
  rfid.PCD_Init();

  Serial2.begin(57600, SERIAL_8N1, PIN_VT_RX, PIN_VT_TX);   // core 3.x: phải ghi chân 16/17 (bẫy 1)
  van_tay.begin(57600);
  delay(100);
  coVanTay = van_tay.verifyPassword();
  if (coVanTay) {
    docSucChuaVanTay();                   // BẮT BUỘC trước fingerSearch(): không thì chỉ tìm ID 0..63
    van_tay.getTemplateCount();
    Serial.printf("Van tay OK: %d mau\n", van_tay.templateCount);
  } else {
    Serial.println("KHONG thay cam bien van tay - chi dung the + nut Exit");
  }

  napNvs();
  // 2 lớp mà lúc bật không thấy cảm biến: KHÔNG tự tắt 2 lớp (đóng an toàn, xem doiCoVanTay) — canhbao ở dưới
  lucThuLaiVt = millis();
  char dau[9];
  dauKhoa(K_CUA, dau);
  Serial.printf("Doc NVS: %d the, khoi dong lan %lu, sai=%d, muc_khoa=%u, dang_khoa=%u, hai_lop=%d\n", soThe,
                (unsigned long)soLanBat, soLanSai, mucKhoa, nvsDaLuu.dangKhoa, haiLop);
  Serial.printf("Ly do khoi dong: %s (esp_reset_reason %d)\n", lyDoKhoiDong(), (int)esp_reset_reason());
  Serial.printf("Cua %s / nha %s, broker %s:%d (TLS), dau K_cua %s, CPU %lu MHz\n", MQTT_TEN, MQTT_NHA, MQTT_IP_CHU,
                MQTT_CONG_TLS, dau, (unsigned long)getCpuFrequencyMhz());
  khoaCua();
  batManHinh();
  lucHoatDong = millis();

  // Hàng đợi + tác vụ mạng. Cửa đã chạy được từ đây, có mạng hay không
  hangGui = xQueueCreate(30, sizeof(TinGui));
  khoaHang = xSemaphoreCreateMutex();
  hangLenh = xQueueCreate(6, sizeof(LenhDen));
  xTaskCreate(tacVuMang, "mang", STACK_MANG, NULL, 1, &tacVuMangXu);
  ghiNhatKy("khoi_dong", "he_thong", nullptr, lyDoKhoiDong(), true);
  if (haiLop && !coVanTay) doiCoVanTay(false, "luc khoi dong");   // 2 lớp vẫn bật: báo quản trị, thẻ không mở
  if (nvsDaLuu.dangKhoa) vaoKhoaTam("he_thong", nullptr, true);   // rút điện giữa lúc khóa -> khóa lại đủ

  batWatchdog();                          // CUỐI setup(): từ đây loop() phải quay lại trong HAN_WATCHDOG_MS
  Serial.printf("Ban nop %s - the / van tay / Exit / 2 lop + MQTT TLS khoacua/%s/%s/# + man TFT. San sang.\n",
                PHIEN_BAN, MQTT_NHA, MQTT_TEN);
}

void loop() {
  // Cho watchdog ăn: vòng nào kẹt quá HAN_WATCHDOG_MS là khởi động lại (relay nhả)
  choAnWatchdog();
  // 0) Nhịp nonce 60 s (TRƯỚC khi lấy lệnh) — tác vụ "heartbeat"
  kiemNhipNonce();
  // 1) Hết hạn quản trị / khóa tạm / chờ lớp 2
  kiemHetHan();
  // 2) Thẻ — tác vụ "collect"
  uint8_t uid[4];
  if (docTheMoi(uid)) xuLyThe(uid);
  // 3) Vân tay (hoặc một bước đăng ký, không chặn); mất cảm biến thì 30 s hỏi lại một lần
  if (buocDk != DK_NGHI) chayDangKy();
  else {
    int id = quetVanTay();
    if (id >= 0) xuLyVanTay(id);
  }
  thuLaiVanTay();
  // 4) Nút Exit — LUÔN mở được, kể cả đang khóa tạm, chế độ 2 lớp hay mất mạng
  if (nutVuaNhan()) {
    danhThucMan();
    coiDung();
    moCua("Nut Exit ben trong");
    ghiNhatKy("mo", "nut", nullptr, "Nut Exit ben trong", false);
  }
  // 5) Lệnh Serial + lệnh từ xa (kiểm chữ ký + nonce ở đây) — tác vụ "control"
  docSerial();
  xuLyLenhTuXa();
  // 6) Hết giờ thì tự khóa
  if (cuaDangMo && millis() - lucMo >= THOI_GIAN_MO) khoaCua();
  // 7) Trạng thái đổi thì gửi; NVS đổi thì ghi
  guiTrangThaiNeuDoi();
  luuNvsNeuDoi();
  // 8) Màn + đèn nền
  capNhatManHinh();
  capNhatDenNen();
  // 9) Nghỉ một chút: vòng chạy không ngừng chỉ đốt CPU (và trên Velxio làm chậm cả tác vụ mạng)
#ifdef VELXIO
  // Trên QEMU (đặc biệt VPS 2 vCPU), khi đang bắt tay TLS đừng gọi SPI/RC522 liên tục làm đói tác vụ mạng
  vTaskDelay(pdMS_TO_TICKS(mucMang < 2 ? 120 : NHIP_LOOP));
#else
  vTaskDelay(pdMS_TO_TICKS(NHIP_LOOP));
#endif
}
