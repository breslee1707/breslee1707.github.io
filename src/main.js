const canvas = document.querySelector('canvas');
const stops = [...document.querySelectorAll('[data-stop]')];
const stage = canvas.parentElement;
const title = document.querySelector('h1');
const dialog = document.querySelector('dialog');
const player = dialog.querySelector('iframe');

// Videos play in place; every link still goes to TikTok on its own.
function watch(id) {
  player.src = `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0`;
  dialog.showModal();
}
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-video]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  watch(link.dataset.video);
});
dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
dialog.addEventListener('close', () => player.removeAttribute('src'));

const compare = document.querySelector('.compare');
compare.querySelector('input').addEventListener('input', (e) => compare.style.setProperty('--at', e.target.value + '%'));

// The 3D city loads after the page is up. Without WebGL 2, or when the visitor asks for less motion or data,
// the stills already in the page stay.
canvas.addEventListener('pick', (e) => watch(e.detail));
canvas.addEventListener('flight', ({ detail: { progress, horizon } }) => {
  const tall = innerWidth <= innerHeight;
  stage.style.setProperty('--horizon', horizon * 100 + '%');
  // the name sinks into the clouds; on phones it stands in front of them, so it only fades
  title.style.transform = tall ? '' : `translateY(${progress * 60}svh)`;
  title.style.opacity = Math.min(1, Math.max(0, 2.2 - progress * (tall ? 5 : 3)));
  // copy shows while the camera rests at its tower and stays off the signs in between
  stops.forEach((el, i) => {
    const shown = Math.min(1, Math.max(0, 2 - Math.abs(progress - i) * (i ? 5 : 9)));
    el.style.opacity = shown;
    el.style.pointerEvents = shown < 0.3 ? 'none' : '';
  });
});
canvas.addEventListener('webglcontextlost', () => [stage, title, ...stops].forEach((el) => el.removeAttribute('style')));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
if (!calm) addEventListener('load', async () => {
  try {
    const { default: city } = await import('./city.js');
    await city(canvas, stops);
  } catch (e) {
    console.info('Showing stills instead of the 3D city:', e.message);
  }
});
