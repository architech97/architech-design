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
