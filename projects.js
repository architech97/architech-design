/* Design index and project pages. The pages already work without this; it adds the plan walk, the slider and the evening. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // Walk: choosing a name, or a spot on the plan, shows the view from there.
  document.querySelectorAll('[data-walk]').forEach(walk => {
    const views = [...walk.querySelectorAll('.walk-view')];
    const dots = [...walk.querySelectorAll('.walk-dot')];
    const names = [...walk.querySelectorAll('.walk-names button')];
    const row = walk.querySelector('.walk-names');
    let current = 0;
    const fetchView = i => {
      if (!views[i]) return null;
      const img = views[i].querySelector('img');
      views[i].hidden = false;
      img.loading = 'eager';
      return img;
    };
    const show = async i => {
      if (i === current) return;
      current = i;
      dots.forEach((dot, n) => dot.toggleAttribute('data-on', n === i));
      names.forEach((name, n) => name.setAttribute('aria-pressed', String(n === i)));
      row.scrollTo({ left: names[i].offsetLeft - row.offsetLeft - (row.clientWidth - names[i].offsetWidth) / 2, behavior: still.matches ? 'instant' : 'smooth' });
      try { await fetchView(i).decode(); } catch { /* the browser shows the alt text */ }
      if (current !== i) return;
      views.forEach((view, n) => view.classList.toggle('is-on', n === i));
      fetchView(i + 1);
    };
    views[0].classList.add('is-on');
    walk.addEventListener('click', event => {
      const button = event.target.closest('button[data-stop]');
      if (button) show(Number(button.dataset.stop));
    });
  });

  // Compare: the range input is the control, the picture follows it.
  document.querySelectorAll('[data-compare]').forEach(box => {
    const input = box.querySelector('input');
    const set = () => box.style.setProperty('--at', input.value + '%');
    input.addEventListener('input', set);
    set();
  });

  // Turn: pulling across the picture turns the model. The frames load when the model comes near, the turn starts at once with those that are there.
  document.querySelectorAll('[data-turn]').forEach(box => {
    const [img, input, hint] = [box.querySelector('img'), box.querySelector('input'), box.querySelector('p')];
    const count = Number(box.dataset.frames);
    const frames = Array.from({ length: count }, (_, i) => `${box.dataset.turn}${String(i).padStart(2, '0')}.webp`);
    const ready = new Map();
    const show = () => {
      const want = Number(input.value) % count;
      for (let d = 0; d <= count / 2; d++) {                       // the nearest frame that has loaded
        const hit = ready.get((want + d) % count) ?? ready.get((want - d + count) % count);
        if (hit) { if (img.src !== hit.src) img.src = hit.src; return; }
      }
    };
    const load = i => {
      const frame = new Image();
      frame.src = frames[i];
      return frame.decode().then(() => { ready.set(i, frame); show(); }, () => {});
    };
    // Pulling moves the model under the finger, wherever the pull starts; arrow keys use the input itself.
    let from = null;
    input.addEventListener('pointerdown', event => { from = { x: event.clientX, value: Number(input.value) }; });
    const pull = event => {
      if (!from) return;
      const turn = from.value - (event.clientX - from.x) / box.clientWidth * count;
      input.value = String(((Math.round(turn) % count) + count) % count);
      if (Math.abs(event.clientX - from.x) > 8) box.classList.add('is-turned');
      show();
    };
    addEventListener('pointermove', pull, { passive: true });
    input.addEventListener('input', () => { if (from) input.value = String(from.value); else { box.classList.add('is-turned'); show(); } });
    addEventListener('pointerup', event => { pull(event); from = null; });
    addEventListener('pointercancel', () => { from = null; });        // the visitor is scrolling the page
    const start = new IntersectionObserver(async entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      start.disconnect();
      const order = [4, 2, 1].flatMap(step => frames.map((_, i) => i).filter(i => i % step === 0 && (step === 4 || i % (step * 2))));
      await load(0);
      input.hidden = hint.hidden = false;
      for (let i = 0; i < order.length; i += 6) await Promise.all(order.slice(i, i + 6).filter(n => n).map(load));
    }, { rootMargin: '600px' });
    start.observe(box);
  });

  // Marks: choosing a drawing. The places on it work like the plan walk above.
  document.querySelectorAll('[data-marks]').forEach(box => {
    const tabs = [...box.querySelectorAll('[data-sheet]')];
    const sheets = [...box.querySelectorAll('.marks-sheet')];
    tabs.forEach((tab, i) => tab.addEventListener('click', () => {
      tabs.forEach((other, n) => other.setAttribute('aria-pressed', String(n === i)));
      sheets.forEach((sheet, n) => { sheet.hidden = n !== i; });
    }));
  });

  // Cut: pulling the line through section and plan changes the cross-section. Arrow keys use the input itself.
  document.querySelectorAll('[data-cut]').forEach(box => {
    const [pull, input, across] = [box.querySelector('.cut-pull'), box.querySelector('input'), box.querySelector('.cut-across')];
    const [title, text] = [box.querySelector('.cut-words h3'), box.querySelector('.cut-words p')];
    const places = JSON.parse(box.dataset.places);
    const count = Number(box.dataset.frames);
    const [from, to] = ['--from', '--to'].map(name => Number(box.style.getPropertyValue(name)));
    const frames = Array.from({ length: count }, (_, i) => `${box.dataset.cut}${String(i).padStart(2, '0')}.webp`);
    const ready = new Map();
    const show = () => {
      const want = Number(input.value);
      box.style.setProperty('--cut', want / (count - 1));
      const place = places.findLast(item => item.frame <= want);
      if (title.textContent !== place.label) { title.textContent = place.label; text.textContent = place.text; input.setAttribute('aria-valuetext', place.label); }
      for (let d = 0; d < count; d++) {                            // the nearest cross-section that has loaded
        const hit = ready.get(want - d) ?? ready.get(want + d);
        if (hit) { if (across.src !== hit.src) across.src = hit.src; return; }
      }
    };
    const load = i => {
      const frame = new Image();
      frame.src = frames[i];
      return frame.decode().then(() => { ready.set(i, frame); show(); }, () => {});
    };
    let held = false;
    const move = event => {
      const area = pull.getBoundingClientRect();
      const share = ((event.clientX - area.left) / area.width - from) / (to - from);
      input.value = String(Math.round(Math.min(1, Math.max(0, share)) * (count - 1)));
      show();
    };
    pull.addEventListener('pointerdown', event => {
      if (input.hidden || event.button) return;
      held = true;
      pull.setPointerCapture(event.pointerId);
      input.focus({ preventScroll: true, focusVisible: false });
      move(event);
      event.preventDefault();
    });
    pull.addEventListener('pointermove', event => { if (held) move(event); });
    ['pointerup', 'pointercancel'].forEach(name => pull.addEventListener(name, () => { held = false; }));
    input.addEventListener('input', show);
    const start = new IntersectionObserver(async entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      start.disconnect();
      await load(Number(input.value));
      input.hidden = false;
      box.classList.add('is-ready');
      const order = [4, 2, 1].flatMap(step => frames.map((_, i) => i).filter(i => i % step === 0 && (step === 4 || i % (step * 2))));
      for (let i = 0; i < order.length; i += 6) await Promise.all(order.slice(i, i + 6).filter(n => !ready.has(n)).map(load));
    }, { rootMargin: '600px' });
    start.observe(box);
  });

  // Light: the hour moves once from morning to evening, then belongs to the visitor.
  document.querySelectorAll('[data-light]').forEach(box => {
    const label = box.querySelector('.pj-hour'), input = label.querySelector('input');
    const set = hour => box.style.setProperty('--hour', hour.toFixed(3));
    let mine = false;
    label.hidden = false;
    const take = () => { mine = true; };
    for (const type of ['pointerdown', 'keydown']) input.addEventListener(type, take);
    input.addEventListener('input', () => { take(); set(input.value / 100); });
    if (still.matches) return;
    Promise.all([...box.querySelectorAll('img')].map(img => img.decode().catch(() => {}))).then(() => {
      if (mine) return;
      const path = [[0, 0], [1600, -1], [2800, -1], [8200, 1]];          // milliseconds, hour
      let start = 0;
      const step = now => {
        start ||= now;
        const t = now - start, n = path.findIndex(([end]) => end > t);
        if (mine) return;
        const [[from, a], [to, b]] = n < 1 ? [path.at(-1), [Infinity, 1]] : [path[n - 1], path[n]];
        const k = n < 1 ? 0 : (t - from) / (to - from), hour = a + (b - a) * k * k * (3 - 2 * k);
        set(hour);
        input.value = String(Math.round(hour * 100));
        if (n > 0) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  });

  // Rise: scrolling builds the building. The frames load when the section comes near, the nearest loaded one is shown.
  document.querySelectorAll('[data-rise]').forEach(box => {
    const picture = box.querySelector('.rise-frame img'), top = box.querySelector('.rise-top'), words = [...box.querySelectorAll('.rise-words li')];
    const row = box.querySelector('.rise-years'), years = [...row.children];
    const count = Number(box.dataset.frames), tops = JSON.parse(box.dataset.tops), from = words.map(item => Number(item.dataset.from));
    const [small, large] = box.dataset.widths.split(',').map(Number);
    const wide = box.querySelector('.rise-frame').clientWidth * Math.min(devicePixelRatio, 2) > small * 1.05 && innerWidth > 800 ? large : small;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), frames = [];
    canvas.width = wide;
    canvas.height = Math.round(wide * picture.getAttribute('height') / picture.getAttribute('width'));
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', picture.alt);
    picture.replaceWith(canvas);
    box.classList.add('is-live');
    row.hidden = false;
    const END = .965;                                                     // the finished building stands for the rest of the scroll
    const ready = i => frames[i]?.complete && frames[i].naturalWidth;
    let now = null, shown = -1, stage = -1, busy = false;
    const goal = () => { const r = box.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight) / END)); };
    const paint = () => {
      const want = Math.round(now * (count - 1));
      let i = want;
      for (let d = 0; d < count; d++) { if (ready(want - d)) { i = want - d; break; } if (ready(want + d)) { i = want + d; break; } }
      if (i !== shown && ready(i)) {
        shown = i;
        pen.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
        const [metres, x, y] = tops[i];
        top.hidden = !metres;
        top.style.setProperty('--x', x);
        top.style.setProperty('--y', y);
        top.firstChild.textContent = `${metres} m`;
      }
      const s = Math.max(0, from.findLastIndex(start => now >= start));
      if (s === stage) return;
      stage = s;
      words.forEach((item, n) => item.classList.toggle('is-on', n === s));
      years.forEach((item, n) => { item.classList.toggle('is-done', n < s); if (n === s) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current'); });
    };
    // The building follows the scroll with a little weight, so a turn of the wheel runs through the frames between.
    const run = () => {
      const want = goal(), gap = want - now;
      now = still.matches || Math.abs(gap) < .002 || Math.abs(gap) > .5 ? want : now + gap * .16;
      paint();
      if (now !== want) requestAnimationFrame(run); else busy = false;
    };
    const queue = () => { if (!busy) { busy = true; requestAnimationFrame(run); } };
    row.addEventListener('click', event => {
      const i = years.indexOf(event.target.closest('button'));
      if (i < 0) return;
      const r = box.getBoundingClientRect(), end = (from[i + 1] ?? 1.004) - .004;       // where that part of the building is finished
      scrollTo({ top: scrollY + r.top + end * END * (r.height - innerHeight), behavior: still.matches ? 'instant' : 'smooth' });
    });
    now = goal();
    paint();
    new IntersectionObserver((entries, observer) => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      const load = i => { const image = new Image(); image.onload = queue; image.src = `${box.dataset.rise}${String(i).padStart(2, '0')}-${wide}.webp`; frames[i] = image; };
      load(count - 1);
      for (const start of [0, 2, 1, 3]) for (let i = start; i < count - 1; i += 4) load(i);
      addEventListener('scroll', queue, { passive: true });
      addEventListener('resize', queue);
      queue();
    }, { rootMargin: '150% 0px' }).observe(box);
  });

  // Dusk: evening falls while the picture crosses the screen. With reduced motion it stays day.
  const dusks = [...document.querySelectorAll('[data-dusk]')];
  if (!dusks.length) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    dusks.forEach(dusk => {
      const box = dusk.getBoundingClientRect();
      const from = innerHeight * .3, to = innerHeight * -.15;
      const dark = still.matches ? 0 : Math.min(1, Math.max(0, (from - box.top) / (from - to)));
      dusk.style.setProperty('--dusk', dark.toFixed(3));
    });
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  still.addEventListener('change', queue);
  update();
})();
