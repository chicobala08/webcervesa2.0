// ===== Versió de mòbil més neta =====
// Només s'aplica a pantalles estretes (700 px o menys). Ordinador i tauleta no canvien.
(() => {
  const mq = window.matchMedia('(max-width: 700px)');
  if (!mq.matches) return;
  const root = document.documentElement;
  root.classList.add('m-lite');
  const t = s => (window.__t ? window.__t(s) : s);

  // ---------- 1. Barra de baix: secció actual + menú de seccions ----------
  const nav = document.querySelector('.topbar .nav');
  const links = [...document.querySelectorAll('#desktopNav a')];
  if (nav && links.length) {
    const items = [{ href: '#inici', emoji: '🏠', label: 'Inici' }].concat(links.map(a => ({
      href: a.getAttribute('href'), emoji: a.textContent.trim(), label: a.dataset.label || a.title || ''
    })));
    const cur = document.createElement('button');
    cur.type = 'button'; cur.className = 'm-current';
    cur.setAttribute('aria-haspopup', 'dialog'); cur.setAttribute('aria-expanded', 'false');
    cur.innerHTML = '<span class="m-current-emoji" aria-hidden="true"></span><span class="m-current-text"><small>Seccions</small><span class="m-current-name"></span></span><span class="m-current-caret" aria-hidden="true"></span>';
    nav.insertBefore(cur, nav.firstChild);

    const sheet = document.createElement('div');
    sheet.className = 'm-sheet'; sheet.hidden = true;
    sheet.innerHTML = '<div class="m-sheet-backdrop"></div><div class="m-sheet-card" role="dialog" aria-modal="true" aria-label="Seccions"><div class="m-sheet-grip" aria-hidden="true"></div><div class="m-sheet-grid"></div></div>';
    const grid = sheet.querySelector('.m-sheet-grid');
    items.forEach((it, k) => {
      const a = document.createElement('a');
      a.href = it.href; a.className = 'm-sheet-link'; a.style.setProperty('--k', k);
      a.innerHTML = `<span class="m-sheet-emoji" aria-hidden="true">${it.emoji}</span><span>${it.label}</span>`;
      grid.appendChild(a);
    });
    document.body.appendChild(sheet);

    let closeTimer = 0;
    const open = () => {
      clearTimeout(closeTimer); sheet.hidden = false;
      requestAnimationFrame(() => sheet.classList.add('is-open'));
      cur.setAttribute('aria-expanded', 'true');
      (sheet.querySelector('.m-sheet-link.is-here') || sheet.querySelector('.m-sheet-link')).focus({ preventScroll: true });
    };
    const close = () => {
      sheet.classList.remove('is-open'); cur.setAttribute('aria-expanded', 'false');
      closeTimer = setTimeout(() => { sheet.hidden = true; }, 220);
    };
    cur.addEventListener('click', e => { e.stopPropagation(); sheet.hidden ? open() : close(); });
    sheet.querySelector('.m-sheet-backdrop').addEventListener('click', close);
    grid.addEventListener('click', e => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { close(); cur.focus(); } });

    const paintCurrent = () => {
      const act = links.find(a => a.classList.contains('active'));
      const it = act ? items.find(i => i.href === act.getAttribute('href')) : items[0];
      cur.querySelector('.m-current-emoji').textContent = it.emoji;
      cur.querySelector('.m-current-name').textContent = t(it.label);
      grid.querySelectorAll('.m-sheet-link').forEach(a => a.classList.toggle('is-here', a.getAttribute('href') === it.href));
    };
    paintCurrent();
    new MutationObserver(paintCurrent).observe(document.getElementById('desktopNav'), { attributes: true, subtree: true, attributeFilter: ['class'] });
  }

  // ---------- 2. Activitats llargues: plegades darrere d'un botó ----------
  function fold(el, icon, titleEl, sub) {
    if (!el || el.dataset.mFold) return;
    el.dataset.mFold = '1';
    const title = (typeof titleEl === 'string' ? titleEl : titleEl?.textContent || '').trim();
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'm-fold';
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = `<span class="m-fold-icon" aria-hidden="true">${icon}</span><span class="m-fold-text"><b></b>${sub ? '<small></small>' : ''}</span><span class="m-fold-plus" aria-hidden="true"></span>`;
    b.querySelector('b').textContent = title;
    if (sub) b.querySelector('small').textContent = sub;
    el.before(b);
    el.classList.add('m-folded');
    // si just abans hi ha un títol que diu el mateix, sobra
    const prev = b.previousElementSibling;
    if (prev && /^H[2-4]$/.test(prev.tagName) && prev.textContent.trim() === title) prev.classList.add('m-folded');
    const inner = el.querySelector('h2, h3, h4');
    if (inner && inner.textContent.trim() === title) inner.classList.add('m-folded');
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(on));
      el.classList.toggle('m-folded', !on);
      if (on) setTimeout(() => b.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    });
  }
  fold(document.querySelector('.reaction-challenge'), '⚖️', document.getElementById('reactionChallengeTitle'), 'Activitat · equilibra la reacció');
  fold(document.querySelector('.mol-builder'), '🧪', document.getElementById('molBuilderTitle'), 'Activitat · fes les fórmules tu');
  fold(document.querySelector('.discovery-list'), '📋', document.getElementById('discoveryTitle'), '8 molècules per trobar');
  fold(document.querySelector('.measure-tool'), '🍺', document.querySelector('.measure-tool h4'), 'Activitat · densímetre');
  fold(document.querySelector('.tr-index'), '📑', 'Estructura del treball', 'Índex complet');

  // ---------- 3. Glossari: llista compacta que s'obre en tocar ----------
  document.querySelectorAll('.glossary-cards .term').forEach(card => {
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    card.setAttribute('aria-expanded', 'false');
    const toggle = () => card.setAttribute('aria-expanded', String(card.getAttribute('aria-expanded') !== 'true'));
    card.addEventListener('click', e => { if (!e.target.closest('a')) toggle(); });
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });
})();
