#pragma once
// The dongle's only port is native USB, run by TinyUSB (see platformio.ini),
// so logs go to a USB CDC serial port created in main.cpp.
#include <USB.h>
extern USBCDC USBSerial;
#define DBG USBSerial
