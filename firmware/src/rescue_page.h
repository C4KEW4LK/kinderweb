#pragma once
// The emergency caregiver page, served from flash at /rescue so it works even when the SD card's
// pages are broken, out of date or missing. It needs nothing from the card: one page, no shared
// scripts or styles, and only the caregiver API the normal page uses. tools/mock_server.py reads
// the HTML out of this file, so the mock serves exactly this page too.
static const char RESCUE_PAGE[] = R"KWRESCUE(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>kinderweb emergency page</title>
<style>
  body { font-family: system-ui, sans-serif; background: #fff6e6; color: #1f2a44; margin: 0; padding: 16px; }
  main { max-width: 520px; margin: 0 auto; }
  h1 { font-size: 24px; margin: 8px 0 4px; }
  .card { background: #fff; border-radius: 16px; padding: 16px; margin: 14px 0; box-shadow: 0 2px 0 #0001; }
  h2 { font-size: 19px; margin: 0 0 8px; }
  p { margin: 6px 0; }
  .small { font-size: 14px; color: #5a6275; }
  input[type=password] { font-size: 24px; text-align: center; width: 100%; box-sizing: border-box; padding: 10px; border: 2px solid #ccd; border-radius: 12px; }
  input[type=file] { font-size: 16px; max-width: 100%; }
  button { font: inherit; font-weight: 800; font-size: 17px; border: 0; border-radius: 12px; padding: 12px 18px; margin-top: 8px; background: #3ddc97; color: #10301f; }
  button.pink { background: #ff6fae; color: #fff; }
  button:disabled { opacity: .45; }
  progress { width: 100%; height: 16px; }
  .err { color: #c00; min-height: 1.2em; }
  .ok { color: #11753f; }
</style>
</head>
<body>
<main>
  <h1>kinderweb emergency page</h1>
  <p class="small">Built into kinderweb itself, so it works even when the SD card's pages don't. The normal caregiver page is <a href="/parent.html">here</a>.</p>
  <div id="login" class="card" hidden>
    <h2>Grown-ups only</h2>
    <p class="small">Enter the caregiver PIN. With no SD card it is <b>1234</b>.</p>
    <form id="loginForm"><input type="password" inputmode="numeric" maxlength="12" id="pin" autocomplete="current-password">
    <p class="err" id="loginErr"></p><button type="submit" style="width:100%">Open</button></form>
  </div>
  <div id="tools" hidden>
    <div class="card"><h2>Status</h2><p id="status"></p></div>
    <div class="card"><h2>Update pages</h2>
      <p class="small">Choose <b>kinderweb-pages.zip</b> or <b>kinderweb-encyclopedia.zip</b> from the kinderweb flasher page. Don't unzip it first.</p>
      <input type="file" id="zipFile" accept=".zip"><br><button id="zipGo" disabled>Install pages</button>
      <div id="zipProg" hidden><progress max="1" value="0"></progress><p class="small" id="zipMsg"></p></div></div>
    <div class="card"><h2>Firmware update</h2>
      <p class="small">Choose <b>kinderweb-update.bin</b>. kinderweb restarts when it's done.</p>
      <input type="file" id="fwFile" accept=".bin"><br><button id="fwGo" disabled>Install update</button>
      <div id="fwProg" hidden><progress max="1" value="0"></progress><p class="small" id="fwMsg"></p></div></div>
    <div class="card"><h2>Restart</h2><button class="pink" id="reboot">Restart kinderweb</button><p class="small" id="rebootMsg"></p></div>
  </div>
</main>
<script>
const $ = (id) => document.getElementById(id);
const gb = (b) => (b / 1e9).toFixed(1) + ' GB';
async function post(path, data) {
  const r = await fetch(path, { method: 'POST', credentials: 'same-origin', body: new URLSearchParams(data) });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(j.error || 'error ' + r.status), { status: r.status });
  return j;
}
async function load() {
  let r;
  try { r = await fetch('/api/parent/state?t=' + Date.now(), { credentials: 'same-origin' }); }
  catch (e) { $('login').hidden = false; $('loginErr').textContent = "Can't reach kinderweb."; return; }
  if (r.status === 401) { $('login').hidden = false; $('tools').hidden = true; $('pin').focus(); return; }
  const s = await r.json();
  $('login').hidden = true; $('tools').hidden = false;
  $('status').innerHTML = 'Firmware: <b>' + (s.fw || 'unknown') + '</b><br>SD card: ' +
    (s.sd ? gb(s.sdUsed) + ' used of ' + gb(s.sdTotal) : '<b style="color:#c00">not found</b>');
}
$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post('/api/parent/login', { pin: $('pin').value, t: Date.now(), tz: new Date().getTimezoneOffset() }); $('loginErr').textContent = ''; load(); }
  catch (err) { $('loginErr').textContent = err.status === 429 ? 'Too many tries. Wait a minute.' : 'That PIN is not right.'; }
};
function sender(fileId, goId, progId, msgId, url, done) {
  $(fileId).onchange = () => { $(goId).disabled = !$(fileId).files.length; };
  $(goId).onclick = () => {
    const f = $(fileId).files[0];
    if (!f) return;
    const bar = $(progId).querySelector('progress'), msg = $(msgId);
    $(progId).hidden = false; $(goId).disabled = $(fileId).disabled = true;
    msg.className = 'small'; msg.textContent = 'Sending...';
    const fd = new FormData();
    fd.append('file', f, f.name);
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.upload.onprogress = (e) => { bar.value = e.loaded / e.total; msg.textContent = 'Sending... ' + Math.round((100 * e.loaded) / e.total) + '%'; };
    x.onloadend = () => {
      let j = {};
      try { j = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && j.ok) { msg.className = 'small ok'; msg.textContent = done(j); }
      else msg.textContent = 'Failed: ' + (j.error || (x.status ? 'error ' + x.status : 'connection lost, try again')) + '.';
      $(goId).disabled = $(fileId).disabled = false;
    };
    x.send(fd);
  };
}
sender('zipFile', 'zipGo', 'zipProg', 'zipMsg', '/api/parent/sdzip', (j) => 'Done: ' + j.files + ' files updated.');
sender('fwFile', 'fwGo', 'fwProg', 'fwMsg', '/api/parent/firmware', () => 'Installed. kinderweb is restarting: reconnect to its Wi-Fi in about 15 seconds.');
$('reboot').onclick = async () => {
  if (!confirm('Restart kinderweb? Kids will be logged out.')) return;
  try { await post('/api/parent/action', { what: 'reboot' }); $('rebootMsg').textContent = 'Restarting: reconnect to the Wi-Fi in about 10 seconds.'; }
  catch (e) { $('rebootMsg').textContent = e.message; }
};
load();
</script>
</body>
</html>
)KWRESCUE";
