// MẪU của cau-hinh.h — KHÔNG có bí mật, được commit.
// Đừng chép tay: chạy `python tao-cau-hinh.py` để sinh cau-hinh.h thật từ khoa-cua/bi-mat/
// (cau-hinh.h đã .gitignore). sang-velxio.py thấy thiếu cau-hinh.h mà có file mẫu này thì báo lỗi rõ.
#pragma once

#define MQTT_IP        IPAddress(10, 89, 0, 10)
#define MQTT_IP_CHU    "10.89.0.10"
#define MQTT_CONG_TLS  8883
#define MQTT_CONG_MK   1883

#define MQTT_NHA       "nhom3-a7f2"
#define MQTT_TEN       "cua-chinh"
#define MQTT_MAT_KHAU  "<mat khau cua-chinh trong khoa-cua/bi-mat/tai-khoan.json>"

static const char CA_CERT[] = R"PEM(
-----BEGIN CERTIFICATE-----
<noi dung khoa-cua/bi-mat/ca.crt>
-----END CERTIFICATE-----
)PEM";
