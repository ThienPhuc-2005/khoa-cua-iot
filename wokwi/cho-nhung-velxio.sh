#!/usr/bin/env bash
# Cho phép app khóa cửa (http://localhost:5320) NHÚNG Velxio tự host (http://localhost:3080) vào iframe.
#
# Velxio gốc gửi "X-Frame-Options: SAMEORIGIN" -> trình duyệt chặn mọi trang khác cổng nhúng nó.
# Script sửa /etc/nginx/conf.d/default.conf TRONG container velxio:
#   - gỡ add_header X-Frame-Options ở mọi cấp (server và mọi location);
#   - thêm Content-Security-Policy "frame-ancestors 'self' http://localhost:5320 http://127.0.0.1:5320" always
#     ở cấp server, và ở cả những location có add_header riêng (nginx: location đã có add_header thì KHÔNG
#     thừa kế add_header của server);
#   - thêm Cache-Control: no-cache cho riêng HTML (map theo Content-Type), để trình duyệt không giữ trang
#     cũ còn mang X-Frame-Options; js/css có băm trong tên vẫn cache 1 năm như gốc.
# Lần đầu sao lưu conf gốc vào /etc/nginx/default.conf.goc-khoacua (ngoài conf.d nên nginx không nạp).
# Mỗi lần chạy đều dựng lại từ bản gốc -> chạy lại bao nhiêu lần cũng ra cùng một file; không đổi gì thì
# không reload. Có đổi: "nginx -t" trước, lỗi thì trả lại conf cũ; chỉ "nginx -s reload" khi nginx master
# đang chạy (chưa chạy thì lần khởi động tới tự dùng conf mới).
# Sửa nằm trong container: stop/start vẫn giữ, tạo lại container (cập nhật Velxio) thì mất -> chạy lại.
# Khoa-Cua.exe tự gọi script này mỗi lần bật (qua launcher/bat-nen.sh).
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/wokwi/cho-nhung-velxio.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\wokwi' -- bash cho-nhung-velxio.sh
#
# Tham số:
#   (không có)   cho phép nhúng (như trên)
#   --bo         hoàn tác: trả conf gốc, Velxio lại gửi X-Frame-Options như cũ
#   --kiem       chỉ kiểm header của / và /editor/, không sửa gì
#   --cho GIAY   chờ /health tối đa bao lâu (mặc định 240; lần đầu sau khi bật máy Velxio mất 1-2 phút)
# Biến môi trường: CONTAINER (mặc định velxio), CONG_VELXIO (cổng Velxio publish ra WSL, mặc định 3080),
#   NHUNG_THEM: thêm nguồn được nhúng khi thử app ở cổng khác, cách nhau bằng dấu cách, vd
#   NHUNG_THEM="http://localhost:5332". Launcher không đặt biến này -> lần bật sau tự về chỉ 5320.
# Mã thoát: 0 = đúng như mong muốn, 1 = lỗi / Velxio chưa sẵn sàng / header chưa đúng, 2 = sai tham số.
set -euo pipefail
# WSL nối ~50 thư mục /mnt/c vào PATH, docker CLI dò PATH nên mỗi lệnh chậm 1-4 s -> dùng PATH gọn.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

CONTAINER="${CONTAINER:-velxio}"
CONG="${CONG_VELXIO:-3080}"
GOC_URL="http://127.0.0.1:$CONG"
CHO_GIAY=240
CHE_DO=nhung
CSP="frame-ancestors 'self' http://localhost:5320 http://127.0.0.1:5320"
for nguon in ${NHUNG_THEM:-}; do
    [[ "$nguon" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || { echo "NHUNG_THEM sai: '$nguon' (vd http://localhost:5332)" >&2; exit 2; }
    CSP+=" $nguon"
done

while (($#)); do
    case "$1" in
        --bo)   CHE_DO=bo ;;
        --kiem) CHE_DO=kiem ;;
        --cho)
            [[ "${2:-}" =~ ^[0-9]+$ ]] || { echo "--cho can so giay" >&2; exit 2; }
            CHO_GIAY="$2"; shift ;;
        -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
        *) echo "Tham so khong hieu: $1 (xem --help)" >&2; exit 2 ;;
    esac
    shift
done

command -v docker >/dev/null || { echo "Thieu docker. Script nay chay trong WSL." >&2; exit 1; }
command -v curl >/dev/null || { echo "Thieu curl trong WSL: sudo apt install curl" >&2; exit 1; }

# Docker bật theo systemd khi WSL khởi động; ngay sau đó có thể chưa sẵn sàng vài giây.
for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
if ! docker info >/dev/null 2>&1; then
    echo "Docker daemon chua chay. Thu: sudo service docker start" >&2; exit 1
fi
if [[ "$(docker container inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" != "true" ]]; then
    echo "Container $CONTAINER khong chay. Bat truoc: docker start $CONTAINER" >&2; exit 1
fi

# ---------- 1. Chờ Velxio trả lời /health (chỉ nhận GET; HEAD trả 405) ----------
song=0
bat_dau=$SECONDS
lan_bao=0
while (( SECONDS - bat_dau < CHO_GIAY )); do
    ma="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$GOC_URL/health" || true)"
    if [[ "$ma" == "200" ]]; then song=1; break; fi
    if (( SECONDS - bat_dau >= lan_bao + 15 )); then
        lan_bao=$(( SECONDS - bat_dau ))
        echo "Cho Velxio khoi dong... ${lan_bao} s (/health: ${ma:-khong tra loi})"
    fi
    sleep 1
done
if (( song )); then
    echo "Velxio san sang ($GOC_URL/health, $(( SECONDS - bat_dau )) s)"
else
    echo "CANH BAO: Velxio chua tra loi /health sau ${CHO_GIAY} s" >&2
fi

# ---------- 2. Sửa conf trong container (Python có sẵn trong image Velxio) ----------
ma_sua=0
if [[ "$CHE_DO" != "kiem" ]]; then
    docker exec -i -e CHE_DO="$CHE_DO" -e CSP="$CSP" "$CONTAINER" python3 - <<'PY' || ma_sua=$?
import os, re, shutil, subprocess, sys

CONF = "/etc/nginx/conf.d/default.conf"
GOC = "/etc/nginx/default.conf.goc-khoacua"      # ngoài conf.d -> nginx không nạp nhầm
TRUOC = "/tmp/khoacua-default.conf.truoc"        # bản ngay trước lần ghi này, để trả lại khi nginx -t lỗi
DAU = "# khoacua-nhung"                          # đánh dấu mọi dòng script thêm vào
CSP = os.environ["CSP"]
CHE_DO = os.environ["CHE_DO"]


def bo_chu_thich(dong):
    """Phần trước dấu # (ngoài nháy) của một dòng conf."""
    nhay = None
    for i, c in enumerate(dong):
        if nhay:
            if c == nhay:
                nhay = None
        elif c in "'\"":
            nhay = c
        elif c == "#":
            return dong[:i]
    return dong


def bien_doi(goc):
    dong = [d for d in goc.splitlines(keepends=True)
            if not re.match(r"\s*add_header\s+X-Frame-Options\b", d, re.I)]
    chen = []        # (chỉ số dòng, [dòng chèn]) — chèn SAU dòng đó
    ngan = []        # khối đang mở: [loại, chỉ số dòng mở, độ thụt con, chỉ số add_header cuối]
    dong_server = None
    for i, d in enumerate(dong):
        than = bo_chu_thich(d).strip()
        if not than:
            continue
        if ngan and ngan[-1][2] is None and not than.startswith("}"):
            ngan[-1][2] = d[: len(d) - len(d.lstrip())]
        if re.match(r"add_header\s", than) and ngan:
            ngan[-1][3] = i
        if than.endswith("{"):
            loai = than.split()[0]
            ngan.append([loai, i, None, None])
            if loai == "server" and dong_server is None:
                dong_server = i
        elif than.startswith("}") and ngan:
            loai, mo, thut, cuoi = ngan.pop()
            thut = thut if thut is not None else "    "
            if loai == "server":
                chen.append((cuoi if cuoi is not None else mo, [
                    thut + 'add_header Content-Security-Policy "' + CSP + '" always;  ' + DAU + "\n",
                    thut + "add_header Cache-Control $khoacua_cache_html;  " + DAU + "\n",
                ]))
            elif loai == "location" and cuoi is not None:
                # location có add_header riêng thì không thừa kế của server -> thêm CSP vào đây nữa
                chen.append((cuoi, [
                    thut + 'add_header Content-Security-Policy "' + CSP + '" always;  ' + DAU + "\n",
                ]))
    if dong_server is None:
        raise SystemExit("LOI: khong thay khoi server trong " + CONF)
    for i, them in sorted(chen, key=lambda x: x[0], reverse=True):
        dong[i + 1:i + 1] = them
    # map phải ở cấp http (conf.d/*.conf được include trong http) -> đặt ngay trước khối server
    dong[dong_server:dong_server] = [
        "# HTML khong cache: trinh duyet luon lay header moi (frame-ancestors).  " + DAU + "\n",
        "map $sent_http_content_type $khoacua_cache_html {  " + DAU + "\n",
        '    ~^text/html "no-cache";  ' + DAU + "\n",
        '    default     "";  ' + DAU + "\n",
        "}  " + DAU + "\n",
        "\n",
    ]
    return "".join(dong)


hien = open(CONF, encoding="utf-8").read()
if not os.path.exists(GOC):
    if DAU in hien:
        sys.exit("LOI: conf da bi sua (co dau '" + DAU + "') nhung mat ban goc " + GOC
                 + ". Tao lai container Velxio de lay conf goc.")
    if CHE_DO == "bo":
        print("Chua tung sua conf (khong co ban goc) -> khong co gi de hoan tac")
        sys.exit(0)
    shutil.copy2(CONF, GOC)
    print("Da sao luu conf goc -> " + GOC)
goc = open(GOC, encoding="utf-8").read()
moi = goc if CHE_DO == "bo" else bien_doi(goc)
if moi == hien:
    print("conf nginx da dung (" + ("ban goc" if CHE_DO == "bo" else "cho phep nhung") + "), khong doi gi")
    sys.exit(0)

shutil.copy2(CONF, TRUOC)
with open(CONF, "w", encoding="utf-8") as f:
    f.write(moi)
kiem = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
if kiem.returncode != 0:
    shutil.copy2(TRUOC, CONF)
    sys.exit("LOI: nginx -t khong qua, da tra lai conf cu:\n" + kiem.stderr)
print("Da ghi conf " + ("goc" if CHE_DO == "bo" else "cho phep nhung") + ", nginx -t qua")
# pgrep chạy thẳng (không qua sh -c) nên mẫu không tự khớp chính lệnh này
if subprocess.run(["pgrep", "-f", "nginx: master"], stdout=subprocess.DEVNULL).returncode == 0:
    nap = subprocess.run(["nginx", "-s", "reload"], capture_output=True, text=True)
    if nap.returncode != 0:
        sys.exit("LOI: nginx -s reload: " + nap.stderr)
    print("Da nap lai nginx (reload)")
else:
    print("nginx chua chay -> khong reload; lan khoi dong toi tu dung conf moi")
PY
fi

# ---------- 3. Kiểm bằng curl -I ----------
(( song )) || exit 1
(( ma_sua == 0 )) || exit 1

kiem_mot() {   # $1 = đường dẫn; in một dòng kết quả; trả 0 nếu đúng như CHE_DO mong muốn
    local dau h csp xfo cc
    dau="$(curl -sI --max-time 5 "$GOC_URL$1" | tr -d '\r')"
    h="$(head -n1 <<<"$dau")"
    csp="khong"; xfo="khong"; cc="khong"
    grep -qixF "content-security-policy: $CSP" <<<"$dau" && csp="co"
    grep -qi '^x-frame-options:' <<<"$dau" && xfo="co"
    grep -qi '^cache-control: no-cache' <<<"$dau" && cc="co"
    printf '  %-9s %s | CSP frame-ancestors: %s | X-Frame-Options: %s | Cache-Control no-cache: %s\n' \
        "$1" "${h:-khong tra loi}" "$csp" "$xfo" "$cc"
    [[ "$h" == *" 200"* ]] || return 1
    if [[ "$CHE_DO" == "bo" ]]; then
        [[ "$csp" == "khong" && "$xfo" == "co" ]]
    else
        [[ "$csp" == "co" && "$xfo" == "khong" && "$cc" == "co" ]]
    fi
}

kiem_ca_hai() { local a=0 b=0; kiem_mot / || a=1; kiem_mot /editor/ || b=1; (( a == 0 && b == 0 )); }

# Sau reload, worker cũ có thể còn nhận vài kết nối -> thử lại tối đa ~5 s (--kiem: thử một lần).
so_lan=6; [[ "$CHE_DO" == "kiem" ]] && so_lan=1
for (( lan = 1; lan <= so_lan; lan++ )); do
    ket_qua="$(kiem_ca_hai 2>&1)" && dat=1 || dat=0
    (( dat )) && break
    (( lan < so_lan )) && sleep 1
done
echo "Header cua Velxio ($GOC_URL):"
echo "$ket_qua"
if (( dat )); then
    case "$CHE_DO" in
        bo)   echo "OK: Velxio da ve nhu goc (X-Frame-Options SAMEORIGIN, khong nhung duoc)" ;;
        *)    echo "OK: app o cong 5320 nhung duoc Velxio" ;;
    esac
    exit 0
fi
case "$CHE_DO" in
    kiem) echo "Chua cho phep nhung (chay script khong tham so de sua)" ;;
    *)    echo "LOI: header chua dung nhu mong muon" >&2 ;;
esac
exit 1
