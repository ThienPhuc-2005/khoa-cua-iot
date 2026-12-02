#!/bin/bash
# Biên dịch firmware bản nộp cho MẠCH THẬT (không định nghĩa VELXIO) — để chứng minh nhánh mạch thật
# (#ifndef VELXIO: màn ST7735, CPU 80 MHz, watchdog esp_task_wdt_reconfigure) biên dịch được, khi máy chưa có
# Arduino IDE + lõi esp32. Chạy trong WSL:
#   MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\firmware-ban-nop' -- bash bien-dich-mach-that.sh
#
# Dùng chính bộ công cụ có sẵn trong container `velxio`: ESP-IDF 5.5.4 + arduino-esp32 3.3.10 (đúng phiên bản lõi
# mà README dặn cài trong Arduino IDE) dựng theo kiểu "Arduino là component của ESP-IDF", và đúng các bản thư
# viện Arduino mà Velxio đã cài (Adafruit ST7735 1.11.0, GFX 1.12.6, Fingerprint 2.1.4, MFRC522 1.4.12,
# PubSubClient 2.8, ArduinoJson 7.4.3). KHÁC Velxio: không -DVELXIO, sdkconfig theo mạch thật (TWDT khởi tạo sẵn
# 5 s + canh idle lõi 0 như lõi Arduino, Arduino tự chạy setup()/loop() trong loopTask, không tắt watchdog).
# KHÁC Arduino IDE: lõi được dựng lại từ mã nguồn bằng ESP-IDF thay vì dùng thư viện IDF dựng sẵn
# (esp32-arduino-libs) của gói Arduino — sdkconfig ở dưới chỉ gần đúng sdkconfig của gói đó. Bản nạp vào mạch
# thật vẫn biên dịch bằng Arduino IDE (README "Nạp mạch thật").
#
# cau-hinh.h lấy từ cau-hinh.mau.h (KHÔNG có bí mật: mật khẩu / K_cua / CA là chữ giữ chỗ) -> ảnh này chỉ để
# kiểm biên dịch, KHÔNG nạp vào mạch.
# Ra: /tmp/khoacua-mach-that/ trong WSL (log + ảnh + elf + sdkconfig), in tóm tắt ra màn hình.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
DAY="$(cd "$(dirname "$0")" && pwd)"
RA=/tmp/khoacua-mach-that
GOC_C=/tmp/khoacua-mach-that          # thư mục làm việc TRONG container velxio (không phải volume bền)
mkdir -p "$RA"

docker exec velxio rm -rf "$GOC_C"
docker exec velxio mkdir -p "$GOC_C/project/main" "$GOC_C/nguon"
docker cp "$DAY/sketch.ino" velxio:"$GOC_C/nguon/sketch.ino"
docker cp "$DAY/cau-hinh.mau.h" velxio:"$GOC_C/project/main/cau-hinh.h"
docker cp "$DAY/vector-nhung.h" velxio:"$GOC_C/project/main/vector-nhung.h"

docker exec -i velxio bash -s <<'TRONG'
set -euo pipefail
GOC=/tmp/khoacua-mach-that
P=$GOC/project
# Thư viện Arduino: chép từ project Velxio mới nhất có đủ thư viện của firmware (chỉ mã thư viện, không có sketch)
NGUON=""
for d in $(ls -td /var/lib/velxio-build/esp32/v_*/project); do
  if [ -d "$d/user_libs/user_libs_all/Adafruit_ST7735_and_ST7789_Library" ] && [ -d "$d/user_libs/user_libs_all/PubSubClient" ]; then NGUON=$d; break; fi
done
[ -n "$NGUON" ] || { echo "Khong thay project Velxio co du thu vien (chay firmware-ban-nop tren Velxio mot lan truoc)"; exit 2; }
cp -r "$NGUON/user_libs" "$P/"
cp /opt/arduino-esp32-3/tools/partitions/default.csv "$P/partitions.csv"   # bảng phân vùng "Default 4MB" của Arduino

cat > "$P/CMakeLists.txt" <<'EOF'
cmake_minimum_required(VERSION 3.16)
set(EXTRA_COMPONENT_DIRS /opt/arduino-esp32-3 ${CMAKE_CURRENT_SOURCE_DIR}/user_libs)
add_compile_definitions(ARDUINO_ESP32_DEV)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(khoa-cua-mach-that)
EOF

cat > "$P/main/CMakeLists.txt" <<'EOF'
idf_component_register(SRCS "sketch.ino.cpp" INCLUDE_DIRS "." REQUIRES arduino-esp32-3 user_libs_all)
target_compile_options(${COMPONENT_LIB} PRIVATE -Wno-error=unused-variable -Wno-error=unused-but-set-variable
  -Wno-error=format-truncation -Wno-error=format-overflow -Wno-error=maybe-uninitialized)
EOF

# sdkconfig gần với gói Arduino cho "ESP32 Dev Module" (khác Velxio ở các dòng có chú thích MẠCH THẬT)
cat > "$P/sdkconfig.defaults" <<'EOF'
CONFIG_IDF_TARGET="esp32"
# Flash 4 MB. Arduino IDE mặc định QIO 80 MHz; ở đây DIO 40 MHz để chạy được ảnh này trên QEMU (không ảnh
# hưởng mã firmware).
CONFIG_ESPTOOLPY_FLASHMODE_DIO=y
CONFIG_ESPTOOLPY_FLASHFREQ_40M=y
CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y
CONFIG_PARTITION_TABLE_CUSTOM=y
CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="partitions.csv"
CONFIG_FREERTOS_HZ=1000
# MẠCH THẬT: Arduino tự tạo loopTask chạy setup()/loop() (SET_LOOP_TASK_STACK_SIZE có tác dụng)
CONFIG_AUTOSTART_ARDUINO=y
# MẠCH THẬT: TWDT khởi tạo sẵn lúc boot, hạn 5 s, canh tác vụ idle lõi 0 (như lõi Arduino 3.x)
CONFIG_ESP_TASK_WDT_EN=y
CONFIG_ESP_TASK_WDT_INIT=y
CONFIG_ESP_TASK_WDT_TIMEOUT_S=5
CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU0=y
# CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU1 is not set
CONFIG_ESP_INT_WDT=y
CONFIG_COMPILER_OPTIMIZATION_SIZE=y
CONFIG_COMPILER_CXX_EXCEPTIONS=y
CONFIG_ESP_WIFI_ENABLED=y
CONFIG_MBEDTLS_PSK_MODES=y
CONFIG_MBEDTLS_KEY_EXCHANGE_PSK=y
CONFIG_LWIP_IP4_REASSEMBLY=y
CONFIG_ESP_CONSOLE_UART_DEFAULT=y
CONFIG_LOG_DEFAULT_LEVEL_ERROR=y
CONFIG_BOOTLOADER_LOG_LEVEL_WARN=y
# firmware không dùng Bluetooth
CONFIG_BT_ENABLED=n
EOF

# .ino -> .cpp như arduino-cli: thêm Arduino.h + nguyên mẫu hàm (dùng đúng hàm của Velxio). KHÔNG thêm VELXIO.
cd /app
python3 - <<'PY'
from pathlib import Path
from app.services.espidf_compiler import generate_ino_prototypes
nguon = Path('/tmp/khoacua-mach-that/nguon/sketch.ino').read_text(encoding='utf-8')
assert '#define VELXIO' not in nguon
Path('/tmp/khoacua-mach-that/project/main/sketch.ino.cpp').write_text(
    generate_ino_prototypes('#include "Arduino.h"\n' + nguon), encoding='utf-8')
PY

export IDF_PATH=/opt/esp-idf-v5 IDF_TOOLS_PATH=/root/.espressif ARDUINO_ESP32_PATH=/opt/arduino-esp32-3
unset IDF_PYTHON_ENV_PATH
. "$IDF_PATH/export.sh" > "$GOC/export.log" 2>&1
cd "$P"
t0=$(date +%s)
set +e
idf.py -B build build > "$GOC/build.log" 2>&1
MA=$?
set -e
echo "MA_THOAT_IDF=$MA THOI_GIAN_S=$(( $(date +%s) - t0 ))" > "$GOC/ket-qua.txt"
if [ $MA -eq 0 ]; then
  idf.py -B build size > "$GOC/size.log" 2>&1 || true
  ELF=build/khoa-cua-mach-that.elf
  BIN=build/khoa-cua-mach-that.bin
  {
    echo "ANH_APP_BYTE=$(stat -c %s $BIN)"
    echo "ANH_APP_SHA256=$(sha256sum $BIN | cut -d' ' -f1)"
    echo "--- ky hieu chung minh nhanh MACH THAT (nm)"
    xtensa-esp32-elf-nm -C $ELF > /tmp/khoacua-mach-that/nm.txt
    for k in "esp_task_wdt_reconfigure" "esp_task_wdt_init" "Adafruit_ST7735::Adafruit_ST7735(" "Adafruit_ST7735::initR(" "Adafruit_ILI9341::"; do
      if grep -qF "$k" /tmp/khoacua-mach-that/nm.txt; then echo "co    $k"; else echo "KHONG $k"; fi
    done
    echo "(esp_task_wdt_init co mat vi nhanh phong ho ESP_ERR_INVALID_STATE trong batWatchdog goi no)"
    echo "--- chuoi trong anh"
    for s in "doi cau hinh TWDT co san" "tu khoi tao TWDT" "nop-2.3"; do
      if grep -a -q "$s" $BIN; then echo "co    \"$s\""; else echo "KHONG \"$s\""; fi
    done
    echo "--- sdkconfig (cac dong lien quan)"
    grep -E "^CONFIG_(ESP_TASK_WDT_EN|ESP_TASK_WDT_INIT|ESP_TASK_WDT_TIMEOUT_S|ESP_TASK_WDT_CHECK_IDLE_TASK_CPU0|AUTOSTART_ARDUINO|FREERTOS_HZ|ARDUINO_RUNNING_CORE|ARDUINO_LOOP_STACK_SIZE|IDF_TARGET)=" sdkconfig
    echo "--- co -DVELXIO trong lenh bien dich sketch khong?"
    if grep -q "DVELXIO" build/compile_commands.json; then echo "CO (SAI)"; else echo "khong (dung)"; fi
    echo "--- phien ban"
    cat "$IDF_PATH/version.txt" 2>/dev/null || git -C "$IDF_PATH" describe --tags 2>/dev/null || true
    grep -m1 '"version"' /opt/arduino-esp32-3/package.json
  } >> "$GOC/ket-qua.txt"
  # Ảnh flash gộp 4 MB (bootloader + bảng phân vùng + app) để chạy thử trên QEMU
  python -m esptool --chip esp32 merge_bin --fill-flash-size 4MB -o "$GOC/anh-gop-4mb.bin" \
    0x1000 build/bootloader/bootloader.bin 0x8000 build/partition_table/partition-table.bin \
    0x10000 $BIN > "$GOC/merge.log" 2>&1 || echo "merge_bin hong (xem merge.log)" >> "$GOC/ket-qua.txt"
fi
TRONG

docker cp velxio:"$GOC_C/build.log" "$RA/build.log"
docker cp velxio:"$GOC_C/ket-qua.txt" "$RA/ket-qua.txt"
docker cp velxio:"$GOC_C/size.log" "$RA/size.log" 2>/dev/null || true
docker cp velxio:"$GOC_C/anh-gop-4mb.bin" "$RA/anh-gop-4mb.bin" 2>/dev/null || true
docker cp velxio:"$GOC_C/project/sdkconfig" "$RA/sdkconfig" 2>/dev/null || true
cat "$RA/ket-qua.txt"
echo "--- 15 dong cuoi build.log"
tail -15 "$RA/build.log"
