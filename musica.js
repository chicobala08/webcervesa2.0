// ===== Música de fons: llista aleatòria (Balatro, Bloons TD 5, Plants vs. Zombies, Sonic Mania) des dels vídeos de YouTube =====
// L'àudio no s'allotja a la web: sona dins el reproductor oficial, que es veu al panell de so (botó ♪).
// Si YouTube no es pot carregar, torna el tema original fet amb Web Audio. Al concurs sona la mateixa música.
(() => {
  const KEY = 'cervesa-musica', VOL_KEY = 'cervesa-musica-volum';
  const btn = document.getElementById('musicBtn');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { btn?.remove(); return; }
  let wanted = true, volume = .6;
  try {
    wanted = localStorage.getItem(KEY) !== 'off';
    const v = parseFloat(localStorage.getItem(VOL_KEY)); if (!Number.isNaN(v)) volume = Math.min(1, Math.max(0, v));
  } catch (e) {}

  let ctx = null, master = null, bus = null, timer = 0, playing = false, noiseBuf = null;

  // ----- Reproductor oficial (YouTube IFrame API) -----
  // Llista de cançons (vídeos oficials). Sonen en ordre aleatori, sense repetir la mateixa dues vegades seguides.
  const TRACKS = [
    { id: 'OnGQeVTt4KI', start: 0, end: 236, title: 'Main Theme', game: 'Balatro', by: 'LouisF' },            // OST oficial 0:00-3:56
    { id: 'OnGQeVTt4KI', start: 474, end: 708, title: 'Arcana Theme', game: 'Balatro', by: 'LouisF' },        // OST oficial 7:54-11:48
    { id: 'l-nLbVLieLo', start: 0, end: 0, title: 'Volcano Theme', game: 'Bloons TD 5', by: 'Tim Haywood' },
    { id: '4LwsbE3tZlI', start: 0, end: 0, title: 'Crazy Dave', game: 'Plants vs. Zombies', by: 'Laura Shigihara' },
    { id: 'NIWyZmFSep0', start: 0, end: 0, title: 'Lights, Camera, Action!', game: 'Sonic Mania', by: 'Tee Lopes' },
    { id: 'vtAxGidDY7o', start: 0, end: 0, title: 'Grasswalk', game: 'Plants vs. Zombies', by: 'Laura Shigihara' },
    { id: 'lr4vi_XAjQQ', start: 0, end: 0, title: 'Loonboon', game: 'Plants vs. Zombies', by: 'Laura Shigihara' },
    { id: 'jvOY2RvuvGs', start: 0, end: 0, title: 'Inkwell Isle One', game: 'Cuphead', by: 'Kristofer Maddigan' },
    { id: '2clUY-OsCpY', start: 0, end: 0, title: 'Floral Fury', game: 'Cuphead', by: 'Kristofer Maddigan' },
    { id: 'ys4rkcMbtjY', start: 0, end: 0, title: 'Everybody Falls', game: 'Fall Guys', by: 'Jukio Kallio i Daniel Hagström' },
    { id: 'S20YJA6CoZo', start: 0, end: 0, title: 'Overworld Day', game: 'Terraria', by: 'Scott Lloyd Shelly' },
    { id: 'x5S_dM5N4pk', start: 0, end: 0, title: 'Valse Seine (menú)', game: 'Overcooked', by: 'Christian Marsac' },
    { id: 'kK81m-A3qpU', start: 0, end: 0, title: 'otherside', game: 'Minecraft', by: 'Lena Raine' },
    { id: '_C9D3w9Po9A', start: 0, end: 0, title: "Nate's House", game: 'Yo-kai Watch', by: 'Kenichiro Saigo' }
  ];
  let cur = Math.floor(Math.random() * TRACKS.length), ytErrors = 0, ytPlayedOnce = false, ytStalled = false;
  let paintCredit = () => {};
  let yt = null, ytReady = false, ytFailed = false, ytWant = false, ytLoading = false, ytVol = 0, ytFadeTimer = 0, ytLoopTimer = 0, ytCheckTimer = 0;
  // Dos reproductors: el que sona ("live") i un d'amagat ("cue") que va carregant la cançó següent en silenci.
  // Si la cançó següent té anunci, l'anunci passa al reproductor amagat sense que se senti; quan comença la cançó,
  // es deixa en pausa al principi i, quan acaba la que sona, es passa a l'altra sense cap silenci.
  const ytBox = document.createElement('div');
  ytBox.className = 'yt-box';
  ytBox.style.cssText = 'position:fixed;left:-10000px;top:0;width:216px;height:122px;z-index:241;border-radius:10px;overflow:hidden;pointer-events:none';
  document.body.appendChild(ytBox);
  const mkDeck = () => {
    const w = document.createElement('div');
    w.style.cssText = 'position:absolute;left:0;top:0;width:216px;height:122px';
    ytBox.appendChild(w);
    return { w, p: null, i: -1, ready: false, phase: 'idle', lastT: -1, since: 0 };
  };
  let live = mkDeck(), cue = mkDeck();
  const placeDecks = () => { live.w.style.left = '0px'; cue.w.style.left = '-20000px'; };
  placeDecks();
  const pickNext = () => {
    const avoid = new Set([cur]); if (cue.phase !== 'idle') avoid.add(cue.i);
    const pool = TRACKS.map((_, k) => k).filter(k => !avoid.has(k));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : cur;
  };
  const ytTarget = () => Math.round(70 * volume);
  function ytFadeTo(v, ms, after) {
    clearInterval(ytFadeTimer);
    if (!ytReady) return;
    const p = yt, from = ytVol, t0 = performance.now();
    ytFadeTimer = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      ytVol = from + (v - from) * k; try { p.setVolume(Math.round(ytVol)); } catch (e) {}
      if (k >= 1) { clearInterval(ytFadeTimer); after && after(); }
    }, 40);
  }
  function ytFail() {
    if (ytFailed) return;
    ytFailed = true; ytWant = false; clearInterval(ytLoopTimer); clearTimeout(ytCheckTimer);
    [live, cue].forEach(d => { try { d.p && d.p.destroy(); } catch (e) {} d.p = null; d.phase = 'idle'; });
    // torna el tema original si la música havia de sonar
    if (playing && theme === 'menu' && ctx) {
      nextBar = ctx.currentTime + .1;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime);
      master.gain.linearRampToValueAtTime(target(), ctx.currentTime + 2);
    }
    paintNow(); try { paint(); } catch (e) {}
  }
  function ytLoad() {
    if (live.p || ytLoading || ytFailed) return;
    ytLoading = true;
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev && prev();
      try { makePlayer(live, cur, false); } catch (err) { ytFail(); }
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api'; s.async = true; s.onerror = ytFail;
    document.head.appendChild(s);
    setTimeout(() => { if (!ytReady) ytFail(); }, 9000);     // sense connexió o bloquejat: tema original
  }
  function makePlayer(d, i, autoplay) {
    try { d.p && d.p.destroy(); } catch (e) {}
    d.w.innerHTML = '<div></div>';
    d.p = null; d.ready = false; d.i = i; d.lastT = -1; d.since = performance.now();
    d.phase = d === cue ? 'loading' : 'live';
    const t = TRACKS[i];
    const p = new YT.Player(d.w.firstChild, {
      width: 216, height: 122, videoId: t.id,
      playerVars: { start: t.start, ...(t.end ? { end: t.end } : {}), ...(autoplay ? { autoplay: 1, mute: 1 } : {}), controls: 0, disablekb: 1, modestbranding: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0 },
      events: {
        onReady: () => {
          if (d.p !== p) return;
          d.ready = true; try { p.mute(); p.setVolume(0); } catch (e) {}
          if (d === live) liveReady(p);
          else if (d.phase === 'loading') { try { p.playVideo(); } catch (e) {} }
        },
        onStateChange: e => { if (d.p === p && d === live) liveState(e.data); },
        onError: () => { if (d.p !== p) return; if (d === live) { if (++ytErrors >= TRACKS.length) ytFail(); else nextTrack(); } else cueRetry(); }
      }
    });
    d.p = p;
    return p;
  }
  function liveReady(p) {
    yt = p; ytReady = true; ytVol = 0; gate();
    if (ytWant) ytOn(); else try { p.pauseVideo(); } catch (e) {}
  }
  function liveState(s) {
    if (s === 1) { ytErrors = 0; ytPlayedOnce = true; ytStalled = false; } else if (s !== 2) gate();
    if (s === 0 && ytWant) nextTrack();
  }
  // ----- Reproductor amagat: prepara la cançó següent -----
  function ensureCue() {
    if (ytFailed || !window.YT || !YT.Player || cue.phase !== 'idle' || TRACKS.length < 2) return;
    try { makePlayer(cue, pickNext(), true); } catch (e) {}
  }
  function cueRetry() { cue.phase = 'idle'; ensureCue(); }
  function cueCheck() {
    if (cue.phase !== 'loading' || !cue.ready) return;
    let st, t, vid;
    try { st = cue.p.getPlayerState(); t = cue.p.getCurrentTime(); vid = (cue.p.getVideoData() || {}).video_id; } catch (e) { return; }
    const now = performance.now(), ours = !vid || vid === TRACKS[cue.i].id;
    if (ours && st === 1 && cue.lastT >= 0 && t > cue.lastT + 0.05) {   // ja sona la cançó (l'anunci, si n'hi havia, ha passat)
      try { cue.p.pauseVideo(); cue.p.seekTo(TRACKS[cue.i].start, true); } catch (e) {}
      cue.phase = 'ready'; return;
    }
    if (cue.lastT < 0 || t > cue.lastT) cue.lastT = t;
    if (st === 2 || st === 5 || st === -1) { try { cue.p.mute(); cue.p.playVideo(); } catch (e) {} }
    if (now - cue.since > 90000) cueRetry();                      // massa estona sense arrencar: una altra cançó
  }
  // Passa a la cançó que ja està preparada. keepOld: el reproductor que sonava estava en un anunci;
  // es queda com a amagat amb la mateixa cançó, i quan acabi l'anunci també quedarà preparada.
  function swapToCue(keepOld) {
    const old = live; live = cue; cue = old; placeDecks();
    yt = live.p; ytReady = live.ready; cur = live.i; live.phase = 'live';
    curPlayed = false; lastSwitch = performance.now(); gated = true; ytVol = 0; clearInterval(ytFadeTimer);
    try { yt.mute(); yt.setVolume(0); } catch (e) {}
    if (keepOld) { cue.phase = 'loading'; cue.lastT = -1; cue.since = performance.now(); try { cue.p.mute(); } catch (e) {} }
    else { cue.phase = 'idle'; try { cue.p.stopVideo(); } catch (e) {} }
    paintCredit(); adReset(); paintNow();
    if (ytWant) { try { yt.playVideo(); } catch (e) {} watchStart(); }
  }
  // Canvi de cançó al reproductor que sona sense passar per la preparada (fem-ne un de nou: si hi ha un anunci,
  // YouTube no deixa canviar de vídeo)
  function hardSwitch(i) {
    cur = i; curPlayed = false; lastSwitch = performance.now(); gated = true;
    ytReady = false; clearInterval(ytFadeTimer);
    try { makePlayer(live, i, true); } catch (e) { ytFail(); return; }
    paintCredit(); adReset();
  }
  // Anuncis al reproductor que sona: arrenca en silenci i només s'obre el so quan es comprova que la cançó avança.
  // Si es queda quieta (anunci), passa a la preparada (i la de l'anunci es queda preparant-se en silenci).
  let adLastT = -1, adStuckSince = 0, adSkips = 0, curPlayed = false, gated = true, firstSoundAt = 0;
  const history = [];                          // cançons que han sonat, per tornar enrere
  const adReset = () => { adLastT = -1; adStuckSince = performance.now(); };
  const gate = () => { gated = true; try { yt.mute(); } catch (e) {} };
  const ungate = () => {
    if (!gated) return;
    gated = false;
    try { clearInterval(ytFadeTimer); ytVol = 0; yt.setVolume(0); yt.unMute(); } catch (e) {}
    ytFadeTo(ytTarget(), 900);
  };
  function adCheck() {
    if (!ytWant || !ytReady || ytFailed) return;
    let st, t, vid;
    try { st = yt.getPlayerState(); t = yt.getCurrentTime(); vid = (yt.getVideoData() || {}).video_id; } catch (e) { return; }
    const now = performance.now();
    if (st === 0) { gate(); adReset(); return; }                // ha acabat: ja ho porta onStateChange
    if (st === 2) {                                             // aturat pel navegador (no per nosaltres): es torna a intentar, sense saltar
      ytStalled = true; adStuckSince = now;
      if (now - (adCheck.lastKick || 0) > 1500) { adCheck.lastKick = now; try { yt.playVideo(); } catch (e) {} }
      return;
    }
    const ours = !vid || vid === TRACKS[cur].id;
    if (ours && st === 1 && adLastT >= 0 && t > adLastT + 0.05) { // la cançó avança: obrim el so
      adLastT = t; adStuckSince = now; adSkips = 0; curPlayed = true; if (!firstSoundAt) firstSoundAt = now; ungate(); return;
    }
    if (!ours || (st === 1 && now - adStuckSince > 600)) gate();  // un altre vídeo, o "sonant" però quiet: silenci
    if (adLastT < 0 || t > adLastT) adLastT = t;
    // sonant però sense avançar (anunci) o un altre vídeo → 1,2 s; carregant o aturat → 3,5 s
    const limit = (st === 1 || !ours) ? 1200 : 3500;
    if (now - adStuckSince > limit) {
      if (++adSkips > TRACKS.length * 4) { ytFail(); return; }   // si mai no n'hi ha cap sense anunci, tema original
      if (cue.phase === 'ready') swapToCue(true);
      else { lastSwitch = 0; hardSwitch(pickNext()); }
      adReset();
    }
  }
  let lastSwitch = 0;
  function nextTrack() {
    if (!ytReady || ytFailed) return;
    if (performance.now() - lastSwitch < 1500) return;   // evita saltar dues cançons de cop
    lastSwitch = performance.now();
    if (curPlayed) { history.push(cur); if (history.length > 30) history.shift(); }
    if (cue.phase === 'ready') swapToCue(false);
    else if (gated) hardSwitch(pickNext());
    else loadTrack(pickNext());
  }
  function prevTrack() {
    if (!ytReady || ytFailed) return;
    // si fa més de 4 s que sona, torna a començar la mateixa; si no, la que sonava abans
    let t0 = 0; try { t0 = yt.getCurrentTime() - TRACKS[cur].start; } catch (e) {}
    const i = (t0 > 4 || !history.length) ? cur : history.pop();
    if (cue.phase !== 'idle' && cue.i === i) { if (cue.phase === 'ready') { swapToCue(false); return; } cueRetry(); }
    gated ? hardSwitch(i) : loadTrack(i);
  }
  function loadTrack(i) {
    cur = i; live.i = i; curPlayed = false; lastSwitch = performance.now();
    gate();                                    // cada cançó nova arrenca en silenci fins que es veu que avança
    const t = TRACKS[cur];
    yt.loadVideoById(t.end ? { videoId: t.id, startSeconds: t.start, endSeconds: t.end } : { videoId: t.id, startSeconds: t.start });
    paintCredit(); adReset();
    if (ytWant) watchStart();
  }
  // iPhone/iPad: Safari sovint no deixa que el vídeo de YouTube soni si no es toca dins del reproductor.
  // Si al cap d'uns segons no s'ha engegat, passem al tema original (Web Audio), que sí funciona.
  function watchStart() {
    clearTimeout(ytCheckTimer);
    if (document.hidden) return;                 // amb la pestanya amagada no es comprova res
    ytCheckTimer = setTimeout(() => {
      if (!ytWant || ytFailed || document.hidden) return;
      let st; try { st = yt.getPlayerState(); } catch (e) {}
      if (st === 1 || st === 3) return;          // 1 = sonant, 3 = carregant
      // Si mai no ha arrencat (iPhone), tema original. Si ja havia sonat abans, no el canviem:
      // es torna a intentar i, si cal, amb el pròxim toc a la pàgina.
      if (!ytPlayedOnce) ytFail();
      else { ytStalled = true; try { yt.playVideo(); } catch (e) {} }
    }, 4500);
  }
  function ytOn() {
    if (ytFailed) return;
    ytWant = true; ytLoad();
    if (!ytReady) return;
    gate(); yt.playVideo();
    watchStart();
    clearInterval(ytLoopTimer);
    adReset();
    ytLoopTimer = setInterval(() => {          // quan acaba el tros de la cançó (dins la banda sonora sencera), passa a una altra
      try { const t = TRACKS[cur]; if (t.end && ytReady && yt.getCurrentTime() >= t.end) nextTrack(); } catch (e) {}
      adCheck();
      // la següent es comença a preparar quan aquesta ja fa una estona que sona (no durant l'animació d'entrada)
      if (cue.phase === 'idle' && ((curPlayed && performance.now() - firstSoundAt > 8000) || adSkips > 0)) ensureCue();
      cueCheck();
    }, 250);
  }
  function ytOff(ms = 600) {
    ytWant = false; clearInterval(ytLoopTimer); clearTimeout(ytCheckTimer);
    if (!ytReady) return;
    const p = yt;
    ytFadeTo(0, ms, () => { if (!ytWant) try { p.pauseVideo(); } catch (e) {} });
  }
  let paintNow = () => {};
  const BPM = 112, BEAT = 60 / BPM, BAR = BEAT * 4, EIGHTH = BEAT / 2, SWING = .62;
  const N = n => { const m = /^([A-G])(#|b)?(\d)$/.exec(n); const s = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return 12 * (+m[3] + 1) + s; };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const at8 = (t, e) => t + Math.floor(e / 2) * BEAT + (e % 2 ? BEAT * SWING : 0);   // corxeres amb swing

  // Harmonia (16 compassos): dos acords per compàs quan cal
  const PROG = [
    ['Cmaj7'], ['A7'], ['Dm7'], ['G7'], ['Em7'], ['A7'], ['Dm7', 'G7'], ['Cmaj7'],
    ['Fmaj7'], ['Fm6'], ['Em7'], ['A7'], ['Dm7'], ['G7'], ['Dm7', 'G7'], ['C6']
  ];
  const CH = {
    Cmaj7: ['C', ['E4', 'G4', 'B4', 'D5']], A7: ['A', ['C#4', 'G4', 'B4', 'E5']], Dm7: ['D', ['F4', 'A4', 'C5', 'E5']],
    G7: ['G', ['F4', 'B4', 'D5', 'E5']], Em7: ['E', ['G4', 'B4', 'D5', 'F#5']], Fmaj7: ['F', ['A4', 'C5', 'E5', 'G5']],
    Fm6: ['F', ['Ab4', 'C5', 'D5', 'F5']], C6: ['C', ['E4', 'G4', 'A4', 'D5']]
  };
  // Melodia original: [corxera d'inici, nota, durada en corxeres]
  const MEL = [
    [[0, 'E5', 1], [1, 'G5', 1], [3, 'B5', 2], [6, 'A5', 1], [7, 'G5', 1]],
    [[0, 'E5', 2], [3, 'C#5', 1], [4, 'E5', 1], [5, 'G5', 2]],
    [[0, 'F5', 1], [1, 'A5', 1], [3, 'C6', 2], [6, 'B5', 1], [7, 'A5', 1]],
    [[0, 'G5', 3], [4, 'F5', 1], [5, 'D5', 1], [6, 'B4', 2]],
    [[0, 'E5', 1], [1, 'G5', 1], [3, 'B5', 2], [6, 'D6', 1], [7, 'B5', 1]],
    [[0, 'C#6', 2], [3, 'A5', 1], [4, 'G5', 1], [5, 'E5', 2]],
    [[0, 'F5', 1], [1, 'E5', 1], [2, 'D5', 1], [3, 'F5', 1], [4, 'B5', 2], [6, 'A5', 1], [7, 'G5', 1]],
    [[0, 'E5', 4], [5, 'G4', 1], [6, 'A4', 1], [7, 'B4', 1]],
    [[0, 'C5', 1], [1, 'E5', 1], [3, 'A5', 2], [6, 'G5', 1], [7, 'E5', 1]],
    [[0, 'Ab5', 2], [3, 'F5', 1], [4, 'D5', 1], [5, 'C5', 2]],
    [[0, 'B4', 1], [1, 'D5', 1], [3, 'G5', 2], [6, 'F#5', 1], [7, 'E5', 1]],
    [[0, 'G5', 2], [2, 'E5', 1], [3, 'C#5', 1], [4, 'E5', 2], [6, 'A5', 2]],
    [[0, 'A5', 1], [1, 'F5', 1], [3, 'D5', 2], [6, 'E5', 1], [7, 'F5', 1]],
    [[0, 'B5', 1], [1, 'A5', 1], [2, 'G5', 1], [3, 'F5', 1], [4, 'D5', 2], [6, 'G5', 2]],
    [[0, 'F5', 1], [1, 'E5', 1], [2, 'D5', 1], [3, 'C5', 1], [4, 'B4', 1], [5, 'D5', 1], [6, 'G5', 2]],
    [[0, 'C6', 3], [4, 'G5', 1], [5, 'E5', 1], [6, 'C5', 2]]
  ];
  let bar = 0, nextBar = 0;

  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200;
    master.connect(tone); tone.connect(ctx.destination);
    bus = ctx.createGain(); bus.connect(master);
    const rev = ctx.createDelay(1); rev.delayTime.value = BEAT * .5;   // petit eco per a la melodia
    const fb = ctx.createGain(); fb.gain.value = .22;
    const wet = ctx.createGain(); wet.gain.value = .16;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    bus.connect(rev); rev.connect(lp); lp.connect(fb); fb.connect(rev); lp.connect(wet); wet.connect(master);
  }
  // El soroll de la bateria es fa només quan sona el tema original (no en el primer toc, que ha de ser lleuger)
  function noiseBuffer() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  // Vibràfon (melodia): fonamental + parcial agut, amb una mica de trèmolo
  function vibes(t, m, len) {
    const g = ctx.createGain(), trem = ctx.createOscillator(), tg = ctx.createGain();
    trem.frequency.value = 5.2; tg.gain.value = .012; trem.connect(tg); tg.connect(g.gain);
    [[1, .07], [4, .012], [2.01, .01]].forEach(([mult, v]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = hz(m) * mult;
      og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(v, t + .008); og.gain.exponentialRampToValueAtTime(.0001, t + Math.max(.5, len * 1.6));
      o.connect(og); og.connect(g); o.start(t); o.stop(t + Math.max(.5, len * 1.6) + .05);
    });
    g.gain.value = 1; g.connect(bus); trem.start(t); trem.stop(t + len * 1.6 + .1);
  }
  // Piano elèctric (acords curts, amb swing)
  function keys(t, notes, len, vol) {
    notes.forEach((n, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = hz(N(n)); o.detune.value = (Math.random() - .5) * 6;
      o2.type = 'sine'; o2.frequency.value = hz(N(n)) * 2;
      const a = t + i * .008;
      g.gain.setValueAtTime(.0001, a); g.gain.exponentialRampToValueAtTime(vol, a + .01); g.gain.exponentialRampToValueAtTime(.0001, a + len);
      g2.gain.setValueAtTime(.0001, a); g2.gain.exponentialRampToValueAtTime(vol * .2, a + .01); g2.gain.exponentialRampToValueAtTime(.0001, a + len * .5);
      o.connect(g); g.connect(master); o2.connect(g2); g2.connect(master);
      o.start(a); o.stop(a + len + .05); o2.start(a); o2.stop(a + len + .05);
    });
  }
  // Contrabaix pizzicato
  function bass(t, m) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(hz(m) * 1.01, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + .04);
    f.type = 'lowpass'; f.frequency.value = 600;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + BEAT * .95);
    o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + BEAT);
  }
  function noise(t, type, freq, vol, len, q = .8) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * .25); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * .5); s.stop(t + len + .02);
  }
  function rim(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = 1700;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.025, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .04);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + .05);
  }

  const rootMidi = (name, oct) => N(CH[name][0] + oct);
  function walk(t, chords, nextChord) {
    // 4 negres: fonamental, 3a/5a, 5a/6a i nota cromàtica cap al següent acord
    const r = rootMidi(chords[0], 2);
    const r2 = chords[1] ? rootMidi(chords[1], 2) : null;
    const nextR = rootMidi(nextChord, 2);
    const seq = r2 ? [r, r + 7, r2, r2 + 7 > nextR + 3 ? nextR + 1 : r2 + 4] : [r, r + 4, r + 7, nextR + (Math.random() < .5 ? 1 : -1)];
    seq.forEach((m, i) => bass(t + i * BEAT, m));
  }

  function scheduleBar(t) {
    const i = bar % PROG.length;
    const chords = PROG[i], next = PROG[(i + 1) % PROG.length][0];
    // Acords amb swing: temps 1 i "i" del 2 (o un acord per meitat)
    if (chords.length === 1) { keys(t, CH[chords[0]][1], BEAT * 1.2, .028); keys(at8(t, 3), CH[chords[0]][1], BEAT * 1.6, .024); }
    else { keys(t, CH[chords[0]][1], BEAT * 1.4, .028); keys(at8(t, 4), CH[chords[1]][1], BEAT * 1.6, .026); }
    walk(t, chords, next);
    // Escombretes i baqueta al cèrcol
    for (let b = 0; b < 4; b++) noise(t + b * BEAT, 'bandpass', 3200, b % 2 ? .02 : .012, BEAT * .7, .6);
    rim(t + BEAT); rim(t + BEAT * 3);
    if (bar % 4 === 3) rim(at8(t, 7));
    // Melodia (la segona volta, un pèl més suau i amb alguna nota una octava amunt)
    const lap = Math.floor(bar / PROG.length) % 2;
    MEL[i].forEach(([e, n, dur]) => vibes(at8(t, e), N(n) + (lap && e === 0 && i % 4 === 0 ? 12 : 0), dur * EIGHTH));
    bar++;
  }

  const theme = 'menu';   // una sola música a tota la web (el concurs ja no té tema propi)
  const barLen = () => BAR;
  const useSynth = () => ytFailed;
  function tick() {
    if (!useSynth()) { nextBar = ctx.currentTime + .1; return; }
    while (nextBar < ctx.currentTime + .3) { scheduleBar(nextBar); nextBar += barLen(); }
  }

  const target = () => .5 * volume;
  // Desbloqueja l'àudio a iOS: s'ha de fer DINS del toc de l'usuari (no després d'un setTimeout)
  function unlock() {
    // Safari 16.4+: que la música soni encara que l'iPhone estigui en mode silenci
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume();
    try { const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(0); } catch (e) {}
  }
  function start() {
    unlock();
    if (playing) return;
    playing = true;
    nextBar = ctx.currentTime + .1;
    clearInterval(timer); timer = setInterval(tick, 50); tick();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    if (useSynth()) master.gain.linearRampToValueAtTime(target(), ctx.currentTime + 3);
    else { master.gain.setValueAtTime(0, ctx.currentTime); ytOn(); }
    paint();
  }
  function stop() {
    ytOff();
    if (!ctx || !playing) { playing = false; paint(); return; }
    playing = false;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + .6);
    setTimeout(() => { if (!playing) { clearInterval(timer); ctx.suspend(); } }, 700);
    paint();
  }
  function setVolume(v) {
    volume = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) {}
    if (ctx && playing && useSynth()) master.gain.setTargetAtTime(target(), ctx.currentTime, .05);
    if (playing && !useSynth() && ytReady) { clearInterval(ytFadeTimer); ytVol = ytTarget(); yt.setVolume(ytVol); }
  }

  // ----- Panell de so: activar/desactivar música i reguladors de volum -----
  const panel = document.createElement('div');
  panel.className = 'sound-panel'; panel.id = 'soundPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Opcions de so');
  panel.innerHTML = `
    <p class="sound-title">Àudio</p>
    <button class="sound-toggle" id="musicToggle" type="button" aria-pressed="true"><span class="sound-toggle-dot" aria-hidden="true"></span><span class="sound-toggle-text">Desactiva la música</span></button>
    <div class="yt-slot" style="width:216px;height:122px;margin:0 0 6px;border-radius:10px;background:#26354a"></div>
    <p class="yt-credit" style="margin:0 0 6px;font-size:.74rem;font-weight:800;line-height:1.3;color:#3f5753"></p>
    <div class="yt-controls" role="group" aria-label="Controls de la cançó">
      <button type="button" class="yt-ctl" id="ytPrev" aria-label="Cançó anterior" title="Cançó anterior"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
      <button type="button" class="yt-ctl yt-ctl-main" id="ytPlay" aria-label="Pausa" title="Pausa"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="ic-pause" fill="currentColor" d="M7 5h4v14H7zM13 5h4v14h-4z"/><path class="ic-play" fill="currentColor" d="M8 5v14l11-7z"/></svg></button>
      <button type="button" class="yt-ctl" id="ytNext" aria-label="Cançó següent" title="Cançó següent"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
    </div>
    <label class="sound-row"><span>Música</span><input type="range" id="musicVolume" min="0" max="100" step="1"></label>
    <label class="sound-row"><span>Efectes</span><input type="range" id="fxVolume" min="0" max="100" step="1"></label>`;
  document.body.appendChild(panel);
  const toggle = panel.querySelector('#musicToggle'), toggleText = panel.querySelector('.sound-toggle-text');
  const musicRange = panel.querySelector('#musicVolume'), fxRange = panel.querySelector('#fxVolume');
  musicRange.value = Math.round(volume * 100);
  fxRange.value = Math.round((window.__getFxVolume ? window.__getFxVolume() : .8) * 100);
  const paintRange = r => r.style.setProperty('--val', r.value + '%');
  [musicRange, fxRange].forEach(paintRange);
  musicRange.addEventListener('input', () => { paintRange(musicRange); setVolume(musicRange.value / 100); if (!playing && musicRange.value > 0 && wanted) start(); });
  fxRange.addEventListener('input', () => { paintRange(fxRange); window.__setFxVolume && window.__setFxVolume(fxRange.value / 100); });
  const ctlPrev = panel.querySelector('#ytPrev'), ctlPlay = panel.querySelector('#ytPlay'), ctlNext = panel.querySelector('#ytNext');
  const setWanted = on => { wanted = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {} };
  ctlPlay.addEventListener('click', () => { setWanted(!playing); wanted ? start() : stop(); });
  const skip = fn => () => {
    if (ytFailed || !ytReady) return;
    lastSwitch = 0; fn(); adReset();
    if (!playing) { setWanted(true); start(); }
  };
  ctlNext.addEventListener('click', skip(nextTrack));
  ctlPrev.addEventListener('click', skip(prevTrack));
  toggle.addEventListener('click', () => {
    wanted = !playing;
    try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch (e) {}
    wanted ? start() : stop();
  });

  const place = () => {
    const r = btn.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight;
    const left = Math.min(window.innerWidth - w - 10, Math.max(10, r.left + r.width / 2 - w / 2));
    const above = r.top - h - 12;
    panel.style.left = left + 'px';
    panel.style.top = (above > 10 ? above : r.bottom + 12) + 'px';
    panel.style.transformOrigin = `${r.left + r.width / 2 - left}px ${above > 10 ? '100%' : '0%'}`;
    if (window.innerWidth <= 700) {            // mòbil: el panell surt sencer just damunt de la barra de baix
      const bar = document.querySelector('.topbar')?.getBoundingClientRect();
      const tray = document.querySelector('.nav-actions.is-open') ? 70 : 0;   // si la safata d'ajustos és oberta, per sobre d'ella
      const bottom = (bar ? bar.top - 10 : window.innerHeight - 90) - tray;
      panel.style.left = '12px';
      panel.style.top = Math.max(10, bottom - h) + 'px';
      panel.style.transformOrigin = '100% 100%';
      return;
    }
    if (r.right < 160) {                       // botó a la columna de l'esquerra: el panell surt al costat
      const top = Math.min(window.innerHeight - h - 10, Math.max(10, r.top + r.height / 2 - h / 2));
      panel.style.left = (r.right + 14) + 'px'; panel.style.top = top + 'px';
      panel.style.transformOrigin = `0 ${r.top + r.height / 2 - top}px`;
    }
  };
  // el reproductor oficial es mostra dins el panell quan és obert (amagat fora de pantalla la resta del temps)
  const slot = panel.querySelector('.yt-slot'), credit = panel.querySelector('.yt-credit');
  const showPlayer = () => {
    if (ytFailed) { slot.style.display = 'none'; credit.textContent = 'Ara sona: tema original de la web'; return; }
    const r = slot.getBoundingClientRect();
    ytBox.style.left = r.left + 'px'; ytBox.style.top = r.top + 'px';
  };
  paintCredit = () => {
    if (ytFailed) return;
    const t = TRACKS[cur];
    credit.innerHTML = `Ara sona: «${t.title}» de <i>${t.game}</i> · ${t.by}`;
  };
  paintCredit();
  const hidePlayer = () => { ytBox.style.left = '-10000px'; };
  paintNow = () => { if (!panel.hidden) showPlayer(); };
  const open = () => { panel.hidden = false; place(); requestAnimationFrame(() => { panel.classList.add('is-open'); setTimeout(showPlayer, 210); }); btn.setAttribute('aria-expanded', 'true'); };
  const close = () => { hidePlayer(); panel.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); setTimeout(() => { if (!panel.classList.contains('is-open')) panel.hidden = true; }, 160); };
  btn?.setAttribute('aria-haspopup', 'dialog'); btn?.setAttribute('aria-controls', 'soundPanel'); btn?.setAttribute('aria-expanded', 'false');
  btn?.addEventListener('click', e => { e.stopPropagation(); panel.hidden ? open() : close(); });
  document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
  window.addEventListener('resize', () => { if (!panel.hidden) { place(); showPlayer(); } });

  function paint() {
    btn?.classList.toggle('is-playing', playing);
    btn?.setAttribute('aria-label', 'Opcions de so'); if (btn) btn.title = 'Opcions de so';
    toggle.setAttribute('aria-pressed', String(playing));
    toggleText.textContent = playing ? 'Desactiva la música' : 'Activa la música';
    ctlPlay.classList.toggle('is-paused', !playing);
    ctlPlay.setAttribute('aria-label', playing ? 'Pausa' : 'Reprodueix'); ctlPlay.title = playing ? 'Pausa' : 'Reprodueix';
    const off = ytFailed;                         // amb el tema original de la web no hi ha cançons per saltar
    ctlPrev.disabled = ctlNext.disabled = off;
  }

  // El primer toc a la pàgina l'engega (si no l'han apagat abans); amb el got, després del raig
  const first = e => {
    if (e.target.closest && e.target.closest('#musicBtn, #soundPanel')) return;
    window.removeEventListener('pointerdown', first, true);
    window.removeEventListener('keydown', first, true);
    ytLoad();
    if (wanted && volume > 0) unlock();
    if (wanted && volume > 0) { if (e.target.closest && e.target.closest('#onboardingGlass')) setTimeout(start, 1600); else start(); }
  };
  window.addEventListener('pointerdown', first, true);
  window.addEventListener('keydown', first, true);
  // El reproductor es prepara de seguida (sense sonar): així, en el primer toc ja està llest i arrenca dins del mateix toc,
  // que és quan els navegadors deixen que soni
  if (wanted) (document.readyState === 'complete' ? setTimeout(ytLoad, 600) : window.addEventListener('load', () => setTimeout(ytLoad, 600), { once: true }));
  // iOS pot tornar a aturar l'àudio (trucada, canvi d'app...): cada toc el reprèn si la música ha de sonar
  // També: si el navegador ha deixat el reproductor aturat sense que l'haguem parat nosaltres, el primer toc el reprèn
  const nudge = () => {
    if (playing && ctx && ctx.state !== 'running') ctx.resume();
    if (!playing || !ytWant || !ytReady || ytFailed) return;
    let st; try { st = yt.getPlayerState(); } catch (e) {}
    if (ytStalled || (st !== 1 && st !== 3)) { try { yt.playVideo(); if (!gated) yt.unMute(); } catch (e) {} ytStalled = false; watchStart(); }
    else if (!gated) { try { if (yt.isMuted && yt.isMuted()) yt.unMute(); } catch (e) {} }
  };
  window.addEventListener('pointerdown', nudge, true);
  window.addEventListener('keydown', nudge, true);
  window.addEventListener('touchend', nudge, true);

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { clearTimeout(ytCheckTimer); ctx.suspend(); if (ytReady && !useSynth()) yt.pauseVideo(); }
    else if (playing) {
      ctx.resume();
      if (!useSynth()) {
        ytOn();
        // en tornar a la pestanya, YouTube de vegades no reprèn al primer intent: ho tornem a provar
        [800, 2000].forEach(ms => setTimeout(() => {
          if (!playing || !ytWant || !ytReady || ytFailed || document.hidden) return;
          let st; try { st = yt.getPlayerState(); } catch (e) {}
          if (st !== 1 && st !== 3) try { yt.playVideo(); } catch (e) {}
        }, ms));
      }
    }
  });
  paint();
})();
