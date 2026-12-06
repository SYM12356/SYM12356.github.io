/* 幻方原点 · 开场动画（S → Y → M 逐笔亮起 + 字标）
 * 用法：在 </body> 前加一行 <script src="/intro/intro.js"></script>
 * 特性：每个会话只播一次（sessionStorage）、可点击/Esc 跳过、4.2s 兜底、尊重减少动效 */
(function () {
  var KEY = 'sym_intro_v1';
  var force = document.currentScript && document.currentScript.hasAttribute('data-force');
  try {
    if (!force && sessionStorage.getItem(KEY)) return;
  } catch (e) {}
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.getElementById('symIntro')) return;

  var CSS = ''
    + '#symIntro{position:fixed;inset:0;z-index:99999;background:#05070f;display:flex;'
    + 'align-items:center;justify-content:center;transition:opacity .5s ease;will-change:opacity}'
    + '#symIntro.is-done{opacity:0;pointer-events:none}'
    + '#symIntro .si-lockup{display:flex;flex-direction:column;align-items:center;gap:18px}'
    + '#symIntro .si-svg{filter:drop-shadow(0 0 18px rgba(34,211,238,.18));will-change:transform}'
    + '#symIntro .si-word{opacity:0;text-align:center;will-change:opacity,transform}'
    + '#symIntro .si-cn{font-size:34px;font-weight:600;letter-spacing:7px;color:#f4f7ff;'
    + 'font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;text-indent:7px;line-height:1.2}'
    + '#symIntro .si-en{margin-top:9px;font-size:11px;letter-spacing:6px;color:#7c8aa5;'
    + 'font-family:ui-monospace,Menlo,monospace}'
    + '@media (max-width:520px){#symIntro .si-cn{font-size:26px;letter-spacing:5px}}';

  var SVG = '<svg class="si-svg" width="248" height="248" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">'
    + '<defs>'
    + '<linearGradient id="si3" gradientUnits="userSpaceOnUse" x1="112" y1="172" x2="256" y2="256">'
    + '<stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#4ade80"/></linearGradient>'
    + '<linearGradient id="si4" gradientUnits="userSpaceOnUse" x1="256" y1="256" x2="400" y2="172">'
    + '<stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#f472b6"/></linearGradient>'
    + '<linearGradient id="si7" gradientUnits="userSpaceOnUse" x1="400" y1="172" x2="400" y2="340">'
    + '<stop offset="0%" stop-color="#f472b6"/><stop offset="55%" stop-color="#a78bfa"/>'
    + '<stop offset="100%" stop-color="#22d3ee"/></linearGradient>'
    + '</defs>'
    + '<g class="si-edges" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="18"></g>'
    + '<g class="si-final" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="18" opacity="0">'
    + '<path d="M256 88 L400 172 M112 340 L256 424" stroke="#42506b" stroke-width="14"/>'
    + '<path d="M256 88 L112 172" stroke="#22d3ee"/>'
    + '<path d="M400 340 L256 424" stroke="#22d3ee"/>'
    + '<path d="M112 172 L112 340" stroke="#f472b6"/>'
    + '<path d="M256 256 L256 424" stroke="#4ade80"/>'
    + '<path d="M112 172 L256 256" stroke="url(#si3)"/>'
    + '<path d="M256 256 L400 172" stroke="url(#si4)"/>'
    + '<path d="M400 172 L400 340" stroke="url(#si7)"/>'
    + '</g></svg>';

  var ov = document.createElement('div');
  ov.id = 'symIntro';
  ov.setAttribute('aria-hidden', 'true');
  ov.innerHTML = '<style>' + CSS + '</style>'
    + '<div class="si-lockup">' + SVG
    + '<div class="si-word"><div class="si-cn">幻方原点</div>'
    + '<div class="si-en">HF &middot; ORIGIN</div></div></div>';
  document.body.appendChild(ov);

  var GEO = {1:'M256 88 L112 172',2:'M256 88 L400 172',3:'M112 172 L256 256',
             4:'M256 256 L400 172',5:'M112 172 L112 340',6:'M256 256 L256 424',
             7:'M400 172 L400 340',8:'M112 340 L256 424',9:'M400 340 L256 424'};
  var LETTERS = [
    {c:'#22d3ee', e:[[1,0.00],[3,0.10],[4,0.20],[7,0.30],[9,0.40]]},
    {c:'#4ade80', e:[[3,0.60],[4,0.70],[6,0.80]]},
    {c:'#f472b6', e:[[5,1.10],[3,1.20],[4,1.30],[7,1.40]]}
  ];
  var GRAY = [2,8], T_END = 3.00, F0 = 1.90, F1 = 2.25, W0 = 2.00, W1 = 2.36;

  var g = ov.querySelector('.si-edges');
  var fin = ov.querySelector('.si-final');
  var wordEl = ov.querySelector('.si-word');
  var svgEl = ov.querySelector('.si-svg');
  var paths = {}, lens = {};
  [1,2,3,4,5,6,7,8,9].forEach(function (n) {
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', GEO[n]);
    p.setAttribute('stroke', GRAY.indexOf(n) >= 0 ? '#42506b' : '#4b5a75');
    p.setAttribute('stroke-width', GRAY.indexOf(n) >= 0 ? '14' : '18');
    p.style.opacity = 0;
    g.appendChild(p);
    paths[n] = p;
  });
  Object.keys(paths).forEach(function (k) { lens[k] = paths[k].getTotalLength(); });

  function state(n, t) {
    var drawAt = null, color = null;
    for (var i = 0; i < LETTERS.length; i++) {
      var L = LETTERS[i];
      for (var j = 0; j < L.e.length; j++) {
        if (L.e[j][0] !== n) continue;
        if (drawAt === null || L.e[j][1] < drawAt) drawAt = L.e[j][1];
        if (t >= L.e[j][1]) color = L.c;
      }
    }
    if (drawAt === null) return null;
    var pr = Math.min(1, Math.max(0, (t - drawAt) / 0.26));
    return { op: pr > 0 ? 1 : 0, off: 1 - pr, color: color || '#4b5a75' };
  }

  function render(t) {
    t = Math.min(t, T_END);
    Object.keys(paths).forEach(function (k) {
      var n = +k, p = paths[k];
      if (GRAY.indexOf(n) >= 0) { p.style.opacity = Math.min(1, t / 0.5) * 0.55; return; }
      var st = state(n, t);
      if (!st) { p.style.opacity = 0; return; }
      p.style.opacity = st.op;
      p.setAttribute('stroke', st.color);
      var L = lens[k];
      p.style.strokeDasharray = L;
      p.style.strokeDashoffset = L * st.off;
    });
    var fd = Math.min(1, Math.max(0, (t - F0) / (F1 - F0)));
    fin.style.opacity = fd;
    g.style.opacity = 1 - fd * 0.9;
    var wo = Math.min(1, Math.max(0, (t - W0) / (W1 - W0)));
    var ease = wo * wo * (3 - 2 * wo);
    wordEl.style.opacity = ease;
    wordEl.style.transform = 'translateY(' + ((1 - ease) * 12).toFixed(2) + 'px)';
    svgEl.style.transform = 'translateY(' + (-ease * 16).toFixed(2) + 'px) scale(' + (1 - ease * 0.16).toFixed(3) + ')';
  }

  var done = false;
  function finish() {
    if (done) return;
    done = true;
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    ov.classList.add('is-done');
    setTimeout(function () { ov.remove(); }, 560);
  }
  function tick(now) {
    var t = (now - t0) / 1000;
    if (t >= T_END) { render(T_END); setTimeout(finish, 120); return; }
    render(t);
    raf = requestAnimationFrame(tick);
  }
  var t0 = performance.now(), raf = null;
  render(0);
  raf = requestAnimationFrame(tick);
  ov.addEventListener('click', finish);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') finish(); });
  setTimeout(finish, 4200);
})();
