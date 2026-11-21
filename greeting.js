/* Spoken welcome on the first page.
 * Uses the browser's built-in text-to-speech (no audio file needed).
 * Browsers only allow sound after the visitor interacts, so the greeting plays on the
 * first click / tap / key press while the first page is on screen, or via the button.
 */
(function () {
  const GREETING = 'Hi, I am Pooja Khatane, a passionate and curious lawyer. Welcome to my portfolio.';
  const STOP_KEY = 'greetingStopped';

  const synth = window.speechSynthesis;
  const portrait = document.getElementById('heroPortrait');
  const bubble = document.getElementById('greetingBubble');
  const textEl = document.getElementById('greetingText');
  const btn = document.getElementById('greetingBtn');
  if (!portrait || !bubble || !textEl || !btn) return;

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

  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
    btn.hidden = true; // no voice support: the bubble still shows the welcome text
    return;
  }

  let speaking = false;
  let played = false;
  let fallbackTimer = null;
  let gotBoundary = false;

  const storage = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };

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
  if (synth.addEventListener) synth.addEventListener('voiceschanged', () => { voice = pickVoice(); });

  function setButton(isSpeaking) {
    btn.querySelector('[aria-hidden]').textContent = isSpeaking ? '■' : '▶';
    btn.querySelector('.greeting-btn-label').textContent = isSpeaking ? 'STOP' : (played ? 'HEAR AGAIN' : 'HEAR WELCOME');
    btn.setAttribute('aria-label', isSpeaking ? "Stop Pooja's spoken welcome" : "Play Pooja's spoken welcome");
  }

  function highlight(i) {
    words.forEach((w, j) => {
      w.el.classList.toggle('is-current', j === i);
      w.el.classList.toggle('is-done', j < i);
    });
  }

  // Start the character's movement together with her voice.
  function restartVideo() {
    if (!video || (reduceMotion && reduceMotion.matches)) return;
    try { video.currentTime = 0; } catch (e) { /* not seekable yet */ }
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  function clearHighlight(allDone) {
    words.forEach((w) => {
      w.el.classList.remove('is-current');
      w.el.classList.toggle('is-done', !!allDone);
    });
  }

  // Some voices never fire word events; step through the words on an estimated schedule instead.
  function startFallback(rate) {
    let i = 0;
    const step = () => {
      if (!speaking || gotBoundary) return;
      highlight(i);
      const len = words[i] ? words[i].el.textContent.length : 4;
      const pause = /[.,]$/.test(words[i] ? words[i].el.textContent : '') ? 260 : 0;
      i += 1;
      if (i < words.length) fallbackTimer = setTimeout(step, (110 + len * 55 + pause) / rate);
    };
    step();
  }

  function finish(allDone) {
    speaking = false;
    clearTimeout(fallbackTimer);
    bubble.classList.remove('is-speaking');
    clearHighlight(allDone);
    setButton(false);
  }

  function speak() {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(GREETING);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'en-GB'; }
    u.rate = 0.95;
    u.pitch = 1.05;
    gotBoundary = false;

    u.onstart = () => {
      speaking = true;
      played = true;
      bubble.classList.add('is-speaking');
      restartVideo();
      setButton(true);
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
    u.onerror = () => finish(false);
    synth.speak(u);
  }

  window.toggleGreeting = function () {
    if (speaking) {
      synth.cancel();
      finish(false);
      storage.set(STOP_KEY, '1'); // visitor stopped it: don't auto-play on later visits
    } else {
      storage.set(STOP_KEY, '');
      speak();
    }
  };

  // Auto-play on the first interaction while the first page is on screen.
  function heroInView() {
    const r = portrait.getBoundingClientRect();
    return r.bottom > 80 && r.top < window.innerHeight - 80 && r.width > 0;
  }
  function onFirstInteraction(e) {
    if (e.type === 'keydown' && e.key === 'Escape') return;
    removeListeners();
    if (played || speaking || storage.get(STOP_KEY) === '1') return;
    if (btn.contains(e.target)) return; // the button handles itself
    if (heroInView()) speak();
  }
  const events = ['pointerdown', 'keydown', 'touchend'];
  function removeListeners() { events.forEach((t) => window.removeEventListener(t, onFirstInteraction, true)); }
  events.forEach((t) => window.addEventListener(t, onFirstInteraction, true));

  // Stop talking if the visitor leaves the tab.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && speaking) { synth.cancel(); finish(false); }
  });

  setButton(false);
})();
