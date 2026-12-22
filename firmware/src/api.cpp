// HTTP side of kinderweb: captive portal, static pages from SD, and the JSON
// API that the pages talk to. Small POST bodies are form-encoded, so the
// web server parses them into params; uploads stream straight to SD.
#include "api.h"
#include <ArduinoJson.h>
#include <WiFi.h>
#include <SD_MMC.h>
#include <Update.h>
#include <esp_ota_ops.h>
#include <sys/stat.h>
#include <dirent.h>
#include <string>
#include "esp_core_dump.h"
#include "esp_flash.h"
#include <Preferences.h>
#include <esp_rom_crc.h>
#include "esp32s3/rom/miniz.h"  // the ROM's inflater
#include <algorithm>
#include <memory>
#include <vector>
#include "log.h"
#include "rescue_page.h"
#include "state.h"
#include "build_stamp.h"

static const char *resetText();
static const char *lanStatusText();

static uint32_t lastActivity = 0;
static bool rebootFlag = false;
uint32_t lastActivityMs() { return lastActivity; }
bool rebootRequested() { return rebootFlag; }
static volatile bool lanChange = false;
bool lanChangeRequested() { bool c = lanChange; lanChange = false; return c; }
static String lanIp;  // kept by main.cpp's loop, read when checking a request's Host
static portMUX_TYPE lanMux = portMUX_INITIALIZER_UNLOCKED;
RTC_NOINIT_ATTR volatile uint32_t crumbLoop, crumbNet, crumbLoopAt, crumbNetAt;
RTC_NOINIT_ATTR static volatile uint32_t crumbMagic;
static uint32_t lastCrumbLoop, lastCrumbNet, lastCrumbLoopAt, lastCrumbNetAt;  // where they were when the last run ended

String lanAddress() {
  portENTER_CRITICAL(&lanMux);
  String c = lanIp;
  portEXIT_CRITICAL(&lanMux);
  return c;
}
void setLanAddress(const String &ip) {
  if (ip == lanAddress()) return;
  String copy = ip;
  portENTER_CRITICAL(&lanMux);
  std::swap(lanIp, copy);
  portEXIT_CRITICAL(&lanMux);
}

// ---------- sessions ----------
struct Session { char tok[17]; uint8_t pid; uint32_t beatMs; bool active; };
static Session kidSess[24];
static Session parentSess[8];
constexpr int NKID = sizeof kidSess / sizeof *kidSess, NPAR = sizeof parentSess / sizeof *parentSess;
static volatile bool sessDirty = false;  // a sign-in started or ended: sessions_flush() saves them
static uint32_t acceptedIp[16];
static int acceptedN = 0;
struct Throttle { uint8_t fails; uint32_t until; };
static Throttle kidThrottle[256], parentThrottle;

static void newToken(char *out) {
  for (int i = 0; i < 16; i++) out[i] = "0123456789abcdef"[esp_random() & 15];
  out[16] = 0;
}

static String cookie(AsyncWebServerRequest *r, const char *name) {
  if (!r->hasHeader("Cookie")) return "";
  String c = r->header("Cookie");
  String key = String(name) + "=";
  int i = 0;
  while ((i = c.indexOf(key, i)) >= 0) {
    if (i == 0 || c[i - 1] == ' ' || c[i - 1] == ';') {
      int e = c.indexOf(';', i);
      return c.substring(i + key.length(), e < 0 ? c.length() : e);
    }
    i += key.length();
  }
  return "";
}

static Session *findSess(Session *arr, int n, const String &tok) {
  if (tok.length() != 16) return nullptr;
  for (int i = 0; i < n; i++)
    if (arr[i].active && tok == arr[i].tok) return &arr[i];
  return nullptr;
}

static Session *openSess(Session *arr, int n, uint8_t pid) {
  Session *slot = &arr[0];
  for (int i = 0; i < n; i++) {
    if (!arr[i].active) { slot = &arr[i]; break; }
    if (arr[i].beatMs < slot->beatMs) slot = &arr[i];  // evict the stalest
  }
  newToken(slot->tok);
  slot->pid = pid;
  slot->beatMs = millis();
  slot->active = true;
  sessDirty = true;
  return slot;
}

// The caller must hold Lock while using the returned profile.
static Profile *kid(AsyncWebServerRequest *r, Session **out = nullptr) {
  Session *s = findSess(kidSess, 24, cookie(r, "kn"));
  if (!s) return nullptr;
  Profile *p = findProfile(s->pid);
  if (!p) { s->active = false; sessDirty = true; return nullptr; }
  if (out) *out = s;
  return p;
}

static bool parent(AsyncWebServerRequest *r) {
  return findSess(parentSess, NPAR, cookie(r, "kp")) != nullptr;
}

int kidsOnline() {
  uint8_t seen[MAX_PROFILES];
  int n = 0;
  uint32_t now = millis();
  for (auto &s : kidSess) {
    if (!s.active || !s.beatMs || now - s.beatMs > 60000) continue;  // beatMs 0: restored, not seen yet
    bool dup = false;
    for (int i = 0; i < n; i++) dup |= seen[i] == s.pid;
    if (!dup && n < MAX_PROFILES) seen[n++] = s.pid;
  }
  return n;
}

static bool pidOnline(uint8_t pid) {
  for (auto &s : kidSess)
    if (s.active && s.beatMs && s.pid == pid && millis() - s.beatMs < 60000) return true;
  return false;
}

// Sign-ins survive a restart (an update, a replug): the tokens are kept in flash. Only sign-ins and
// sign-outs write it, never heartbeats, so the flash barely wears.
struct SavedSess { char tok[17]; uint8_t pid; bool active; };
static void sessLoad() {
  Preferences pr;
  if (!pr.begin("kn-sess", true)) return;
  SavedSess k[NKID], q[NPAR];
  bool okK = pr.getBytes("kid", k, sizeof k) == sizeof k, okP = pr.getBytes("par", q, sizeof q) == sizeof q;
  pr.end();
  auto put = [](Session *arr, SavedSess *src, int n) {
    for (int i = 0; i < n; i++) {
      memcpy(arr[i].tok, src[i].tok, sizeof arr[i].tok);
      arr[i].tok[16] = 0;
      arr[i].pid = src[i].pid;
      arr[i].active = src[i].active && strlen(arr[i].tok) == 16;
      arr[i].beatMs = 0;  // not online until it checks in; first to go if the slots fill up
    }
  };
  if (okK) put(kidSess, k, NKID);
  if (okP) put(parentSess, q, NPAR);
}

void sessions_flush() {
  if (!sessDirty) return;
  sessDirty = false;
  SavedSess k[NKID], q[NPAR];
  {
    Lock l;
    auto get = [](SavedSess *dst, Session *arr, int n) {
      for (int i = 0; i < n; i++) { memcpy(dst[i].tok, arr[i].tok, sizeof dst[i].tok); dst[i].pid = arr[i].pid; dst[i].active = arr[i].active; }
    };
    get(k, kidSess, NKID);
    get(q, parentSess, NPAR);
  }
  Preferences pr;
  if (!pr.begin("kn-sess", false)) return;
  pr.putBytes("kid", k, sizeof k);
  pr.putBytes("par", q, sizeof q);
  pr.end();
}

// ---------- helpers ----------
static String P(AsyncWebServerRequest *r, const char *k) {
  if (r->hasParam(k, true)) return r->getParam(k, true)->value();
  if (r->hasParam(k)) return r->getParam(k)->value();
  return "";
}
static long PI_(AsyncWebServerRequest *r, const char *k, long def = 0) {
  String v = P(r, k);
  return v.length() ? v.toInt() : def;
}

static void sendJson(AsyncWebServerRequest *r, JsonDocument &d, int code = 200) {
  String s;
  serializeJson(d, s);
  AsyncWebServerResponse *res = r->beginResponse(code, "application/json", s);
  res->addHeader("Cache-Control", "no-store");
  r->send(res);
}
static void ok(AsyncWebServerRequest *r) { r->send(200, "application/json", "{\"ok\":true}"); }
static void err(AsyncWebServerRequest *r, int code, const char *msg) {
  JsonDocument d;
  d["error"] = msg;
  sendJson(r, d, code);
}

static void clockFrom(AsyncWebServerRequest *r) {
  String t = P(r, "t");
  if (t.length() >= 10) setClock((uint32_t)(atoll(t.c_str()) / 1000), PI_(r, "tz", S.set.tzOff));
}

static bool safeName(const String &s) {
  if (!s.length() || s.length() > 80 || s.indexOf("..") >= 0 || s[0] == '.') return false;
  for (char c : s)
    if (!(isalnum((unsigned char)c) || c == '.' || c == '_' || c == '-' || c == ' ')) return false;
  return true;
}

static String cleanName(String s) {
  String o;
  for (char c : s) o += (isalnum((unsigned char)c) || c == '.' || c == '-') ? c : '_';
  while (o.startsWith(".")) o.remove(0, 1);
  if (o.length() > 60) o = o.substring(o.length() - 60);
  return o.length() ? o : "file";
}

static const char *mimeFor(const String &p) {
  String l = p;
  l.toLowerCase();
  struct { const char *ext, *type; } map[] = {
      {".html", "text/html"}, {".htm", "text/html"}, {".css", "text/css"}, {".js", "application/javascript"},
      {".json", "application/json"}, {".png", "image/png"}, {".jpg", "image/jpeg"}, {".jpeg", "image/jpeg"},
      {".gif", "image/gif"}, {".webp", "image/webp"}, {".svg", "image/svg+xml"}, {".mp4", "video/mp4"},
      {".m4v", "video/mp4"}, {".mov", "video/quicktime"}, {".webm", "video/webm"}, {".mp3", "audio/mpeg"},
      {".m4a", "audio/mp4"}, {".ogg", "audio/ogg"}, {".wav", "audio/wav"}, {".txt", "text/plain"}};
  for (auto &m : map)
    if (l.endsWith(m.ext)) return m.type;
  return "application/octet-stream";
}

// Serve a file with HTTP Range support (iOS will not play video without it).
static void serveRange(AsyncWebServerRequest *r, const String &path) {
  File f = SD_MMC.open(path, "r");
  if (!f || f.isDirectory()) { r->send(404, "text/plain", "not found"); return; }
  size_t size = f.size(), start = 0, end = size ? size - 1 : 0;
  bool partial = false;
  if (r->hasHeader("Range") && size) {
    String rg = r->header("Range");
    if (rg.startsWith("bytes=")) {
      int dash = rg.indexOf('-');
      String a = rg.substring(6, dash), b = rg.substring(dash + 1);
      if (a.length()) {
        start = a.toInt();
        if (b.length()) end = b.toInt();
      } else if (b.length()) {
        size_t n = b.toInt();
        start = n >= size ? 0 : size - n;
      }
      if (end >= size) end = size - 1;
      if (start > end) {
        AsyncWebServerResponse *res = r->beginResponse(416, "text/plain", "");
        res->addHeader("Content-Range", "bytes */" + String(size));
        r->send(res);
        return;
      }
      partial = true;
    }
  }
  size_t len = size ? end - start + 1 : 0;
  f.seek(start);
  auto fp = std::make_shared<File>(f);
  AsyncWebServerResponse *res = r->beginResponse(
      mimeFor(path), len, [fp, len](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
        if (index >= len) return 0;
        size_t want = std::min(maxLen, len - index);
        return fp->read(buf, want);
      });
  if (partial) {
    res->setCode(206);
    res->addHeader("Content-Range", "bytes " + String(start) + "-" + String(end) + "/" + String(size));
  }
  res->addHeader("Accept-Ranges", "bytes");
  res->addHeader("Cache-Control", "max-age=3600");
  r->send(res);
}

// ---------- captive portal ----------
static bool ourHost(const String &h) {
  String host = h;
  int colon = host.indexOf(':');
  if (colon >= 0) host = host.substring(0, colon);
  host.toLowerCase();
  if (host == KN_HOST || host == "192.168.4.1" || host == "kinderweb.local" || host.length() == 0) return true;
  // On the home network: by address, or by the bare name some routers hand out
  if (host == "kinderweb") return true;
  String lan = lanAddress();
  return lan.length() && host == lan;
}

static bool accepted(uint32_t ip) {
  for (int i = 0; i < acceptedN; i++) if (acceptedIp[i] == ip) return true;
  return false;
}

// Every request for a name that isn't ours lands here. Phones probe a known
// URL when they join Wi-Fi: until a kinderweb page has been opened on the device we send them
// to the home page (which pops up the sign-in sheet showing kinderweb); afterwards we answer the
// probe the way the OS expects, so it treats the network as online and stays joined.
class CaptiveHandler : public AsyncWebHandler {
 public:
  bool canHandle(AsyncWebServerRequest *r) override {
    // This handler is asked first about every request, so it is where we tell
    // the library which headers to keep: it drops any it wasn't told about.
    r->addInterestingHeader("Cookie");
    r->addInterestingHeader("Range");
    return !ourHost(r->host());
  }
  void handleRequest(AsyncWebServerRequest *r) override {
    String u = r->url();
    String h = r->host();
    uint32_t ip = (uint32_t)r->client()->remoteIP();
    bool probe = u.endsWith("generate_204") || u.endsWith("gen_204") || u.endsWith("hotspot-detect.html") ||
                 u.endsWith("connecttest.txt") || u.endsWith("ncsi.txt") || u.endsWith("success.txt") ||
                 u.endsWith("canonical.html") || h.indexOf("captive.apple.com") >= 0;
    if (probe && accepted(ip)) {
      if (u.endsWith("204")) r->send(204);
      else if (u.endsWith("connecttest.txt")) r->send(200, "text/plain", "Microsoft Connect Test");
      else if (u.endsWith("ncsi.txt")) r->send(200, "text/plain", "Microsoft NCSI");
      else if (u.endsWith("success.txt")) r->send(200, "text/plain", "success\n");
      else if (u.endsWith("canonical.html"))
        r->send(200, "text/html",
                "<meta http-equiv=\"refresh\" content=\"0;url=https://support.mozilla.org/kb/captive-portal\"/>");
      else r->send(200, "text/html", "<HTML><HEAD><TITLE>Success</TITLE></HEAD><BODY>Success</BODY></HTML>");
      return;
    }
    r->redirect("http://" KN_HOST "/");
  }
  bool isRequestHandlerTrivial() override { return true; }
};

// ---------- time rules ----------
struct Allow { const char *mode; long leftSec; const char *why; };

static Allow allowance(Profile &p) {
  long left = -1;
  const char *why = "";
  int lm = localMinutes();
  if (!p.anyHours && lm >= 0 && S.set.openMin != S.set.closeMin) {
    int o = S.set.openMin, c = S.set.closeMin;
    bool in = o < c ? (lm >= o && lm < c) : (lm >= o || lm < c);
    if (!in) return {"closed", 0, "hours"};
    left = (long)((c - lm + 1440) % 1440) * 60 - (nowEpoch() % 60);
    why = "hours";
  }
  if (p.limitMin) {
    long l = (long)p.limitMin * 60 - (long)p.usedSec;
    if (l <= 0) return {"closed", 0, "limit"};
    if (left < 0 || l < left) { left = l; why = "limit"; }
  }
  if (left >= 0 && left <= (long)S.set.windDown * 60) return {"warn", left, why};
  return {"ok", left, why};
}

static void rollDay(Profile &p) {
  int32_t d = localDay();
  if (p.usedDay != d) { p.usedDay = d; p.usedSec = 0; markDirty(D_PROFILES); }
}

// ---------- JSON builders ----------
static void profileJson(JsonObject o, Profile &p, bool full) {
  o["id"] = p.id; o["name"] = p.name; o["avatar"] = p.avatar; o["color"] = p.color;
  if (!full) return;
  o["wings"] = p.wings; o["widgets"] = p.widgets; o["note"] = p.note; o["eggs"] = p.eggs;
  char st[17]; snprintf(st, sizeof st, "%llx", (unsigned long long)p.stamps); o["stamps"] = st;
  JsonArray bp = o["satchel"].to<JsonArray>();
  for (int i = 0; i < p.nbp; i++) {
    JsonObject b = bp.add<JsonObject>();
    b["title"] = p.bp[i].title; b["url"] = p.bp[i].url; b["icon"] = p.bp[i].icon;
  }
  JsonArray pets = o["pets"].to<JsonArray>();
  for (int i = 0; i < p.npets; i++) {
    JsonObject q = pets.add<JsonObject>();
    q["kind"] = p.pets[i].kind; q["name"] = p.pets[i].name;
    q["fed"] = p.pets[i].fed; q["played"] = p.pets[i].played; q["born"] = p.pets[i].born;
  }
}

static bool visible(Note &b, uint8_t me) { return b.to == 0 || b.to == me || b.from == me; }

// ---------- kid API ----------
static void apiMe(AsyncWebServerRequest *r) {
  clockFrom(r);
  JsonDocument d;
  {
    Lock l;
    Session *s;
    Profile *p = kid(r, &s);
    if (!p) { err(r, 401, "login"); return; }
    rollDay(*p);
    Allow a = allowance(*p);
    uint32_t now = millis();
    uint32_t dt = (now - s->beatMs) / 1000;
    if (strcmp(a.mode, "closed") != 0 && dt > 0 && dt < 90) { p->usedSec += dt; markDirty(D_PROFILES); }
    s->beatMs = now - ((now - s->beatMs) % 1000);
    p->lastSeen = nowEpoch();
    profileJson(d.to<JsonObject>(), *p, true);
    d["mode"] = a.mode;
    d["left"] = a.leftSec;
    d["why"] = a.why;
    d["windDown"] = S.set.windDown;
    d["now"] = nowEpoch();
    d["day"] = localDay();
    int unread = 0;
    for (int i = 0; i < S.nnotes; i++)
      if (visible(S.notes[i], p->id) && S.notes[i].from != p->id && S.notes[i].id > p->lastNoteRead) unread++;
    d["unread"] = unread;
    d["magnetRev"] = S.magnetRev;
    d["bubblesRev"] = S.bubblesRev;
    JsonArray kids = d["kids"].to<JsonArray>();
    for (auto &q : S.prof) {
      if (!q.used) continue;
      JsonObject k = kids.add<JsonObject>();
      profileJson(k, q, false);
      k["online"] = pidOnline(q.id);
    }
  }
  sendJson(r, d);
}

static void apiProfiles(AsyncWebServerRequest *r) {
  JsonDocument d;
  JsonArray a = d.to<JsonArray>();
  {
    Lock l;
    for (auto &p : S.prof)
      if (p.used) profileJson(a.add<JsonObject>(), p, false);
  }
  sendJson(r, d);
}

static void apiLogin(AsyncWebServerRequest *r) {
  clockFrom(r);
  uint8_t id = PI_(r, "id");
  String pin = P(r, "pin");
  Lock l;
  Profile *p = findProfile(id);
  if (!p) { err(r, 404, "no such kid"); return; }
  Throttle &t = kidThrottle[id];
  if (millis() < t.until) { err(r, 429, "wait"); return; }
  if (pin != p->pin) {
    if (++t.fails >= 5) { t.fails = 0; t.until = millis() + 30000; }
    err(r, 403, "wrong pin");
    return;
  }
  t.fails = 0;
  Session *s = openSess(kidSess, 24, id);
  AsyncWebServerResponse *res = r->beginResponse(200, "application/json", "{\"ok\":true}");
  res->addHeader("Set-Cookie", String("kn=") + s->tok + "; Path=/; Max-Age=31536000; SameSite=Lax");
  r->send(res);
}

static void apiLogout(AsyncWebServerRequest *r) {
  Lock l;
  if (Session *s = findSess(kidSess, 24, cookie(r, "kn"))) { s->active = false; sessDirty = true; }
  AsyncWebServerResponse *res = r->beginResponse(200, "application/json", "{\"ok\":true}");
  res->addHeader("Set-Cookie", "kn=; Path=/; Max-Age=0");
  r->send(res);
}

static void apiAccept(AsyncWebServerRequest *r) {
  uint32_t ip = (uint32_t)r->client()->remoteIP();
  if (!accepted(ip)) {
    if (acceptedN < 16) acceptedIp[acceptedN++] = ip;
    else { memmove(acceptedIp, acceptedIp + 1, 15 * 4); acceptedIp[15] = ip; }
  }
  ok(r);
}

static void apiSatchel(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  String op = P(r, "op"), url = P(r, "url");
  int found = -1;
  for (int i = 0; i < p->nbp; i++) if (url == p->bp[i].url) found = i;
  if (op == "add" && found < 0) {
    if (p->nbp >= MAX_BP) { err(r, 409, "satchel full"); return; }
    SatchelItem &b = p->bp[p->nbp++];
    copyStr(b.title, sizeof b.title, P(r, "title").c_str());
    copyStr(b.url, sizeof b.url, url.c_str());
    copyStr(b.icon, sizeof b.icon, P(r, "icon").c_str());
  } else if (op == "del" && found >= 0) {
    memmove(&p->bp[found], &p->bp[found + 1], (p->nbp - found - 1) * sizeof(SatchelItem));
    p->nbp--;
  }
  markDirty(D_PROFILES);
  ok(r);
}

static void apiWidgets(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  if (r->hasParam("widgets", true)) p->widgets = PI_(r, "widgets");
  if (r->hasParam("note", true)) copyStr(p->note, sizeof p->note, P(r, "note").c_str());
  markDirty(D_PROFILES);
  ok(r);
}

// Passport: the first visit to each site stamps it.
static void apiStamp(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  int n = PI_(r, "n", -1);
  if (n < 0 || n > 63) { err(r, 400, "bad"); return; }
  bool fresh = !(p->stamps & (1ULL << n));
  if (fresh) { p->stamps |= 1ULL << n; markDirty(D_PROFILES); }
  JsonDocument d;
  d["fresh"] = fresh;
  char st[17]; snprintf(st, sizeof st, "%llx", (unsigned long long)p->stamps); d["stamps"] = st;
  sendJson(r, d);
}

static void apiEgg(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  int n = PI_(r, "n", -1);
  if (n < 0 || n > 31) { err(r, 400, "bad"); return; }
  bool fresh = !(p->eggs & (1UL << n));
  if (fresh) { p->eggs |= 1UL << n; stats().eggs++; markDirty(D_PROFILES | D_SHARED); }
  JsonDocument d;
  d["fresh"] = fresh;
  d["eggs"] = p->eggs;
  sendJson(r, d);
}

static void apiPet(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  if (!(p->wings & W_PETS)) { err(r, 403, "pets off"); return; }
  String op = P(r, "op");
  int k = PI_(r, "kind", -1);
  if (k < 0 || k > 15) { err(r, 400, "bad kind"); return; }
  Pet *pet = nullptr;
  int idx = -1;
  for (int i = 0; i < p->npets; i++) if (p->pets[i].kind == k) { pet = &p->pets[i]; idx = i; }
  uint32_t now = nowEpoch();
  if (op == "adopt") {
    if (!pet) {
      if (p->npets >= MAX_PETS) { err(r, 409, "full"); return; }
      pet = &p->pets[p->npets++];
      pet->kind = k;
      copyStr(pet->name, sizeof pet->name, P(r, "name").c_str());
      pet->fed = pet->played = pet->born = now;
      stats().adopts++;
      markDirty(D_SHARED);
    }
  } else if (!pet) {
    err(r, 404, "not yours"); return;
  } else if (op == "feed") pet->fed = now;
  else if (op == "play") pet->played = now;
  else if (op == "name") copyStr(pet->name, sizeof pet->name, P(r, "name").c_str());
  else if (op == "release") {
    memmove(&p->pets[idx], &p->pets[idx + 1], (p->npets - idx - 1) * sizeof(Pet));
    p->npets--;
  }
  markDirty(D_PROFILES);
  ok(r);
}

static void notesJson(JsonArray a, uint8_t me, uint32_t since, bool all) {
  int start = S.nnotes > 80 ? S.nnotes - 80 : 0;
  for (int i = start; i < S.nnotes; i++) {
    Note &b = S.notes[i];
    if (b.id <= since || (!all && !visible(b, me))) continue;
    JsonObject o = a.add<JsonObject>();
    o["id"] = b.id; o["ts"] = b.ts; o["from"] = b.from; o["to"] = b.to;
    o["sticker"] = b.sticker; o["text"] = b.text;
    if (b.link[0]) o["link"] = b.link;
    if (b.re) o["re"] = b.re;
  }
}

static void apiNotesGet(AsyncWebServerRequest *r) {
  JsonDocument d;
  {
    Lock l;
    Profile *p = kid(r);
    if (!p) { err(r, 401, "login"); return; }
    if (!(p->wings & W_NOTES)) { err(r, 403, "pinboard is off"); return; }
    notesJson(d["msgs"].to<JsonArray>(), p->id, PI_(r, "since"), false);
    uint32_t last = S.nnotes ? S.notes[S.nnotes - 1].id : 0;
    // The home page's preview (peek) doesn't count as reading them.
    if (!r->hasParam("peek") && last > p->lastNoteRead) { p->lastNoteRead = last; markDirty(D_PROFILES); }
  }
  sendJson(r, d);
}

// A shared link: empty, "s:" and a page's catalog id, or "g:" and an artwork's number.
static bool validLink(const String &l) {
  if (!l.length()) return true;
  if (l.length() < 3 || l.length() >= sizeof(Note::link) || l[1] != ':' || (l[0] != 's' && l[0] != 'g')) return false;
  for (size_t i = 2; i < l.length(); i++) {
    char c = l[i];
    bool ok = (c >= '0' && c <= '9') || (l[0] == 's' && ((c >= 'a' && c <= 'z') || c == '-'));
    if (!ok) return false;
  }
  return true;
}

static void apiNotesPost(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  if (!(p->wings & W_NOTES)) { err(r, 403, "pinboard is off"); return; }
  String text = P(r, "text"), sticker = P(r, "sticker"), link = P(r, "link");
  text.trim();
  if (!validLink(link)) { err(r, 400, "bad link"); return; }
  if (!text.length() && !sticker.length() && !link.length()) { err(r, 400, "empty"); return; }
  int to = PI_(r, "to");
  uint32_t re = PI_(r, "re");
  if (re) {  // a reply goes where the note it answers is: everyone, or the same two kids
    Note *parent = nullptr;
    for (int i = 0; i < S.nnotes; i++) if (S.notes[i].id == re) parent = &S.notes[i];
    if (!parent || !visible(*parent, p->id)) { err(r, 404, "That note has been taken down"); return; }
    to = parent->to == 0 ? 0 : (parent->from == p->id ? parent->to : parent->from);
  }
  if (to && !findProfile(to)) { err(r, 404, "no such kid"); return; }
  if (S.nnotes >= MAX_NOTES) { memmove(S.notes, S.notes + 1, (MAX_NOTES - 1) * sizeof(Note)); S.nnotes--; }
  Note &b = S.notes[S.nnotes++];
  b.id = newId();
  b.ts = nowEpoch();
  b.from = p->id;
  b.to = to;
  b.re = re;
  copyStr(b.text, sizeof b.text, text.c_str());
  copyStr(b.sticker, sizeof b.sticker, sticker.c_str());
  copyStr(b.link, sizeof b.link, link.c_str());
  stats().notes++;
  markDirty(D_BUZZ | D_SHARED);
  ok(r);
}

static void delNote(uint32_t id, int onlyFrom) {
  for (int i = 0; i < S.nnotes; i++) {
    if (S.notes[i].id != id || (onlyFrom >= 0 && S.notes[i].from != onlyFrom)) continue;
    memmove(&S.notes[i], &S.notes[i + 1], (S.nnotes - i - 1) * sizeof(Note));
    S.nnotes--;
    markDirty(D_BUZZ);
    return;
  }
}

static void apiNotesDel(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  delNote(PI_(r, "id"), p->id);
  ok(r);
}

static void apiMagnetsGet(AsyncWebServerRequest *r) {
  JsonDocument d;
  {
    Lock l;
    d["rev"] = S.magnetRev;
    if ((uint32_t)PI_(r, "rev", -1) != S.magnetRev) {
      JsonArray a = d["m"].to<JsonArray>();
      for (int i = 0; i < S.nmag; i++) {
        JsonArray m = a.add<JsonArray>();
        m.add(S.mag[i].ch); m.add(S.mag[i].x); m.add(S.mag[i].y); m.add(S.mag[i].col);
      }
    }
  }
  sendJson(r, d);
}

static void apiMagnetsPost(AsyncWebServerRequest *r) {
  Lock l;
  if (!kid(r)) { err(r, 401, "login"); return; }
  int i = PI_(r, "i", -1);
  if (i < 0 || i >= S.nmag) { err(r, 400, "bad"); return; }
  S.mag[i].x = constrain(PI_(r, "x"), 0, 960);
  S.mag[i].y = constrain(PI_(r, "y"), 0, 660);
  S.magnetRev++;
  stats().magnets++;
  markDirty(D_SHARED);
  JsonDocument d;
  d["rev"] = S.magnetRev;
  sendJson(r, d);
}

// ---------- bubble wrap: one shared sheet; popping the last bubble brings a fresh one ----------
static int bubbleCount() {
  int n = 0;
  for (auto c : S.bubbles) n += __builtin_popcount(c);
  return n;
}

static void bubblesJson(JsonDocument &d) {
  char hex[NUM_BUBBLES / 4 + 1];
  for (int i = 0; i < NUM_BUBBLES / 8; i++) sprintf(hex + 2 * i, "%02x", S.bubbles[i]);
  d["bits"] = hex;
  d["count"] = bubbleCount();
  d["sheet"] = S.sheets;
  d["size"] = NUM_BUBBLES;
}

static void apiBubblesGet(AsyncWebServerRequest *r) {
  JsonDocument d;
  {
    Lock l;
    d["rev"] = S.bubblesRev;
    if ((uint32_t)PI_(r, "rev", -1) != S.bubblesRev) bubblesJson(d);
  }
  sendJson(r, d);
}

static void apiBubblesPost(AsyncWebServerRequest *r) {
  Lock l;
  if (!kid(r)) { err(r, 401, "login"); return; }
  int i = PI_(r, "i", -1);
  if (i < 0 || i >= NUM_BUBBLES) { err(r, 400, "bad"); return; }
  JsonDocument d;
  uint8_t bit = 1 << (i % 8);
  if (!(S.bubbles[i / 8] & bit)) {   // popped bubbles stay popped
    S.bubbles[i / 8] |= bit;
    stats().pops++;
    if (bubbleCount() >= NUM_BUBBLES) {
      memset(S.bubbles, 0, sizeof S.bubbles);
      S.sheets++;
      d["done"] = true;
    }
    S.bubblesRev++;
    markDirty(D_SHARED);
  }
  d["rev"] = S.bubblesRev;
  bubblesJson(d);
  sendJson(r, d);
}

static void apiStats(AsyncWebServerRequest *r) {
  JsonDocument d;
  {
    Lock l;
    DayStats &t = stats();
    auto w = [](JsonObject o, DayStats &s) {
      o["notes"] = s.notes; o["adopts"] = s.adopts; o["pops"] = s.pops;
      o["made"] = s.creations; o["magnets"] = s.magnets; o["eggs"] = s.eggs;
    };
    w(d["today"].to<JsonObject>(), t);
    w(d["yesterday"].to<JsonObject>(), S.yesterday);
    int kids = 0, pets = 0;
    for (auto &p : S.prof) if (p.used) { kids++; pets += p.npets; }
    d["kids"] = kids; d["pets"] = pets; d["popped"] = bubbleCount(); d["sheets"] = S.sheets; d["gallery"] = S.ngal;
    d["notesTotal"] = S.nnotes;
    // The newest gallery item, for the paper's art column.
    if (S.ngal) {
      GalleryItem &g = S.gal[S.ngal - 1];
      JsonObject n = d["newest"].to<JsonObject>();
      n["title"] = g.title; n["kind"] = g.kind; n["owner"] = g.owner; n["id"] = g.id; n["ext"] = g.ext;
    }
    // Magnet Door "headline": magnets that sit in a row near the top of the door.
    String line;
    int order[MAX_MAGNETS], n = 0;
    for (int i = 0; i < S.nmag; i++) if (S.mag[i].y < 380) order[n++] = i;
    std::sort(order, order + n, [](int a, int b) {
      int ra = S.mag[a].y / 60, rb = S.mag[b].y / 60;
      return ra != rb ? ra < rb : S.mag[a].x < S.mag[b].x;
    });
    int prevRow = -1, prevX = 0;
    for (int k = 0; k < n; k++) {
      Magnet &m = S.mag[order[k]];
      int row = m.y / 60;
      if (prevRow >= 0 && (row != prevRow || m.x - prevX > 90)) line += ' ';
      line += m.ch;
      prevRow = row;
      prevX = m.x;
    }
    d["magnetLine"] = line;
  }
  sendJson(r, d);
}

static void apiGalleryList(AsyncWebServerRequest *r) {
  JsonDocument d;
  JsonArray a = d.to<JsonArray>();
  {
    Lock l;
    for (int i = S.ngal - 1; i >= 0; i--) {
      GalleryItem &g = S.gal[i];
      JsonObject o = a.add<JsonObject>();
      o["id"] = g.id; o["ts"] = g.ts; o["owner"] = g.owner; o["kind"] = g.kind;
      o["title"] = g.title; o["ext"] = g.ext; o["size"] = g.size;
    }
  }
  sendJson(r, d);
}

struct Upload { uint32_t id; uint8_t owner; bool ok; size_t got; };

static void galleryBody(AsyncWebServerRequest *r, uint8_t *data, size_t len, size_t index, size_t total) {
  if (index == 0) {
    Upload *u = (Upload *)calloc(1, sizeof(Upload));
    r->_tempObject = u;
    String ext = P(r, "ext");
    Lock l;
    Profile *p = kid(r);
    if (!u || !p || !(p->wings & W_CREATE) || total > 4 * 1024 * 1024 || (ext != "png" && ext != "json")) return;
    u->id = newId();
    u->owner = p->id;
    r->_tempFile = SD_MMC.open("/data/gallery/" + String(u->id) + "." + ext, "w");
    u->ok = (bool)r->_tempFile;
  }
  Upload *u = (Upload *)r->_tempObject;
  if (!u || !u->ok) return;
  if (r->_tempFile.write(data, len) != len) u->ok = false;
  u->got += len;
}

static void galleryDone(AsyncWebServerRequest *r) {
  Upload *u = (Upload *)r->_tempObject;
  if (r->_tempFile) r->_tempFile.close();
  if (!u || !u->ok || !u->got) { err(r, 400, "upload failed"); return; }
  Lock l;
  if (S.ngal >= MAX_GALLERY) {  // drop the oldest
    SD_MMC.remove("/data/gallery/" + String(S.gal[0].id) + "." + S.gal[0].ext);
    memmove(S.gal, S.gal + 1, (MAX_GALLERY - 1) * sizeof(GalleryItem));
    S.ngal--;
  }
  GalleryItem &g = S.gal[S.ngal++];
  g.id = u->id;
  g.ts = nowEpoch();
  g.size = u->got;
  g.owner = u->owner;
  String kind = P(r, "kind"), title = P(r, "title");
  title.trim();
  copyStr(g.kind, sizeof g.kind, kind.c_str());
  copyStr(g.title, sizeof g.title, title.length() ? title.c_str() : "Untitled");
  copyStr(g.ext, sizeof g.ext, P(r, "ext").c_str());
  stats().creations++;
  markDirty(D_GALLERY | D_SHARED);
  JsonDocument d;
  d["id"] = g.id;
  sendJson(r, d);
}

static bool delGallery(uint32_t id, int onlyOwner) {
  for (int i = 0; i < S.ngal; i++) {
    GalleryItem &g = S.gal[i];
    if (g.id != id || (onlyOwner >= 0 && g.owner != onlyOwner)) continue;
    SD_MMC.remove("/data/gallery/" + String(g.id) + "." + g.ext);
    memmove(&S.gal[i], &S.gal[i + 1], (S.ngal - i - 1) * sizeof(GalleryItem));
    S.ngal--;
    markDirty(D_GALLERY);
    return true;
  }
  return false;
}

static void apiGalleryDel(AsyncWebServerRequest *r) {
  Lock l;
  Profile *p = kid(r);
  if (!p) { err(r, 401, "login"); return; }
  delGallery(PI_(r, "id"), p->id) ? ok(r) : err(r, 404, "not yours");
}

// Lists media folders on the card: family photos, sky photos, games.
static void apiLs(AsyncWebServerRequest *r) {
  String d = P(r, "d");
  String dir = d == "games" ? "/www/games" : d == "sky" ? "/www/media/sky" : "/www/media/family";
  JsonDocument doc;
  JsonArray a = doc.to<JsonArray>();
  File root = SD_MMC.open(dir);
  if (root && root.isDirectory()) {
    File f;
    int n = 0;
    while ((f = root.openNextFile()) && n < 300) {
      String name = f.name();
      int slash = name.lastIndexOf('/');
      if (slash >= 0) name = name.substring(slash + 1);
      if (name.startsWith(".")) continue;
      JsonObject o = a.add<JsonObject>();
      o["name"] = name;
      o["size"] = f.size();
      o["dir"] = f.isDirectory();
      n++;
    }
  }
  sendJson(r, doc);
}

// ---------- parent API ----------
static void apiParentLogin(AsyncWebServerRequest *r) {
  clockFrom(r);
  if (millis() < parentThrottle.until) { err(r, 429, "wait"); return; }
  if (P(r, "pin") != S.set.parentPin) {
    if (++parentThrottle.fails >= 5) { parentThrottle.fails = 0; parentThrottle.until = millis() + 60000; }
    err(r, 403, "wrong pin");
    return;
  }
  parentThrottle.fails = 0;
  Lock l;
  Session *s = openSess(parentSess, NPAR, 0);
  AsyncWebServerResponse *res = r->beginResponse(200, "application/json", "{\"ok\":true}");
  res->addHeader("Set-Cookie", String("kp=") + s->tok + "; Path=/; Max-Age=86400; SameSite=Strict");
  r->send(res);
}

static void apiParentState(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  clockFrom(r);
  JsonDocument d;
  {
    Lock l;
    JsonObject s = d["settings"].to<JsonObject>();
    s["ssid"] = S.set.ssid; s["pass"] = S.set.pass; s["pinChanged"] = S.set.pinChanged;
    s["lanOn"] = S.set.lanOn; s["lanSsid"] = S.set.lanSsid; s["lanPassSet"] = S.set.lanPass[0] != 0;
    s["open"] = S.set.openMin; s["close"] = S.set.closeMin; s["windDown"] = S.set.windDown; s["tz"] = S.set.tzOff;
    s["led"] = S.set.led;
    s["lcd"] = S.set.lcd;
    JsonArray ps = d["profiles"].to<JsonArray>();
    for (auto &p : S.prof) {
      if (!p.used) continue;
      rollDay(p);
      JsonObject o = ps.add<JsonObject>();
      profileJson(o, p, false);
      o["pin"] = p.pin; o["wings"] = p.wings; o["limit"] = p.limitMin; o["anyHours"] = p.anyHours; o["usedSec"] = p.usedSec;
      o["lastSeen"] = p.lastSeen; o["pets"] = p.npets; o["eggs"] = __builtin_popcount(p.eggs); o["stamps"] = __builtin_popcountll(p.stamps);
      o["satchel"] = p.nbp; o["online"] = pidOnline(p.id);
    }
    notesJson(d["notes"].to<JsonArray>(), 0, 0, true);
    d["now"] = nowEpoch();
    d["clockSet"] = clockSet();
    d["heap"] = ESP.getFreeHeap();
    d["heapBlock"] = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);  // what a big allocation can get
    d["heapMin"] = esp_get_minimum_free_heap_size();  // the least there has been since starting
    d["reset"] = resetText();
    d["serving"] = (int)kn_active_requests;
    d["servingMusic"] = (int)kn_active_big;
    d["crumbs"] = String(lastCrumbLoop) + "@" + String(lastCrumbLoopAt) + " / " + String(lastCrumbNet) + "@" + String(lastCrumbNetAt);
    // The least stack each busy task has had spare since starting, in bytes: near 0 means trouble.
    for (const char *t : {"async_tcp", "loopTask", "tiT"}) {
      TaskHandle_t h = xTaskGetHandle(t);
      d["stackFree"][t] = h ? (int)uxTaskGetStackHighWaterMark(h) : -1;
    }
    d["lanIp"] = lanAddress();
    d["lanStatus"] = lanStatusText();

    d["uptime"] = millis() / 1000;
    d["fw"] = KN_BUILD_TIME;
    d["sd"] = sd_ok();
    if (sd_ok()) {
      d["sdTotal"] = (double)SD_MMC.totalBytes();
      d["sdUsed"] = (double)SD_MMC.usedBytes();
      d["sdCard"] = (double)SD_MMC.cardSize();  // the whole card, which can be more than its formatted part
    }
  }
  sendJson(r, d);
}

static void apiParentSettings(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  Lock l;
  if (r->hasParam("ssid", true)) {
    String v = P(r, "ssid");
    v.trim();
    if (v.length()) copyStr(S.set.ssid, sizeof S.set.ssid, v.c_str());
  }
  if (r->hasParam("pass", true)) {
    String v = P(r, "pass");
    if (v.length() && v.length() < 8) { err(r, 400, "Wi-Fi password needs 8+ characters (or leave it empty)"); return; }
    copyStr(S.set.pass, sizeof S.set.pass, v.c_str());
  }
  {  // check the home network fields before changing anything
    String v = r->hasParam("lanSsid", true) ? P(r, "lanSsid") : String(S.set.lanSsid);
    v.trim();
    if (r->hasParam("lanOn", true) && PI_(r, "lanOn") == 1 && !v.length()) { err(r, 400, "Type the home network's name"); return; }
    String pw = P(r, "lanPass");
    if (pw.length() && pw.length() < 8) { err(r, 400, "Wi-Fi passwords have at least 8 characters"); return; }
  }
  if (r->hasParam("lanSsid", true)) {
    String v = P(r, "lanSsid");
    v.trim();
    String pw = P(r, "lanPass");
    // An empty password keeps the saved one, unless the network changed (then it's an open network).
    if (pw.length()) copyStr(S.set.lanPass, sizeof S.set.lanPass, pw.c_str());
    else if (v != S.set.lanSsid) S.set.lanPass[0] = 0;
    copyStr(S.set.lanSsid, sizeof S.set.lanSsid, v.c_str());
    lanChange = true;
  }
  if (r->hasParam("lanOn", true)) {
    bool on = PI_(r, "lanOn") == 1;
    if (on != S.set.lanOn) lanChange = true;
    S.set.lanOn = on;
  }
  if (r->hasParam("open", true)) S.set.openMin = constrain(PI_(r, "open"), 0, 1439);
  if (r->hasParam("close", true)) S.set.closeMin = constrain(PI_(r, "close"), 0, 1439);
  if (r->hasParam("windDown", true)) S.set.windDown = constrain(PI_(r, "windDown"), 0, 60);
  if (r->hasParam("led", true)) S.set.led = constrain(PI_(r, "led"), 0, 4);
  if (r->hasParam("lcd", true)) S.set.lcd = constrain(PI_(r, "lcd"), 0, 4);
  if (r->hasParam("parentPin", true)) {
    String v = P(r, "parentPin");
    bool digits = v.length() >= 4 && v.length() <= 12;
    for (char c : v) if (!isdigit((unsigned char)c)) digits = false;
    if (!digits) { err(r, 400, "PIN must be 4 to 12 digits"); return; }
    copyStr(S.set.parentPin, sizeof S.set.parentPin, v.c_str());
    S.set.pinChanged = true;
  }
  markDirty(D_PROFILES);
  ok(r);
}

static void apiParentProfile(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  Lock l;
  int id = PI_(r, "id");
  Profile *p = id ? findProfile(id) : nullptr;
  if (id && !p) { err(r, 404, "no such kid"); return; }
  String pin = P(r, "pin");
  if (pin.length() != 4 || pin.toInt() < 0) { err(r, 400, "Kid PINs are 4 digits"); return; }
  for (char c : pin) if (!isdigit((unsigned char)c)) { err(r, 400, "Kid PINs are 4 digits"); return; }
  String name = P(r, "name");
  name.trim();
  if (!name.length()) { err(r, 400, "Name needed"); return; }
  if (!p) {
    for (auto &q : S.prof) if (!q.used) { p = &q; break; }
    if (!p) { err(r, 409, "8 kids is the most"); return; }
    memset(p, 0, sizeof *p);
    p->used = true;
    uint8_t nid = 1;
    while (findProfile(nid)) nid++;
    p->id = nid;
    p->widgets = 0x3F;
    p->wings = W_ALL;
    p->usedDay = localDay();
    // Don't flood the new kid with old Pinboard notes.
    p->lastNoteRead = S.nnotes ? S.notes[S.nnotes - 1].id : 0;
  }
  copyStr(p->name, sizeof p->name, name.c_str());
  copyStr(p->pin, sizeof p->pin, pin.c_str());
  copyStr(p->avatar, sizeof p->avatar, P(r, "avatar").c_str());
  String col = P(r, "color");
  copyStr(p->color, sizeof p->color, col.length() ? col.c_str() : "#ff8a3d");
  if (r->hasParam("wings", true)) p->wings = PI_(r, "wings") & W_KNOWN;
  if (r->hasParam("limit", true)) p->limitMin = constrain(PI_(r, "limit"), 0, 1440);
  if (r->hasParam("anyHours", true)) p->anyHours = PI_(r, "anyHours") != 0;
  markDirty(D_PROFILES);
  JsonDocument d;
  d["id"] = p->id;
  sendJson(r, d);
}

static void apiParentProfileDel(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  Lock l;
  Profile *p = findProfile(PI_(r, "id"));
  if (!p) { err(r, 404, "no such kid"); return; }
  for (auto &s : kidSess) if (s.pid == p->id) { s.active = false; sessDirty = true; }
  p->used = false;
  markDirty(D_PROFILES);
  ok(r);
}

static void apiParentAction(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  String what = P(r, "what");
  Lock l;
  if (what == "noteDel") delNote(PI_(r, "id"), -1);
  else if (what == "notesClear") { S.nnotes = 0; markDirty(D_BUZZ); }
  else if (what == "galleryDel") delGallery(PI_(r, "id"), -1);
  else if (what == "bubbles") { memset(S.bubbles, 0, sizeof S.bubbles); S.sheets++; S.bubblesRev++; markDirty(D_SHARED); }
  else if (what == "magnets") {
    // Keep the letters, scatter them back into the pile.
    for (int i = 0; i < S.nmag; i++) {
      S.mag[i].x = 24 + (i % 18) * 52 + (esp_random() % 10);
      S.mag[i].y = 400 + (i / 18) * 52 + (esp_random() % 8);
    }
    S.magnetRev++;
    markDirty(D_SHARED);
  } else if (what == "resetTime") {
    if (Profile *p = findProfile(PI_(r, "id"))) { p->usedSec = 0; markDirty(D_PROFILES); }
  } else if (what == "bonus") {
    if (Profile *p = findProfile(PI_(r, "id"))) {
      long m = PI_(r, "minutes", 15) * 60;
      p->usedSec = p->usedSec > (uint32_t)m ? p->usedSec - m : 0;
      markDirty(D_PROFILES);
    }
  } else if (what == "time") {
    String t = P(r, "t");
    if (t.length() >= 10) {
      timeval tv{(time_t)(atoll(t.c_str()) / 1000), 0};
      settimeofday(&tv, nullptr);
      setClock(tv.tv_sec, PI_(r, "tz", S.set.tzOff));
    }
  } else if (what == "mediaDel") {
    String dir = P(r, "dir") == "sky" ? "/www/media/sky/" : "/www/media/family/";
    String name = P(r, "name");
    if (!safeName(name)) { err(r, 400, "bad name"); return; }
    SD_MMC.remove(dir + name);
  } else if (what == "reboot") {
    rebootFlag = true;
  } else { err(r, 400, "unknown action"); return; }
  ok(r);
}

static void parentUpload(AsyncWebServerRequest *r, const String &filename, size_t index, uint8_t *data, size_t len,
                         bool final) {
  if (index == 0) {
    if (!parent(r)) return;
    String dir = P(r, "dir") == "sky" ? "/www/media/sky/" : "/www/media/family/";
    r->_tempFile = SD_MMC.open(dir + cleanName(filename), "w");
  }
  if (r->_tempFile && len) r->_tempFile.write(data, len);
  if (final && r->_tempFile) r->_tempFile.close();
}

// ---------- encyclopedia pack ----------
// Articles and pictures live in one big wiki.pack (tools/wiki_pack.py has the format), because
// copying thousands of small files onto the card over USB is very slow. The index sits at the front,
// sorted by a 64-bit hash of the path; a 256-way fanout (kept in RAM) narrows a lookup to ~50 entries.
static const char *WIKI_PACK = "/www/wiki/wiki.pack";
static uint32_t wikiFan[256];
static size_t wikiPackSize = 0;  // size of the pack wikiFan was read from; 0 = not read yet

static uint64_t fnv1a64(const char *s) {
  uint64_t h = 0xcbf29ce484222325ULL;
  while (*s) h = (h ^ (uint8_t)*s++) * 0x100000001b3ULL;
  return h;
}

static bool wikiFind(File &f, const String &rel, uint32_t &off, uint32_t &len) {
  if (f.size() != wikiPackSize) {
    char magic[8];
    uint32_t count;
    f.seek(0);
    if (f.read((uint8_t *)magic, 8) != 8 || memcmp(magic, "KNWPACK1", 8) || f.read((uint8_t *)&count, 4) != 4 ||
        f.read((uint8_t *)wikiFan, sizeof wikiFan) != sizeof wikiFan) {
      wikiPackSize = 0;
      return false;
    }
    wikiPackSize = f.size();
  }
  uint64_t h = fnv1a64(rel.c_str());
  uint8_t top = h >> 56;
  uint32_t lo = top ? wikiFan[top - 1] : 0, hi = wikiFan[top];
  struct __attribute__((packed)) Entry { uint64_t h; uint32_t off, len; } buf[32];
  f.seek(8 + 4 + sizeof wikiFan + 16 * lo);
  while (lo < hi) {
    uint32_t n = std::min<uint32_t>(32, hi - lo);
    if (f.read((uint8_t *)buf, n * 16) != n * 16) return false;
    for (uint32_t i = 0; i < n; i++) {
      if (buf[i].h == h) { off = buf[i].off; len = buf[i].len; return true; }
      if (buf[i].h > h) return false;
    }
    lo += n;
  }
  return false;
}

static void sendSlice(AsyncWebServerRequest *r, File f, uint32_t off, uint32_t len, const String &name, bool gz) {
  f.seek(off);
  auto fp = std::make_shared<File>(f);
  AsyncWebServerResponse *res = r->beginResponse(
      mimeFor(name), len, [fp, len](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
        if (index >= len) return 0;
        return fp->read(buf, std::min(maxLen, (size_t)(len - index)));
      });
  if (gz) res->addHeader("Content-Encoding", "gzip");
  res->addHeader("Cache-Control", "max-age=86400");  // only changes when the encyclopedia is replaced
  r->send(res);
}

// All the SD card's file slots (8, see state.cpp) busy with other downloads: send the browser back
// to the same address to try again, up to 8 times (pages and pictures follow redirects), then 503.
static String urlEncode(const String &v) {
  String o;
  for (size_t i = 0; i < v.length(); i++) {
    char c = v[i];
    if (isalnum((unsigned char)c) || c == '-' || c == '_' || c == '.' || c == '~') o += c;
    else { char h[4]; snprintf(h, sizeof h, "%%%02X", (unsigned char)c); o += h; }
  }
  return o;
}

static void busyRetry(AsyncWebServerRequest *r) {
  int n = PI_(r, "busy");
  if (n >= 8) { r->send(503, "text/plain", "busy, try again"); return; }
  String url = r->url() + "?";
  for (size_t i = 0; i < r->params(); i++) {
    AsyncWebParameter *p = r->getParam(i);
    if (p->isPost() || p->isFile() || p->name() == "busy") continue;
    url += p->name() + "=" + urlEncode(p->value()) + "&";
  }
  url += "busy=" + String(n + 1);
  AsyncWebServerResponse *res = r->beginResponse(307);
  res->addHeader("Location", url);
  res->addHeader("Cache-Control", "no-store");
  r->send(res);
}

// /wiki/a/xx/n.html and /wiki/m/xx/n.webp: from wiki.pack, or loose folders on a card without one.
// A name that isn't there is tried again with .gz and sent with Content-Encoding: gzip.
static void serveWiki(AsyncWebServerRequest *r) {
  String rel = r->url().substring(6);
  if (rel.indexOf("..") >= 0) { r->send(404); return; }
  File f = SD_MMC.open(WIKI_PACK, "r");
  struct stat st;
  if (!f && stat((String("/sdcard") + WIKI_PACK).c_str(), &st) == 0) {
    busyRetry(r);  // the pack is there, but every file slot is busy with other downloads
    return;
  }
  if (f) {
    uint32_t off, len;
    if (wikiFind(f, rel, off, len)) sendSlice(r, f, off, len, rel, false);
    else if (wikiFind(f, rel + ".gz", off, len)) sendSlice(r, f, off, len, rel, true);
    else r->send(404, "text/plain", "not found");
    return;
  }
  String p = "/www/wiki/" + rel;
  bool gz = !SD_MMC.exists(p);
  if (gz && !SD_MMC.exists(p + ".gz")) { r->send(404, "text/plain", "not found"); return; }
  File g = SD_MMC.open(gz ? p + ".gz" : p, "r");
  if (!g || g.isDirectory()) { r->send(404, "text/plain", "not found"); return; }
  sendSlice(r, g, 0, g.size(), rel, gz);
}

// ---------- SD card update over Wi-Fi: unzip an upload onto the card ----------
// The zip is unpacked as it arrives, so it never needs room on the card or in memory. Each file is
// written to <name>.new, checked against the zip's CRC, then swapped in, so a broken upload leaves
// the old file in place. Only www/ and licenses/ are written; kids' data in /data can't be touched.
struct Unzip {
  enum { HDR, NAME, EXTRA, DATA, END } st = HDR;
  uint8_t hdr[30];
  char name[256];
  uint32_t got = 0, flags = 0, method = 0, nameLen = 0, extraLen = 0, crcWant = 0, usize = 0, left = 0;
  uint32_t crc = 0, written = 0, files = 0;
  bool skip = false, infDone = false;
  File out;
  String target, tmp, lastDir, error;
  size_t dictPos = 0;
  // The inflater needs about 43 KB in one piece, so it's only made when a compressed file turns up:
  // the flasher's zips are stored, which needs none of it.
  struct Inflate { tinfl_decompressor inf; uint8_t dict[TINFL_LZ_DICT_SIZE]; } *inf = nullptr;
  ~Unzip() { delete inf; }
};
static Unzip *uz = nullptr;
static void updateMark(bool running);  // below: notes in NVS that an update is running
static const char *uzStartError = nullptr;  // why the last upload couldn't start
static AsyncWebServerRequest *uzOwner = nullptr;  // the upload the unpacker belongs to

static uint32_t rd16(const uint8_t *p) { return p[0] | p[1] << 8; }
static uint32_t rd32(const uint8_t *p) { return rd16(p) | rd16(p + 2) << 16; }

static void uzFail(Unzip *z, const String &msg) {
  if (z->error.length()) return;
  z->error = msg;
  if (z->out) { z->out.close(); SD_MMC.remove(z->tmp); }
  z->st = Unzip::END;
}

static void uzFree() {
  if (!uz) return;
  if (uz->out) { uz->out.close(); SD_MMC.remove(uz->tmp); }
  delete uz;
  uz = nullptr;
  uzOwner = nullptr;
  updateMark(false);
}

static bool uzWrite(Unzip *z, const uint8_t *p, size_t n) {
  CRUMB_NET(11);
  z->crc = esp_rom_crc32_le(z->crc, p, n);
  z->written += n;
  if (z->out.write(p, n) != n) { uzFail(z, "The SD card is full or not working"); return false; }
  return true;
}

static void uzStartEntry(Unzip *z) {
  CRUMB_NET(12);
  String name(z->name);
  z->skip = name.endsWith("/") || !(name.startsWith("www/") || name.startsWith("licenses/"));  // folders, __MACOSX/
  if (z->skip) return;
  if (name.indexOf("..") >= 0 || name.indexOf('\\') >= 0 || name.indexOf("//") >= 0 || name.indexOf(':') >= 0) {
    uzFail(z, "The zip has a file with a strange name: " + name);
    return;
  }
  z->target = "/" + name;
  z->tmp = z->target + ".new";
  String dir = z->target.substring(0, z->target.lastIndexOf('/'));
  if (dir != z->lastDir) {
    for (int i = 1; i <= (int)dir.length(); i++)
      if (i == (int)dir.length() || dir[i] == '/') {
        String d = dir.substring(0, i);
        if (!SD_MMC.exists(d)) SD_MMC.mkdir(d);
      }
    z->lastDir = dir;
  }
  if (z->method == 8) {
    if (!z->inf) z->inf = new (std::nothrow) Unzip::Inflate();
    if (!z->inf) {
      uzFail(z, "Not enough free memory to unpack a compressed zip. Use the zip from the flasher page, "
                "which isn't compressed, or restart kinderweb and try again");
      return;
    }
    tinfl_init(&z->inf->inf);
  }
  z->out = SD_MMC.open(z->tmp, "w");
  if (!z->out) { uzFail(z, "Couldn't write " + name + " to the SD card"); return; }
  z->crc = z->written = 0;
  z->dictPos = 0;
  z->infDone = false;
}

static void uzEndEntry(Unzip *z) {
  CRUMB_NET(13);
  if (z->skip || z->error.length()) return;
  z->out.close();
  if ((z->method == 8 && !z->infDone) || z->crc != z->crcWant || z->written != z->usize) {
    SD_MMC.remove(z->tmp);
    uzFail(z, String("The zip is damaged (") + z->name + "); download it again");
    return;
  }
  if (SD_MMC.exists(z->target)) SD_MMC.remove(z->target);
  if (!SD_MMC.rename(z->tmp, z->target)) { uzFail(z, "Couldn't replace " + z->target); return; }
  if (z->target == WIKI_PACK) wikiPackSize = 0;  // read the new pack's index next time
  z->files++;
}

static void uzInflate(Unzip *z, const uint8_t *in, size_t n, bool last) {
  for (;;) {
    size_t inBytes = n, outBytes = TINFL_LZ_DICT_SIZE - z->dictPos;
    tinfl_status s = tinfl_decompress(&z->inf->inf, in, &inBytes, z->inf->dict, z->inf->dict + z->dictPos, &outBytes,
                                      last ? 0 : TINFL_FLAG_HAS_MORE_INPUT);
    in += inBytes;
    n -= inBytes;
    if (outBytes && !uzWrite(z, z->inf->dict + z->dictPos, outBytes)) return;
    z->dictPos = (z->dictPos + outBytes) & (TINFL_LZ_DICT_SIZE - 1);
    if (s == TINFL_STATUS_DONE) { z->infDone = true; return; }
    if (s < 0 || (s == TINFL_STATUS_NEEDS_MORE_INPUT && last)) {
      uzFail(z, String("The zip is damaged (") + z->name + "); download it again");
      return;
    }
    if (s == TINFL_STATUS_NEEDS_MORE_INPUT && n == 0) return;
  }
}

static void uzFeed(Unzip *z, const uint8_t *p, size_t n) {
  while (n && z->st != Unzip::END) {
    if (z->st == Unzip::HDR) {
      size_t k = std::min<size_t>(n, 30 - z->got);
      memcpy(z->hdr + z->got, p, k);
      z->got += k; p += k; n -= k;
      if (z->got < 4) continue;
      uint32_t sig = rd32(z->hdr);
      if (sig == 0x02014b50 || sig == 0x06054b50) { z->st = Unzip::END; break; }  // the zip's table of contents: done
      if (sig != 0x04034b50) { uzFail(z, "That isn't a zip file"); break; }
      if (z->got < 30) continue;
      z->flags = rd16(z->hdr + 6);
      z->method = rd16(z->hdr + 8);
      z->crcWant = rd32(z->hdr + 14);
      z->left = rd32(z->hdr + 18);
      z->usize = rd32(z->hdr + 22);
      z->nameLen = rd16(z->hdr + 26);
      z->extraLen = rd16(z->hdr + 28);
      if (z->flags & 1) { uzFail(z, "The zip has a password"); break; }
      if (z->flags & 8) { uzFail(z, "kinderweb can't read this kind of zip; use the one from the flasher page"); break; }
      if (z->method != 0 && z->method != 8) { uzFail(z, "The zip uses a kind of compression kinderweb can't read"); break; }
      if (z->left == 0xFFFFFFFF || z->usize == 0xFFFFFFFF) { uzFail(z, "A file in the zip is over 4 GB"); break; }
      if (z->nameLen == 0 || z->nameLen >= sizeof z->name) { uzFail(z, "The zip has a file with a very long name"); break; }
      z->got = 0;
      z->st = Unzip::NAME;
    } else if (z->st == Unzip::NAME) {
      size_t k = std::min<size_t>(n, z->nameLen - z->got);
      memcpy(z->name + z->got, p, k);
      z->got += k; p += k; n -= k;
      if (z->got < z->nameLen) continue;
      z->name[z->nameLen] = 0;
      z->got = 0;
      z->st = Unzip::EXTRA;
    }
    if (z->st == Unzip::EXTRA) {
      size_t k = std::min<size_t>(n, z->extraLen - z->got);
      z->got += k; p += k; n -= k;
      if (z->got < z->extraLen) continue;
      uzStartEntry(z);
      if (z->error.length()) break;
      z->st = Unzip::DATA;
      if (z->left == 0) { uzEndEntry(z); z->got = 0; if (z->st != Unzip::END) z->st = Unzip::HDR; continue; }
    }
    if (z->st == Unzip::DATA && n) {
      size_t take = std::min<size_t>(n, z->left);
      bool last = take == z->left;
      if (!z->skip) {
        if (z->method == 0) uzWrite(z, p, take);
        else uzInflate(z, p, take, last);
      }
      p += take; n -= take; z->left -= take;
      if (z->error.length()) break;
      if (z->left == 0) { uzEndEntry(z); z->got = 0; if (z->st != Unzip::END) z->st = Unzip::HDR; }
    }
  }
}

static void sdZipUpload(AsyncWebServerRequest *r, const String &filename, size_t index, uint8_t *data, size_t len,
                        bool final) {
  if (index == 0) {
    uzStartError = nullptr;
    if (!parent(r)) return;  // the done handler says why
    if (uz) { uzStartError = "Another page update is still running; wait for it, or restart kinderweb"; return; }
    uz = new (std::nothrow) Unzip();
    if (!uz) { uzStartError = "kinderweb is short of memory right now; restart it and try again"; return; }
    uzOwner = r;
    updateMark(true);
    r->onDisconnect([r]() { if (uzOwner == r) uzFree(); });  // a dropped upload mustn't leave a half-written file open
    DBG.printf("SD update started: %s\n", filename.c_str());
  }
  if (!uz || uzOwner != r) return;
  CRUMB_NET(10);
  uzFeed(uz, data, len);
  CRUMB_NET(1);
  if (final && !uz->error.length() && uz->st != Unzip::END) uzFail(uz, "The upload stopped part way; try again");
}

static void sdZipDone(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  if (!uz || uzOwner != r) {
    err(r, 503, uzStartError ? uzStartError : "The upload didn't arrive; try again");
    return;
  }
  if (uz->error.length()) {
    err(r, 400, uz->error.c_str());
  } else {
    JsonDocument d;
    d["ok"] = true;
    d["files"] = uz->files;
    sendJson(r, d);
  }
  DBG.printf("SD update: %u files, %s\n", (unsigned)uz->files, uz->error.length() ? uz->error.c_str() : "ok");
  uzFree();
}

// ---------- speed test (caregiver page) ----------
// GET ?n=bytes sends that many made-up bytes (network only), or with &from=sd reads them from the
// encyclopedia pack (network plus card, like real pages). POST throws the body away.
// How joining the home network is going, for the caregiver page.
static const char *lanStatusText() {
  if (!S.set.lanOn) return "off";
  switch (WiFi.status()) {
    case WL_CONNECTED: return "connected";
    case WL_NO_SSID_AVAIL: return "network not found";
    case WL_CONNECT_FAILED: return "couldn't join (check the password)";
    default: return "connecting";
  }
}

// Why the dongle last started, for the caregiver page.
static const char *resetText() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "plugged in";
    case ESP_RST_SW: return "restarted by kinderweb";
    case ESP_RST_PANIC: return "crashed";
    case ESP_RST_INT_WDT: case ESP_RST_TASK_WDT: case ESP_RST_WDT: return "froze, restarted by the watchdog";
    case ESP_RST_BROWNOUT: return "power dipped too low";
    default: return "other";
  }
}

// The last crash record: an ELF core dump the firmware writes to its coredump partition when it
// crashes, to decode on a computer against the same build's firmware.elf (esp-coredump).
static void apiCrashGet(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  size_t addr = 0, size = 0;
  if (esp_core_dump_image_get(&addr, &size) != ESP_OK || !size) { err(r, 404, "No crash record"); return; }
  AsyncWebServerResponse *res = r->beginResponse("application/octet-stream", size,
    [addr, size](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
      if (index >= size) return 0;
      size_t k = std::min(maxLen, size - index);
      return esp_flash_read(nullptr, buf, addr + index, k) == ESP_OK ? k : 0;
    });
  res->addHeader("Content-Disposition", "attachment; filename=\"kinderweb-crash.elf\"");
  r->send(res);
}

static void apiSpeedGet(AsyncWebServerRequest *r) {
  if (!parent(r)) { err(r, 401, "login"); return; }
  size_t n = std::min<long>(std::max<long>(PI_(r, "n", 1), 1), 32L << 20);
  AsyncWebServerResponse *res;
  if (P(r, "from") == "sd") {
    File f = SD_MMC.open(WIKI_PACK, "r");
    if (!f) { err(r, 404, "No encyclopedia pack on the card to read"); return; }
    n = std::min(n, (size_t)f.size());
    auto fp = std::make_shared<File>(f);
    res = r->beginResponse("application/octet-stream", n, [fp, n](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
      if (index >= n) return 0;
      return fp->read(buf, std::min(maxLen, n - index));
    });
  } else {
    res = r->beginResponse("application/octet-stream", n, [n](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
      size_t k = std::min(maxLen, n - index);
      memset(buf, 'k', k);
      return k;
    });
  }
  res->addHeader("Cache-Control", "no-store");
  r->send(res);
}

static void speedBody(AsyncWebServerRequest *, uint8_t *, size_t, size_t, size_t) {}

// ---------- firmware update over Wi-Fi ----------
// The upload streams straight into the spare OTA slot; the running firmware is untouched until
// the new one has been written and checked, so a dropped connection just leaves things as they were.
static String fwError;
static bool fwBusy = false;

static void firmwareUpload(AsyncWebServerRequest *r, const String &filename, size_t index, uint8_t *data, size_t len,
                           bool final) {
  if (index == 0) {
    fwError = "";
    if (!parent(r)) { fwError = "login"; return; }
    if (fwBusy) { fwError = "An update is already running"; return; }
    // An app image: magic 0xE9, chip id 9 (ESP32-S3) at byte 12, app description magic at byte 32.
    // The full USB image starts with the bootloader instead, which has no app description.
    bool app = len >= 36 && data[0] == 0xE9 && data[12] == 9 && data[32] == 0x32 && data[33] == 0x54 &&
               data[34] == 0xCD && data[35] == 0xAB;
    if (!app) { fwError = "That is not a kinderweb update file (use kinderweb-update.bin)"; return; }
    if (!Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH)) { fwError = Update.errorString(); return; }
    fwBusy = true;
    r->onDisconnect([]() {
      if (fwBusy) { Update.abort(); fwBusy = false; }
    });
    DBG.printf("firmware update started: %s\n", filename.c_str());
  }
  if (!fwBusy || fwError.length()) return;
  if (len && Update.write(data, len) != len) {
    fwError = Update.errorString();
    Update.abort();
    fwBusy = false;
    return;
  }
  if (final) {
    if (!Update.end(true)) fwError = Update.errorString();
    fwBusy = false;
    DBG.printf("firmware update %s (%u bytes)\n", fwError.length() ? fwError.c_str() : "ok", (unsigned)(index + len));
  }
}

bool updateBusy() { return fwBusy || uz; }

static void firmwareDone(AsyncWebServerRequest *r) {
  if (fwError == "login" || !parent(r)) { err(r, 401, "login"); return; }
  if (fwError.length() || !Update.isFinished()) {
    if (fwBusy) { Update.abort(); fwBusy = false; }
    err(r, 400, fwError.length() ? fwError.c_str() : "The upload did not finish");
    return;
  }
  ok(r);
  rebootFlag = true;  // the loop saves everyone's data, then restarts into the new firmware
}

// ---------- wiring ----------
// A page update that was cut off (power, a crash) can leave a half-written "something.new" next to
// the file it was replacing. They do no harm, but are cleared away: an update notes in NVS that it
// is running and clears the note when it ends, so only a start-up after a cut-off update looks,
// and it looks in the background (reading folders, not opening every file) so pages start at once.
static void updateMark(bool running) {
  Preferences p;
  if (!p.begin("kn-upd", false)) return;
  p.putBool("running", running);
  p.end();
}

static int removeLeftovers(const std::string &path, int depth) {
  int gone = 0;
  std::vector<std::string> subdirs;
  DIR *d = opendir(path.c_str());
  if (!d) return 0;
  while (struct dirent *e = readdir(d)) {
    std::string n = e->d_name;
    if (n == "." || n == "..") continue;
    std::string full = path + "/" + n;
    if (e->d_type == DT_DIR) subdirs.push_back(full);
    else if (n.size() > 4 && n.compare(n.size() - 4, 4, ".new") == 0 && unlink(full.c_str()) == 0) gone++;
  }
  closedir(d);
  if (depth < 6)
    for (auto &sd : subdirs) gone += removeLeftovers(sd, depth + 1);
  return gone;
}

static void leftoverTask(void *) {
  int gone = removeLeftovers("/sdcard/www", 0) + removeLeftovers("/sdcard/licenses", 0);
  DBG.printf("[sd] removed %d half-written files from a cut-off update\n", gone);
  updateMark(false);
  vTaskDelete(nullptr);
}

// How many pages, pictures and sounds are served at once (the rest wait their turn, see the web
// server's kinderweb patch). Each one being served holds an open file and buffers, about 9 KB, and a
// dozen at once took the free memory near zero: so 6 at once. Music clips take many seconds each, so
// at most 2 of those, leaving room for pages and pictures. API calls are small and quick and never
// wait. While a page update comes in it needs memory too: 4 at once then, and new music downloads wait
// for it to finish. Nothing waits more than two minutes.
static int requestGate(AsyncWebServerRequest *r, uint32_t waitedMs) {
  const String &u = r->url();
  if (u.startsWith("/api/")) return 2;
  bool music = u.startsWith("/data/music/");
  if (waitedMs > 120000) return music ? 3 : 1;
  bool busy = updateBusy();
  if (kn_active_requests >= (busy ? 4 : 6)) return 0;
  if (music && (busy || kn_active_big >= 2)) return 0;
  if (kn_active_requests > 0 && ESP.getFreeHeap() < 20 * 1024) return 0;  // one always gets through
  return music ? 3 : 1;
}

void api_begin(AsyncWebServer &server) {
  kn_request_gate = requestGate;
  {
    Preferences p;
    bool cutOff = p.begin("kn-upd", true) && p.getBool("running", false);
    p.end();
    if (cutOff && sd_ok()) xTaskCreate(leftoverTask, "leftovers", 6144, nullptr, 1, nullptr);
  }
  if (crumbMagic == 0x6b6e6372) { lastCrumbLoop = crumbLoop; lastCrumbNet = crumbNet; lastCrumbLoopAt = crumbLoopAt; lastCrumbNetAt = crumbNetAt; }
  crumbMagic = 0x6b6e6372;
  crumbLoop = crumbNet = crumbLoopAt = crumbNetAt = 0;
  sessLoad();
  server.addHandler(new CaptiveHandler());

  auto on = [&](const char *path, WebRequestMethodComposite m, ArRequestHandlerFunction fn) {
    server.on(path, m, [fn](AsyncWebServerRequest *r) {
      lastActivity = millis();
      fn(r);
    });
  };
  on("/api/profiles", HTTP_GET, apiProfiles);
  on("/api/login", HTTP_POST, apiLogin);
  on("/api/logout", HTTP_POST, apiLogout);
  on("/api/accept", HTTP_POST, apiAccept);
  on("/api/me", HTTP_GET, apiMe);
  on("/api/satchel", HTTP_POST, apiSatchel);
  on("/api/widgets", HTTP_POST, apiWidgets);
  on("/api/egg", HTTP_POST, apiEgg);
  on("/api/stamp", HTTP_POST, apiStamp);
  on("/api/pet", HTTP_POST, apiPet);
  on("/api/notes/del", HTTP_POST, apiNotesDel);
  on("/api/notes", HTTP_GET, apiNotesGet);
  on("/api/notes", HTTP_POST, apiNotesPost);
  on("/api/magnets", HTTP_GET, apiMagnetsGet);
  on("/api/magnets", HTTP_POST, apiMagnetsPost);
  on("/api/bubbles", HTTP_GET, apiBubblesGet);
  on("/api/bubbles", HTTP_POST, apiBubblesPost);
  on("/api/stats", HTTP_GET, apiStats);
  on("/api/ls", HTTP_GET, apiLs);
  on("/api/gallery/del", HTTP_POST, apiGalleryDel);
  on("/api/gallery", HTTP_GET, apiGalleryList);
  server.on("/api/gallery", HTTP_POST, galleryDone, nullptr, galleryBody);
  on("/api/parent/login", HTTP_POST, apiParentLogin);
  on("/api/parent/state", HTTP_GET, apiParentState);
  on("/api/parent/settings", HTTP_POST, apiParentSettings);
  on("/api/parent/wifiscan", HTTP_POST, [](AsyncWebServerRequest *r) {
    if (!parent(r)) { err(r, 401, "login"); return; }
    lanScanStart();
    ok(r);
  });
  on("/api/parent/wifiscan", HTTP_GET, [](AsyncWebServerRequest *r) {
    if (!parent(r)) { err(r, 401, "login"); return; }
    AsyncWebServerResponse *res = r->beginResponse(200, "application/json", lanScanJson());
    res->addHeader("Cache-Control", "no-store");
    r->send(res);
  });
  on("/api/parent/profile/del", HTTP_POST, apiParentProfileDel);
  on("/api/parent/profile", HTTP_POST, apiParentProfile);
  on("/api/parent/action", HTTP_POST, apiParentAction);
  server.on(
      "/api/parent/upload", HTTP_POST,
      [](AsyncWebServerRequest *r) { parent(r) ? ok(r) : err(r, 401, "login"); }, parentUpload);
  server.on("/api/parent/firmware", HTTP_POST, firmwareDone, firmwareUpload);
  server.on("/api/parent/sdzip", HTTP_POST, sdZipDone, sdZipUpload);
  on("/api/parent/speed", HTTP_GET, apiSpeedGet);
  on("/api/parent/crash", HTTP_GET, apiCrashGet);
  server.on("/api/parent/speed", HTTP_POST, [](AsyncWebServerRequest *r) { parent(r) ? ok(r) : err(r, 401, "login"); },
            nullptr, speedBody);

  // Gallery files and family media, with Range support for video.
  server.on("/gallery/*", HTTP_GET, [](AsyncWebServerRequest *r) {
    String name = r->url().substring(9);
    if (!safeName(name)) { r->send(404); return; }
    serveRange(r, "/data/gallery/" + name);
  });
  server.on("/media/*", HTTP_GET, [](AsyncWebServerRequest *r) {
    String rest = r->url().substring(7);  // e.g. family/beach.mp4
    int slash = rest.indexOf('/');
    if (slash < 0 || !safeName(rest.substring(slash + 1))) { r->send(404); return; }
    String dir = rest.substring(0, slash);
    if (dir != "family" && dir != "sky") { r->send(404); return; }
    serveRange(r, "/www/media/" + rest);
  });

  // The emergency caregiver page, from flash (works without the SD card's pages).
  server.on("/rescue", HTTP_GET, [](AsyncWebServerRequest *r) {
    AsyncWebServerResponse *res = r->beginResponse_P(200, "text/html", (const uint8_t *)RESCUE_PAGE, sizeof RESCUE_PAGE - 1);
    res->addHeader("Cache-Control", "no-store");
    r->send(res);
  });

  // Encyclopedia articles and pictures, out of wiki.pack.
  server.on("/wiki/a/*", HTTP_GET, serveWiki);
  server.on("/wiki/m/*", HTTP_GET, serveWiki);

  // The licence texts and notices on the card (/licenses, beside /www): a list, then each file as text.
  server.on("/licenses/*", HTTP_GET, [](AsyncWebServerRequest *r) {
    String name = r->url().substring(10);
    if (name.length()) {
      if (!safeName(name) || !SD_MMC.exists("/licenses/" + name)) { r->send(404); return; }
      r->send(SD_MMC, "/licenses/" + name, "text/plain; charset=utf-8");
      return;
    }
    std::vector<String> names;
    File dir = SD_MMC.open("/licenses");
    if (dir && dir.isDirectory())
      for (File f = dir.openNextFile(); f; f = dir.openNextFile())
        if (!f.isDirectory()) {
          String n = f.name();
          names.push_back(n.substring(n.lastIndexOf('/') + 1));
        }
    std::sort(names.begin(), names.end(), [](const String &a, const String &b) { return strcasecmp(a.c_str(), b.c_str()) < 0; });
    String html = "<!DOCTYPE html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
                  "<title>Licences</title><body style='font-family:sans-serif'><h1>Licences</h1><ul>";
    for (auto &n : names) html += "<li><a href='" + n + "'>" + n + "</a></li>";
    html += "</ul>";
    r->send(200, "text/html", html);
  });
  server.on("/licenses", HTTP_GET, [](AsyncWebServerRequest *r) { r->redirect("/licenses/"); });

  // Imported encyclopedia files only change when it is re-imported, so browsers may keep them a day.
  server.serveStatic("/wiki/", SD_MMC, "/www/wiki/").setCacheControl("max-age=86400");
  server.serveStatic("/", SD_MMC, "/www/").setDefaultFile("index.html").setCacheControl("max-age=120");

  server.onNotFound([](AsyncWebServerRequest *r) {
    if (r->url().startsWith("/api/")) { err(r, 404, "no such api"); return; }
    if (!sd_ok()) {
      r->send(503, "text/html",
              "<h1 style='font-family:sans-serif'>kinderweb can't find its SD card.</h1>"
              "<p style='font-family:sans-serif'>Ask a grown-up to check the card is pushed in.</p>"
              "<p style='font-family:sans-serif'><a href='/rescue'>Emergency caregiver page</a></p>");
      return;
    }
    // A file that is there but couldn't be opened, because every SD file slot is busy with other
    // downloads: send it anyway, opening it once a slot is free (the sender retries on each ack or
    // poll, ~0.5 s). Answering 404 left pages with missing pictures or scripts when two loaded at once.
    String rel = r->url();
    if (rel.endsWith("/")) rel += "index.html";
    struct stat st;
    if (r->method() == HTTP_GET && rel.indexOf("..") < 0) {
      String p = "/www" + rel;
      bool plain = stat(("/sdcard" + p).c_str(), &st) == 0 && !S_ISDIR(st.st_mode);
      bool gz = !plain && stat(("/sdcard" + p + ".gz").c_str(), &st) == 0;
      if (gz) p += ".gz";
      if (plain || gz) {
        size_t size = st.st_size;
        auto fp = std::make_shared<File>();
        AsyncWebServerResponse *res = r->beginResponse(
            mimeFor(rel), size, [fp, p, size](uint8_t *buf, size_t maxLen, size_t index) -> size_t {
              if (index >= size) return 0;
              if (!*fp) {
                *fp = SD_MMC.open(p, "r");
                if (!*fp) return RESPONSE_TRY_AGAIN;
                fp->seek(index);
              }
              return fp->read(buf, std::min(maxLen, size - index));
            });
        if (gz) res->addHeader("Content-Encoding", "gzip");
        res->addHeader("Cache-Control", rel.startsWith("/wiki/") ? "max-age=86400" : "max-age=120");
        r->send(res);
        return;
      }
    }
    if (SD_MMC.exists("/www/404.html")) {
      AsyncWebServerResponse *res = r->beginResponse(SD_MMC, "/www/404.html", "text/html");
      res->setCode(404);
      r->send(res);
    } else {
      r->send(404, "text/plain", "Not found");
    }
  });
}
