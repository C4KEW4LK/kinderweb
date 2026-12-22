// A kid-friendly emoji picker used by the paint, comic and story tools.
window.KN_EMOJI = {
  People: '😀 😄 😆 😂 🙂 😉 😊 😍 🤩 😎 🤓 🥳 😴 😮 😱 😡 🥺 😭 🤔 🤫 👶 👧 🧒 👦 👩 🧑 👨 👵 👴 🧙 🧚 🧜 🦸 🦹 🤖 👻 👽 🎅 🤴 👸 👮 🧑‍🚀 🧑‍🍳 🧑‍🎨'.split(' '),
  Animals: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🦄 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🦖 🦕 🐙 🦑 🦀 🐠 🐬 🐳 🦈 🐊 🐘 🦒 🦓 🐪 🐿️ 🦔 🐉'.split(' '),
  Nature: '🌲 🌳 🌴 🌵 🌷 🌻 🌹 🍄 🌾 🍁 🍂 🌈 ☀️ 🌤️ ☁️ 🌧️ ⛈️ ❄️ ⛄ 🔥 💧 🌊 🌙 ⭐ 🌟 ✨ ☄️ 🌍 🪐 🌋 🏔️ 🏝️'.split(' '),
  Things: '🏠 🏰 🏫 🏥 ⛺ 🚗 🚌 🚓 🚒 🚜 🚲 🛴 🚂 ✈️ 🚀 🛸 ⛵ 🚢 🎈 🎁 🎂 🍕 🍔 🍟 🌭 🍩 🍪 🍦 🍎 🍌 🍉 🍓 ⚽ 🏀 🎸 🎹 🥁 🎨 📚 ✏️ 🔑 💎 👑 🪄 🧸 🪁'.split(' '),
  Symbols: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💥 💫 💤 💬 💭 ❗ ❓ ➡️ ⬅️ ⬆️ ⬇️ ✅ ❌ 🔴 🟢 🔵 🟡 🎵 🎶 ➕ 💯'.split(' '),
};
// Opens a picker. Resolves with the chosen emoji or null.
window.pickEmoji = function () {
  return new Promise((resolve) => {
    const cats = Object.keys(KN_EMOJI);
    const o = KN.el(`<div class="kn-overlay"><div class="kn-dialog" style="max-width:560px">
      <div class="row" style="justify-content:center;margin-bottom:8px">${cats.map((c, i) => `<button class="btn ${i ? 'alt' : ''}" data-c="${c}" style="padding:6px 10px">${KN_EMOJI[c][0]} ${c}</button>`).join('')}</div>
      <div class="em" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:4px;max-height:50vh;overflow:auto"></div>
      <button class="btn alt cancel" style="margin-top:12px">Cancel</button></div></div>`);
    const grid = o.querySelector('.em');
    const show = (c) => {
      o.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('alt', b.dataset.c !== c));
      grid.innerHTML = KN_EMOJI[c].map((e) => `<button style="font-size:32px;border:0;background:none;padding:4px">${e}</button>`).join('');
    };
    o.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => show(b.dataset.c)));
    grid.onclick = (e) => { const b = e.target.closest('button'); if (b) { o.remove(); resolve(b.textContent); } };
    o.querySelector('.cancel').onclick = () => { o.remove(); resolve(null); };
    show(cats[0]);
    document.body.appendChild(o);
  });
};
