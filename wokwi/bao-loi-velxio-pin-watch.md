<!--
BẢN NHÁP issue gửi Velxio (https://github.com/davidmonterocrespo24/velxio/issues/new) — CHƯA ĐĂNG.
Soạn 2026-10-02. Đã kiểm chứng trên container `velxio` (image master, commit 3e45cad):
chip tối giản biên dịch được qua /api/compile-chip/, và tái hiện được lỗi qua WebSocket
(5 lần đổi mức nút: firmware thấy cả 5, chip không thấy lần nào).
Chưa có issue/PR trùng (đã tìm: custom chip, pin_watch, vx_pin_watch, on_level, pushbutton,
button, set_pin, inject, notify_pin_change) — 2026-10-02.
Khi đăng: copy từ dòng "Title:" trở xuống, bỏ khối chú thích này.
-->

**Title:** ESP32: custom chip `vx_pin_watch` / `vx_pin_read` never see levels injected by a pushbutton (`set_pin` → `PadModel.inject()` notifies nobody)

## Summary

On an ESP32 board, a custom chip input pin that shares a net with a board GPIO only hears
edges that the **firmware** drives. When a pushbutton (or anything else in the tab that uses
`esp32_gpio_in`) changes the level of that GPIO, the firmware's `digitalRead()` sees the new
level, but the chip does not:

- the chip's `vx_pin_watch` callback never fires, and
- `vx_pin_read()` keeps returning the stale level.

So a custom chip cannot be driven by a button on the canvas (e.g. a "present card" button on an
RFID reader model, a "finger on sensor" button on a fingerprint sensor model).

## Environment

- Velxio self-hosted, Docker image `ghcr.io/davidmonterocrespo24/velxio:master`
  (digest `sha256:716b273338c98304297fd8443058a1555354abab4e36510ddc7c780b3b378667`,
  created 2026-09-30 14:47 UTC by the "Publish Docker Image" run for master
  [`3e45cad`](https://github.com/davidmonterocrespo24/velxio/commit/3e45cada3f362ce61fe2c8515f7fee0f7acf4113)).
  `esp32_worker.py`, `pad_model.py` and `wasm_chip_runtime.py` in the container are
  byte-identical to that commit (which is also current `master` HEAD).
- Host: Windows 11, Docker Engine inside WSL2 Ubuntu, browser at `http://localhost:3080`.
- Board: `board-velxio-esp32` (ESP32 DevKit, Arduino core `esp32:esp32:esp32`).

## Minimal reproduction

A chip with one input pin `IN` that logs every edge `vx_pin_watch` reports, a pushbutton
between GPIO 33 and GND, and the chip's `IN` on GPIO 33.

`watcher.chip.c`

```c
// Minimal chip: watches one input pin and logs every edge it is told about.
#include "velxio-chip.h"
#include <stdio.h>

static vx_pin in_pin;

static void on_edge(void *ud, vx_pin pin, int value) {
  (void)ud; (void)pin;
  printf("[watcher] edge on IN -> %d\n", value);
}

void chip_setup(void) {
  in_pin = vx_pin_register("IN", VX_INPUT);
  vx_pin_watch(in_pin, VX_EDGE_BOTH, on_edge, NULL);
  printf("[watcher] ready, IN reads %d\n", vx_pin_read(in_pin));
}
```

`watcher.chip.json`

```json
{
  "schema": "velxio-chip/v1",
  "name": "Pin watcher",
  "description": "Logs every edge vx_pin_watch reports on IN.",
  "pins": ["IN", "GND"]
}
```

`diagram.json`

```json
{
  "version": 1,
  "author": "pin_watch repro",
  "editor": "wokwi",
  "parts": [
    {
      "type": "board-velxio-esp32",
      "id": "esp32",
      "top": 0,
      "left": 0,
      "attrs": {}
    },
    {
      "type": "chip-watcher",
      "id": "chip1",
      "top": 60,
      "left": 260,
      "attrs": {}
    },
    {
      "type": "wokwi-pushbutton",
      "id": "btn1",
      "top": 200,
      "left": 260,
      "attrs": { "color": "green" }
    }
  ],
  "connections": [
    ["chip1:IN", "esp32:33", "blue", []],
    ["chip1:GND", "esp32:GND", "black", []],
    ["btn1:1.r", "esp32:33", "blue", []],
    ["btn1:2.r", "esp32:GND", "black", []]
  ]
}
```

`sketch.ino` (an empty sketch shows the same thing; the print only proves the firmware sees the button)

```cpp
void setup() {
  Serial.begin(115200);
  pinMode(33, INPUT_PULLUP);
}

int last = -1;
void loop() {
  int v = digitalRead(33);
  if (v != last) { Serial.printf("firmware reads GPIO33 = %d\n", v); last = v; }
  delay(10);
}
```

Steps: put the four files in a zip, **File → Import**, **Run**, press and release the button a
few times, watch the Serial monitor and the chip log (browser console / `docker logs velxio`).

The chip compiles cleanly through `POST /api/compile-chip/` (`success: true`, 19 046 bytes of wasm).

### Expected

Every press logs `[watcher] edge on IN -> 0`, every release `[watcher] edge on IN -> 1`, and
`vx_pin_read(IN)` follows the button — the same as when the firmware drives the pin.

### Actual

The firmware sees every press/release, the chip sees none of them. Headless run of the same
setup over the simulation WebSocket (`start_esp32` with the chip as a `custom-chip` sensor on
GPIO 33, then the `esp32_gpio_in` messages the tab sends for a button, `Esp32Bridge.sendPinEvent`),
with a variant of the chip that also polls `vx_pin_read(IN)` every 500 ms and logs changes:

```
  0.29s chip_log  [watcher] ready
  0.79s chip_log  [watcher] vx_pin_read(IN) = 0
 12.04s >> esp32_gpio_in {pin: 33, state: 1}   SERIAL firmware reads GPIO33 = 1
 13.55s >> esp32_gpio_in {pin: 33, state: 0}   SERIAL firmware reads GPIO33 = 0
 15.05s >> esp32_gpio_in {pin: 33, state: 1}   SERIAL firmware reads GPIO33 = 1
 16.56s >> esp32_gpio_in {pin: 33, state: 0}   SERIAL firmware reads GPIO33 = 0
 18.07s >> esp32_gpio_in {pin: 33, state: 1}   SERIAL firmware reads GPIO33 = 1
        (no chip_log at all: no edge, vx_pin_read still 0)
--- control: the firmware itself drives GPIO 33 as an output, LOW then HIGH ---
 19.61s gpio_change {pin: 33, state: 0}        (no edge logged: the chip still believes IN = 0)
 19.81s gpio_change {pin: 33, state: 1}
 19.81s chip_log  [watcher] edge on IN -> 1
 20.26s chip_log  [watcher] vx_pin_read(IN) = 1
```

The control shows the watch itself works, but only for firmware-driven edges; the missed falling
edge in the control also shows the chip's idea of the pin level was never updated by the injections.

## Suspected cause

The only paths that reach `WasmChipRuntime.notify_pin_change()` (which fires the watches and
updates the level `vx_pin_read` returns) and the worker's `_pin_state` (what `_chip_pin_reader`
answers) are:

1. `_on_pin_change`, the QEMU output callback — only for a pad the **guest** drives:
   [esp32_worker.py#L1667-L1697](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/esp32_worker.py#L1667-L1697)
   (`PadModel.guest_level` documents "QEMU reports it only for a pad that is an output",
   [pad_model.py#L134-L139](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/pad_model.py#L134-L139)).
2. `_pad_level_moved`, the `PadModel` `on_level` callback —
   [esp32_worker.py#L1227-L1241](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/esp32_worker.py#L1227-L1241),
   but `PadModel` calls it only from `_resolve()`, i.e. when a **module pull** moves a managed pad
   ([pad_model.py#L217-L226](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/pad_model.py#L217-L226)).

The `set_pin` command (what `esp32_gpio_in` becomes) writes the level into QEMU and records it in
the pad model, and stops there:
[esp32_worker.py#L3272-L3295](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/esp32_worker.py#L3272-L3295)

```python
lib.qemu_picsimlab_set_pin(int(cmd['pin']) + 1, int(cmd['value']))
# A strong drive: it beats a module pull until the guest
# takes the pad as an output.
_pads.inject(int(cmd['pin']), int(cmd['value']))
```

and `PadModel.inject()` only does bookkeeping — no `on_level`, no `_pin_state`, no watcher fan-out:
[pad_model.py#L154-L158](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/pad_model.py#L154-L158)

```python
def inject(self, pin: int, level: int) -> None:
    """The tab put a level on the pad; the caller wrote it."""
    v = level & 1
    self._inject[pin] = v
    self._pad[pin] = v
```

QEMU's pin injection does not raise the output callback for an input pad, so the injected level
never reaches `notify_pin_change`
([wasm_chip_runtime.py#L2003-L2023](https://github.com/davidmonterocrespo24/velxio/blob/3e45cada3f362ce61fe2c8515f7fee0f7acf4113/backend/app/services/wasm_chip_runtime.py#L2003-L2023)).
The frontend already notes the same gap for the oscilloscope ("an `esp32_gpio_in` injection moves
the guest's GPIO_IN register and comes back as nothing", `useSimulatorStore.ts`, `reportExternalLevel`),
and the backend-runtime wiki lists `vx_pin_watch` as "firmware-driven", so this may be a known
limitation — but nothing on the chip side compensates for it.

## Suggested fix

In the `set_pin` handler, after the injection, tell the pad's readers about the new level —
`_pad_level_moved` already does exactly that (dedups on `_pin_state`, fires chip watches,
recomputes GPIO chip selects) and runs under the same IO-thread lock:

```python
if int(cmd['pin']) not in _keypad_by_gpio:
    gpio, level = int(cmd['pin']), int(cmd['value']) & 1
    if _lock_iothread:
        _lock_iothread(b'esp32_worker.py:set_pin', 0)
    try:
        lib.qemu_picsimlab_set_pin(gpio + 1, level)
        _pads.inject(gpio, level)
        # An injected level is a level on the pad too: show it to what reads
        # pads in this worker (chip vx_pin_read / vx_pin_watch, GPIO selects).
        _pad_level_moved(gpio, level)
    finally:
        if _unlock_iothread:
            _unlock_iothread()
```

(Alternative: have `PadModel.inject()` call `self._on_level(pin, v)` when the level changes, but
`on_level` is documented as "after the model itself moved a pad", so the worker-side call seems
cleaner.) Since the chip callback may call `vx_pin_write`, it is safe here for the same reason
the `chip_net` branch is: the lock is held.

I have not run the backend unit tests with this change; happy to test a patch.

## Workaround we use

Route the button through the firmware: the button goes to one GPIO (`INPUT_PULLUP`), the chip's
pin to another GPIO configured as `OUTPUT`, and a small FreeRTOS task copies the level every
10 ms, so the chip sees a firmware-driven edge:

```cpp
pinMode(33, INPUT_PULLUP);
pinMode(14, OUTPUT);   // chip pin is wired to GPIO 14
xTaskCreate([](void *) { for (;;) { digitalWrite(14, digitalRead(33)); vTaskDelay(10); } },
            "copyButton", 2048, NULL, 1, NULL);
```

It works, but it costs a GPIO per button and puts simulator-only code into the sketch.
