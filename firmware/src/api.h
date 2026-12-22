#pragma once
#include <ESPAsyncWebServer.h>

// Hostname every foreign address is redirected to. Our DNS answers every
// name with the device's IP, so this needs no real DNS entry.
#define KN_HOST "kinderweb.lan"

void api_begin(AsyncWebServer &server);
int kidsOnline();
void sessions_flush();  // save sign-ins to flash if they changed (main loop, every few seconds)
uint32_t lastActivityMs();
bool rebootRequested();
bool lanChangeRequested();  // home network settings changed: the loop applies them (and clears this)
String lanAddress();        // our address on the home network, or "" when not joined (set by main.cpp)
void setLanAddress(const String &ip);
void lanScanStart();        // main.cpp: scan for Wi-Fi networks in the background
String lanScanJson();       // main.cpp: {"scanning":true} or {"networks":[...]} or {"error":...}
bool updateBusy();  // a firmware or SD card update is coming in
// Crash breadcrumbs: where the main loop and the network task last were. They live in memory a
// restart keeps, so after a crash the caregiver page's state shows where each one stopped.
extern volatile uint32_t crumbLoop, crumbNet, crumbLoopAt, crumbNetAt;
#define CRUMB_LOOP(n) do { crumbLoop = (n); crumbLoopAt = millis(); } while (0)
#define CRUMB_NET(n) do { crumbNet = (n); crumbNetAt = millis(); } while (0)
