// MẪU của cau-hinh.h — KHÔNG có bí mật, được commit.
// Đừng chép tay: chạy `python tao-cau-hinh.py` để sinh cau-hinh.h thật từ khoa-cua/bi-mat/
// (cau-hinh.h đã .gitignore). sang-velxio.py / chay-velxio.py thấy thiếu cau-hinh.h mà có file mẫu này thì báo lỗi.
#pragma once
#define CAU_HINH_BAN_NOP 2

#define MQTT_IP        IPAddress(10, 89, 0, 10)   // mạch thật: IP LAN của máy chạy broker (tao-cau-hinh.py --may)
#define MQTT_IP_CHU    "10.89.0.10"
#define MQTT_CONG_TLS  8883

#define MQTT_NHA       "nhom3-a7f2"
#define MQTT_TEN       "cua-chinh"
#define MQTT_MAT_KHAU  "<mat khau cua-chinh trong khoa-cua/bi-mat/tai-khoan.json>"

#define THE_MASTER_CAU_HINH {0xA1, 0xB2, 0xC3, 0xD4}

// K_cua = HMAC-SHA256(K_goc, "cua|<nha>|<cua>") — tao-cau-hinh.py tính từ bi-mat/khoa-hmac.txt.
// KHÔNG BAO GIỜ đặt K_goc vào firmware.
static const uint8_t K_CUA[32] = {0};

static const char CA_CERT[] = R"PEM(
-----BEGIN CERTIFICATE-----
<noi dung khoa-cua/bi-mat/ca.crt>
-----END CERTIFICATE-----
)PEM";
