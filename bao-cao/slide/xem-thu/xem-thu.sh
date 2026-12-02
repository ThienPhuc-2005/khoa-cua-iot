#!/bin/bash
# Xuất Slide-bao-ve.pptx thành PDF + ảnh JPG từng slide bằng LibreOffice trong Docker (không mở cửa sổ, không mạng).
# Chạy trong WSL:  bash xem-thu.sh            (Git Bash: MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd '<thư mục này>' -- bash xem-thu.sh)
# Kết quả: ../anh-cat/xem-thu/Slide-bao-ve.pdf, slide-01.jpg … (gitignore)
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin # PATH gọn: docker CLI khỏi dò /mnt/c (HANDOFF bẫy 17)

DAY="$(cd "$(dirname "$0")" && pwd)"
ANH="khoacua-lo-soffice:1"
PPTX="$DAY/../../Slide-bao-ve.pptx"
RA="$DAY/../anh-cat/xem-thu"

[ -f "$PPTX" ] || { echo "Chưa có $PPTX — chạy node tao-slide.cjs trước" >&2; exit 1; }
if [ -z "$(docker images -q "$ANH")" ]; then
  echo "Dựng image $ANH (một lần, cần mạng)…"
  docker build -t "$ANH" "$DAY"
fi

mkdir -p "$RA"
rm -f "$RA"/slide-*.jpg "$RA"/Slide-bao-ve.pdf
cp "$PPTX" "$RA/Slide-bao-ve.pptx"
chmod 777 "$RA"
docker run --rm --network none -v "$RA":/lam "$ANH" sh -c '
  soffice --headless --norestore --convert-to pdf --outdir /lam /lam/Slide-bao-ve.pptx >/dev/null 2>&1
  pdftoppm -jpeg -r 110 /lam/Slide-bao-ve.pdf /lam/slide'
rm -f "$RA/Slide-bao-ve.pptx"
echo "Xong: $(ls "$RA"/slide-*.jpg | wc -l) ảnh trong $RA"
