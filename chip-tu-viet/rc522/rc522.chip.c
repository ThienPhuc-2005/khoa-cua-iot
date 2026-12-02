// =============================================================================
// RC522 tự viết cho Velxio — đầu đọc RFID MFRC522 + 2 thẻ Mifare Classic 1K
//
// Giả lập ĐÚNG những gì thư viện "MFRC522" (miguelbalboa) dùng để đọc UID:
//   - Giao tiếp SPI: byte đầu = địa chỉ thanh ghi (bit7 = 1 là đọc), các byte sau là dữ liệu
//   - Các thanh ghi: Command, ComIrq, DivIrq, Error, FIFOData, FIFOLevel, Control,
//     BitFraming, CRCResult, Version... (datasheet MFRC522 mục 9)
//   - Lệnh: SoftReset, CalcCRC (tính CRC_A), Transceive (gửi khung cho thẻ, nhận trả lời)
//   - Thẻ: REQA/WUPA -> ATQA, ANTICOLLISION -> UID+BCC, SELECT -> SAK+CRC, HLTA -> thẻ "ngủ"
//
// "Đặt thẻ lên đầu đọc": nhấn nút nối chân THE1 (hoặc THE2) xuống GND.
// Thẻ nằm trên đầu đọc 1,5 giây rồi tự rút ra.
// Velxio chỉ báo cho chip những chân do FIRMWARE điều khiển, nên nút không nối thẳng vào
// THE1/THE2 được: sang-velxio.py chèn một tác vụ nhỏ vào firmware, chép mức nút sang
// GPIO 14/12, và THE1/THE2 nối vào 14/12.
// =============================================================================
#include "velxio-chip.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// --- Địa chỉ thanh ghi (datasheet bảng 20) ----------------------------------
enum {
  CommandReg = 0x01, ComIrqReg = 0x04, DivIrqReg = 0x05, ErrorReg = 0x06,
  Status2Reg = 0x08, FIFODataReg = 0x09, FIFOLevelReg = 0x0A, ControlReg = 0x0C,
  BitFramingReg = 0x0D, CollReg = 0x0E, ModeReg = 0x11, TxControlReg = 0x14,
  CRCResultRegH = 0x21, CRCResultRegL = 0x22, TModeReg = 0x2A, VersionReg = 0x37,
};

// --- Lệnh ghi vào CommandReg ------------------------------------------------
enum { CMD_IDLE = 0x00, CMD_CALC_CRC = 0x03, CMD_TRANSCEIVE = 0x0C, CMD_SOFT_RESET = 0x0F };

// --- Bit ngắt -----------------------------------------------------------------
#define IRQ_TIMER 0x01   // ComIrqReg: hết giờ chờ, không có thẻ trả lời
#define IRQ_IDLE  0x10   // ComIrqReg: lệnh chạy xong
#define IRQ_RX    0x20   // ComIrqReg: đã nhận khung trả lời
#define IRQ_CRC   0x04   // DivIrqReg: tính CRC xong

#define CHAN_DOAN 0      // 1 = in số liệu SPI mỗi 2 giây ra log chip (bật khi gỡ lỗi)

#define FIFO_MAX 64
#define THOI_GIAN_DAT_THE_NS 1500000000ull   // thẻ nằm trên đầu đọc 1,5 giây

// Trạng thái thẻ theo ISO 14443-3
typedef enum { THE_VANG, THE_IDLE, THE_READY, THE_ACTIVE, THE_HALT } trang_thai_the;

typedef struct {
  vx_pin cs, rst, the_pin[2];
  vx_spi spi;
  vx_timer hen_gio_rut;
  uint8_t spi_buf[64];

  uint8_t reg[64];
  uint8_t fifo[FIFO_MAX];
  int fifo_n, fifo_r;               // đã ghi n byte, đã đọc tới r

  // Giao dịch SPI đang chạy
  int byte_dau;                     // 1 = byte kế tiếp là địa chỉ
  int dang_doc;
  uint8_t dia_chi;

  // Thẻ
  int the_dang_dat;                 // -1 = không có thẻ, 0 hoặc 1
  trang_thai_the trang_thai;
  uint8_t uid[2][4];

  // Chẩn đoán
  vx_timer hen_gio_dem;
  uint32_t dem_byte, dem_cs, dem_khung, dem_doc, dem_ghi;
  uint8_t byte_dau_tien[16]; int n_byte_dau_tien;
} chip_t;

// --- CRC_A (ISO 14443-3, giá trị đầu 0x6363) — đúng thứ thanh ghi CRCResult trả ra
static uint16_t crc_a(const uint8_t *d, int n) {
  uint16_t crc = 0x6363;
  for (int i = 0; i < n; i++) {
    uint8_t b = d[i] ^ (uint8_t)(crc & 0xFF);
    b ^= (uint8_t)(b << 4);
    crc = (crc >> 8) ^ ((uint16_t)b << 8) ^ ((uint16_t)b << 3) ^ ((uint16_t)b >> 4);
  }
  return crc;
}

static void fifo_xoa(chip_t *s) { s->fifo_n = s->fifo_r = 0; }

static void fifo_day(chip_t *s, uint8_t b) {
  if (s->fifo_n < FIFO_MAX) s->fifo[s->fifo_n++] = b;
  else s->reg[ErrorReg] |= 0x10;   // BufferOvfl
}

static void ve_mac_dinh(chip_t *s) {
  memset(s->reg, 0, sizeof s->reg);
  s->reg[CommandReg] = 0x20;       // RcvOff=1, Idle
  s->reg[FIFOLevelReg] = 0;
  s->reg[ControlReg] = 0x10;
  s->reg[ModeReg] = 0x3F;
  s->reg[TxControlReg] = 0x80;
  fifo_xoa(s);
}

// --- Thẻ trả lời một khung. Trả về số byte trả lời, 0 = thẻ im lặng (hết giờ) ---
static int the_tra_loi(chip_t *s, const uint8_t *k, int n, uint8_t *tra) {
  if (s->the_dang_dat < 0) return 0;
  const uint8_t *uid = s->uid[s->the_dang_dat];
  uint8_t bcc = uid[0] ^ uid[1] ^ uid[2] ^ uid[3];

  // REQA (0x26) đánh thức thẻ IDLE; WUPA (0x52) đánh thức cả thẻ đang HALT
  if (n == 1 && (k[0] == 0x26 || k[0] == 0x52)) {
    if (k[0] == 0x26 && s->trang_thai == THE_HALT) return 0;
    s->trang_thai = THE_READY;
    tra[0] = 0x04; tra[1] = 0x00;    // ATQA của Mifare Classic 1K, UID 4 byte
    return 2;
  }
  // ANTICOLLISION mức 1: 93 20 -> UID (4 byte) + BCC
  if (n == 2 && k[0] == 0x93 && k[1] == 0x20) {
    if (s->trang_thai != THE_READY) return 0;
    memcpy(tra, uid, 4); tra[4] = bcc;
    return 5;
  }
  // SELECT mức 1: 93 70 UID BCC CRC -> SAK + CRC
  if (n == 9 && k[0] == 0x93 && k[1] == 0x70) {
    if (s->trang_thai != THE_READY || memcmp(&k[2], uid, 4) != 0) return 0;
    s->trang_thai = THE_ACTIVE;
    tra[0] = 0x08;                   // SAK: Mifare Classic 1K, UID đã đủ
    uint16_t c = crc_a(tra, 1);
    tra[1] = c & 0xFF; tra[2] = c >> 8;
    return 3;
  }
  // HLTA: 50 00 CRC -> thẻ "ngủ", KHÔNG trả lời (thư viện coi im lặng là thành công)
  if (n >= 2 && k[0] == 0x50 && k[1] == 0x00) {
    s->trang_thai = THE_HALT;
    return 0;
  }
  return 0;   // lệnh khác (xác thực, đọc block...) chưa giả lập
}

// --- Gửi nội dung FIFO cho thẻ (Transceive + StartSend) ----------------------
static void gui_cho_the(chip_t *s) {
  uint8_t khung[FIFO_MAX], tra[FIFO_MAX];
  int n = 0;
  s->dem_khung++;
  while (s->fifo_r < s->fifo_n) khung[n++] = s->fifo[s->fifo_r++];
  fifo_xoa(s);
  s->reg[BitFramingReg] &= 0x7F;     // StartSend tự xóa
  s->reg[ErrorReg] = 0;
  s->reg[ControlReg] &= ~0x07;       // RxLastBits = 0: byte cuối đủ 8 bit

  int m = the_tra_loi(s, khung, n, tra);
  if (m <= 0) { s->reg[ComIrqReg] |= IRQ_TIMER; return; }
  for (int i = 0; i < m; i++) fifo_day(s, tra[i]);
  s->reg[ComIrqReg] |= IRQ_RX | IRQ_IDLE;
}

static void chay_lenh(chip_t *s, uint8_t lenh) {
  switch (lenh) {
    case CMD_SOFT_RESET:
      ve_mac_dinh(s);
      break;
    case CMD_CALC_CRC: {
      uint16_t c = crc_a(&s->fifo[s->fifo_r], s->fifo_n - s->fifo_r);
      s->reg[CRCResultRegL] = c & 0xFF;
      s->reg[CRCResultRegH] = c >> 8;
      s->reg[DivIrqReg] |= IRQ_CRC;
      break;
    }
    default:
      break;   // Idle, Transceive (chờ StartSend)...
  }
}

static uint8_t doc_reg(chip_t *s, uint8_t a) {
  switch (a) {
    case FIFODataReg:  return s->fifo_r < s->fifo_n ? s->fifo[s->fifo_r++] : 0;
    case FIFOLevelReg: return (uint8_t)(s->fifo_n - s->fifo_r);
    case VersionReg:   return 0x92;                     // MFRC522 v2.0
    case CommandReg:   return s->reg[CommandReg] & ~0x10;  // không bao giờ ở PowerDown
    default:           return s->reg[a & 0x3F];
  }
}

static void ghi_reg(chip_t *s, uint8_t a, uint8_t v) {
  switch (a) {
    case FIFODataReg:
      fifo_day(s, v);
      break;
    case FIFOLevelReg:
      if (v & 0x80) fifo_xoa(s);                       // FlushBuffer
      break;
    case ComIrqReg:
    case DivIrqReg:
      // bit7 = Set1: 1 thì bật các bit được đánh dấu, 0 thì xóa chúng
      if (v & 0x80) s->reg[a] |= (v & 0x7F);
      else          s->reg[a] &= ~(v & 0x7F);
      break;
    case CommandReg:
      s->reg[CommandReg] = (s->reg[CommandReg] & 0xF0) | (v & 0x0F);
      chay_lenh(s, v & 0x0F);
      break;
    case BitFramingReg:
      s->reg[BitFramingReg] = v;
      if ((v & 0x80) && (s->reg[CommandReg] & 0x0F) == CMD_TRANSCEIVE) gui_cho_the(s);
      break;
    default:
      s->reg[a & 0x3F] = v;
  }
}

// --- SPI: mỗi byte vào trả về đúng byte ra của nó -----------------------------
static uint8_t trao_doi_byte(void *ud, uint8_t mosi) {
  chip_t *s = (chip_t *)ud;
  uint8_t dia_chi_moi = (mosi >> 1) & 0x3F;
  s->dem_byte++;
  if (s->n_byte_dau_tien < 16) s->byte_dau_tien[s->n_byte_dau_tien++] = mosi;
  if (s->byte_dau) {
    s->byte_dau = 0;
    s->dang_doc = (mosi & 0x80) != 0;
    s->dia_chi = dia_chi_moi;
    return 0;
  }
  if (s->dang_doc) {
    // Đọc liên tiếp: byte vừa vào là địa chỉ cho lần đọc sau (byte cuối là 0)
    uint8_t ra = doc_reg(s, s->dia_chi);
    s->dia_chi = dia_chi_moi;
    return ra;
  }
  ghi_reg(s, s->dia_chi, mosi);   // ghi liên tiếp vào CÙNG thanh ghi (FIFO)
  return 0;
}

static void spi_xong(void *ud, uint8_t *buf, uint32_t n) {
  chip_t *s = (chip_t *)ud;
  (void)buf; (void)n;
  vx_spi_start(s->spi, s->spi_buf, sizeof s->spi_buf);   // luôn sẵn sàng cho lượt sau
}

static void cs_xuong(void *ud, vx_pin p, int v) {
  (void)p; (void)v;
  ((chip_t *)ud)->byte_dau = 1;    // SDA (chọn chip) kéo xuống = bắt đầu giao dịch mới
  ((chip_t *)ud)->dem_cs++;
}

static void in_chan_doan(void *ud) {
  chip_t *s = (chip_t *)ud;
  printf("[rc522] byte=%u cs=%u khung=%u | dau:", s->dem_byte, s->dem_cs, s->dem_khung);
  for (int i = 0; i < s->n_byte_dau_tien; i++) printf(" %02X", s->byte_dau_tien[i]);
  printf("\n");
}

static void rst_len(void *ud, vx_pin p, int v) {
  (void)p; (void)v;
  ve_mac_dinh((chip_t *)ud);       // nhả RST = khởi động lại
}

// --- Đặt / rút thẻ ------------------------------------------------------------
static void rut_the(void *ud) {
  chip_t *s = (chip_t *)ud;
  if (s->the_dang_dat >= 0) {
    printf("[rc522] rut the %d ra\n", s->the_dang_dat + 1);
    s->the_dang_dat = -1;
    s->trang_thai = THE_VANG;
  }
}

static void dat_the(chip_t *s, int i) {
  s->the_dang_dat = i;
  s->trang_thai = THE_IDLE;
  printf("[rc522] dat the %d: %02X:%02X:%02X:%02X\n", i + 1,
         s->uid[i][0], s->uid[i][1], s->uid[i][2], s->uid[i][3]);
  vx_timer_stop(s->hen_gio_rut);
  vx_timer_start(s->hen_gio_rut, THOI_GIAN_DAT_THE_NS, false);
}

static void nut_the1(void *ud, vx_pin p, int v) { (void)p; (void)v; dat_the((chip_t *)ud, 0); }
static void nut_the2(void *ud, vx_pin p, int v) { (void)p; (void)v; dat_the((chip_t *)ud, 1); }

// "A1:B2:C3:D4" -> 4 byte. Sai định dạng thì giữ giá trị cũ.
static void doc_uid(vx_attr a, uint8_t out[4]) {
  char chuoi[32] = {0};
  vx_attr_string_read(a, chuoi, sizeof chuoi);
  unsigned b[4];
  if (sscanf(chuoi, "%x:%x:%x:%x", &b[0], &b[1], &b[2], &b[3]) == 4)
    for (int i = 0; i < 4; i++) out[i] = (uint8_t)b[i];
}

void chip_setup(void) {
  chip_t *s = (chip_t *)calloc(1, sizeof(chip_t));
  ve_mac_dinh(s);
  s->the_dang_dat = -1;
  s->byte_dau = 1;

  const uint8_t mac_dinh[2][4] = {{0xA1, 0xB2, 0xC3, 0xD4}, {0xDE, 0xAD, 0xBE, 0xEF}};
  memcpy(s->uid, mac_dinh, sizeof mac_dinh);
  doc_uid(vx_attr_register_string("uid1", "A1:B2:C3:D4"), s->uid[0]);
  doc_uid(vx_attr_register_string("uid2", "DE:AD:BE:EF"), s->uid[1]);

  vx_pin_register("3.3V", VX_INPUT);
  vx_pin_register("GND", VX_INPUT);
  vx_pin_register("IRQ", VX_INPUT);   // thư viện không dùng ngắt, để trống
  s->cs  = vx_pin_register("SDA", VX_INPUT);
  s->rst = vx_pin_register("RST", VX_INPUT);

  vx_spi_config cfg = {
    .sck  = vx_pin_register("SCK", VX_INPUT),
    .mosi = vx_pin_register("MOSI", VX_INPUT),
    .miso = vx_pin_register("MISO", VX_OUTPUT),
    .cs   = s->cs,
    .mode = 0,
    .on_done = spi_xong,
    .user_data = s,
    .on_exchange = trao_doi_byte,
  };
  s->spi = vx_spi_attach(&cfg);
  vx_spi_start(s->spi, s->spi_buf, sizeof s->spi_buf);

  vx_pin_watch(s->cs, VX_EDGE_FALLING, cs_xuong, s);
  vx_pin_watch(s->rst, VX_EDGE_RISING, rst_len, s);

  // Chỉ ĐỌC thụ động (không tự kéo lên): chân do firmware xuất ra, xem chú thích đầu file.
  s->the_pin[0] = vx_pin_register("THE1", VX_INPUT);
  s->the_pin[1] = vx_pin_register("THE2", VX_INPUT);
  vx_pin_watch(s->the_pin[0], VX_EDGE_FALLING, nut_the1, s);
  vx_pin_watch(s->the_pin[1], VX_EDGE_FALLING, nut_the2, s);

  s->hen_gio_rut = vx_timer_create(rut_the, s);
#if CHAN_DOAN
  s->hen_gio_dem = vx_timer_create(in_chan_doan, s);
  vx_timer_start(s->hen_gio_dem, 2000000000ull, true);
#endif

  printf("[rc522] san sang. The1=%02X:%02X:%02X:%02X  The2=%02X:%02X:%02X:%02X\n",
         s->uid[0][0], s->uid[0][1], s->uid[0][2], s->uid[0][3],
         s->uid[1][0], s->uid[1][1], s->uid[1][2], s->uid[1][3]);
}
