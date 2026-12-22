# AGENTS.md

Notes for coding agents working on kinderweb. Read README.md first for what the project is and how
it is used.

kinderweb is a proof of concept. Keep changes simple and in proportion: no frameworks, build
steps or test suites that the project doesn't already have, unless asked.

## Layout

- `firmware/`: PlatformIO project for the LILYGO T-Dongle-S3 (ESP32-S3, **no PSRAM**, 160×80 ST7735,
  SD_MMC). espressif32@6.10.0, i.e. Arduino core 2.0.17 on ESP-IDF 4.4. Sources in `firmware/src/`:
  `main.cpp` (Wi-Fi, screen, button, LED, watchdogs), `api.cpp` (every HTTP route), `state.cpp/.h`
  (all user data in one static struct, saved to the card), `rescue_page.h` (built-in emergency page).
- `firmware/lib/ESPAsyncWebServer-esphome/`: a **patched, vendored** copy of the web server. See below.
- `sd/www/`: the pages. Plain HTML, CSS and JS, no build step, no frameworks. Shared code is in
  `sd/www/assets/` (`KN.api`, `KN.toast`, `KN.dialog`, `KN.el` and so on).
- Explore pages follow the microscope's pattern: a view you can drag (and zoom), and numbered labels
  that ring a thing and glide to it. `assets/photoview.js` does this for a photo (museums, Starshot),
  `assets/sceneguide.js` for animated scenes (Country Cruise, Campfire); the Globe, Planetarium,
  Planet Parade and Deep Dive build it into their own drawing.
- `sd/licenses/`: the only copy of the third-party notices and licence texts. It ships on the card.
- `tools/`: generators, the mock server and the flasher tooling (listed in README.md).

## Build

```
cd firmware && pio run            # build
pio run -t upload                 # flash over USB, if the dongle is attached to this machine
./tools/make_flasher.sh           # from the repo root: rebuild flasher-site/ after any change
```

A clean build has no warnings; keep it that way. `tools/build_stamp.py` stamps the build time,
which the caregiver page shows as the installed firmware.

## Generated files: edit the generator, not the output

- `sd/www/data/museums/*.json` ← `tools/build_museums.py`
- `sd/www/data/encyclopedia.json` (starter articles) ← `tools/build_encyclopedia.py`
- `sd/www/data/photos/` and `sd/licenses/PHOTO_CREDITS.md` ← `tools/fetch_photos.py` (Wikimedia Commons;
  only public domain, CC0, CC BY and CC BY-SA files; look at every new photo before using it)
- `sd/www/wiki/` (full Vikidia encyclopedia, `wiki.pack` is not in git) ← `tools/import_zim.py`,
  `tools/build_wiki_cards.py`, `tools/wiki_pack.py`

Run the script after editing it and commit both.

## Memory is the constraint

There is no PSRAM. About 85 KB of heap is free when idle (the state struct alone is about 60 KB of
static RAM), and every open connection and open file costs some of it. Before adding anything to the
firmware, think about its RAM cost under load:

- no big `String`s or `JsonDocument`s held across requests; stream from the card instead
- each SD open-file slot is about 4 KB; there are 8 (`SD_MMC.begin(..., 8)` in `state.cpp`)
- the state report (`/api/parent/state`) includes `heap`, `heapBlock` and `heapMin`: check
  `heapMin` after a load test

The vendored web server (`firmware/lib/ESPAsyncWebServer-esphome/`, changes listed in its
`PATCHED.md`, marked "kinderweb patch" in `src/WebResponses.cpp`) never drops bytes that lwIP
refused, caps in-flight data per connection by free heap, and stops reading new requests below 24 KB
free. `platformio.ini` swaps its AsyncTCP for ESP32Async/AsyncTCP 3.4.10 (`lib_ignore =
AsyncTCP-esphome`), because the original deadlocks at about six parallel requests. Don't update or
replace either library casually; if you change the patch, rerun the load tests below and update
PATCHED.md.

Two watchdogs in `main.cpp` restart the dongle when lwIP is stuck for 20 s, or, on a home network,
when the router hasn't answered a ping for 90 s.

## Deploying to a dongle over Wi-Fi

Log in once, keep the cookie, then post the files (the grown-up PIN comes from the user; never
store it in the repo):

```
curl -c jar -d pin=PIN http://DONGLE/api/parent/login
curl -b jar -F file=@firmware/.pio/build/t-dongle-s3/firmware.bin http://DONGLE/api/parent/firmware
curl -b jar -F file=@flasher-site/sd-pages.zip http://DONGLE/api/parent/sdzip
```

`sdzip` takes a **stored** (uncompressed) zip whose paths start with `www/` or `licenses/`; a
smaller zip with only the changed pages works too (`cd sd && zip -0 /tmp/p.zip www/parent.html`).
The dongle restarts after a firmware update. `DONGLE` is `192.168.4.1` on its own Wi-Fi, or its
address on the home network (shown on the caregiver page and its status screen).

## Testing

- **Pages without the dongle:** `python3 tools/mock_server.py` (http://localhost:8080; kids Mia 1111
  and Leo 2222, caregiver PIN 1234; `--autologin`). Keep the mock in step with any API change.
- **In a browser:** drive pages with Playwright and check for console errors.
- **On the dongle:** after firmware or web-server changes, load-test with curl: fetch the heaviest
  pages (microscope, encyclopedia, museum, planetarium) 4, 8 and 15 at a time, compare bytes with the
  files in `sd/www/`, look for 404s and stalls, then check `heapMin` in the state report.
- **Crashes:** `/api/parent/crash` (signed in) downloads the core dump. Decode it with
  `esp-coredump` against the same build's `firmware.elf`; the core 2 toolchain's gdb needs
  Python 2.7, so use a newer `xtensa-esp32s3-elf-gdb`.

If you change a kid's settings or the active mode on a real dongle while testing, put them back
afterwards.

## Pages: conventions and the user's preferences

- No explanatory notes, credits or blurbs on pages unless asked. Credits belong in
  `sd/licenses/THIRD_PARTY_NOTICES.md`.
- Use a dropdown, not a slider, for a fixed set of named choices.
- Games and toys must fit the screen with no scrolling, on phones, tablets and laptops.
- Don't add side changes that weren't asked for (speed-ups, extra features); suggest them instead.
- Name things "kinderweb", all lowercase. Kids see friendly wording; grown-up settings live on the
  caregiver page (`parent.html`).
- Per-kid permissions are bits in `wings` (`state.h`): add new ones there, in `W_KNOWN`, in the
  `WINGS` list in `parent.html`, and in the mock server.
- kinderweb is MIT (`LICENSE`, copied to `sd/licenses/kinderweb-LICENSE.txt` so it ships on the card:
  keep the two the same). Anything third-party keeps its own licence and must be listed in
  `LICENSE`'s exceptions when it lives in the repo.
- Licences: any new picture or text from elsewhere needs its source and licence added to
  `sd/licenses/THIRD_PARTY_NOTICES.md`. Write our own content; don't copy other products' names,
  art or text.

## Git

- Commit straight to `main`. End commit messages with the co-author line the session gives you.
- `usb-ncm` is shelved work (Arduino core 3, networking over USB). Leave it alone unless asked.
- The storage namespace `"kinternet"` (Preferences/NVS) is the project's old name; keep it, or
  existing devices lose their settings.
