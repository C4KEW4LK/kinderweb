# Patched copy of ESPAsyncWebServer-esphome 3.3.0

The original is https://github.com/esphome/ESPAsyncWebServer (LGPL-3.0: see LICENSE, which builds on
GPL-3.0.txt). This copy was modified for kinderweb in December 2026, as described below, and stays under
LGPL-3.0. It is copied here because
kinderweb changes `src/WebResponses.cpp`, `src/WebRequest.cpp` and `src/ESPAsyncWebServer.h`. Search
those files for "kinderweb patch" to find the changes.

`AsyncClient::write()` accepts fewer bytes than it was given, or none, when lwIP is short of buffers.
The original code counted every byte as sent anyway. Under load (around five or more page loads at
once) a response lost data and hung part-way, and the browser waited for bytes that never came. The
patch uses `add()` and `send()`, counts only what `add()` accepted, and keeps the rest for the next
ack or poll. This applies to basic (in-memory) responses and to non-chunked, non-template stream and
file responses.

`close(true)` calls are written as `close()`. The AsyncTCP used here (ESP32Async 3.4.10) ignores the
argument and marks `close(bool)` deprecated, so this only silences the warnings.

A cap on how many requests are served at once (`WebRequest.cpp`, `ESPAsyncWebServer.h`). Each request
being served holds an open file, buffers and lwIP memory, and a dozen at once took the free memory near
zero. When a request has been read, the app's `kn_request_gate` decides whether it starts now or
waits; a waiting request is asked again on each poll (about every half second), with its rx timeout
off. `kn_active_requests` (and `kn_active_big`, for the ones the gate marks big) count those being
served, and a request's destructor frees its slot.
