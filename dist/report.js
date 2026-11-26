'use strict';

const slider = document.getElementById('angles');
const directions = document.getElementById('directions');
const total = document.getElementById('total');
const frames = document.getElementById('frames');
const format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function updateEstimate() {
  const angles = Number(slider.value);
  const cells = 2 * angles * 30;
  const mib = cells * 256 * 256 * 4 / 1048576;
  directions.value = format.format(angles);
  total.value = format.format(mib) + ' MiB';
  frames.value = format.format(cells) + ' ô ảnh';
}

slider.addEventListener('input', updateEstimate);
updateEstimate();
