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
