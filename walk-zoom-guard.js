/* The 3D walks fill the screen, so on a phone the page itself must never zoom: a stray double tap or
   pinch would leave the walk magnified with no way back. Safari on the iPhone ignores maximum-scale and
   touch-action for this, so the zoom gestures are stopped here, and a page that got zoomed anyway (an
   older phone, a missed gesture) is put back to its normal size. The walk's own controls use single-finger
   pointer events and are not affected. */
(function () {
  var stop = function (event) { event.preventDefault() };

  // Safari's own pinch gesture.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
    document.addEventListener(type, stop, { passive: false })
  })

  // A pinch in other browsers: two fingers moving on the page.
  document.addEventListener('touchmove', function (event) {
    if (event.touches.length > 1 || (event.scale && event.scale !== 1)) event.preventDefault()
  }, { passive: false })

  // A double tap away from the buttons (they already ignore double taps; their clicks must still arrive).
  var lastTap = 0;
  document.addEventListener('touchend', function (event) {
    var now = Date.now();
    var onControl = event.target.closest && event.target.closest('button, a, input, select, textarea, label')
    if (!onControl && event.touches.length === 0 && now - lastTap < 350) event.preventDefault()
    lastTap = now;
  }, { passive: false })

  // If the page is zoomed all the same, set the viewport again: phones re-apply it at scale 1.
  var view = window.visualViewport;
  var meta = document.querySelector('meta[name="viewport"]');
  if (!view || !meta) return;
  var normal = meta.getAttribute('content');
  var timer = 0;
  var settle = function () {
    if (view.scale <= 1.01) return
    meta.setAttribute('content', normal + ', user-scalable=no')
    setTimeout(function () { meta.setAttribute('content', normal); window.scrollTo(0, 0) }, 250)
  }
  view.addEventListener('resize', function () {
    clearTimeout(timer)
    timer = setTimeout(settle, 350)
  })
})()
