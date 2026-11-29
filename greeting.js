/* Spoken welcome on the first page.
 * Uses the browser's built-in text-to-speech (no audio file needed).
 * It tries to speak as soon as the page opens. Browsers block sound until the visitor has
 * interacted with the page, so when that happens it speaks on the first click / tap / key
 * press while the first page is on screen. Plays once per visit to the page.
 */
(function () {
  const GREETING = 'Hi, I am Pooja Khatane, a passionate and curious lawyer. Welcome to my portfolio.';

  const synth = window.speechSynthesis;
  const portrait = document.getElementById('heroPortrait');
  const bubble = document.getElementById('greetingBubble');
  const textEl = document.getElementById('greetingText');
  if (!portrait || !bubble || !textEl) return;

  // Character video: respect "reduce motion" by holding it on its first frame.
  const video = document.getElementById('heroVideo');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotionPreference() {
    if (!video) return;
    if (reduceMotion && reduceMotion.matches) {
      video.removeAttribute('autoplay');
      video.pause();
      video.currentTime = 0;
    } else if (video.paused) {
      const p = video.play();
      if (p && p.catch) p.catch(() => { /* autoplay blocked: the poster image stays */ });
    }
  }
  applyMotionPreference();
  if (reduceMotion && reduceMotion.addEventListener) reduceMotion.addEventListener('change', applyMotionPreference);

  // Wrap each word in a span so it can be highlighted as it is spoken.
  const words = [];
  textEl.textContent = '';
  GREETING.split(/(\s+)/).reduce((charIndex, part) => {
    if (/^\s+$/.test(part)) {
      textEl.appendChild(document.createTextNode(part));
    } else if (part) {
      const span = document.createElement('span');
      span.className = 'greeting-word';
      span.textContent = part;
      textEl.appendChild(span);
      words.push({ el: span, start: charIndex, end: charIndex + part.length });
    }
    return charIndex + part.length;
  }, 0);

  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return; // bubble text still shows

  let speaking = false;
  let played = false;
  let fallbackTimer = null;
  let gotBoundary = false;

  // Prefer a natural British English female voice, then Indian English, then any English.
  function pickVoice() {
    const voices = synth.getVoices();
    if (!voices.length) return null;
    const female = /female|sonia|libby|hazel|susan|kate|serena|neerja|heera|veena|zira|aria|jenny|samantha|karen|moira|tessa/i;
    const natural = /natural|online|google/i;
    const score = (v) => {
      let s = 0;
      if (/^en[-_]GB/i.test(v.lang)) s += 40;
      else if (/^en[-_]IN/i.test(v.lang)) s += 32;
      else if (/^en/i.test(v.lang)) s += 20;
      else return -1;
      if (female.test(v.name)) s += 25;
      if (natural.test(v.name)) s += 10;
      if (/male/i.test(v.name) && !/female/i.test(v.name)) s -= 30;
      return s;
    };
    return voices.slice().sort((a, b) => score(b) - score(a))[0] || null;
  }
  let voice = pickVoice();

  function highlight(i) {
    words.forEach((w, j) => {
      w.el.classList.toggle('is-current', j === i);
      w.el.classList.toggle('is-done', j < i);
    });
  }

  function clearHighlight(allDone) {
    words.forEach((w) => {
      w.el.classList.remove('is-current');
      w.el.classList.toggle('is-done', !!allDone);
    });
  }

  // Start the character's movement together with her voice.
  function restartVideo() {
    if (!video || (reduceMotion && reduceMotion.matches)) return;
    try { video.currentTime = 0; } catch (e) { /* not seekable yet */ }
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  // Some voices never fire word events; step through the words on an estimated schedule instead.
  function startFallback(rate) {
    let i = 0;
    const step = () => {
      if (!speaking || gotBoundary) return;
      highlight(i);
      const word = words[i] ? words[i].el.textContent : '';
      const pause = /[.,]$/.test(word) ? 260 : 0;
      i += 1;
      if (i < words.length) fallbackTimer = setTimeout(step, (110 + (word.length || 4) * 55 + pause) / rate);
    };
    step();
  }

  function finish(allDone) {
    speaking = false;
    clearTimeout(fallbackTimer);
    bubble.classList.remove('is-speaking');
    clearHighlight(allDone);
  }

  function speak() {
    if (played || speaking) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(GREETING);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'en-GB'; }
    u.rate = 0.95;
    u.pitch = 1.05;
    gotBoundary = false;

    u.onstart = () => {
      speaking = true;
      played = true;
      removeListeners();
      bubble.classList.add('is-speaking');
      restartVideo();
      fallbackTimer = setTimeout(() => { if (!gotBoundary) startFallback(u.rate); }, 350);
    };
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      gotBoundary = true;
      clearTimeout(fallbackTimer);
      const i = words.findIndex((w) => e.charIndex >= w.start && e.charIndex < w.end);
      if (i !== -1) highlight(i);
    };
    u.onend = () => finish(true);
    u.onerror = () => finish(false); // e.g. "not-allowed" before any interaction: wait for one
    synth.speak(u);
  }

  // "On the first page" = the first section is on screen (on phones the character sits below the name).
  const firstPage = document.getElementById('section-01') || portrait;
  function heroInView() {
    const r = firstPage.getBoundingClientRect();
    return r.bottom > 120 && r.top < window.innerHeight - 120 && r.width > 0;
  }

  // 1) Try straight away when the page opens on the first page.
  function tryOnLoad() {
    if (document.hidden || !heroInView()) return;
    voice = pickVoice() || voice;
    speak();
  }
  if (synth.getVoices().length) {
    setTimeout(tryOnLoad, 600);
  } else if (synth.addEventListener) {
    synth.addEventListener('voiceschanged', function once() {
      synth.removeEventListener('voiceschanged', once);
      voice = pickVoice();
      tryOnLoad();
    });
    setTimeout(tryOnLoad, 1500); // voices never announced: try with the default voice
  }
  if (synth.addEventListener) synth.addEventListener('voiceschanged', () => { voice = pickVoice() || voice; });

  // 2) If the browser blocked it, speak on the first interaction while the first page is on screen.
  const events = ['pointerdown', 'keydown', 'touchend'];
  function onInteraction(e) {
    if (e.type === 'keydown' && e.key === 'Escape') return;
    if (played || speaking) { removeListeners(); return; }
    if (heroInView()) speak();
  }
  function removeListeners() { events.forEach((t) => window.removeEventListener(t, onInteraction, true)); }
  events.forEach((t) => window.addEventListener(t, onInteraction, true));

  // Stop talking if the visitor leaves the tab.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && speaking) { synth.cancel(); finish(false); }
  });
})();
