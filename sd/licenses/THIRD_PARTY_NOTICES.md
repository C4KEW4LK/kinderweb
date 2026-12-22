# Third-party notices and acknowledgements

## kinderweb itself

kinderweb's own code and content (firmware sources, pages, scripts, hand-written articles, museum text,
stories and tools) are under the MIT licence ([text](kinderweb-LICENSE.txt)). Everything listed below
keeps its own licence.

## Content

- **Emoji** are drawn by the viewing device's own system emoji font. No emoji images or fonts ship on
  the SD card.
- **Fonts**: none are bundled. Pages use the device's built-in fonts.
- **Facts**: star positions (right ascension and declination), planet orbital periods and J2000 mean
  longitudes, and the other science and history facts are common public-domain knowledge, restated in
  our own words.
- **Encyclopedia articles from Vikidia** (`sd/www/wiki/`, made by `tools/import_zim.py` from the Kiwix
  ZIM `vikidia_en_all_maxi_2026-12.zim`, which Kiwix/openZIM built with mwoffliner). The text comes from
  [Vikidia](https://en.vikidia.org/), the encyclopedia for 8 to 13-year-olds, written by its
  contributors and licensed under
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) ([text](CC-BY-SA-3.0.txt)).
  Changes made: page layout, navigation, edit links, portal banners and reference markers removed, links
  pointed at the offline copy, and pictures renamed. The cleaned-up articles are under the same
  licence. Every article ends with a credit line naming Vikidia, linking its source page, naming the
  licence and saying it was changed. The pictures come from Vikidia and Wikimedia Commons and each has
  its own licence (most are CC BY-SA, CC BY or public domain). Under each article's credit line, a
  "Picture credits" list names every picture in it with its author, licence and source page (looked up
  from Vikidia and Wikimedia Commons by `tools/fetch_wiki_pic_credits.py`). Vikidia is not affiliated
  with kinderweb.
- **Art Museum pictures** (`sd/www/data/museums/img/art-*.webp`), from Wikimedia Commons, made
  smaller and saved as WebP:
  - `art-cave`: hands at the Cueva de las Manos, photo by Mariano, public domain
    (https://commons.wikimedia.org/wiki/File:SantaCruz-CuevaManos-P2210651b.jpg)
  - `art-impressionism`: Claude Monet, *Impression, soleil levant* (1872), public domain
    (https://commons.wikimedia.org/wiki/File:Claude_Monet,_Impression,_soleil_levant.jpg)
  - `art-swirls`: Vincent van Gogh, *The Starry Night* (1889), Google Art Project scan, public domain
    (https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg)
  - `art-mask`: "Red Venetian mask" by mags, licensed under
    [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/); made smaller and saved as WebP,
    and shared under the same licence (https://commons.wikimedia.org/wiki/File:Red_Venetian_mask_(4925543158).jpg)
  - `art-abstract`: Wassily Kandinsky, *Composition VIII* (1923), public domain
    (https://commons.wikimedia.org/wiki/File:Vassily_Kandinsky,_1923_-_Composition_8,_huile_sur_toile,_140_cm_x_201_cm,_Musée_Guggenheim,_New_York.jpg)
  - `art-sculpture`: moai at Rano Raraku, photo by Aurbina, public domain
    (https://commons.wikimedia.org/wiki/File:Moai_Rano_raraku.jpg)
- **Photos on the Explore pages** (`sd/www/data/photos/`): real photos from Wikimedia Commons, made
  smaller and saved as WebP. Each keeps its own licence (public domain, CC0, CC BY or CC BY-SA); the
  author, licence and source of every one is in [PHOTO_CREDITS.md](PHOTO_CREDITS.md).
- **Music Explorer clips** (`sd/www/data/music/`, made by `tools/fetch_music.py`): short clips of free
  recordings from Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA), faded, evened out in loudness
  and saved as MP3. The author, licence and source of every one is in [MUSIC_CREDITS.md](MUSIC_CREDITS.md).
- **Other sound**: everything else (Music Studio, Instrument Hall, campfire) is synthesised live in the
  browser with the Web Audio API.

## Software compiled into the firmware

The firmware binary links the components below. Their licence texts sit next to this file
(in `sd/licenses/` in the repository, and in `licenses/` on the SD card, so they travel with the device).

| Component | Version | Licence | Copyright |
|---|---|---|---|
| [ArduinoJson](https://github.com/bblanchon/ArduinoJson) | 7.4.3 | MIT ([text](ArduinoJson-MIT.txt)) | © Benoit Blanchon |
| [ESPAsyncWebServer (esphome fork)](https://github.com/esphome/ESPAsyncWebServer) | 3.3.0, with kinderweb's changes (see `firmware/lib/ESPAsyncWebServer-esphome/PATCHED.md`) | LGPL-3.0 ([text](LGPL-3.0.txt), which builds on [GPL-3.0](GPL-3.0.txt)) | © Hristo Gochkov and contributors |
| [AsyncTCP (ESP32Async)](https://github.com/ESP32Async/AsyncTCP) | 3.4.10 | LGPL-3.0 ([text](LGPL-3.0.txt)) | © Hristo Gochkov, Mathieu Carbou and contributors |
| [TFT_eSPI](https://github.com/Bodmer/TFT_eSPI) | 2.5.43 | FreeBSD + MIT, as described in its own licence file ([text](TFT_eSPI-license.txt)) | © Bodmer; © Adafruit Industries |
| [QRCode](https://github.com/ricmoo/QRCode) | 0.0.1 | MIT ([text](QRCode-MIT.txt)) | © Richard Moore; based on Project Nayuki's QR Code generator (MIT) |
| [Arduino core for ESP32](https://github.com/espressif/arduino-esp32) (WiFi, DNSServer, ESPmDNS, SD_MMC, USB, USBMSC) | 2.0.17 | LGPL-2.1 ([text](LGPL-2.1.txt)) | © Espressif Systems and contributors |
| [ESP-IDF](https://github.com/espressif/esp-idf) (prebuilt in the Arduino core) | 4.4.x | Apache-2.0 ([text](Apache-2.0.txt)) | © Espressif Systems |
| [TinyUSB](https://github.com/hathach/tinyusb) (inside the Arduino core) | as shipped | MIT ([text](TinyUSB-MIT.txt)) | © Ha Thach (tinyusb.org) |
| [FreeRTOS kernel](https://www.freertos.org/) (inside ESP-IDF) | as shipped | MIT ([text](FreeRTOS-MIT.txt)) | © Amazon.com, Inc. or its affiliates |
| [lwIP](https://savannah.nongnu.org/projects/lwip/) (inside ESP-IDF) | as shipped | BSD-3-Clause ([text](lwIP-BSD-3-Clause.txt)) | © Swedish Institute of Computer Science |

ESP-IDF bundles further third-party components, among them wpa_supplicant (BSD), mbedTLS (Apache-2.0),
newlib (BSD-style), the TLSF allocator (BSD) and FatFs (BSD-style). [ESP-IDF-components.txt](ESP-IDF-components.txt)
holds ESP-IDF v4.4's own list of them with their licences (`docs/en/COPYRIGHT.rst`), followed by the
full notices of wpa_supplicant, newlib, TLSF and FatFs. Source:
https://github.com/espressif/esp-idf/tree/release/v4.4/components

## The web flasher

The flasher page (`tools/flasher/`, copied into `flasher-site/`) uses
[esptool-js](https://github.com/espressif/esptool-js) 0.7.1, unchanged, under Apache-2.0
([text](Apache-2.0.txt), also in `tools/flasher/esptool/LICENSE`), © Espressif Systems. Its bundle
includes [pako](https://github.com/nodeca/pako) 2.1.0 (MIT and Zlib, [text](pako-MIT-Zlib.txt), also in
`tools/flasher/esptool/pako-MIT-Zlib.txt`), © Vitaly Puzrin and Andrey Tupitsin; its zlib port © Jean-loup Gailly and Mark Adler.

### LGPL obligations

ESPAsyncWebServer and AsyncTCP (LGPL-3.0) and the Arduino ESP32 core (LGPL-2.1) are statically linked
into the firmware. Anyone who receives a kinderweb device or firmware binary must also be able to get:

1. the source code of those libraries, in the exact versions used, and
2. a way to rebuild the firmware against modified versions of them.

This repository covers both. All kinderweb source code is here. `firmware/platformio.ini`
pins every library version, and `pio run` rebuilds the image. ESPAsyncWebServer is kept, with
kinderweb's changes, in `firmware/lib/ESPAsyncWebServer-esphome/`: edit it there. To swap in another
modified library, point `lib_deps` at your copy (for example a local folder or a git URL) and rebuild. If you hand out
devices or binaries, include this repository (or a link to it, plus a written offer of the source)
together with this notice and the licence texts beside it.

The MIT, BSD and Apache-2.0 components require their copyright notices and licence texts to accompany
binary copies; this folder, which is copied onto the card, does that.
