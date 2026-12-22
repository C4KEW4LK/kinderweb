#!/usr/bin/env bash
# Build the web flasher site in flasher-site/: the firmware in its four parts, the flasher page
# (esptool-js) and zips of the SD card files. Run after `pio run`.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/flasher-site"
BUILD="$ROOT/firmware/.pio/build/t-dongle-s3"
BOOT_APP0="$HOME/.platformio/packages/framework-arduinoespressif32/tools/partitions/boot_app0.bin"

mkdir -p "$OUT"
rm -f "$OUT/kinderweb-firmware.bin" "$OUT/manifest.json"   # from the old ESP Web Tools page
# The page writes these at 0x0, 0x8000, 0xe000 and 0x10000, leaving the settings area (NVS) alone.
# Written exactly as built. The page passes flash mode/frequency/size as "keep": the bootloader is
# protected by a SHA-256 the chip checks, and esptool-js 0.7.1, asked to change those settings,
# recomputes that hash over the wrong bytes, so the chip refuses to start at all. (Python esptool
# won't change the mode on such an image either; the old merged image kept it as built too.)
cp "$BUILD/bootloader.bin" "$OUT/bootloader.bin"
cp "$BUILD/partitions.bin" "$OUT/partitions.bin"
cp "$BOOT_APP0" "$OUT/boot_app0.bin"

cp "$BUILD/firmware.bin" "$OUT/kinderweb-update.bin"   # app only, for the caregiver page's Wi-Fi update

VERSION="$(date -r "$BUILD/firmware.bin" '+%Y-%m-%d %H:%M')"

# Two zips: the pages (a few dozen files, quick to copy) and the encyclopedia (thousands of small
# files, slow to copy over USB, and only changes when the wiki is re-imported).
rm -f "$OUT/sd-card-files.zip" "$OUT/sd-pages.zip" "$OUT/sd-encyclopedia.zip"
(cd "$ROOT/sd" && zip -qr -0 "$OUT/sd-pages.zip" www licenses -x 'www/wiki/*')   # stored: unpacking needs no inflater memory
(cd "$ROOT/sd" && zip -qr -0 "$OUT/sd-encyclopedia.zip" www/wiki)   # already compressed inside

rm -rf "$OUT/esptool" && cp -r "$ROOT/tools/flasher/esptool" "$OUT/esptool"
human() { numfmt --to=iec --suffix=B --format='%.1f' "$(stat -c %s "$1")"; }
sed -e "s/{{VERSION}}/$VERSION/" -e "s/{{FW_SIZE}}/$(human "$OUT/kinderweb-update.bin")/" -e "s/{{ZIP_SIZE}}/$(human "$OUT/sd-pages.zip")/" -e "s/{{WIKI_SIZE}}/$(human "$OUT/sd-encyclopedia.zip")/" -e "s/{{WIKI_DATE}}/$(date -r "$ROOT/sd/www/wiki/cards.json.gz" '+%-d %B %Y')/" -e "s/{{UPD_SIZE}}/$(human "$OUT/kinderweb-update.bin")/" \
  "$ROOT/tools/flasher/index.html" > "$OUT/index.html"
echo "flasher site ready in $OUT (firmware $VERSION)"
