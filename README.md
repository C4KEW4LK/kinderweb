# kinderweb

An offline kid internet on a **LILYGO T-Dongle-S3**. Plug the dongle into any USB power and it makes its
own Wi-Fi network. Phones, tablets and laptops that join it get a small, safe web: museums, an
encyclopedia, picture books, a microscope, a planetarium, creative studios (paint, music, comics,
flipbooks, stories), shared boards, pocket critters and notes between kids. There is no route to the
real internet.

**This is a proof of concept.** It works on the dongle it was built on, but it hasn't been hardened,
reviewed for security or tested widely. Use it as a starting point, not a finished product.

| On the dongle: scan to join | On the dongle: Wi-Fi details |
|---|---|
| ![The dongle's screen showing a QR code to join its Wi-Fi](docs/screenshots/device-qr.png) | ![The dongle's screen showing its Wi-Fi name and that it is open](docs/screenshots/device-wifi.png) |

| Home page | The Morning Owl |
|---|---|
| ![The kinderweb home page](docs/screenshots/index.png) | ![The Morning Owl, kinderweb's daily paper](docs/screenshots/owl.png) |
| **Microscope** | **Encyclopedia (Vikidia article)** |
| ![The microscope, looking at pond water](docs/screenshots/microscope.png) | ![The encyclopedia's Volcano article from Vikidia](docs/screenshots/encyclopedia.png) |

```
firmware/                 PlatformIO project for the dongle (C++, Arduino core 2)
  src/                    the web server, API, screen, button, LED, SD storage
  lib/ESPAsyncWebServer-esphome/   patched copy of the web server library (see its PATCHED.md)
sd/                       copy the CONTENTS of this folder to the root of the micro-SD card
  www/                    every page, script and data file kids see
  licenses/               third-party notices and licence texts, so they travel with the device
tools/
  mock_server.py          run the pages on a PC without the dongle
  build_museums.py        museum text and pictures: edit here, run it to rewrite sd/www/data/museums
  build_encyclopedia.py   the hand-written starter articles: edit here, run it to rewrite the JSON
  fetch_photos.py         real photos for the Explore pages, from Wikimedia Commons, with credits
  import_zim.py           turn a Kiwix ZIM (Vikidia) into the full encyclopedia in sd/www/wiki/
  fetch_wiki_pic_credits.py  each encyclopedia picture's author and licence, for its picture credits
  build_wiki_cards.py     article summaries and pictures for search and previews (run by import_zim)
  wiki_pack.py            pack (or --unpack) the encyclopedia into one wiki.pack file
  wiki_text.py            text clean-ups shared by the two wiki scripts
  build_stamp.py          PlatformIO pre-script: stamps the build time into the firmware
  make_flasher.sh         build flasher-site/: firmware images, SD zips and the flasher page
  serve_flasher.py        serve flasher-site/ over https so browsers allow flashing
  wiki.pack.sha256        checksum of the encyclopedia pack the Pages build downloads
  flasher/                the flasher page template and esptool-js
```

## Setting it up

1. **SD card.** Format a micro-SD card as FAT32 (32 GB or smaller is simplest). Copy everything inside
   `sd/` onto the card's root, so the card has `www/` and `licenses/` at the top level. Push it into
   the dongle's card slot. kinderweb creates `data/` itself.
2. **Flash.** Install [PlatformIO](https://platformio.org/), then:
   ```
   cd firmware
   pio run -t upload
   ```
   If the upload can't find the port, hold the button while plugging the dongle in (that forces the
   chip's download mode), upload, then unplug and replug. No USB port to hand (for example in a
   virtual machine)? Use the web flasher below.
3. **Join.** Plug the dongle into a USB charger or power bank. The screen shows the network name
   (`kinderweb`, open). Press the button to show a QR code that joins the Wi-Fi. Phones and computers
   pop up kinderweb's home page by themselves.
4. **Caregiver setup.** Browse to `http://kinderweb.lan/parent.html` (any `http://` address works too)
   and log in with PIN `1234`. Then:
   - change the PIN (the dashboard keeps reminding you until you do)
   - add each kid with a name, picture, colour and 4-digit code, and choose which parts they can use
   - set opening hours and daily limits
   - optionally set a Wi-Fi password, or join your home network
5. **Kids** open `http://kinderweb.lan`, tap their picture and type their code. On tablets, use
   *Add to Home Screen* so it opens like an app.

## The dongle

| Button | What happens |
|---|---|
| Short press (LED and bar mint while held) | Next screen: home (Wi-Fi name and password) → Wi-Fi QR code → address → status. Wakes the screen if it was off. Home, QR code and address also take turns on their own, pausing for 30 s after a press; the status screen only comes up from the button |
| Double press | Flip the screen upside down, for when the dongle is plugged in the other way up. It remembers |
| Hold ~3 s (turns magenta) | Screen off |
| Hold ~6 s (turns yellow) | **USB drive mode** (below) |

While the button is held, the screen shows a progress bar and which action happens when you let go,
and the LED and the bar change colour as each step is reached: mint, then magenta, then yellow.

**USB drive mode.** Unsaved data is written to the card, then the dongle restarts as a USB memory
stick showing the SD card, with Wi-Fi off. Use it to add photos, games or edits without removing the
card. Press the button (or unplug it) to go back to normal. Eject the drive on the computer first, so
nothing is half-written. The dongle's USB is full speed (12 Mbit/s), so copies top out around 1 MB/s.
If the screen ever says **WRITE ERROR**, the card failed: copy the files again.

**LED.**

| Light | Meaning |
|---|---|
| White | Starting up or restarting |
| Slow teal breathing | All is well, nobody is on |
| Green breathing | All is well, kids are on |
| Blue flash | A page or picture was just sent |
| Purple blinking | An update is coming in over Wi-Fi: don't unplug |
| Red blinking | No SD card |
| Mint while the button is held | Letting go shows the next screen |
| Magenta while the button is held | Letting go turns the screen off |
| Yellow while the button is held | Letting go starts USB drive mode |
| Amber (orange flicker while copying) | USB drive mode |

Caregiver page → Device → Light sets the LED's brightness. **Off** hides the everyday lights (the
breathing and the blue flash); warnings, updates and the button colours still show, dimmed.

## Where things are kept

- **User data** (profiles, pets, satchels, passport stamps, Pinboard notes, Magnet Door letters, the
  bubble wrap sheet) lives in RAM and is written to `data/*.json` on the card every 5 seconds, only
  when something changed. Each file is written to `.tmp`, the previous copy is kept as `.bak`, and
  loading falls back to `.bak` if a file is damaged.
- **Creations** (paintings, comics, songs, flipbooks, stories) can be large, so they stream straight to
  `data/gallery/` when saved rather than sitting in RAM.
- **Settings** (Wi-Fi, PIN, opening hours, the home network) are on the card with the user data.
- **Adding content without the dashboard**, from a computer in USB drive mode:
  - family photos and videos: `www/media/family/`
  - space photos for Daily Starshot: `www/media/sky/`. A same-named `.txt` file becomes the caption.
  - games: `www/games/`, either as a folder with an `index.html` inside or as a single `.html` file.
    kinderweb has no games of its own.
- **The clock.** The dongle has no battery clock. It learns the time from the first phone or tablet that
  visits, and opening hours only apply once it knows. The dashboard can also set it.

## The encyclopedia

Every kid gets the **starter articles**: 113 short, linked articles written for kinderweb, kept in
`tools/build_encyclopedia.py`. Edit them there and run the script to rewrite
`sd/www/data/encyclopedia.json`.

The **full encyclopedia** is the whole English [Vikidia](https://en.vikidia.org/), the encyclopedia
written for 8 to 13-year-olds: 6,335 articles and 5,699 pictures, about 60 MB on the card (7 MB with
`--no-images`), browsable by topic, category and A to Z. It is off for every kid until a grown-up
ticks **📖 Full encyclopedia** for that kid on the caregiver page. Without it, search and random only
cover the starter articles, and the topics button is hidden.

The dongle can't open Kiwix ZIM files itself, so `tools/import_zim.py` unpacks one on a PC into gzipped
pages, then packs articles and pictures into one `sd/www/wiki/wiki.pack` (thousands of small files
copy onto a card very slowly; one big file copies at full speed). `python3 tools/wiki_pack.py --unpack`
turns it back into folders for hand edits, and `python3 tools/wiki_pack.py` packs them again. The
pack is not in git: rebuild it from the ZIM.

```
python3 -m venv .venv && .venv/bin/pip install libzim beautifulsoup4
curl -LO https://download.kiwix.org/zim/vikidia/vikidia_en_all_maxi_2026-12.zim   # or a newer date
.venv/bin/python tools/fetch_wiki_pic_credits.py vikidia_en_all_maxi_2026-12.zim   # picture credits (resumable)
.venv/bin/python tools/import_zim.py vikidia_en_all_maxi_2026-12.zim
```

`fetch_wiki_pic_credits.py` asks Vikidia's API about each picture (50 at a time, one request after
another) and saves `tools/wiki_pic_credits.json`; the import then ends every article with a folded-up
"Picture credits" list. Run it again after a newer ZIM: it only looks up pictures it hasn't seen.

Then copy `sd/www/wiki/` to the card. If it is missing, the Encyclopedia shows just the starter
articles. Other mwoffliner ZIMs (Simple English Wikipedia, Wikipedia for Schools) should import too,
but only Vikidia has been tested, and the others are not written for children.

## The museums

Museum text, exhibits and pictures come from `tools/build_museums.py`, which writes
`sd/www/data/museums/`.

The Explore pages show real photos from Wikimedia Commons in a viewer like the microscope's: drag and
zoom, with numbered labels that ring each thing and glide to it. `tools/fetch_photos.py` (needs Pillow)
downloads them into `sd/www/data/photos/`, keeping only freely licensed ones, and writes
`sd/licenses/PHOTO_CREDITS.md`. Change a photo by changing its entry there and running it again; the
labelled spots on each museum photo are in `tools/build_museums.py`. The Art Museum's pictures are in `sd/www/data/museums/img/`; where each came from is
in `sd/licenses/THIRD_PARTY_NOTICES.md`.

## Updating from a browser (web flasher)

The flasher site is built and published on GitHub Pages by `.github/workflows/flasher.yml` on every
push to main: https://c4kew4lk.github.io/kinderweb/. The encyclopedia pack isn't in git; the workflow
downloads `wiki.pack` from the release named in the workflow (`WIKI_RELEASE`) and checks it against
`tools/wiki.pack.sha256`. After re-importing the wiki, attach the new pack to a release, update that
checksum (`sha256sum sd/www/wiki/wiki.pack > tools/wiki.pack.sha256`) and, if needed, `WIKI_RELEASE`.

To build it locally instead: if the computer you build on can't reach the dongle's USB port, build a small flasher website and open
it from the computer the dongle is plugged into:

    cd firmware && pio run && cd ..
    ./tools/make_flasher.sh                       # makes flasher-site/
    python3 tools/serve_flasher.py --host <this machine's IP> --port 8443

Open `https://<IP>:8443/` in Chrome or Edge. It uses a self-signed certificate (made on first run in
`.flasher-cert/`), so the browser warns once: choose **Advanced → Proceed**. Browsers only allow
flashing on https pages. Hold the button while plugging the dongle in, press **Connect** and pick the
port, then **Install**, then replug it. The page writes the bootloader, partition table, boot slot
record and app separately, so the settings area in between is left alone. The same page offers the
firmware update file and the SD card files as two zips, pages and encyclopedia, to install over
Wi-Fi (below) or copy onto the card in USB drive mode.

## Updating over Wi-Fi

After the first USB install, the dongle can be updated without plugging it in. On the caregiver page:

- **Device → Firmware update** takes `kinderweb-update.bin` (the app image,
  `firmware/.pio/build/t-dongle-s3/firmware.bin`, also on the flasher site). It is written to the
  spare slot and checked, then the dongle saves everyone's data and restarts into it. If the upload
  fails or the file is wrong, the running firmware is left as it was.
- **Device → Update pages** takes `kinderweb-pages.zip` or `kinderweb-encyclopedia.zip`. The dongle
  unpacks it onto the card as it arrives, writing each file next to the old one and only swapping it
  in once its checksum matches, so a dropped connection never leaves a broken file. Nothing outside
  `www/` and `licenses/` is written, so kids' saved work is safe.

## Home network (optional)

Off by default. Caregiver page → Device → Home network: tick **Also connect to a home network**, pick
it with **Find networks** or type its name, add the password and save. The dongle then joins that
network as well as running its own, so devices at home can open kinderweb at its home address (shown
on the caregiver page and the status screen) or `http://kinderweb.local`, without switching Wi-Fi.
The radio has one channel, so kinderweb's own Wi-Fi moves to the home network's channel. While it
can't join it tries again every 30 seconds. The home password is never sent back to the caregiver
page. kinderweb still doesn't use the internet: joining only makes it reachable.

## Emergency caregiver page

`http://kinderweb.lan/rescue` is a small caregiver page built into the firmware, so it works even
when the SD card's pages are broken, out of date or missing. Log in with the caregiver PIN (`1234`
when there is no SD card), then update the pages from a zip, install a firmware update or restart.

## Keeping it running

The dongle has no PSRAM, so about 85 KB of memory is free while it runs, and that is the real limit
on how many page loads it can serve at once. To stay up under load:

- the web server is a patched copy that never loses data when the network is short of buffers, and
  sends less at once when memory runs low (`firmware/lib/ESPAsyncWebServer-esphome/PATCHED.md`)
- it uses ESP32Async's AsyncTCP, because the one the web server normally brings can freeze all
  networking at about six parallel requests
- eight files can be open on the card at once; when they are all busy, a page waits for one rather
  than failing
- two watchdogs restart the dongle if the network stack is stuck for 20 seconds, or, on a home
  network, if the router hasn't answered a ping for 90 seconds

If it ever does crash, the caregiver page's state shows the reset reason, and
`/api/parent/crash` downloads the core dump to decode against that build's `firmware.elf`.

## Working on the pages without the dongle

```
python3 tools/mock_server.py            # then open http://localhost:8080
```

Test kids are Mia (`1111`) and Leo (`2222`), and the caregiver PIN is `1234`. `--autologin` skips the
login for quick checks. The mock copies the device API closely enough to use every page. It keeps
data only in memory, apart from gallery uploads, which go to `tools/.mock_gallery/`.

## Things to know

- **Only `http://` addresses are captured.** Phones that try `https://` sites get a "can't connect"
  error, because nothing on the dongle answers HTTPS. Bookmark `http://kinderweb.lan` or add it to
  the home screen.
- Up to 8 devices can be connected at once (an ESP32 Wi-Fi limit) and up to 8 kid profiles.
- Big family videos stream at SD-card-over-Wi-Fi speed, roughly a few hundred KB/s. Short clips and
  photos about 1600 px wide work best.
- Pages work on tablets, phones and laptops alike: touch dragging and swiping, mouse, and keyboard
  shortcuts on laptops (arrow keys, space to play, Ctrl/⌘+Z in the paint studio).
- The `usb-ncm` branch holds shelved work on networking over USB (Arduino core 3). `main` is Wi-Fi
  only.

## Licences

kinderweb is under the MIT licence: see [LICENSE](LICENSE). Some parts keep their own licences: the
patched web server library (LGPL-3.0), the Vikidia encyclopedia (CC BY-SA 3.0), one Art Museum picture
(CC BY-SA 2.0), the Explore photos (each credited in `sd/licenses/PHOTO_CREDITS.md`) and esptool-js in the flasher (Apache-2.0). [sd/licenses/THIRD_PARTY_NOTICES.md](sd/licenses/THIRD_PARTY_NOTICES.md)
lists everything, with authors and licence texts. On a running dongle, the Licences button on the caregiver
page (`/licenses/`) lists these files and opens them. The firmware links LGPL libraries (ESPAsyncWebServer,
AsyncTCP, the Arduino ESP32 core): if you give a dongle or a firmware binary to someone else, give them
this source too, as that file explains.
