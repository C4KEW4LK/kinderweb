// kinderweb: an offline kid internet on a LILYGO T-Dongle-S3.
//
// Normal mode: Wi-Fi access point + DNS catch-all + web server. Pages come
// from the SD card (/www), user data lives in RAM and is written to /data on
// the card every 5 seconds when it changed.
//
// USB drive mode: entered by holding the button ~6 s. Data is flushed, a flag
// is left in RTC memory and the chip restarts; on that boot Wi-Fi stays off
// and the SD card is exposed to the computer as a USB mass-storage drive.
// A button press (or unplugging) goes back to normal mode.
#include <Arduino.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <SD_MMC.h>
#include <TFT_eSPI.h>
#include <USB.h>
#include <USBMSC.h>
#include <WiFi.h>
#include <ArduinoJson.h>
#include <algorithm>
#include <vector>
#include <driver/sdmmc_host.h>
#include <esp_attr.h>
#include <qrcode.h>
#include <sdmmc_cmd.h>
#include "lwip/tcpip.h"
#include "ping/ping_sock.h"
#include "api.h"
#include "log.h"
#include "state.h"

USBCDC USBSerial;

// ---------- pins (T-Dongle-S3) ----------
constexpr int PIN_BTN = 0;
constexpr int PIN_BL = 38;  // backlight, active low
constexpr int PIN_LED_DI = 40, PIN_LED_CI = 39;  // APA102

// ---------- button timings ----------
constexpr uint32_t HOLD_SHOW_MS = 400;     // start showing the hold bar
constexpr uint32_t HOLD_SCREEN_MS = 3000;  // release after this: screen off
constexpr uint32_t HOLD_DRIVE_MS = 6000;   // release after this: USB drive mode
constexpr uint32_t DOUBLE_MS = 350;        // a second press within this of the first: flip the screen

constexpr uint32_t DRIVE_MAGIC = 0x4B4E5553;  // "KNUS"
RTC_NOINIT_ATTR static uint32_t bootFlag;
static bool dispReady = false;  // the screen has been started

static TFT_eSPI tft;
static TFT_eSprite spr(&tft);
static void push() {  // only once the screen has started
  if (dispReady) spr.pushSprite(0, 0);
}
static bool screenOn = true;
static int screenIdx = 0;
constexpr int NUM_SCREENS = 5;                    // home, join QR, address, home network address, status
constexpr uint32_t SCREEN_DWELL_MS[NUM_SCREENS] = {9000, 12000, 8000, 8000, 8000};
static bool onHomeWifi() { return S.set.lanOn && lanAddress().length(); }
// The screen after i: the home network one only while joined to one.
static int nextScreen(int i, bool autoTurn) {
  int n = (i + 1) % NUM_SCREENS;
  if (n == 3 && !onHomeWifi()) n = 4;
  if (autoTurn && n == 4) n = 0;  // the status screen only comes up from the button
  return n;
}
constexpr uint32_t AUTO_PAUSE_MS = 30000;         // after a button press, stay put this long
static uint32_t lastPressMs = 0;

// ---------- LED ----------
static uint8_t ledLevel = 2;  // the caregiver's LED brightness setting (S.set.led), copied in by loop()

static void ledSet(uint8_t r, uint8_t g, uint8_t b, uint8_t bright = 4) {
  // Scale by the setting. "Off" only hides the everyday lights (see loop), so warnings show dimmed.
  static const float scale[] = {0.5f, 0.5f, 1.0f, 2.0f, 3.0f};
  if (bright) bright = (uint8_t)constrain((int)(bright * scale[ledLevel] + 0.5f), 1, 31);
  auto out = [](uint8_t v) {
    for (int i = 7; i >= 0; i--) {
      digitalWrite(PIN_LED_DI, (v >> i) & 1);
      digitalWrite(PIN_LED_CI, HIGH);
      digitalWrite(PIN_LED_CI, LOW);
    }
  };
  for (int i = 0; i < 4; i++) out(0x00);
  out(0xE0 | (bright & 31));
  out(b); out(g); out(r);  // APA102 on this board is BGR
  for (int i = 0; i < 4; i++) out(0xFF);
}

// The backlight is dimmed with PWM, by the caregiver's screen brightness setting (S.set.lcd).
// The pin is active low, so the duty is how much of the time it is off.
constexpr int BL_CH = 7;
static uint8_t lcdLevel = 4;  // copied in from S.set.lcd by loop()
static bool blOn = false;
static void backlight(bool on) {
  static const uint8_t pct[] = {8, 20, 45, 70, 100};
  blOn = on;
  uint32_t lit = on ? pct[lcdLevel <= 4 ? lcdLevel : 4] * 255 / 100 : 0;
  ledcWrite(BL_CH, 255 - lit);
}

// ---------- display helpers ----------
constexpr uint16_t C_BG = 0x0a2b;      // deep teal-navy
constexpr uint16_t C_ORANGE = 0xfc87;
constexpr uint16_t C_YELLOW = 0xffa6;
constexpr uint16_t C_MINT = 0x6ff5;
constexpr uint16_t C_PINK = 0xfb39;

// The kinderweb emblem: a little globe with green land and a white rim.
static void drawEmblem(int cx, int cy, int r) {
  spr.fillCircle(cx, cy, r, 0x3d1f);
  spr.fillEllipse(cx - r / 3, cy - r / 5, r / 2, r / 3, C_MINT);
  spr.fillEllipse(cx + r / 3, cy + r / 3, r / 3, r / 4, C_MINT);
  spr.fillEllipse(cx + r / 3, cy - r / 2, r / 5, r / 7 + 1, C_MINT);
  spr.drawEllipse(cx, cy, r / 2, r - 1, 0xbf7f);   // a line of longitude
  spr.drawFastHLine(cx - r + 1, cy, 2 * r - 2, 0xbf7f);  // the equator
  spr.fillCircle(cx - r / 2, cy - r / 2, max(1, r / 6), TFT_WHITE);  // shine
  spr.drawCircle(cx, cy, r, TFT_WHITE);
}

static bool hasPass() { return strlen(S.set.pass) >= 8; }   // shorter ones are not used: the network is open

// Font 2 if it fits in w pixels, else the small font 1.
static int fitFont(const String &t, int w) {
  spr.setTextFont(2);
  if (spr.textWidth(t) <= w) return 2;
  spr.setTextFont(1);
  return 1;
}

static void drawLogo(int x, int y) {
  const char *t = "kinderweb";
  uint16_t cols[] = {C_ORANGE, C_YELLOW, C_MINT, 0x5d7f, C_PINK, 0xb49f};
  spr.setTextFont(4);
  for (int i = 0; t[i]; i++) {
    char s[2] = {t[i], 0};
    spr.setTextColor(cols[i % 6]);
    spr.drawString(s, x, y);
    x += spr.textWidth(s);
  }
}

static String clockText() {
  int m = localMinutes();
  if (m < 0) return "--:--";
  char b[12];
  snprintf(b, sizeof b, "%02d:%02d", m / 60, m % 60);
  return b;
}

static void drawQr(const String &text, int cx, int cy, int box) {
  // The library never says when text is too long for a version (it just writes past its buffers),
  // so pick the smallest version whose byte-mode capacity at ECC low holds it.
  static const uint16_t cap[] = {0, 17, 32, 53, 78, 106, 134, 154, 192, 230, 271};
  uint8_t ver = 2;
  while (ver < 10 && text.length() > cap[ver]) ver++;
  if (text.length() > cap[ver]) return;
  {
    QRCode qr;
    uint8_t buf[qrcode_getBufferSize(10)];
    qrcode_initText(&qr, buf, ver, ECC_LOW, text.c_str());
    // Fill the box minus a 2 px white margin. Modules land on rounded edges, so they're a mix of
    // e.g. 2 and 3 px wide: scanners find modules from the finder and timing patterns, so that's fine.
    int n = qr.size, px = box - 4;
    if ((px / n) * n * 10 >= px * 9) px = (px / n) * n;   // a whole-pixel scale fills it nearly as well
    int x0 = cx - px / 2, y0 = cy - px / 2;
    spr.fillRect(x0 - 2, y0 - 2, px + 4, px + 4, TFT_WHITE);
    auto edge = [&](int i) { return (i * px + n / 2) / n; };
    for (int y = 0; y < n; y++)
      for (int x = 0; x < n; x++)
        if (qrcode_getModule(&qr, x, y))
          spr.fillRect(x0 + edge(x), y0 + edge(y), edge(x + 1) - edge(x), edge(y + 1) - edge(y), TFT_BLACK);
    return;
  }
}

static String wifiQrText() {
  auto esc = [](const char *s) {
    String o;
    for (; *s; s++) {
      if (strchr("\\;,:\"", *s)) o += '\\';
      o += *s;
    }
    return o;
  };
  String t = "WIFI:S:" + esc(S.set.ssid) + ";";
  t += hasPass() ? "T:WPA;P:" + esc(S.set.pass) + ";" : "T:nopass;";
  return t + ";";
}

static String sdText() {      // "12.3/29.7 GB free", checked once a minute (it can take a moment)
  static uint32_t at = 0;
  static String txt;
  if (!sd_ok()) return "";
  if (!at || millis() - at > 60000) {
    at = millis() | 1;
    uint64_t total = SD_MMC.totalBytes(), used = SD_MMC.usedBytes();
    char b[32];
    snprintf(b, sizeof b, "%.1f/%.1f GB free", (total - used) / 1e9, total / 1e9);
    txt = b;
  }
  return txt;
}

static void drawNormal() {
  spr.fillSprite(C_BG);
  spr.setTextDatum(TL_DATUM);
  if (screenIdx == 0) {                     // home: logo, network name and password
    drawEmblem(15, 14, 12);
    drawLogo(32, 2);
    spr.drawFastHLine(4, 29, 152, 0x2b4f);
    spr.setTextFont(2);
    spr.setTextColor(C_MINT);
    spr.drawString("Wi-Fi", 5, 32);
    spr.setTextColor(TFT_WHITE);
    spr.drawString(S.set.ssid, 44, fitFont(S.set.ssid, 112) == 1 ? 36 : 32);
    spr.setTextFont(2);
    spr.setTextColor(C_YELLOW);
    spr.drawString("Pass", 5, 48);
    spr.setTextColor(TFT_WHITE);
    String pw = hasPass() ? String(S.set.pass) : String("none (open)");
    spr.drawString(pw, 44, fitFont(pw, 112) == 1 ? 52 : 48);
    if (!sd_ok()) {
      spr.fillRect(0, 65, 160, 15, TFT_RED);
      spr.setTextDatum(TC_DATUM);
      spr.setTextFont(2);
      spr.setTextColor(TFT_WHITE);
      spr.drawString("NO SD CARD", 80, 64);
    }
  } else if (screenIdx == 1) {              // scan to join
    drawQr(wifiQrText(), 40, 40, 80);
    spr.setTextFont(2);
    spr.setTextColor(TFT_WHITE);
    spr.drawString("Scan to", 86, 10);
    spr.drawString("join", 86, 26);
    spr.setTextColor(C_YELLOW);
    fitFont(S.set.ssid, 72);
    spr.drawString(S.set.ssid, 86, 50);
  } else if (screenIdx == 2) {              // where to go once joined
    spr.setTextFont(2);
    spr.setTextColor(C_MINT);
    spr.drawString("Then open", 6, 4);
    spr.setTextFont(4);
    if (spr.textWidth(KN_HOST) > 150) spr.setTextFont(2);
    spr.setTextColor(TFT_WHITE);
    spr.drawString(KN_HOST, 6, 26);
    spr.setTextFont(2);
    spr.setTextColor(C_YELLOW);
    spr.drawString("or 192.168.4.1", 6, 58);
  } else if (screenIdx == 3) {              // the address on the home network, when joined to one
    String ip = lanAddress();
    spr.setTextFont(2);
    spr.setTextColor(C_MINT);
    spr.drawString("On home Wi-Fi", 6, 4);
    spr.setTextFont(4);
    if (spr.textWidth(ip) > 150) spr.setTextFont(2);
    spr.setTextColor(TFT_WHITE);
    spr.drawString(ip.length() ? ip : String("not joined"), 6, 26);
    spr.setTextColor(C_YELLOW);
    String ss = S.set.lanSsid;
    fitFont(ss, 150);
    spr.drawString(ss, 6, 58);
  } else {                                  // status: time, kids on, card, uptime
    spr.setTextFont(4);
    spr.setTextColor(C_YELLOW);
    spr.drawString(clockText(), 5, 2);
    int k = kidsOnline();
    spr.setTextDatum(TR_DATUM);
    spr.setTextColor(C_MINT);
    spr.drawString(String(k), 120, 2);
    spr.setTextFont(2);
    spr.drawString(k == 1 ? "kid on" : "kids on", 156, 8);
    spr.setTextDatum(TL_DATUM);
    if (sd_ok()) { spr.setTextColor(TFT_WHITE); spr.drawString("SD " + sdText(), 5, 34); }
    else { spr.fillRect(0, 34, 160, 16, TFT_RED); spr.setTextColor(TFT_WHITE); spr.drawString("NO SD CARD", 5, 34); }
    uint32_t mins = millis() / 60000;
    char b[40];
    snprintf(b, sizeof b, "On for %luh %02lum", (unsigned long)(mins / 60), (unsigned long)(mins % 60));
    if (S.set.lanOn) {  // the home network address is more use here than the uptime
      String lan = lanAddress();
      snprintf(b, sizeof b, "Home %s", lan.length() ? lan.c_str() : "joining...");
    }
    spr.setTextColor(0xbdf7);
    spr.drawString(b, 5, 56);
  }
}

static void drawSplash(const char *line) {
  spr.fillSprite(C_BG);
  drawLogo(21, 8);           // 117 px wide: centred on the 160 px screen
  drawEmblem(24, 56, 12);
  spr.setTextDatum(TL_DATUM);
  spr.setTextFont(2);
  spr.setTextColor(TFT_WHITE);
  spr.drawString(line, 44, 48);
  push();
}

static void drawHold(uint32_t held) {
  const char *label;
  uint16_t col;
  if (held >= HOLD_DRIVE_MS) { label = "USB drive mode"; col = C_YELLOW; }
  else if (held >= HOLD_SCREEN_MS) { label = "Screen off"; col = C_PINK; }
  else { label = "Next screen"; col = C_MINT; }
  spr.fillSprite(C_BG);
  spr.setTextDatum(TC_DATUM);
  spr.setTextFont(2);
  spr.setTextColor(TFT_WHITE);
  spr.drawString("Let go for:", 80, 6);
  spr.setTextFont(4);
  spr.setTextColor(col);
  spr.drawString(label, 80, 24);
  // Progress bar with marks at the 3 s and 6 s thresholds.
  int x0 = 8, w = 144, y = 60;
  float f = min(1.0f, held / (float)(HOLD_DRIVE_MS + 500));
  spr.drawRoundRect(x0, y, w, 12, 4, TFT_WHITE);
  spr.fillRoundRect(x0 + 2, y + 2, (int)((w - 4) * f), 8, 3, col);
  for (uint32_t t : {HOLD_SCREEN_MS, HOLD_DRIVE_MS}) {
    int mx = x0 + (int)(w * t / (float)(HOLD_DRIVE_MS + 500));
    spr.drawFastVLine(mx, y - 3, 18, TFT_WHITE);
  }
}

static void drawMessage(const char *big, const char *small, uint16_t col) {
  spr.fillSprite(C_BG);
  spr.setTextDatum(TC_DATUM);
  spr.setTextFont(4);
  spr.setTextColor(col);
  spr.drawString(big, 80, 14);
  spr.setTextFont(2);
  spr.setTextColor(TFT_WHITE);
  spr.drawString(small, 80, 50);
  push();
}

// Which way up the screen is, kept in flash so it survives restarts and USB drive mode.
static bool screenFlipped() {
  Preferences p;
  p.begin("kinternet", true);  // storage name from before the rename, kept so settings survive
  bool f = p.getBool("flip", false);
  p.end();
  return f;
}

static void flipScreen() {
  bool f = !screenFlipped();
  Preferences p;
  p.begin("kinternet", false);
  p.putBool("flip", f);
  p.end();
  if (dispReady) tft.setRotation(f ? 3 : 1);
}

static void displayInit() {
  ledcSetup(BL_CH, 5000, 8);
  ledcAttachPin(PIN_BL, BL_CH);
  lcdLevel = 4;  // settings aren't loaded yet: full until loop() applies the caregiver's choice
  backlight(false);
  tft.init();
  tft.setRotation(screenFlipped() ? 3 : 1);
  tft.fillScreen(TFT_BLACK);
  spr.setColorDepth(16);
  spr.createSprite(160, 80);
  dispReady = true;
  backlight(true);
}


// ---------- USB drive mode ----------
// The S3's USB is full speed (12 Mbit/s), so about 1 MB/s is the most a copy can reach. TinyUSB hands
// us 4 KB at a time and waits until we return, so to get near that:
//  - writes are copied into a 128 KB ring and the USB side carries on at once, while a writer task
//    puts them on the card, joining blocks that follow on from each other into one big card write;
//  - reads fetch 32 KB at a time and serve the next blocks from memory;
//  - the card runs at 40 MHz when it can, dropping to 20 MHz if it ever reports an error.
// Anything still in the ring is written before an eject is acknowledged and before leaving drive mode.
static sdmmc_card_t card;
static sdmmc_host_t sdHost = SDMMC_HOST_DEFAULT();
static USBMSC msc;

constexpr int RING_SLOTS = 32;
constexpr uint32_t SLOT_BYTES = 4096;   // TinyUSB's MSC buffer (fixed in the prebuilt libraries)
constexpr uint32_t READ_AHEAD = 32768;
static uint8_t *ring = nullptr, *readBuf = nullptr;
static uint32_t slotLba[RING_SLOTS], slotCount[RING_SLOTS];
static int nextSlot = 0;                          // used only by the USB side
static QueueHandle_t filledQ;                     // slot numbers waiting to be written, in order
static SemaphoreHandle_t freeSlots;               // counts empty slots
static volatile bool writeFailed = false;
static volatile uint32_t lastWriteMs = 0;
static uint32_t readLba = 0, readCount = 0;       // what readBuf holds (USB side only)

// One card operation, retried once at the slower clock if the card reports an error.
static bool cardIO(bool write, void *buf, uint32_t lba, uint32_t count) {
  for (int attempt = 0; attempt < 2; attempt++) {
    esp_err_t e = write ? sdmmc_write_sectors(&card, buf, lba, count) : sdmmc_read_sectors(&card, buf, lba, count);
    if (e == ESP_OK) return true;
    if (attempt == 0) {
      sdHost.max_freq_khz = SDMMC_FREQ_DEFAULT;
      if (sdmmc_card_init(&sdHost, &card) != ESP_OK) return false;
    }
  }
  return false;
}

static void writerTask(void *) {
  for (;;) {
    uint8_t first;
    xQueueReceive(filledQ, &first, portMAX_DELAY);
    int run = 1;
    uint32_t count = slotCount[first];
    uint8_t next;
    // Join the slots queued right behind this one, if they continue on the card and in the ring.
    while (first + run < RING_SLOTS && xQueuePeek(filledQ, &next, 0) == pdTRUE && next == first + run &&
           slotLba[next] == slotLba[first] + count) {
      xQueueReceive(filledQ, &next, 0);
      count += slotCount[next];
      run++;
    }
    if (!writeFailed && !cardIO(true, ring + first * SLOT_BYTES, slotLba[first], count)) writeFailed = true;
    lastWriteMs = millis();
    for (int i = 0; i < run; i++) xSemaphoreGive(freeSlots);
  }
}

static void drainWrites() {  // wait until everything handed to the writer is on the card
  while (uxSemaphoreGetCount(freeSlots) < RING_SLOTS) vTaskDelay(1);
}

static int32_t mscRead(uint32_t lba, uint32_t offset, void *buffer, uint32_t bufsize) {
  uint32_t ss = card.csd.sector_size;
  if (offset % ss || bufsize % ss) return -1;
  uint32_t start = lba + offset / ss, n = bufsize / ss;
  if (start + n > (uint32_t)card.csd.capacity) return -1;
  if (uxSemaphoreGetCount(freeSlots) < RING_SLOTS) drainWrites();
  if (start < readLba || start + n > readLba + readCount) {
    uint32_t want = std::max<uint32_t>(n, READ_AHEAD / ss);
    want = std::min<uint32_t>(want, (uint32_t)card.csd.capacity - start);
    if (want * ss > READ_AHEAD) {  // bigger than the read-ahead buffer: read it straight through
      readCount = 0;
      return cardIO(false, buffer, start, n) ? (int32_t)bufsize : -1;
    }
    readCount = 0;
    if (!cardIO(false, readBuf, start, want)) return -1;
    readLba = start;
    readCount = want;
  }
  memcpy(buffer, readBuf + (start - readLba) * ss, bufsize);
  return bufsize;
}

static int32_t mscWrite(uint32_t lba, uint32_t offset, uint8_t *buffer, uint32_t bufsize) {
  uint32_t ss = card.csd.sector_size;
  if (offset % ss || bufsize % ss || bufsize > SLOT_BYTES || writeFailed) return -1;
  uint32_t start = lba + offset / ss, n = bufsize / ss;
  if (start < readLba + readCount && start + n > readLba) readCount = 0;  // read-ahead copy is now stale
  xSemaphoreTake(freeSlots, portMAX_DELAY);
  uint8_t i = nextSlot;
  nextSlot = (nextSlot + 1) % RING_SLOTS;
  memcpy(ring + i * SLOT_BYTES, buffer, bufsize);
  slotLba[i] = start;
  slotCount[i] = n;
  xQueueSend(filledQ, &i, portMAX_DELAY);
  return bufsize;
}

static bool mscStartStop(uint8_t, bool start, bool loadEject) {
  if (loadEject && !start) drainWrites();  // the computer is ejecting: everything onto the card first
  return true;
}

[[noreturn]] static void driveMode() {
  displayInit();
  ledSet(255, 160, 0, 4);
  sdHost.max_freq_khz = SDMMC_FREQ_HIGHSPEED;  // used only if the card says it can
  sdmmc_slot_config_t slot = SDMMC_SLOT_CONFIG_DEFAULT();
  slot.width = 4;
  slot.clk = GPIO_NUM_12;
  slot.cmd = GPIO_NUM_16;
  slot.d0 = GPIO_NUM_14;
  slot.d1 = GPIO_NUM_17;
  slot.d2 = GPIO_NUM_21;
  slot.d3 = GPIO_NUM_18;
  slot.flags |= SDMMC_SLOT_FLAG_INTERNAL_PULLUP;
  bool cardOk = sdmmc_host_init() == ESP_OK && sdmmc_host_init_slot(sdHost.slot, &slot) == ESP_OK;
  if (cardOk && sdmmc_card_init(&sdHost, &card) != ESP_OK) {
    sdHost.max_freq_khz = SDMMC_FREQ_DEFAULT;
    cardOk = sdmmc_card_init(&sdHost, &card) == ESP_OK;
  }
  ring = (uint8_t *)heap_caps_malloc(RING_SLOTS * SLOT_BYTES, MALLOC_CAP_DMA);
  readBuf = (uint8_t *)heap_caps_malloc(READ_AHEAD, MALLOC_CAP_DMA);
  filledQ = xQueueCreate(RING_SLOTS, 1);
  freeSlots = xSemaphoreCreateCounting(RING_SLOTS, RING_SLOTS);
  if (!ring || !readBuf || !filledQ || !freeSlots) cardOk = false;
  if (cardOk) {
    xTaskCreatePinnedToCore(writerTask, "sdwrite", 4096, nullptr, 5, nullptr, 1);
    msc.vendorID("kinderwb");  // 8 chars max
    msc.productID("kinderweb SD");
    msc.productRevision("1.0");
    msc.onRead(mscRead);
    msc.onWrite(mscWrite);
    msc.onStartStop(mscStartStop);
    msc.mediaPresent(true);
    msc.begin(card.csd.capacity, card.csd.sector_size);
  }
  USB.productName("kinderweb");
  USBSerial.begin();
  USB.begin();
  if (cardOk) drawMessage("USB DRIVE", "Press button to exit", C_YELLOW);
  else drawMessage("NO SD CARD", "Press button to exit", TFT_RED);

  // Wait for the button to be let go (it was held to get here), then for a press.
  while (digitalRead(PIN_BTN) == LOW) delay(10);
  delay(50);
  uint32_t lastLed = 0;
  for (;;) {
    if (digitalRead(PIN_BTN) == LOW) {
      delay(30);
      if (digitalRead(PIN_BTN) == LOW) {
        drawMessage("Restarting", "Back to kinderweb...", C_MINT);
        delay(400);  // let the host finish any write in flight
        if (freeSlots) drainWrites();
        esp_restart();
      }
    }
    static bool failShown = false;
    if (writeFailed && !failShown) { drawMessage("WRITE ERROR", "Card failed: copy again", TFT_RED); failShown = true; }
    if (millis() - lastLed > 40) {  // amber; orange flicker while writing; red after a card error
      if (writeFailed) ledSet(255, 0, 0, 6);
      else if (millis() - lastWriteMs < 120) ledSet(255, 90, 0, (millis() / 60) % 2 ? 12 : 3);
      else ledSet(255, 160, 0, 4);
      lastLed = millis();
    }
    delay(10);
  }
}

static void enterDriveMode() {
  drawMessage("Saving...", "Switching to USB drive", C_YELLOW);
  state_flush();
  SD_MMC.end();
  bootFlag = DRIVE_MAGIC;
  delay(200);
  esp_restart();
}

// ---------- normal mode ----------
static AsyncWebServer server(80);
static DNSServer dns;

// Home network (off by default): the dongle also joins it, so devices there can open kinderweb
// without switching Wi-Fi. The radio has one channel, so kinderweb's own Wi-Fi moves to the home
// network's channel when it joins. While it can't join we only try every 30 s: each attempt scans
// every channel, which upsets the kinderweb Wi-Fi.
static uint32_t lanTriedAt = 0;
static void lanJoin() {
  WiFi.disconnect(false, false);
  WiFi.begin(S.set.lanSsid, S.set.lanPass[0] ? S.set.lanPass : nullptr);
  lanTriedAt = millis() | 1;
  DBG.printf("[lan] joining '%s'\n", S.set.lanSsid);
}

static void lanApply() {
  if (S.set.lanOn && S.set.lanSsid[0]) {
    WiFi.mode(WIFI_AP_STA);
    WiFi.setAutoReconnect(false);  // we retry ourselves, gently (see above)
    lanJoin();
  } else {
    lanTriedAt = 0;
    WiFi.disconnect(false, false);
    WiFi.mode(WIFI_AP);
    setLanAddress("");
  }
}

// Network scan for the caregiver page's list. Scanning needs the radio's station side, so if the
// home network is off it is switched on for the scan and off again after. It hops channels for a
// couple of seconds, so it only runs when asked.
static volatile bool scanWanted = false;
static bool scanning = false, scanRestoreAp = false;
static uint32_t scanStartedAt = 0;
static String scanResult = "{}";
static portMUX_TYPE scanMux = portMUX_INITIALIZER_UNLOCKED;
static void setScanResult(String s) {
  portENTER_CRITICAL(&scanMux);
  std::swap(scanResult, s);
  portEXIT_CRITICAL(&scanMux);
}
void lanScanStart() { scanWanted = true; setScanResult("{\"scanning\":true}"); }
String lanScanJson() {
  portENTER_CRITICAL(&scanMux);
  String c = scanResult;
  portEXIT_CRITICAL(&scanMux);
  return c;
}

static void scanTick() {
  if (scanWanted && !scanning) {
    scanWanted = false;
    scanRestoreAp = WiFi.getMode() == WIFI_AP;
    if (scanRestoreAp) WiFi.mode(WIFI_AP_STA);
    if (WiFi.scanNetworks(true, false, false, 120) == WIFI_SCAN_FAILED) {
      setScanResult("{\"error\":\"The scan didn't start; try again\"}");
      if (scanRestoreAp && !S.set.lanOn) WiFi.mode(WIFI_AP);
      return;
    }
    scanning = true;
    scanStartedAt = millis();
    return;
  }
  if (!scanning) return;
  // Not WiFi.scanComplete() while it runs: that gives up after 20x the per-channel time (2.4 s),
  // but with our own Wi-Fi up the radio goes back to its channel between scanned ones, so a full
  // scan takes longer. Wait for the done event ourselves, up to 12 s.
  int n;
  if (WiFiGenericClass::getStatusBits() & WIFI_SCAN_DONE_BIT) n = WiFi.scanComplete();
  else if (millis() - scanStartedAt < 12000) return;
  else n = WIFI_SCAN_FAILED;
  scanning = false;
  JsonDocument d;
  if (n < 0) {
    d["error"] = "The scan failed; try again";
  } else {
    // One entry per name, the strongest, strongest first; hidden networks left out.
    JsonArray a = d["networks"].to<JsonArray>();
    std::vector<int> idx;
    for (int i = 0; i < n; i++) {
      String ss = WiFi.SSID(i);
      if (!ss.length() || ss == S.set.ssid) continue;  // not hidden ones, not our own
      bool dup = false;
      for (int &j : idx)
        if (WiFi.SSID(j) == ss) { if (WiFi.RSSI(i) > WiFi.RSSI(j)) j = i; dup = true; break; }
      if (!dup) idx.push_back(i);
    }
    std::sort(idx.begin(), idx.end(), [](int x, int y) { return WiFi.RSSI(x) > WiFi.RSSI(y); });
    for (size_t k = 0; k < idx.size() && k < 25; k++) {
      JsonObject o = a.add<JsonObject>();
      o["ssid"] = WiFi.SSID(idx[k]);
      o["rssi"] = WiFi.RSSI(idx[k]);
      o["open"] = WiFi.encryptionType(idx[k]) == WIFI_AUTH_OPEN;
    }
  }
  WiFi.scanDelete();
  if (scanRestoreAp && !S.set.lanOn) WiFi.mode(WIFI_AP);
  String out;
  serializeJson(d, out);
  setScanResult(out);
}

static void lanTick(uint32_t now) {
  if (lanChangeRequested()) lanApply();
  scanTick();
  if (!S.set.lanOn || scanning) return;  // no join attempts in the middle of a scan
  bool up = WiFi.status() == WL_CONNECTED;
  setLanAddress(up ? WiFi.localIP().toString() : String());
  if (!up && lanTriedAt && now - lanTriedAt > 30000) lanJoin();
}

static void startWifi() {
  IPAddress ip(192, 168, 4, 1), mask(255, 255, 255, 0);
  WiFi.persistent(false);         // settings live on the SD card; don't let the library join on its own
  WiFi.setHostname("kinderweb");  // the name the home router may list it under (set before the mode)
  WiFi.mode(S.set.lanOn && S.set.lanSsid[0] ? WIFI_AP_STA : WIFI_AP);
  WiFi.softAPConfig(ip, ip, mask);
  const char *pass = strlen(S.set.pass) >= 8 ? S.set.pass : nullptr;
  WiFi.softAP(S.set.ssid, pass, 6, 0, 8);
  WiFi.setSleep(false);
  dns.setErrorReplyCode(DNSReplyCode::NoError);
  dns.setTTL(30);
  dns.start(53, "*", ip);
  if (MDNS.begin("kinderweb")) MDNS.addService("http", "tcp", 80);
  if (S.set.lanOn && S.set.lanSsid[0]) lanApply();
  DBG.printf("[wifi] AP '%s' up at %s\n", S.set.ssid, ip.toString().c_str());
}

void setup() {
  pinMode(PIN_BTN, INPUT_PULLUP);
  pinMode(PIN_LED_DI, OUTPUT);
  pinMode(PIN_LED_CI, OUTPUT);
  ledSet(0, 0, 0, 0);

  if (bootFlag == DRIVE_MAGIC) {
    bootFlag = 0;  // any later reset comes back to normal mode
    driveMode();
  }
  bootFlag = 0;
  ledSet(255, 255, 255, 2);  // white while starting up

  USB.productName("kinderweb");
  USBSerial.begin();
  USB.begin();

  displayInit();
  drawSplash("Starting up...");
  state_init();
  startWifi();
  api_begin(server);
  server.begin();
}

// Network-stuck check: every second, hand lwIP's thread a tiny job. If none has run for 20 s the
// network is wedged (pages and ping dead while this loop still runs), so crash on purpose: that
// saves a crash record with every task's stack, for the caregiver page's crash download, and
// restarts the dongle instead of leaving it dead until it's unplugged.
static volatile uint32_t lwipBeatAt = 0;
static void lwipBeat(void *) { lwipBeatAt = millis(); }
static void lwipCheck(uint32_t now) {
  static uint32_t lastAsk = 0;
  if (now - lastAsk < 1000) return;
  lastAsk = now;
  if (!lwipBeatAt) lwipBeatAt = now;  // first call
  tcpip_try_callback(lwipBeat, nullptr);
  // During a big update lwIP's queue stays full of incoming data, so the little job often can't
  // even get in: that is busy, not stuck, so allow far longer then. When the update ends, start
  // the count again; otherwise the quiet spell during the upload would set this off right away.
  static bool wasBusy = false;
  bool busy = updateBusy();
  if (wasBusy && !busy) lwipBeatAt = now;
  wasBusy = busy;
  // Signed: lwIP's thread can note its time just after this loop read the clock, a moment "ahead".
  if ((int32_t)(now - lwipBeatAt) > (busy ? 120000 : 20000)) {
    CRUMB_LOOP(15);
    DBG.println("[net] lwIP thread stuck for 20 s: crashing on purpose for a crash record");
    abort();
  }
}

// Wi-Fi-stuck check, while on the home network: ping the router every 10 s. Once it has answered,
// 90 s without an answer means the Wi-Fi has died under us (it did when memory ran out, with this
// loop and lwIP still running), so crash on purpose for a crash record and a restart. A router that
// never answers pings never arms it.
static esp_ping_handle_t gwPing = nullptr;
static volatile uint32_t gwOkAt = 0;
static void gwPingOk(esp_ping_handle_t, void *) { gwOkAt = millis() | 1; }
static void gwCheck(uint32_t now) {
  CRUMB_LOOP(21);
  bool up = S.set.lanOn && WiFi.status() == WL_CONNECTED;
  CRUMB_LOOP(22);
  if (!up) {
    if (gwPing) { esp_ping_stop(gwPing); esp_ping_delete_session(gwPing); gwPing = nullptr; }
    gwOkAt = 0;
    return;
  }
  if (!gwPing) {
    esp_ping_config_t cfg = ESP_PING_DEFAULT_CONFIG();
    cfg.target_addr.type = IPADDR_TYPE_V4;
    cfg.target_addr.u_addr.ip4.addr = (uint32_t)WiFi.gatewayIP();
    cfg.count = ESP_PING_COUNT_INFINITE;
    cfg.interval_ms = 10000;
    cfg.timeout_ms = 2000;
    cfg.task_stack_size = 3072;
    esp_ping_callbacks_t cbs = {};
    cbs.on_ping_success = gwPingOk;
    CRUMB_LOOP(23);
    if (esp_ping_new_session(&cfg, &cbs, &gwPing) == ESP_OK) esp_ping_start(gwPing);
    else gwPing = nullptr;
  }
  CRUMB_LOOP(24);
  // An update fills lwIP's queue, so pings can't get out: that isn't the router's fault.
  if (gwOkAt && updateBusy()) gwOkAt = now | 1;
  // Pages still going out means the network works: under heavy load pings can go unanswered for a
  // long time (memory for incoming packets runs short), and that is busy, not stuck.
  if (gwOkAt && (int32_t)(now - lastActivityMs()) < 15000) gwOkAt = now | 1;
  // Signed, as the ping's answer can land just after the loop read the clock, a moment "ahead".
  if (gwOkAt && (int32_t)(now - gwOkAt) > 90000) {
    CRUMB_LOOP(25);
    DBG.println("[net] router silent for 90 s: Wi-Fi stuck, crashing on purpose for a crash record");
    abort();
  }
}

void loop() {
  CRUMB_LOOP(1);
  lwipCheck(millis());
  CRUMB_LOOP(2);
  {
    static uint32_t gwAt = 0;
    uint32_t now = millis();
    if (now - gwAt >= 1000) { gwAt = now; gwCheck(now); }
  }
  CRUMB_LOOP(3);
  dns.processNextRequest();
  CRUMB_LOOP(4);

  // Button: act on release, show what will happen while held. A short press waits DOUBLE_MS in
  // case a second one follows: one press is the next screen, two flip the screen over.
  static uint32_t downAt = 0, tapAt = 0;
  static bool down = false, tapPending = false;
  bool pressed = digitalRead(PIN_BTN) == LOW;
  uint32_t now = millis();
  if (pressed && !down) { down = true; downAt = now; }
  uint32_t held = down ? now - downAt : 0;
  auto tap = [] {
    if (!screenOn) { screenOn = true; backlight(true); }
    else screenIdx = nextScreen(screenIdx, false);
  };
  if (!pressed && down) {
    down = false;
  }
  if (!down && held >= 40) {  // released after a real press (shorter blips are contact bounce)
    bool waiting = tapPending;
    tapPending = false;
    if (held >= HOLD_DRIVE_MS) enterDriveMode();
    else if (held >= HOLD_SCREEN_MS) { screenOn = false; backlight(false); }  // a hold cancels a waiting tap
    else if (held >= 40) {
      if (waiting && downAt - tapAt <= DOUBLE_MS) {  // second press began soon after the first
        flipScreen();
        if (!screenOn) { screenOn = true; backlight(true); }
      } else {
        if (waiting) tap();
        tapPending = true;
        tapAt = now;
      }
    }
    lastPressMs = now;
  }
  if (tapPending && !down && now - tapAt > DOUBLE_MS) {
    tapPending = false;
    tap();
  }

  // Home, join QR and address take turns on their own, unless someone pressed the button recently.
  // The status screen only comes up from the button, and the turns carry on from home afterwards.
  static uint32_t shownAt = 0;
  static int lastIdx = -1;
  if (screenIdx != lastIdx) { lastIdx = screenIdx; shownAt = now; }
  if (!down && (!lastPressMs || now - lastPressMs > AUTO_PAUSE_MS) && now - shownAt > SCREEN_DWELL_MS[screenIdx]) {
    screenIdx = screenIdx >= 3 ? 0 : nextScreen(screenIdx, true);
  }

  // Screen, ~5 fps.
  CRUMB_LOOP(50 + screenIdx);
  static uint32_t lastDraw = 0;
  if (now - lastDraw > 200) {
    lastDraw = now;
    if (down && held >= HOLD_SHOW_MS) {
      backlight(true);  // show the bar even if the screen was off
      drawHold(held);
      push();
    } else if (screenOn) {
      drawNormal();
      push();
    } else {
      backlight(false);
    }
  }

  // LED, most important first:
  //   white          restarting (also starting up, set in setup)
  //   purple blink   an update is coming in over Wi-Fi: don't unplug
  //   while held     the colour of what letting go will do: mint next screen, pink screen off,
  //                  yellow USB drive mode (amber in drive mode itself)
  //   red blink      no SD card
  //   blue flash     a page or picture was just sent
  //   green breath   kids are on;  teal breath (slower, dimmer)  nobody is on
  // All scaled by the caregiver's brightness setting. "Off" turns off the blue flash and the
  // breathing; everything from red blink up still shows, dimmed.
  CRUMB_LOOP(6);
  static uint32_t lastLed = 0;
  if (now - lastLed > 40) {
    lastLed = now;
    float breath = 0.5f + 0.5f * sinf(now / 900.0f);
    ledLevel = S.set.led <= 4 ? S.set.led : 2;
    if (S.set.lcd != lcdLevel && S.set.lcd <= 4) { lcdLevel = S.set.lcd; backlight(blOn); }
    if (rebootRequested()) ledSet(255, 255, 255, 4);
    else if (updateBusy()) (now / 125) % 2 ? ledSet(180, 0, 255, 8) : ledSet(0, 0, 0, 0);
    else if (down && held >= HOLD_SHOW_MS) {
      if (held >= HOLD_DRIVE_MS) ledSet(255, 200, 0, 8);
      else if (held >= HOLD_SCREEN_MS) ledSet(255, 60, 160, 8);
      else ledSet(0, 255, 140, 8);
    } else if (!sd_ok()) (now / 500) % 2 ? ledSet(255, 0, 0, 4) : ledSet(0, 0, 0, 0);
    else if (ledLevel == 0) ledSet(0, 0, 0, 0);  // off: no activity flash or breathing
    else if (now - lastActivityMs() < 150) ledSet(80, 160, 255, 10);
    else if (kidsOnline() > 0) ledSet(40, 255, 60, 1 + (uint8_t)(breath * 4));
    else ledSet(0, 200, 160, 1 + (uint8_t)((0.5f + 0.5f * sinf(now / 1800.0f)) * 2));
  }

  CRUMB_LOOP(7);
  static uint32_t lastLan = 0;
  if (now - lastLan > 500) { lastLan = now; lanTick(now); }

  // Persist RAM data every 5 s (only files that changed are written).
  static uint32_t lastFlush = 0;
  if (now - lastFlush > 5000) {
    lastFlush = now;
    CRUMB_LOOP(8);
    state_flush();
    CRUMB_LOOP(9);
    sessions_flush();
  }

  if (rebootRequested()) {
    state_flush();
    sessions_flush();
    delay(300);
    esp_restart();
  }
  CRUMB_LOOP(10);
  delay(2);
}
