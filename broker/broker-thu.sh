#!/usr/bin/env bash
# Broker THỬ (hộp cát) cho các phép thử bảo mật: CÙNG cấu hình với broker thật (mosquitto.conf, acl.mau,
# chứng chỉ server, tham số container của chay-broker.sh) nhưng TÀI KHOẢN và K_goc là đồ bỏ đi, sinh mới mỗi
# lần bật, xóa khi tắt. Dùng khi phép thử phải để lộ mật khẩu (bắt gói cổng 1883) hoặc phải tự ký lệnh trong
# lúc server thật đang giữ quyền ký (luật 10) — không đụng broker thật, bi-mat/ thật hay server đang chạy.
#
# Chạy TRONG WSL (Git Bash: MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash broker-thu.sh bat):
#   bash broker-thu.sh bat          dựng broker thử (nếu đã có thì dựng lại từ đầu, tài khoản mới)
#   bash broker-thu.sh tat          xóa container, volume, thư mục bản sao (gồm mật khẩu thử)
#   bash broker-thu.sh --trang-thai
# Biến môi trường (mặc định trong ngoặc):
#   THU_TEN (khoacua-broker-thu)  THU_IP (10.89.0.72, trong mạng docker khoacua)
#   THU_CONG (127.0.0.1:18885, cổng TLS publish ra WSL; Windows tới qua wslrelay)
#   THU_DIR (/tmp/khoacua-broker-thu: bản sao broker/ + bi-mat/ thử)
#
# Bản sao: $THU_DIR/khoa-cua/broker (script + cấu hình thật, chỉ đổi tên / IP / cổng / volume, thêm listener 1883 thử) và
# $THU_DIR/khoa-cua/bi-mat (chỉ chép ca.crt, server.crt, server.khoa thật; tai-khoan.json, passwd,
# khoa-hmac.txt do tao-tai-khoan.sh sinh MỚI trong bản sao). Chứng chỉ server có SAN IP 10.89.0.10,
# 127.0.0.1, DNS khoacua-broker: client trong mạng docker nối bằng tên khoacua-broker + --add-host
# khoacua-broker:$THU_IP; từ Windows / WSL nối 127.0.0.1:<cổng>.
# Không in mật khẩu.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# Bản chép của tao-tai-khoan.sh / chay-broker.sh đọc BI_MAT="${BI_MAT:-...}": nếu shell còn export BI_MAT (vd sau
# khi chạy kiem-tra-broker.sh với BI_MAT=...) thì broker THỬ sẽ sinh mật khẩu + K_goc mới đè lên thư mục đó — có
# thể là bi-mat THẬT. Bỏ biến ngay từ đầu; lúc gọi bản chép còn truyền BI_MAT tường minh trỏ vào bản sao.
unset BI_MAT

GOC="$(dirname "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)")"
TEN="${THU_TEN:-khoacua-broker-thu}"
IP="${THU_IP:-10.89.0.72}"
CONG="${THU_CONG:-127.0.0.1:18885}"
DIR="${THU_DIR:-/tmp/khoacua-broker-thu}"
VOL1="${TEN}-cauhinh"
VOL2="${TEN}-dulieu"
CHE_DO="${1:-}"

[[ "$TEN" != "khoacua-broker" ]] || { echo "THU_TEN khong duoc trung broker that" >&2; exit 2; }
[[ "$IP" != "10.89.0.10" ]] || { echo "THU_IP khong duoc trung broker that" >&2; exit 2; }
[[ "$DIR" == /tmp/* ]] || { echo "THU_DIR phai nam trong /tmp" >&2; exit 2; }

tat() {
    docker rm -f -v "$TEN" >/dev/null 2>&1 || true
    docker volume rm "$VOL1" "$VOL2" >/dev/null 2>&1 || true
    rm -rf "$DIR"
}

case "$CHE_DO" in
    tat)
        tat
        echo "Da xoa broker thu $TEN, volume, ban sao $DIR"
        ;;
    --trang-thai)
        docker ps -a --filter "name=^${TEN}\$" --format '{{.Names}}  {{.Status}}  {{.Ports}}'
        [[ -d "$DIR" ]] && echo "Ban sao: $DIR" || echo "Khong co ban sao"
        ;;
    bat)
        tat
        umask 077
        B="$DIR/khoa-cua/broker"; M="$DIR/khoa-cua/bi-mat"
        mkdir -p "$B" "$M"
        cp "$GOC"/broker/{chay-broker.sh,tao-tai-khoan.sh,tao-chung-chi.sh,acl.mau,mosquitto.conf} "$B/"
        for f in ca.crt server.crt server.khoa; do cp "$GOC/bi-mat/$f" "$M/"; done
        sed -i -e "s/^TEN=\"khoacua-broker\"/TEN=\"$TEN\"/" \
               -e "s/^IP_BROKER=\"10.89.0.10\"/IP_BROKER=\"$IP\"/" \
               -e "s/^VOL_CAUHINH=.*/VOL_CAUHINH=\"$VOL1\"/" \
               -e "s/^VOL_DULIEU=.*/VOL_DULIEU=\"$VOL2\"/" \
               -e "s/^CONG_TLS=.*/CONG_TLS=\"$CONG\"/" "$B/chay-broker.sh"
        # Broker thật không còn cổng 1883; broker THỬ thêm lại listener 1883 (trên IP thử) chỉ để bat-goi.sh bắt
        # gói đối chứng "trước TLS". Vẫn bắt mật khẩu + ACL như 8883.
        printf '%s\n' "" "# ---- CHI broker thu (broker-thu.sh): 1883 khong TLS de bat-goi.sh bat goi doi chung ----" \
            "listener 1883 $IP" "protocol mqtt" >> "$B/mosquitto.conf"
        # Kiểm bản chép: đủ MỌI biến đã đổi (đổi tên biến trong chay-broker.sh mà sed trượt thì broker thử sẽ gắn
        # nhầm volume / IP / cổng của broker thật) và không còn sót tên thật nào.
        for mau in "^TEN=\"$TEN\"\$" "^IP_BROKER=\"$IP\"\$" "^VOL_CAUHINH=\"$VOL1\"\$" "^VOL_DULIEU=\"$VOL2\"\$" \
                   "^CONG_TLS=\"$CONG\"\$"; do
            grep -q "$mau" "$B/chay-broker.sh" || { echo "LOI: sed ban sao hong (thieu $mau)" >&2; exit 1; }
        done
        if grep -qE '^(TEN="khoacua-broker"|IP_BROKER="10\.89\.0\.10"|VOL_CAUHINH="khoacua-broker-cauhinh"|VOL_DULIEU="khoacua-broker-dulieu"|CONG_TLS="127\.0\.0\.1:8883")$' "$B/chay-broker.sh"; then
            echo "LOI: ban sao chay-broker.sh con tro vao broker that" >&2; exit 1
        fi
        grep -q "^listener 1883 $IP\$" "$B/mosquitto.conf" || { echo "LOI: chua them listener 1883 thu" >&2; exit 1; }
        # Tài khoản + K_goc MỚI, chỉ sống trong bản sao (cùng tên tài khoản, cùng ACL với broker thật).
        # BI_MAT truyền tường minh = bản sao (không bao giờ là bi-mat thật).
        BI_MAT="$M" bash "$B/tao-tai-khoan.sh" 2>&1 | grep -E "^(tai-khoan.json|passwd|khoa-hmac|LOI)" | sed 's/^/  /'
        BI_MAT="$M" VELXIO=khong-co-velxio bash "$B/chay-broker.sh" 2>&1 | grep -E "^(Da |Cau hinh|Broker|LOI)" | sed 's/^/  /'
        # Khác biệt duy nhất so với broker thật: tên, IP, cổng, volume + listener 1883 thử (in ra để đối chiếu)
        echo "  khac broker that: $(diff "$GOC/broker/chay-broker.sh" "$B/chay-broker.sh" | grep -c '^>') dong chay-broker.sh," \
             "$(diff "$GOC/broker/mosquitto.conf" "$B/mosquitto.conf" | grep -c '^>') dong mosquitto.conf; acl.mau giong het: $(cmp -s "$GOC/broker/acl.mau" "$B/acl.mau" && echo co || echo KHONG)"
        echo "Broker thu: $TEN, $IP (mang khoacua), TLS $CONG; ban sao $DIR"
        ;;
    *)
        sed -n '2,22p' "$0"; exit 2 ;;
esac
