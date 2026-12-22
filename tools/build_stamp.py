# PlatformIO pre-script: write firmware/src/build_stamp.h with the time of this build, so the
# caregiver page shows when the installed firmware was really built. (The app description's date
# is frozen: it comes from the framework's prebuilt libraries, not from our build.)
Import("env")
import os, time
path = os.path.join(env.subst("$PROJECT_SRC_DIR"), "build_stamp.h")
stamp = time.strftime("%Y-%m-%d %H:%M")
text = '#pragma once\n#define KN_BUILD_TIME "%s"\n#define KN_BUILD_ENV "%s"\n' % (stamp, env.subst("$PIOENV"))
old = open(path).read() if os.path.exists(path) else ""
if old != text:
    with open(path, "w") as f:
        f.write(text)
