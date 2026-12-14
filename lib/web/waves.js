// 绘制一次点阵，后续的缓动交给合成层。版本切换复用原画布。
(() => {
  for (const canvas of document.querySelectorAll('.art canvas')) {
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const bridge = !!canvas.closest('#compare-form');
    const search = !!canvas.closest('#finder');
    let w, h, paint;
    function resize() {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height || (w === width && h === height)) return;
      w = width;
      h = height;
      const scale = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = w * scale;
      canvas.height = h * scale;
      ctx.scale(scale, scale);
      paint = ctx.createLinearGradient(0, 0, w, 0);
      const tones = bridge ? ['#21ffe3', '#96ffea', '#ffac51', '#ff7525', '#ff7e2b'] :
        search ? ['#51dfdc','#30ffea','#99fff4','#ff8827','#42ffee'] :
          ['#ffa743','#d6fff0','#ff963b','#ff771c','#71fff1'];
      tones.forEach((color, i) => paint.addColorStop(i / 4, color));
      draw();
    }
    function draw() {
      const { sin, cos, PI } = Math;
      const cols = Math.min(260, Math.floor(w / 5));
      const rows = bridge ? 28 : 44;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = paint;
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j <= rows; j++) {
        const z = j / rows, phase = z * 5;
        const depth = (z - .47) ** 2;
        ctx.globalAlpha = .34 + .55 * (1 - z) + .1 * sin(phase);
        const dot = .9 + z * .82;
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const x = u + (u - .65) * depth * .35 + .012 * sin(phase + u * 12);
          const bend = sin(x * 21 + phase) * .07 + sin(x * 13 - phase * .65) * .065;
          const y = bridge
            ? .65 + sin(PI*x) * (bend * 1.35 + .085*sin(11*x) + depth * .44)
            : .88 - .2*x + bend * (.65 + x) + .62*depth - .09*cos(12*x + z * 3) * x;
          ctx.fillRect(x*w, h*y, dot, dot);
        }
      }
    }
    new ResizeObserver(resize).observe(canvas);
    if (!bridge && !search && matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
      const hero = canvas.closest('.release-hero');
      hero.addEventListener('pointermove', e => {
        canvas.style.translate = ((e.clientX / innerWidth - .5) * 12).toFixed(1) + 'px';
      }, { passive: true });
      hero.addEventListener('pointerleave', () => canvas.style.removeProperty('translate'));
    }
  }
})();
