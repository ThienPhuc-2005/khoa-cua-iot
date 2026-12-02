// =============================================================================
// AS608 tự viết cho Velxio — cảm biến vân tay nói chuyện qua UART 57600
//
// Giả lập giao thức gói tin mà thư viện "Adafruit Fingerprint Sensor Library" dùng
// (datasheet AS608 / R30x, mục "Instruction"):
//
//   EF 01 | FF FF FF FF | PID | LEN_H LEN_L | dữ liệu ... | SUM_H SUM_L
//   đầu   | địa chỉ     | 01 = lệnh, 07 = trả lời
//   LEN  = số byte dữ liệu + 2 byte tổng kiểm
//   SUM  = PID + LEN_H + LEN_L + tổng các byte dữ liệu (lấy 16 bit thấp)
//
// Thay cho "ngón tay thật": 2 chân NGON1/NGON2. Mỗi lần chân xuống thấp = đặt
// ngón đó lên cảm biến 1,5 giây rồi tự nhấc ra. Ngón 1 đã đăng ký sẵn ở ID 1
// (đổi bằng thuộc tính ngon1_id; 0 = chưa đăng ký). Ngón 2 chưa đăng ký.
//
// Mỗi "mẫu vân tay" ở đây chỉ là số ngón (1 hoặc 2): đủ để thư viện đi trọn
// quy trình chụp ảnh -> tạo đặc trưng -> ghép mẫu -> lưu -> tìm kiếm.
//
// Lệnh Search (04) / HighSpeedSearch (1B) chỉ tìm trong [StartPage, StartPage + PageNum) như AS608
// thật (PS_Search). Thư viện Adafruit gửi PageNum = biến `capacity`, mặc định 64, chỉ getParameters()
// mới đặt lại theo sức chứa đọc từ cảm biến: firmware quên gọi thì mẫu lưu ở ID >= 64 không bao giờ
// khớp — chip này tái hiện đúng lỗi đó. Sức chứa đổi được (thuộc tính suc_chua, mặc định 300) để thử
// cảm biến clone ít ô hơn (vd 162).
// =============================================================================
#include "velxio-chip.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// --- Mã lệnh (byte đầu của dữ liệu trong gói lệnh) --------------------------
enum {
  LENH_LAY_ANH      = 0x01,   // GenImg
  LENH_TAO_DAC_TRUNG = 0x02,  // Img2Tz: ảnh -> bộ đệm 1 hoặc 2
  LENH_SO_KHOP      = 0x03,   // Match: so bộ đệm 1 với 2
  LENH_TIM          = 0x04,   // Search
  LENH_GHEP_MAU     = 0x05,   // RegModel: bộ đệm 1 + 2 -> mẫu
  LENH_LUU          = 0x06,   // Store
  LENH_NAP          = 0x07,   // LoadChar
  LENH_XOA          = 0x0C,   // DeletChar
  LENH_XOA_HET      = 0x0D,   // Empty
  LENH_DOC_THAM_SO  = 0x0F,   // ReadSysPara
  LENH_KIEM_MAT_KHAU = 0x13,  // VfyPwd
  LENH_TIM_NHANH    = 0x1B,   // HighSpeedSearch
  LENH_DEM_MAU      = 0x1D,   // TempleteNum
  LENH_DEN_AURA     = 0x35,   // R503: đèn viền
  LENH_DEN_BAT      = 0x50,
  LENH_DEN_TAT      = 0x51,
};

// --- Mã xác nhận (byte đầu của gói trả lời) ----------------------------------
enum {
  OK = 0x00, LOI_GOI_TIN = 0x01, KHONG_CO_NGON = 0x02, ANH_HONG = 0x06,
  KHONG_KHOP = 0x08, KHONG_TIM_THAY = 0x09, GHEP_THAT_BAI = 0x0A,
  SAI_VI_TRI = 0x0B, LOI_DOC_MAU = 0x0C, SAI_MAT_KHAU = 0x13, ANH_KHONG_HOP_LE = 0x15,
};

#define SUC_CHUA_TOI_DA 300                  // AS608: 300 mẫu (cỡ kho; sức chứa báo ra = suc_chua)
#define THOI_GIAN_DAT_NGON_NS 1500000000ull  // ngón nằm trên cảm biến 1,5 giây
#define DIEM_KHOP 150                        // "độ tin cậy" trả về khi tìm thấy

typedef struct {
  vx_uart uart;
  vx_pin ngon_pin[2];
  vx_timer hen_gio_nhac;

  // Bộ phân tích gói tin đang nhận
  int buoc;              // vị trí trong gói: 0..8 là phần đầu, 9 là dữ liệu
  uint8_t pid;
  uint16_t do_dai;       // LEN
  uint8_t du_lieu[64];
  int n_du_lieu;
  uint16_t tong;         // tổng kiểm tự tính
  uint16_t tong_nhan;

  // "Cảm biến"
  int ngon_dang_dat;     // 0 = không có ngón, 1 hoặc 2
  int anh;               // ảnh vừa chụp (số ngón), 0 = chưa có
  int bo_dem[2];         // CharBuffer1, CharBuffer2
  uint8_t kho[SUC_CHUA_TOI_DA]; // kho mẫu: kho[id] = số ngón, 0 = trống
  int suc_chua;          // số ô dùng được: ID 0 .. suc_chua-1 (ReadSysPara báo số này)
  uint32_t mat_khau;
} chip_t;

// --- Gửi gói trả lời ------------------------------------------------------------
static void tra_loi(chip_t *s, const uint8_t *dl, int n) {
  uint8_t goi[80];
  uint16_t len = (uint16_t)(n + 2);
  int k = 0;
  goi[k++] = 0xEF; goi[k++] = 0x01;
  goi[k++] = 0xFF; goi[k++] = 0xFF; goi[k++] = 0xFF; goi[k++] = 0xFF;
  goi[k++] = 0x07;                       // PID: gói trả lời
  goi[k++] = len >> 8; goi[k++] = len & 0xFF;
  uint16_t tong = 0x07 + (len >> 8) + (len & 0xFF);
  for (int i = 0; i < n; i++) { goi[k++] = dl[i]; tong += dl[i]; }
  goi[k++] = tong >> 8; goi[k++] = tong & 0xFF;
  vx_uart_write(s->uart, goi, (uint32_t)k);
}

static void tra_ma(chip_t *s, uint8_t ma) { tra_loi(s, &ma, 1); }

// Tìm ngón trong các ô [bat_dau, bat_dau + so_o) — vùng vượt sức chứa thì cắt bớt (AS608 thật có thể
// báo lỗi thay vì cắt; thư viện không bao giờ gửi vùng như thế khi capacity đúng)
static int tim_trong_kho(chip_t *s, int ngon, int bat_dau, int so_o) {
  if (ngon == 0) return -1;
  int het = bat_dau + so_o;
  if (het > s->suc_chua) het = s->suc_chua;
  for (int id = bat_dau; id < het; id++) if (s->kho[id] == ngon) return id;
  return -1;
}

static int dem_mau(chip_t *s) {
  int n = 0;
  for (int id = 0; id < s->suc_chua; id++) if (s->kho[id]) n++;
  return n;
}

static int so_16(const uint8_t *p) { return (p[0] << 8) | p[1]; }

// --- Thực hiện một lệnh (du_lieu[0] là mã lệnh) -----------------------------------
static void xu_ly_lenh(chip_t *s) {
  const uint8_t *d = s->du_lieu;
  int n = s->n_du_lieu;
  uint8_t ra[20];

  switch (d[0]) {
    case LENH_KIEM_MAT_KHAU: {
      uint32_t mk = n >= 5 ? ((uint32_t)d[1] << 24 | d[2] << 16 | d[3] << 8 | d[4]) : 0xFFFFFFFF;
      tra_ma(s, mk == s->mat_khau ? OK : SAI_MAT_KHAU);
      break;
    }
    case LENH_DOC_THAM_SO: {
      // trạng thái, mã hệ thống, sức chứa, mức bảo mật, địa chỉ, độ dài gói, tốc độ baud
      uint8_t ts[17] = {OK, 0x00, 0x00, 0x00, 0x00,
                        (uint8_t)(s->suc_chua >> 8), (uint8_t)(s->suc_chua & 0xFF), 0x00, 0x03,
                        0xFF, 0xFF, 0xFF, 0xFF,
                        0x00, 0x02,          // gói dữ liệu 128 byte
                        0x00, 0x06};         // 6 x 9600 = 57600 baud
      tra_loi(s, ts, 17);
      break;
    }
    case LENH_LAY_ANH:
      if (s->ngon_dang_dat) { s->anh = s->ngon_dang_dat; tra_ma(s, OK); }
      else tra_ma(s, KHONG_CO_NGON);
      break;
    case LENH_TAO_DAC_TRUNG: {
      int o = (n >= 2 && d[1] == 2) ? 1 : 0;
      if (!s->anh) { tra_ma(s, ANH_KHONG_HOP_LE); break; }
      s->bo_dem[o] = s->anh;
      tra_ma(s, OK);
      break;
    }
    case LENH_SO_KHOP:
      if (s->bo_dem[0] && s->bo_dem[0] == s->bo_dem[1]) {
        ra[0] = OK; ra[1] = 0; ra[2] = DIEM_KHOP; tra_loi(s, ra, 3);
      } else {
        ra[0] = KHONG_KHOP; ra[1] = 0; ra[2] = 0; tra_loi(s, ra, 3);
      }
      break;
    case LENH_GHEP_MAU:
      if (s->bo_dem[0] && s->bo_dem[0] == s->bo_dem[1]) tra_ma(s, OK);   // mẫu nằm ở cả 2 bộ đệm
      else tra_ma(s, GHEP_THAT_BAI);
      break;
    case LENH_LUU: {
      int o = (n >= 2 && d[1] == 2) ? 1 : 0;
      int id = n >= 4 ? so_16(&d[2]) : -1;
      if (id < 0 || id >= s->suc_chua) { tra_ma(s, SAI_VI_TRI); break; }
      s->kho[id] = (uint8_t)s->bo_dem[o];
      printf("[as608] luu ngon %d vao ID %d\n", s->bo_dem[o], id);
      tra_ma(s, OK);
      break;
    }
    case LENH_NAP: {
      int o = (n >= 2 && d[1] == 2) ? 1 : 0;
      int id = n >= 4 ? so_16(&d[2]) : -1;
      if (id < 0 || id >= s->suc_chua || !s->kho[id]) { tra_ma(s, LOI_DOC_MAU); break; }
      s->bo_dem[o] = s->kho[id];
      tra_ma(s, OK);
      break;
    }
    case LENH_TIM:
    case LENH_TIM_NHANH: {
      // dữ liệu: mã lệnh, BufferID, StartPage (2 byte), PageNum (2 byte)
      int o = (n >= 2 && d[1] == 2) ? 1 : 0;
      int bat_dau = n >= 4 ? so_16(&d[2]) : 0;
      int so_o = n >= 6 ? so_16(&d[4]) : s->suc_chua;
      int id = tim_trong_kho(s, s->bo_dem[o], bat_dau, so_o);
      if (id < 0) {
        int o_khac = tim_trong_kho(s, s->bo_dem[o], 0, s->suc_chua);
        if (o_khac >= 0)
          printf("[as608] tim ngon %d trong ID %d..%d: KHONG THAY - mau nam o ID %d, ngoai vung tim\n",
                 s->bo_dem[o], bat_dau, bat_dau + so_o - 1, o_khac);
      }
      if (id < 0) { ra[0] = KHONG_TIM_THAY; ra[1] = ra[2] = ra[3] = ra[4] = 0; }
      else { ra[0] = OK; ra[1] = id >> 8; ra[2] = id & 0xFF; ra[3] = 0; ra[4] = DIEM_KHOP; }
      tra_loi(s, ra, 5);
      break;
    }
    case LENH_XOA: {
      int id = n >= 3 ? so_16(&d[1]) : -1;
      int sl = n >= 5 ? so_16(&d[3]) : 1;
      if (id < 0 || id >= s->suc_chua) { tra_ma(s, SAI_VI_TRI); break; }
      for (int i = id; i < id + sl && i < s->suc_chua; i++) s->kho[i] = 0;
      printf("[as608] xoa ID %d (%d mau)\n", id, sl);
      tra_ma(s, OK);
      break;
    }
    case LENH_XOA_HET:
      memset(s->kho, 0, sizeof s->kho);
      printf("[as608] xoa het kho mau\n");
      tra_ma(s, OK);
      break;
    case LENH_DEM_MAU: {
      int c = dem_mau(s);
      ra[0] = OK; ra[1] = c >> 8; ra[2] = c & 0xFF;
      tra_loi(s, ra, 3);
      break;
    }
    case LENH_DEN_AURA:
    case LENH_DEN_BAT:
    case LENH_DEN_TAT:
      tra_ma(s, OK);
      break;
    default:
      printf("[as608] lenh 0x%02X chua gia lap\n", d[0]);
      tra_ma(s, LOI_GOI_TIN);
  }
}

// --- Nhận từng byte, ráp thành gói ----------------------------------------------
static void nhan_byte(void *ud, uint8_t b) {
  chip_t *s = (chip_t *)ud;
  switch (s->buoc) {
    case 0: if (b == 0xEF) s->buoc = 1; return;
    case 1: s->buoc = (b == 0x01) ? 2 : (b == 0xEF ? 1 : 0); return;
    case 2: case 3: case 4: case 5: s->buoc++; return;       // địa chỉ, không kiểm
    case 6: s->pid = b; s->tong = b; s->buoc = 7; return;
    case 7: s->do_dai = (uint16_t)(b << 8); s->tong += b; s->buoc = 8; return;
    case 8:
      s->do_dai |= b; s->tong += b; s->n_du_lieu = 0;
      s->buoc = (s->do_dai < 2 || s->do_dai - 2 > (int)sizeof s->du_lieu) ? 0 : 9;
      return;
    case 9:
      if (s->n_du_lieu < s->do_dai - 2) {
        s->du_lieu[s->n_du_lieu++] = b; s->tong += b;
        return;
      }
      s->tong_nhan = (uint16_t)(b << 8);   // byte cao của tổng kiểm
      s->buoc = 10;
      return;
    case 10:
      s->tong_nhan |= b;
      s->buoc = 0;
      if (s->tong_nhan != s->tong || s->pid != 0x01 || s->n_du_lieu == 0) {
        tra_ma(s, LOI_GOI_TIN);
        return;
      }
      xu_ly_lenh(s);
      return;
  }
}

// --- Đặt / nhấc ngón tay -----------------------------------------------------------
static void nhac_ngon(void *ud) {
  chip_t *s = (chip_t *)ud;
  if (s->ngon_dang_dat) printf("[as608] nhac ngon %d ra\n", s->ngon_dang_dat);
  s->ngon_dang_dat = 0;
}

static void dat_ngon(chip_t *s, int ngon) {
  s->ngon_dang_dat = ngon;
  printf("[as608] dat ngon %d len cam bien\n", ngon);
  vx_timer_stop(s->hen_gio_nhac);
  vx_timer_start(s->hen_gio_nhac, THOI_GIAN_DAT_NGON_NS, false);
}

static void nut_ngon1(void *ud, vx_pin p, int v) { (void)p; (void)v; dat_ngon((chip_t *)ud, 1); }
static void nut_ngon2(void *ud, vx_pin p, int v) { (void)p; (void)v; dat_ngon((chip_t *)ud, 2); }

void chip_setup(void) {
  chip_t *s = (chip_t *)calloc(1, sizeof(chip_t));
  s->mat_khau = 0x00000000;                  // mật khẩu mặc định của AS608

  s->suc_chua = (int)vx_attr_read(vx_attr_register("suc_chua", SUC_CHUA_TOI_DA));
  if (s->suc_chua < 1 || s->suc_chua > SUC_CHUA_TOI_DA) s->suc_chua = SUC_CHUA_TOI_DA;
  int id1 = (int)vx_attr_read(vx_attr_register("ngon1_id", 1));
  int id2 = (int)vx_attr_read(vx_attr_register("ngon2_id", 0));
  if (id1 > 0 && id1 < s->suc_chua) s->kho[id1] = 1;
  if (id2 > 0 && id2 < s->suc_chua) s->kho[id2] = 2;

  vx_pin_register("VCC", VX_INPUT);
  vx_pin_register("GND", VX_INPUT);
  vx_uart_config cfg = {
    .rx = vx_pin_register("RX", VX_INPUT),        // nối TX2 (GPIO17) của ESP32
    .tx = vx_pin_register("TX", VX_OUTPUT_HIGH),  // nối RX2 (GPIO16) của ESP32
    .baud_rate = 57600,
    .on_rx_byte = nhan_byte,
    .user_data = s,
  };
  s->uart = vx_uart_attach(&cfg);

  // Chỉ đọc thụ động; Velxio cần chân này do firmware điều khiển (xem README)
  s->ngon_pin[0] = vx_pin_register("NGON1", VX_INPUT);
  s->ngon_pin[1] = vx_pin_register("NGON2", VX_INPUT);
  vx_pin_watch(s->ngon_pin[0], VX_EDGE_FALLING, nut_ngon1, s);
  vx_pin_watch(s->ngon_pin[1], VX_EDGE_FALLING, nut_ngon2, s);
  s->hen_gio_nhac = vx_timer_create(nhac_ngon, s);

  printf("[as608] san sang. Suc chua %d, %d mau trong kho (ngon 1 -> ID %d, ngon 2 -> ID %d)\n",
         s->suc_chua, dem_mau(s), id1, id2);
}
