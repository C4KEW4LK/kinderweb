#include "state.h"
#include <ArduinoJson.h>
#include <SD_MMC.h>
#include <sys/time.h>
#include "log.h"

State S;
SemaphoreHandle_t stateMux;
static volatile uint8_t dirty = 0;
static bool sdOk = false;
static bool timeKnown = false;

bool sd_ok() { return sdOk; }
void markDirty(uint8_t what) { dirty |= what; }

void copyStr(char *dst, size_t n, const char *src) {
  if (!src) src = "";
  strncpy(dst, src, n - 1);
  dst[n - 1] = 0;
  // Don't leave half a UTF-8 character at the end.
  size_t len = strlen(dst);
  if (len == n - 1) {
    size_t i = len;
    while (i > 0 && (dst[i - 1] & 0xC0) == 0x80) i--;
    if (i > 0 && (dst[i - 1] & 0x80)) {
      uint8_t lead = dst[i - 1];
      size_t need = (lead >= 0xF0) ? 4 : (lead >= 0xE0) ? 3 : 2;
      if (len - (i - 1) < need) dst[i - 1] = 0;
    }
  }
}

uint32_t newId() {
  Lock l;
  markDirty(D_PROFILES);
  return S.set.nextId++;
}

// ---------- clock ----------
bool clockSet() { return timeKnown; }
uint32_t nowEpoch() { return timeKnown ? (uint32_t)time(nullptr) : 0; }

void setClock(uint32_t epoch, int tzOff) {
  if (epoch < 1700000000UL) return;
  uint32_t cur = (uint32_t)time(nullptr);
  if (!timeKnown || (cur > epoch ? cur - epoch : epoch - cur) > 90) {
    timeval tv{(time_t)epoch, 0};
    settimeofday(&tv, nullptr);
    timeKnown = true;
  }
  if (tzOff >= -840 && tzOff <= 840 && tzOff != S.set.tzOff) {
    Lock l;
    S.set.tzOff = tzOff;
    markDirty(D_PROFILES);
  }
}

int localMinutes() {
  if (!timeKnown) return -1;
  int64_t m = (int64_t)nowEpoch() / 60 - S.set.tzOff;
  return (int)(((m % 1440) + 1440) % 1440);
}

int32_t localDay() {
  if (!timeKnown) return (int32_t)(millis() / 86400000UL);
  int64_t m = (int64_t)nowEpoch() / 60 - S.set.tzOff;
  return (int32_t)(m / 1440);
}

Profile *findProfile(uint8_t id) {
  for (auto &p : S.prof) if (p.used && p.id == id) return &p;
  return nullptr;
}

DayStats &stats() {
  int32_t d = localDay();
  if (S.today.day != d) {
    S.yesterday = (S.today.day == d - 1) ? S.today : DayStats{d - 1, 0, 0, 0, 0, 0, 0};
    S.today = DayStats{d, 0, 0, 0, 0, 0, 0};
    markDirty(D_SHARED);
  }
  return S.today;
}

// ---------- defaults ----------
static void defaultMagnets() {
  static const char *extra[] = {"A", "E", "I", "O", "U", "R", "S", "T", "N", "L",
                                "!", "?", "&", "\xE2\x9D\xA4", "\xE2\x98\x85", "\xE2\x98\x80",
                                "\xF0\x9F\x90\xB1", "\xF0\x9F\x8C\x88", "\xF0\x9F\x8D\x95",
                                "\xF0\x9F\x90\xB6", "\xF0\x9F\x8C\x99"};
  S.nmag = 0;
  auto add = [](const char *c) {
    if (S.nmag >= MAX_MAGNETS) return;
    Magnet &m = S.mag[S.nmag];
    copyStr(m.ch, sizeof m.ch, c);
    // Scatter in a loose pile along the bottom of a 1000x700 door.
    int i = S.nmag;
    m.x = 24 + (i % 18) * 52 + (esp_random() % 10);
    m.y = 400 + (i / 18) * 52 + (esp_random() % 8);
    m.col = esp_random() % 6;
    S.nmag++;
  };
  char s[2] = {0, 0};
  for (int r = 0; r < 2; r++)
    for (char c = 'A'; c <= 'Z'; c++) { s[0] = c; add(s); }
  for (char c = '0'; c <= '9'; c++) { s[0] = c; add(s); }
  for (auto e : extra) add(e);
  S.magnetRev++;
}

static void defaults() {
  memset(&S, 0, sizeof S);
  copyStr(S.set.ssid, sizeof S.set.ssid, "kinderweb");
  copyStr(S.set.parentPin, sizeof S.set.parentPin, "1234");
  S.set.openMin = 7 * 60;
  S.set.closeMin = 20 * 60;
  S.set.windDown = 10;
  S.set.led = 2;
  S.set.lcd = 4;
  S.set.nextId = 1;
  defaultMagnets();
  S.today.day = localDay();
  S.yesterday.day = S.today.day - 1;
}

// ---------- SD helpers ----------
// A little buffer in front of File so JSON is written in 1 KB chunks.
class BufPrint : public Print {
 public:
  explicit BufPrint(File &f) : f_(f) {}
  ~BufPrint() { flush(); }
  size_t write(uint8_t c) override {
    buf_[n_++] = c;
    if (n_ == sizeof buf_) flush();
    return 1;
  }
  size_t write(const uint8_t *b, size_t len) override {
    for (size_t i = 0; i < len; i++) write(b[i]);
    return len;
  }
  void flush() override {
    if (n_) { f_.write(buf_, n_); n_ = 0; }
  }

 private:
  File &f_;
  uint8_t buf_[1024];
  size_t n_ = 0;
};

static bool loadDoc(const char *name, JsonDocument &doc) {
  for (int attempt = 0; attempt < 2; attempt++) {
    String path = String("/data/") + name + (attempt ? ".bak" : "");
    File f = SD_MMC.open(path, "r");
    if (!f) continue;
    DeserializationError e = deserializeJson(doc, f);
    f.close();
    if (!e) return true;
    DBG.printf("[state] %s unreadable: %s\n", path.c_str(), e.c_str());
  }
  return false;
}

// Write tmp, then swap it in, keeping the previous copy as .bak.
template <typename Fn>
static bool saveFile(const char *name, Fn writer) {
  String base = String("/data/") + name;
  String tmp = base + ".tmp", bak = base + ".bak";
  File f = SD_MMC.open(tmp, "w");
  if (!f) return false;
  {
    BufPrint bp(f);
    writer(bp);
  }
  f.close();
  SD_MMC.remove(bak);
  if (SD_MMC.exists(base)) SD_MMC.rename(base, bak);
  return SD_MMC.rename(tmp, base);
}

// ---------- load ----------
static void loadProfiles() {
  JsonDocument doc;
  if (!loadDoc("profiles.json", doc)) return;
  JsonObject s = doc["set"];
  copyStr(S.set.ssid, sizeof S.set.ssid, s["ssid"] | "kinderweb");
  if (!strcmp(S.set.ssid, "Kinternet") || !strcmp(S.set.ssid, "Kinderweb")) copyStr(S.set.ssid, sizeof S.set.ssid, "kinderweb");  // old default names
  copyStr(S.set.pass, sizeof S.set.pass, s["pass"] | "");
  S.set.lanOn = s["lan"] | false;
  copyStr(S.set.lanSsid, sizeof S.set.lanSsid, s["lanSsid"] | "");
  copyStr(S.set.lanPass, sizeof S.set.lanPass, s["lanPass"] | "");
  copyStr(S.set.parentPin, sizeof S.set.parentPin, s["ppin"] | "1234");
  S.set.pinChanged = s["pinChanged"] | false;
  S.set.openMin = s["open"] | 420;
  S.set.closeMin = s["close"] | 1200;
  S.set.windDown = s["wind"] | 10;
  S.set.tzOff = s["tz"] | 0;
  S.set.led = min(4, (int)(s["led"] | 2));
  S.set.lcd = min(4, (int)(s["lcd"] | 4));
  S.set.nextId = s["nextId"] | 1;
  int i = 0;
  for (JsonObject o : doc["prof"].as<JsonArray>()) {
    if (i >= MAX_PROFILES) break;
    Profile &p = S.prof[i++];
    p.used = true;
    p.id = o["id"];
    copyStr(p.name, sizeof p.name, o["name"]);
    copyStr(p.pin, sizeof p.pin, o["pin"]);
    copyStr(p.avatar, sizeof p.avatar, o["av"]);
    copyStr(p.color, sizeof p.color, o["col"] | "#ff8a3d");
    p.wings = o["wings"] | W_ALL;
    p.limitMin = o["limit"] | 0;
    p.anyHours = o["anyH"] | false;
    p.usedSec = o["used"] | 0;
    p.usedDay = o["usedDay"] | 0;
    p.lastSeen = o["seen"] | 0;
    p.eggs = o["eggs"] | 0;
    p.stamps = strtoull(o["stamps"] | "0", nullptr, 16);
    p.widgets = o["widgets"] | 0x3F;
    p.lastNoteRead = o["read"] | 0;
    copyStr(p.note, sizeof p.note, o["note"]);
    p.nbp = 0;
    for (JsonObject b : o["bp"].as<JsonArray>()) {
      if (p.nbp >= MAX_BP) break;
      SatchelItem &it = p.bp[p.nbp++];
      copyStr(it.title, sizeof it.title, b["t"]);
      copyStr(it.url, sizeof it.url, b["u"]);
      copyStr(it.icon, sizeof it.icon, b["i"]);
    }
    p.npets = 0;
    for (JsonObject q : o["pets"].as<JsonArray>()) {
      if (p.npets >= MAX_PETS) break;
      Pet &pt = p.pets[p.npets++];
      pt.kind = q["k"];
      copyStr(pt.name, sizeof pt.name, q["n"]);
      pt.fed = q["f"];
      pt.played = q["p"];
      pt.born = q["b"];
    }
  }
}

static void loadNotes() {
  JsonDocument doc;
  if (!loadDoc("notes.json", doc)) return;
  S.nnotes = 0;
  for (JsonObject o : doc.as<JsonArray>()) {
    if (S.nnotes >= MAX_NOTES) break;
    Note &b = S.notes[S.nnotes++];
    b.id = o["id"]; b.ts = o["ts"]; b.from = o["f"]; b.to = o["to"]; b.re = o["re"] | 0;
    copyStr(b.sticker, sizeof b.sticker, o["s"]);
    copyStr(b.text, sizeof b.text, o["t"]);
    copyStr(b.link, sizeof b.link, o["l"] | "");
  }
}

static int hexv(char c) { return c <= '9' ? c - '0' : (c | 32) - 'a' + 10; }

static void loadShared() {
  JsonDocument doc;
  if (!loadDoc("shared.json", doc)) return;
  JsonArray mags = doc["mag"];
  if (mags.size()) {
    S.nmag = 0;
    for (JsonArray m : mags) {
      if (S.nmag >= MAX_MAGNETS) break;
      Magnet &g = S.mag[S.nmag++];
      copyStr(g.ch, sizeof g.ch, m[0]);
      g.x = m[1]; g.y = m[2]; g.col = m[3];
    }
  }
  const char *hx = doc["bubbles"] | "";
  if (strlen(hx) == NUM_BUBBLES / 4)
    for (int i = 0; i < NUM_BUBBLES / 8; i++) S.bubbles[i] = hexv(hx[2 * i]) << 4 | hexv(hx[2 * i + 1]);
  S.sheets = doc["sheets"] | 0;
  auto rd = [](JsonObject o, DayStats &d) {
    d.day = o["day"]; d.notes = o["notes"]; d.adopts = o["adopts"]; d.pops = o["pops"];
    d.creations = o["made"]; d.magnets = o["magnets"]; d.eggs = o["eggs"];
  };
  rd(doc["today"], S.today);
  rd(doc["yday"], S.yesterday);
}

static void loadGallery() {
  JsonDocument doc;
  if (!loadDoc("gallery.json", doc)) return;
  S.ngal = 0;
  for (JsonObject o : doc.as<JsonArray>()) {
    if (S.ngal >= MAX_GALLERY) break;
    GalleryItem &g = S.gal[S.ngal++];
    g.id = o["id"]; g.ts = o["ts"]; g.size = o["sz"]; g.owner = o["o"];
    copyStr(g.kind, sizeof g.kind, o["k"]);
    copyStr(g.title, sizeof g.title, o["t"]);
    copyStr(g.ext, sizeof g.ext, o["x"]);
  }
}

// ---------- save ----------
static void saveProfiles() {
  saveFile("profiles.json", [](Print &out) {
    JsonDocument d;
    d["ssid"] = S.set.ssid; d["pass"] = S.set.pass; d["ppin"] = S.set.parentPin;
    d["lan"] = S.set.lanOn; d["lanSsid"] = S.set.lanSsid; d["lanPass"] = S.set.lanPass;
    d["pinChanged"] = S.set.pinChanged; d["open"] = S.set.openMin; d["close"] = S.set.closeMin;
    d["wind"] = S.set.windDown; d["tz"] = S.set.tzOff; d["led"] = S.set.led; d["lcd"] = S.set.lcd; d["nextId"] = S.set.nextId;
    out.print("{\"set\":");
    serializeJson(d, out);
    out.print(",\"prof\":[");
    bool first = true;
    for (auto &p : S.prof) {
      if (!p.used) continue;
      JsonDocument o;
      o["id"] = p.id; o["name"] = p.name; o["pin"] = p.pin; o["av"] = p.avatar; o["col"] = p.color;
      o["wings"] = p.wings; o["limit"] = p.limitMin; o["used"] = p.usedSec; o["usedDay"] = p.usedDay;
      o["seen"] = p.lastSeen; o["eggs"] = p.eggs; o["widgets"] = p.widgets; o["read"] = p.lastNoteRead;
      o["note"] = p.note;
      if (p.anyHours) o["anyH"] = true;
      char st[17]; snprintf(st, sizeof st, "%llx", (unsigned long long)p.stamps); o["stamps"] = st;
      JsonArray bp = o["bp"].to<JsonArray>();
      for (int i = 0; i < p.nbp; i++) {
        JsonObject b = bp.add<JsonObject>();
        b["t"] = p.bp[i].title; b["u"] = p.bp[i].url; b["i"] = p.bp[i].icon;
      }
      JsonArray pets = o["pets"].to<JsonArray>();
      for (int i = 0; i < p.npets; i++) {
        JsonObject q = pets.add<JsonObject>();
        q["k"] = p.pets[i].kind; q["n"] = p.pets[i].name; q["f"] = p.pets[i].fed;
        q["p"] = p.pets[i].played; q["b"] = p.pets[i].born;
      }
      if (!first) out.print(',');
      first = false;
      serializeJson(o, out);
    }
    out.print("]}");
  });
}

static void saveNotes() {
  saveFile("notes.json", [](Print &out) {
    out.print('[');
    for (int i = 0; i < S.nnotes; i++) {
      JsonDocument o;
      Note &b = S.notes[i];
      o["id"] = b.id; o["ts"] = b.ts; o["f"] = b.from; o["to"] = b.to; o["s"] = b.sticker; o["t"] = b.text;
      if (b.link[0]) o["l"] = b.link;
      if (b.re) o["re"] = b.re;
      if (i) out.print(',');
      serializeJson(o, out);
    }
    out.print(']');
  });
}

static void saveShared() {
  saveFile("shared.json", [](Print &out) {
    out.print("{\"mag\":[");
    for (int i = 0; i < S.nmag; i++) {
      JsonDocument a;
      a.add(S.mag[i].ch); a.add(S.mag[i].x); a.add(S.mag[i].y); a.add(S.mag[i].col);
      if (i) out.print(',');
      serializeJson(a, out);
    }
    out.print("],\"bubbles\":\"");
    for (int i = 0; i < NUM_BUBBLES / 8; i++) out.printf("%02x", S.bubbles[i]);
    out.printf("\",\"sheets\":%lu", (unsigned long)S.sheets);
    auto wr = [&](const char *k, DayStats &d) {
      out.printf(",\"%s\":{\"day\":%ld,\"notes\":%u,\"adopts\":%u,\"pops\":%u,\"made\":%u,\"magnets\":%u,\"eggs\":%u}",
                 k, (long)d.day, d.notes, d.adopts, d.pops, d.creations, d.magnets, d.eggs);
    };
    wr("today", S.today);
    wr("yday", S.yesterday);
    out.print('}');
  });
}

static void saveGallery() {
  saveFile("gallery.json", [](Print &out) {
    out.print('[');
    for (int i = 0; i < S.ngal; i++) {
      JsonDocument o;
      GalleryItem &g = S.gal[i];
      o["id"] = g.id; o["ts"] = g.ts; o["sz"] = g.size; o["o"] = g.owner;
      o["k"] = g.kind; o["t"] = g.title; o["x"] = g.ext;
      if (i) out.print(',');
      serializeJson(o, out);
    }
    out.print(']');
  });
}

// ---------- public ----------
void state_init() {
  stateMux = xSemaphoreCreateRecursiveMutex();
  defaults();
  SD_MMC.setPins(12, 16, 14, 17, 21, 18);  // CLK, CMD, D0..D3
  // 8 files open at once, not the default 5: a page being sent keeps its file open, a browser
  // fetches 6 at a time, and when none is free the server answers 404. Each costs ~4 KB of RAM,
  // which is short (see the web server's PATCHED.md), so not more.
  sdOk = SD_MMC.begin("/sdcard", false, false, 20000, 8);
  if (!sdOk) {
    DBG.println("[state] SD card not found: running from RAM only");
    return;
  }
  SD_MMC.mkdir("/data");
  SD_MMC.mkdir("/data/gallery");
  SD_MMC.mkdir("/www/media");
  SD_MMC.mkdir("/www/media/family");
  SD_MMC.mkdir("/www/media/sky");
  SD_MMC.mkdir("/www/games");
  loadProfiles();
  loadNotes();
  loadShared();
  loadGallery();
  DBG.printf("[state] loaded: %d notes, %d magnets, %d gallery\n", S.nnotes, S.nmag, S.ngal);
}

void state_flush() {
  if (!dirty || !sdOk) return;
  uint8_t d;
  {
    Lock l;
    d = dirty;
    dirty = 0;
    // Saving holds the lock so a snapshot is consistent; each file is small.
    if (d & D_PROFILES) saveProfiles();
    if (d & D_BUZZ) saveNotes();
    if (d & D_SHARED) saveShared();
    if (d & D_GALLERY) saveGallery();
  }
}
