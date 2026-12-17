/* Design index and project pages. The pages already work without this; it adds the plan walk, the slider and the evening. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // Pictures behind tabs, plan points and cards: Safari can leave a lazy picture blank when its hidden panel opens,
  // so they all load as soon as their box comes near the screen.
  const near = new IntersectionObserver((entries, eye) => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    eye.unobserve(entry.target);
    entry.target.querySelectorAll('[hidden] img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
  }), { rootMargin: '100% 0px' });
  document.querySelectorAll('[data-walk], [data-spots], [data-marks]').forEach(box => near.observe(box));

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
    let mine = false;
    walk.addEventListener('click', event => {
      const button = event.target.closest('button[data-stop]');
      if (button) { mine = true; show(Number(button.dataset.stop)); }
    });
    if (!('build' in walk.dataset)) return;
    // Layers build up by themselves once, as soon as most of the picture is on the screen. A click takes over.
    const wait = ms => new Promise(done => setTimeout(done, ms));
    const build = new IntersectionObserver(async entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      build.disconnect();
      if (still.matches) { if (!mine) show(views.length - 1); return; }
      for (let i = 1; i < views.length; i++) {
        await wait(i === 1 ? 700 : 1000);
        if (mine) return;
        await show(i);
      }
    }, { threshold: .55 });
    build.observe(walk.querySelector('.walk-stage'));
  });

  // Keep the drawing and the aligned image pair in one stable frame.
  document.querySelectorAll('[data-project-stages]').forEach(box => {
    const controls = box.querySelector('.pj-stage-controls');
    const buttons = [...controls.querySelectorAll('button')];
    const panels = [...box.querySelectorAll('.pj-stage')];
    const show = index => {
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
        if (i === index && index !== 0) panel.querySelector('img').loading = 'eager';
      });
    };
    buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
    const compare = box.querySelector('details');
    compare.hidden = false;
    compare.addEventListener('toggle', event => {
      if (event.currentTarget.open) event.currentTarget.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
    });
    show(0);
    controls.hidden = false;
  });

  // Compare: the range input is the control, the picture follows it.
  document.querySelectorAll('[data-compare]').forEach(box => {
    const input = box.querySelector('input');
    const set = () => box.style.setProperty('--at', input.value + '%');
    input.addEventListener('input', set);
    set();
  });

  // Spots: a point opens its card beside it (below the picture on a phone); Escape, the cross or a click elsewhere closes it.
  document.querySelectorAll('[data-spots]').forEach(box => {
    const names = [...box.querySelectorAll('.walk-names button')], views = [...box.querySelectorAll('.spots-view')];
    let open = null;
    const close = () => { if (!open) return; open.button.setAttribute('aria-expanded', 'false'); open.card.hidden = true; open = null; };
    const show = button => {
      const card = document.getElementById(button.getAttribute('aria-controls')), same = open?.button === button;
      close(); if (same) return;
      card.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });   // lazy pictures in a card that was hidden can stay blank on phones (Safari)
      button.setAttribute('aria-expanded', 'true'); card.hidden = false; open = { button, card };
      if (matchMedia('(max-width: 720px)').matches) return;
      const frame = button.parentElement, x = parseFloat(button.style.getPropertyValue('--x')), y = parseFloat(button.style.getPropertyValue('--y'));
      // The card sits in the view, the frame may be narrower and centred in it: measure from the frame's own corner.
      const w = card.offsetWidth, h = card.offsetHeight, W = frame.offsetWidth, H = frame.offsetHeight, X = frame.offsetLeft, Y = frame.offsetTop, V = frame.parentElement.offsetWidth;
      const left = X + x * W + (x > .55 ? -w - 30 : 30), top = Y + y * H - h / 2;
      card.style.left = Math.max(8, Math.min(V - w - 8, left)) + 'px';
      card.style.top = Math.max(Y + 8, Math.min(Math.max(Y + 8, Y + H - h - 8), top)) + 'px';
    };
    box.addEventListener('click', event => {
      const spot = event.target.closest('.spot'), name = event.target.closest('button[data-view]');
      if (spot) return show(spot);
      if (event.target.closest('.spots-close')) { const b = open?.button; close(); b?.focus(); return; }
      if (name) { close(); names.forEach(n => n.setAttribute('aria-pressed', String(n === name))); views.forEach(v => { v.hidden = v.dataset.view !== name.dataset.view; if (!v.hidden) v.querySelectorAll('img').forEach(img => { img.loading = 'eager'; }); }); return; }
      if (!event.target.closest('.spots-card')) close();
    });
    document.addEventListener('click', event => { if (open && !box.contains(event.target)) close(); });
    box.addEventListener('keydown', event => { if (event.key === 'Escape' && open) { const b = open.button; close(); b.focus(); } });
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
      // lazy pictures in a sheet that was hidden can stay blank on phones (Safari); the hidden close-ups load when chosen
      sheets[i].querySelectorAll('img').forEach(img => { if (img.parentElement.closest('[hidden]') === null) img.loading = 'eager'; });
    }));
  });

  // Cut: pulling the line through section and plan changes the cross-section. Arrow keys use the input itself.
  document.querySelectorAll('[data-cut]').forEach(box => {
    const [pull, input, across] = [box.querySelector('.cut-pull'), box.querySelector('input'), box.querySelector('.cut-across')];
    const [title, text] = [box.querySelector('.cut-words h3'), box.querySelector('.cut-words p')];
    const places = JSON.parse(box.dataset.places);
    const jumps = [...box.querySelectorAll('.cut-places button')];
    const count = Number(box.dataset.frames);
    const [from, to] = ['--from', '--to'].map(name => Number(box.style.getPropertyValue(name)));
    const frames = Array.from({ length: count }, (_, i) => `${box.dataset.cut}${String(i).padStart(2, '0')}.webp`);
    const ready = new Map();
    const show = () => {
      const want = Number(input.value);
      box.style.setProperty('--cut', want / (count - 1));
      const place = places.findLast(item => item.frame <= want);
      if (title.textContent !== place.label) { title.textContent = place.label; text.textContent = place.text; input.setAttribute('aria-valuetext', place.label); jumps.forEach((jump, i) => jump.setAttribute('aria-pressed', String(places[i] === place))); }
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
    jumps.forEach((jump, i) => jump.addEventListener('click', () => {
      const next = places[i + 1]?.frame ?? count;                   // the middle of the place, where the cut shows most of it
      input.value = String(Math.floor((places[i].frame + next - 1) / 2));
      show();
    }));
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

  // A film plays while it is on screen. Not with reduced motion or saved data: then the picture under it stays.
  document.querySelectorAll('[data-film]').forEach(film => {
    if (navigator.connection?.saveData) return;
    film.muted = true;
    film.addEventListener('playing', () => film.classList.add('is-on'));
    let here = false;
    const play = () => {
      if (!here || still.matches) { film.pause(); if (still.matches) film.classList.remove('is-on'); return; }
      if (!film.src) film.src = film.dataset.film;
      film.play().catch(() => {});
    };
    new IntersectionObserver(entries => { here = entries.at(-1).isIntersecting; play(); }, { threshold: .2 }).observe(film);
    still.addEventListener('change', play);
  });

  // A building whose parts lift off one another: by itself the first time it is seen, then by hand.
  document.querySelectorAll('[data-apart]').forEach(box => {
    const frame = box.querySelector('.apart-frame'), hand = box.querySelector('.apart-hand');
    const slide = hand.querySelector('input'), fire = hand.querySelector('button');
    const count = +box.dataset.frames, widths = box.dataset.widths.split(',').map(Number), frames = [];
    const canvas = document.createElement('canvas');
    const pen = canvas.getContext('2d');
    let shown = -1, run = 0, touched = false;
    const paint = () => {
      const want = slide.value / 1000 * (count - 1);
      let best = -1;                                                      // the nearest picture that is there
      for (let i = 0; i < count; i++) if (frames[i]?.complete && frames[i].naturalWidth && (best < 0 || Math.abs(i - want) < Math.abs(best - want))) best = i;
      box.classList.toggle('is-moving', slide.value < 985);
      if (best < 0 || best === shown) return;
      shown = best;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(frames[best], 0, 0, canvas.width, canvas.height);
    };
    const go = (to, time) => {
      cancelAnimationFrame(run);
      const from = +slide.value, start = performance.now();
      if (still.matches || from === to) { slide.value = to; paint(); return; }
      const step = now => {
        const t = Math.min(1, (now - start) / time);
        slide.value = from + (to - from) * t;
        paint();
        if (t < 1) run = requestAnimationFrame(step);
      };
      run = requestAnimationFrame(step);
    };
    const burn = on => { fire.setAttribute('aria-pressed', on); box.classList.toggle('is-fire', on); };
    slide.addEventListener('input', () => { touched = true; cancelAnimationFrame(run); burn(false); paint(); });
    fire.addEventListener('click', () => { touched = true; const on = fire.getAttribute('aria-pressed') !== 'true'; burn(on); if (on) go(1000, 1400); });
    new IntersectionObserver((entries, observer) => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      const wide = frame.clientWidth * Math.min(devicePixelRatio, 2) > widths[0] * 1.15 ? widths[1] : widths[0];
      canvas.width = wide;
      canvas.height = Math.round(wide * frame.clientHeight / frame.clientWidth);
      Promise.all(Array.from({ length: count }, (_, i) => new Promise(done => {
        const image = frames[i] = new Image();
        image.onload = image.onerror = done;
        image.src = `${box.dataset.apart}${String(i).padStart(2, '0')}-${wide}.webp`;
      }))).then(() => {
        const picture = frame.querySelector('img');
        canvas.setAttribute('aria-hidden', 'true');
        picture.after(canvas);
        picture.style.opacity = 0;                                         // still there for those who hear it
        hand.hidden = false;
        if (!still.matches) slide.value = 0;
        paint();
        new IntersectionObserver((seen, eye) => {
          if (!seen.some(entry => entry.isIntersecting)) return;
          eye.disconnect();
          if (!touched) setTimeout(() => { if (!touched) go(1000, 3400); }, 500);
        }, { threshold: .45 }).observe(frame);
      });
    }, { rootMargin: '120% 0px' }).observe(box);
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
