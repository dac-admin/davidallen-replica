// Draws the state map as poured, polished terrazzo. The chips, their shine and their tilt come from
// rendered terrazzo tiles; this file only pours them into the state shapes and lights them.
const W = 1080;
const H = 780;

const VERT = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = vec2((a.x*.5+.5)*${W}., (.5-a.y*.5)*${H}.); gl_Position = vec4(a,0.,1.); }`;

const frag = (floors: number) => `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 p; out vec4 o;
uniform sampler2D mask; uniform sampler2DArray chips, shine;
uniform vec4 base[16];   // centre x, y, poured radius, tile
uniform vec4 sel[16];    // origin x, y, poured radius, strength
uniform vec3 epoxy[${floors}]; uniform vec2 light; uniform float gloss;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
// one coat: wet epoxy runs out first, the chips settle in behind it, then it is ground to a polish
void coat(inout vec3 c, inout vec4 s, vec4 st, float tile, float k, float shift){
  float e = distance(p, st.xy) + (n(p*.035)-.5)*58. + (n(p*.11)-.5)*16. - st.z;
  float wet = smoothstep(2., -2., e)*k, set = smoothstep(-14., -80., e)*k;
  vec3 uv = vec3(p/600. + tile*.37 + shift, tile);
  vec3 body = mix(epoxy[int(tile)], texture(chips, uv).rgb, smoothstep(-14., -80., e));
  body += .20*smoothstep(-16., -4., e)*smoothstep(2., -4., e);
  c = mix(c, body, wet);
  s = mix(s, vec4(texture(shine, uv).rgb, 1.), set);
}
void main(){
  int id = int(texture(mask, vec2(p.x/${W}., p.y/${H}.)).r*15.9375 + .5);
  if (id == 0) discard;
  vec4 b = base[id], q = sel[id];
  vec3 c = vec3(.80,.81,.82) + (n(p*.5)-.5)*.05;
  vec4 s = vec4(.5,.5,0.,0.);
  coat(c, s, b, b.w, 1., 0.);
  if (q.w > .001) coat(c, s, q, b.w, q.w, .43);
  vec2 t = (s.xy - .50196)*2.;
  vec3 N = normalize(vec3(t*1.5, 1.));
  vec3 L = normalize(vec3(light - p, 300.)), Hv = normalize(L + vec3(0.,0.,1.));
  float tilt = step(.05, length(t)), flash = pow(max(dot(N, Hv), 0.), 46.);
  float mirror = smoothstep(.75, .95, s.b), pearl = smoothstep(.3,.45,s.b)*(1.-smoothstep(.6,.75,s.b));
  c *= .97 + .09*max(L.z, 0.);
  c += s.a*gloss*(mirror*(.12 + 1.1*flash) + tilt*(1.-mirror)*.45*flash);
  c += s.a*gloss*pearl*.24*(.5+.5*cos(6.283*(vec3(0.,.33,.67)+dot(N,Hv)*3.+t.x*2.)))*(.4+flash);
  // the light tubes overhead, seen in the polish
  vec2 r = mat2(.94,.34,-.34,.94)*(p - light);
  float tube = 0.; for (int i=-1;i<2;i++){ vec2 d = abs(r - vec2(0., float(i)*92.)) - vec2(150., 13.); tube += smoothstep(26., -8., max(d.x*.45, d.y)); }
  c += s.a*gloss*.11*tube;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

export async function startFloor(root: HTMLElement, current: () => string, calm: boolean) {
  const canvas = root.querySelector('canvas')!;
  const floors: Record<string, string> = JSON.parse(root.dataset.floors!);
  const tiles = Object.keys(floors);
  const epoxy = Object.values(floors).flatMap((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  const shapes = [...root.querySelectorAll<SVGPathElement>('.tmap__fill path')];
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag(tiles.length)]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);

  const load = (name: string) => fetch(`${root.dataset.tiles}${name}.webp`).then((r) => {
    if (!r.ok) throw new Error(name);
    return r.blob();
  }).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' }));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const stack = async (unit: number, names: string[], size: number) => {
    const pics = await Promise.all(names.map(load));
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size, names.length);
    // One floor per frame, so scrolling never stutters while they load
    for (const [i, pic] of pics.entries()) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, pic);
      pic.close();
      await new Promise((next) => { requestAnimationFrame(next); });
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  await stack(1, tiles, 768);
  await stack(2, tiles.map((t) => `${t}-shine`), 384);

  const mask = document.createElement('canvas');
  const maskTexture = gl.createTexture();
  const fit = () => {
    const width = Math.min(1800, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (!width || canvas.width === width) return;
    canvas.width = mask.width = width;
    canvas.height = mask.height = Math.round((width * H) / W);
    const g = mask.getContext('2d')!;
    g.scale(width / W, width / W);
    shapes.forEach((s, i) => {
      g.fillStyle = `rgb(${(i + 1) * 16},0,0)`;
      g.fill(new Path2D(s.getAttribute('d')!));
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, maskTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    wake();
  };

  gl.uniform1i(u('mask'), 0);
  gl.uniform1i(u('chips'), 1);
  gl.uniform1i(u('shine'), 2);
  gl.uniform3fv(u('epoxy'), epoxy);
  const at = { base: u('base'), sel: u('sel'), light: u('light'), gloss: u('gloss') };

  const base = new Float32Array(64);
  const sel = new Float32Array(64);
  const FULL = 760;
  const slot = (ab: string) => shapes.findIndex((s) => s.dataset.ab === ab) + 1;
  const reach = shapes.map((s) => { const b = s.getBBox(); return Math.hypot(b.width, b.height) + 130; });
  const centre = (i: number) => shapes[i - 1].dataset.c!.split(',').map(Number);
  shapes.forEach((s, i) => {
    const [x, y] = centre(i + 1);
    base.set([x, y, calm ? FULL : -80, Number(s.dataset.floor)], (i + 1) * 4);
  });

  type Move = { at: number; ms: number; run: (t: number) => void };
  let moves: Move[] = [];
  const light = [W * 0.62, H * 0.3];
  const goal = [...light];
  let gloss = calm ? 1 : 0;
  let frame = 0;
  let visible = true;

  const draw = () => {
    gl.uniform4fv(at.base, base);
    gl.uniform4fv(at.sel, sel);
    gl.uniform2f(at.light, light[0], light[1]);
    gl.uniform1f(at.gloss, gloss);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = (now: number) => {
    frame = 0;
    moves = moves.filter((m) => {
      const t = Math.min(1, Math.max(0, (now - m.at) / m.ms));
      m.run(t);
      return t < 1;
    });
    const dx = goal[0] - light[0];
    const dy = goal[1] - light[1];
    light[0] += dx * 0.09;
    light[1] += dy * 0.09;
    draw();
    if (visible && (moves.length || Math.abs(dx) + Math.abs(dy) > 0.5)) wake();
  };
  // Nothing runs while the map is still or off screen
  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  const pour = (ab: string, x?: number, y?: number) => {
    const id = slot(ab);
    const now = performance.now();
    for (let i = 1; i <= shapes.length; i += 1) {
      const from = sel[i * 4 + 3];
      if (i !== id && from > 0) {
        const j = i * 4 + 3;
        if (calm) sel[j] = 0;
        else moves.push({ at: now, ms: 420, run: (t) => { if (live !== i) sel[j] = from * (1 - t); } });
      }
    }
    live = id;
    const [cx, cy] = centre(id);
    const far = reach[id - 1];
    sel.set([x ?? cx, y ?? cy, calm ? FULL : -20, 1], id * 4);
    if (!calm) moves.push({ at: now, ms: 1150, run: (t) => { if (live === id) sel[id * 4 + 2] = -20 + (far + 20) * (1 - (1 - t) ** 2.4); } });
    wake();
  };
  let live = 0;

  canvas.addEventListener('webglcontextlost', () => { visible = false; root.classList.remove('is-poured'); });
  new ResizeObserver(fit).observe(canvas);
  fit();
  draw();
  root.classList.add('is-poured');

  if (calm) {
    pour(current());
    return pour;
  }

  const floor = canvas.parentElement!;
  floor.addEventListener('pointermove', (e) => {
    const b = floor.getBoundingClientRect();
    goal[0] = ((e.clientX - b.left) / b.width) * W;
    goal[1] = ((e.clientY - b.top) / b.height) * H - 40;
    wake();
  });
  // No mouse on a phone, so scrolling moves the light across the floor instead
  if (matchMedia('(hover: none)').matches) {
    addEventListener('scroll', () => {
      if (!visible) return;
      const b = floor.getBoundingClientRect();
      const t = (b.top + b.height / 2) / innerHeight;
      goal[0] = W * (1.15 - t * 1.1);
      goal[1] = H * (0.2 + t * 0.5);
      wake();
    }, { passive: true });
  }
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) wake(); }).observe(floor);

  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    const now = performance.now();
    // West to east, the way a crew works across a floor
    shapes.map((_, i) => i + 1).sort((a, b) => centre(a)[0] - centre(b)[0]).forEach((id, order) => {
      const far = reach[id - 1];
      moves.push({ at: now + order * 85, ms: 1300, run: (t) => { base[id * 4 + 2] = -80 + (far + 80) * (1 - (1 - t) ** 2.2); } });
    });
    moves.push({ at: now + 1500, ms: 900, run: (t) => { gloss = t; } });
    light[0] = -200;
    goal[0] = -200;
    window.setTimeout(() => { goal[0] = W * 0.62; wake(); }, 1500);
    window.setTimeout(() => pour(current()), 1900);
    wake();
  };
  new IntersectionObserver((seen, io) => {
    if (!seen.some((s) => s.isIntersecting)) return;
    io.disconnect();
    begin();
  }, { threshold: 0.3 }).observe(floor);

  return (ab: string, x?: number, y?: number) => { if (started) pour(ab, x, y); };
}
