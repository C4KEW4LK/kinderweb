// The Morning Owl's front page, shared by the paper (owl.html) and the home page.
window.KN_OWL = (() => {
  const mod = (a, n) => ((a % n) + n) % n;
  // The fact for a day: owlfacts.js is in a shuffled order, so the paper takes one a day in turn and
  // shows every fact before any repeats. shift picks a different one for the same day.
  // Gives [fact, catalog id of a page to find out more on, or ''].
  function fact(day, shift = 0) {
    const F = window.KN_OWL_FACTS || [];
    return F.length ? F[mod(day + shift, F.length)] : ['', ''];
  }
  // Fetch owlfacts.js if the page hasn't (the home page only needs it on a quiet day).
  let loading;
  function load() {
    if (window.KN_OWL_FACTS) return Promise.resolve();
    return (loading = loading || new Promise((done) => {
      const s = document.createElement('script');
      s.src = 'assets/owlfacts.js';
      s.onload = s.onerror = done;
      document.head.appendChild(s);
    }));
  }
  // Headline: whatever was biggest news yesterday, or a fact if it was quiet. s is /api/stats.
  function headline(s, day) {
    const y = s.yesterday || {};
    const news = [
      [y.notes, `${y.notes} Note${y.notes === 1 ? ' Zooms' : 's Zoom'} Across The Pinboard`, 'Kids kept the messages flying all day long.'],
      [y.adopts, `${y.adopts} New Pixel Pet${y.adopts === 1 ? ' Finds' : 's Find'} A Home`, 'Pet experts urge new owners to remember snack time.'],
      [y.made, `Art Explosion! ${y.made} New Creation${y.made === 1 ? '' : 's'} In The Gallery`, 'Critics are calling it "the best yesterday ever".'],
      [y.pops, `${y.pops} Bubble${y.pops === 1 ? '' : 's'} Popped Yesterday`, `${s.sheets || 0} whole sheet${s.sheets === 1 ? '' : 's'} of bubble wrap used up so far.`],
      [y.eggs, `Treasure Hunters Strike Gold ${y.eggs} Time${y.eggs === 1 ? '' : 's'}`, 'Sources say more treasure is still hidden out there.'],
      [y.magnets, `Magnets Moved ${y.magnets} Time${y.magnets === 1 ? '' : 's'}`, 'The Magnet Door has never been so busy.'],
    ].filter((n) => n[0] > 0).sort((a, b) => b[0] - a[0]);
    // Half the list away from the fact of the day, so the front page and the fact column differ.
    const half = Math.floor((window.KN_OWL_FACTS || []).length / 2);
    return news[0] || [0, 'Quiet Day In kinderweb; Squirrels Report Record Nap', `Did you know? ${fact(day, half)[0]}`];
  }
  return { fact, load, headline };
})();
