"""Cấu hình MQTT dùng chung cho nghe.py và thiet-bi-gia.py — khớp với firmware Bài 5.

Đổi NHA ở đây thì đổi luôn GOC_TOPIC trong khoa-cua/wokwi/bai-5-mqtt/sketch.ino.
"""
import socket

MAY = "broker.hivemq.com"   # broker công cộng (TCP 1883; web: wss://broker.hivemq.com:8884/mqtt)
CONG = 1883
NHA = "nhom3-a7f2"          # chuỗi riêng của nhóm — tránh trùng người khác trên broker công cộng
CUA = "cua-chinh"


def goc(nha: str = NHA, cua: str = CUA) -> str:
    """Gốc topic của một cửa: khoacua/<nha>/<cua>"""
    return f"khoacua/{nha}/{cua}"


def may_ipv4() -> str:
    """Địa chỉ IPv4 của broker. Máy này phân giải ra IPv6 trước nhưng IPv6 bị từ chối -> mỗi lần nối
    mất ~6,5 s chờ hết hạn rồi mới thử IPv4 (0,3 s). Hỏng DNS thì trả lại tên để paho tự thử."""
    try:
        return socket.getaddrinfo(MAY, CONG, socket.AF_INET, socket.SOCK_STREAM)[0][4][0]
    except OSError:
        return MAY
