/* Entry screen + spoken welcome on the first page.
 * Browsers only allow a page to make sound after the visitor clicks, taps or presses a key,
 * so the site opens on a short entry screen: clicking "Open the case file" starts the voice
 * and the character video together. The voice is the browser's own text to speech; we pick
 * the most natural one available (Edge "Natural" voices, Google voices in Chrome, Apple's
 * enhanced voices) and only fall back to the older, more robotic system voices.
 */
(function () {
  const GREETING = 'Hi, I am Pooja Khatane, a passionate and curious lawyer. Welcome to my portfolio.';

  const synth = window.speechSynthesis;
  const gate = document.getElementById('entryGate');
  const gateOpen = document.getElementById('entryGateOpen');
  const gateSilent = document.getElementById('entryGateSilent');
  const bubble = document.getElementById('greetingBubble');
  const textEl = document.getElementById('greetingText');
  const video = document.getElementById('heroVideo');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  const canSpeak = !!synth && typeof SpeechSynthesisUtterance !== 'undefined';

  // ---------- Character video: respect "reduce motion" by holding the first frame ----------
  function applyMotionPreference() {
    if (!video) return;
    if (reduceMotion && reduceMotion.matches) {
      video.removeAttribute('autoplay');
      video.pause();
      video.currentTime = 0;
    } else if (video.paused) {
      const p = video.play();
      if (p && p.catch) p.catch(() => { /* blocked: the poster image stays */ });
    }
  }
  applyMotionPreference();
  if (reduceMotion && reduceMotion.addEventListener) reduceMotion.addEventListener('change', applyMotionPreference);

  function restartVideo() {
    if (!video || (reduceMotion && reduceMotion.matches)) return;
    try { video.currentTime = 0; } catch (e) { /* not seekable yet */ }
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  // ---------- Speech bubble words, so each can light up as it is spoken ----------
  const words = [];
  if (textEl) {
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
  }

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

  // ---------- Voice choice: natural sounding first, robotic system voices last ----------
  const FEMALE = /female|neerja|aashi|ananya|kavya|sonia|libby|maisie|bella|hollie|olivia|abbie|aria|jenny|ava|emma|michelle|ana\b|natasha|clara|sara|hazel|susan|kate|serena|zira|samantha|karen|moira|tessa|fiona|veena|heera|isha|lekha|rishika|google uk english female|google us english/i;
  const MALE = /\bmale\b|david|mark|george|ryan|guy|thomas|daniel|alex\b|fred|rishi|prabhat|brian|andrew|christopher|eric|roger|steffan|william|oliver|arthur|ravi|hemant|madhur/i;
  function scoreVoice(v) {
    if (!/^en([-_]|$)/i.test(v.lang)) return -1;
    let s = 0;
    if (/natural|neural/i.test(v.name)) s += 100;                 // Edge / Windows natural voices
    else if (/^google/i.test(v.name)) s += 70;                     // Chrome's network voices
    else if (/enhanced|premium|siri/i.test(v.name)) s += 70;       // Apple's better voices
    else if (v.localService === false) s += 30;                    // other online voices
    if (/^en[-_]IN/i.test(v.lang)) s += 12;
    else if (/^en[-_]GB/i.test(v.lang)) s += 10;
    else if (/^en[-_](US|AU|IE)/i.test(v.lang)) s += 6;
    if (MALE.test(v.name) && !/female/i.test(v.name)) s -= 60;
    else if (FEMALE.test(v.name)) s += 20;
    return s;
  }
  function pickVoice() {
    if (!canSpeak) return null;
    const voices = synth.getVoices().filter((v) => scoreVoice(v) >= 0);
    if (!voices.length) return null;
    return voices.sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
  }
  // Chrome loads its voice list a moment after the page opens.
  function voicesReady(maxWait) {
    return new Promise((resolve) => {
      if (!canSpeak || synth.getVoices().length) return resolve();
      const done = () => { synth.removeEventListener && synth.removeEventListener('voiceschanged', done); resolve(); };
      if (synth.addEventListener) synth.addEventListener('voiceschanged', done);
      setTimeout(done, maxWait);
    });
  }
  if (canSpeak) synth.getVoices(); // start loading the list early

  // ---------- Speaking ----------
  let speaking = false;
  let fallbackTimer = null;
  let gotBoundary = false;

  // Some voices never report word timings; step through the words on an estimate instead.
  function startFallback(rate) {
    let i = 0;
    const step = () => {
      if (!speaking || gotBoundary) return;
      highlight(i);
      const word = words[i] ? words[i].el.textContent : '';
      const pause = /[.,]$/.test(word) ? 300 : 0;
      i += 1;
      if (i < words.length) fallbackTimer = setTimeout(step, (120 + (word.length || 4) * 58 + pause) / rate);
    };
    step();
  }

  function finish(allDone) {
    speaking = false;
    clearTimeout(fallbackTimer);
    if (bubble) bubble.classList.remove('is-speaking');
    clearHighlight(allDone);
  }

  function speak() {
    if (!canSpeak || speaking) return;
    synth.cancel();
    const voice = pickVoice();
    const u = new SpeechSynthesisUtterance(GREETING);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'en-GB'; }
    // Natural voices sound best untouched; slow the older system voices slightly.
    const natural = voice && scoreVoice(voice) >= 70;
    u.rate = natural ? 1 : 0.92;
    u.pitch = 1;
    gotBoundary = false;

    u.onstart = () => {
      speaking = true;
      if (bubble) bubble.classList.add('is-speaking');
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
    u.onerror = () => finish(false);
    synth.speak(u);
  }

  // ---------- Entry screen ----------
  function closeGate(withSound) {
    if (!gate || gate.classList.contains('is-leaving')) return;
    gate.classList.add('is-leaving');
    document.body.classList.remove('gate-active');
    setTimeout(() => { gate.hidden = true; }, 650);

    // Land on the first page even if the link pointed further down.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    restartVideo();

    if (!withSound) return;
    if (canSpeak && synth.getVoices().length) speak(); // still inside the click: start at once
    else voicesReady(1500).then(speak);
  }

  if (gate && gateOpen) {
    gateOpen.addEventListener('click', () => closeGate(true));
    if (gateSilent) gateSilent.addEventListener('click', () => closeGate(false));
    gate.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeGate(false); }
      if (e.key === 'Tab') { // keep keyboard focus on the two buttons
        const items = [gateOpen, gateSilent].filter(Boolean);
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      }
    });
    gateOpen.focus({ preventScroll: true });
  } else {
    document.body.classList.remove('gate-active');
  }

  // Stop talking if the visitor leaves the tab.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && speaking) { synth.cancel(); finish(false); }
  });
})();
