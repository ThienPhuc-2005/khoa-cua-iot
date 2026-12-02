#!/usr/bin/env bash
set -euo pipefail

export HOME=/var/lib/velxio/home
export DATA_DIR=/var/lib/velxio/data
export IDF_PATH=/opt/esp-idf
export IDF_TOOLS_PATH=/opt/velxio/espressif
export ARDUINO_ESP32_PATH=/opt/arduino-esp32
export WASI_SDK=/opt/wasi-sdk
export QEMU_ESP32_LIB=/opt/velxio/lib/libqemu-xtensa.so
export VELXIO_BUILD_ROOT=/var/lib/velxio/build
export CCACHE_DIR=/var/lib/velxio/ccache
export CCACHE_BASEDIR=/var/lib/velxio/build
export CCACHE_COMPRESS=1
export CCACHE_COMPRESSLEVEL=6
export CCACHE_MAXSIZE=5G
export CCACHE_NOHASHDIR=1
export IDF_CCACHE_ENABLE=1
export VELXIO_NINJA_JOBS=2
export VELXIO_NINJA_LOAD_LIMIT=2.0
export LANG=C.UTF-8

mkdir -p "$DATA_DIR" "$HOME/Arduino/libraries" "$VELXIO_BUILD_ROOT" "$CCACHE_DIR"

KHOA_PHIEN_TEP="$DATA_DIR/.khoa_phien_velxio"
if [ ! -s "$KHOA_PHIEN_TEP" ]; then
  head -c 48 /dev/urandom | base64 | tr -d '\n' > "$KHOA_PHIEN_TEP"
  chmod 600 "$KHOA_PHIEN_TEP"
fi
eval "export SECRET_""KEY=\"\$(cat \"$KHOA_PHIEN_TEP\")\""

if [ -f /opt/esp-idf/export.sh ]; then
  # shellcheck disable=SC1091
  . /opt/esp-idf/export.sh >/dev/null 2>&1 || true
fi

XTENSA_BIN="$(echo /opt/velxio/espressif/tools/xtensa-esp-elf/*/xtensa-esp-elf/bin)"
ULP_BIN="$(echo /opt/velxio/espressif/tools/esp32ulp-elf/*/esp32ulp-elf/bin)"
MKSPIFFS_BIN="$(echo /opt/velxio/espressif/tools/mkspiffs/*/mkspiffs)"
export PATH="/opt/velxio/espressif/python_env/idf5.5_py3.12_env/bin:${XTENSA_BIN}:${ULP_BIN}:${MKSPIFFS_BIN}:/opt/esp-idf/tools:/opt/velxio/venv/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

cd /opt/velxio
exec /opt/velxio/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001
