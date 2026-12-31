const cv = document.getElementById('c');
const gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: false });
const R = Math.random, mix = (a, b, t) => a + (b - a) * t;
let W, H, S, F, D, L = [], shown = 0, last = 0;
// put the letters of "arina" one after another along a 3D curve
function curve(point, steps, col, part) {
  let [a, carry, n] = [point(0), 0, 0];
  for (let i = 1; i <= steps; i++) {
    const b = point(i / steps), d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * S;
    for (; carry < d; carry += F * .7, n++) {
      const t = carry / d;
      L.push({ f: [0, 1, 2].map(k => mix(a[k], b[k], t)), dir: [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
               ch: 'arina'[n % 5], col, part, o: R() });
    }
    carry -= d; a = b;
  }
}

function build() {
  L = [];
  // flower petals
  for (let k = 0; k < 5; k++) for (let p = 0; p < 5; p++) for (let q = 0; q < 7; q++) {
    const u = .28 + q * .12;
    curve(i => {
      const v = i * 2 - 1, uu = q === 6 ? u * (1 - .12 * v * v) : u;
      const a = p * 6.283 / 5 + k * .66 + v * .8 * Math.sin(Math.PI * Math.min(.85, uu * .8 + .1));
      const phi = .12 + (4 - k) * .27, len = (.42 + k * .16) * (1 - .13 * v * v * uu), b = phi + (uu - .6) * .6;
      const r = len * uu * Math.cos(b * .9) + .03;
      return [r * Math.cos(a), len * uu * Math.sin(phi) + .09 * v * v * uu + (4 - k) * .025, r * Math.sin(a)];
    }, 14, q === 6 ? '#ffd6e8' : `hsl(${328 + k * 2} 100% ${40 + q * 5}%)`, 'petal');
  }
  // stem
  const sx = t => Math.sin(t * 3) * .06;
  for (let j = -1; j <= 1; j++) curve(t => [sx(t) + j * .022, -.45 - t * 1.75, 0], 20, '#4f9a72', 'stem');
  // leaves
  for (const [at, side] of [[.7, -1], [.56, 1]])
    for (let j = -5; j <= 5; j++)
      curve(t => [sx(at) + side * .95 * t,
                  -.1 - at * 2.1 + .38 * t - .2 * t * t - Math.sin(t * Math.PI) * j * .045, 0],
            18, j === 0 || Math.abs(j) === 5 ? '#a8e6c2' : '#3f8f66', 'stem');

  // heart: rows of "arina" on the front and back faces
  const cell = Math.sqrt(3.6 / (L.length / 2) / 1.4), spots = [];
  for (const face of [1, -1]) {
    let n = 0;
    for (let y = 1.25; y > -1.05; y -= cell * 1.4)
      for (let x = -1.2; x < 1.2; x += cell) {
        const v = (x * x + y * y - 1) ** 3 - x * x * y ** 3;
        if (v > 0) continue;
        const depth = face * .4 * Math.min(1, -v * 3) ** .35;
        spots.push({ p: [x, y - .1, depth], ch: 'arina'[n++ % 5] });
      }
  }
  L.forEach((l, i) => {
    const sp = spots[Math.floor(i * spots.length / L.length)];
    l.h = sp.p; l.hch = 'arina'.indexOf(sp.ch);
    l.hcol = ['#ff1f86', '#ff4f9e', '#ff8fc0'][Math.floor(R() * 3)];
  });
  // draw far letters first: stem and leaves, then petals from back to front
  const depth = l => l.part === 'petal' ? l.f[1] * .75 + l.f[2] * .66 : -9;
  L.sort((a, b) => depth(a) - depth(b));
  upload();
}

// the GPU moves every letter, so scrolling stays smooth
const vs = `
attribute vec3 aH, aF, aT, aC, aHC;
attribute vec4 aI; // random, is petal, heart letter, flower letter
uniform float uP, uTime, uS, uF, uD;
uniform vec2 uRes;
varying vec3 vC; varying float vA, vAng, vCh;
float ease(float v){ v = clamp(v, 0., 1.); return v*v*(3.-2.*v); }
void main(){
  float turn = ease(uP/.55)*6.2832, fold = ease((uP-.38)/.36), open = ease((uP-.62)/.36);
  float tilt = mix(.2, .85, open), spin = (1.-open)*1.6 + sin(uTime*.35)*.12;
  float c = cos(turn), s = sin(turn);
  vec3 h = vec3(aH.x*c + aH.z*s, aH.y, aH.z*c - aH.x*s);
  h.xy *= 1. + .025*sin(uTime*2.2)*(1.-fold);
  vec3 f = aF, t = aT;
  if (aI.y > .5) {
    float r = mix(.3, 1., open), sc = cos(spin), ss = sin(spin), tc = cos(tilt), ts = sin(tilt);
    f.y += (1.-open)*length(aF.xz)*1.1;
    f.xz = vec2(f.x*sc - f.z*ss, f.x*ss + f.z*sc)*r;
    t.xz = vec2(t.x*sc - t.z*ss, t.x*ss + t.z*sc)*r;
    f = vec3(f.x*1.15, (f.y*tc - f.z*ts)*1.15, f.y*ts + f.z*tc);
    t = vec3(t.x, t.y*tc - t.z*ts, t.y*ts + t.z*tc);
  }
  float m = ease(fold*1.6 - aI.x*.6);
  vec3 p = mix(h, f, m);
  float k = 3./(3. - p.z*.5), ang = atan(-t.y, t.x);
  float back = 0.;
  if (cos(ang) < 0.) { ang += 3.14159; back = 1.; }
  vAng = atan(sin(ang), cos(ang))*m;
  float cy = mix(.48, .34, fold)*uRes.y;
  vec2 px = vec2(uRes.x*.5 + p.x*uS*k, cy - p.y*uS*k);
  gl_Position = vec4(px.x/uRes.x*2.-1., 1.-px.y/uRes.y*2., 0., 1.);
  gl_PointSize = uF*1.35*k*uD;
  vC = mix(aHC, aC, m); vA = clamp(.75 + p.z*.5, .3, 1.);
  vCh = m > .5 ? mix(aI.w, 4. - aI.w, back) : aI.z;
}`;
const fs = `
precision mediump float;
uniform sampler2D uTex;
varying vec3 vC; varying float vA, vAng, vCh;
void main(){
  vec2 d = gl_PointCoord - .5;
  float c = cos(vAng), s = sin(vAng);
  vec2 q = vec2(d.x*c + d.y*s, d.y*c - d.x*s) + .5;
  if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) discard;
  float a = texture2D(uTex, vec2((floor(vCh + .5) + q.x)/8., q.y)).a * vA;
  gl_FragColor = vec4(vC*a, a);
}`;
const prog = gl.createProgram();
for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh));
  gl.attachShader(prog, sh);
}
gl.linkProgram(prog); gl.useProgram(prog);
const U = n => gl.getUniformLocation(prog, n);
const u = { P: U('uP'), T: U('uTime'), S: U('uS'), F: U('uF'), D: U('uD'), Res: U('uRes') };

// one small texture holding the letters a r i n a
const atlas = document.createElement('canvas'); atlas.width = 512; atlas.height = 64;
const a2 = atlas.getContext('2d');
a2.font = 'bold 60px monospace'; a2.textAlign = 'center'; a2.textBaseline = 'middle'; a2.fillStyle = '#fff';
[...'arina'].forEach((ch, i) => a2.fillText(ch, i * 64 + 32, 32));
gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
  gl.texParameteri(gl.TEXTURE_2D, k, v);
gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

const parse = document.createElement('canvas').getContext('2d');
const rgb = css => { parse.fillStyle = css; const n = parseInt(parse.fillStyle.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255); };
const buf = gl.createBuffer();
function upload() {
  const data = new Float32Array(L.flatMap(l => [...l.h, ...l.f, ...l.dir, ...rgb(l.col), ...rgb(l.hcol),
    l.o, l.part === 'petal' ? 1 : 0, l.hch, 'arina'.indexOf(l.ch)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  let offset = 0;
  for (const [name, size] of [['aH', 3], ['aF', 3], ['aT', 3], ['aC', 3], ['aHC', 3], ['aI', 4]]) {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 76, offset);
    offset += size * 4;
  }
}

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const goal = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
  // glide toward the scroll position, never faster than a slow turn
  const step = (goal - shown) * (1 - Math.exp(-dt * 2.5));
  shown += Math.max(-dt * .22, Math.min(dt * .22, step));
  gl.uniform1f(u.P, shown); gl.uniform1f(u.T, now / 1000);
  gl.drawArrays(gl.POINTS, 0, L.length);
  requestAnimationFrame(frame);
}
// redraw at higher resolution after a pinch zoom so the letters stay sharp
function sharpen() {
  const zoom = window.visualViewport ? visualViewport.scale : 1;
  D = Math.min(4, (window.devicePixelRatio || 1) * zoom, Math.sqrt(8e6 / (W * H)));
  cv.width = W * D; cv.height = H * D;
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform1f(u.D, D);
}
function resize() {
  if (cv.clientWidth === W && cv.clientHeight === H) return;
  W = cv.clientWidth; H = cv.clientHeight;
  S = Math.min(W * .37, H * .23); F = Math.max(3.8, S * .034);
  gl.uniform2f(u.Res, W, H); gl.uniform1f(u.S, S); gl.uniform1f(u.F, F);
  sharpen(); build();
}
addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', () => { clearTimeout(sharpen.id); sharpen.id = setTimeout(sharpen, 200); });
resize();
requestAnimationFrame(frame);
