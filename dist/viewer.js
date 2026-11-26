const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const direction = document.querySelector('#direction');
const angle = document.querySelector('#angle');
const play = document.querySelector('#play');
const pivot = document.querySelector('#pivot');
const marker = document.querySelector('.pivot');
const status = document.querySelector('#status');

async function start() {
  const response = await fetch('atlas.json');
  if (!response.ok) throw new Error('metadata');
  const metadata = await response.json();
  const atlas = new Image();
  atlas.src = metadata.image;
  await atlas.decode();

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !motion.matches;
  let frame = 0;
  let frameAtPause = 0;
  let startTime = performance.now();

  function draw(now) {
    const view = metadata.directions[Number(direction.value)];
    if (playing) {
      const elapsedFrames = Math.floor(Math.max(0, now - startTime) / metadata.durationMsPerFrame);
      frame = (frameAtPause + elapsedFrames) % view.frames.length;
    }
    const { x, y, width, height } = view.frames[frame];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(atlas, x, y, width, height, 0, 0, canvas.width, canvas.height);
    requestAnimationFrame(draw);
  }

  function updateAngle() {
    const degrees = metadata.directions[Number(direction.value)].angleDegrees;
    angle.textContent = degrees.toLocaleString('vi-VN') + '°';
    direction.setAttribute('aria-valuetext', angle.textContent);
  }

  function updatePlay() {
    play.textContent = playing ? 'Tạm dừng' : 'Phát hoạt ảnh';
  }

  direction.addEventListener('input', updateAngle);
  play.addEventListener('click', () => {
    frameAtPause = frame;
    startTime = performance.now();
    playing = !playing;
    updatePlay();
  });
  pivot.addEventListener('change', () => { marker.hidden = !pivot.checked; });
  marker.style.left = (100 * metadata.pivot.x / canvas.width) + '%';
  marker.style.top = (100 * metadata.pivot.y / canvas.height) + '%';
  for (const control of [direction, play, pivot]) control.disabled = false;
  canvas.classList.add('ready');
  status.textContent = '';
  updateAngle();
  updatePlay();
  requestAnimationFrame(draw);
}

start().catch(() => {
  status.textContent = 'Không tải được bản xem thử. Bạn vẫn có thể tải bộ sprite.';
});
