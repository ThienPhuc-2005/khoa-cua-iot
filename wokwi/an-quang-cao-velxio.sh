#!/usr/bin/env bash
# Ẩn logo Velxio + các hộp giới thiệu/quảng cáo (hộp "Star on GitHub", hộp tin tức "What's new")
# trên bản Velxio TỰ HOST (container Docker "velxio" trong WSL). Chỉ sửa bản trên máy mình.
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/wokwi/an-quang-cao-velxio.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu -- bash /mnt/c/dev/iot-hoc/khoa-cua/wokwi/an-quang-cao-velxio.sh
# Hoàn tác:              thêm tham số  --bo
#
# Cập nhật / tạo lại container Velxio là mất -> chạy lại script. Rồi tải lại trang (Ctrl+F5).
set -euo pipefail
CONTAINER="${CONTAINER:-velxio}"
CHE_DO="${1:-an}"

docker exec -i -e CHE_DO="$CHE_DO" "$CONTAINER" python3 - <<'PY'
import glob, os, re
# Velxio dựng sẵn một trang cho mỗi đường dẫn (/editor/index.html, ...) -> sửa mọi file .html
TRANG = glob.glob("/usr/share/nginx/html/**/*.html", recursive=True)
DAU, CUOI = "<!-- an-quang-cao:dau -->", "<!-- an-quang-cao:cuoi -->"
DOAN = DAU + (
    "<style>"
    ".header-brand,"                                   # logo + chữ Velxio góc trên trái
    ".gh-star-banner,"                                 # hộp "Enjoying Velxio? Star on GitHub"
    ".velxio-news-overlay,.velxio-news-modal"          # hộp tin tức / giới thiệu "What's new"
    "{display:none!important}"
    "</style>"
    "<script>try{localStorage.setItem('velxio_star_prompted_v2','1')}catch(e){}</script>"
) + CUOI

bo = os.environ.get("CHE_DO") == "--bo"
for tep in TRANG:
    html = open(tep, encoding="utf-8").read()
    html = re.sub(re.escape(DAU) + ".*?" + re.escape(CUOI), "", html, flags=re.S)   # gỡ bản cũ (nếu có)
    if not bo:
        html = html.replace("</head>", DOAN + "</head>", 1)
    open(tep, "w", encoding="utf-8").write(html)
print(("Da bo phan an, Velxio ve nhu goc" if bo else "Da an logo + hop gioi thieu Velxio") + f" ({len(TRANG)} trang)")
PY
