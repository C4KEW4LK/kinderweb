// All live user data. It is held in RAM and written to the SD card by
// state_flush(), which main.cpp calls every 5 seconds. Only the files whose
// data changed are rewritten.
#pragma once
#include <Arduino.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>

constexpr int MAX_PROFILES = 8;
constexpr int MAX_BP = 20;
constexpr int MAX_PETS = 16;
constexpr int MAX_NOTES = 120;
constexpr int MAX_MAGNETS = 96;
constexpr int NUM_BUBBLES = 120;   // one sheet of bubble wrap
constexpr int MAX_GALLERY = 200;

// Wing / feature permission bits (per profile).
enum : uint16_t {
  W_EXPLORE = 1, W_LEARN = 2, W_PLAY = 4, W_CREATE = 8,
  W_NOTES = 16, W_GALLERY = 32, W_PETS = 64, W_ALL = 127,
  W_FULLWIKI = 128,   // the full (Vikidia) encyclopedia: off unless a grown-up ticks it
  W_KNOWN = W_ALL | W_FULLWIKI
};

struct SatchelItem { char title[40]; char url[72]; char icon[12]; };
struct Pet { uint8_t kind; char name[17]; uint32_t fed, played, born; };

struct Profile {
  bool used;
  uint8_t id;
  char name[17];
  char pin[5];
  char avatar[12];
  char color[8];
  uint16_t wings;       // W_* bits
  uint16_t limitMin;    // daily minutes, 0 = no limit
  bool anyHours;        // open hours don't apply to this kid
  uint32_t usedSec;     // seconds used on usedDay
  int32_t usedDay;      // local day number usedSec belongs to
  uint32_t lastSeen;    // epoch seconds
  uint32_t eggs;        // treasure bits
  uint64_t stamps;      // passport stamps: bit n = site with st: n in catalog.js
  uint16_t widgets;     // home widget bits
  uint32_t lastNoteRead;
  char note[201];
  uint8_t nbp;
  SatchelItem bp[MAX_BP];
  uint8_t npets;
  Pet pets[MAX_PETS];
};

// link: a page ("s:" + catalog id) or an artwork ("g:" + gallery id) shared with the note, or empty.
// re: the id of the note this one answers, or 0.
struct Note { uint32_t id, ts, re; uint8_t from, to; char sticker[12]; char text[141]; char link[24]; };
struct Magnet { char ch[8]; int16_t x, y; uint8_t col; };
struct GalleryItem { uint32_t id, ts, size; uint8_t owner; char kind[10]; char title[33]; char ext[5]; };

struct DayStats { int32_t day; uint16_t notes, adopts, pops, creations, magnets, eggs; };

struct Settings {
  char ssid[33];
  char pass[65];          // empty = open network
  bool lanOn;              // also join a home network (off by default)
  char lanSsid[33];
  char lanPass[65];        // never sent back to the caregiver page
  char parentPin[13];  // 4..12 digits
  bool pinChanged;
  uint16_t openMin, closeMin;  // local minutes after midnight
  uint8_t windDown;            // minutes of warning before the end
  int16_t tzOff;               // JS getTimezoneOffset(): minutes behind UTC
  uint8_t led;                 // LED brightness: 0 off (warnings only), 1 dim, 2 normal, 3 bright, 4 brightest
  uint8_t lcd;                 // screen brightness: 0 dimmest, 1 dim, 2 medium, 3 bright, 4 brightest
  uint32_t nextId;
};

struct State {
  Settings set;
  Profile prof[MAX_PROFILES];
  Note notes[MAX_NOTES];  int nnotes;
  Magnet mag[MAX_MAGNETS]; int nmag; uint32_t magnetRev;
  uint8_t bubbles[NUM_BUBBLES / 8]; uint32_t bubblesRev, sheets;
  GalleryItem gal[MAX_GALLERY]; int ngal;
  DayStats today, yesterday;
};

extern State S;
extern SemaphoreHandle_t stateMux;

enum Dirty : uint8_t { D_PROFILES = 1, D_BUZZ = 2, D_SHARED = 4, D_GALLERY = 8 };
void markDirty(uint8_t what);

struct Lock {
  Lock() { xSemaphoreTakeRecursive(stateMux, portMAX_DELAY); }
  ~Lock() { xSemaphoreGiveRecursive(stateMux); }
};

void state_init();          // load from SD (or defaults)
void state_flush();         // write dirty files; safe to call often
bool sd_ok();

// Clock. Browsers report their time; until one does, time is unknown.
bool clockSet();
uint32_t nowEpoch();
void setClock(uint32_t epoch, int tzOff);
int localMinutes();          // -1 when the clock is unknown
int32_t localDay();          // day number in local time (uptime-based if unknown)

Profile *findProfile(uint8_t id);
DayStats &stats();           // today's stats, rolled over at local midnight
void copyStr(char *dst, size_t n, const char *src);
uint32_t newId();
