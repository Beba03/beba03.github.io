/**
 * Wind over the sand. The mouse pushes air, the air lifts grains, and the grains hop downwind and settle.
 *
 * - The wind trails behind the mouse and never blows hard: it swells, follows in soft curves and dies away.
 * - The air is a small fluid grid: it carries itself along, keeps its volume and dies down.
 * - A grain leaves the ground only where the wind is strong enough, then falls under gravity, dragged by
 *   the air. Landing in strong wind makes it bounce and knock others loose. This is how real sand moves.
 * - The surface sinks where sand leaves and rises where it lands, then slowly levels out. One pass only thins
 *   the sand; brushing over the same spot bares the dark ground. Once the air is still, sand slides back in.
 * - In that ground lie pieces of an old stone wall, with columns of gold hieroglyphs.
 * - Text and the river are sheltered: nothing is dug out there, so words stay readable.
 * - The first screen is a still picture, from the sky down to the foot of the pyramid. The wind only starts below it.
 *
 * Nothing runs until the mouse moves, and nothing runs once the sand has settled.
 */
import signsUrl from '../assets/desert/signs.webp?url';
import { GRAIN_FRAG, NOISE, TINT, bindQuad, build, built, createTexture, loadPicture, openGl, uniforms } from './gl';

const MAX = 4000;
const CELL = 36;
const MARKS = 3; // CSS pixels per texel of the surface relief
const LIFT = 95; // wind speed, in px/s, at which grains start to move
const STRONGEST = 540; // wind speed, in px/s, that even the fastest mouse stays under
const LAG = 0.05; // seconds; the wind trails the mouse by about twice this
const MASK = 8; // CSS pixels per texel of the shelter map
const WALL = [480, 640]; // CSS pixels covered by the picture of the signs
const RISE = 90; // CSS pixels below the still picture over which the wind picks up
/** What the wind can't dig out, with some room around it. */
const SHELTERED = 'h1, h2, h3, .role, .intro, .text p, .tech, .actions, figcaption, .contact p, .email, .glyph';

const QUAD = `#version 300 es
in vec2 p; out vec2 uv; void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

/* The surface. Red: height, which changes where the flow of sand changes. Green: how bare the ground is.
   Blue: seconds since the wind last blew here. */
const RELIEF = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D prev; uniform sampler2D air; uniform vec2 size; uniform vec2 grid; uniform vec2 shift; uniform float dt; uniform float origin;
uniform sampler2D shelter; uniform vec2 page;
${NOISE}
float blow(vec2 q){return length(texture(air,(vec2(q.x,1.-q.y)*size/${CELL}.+.5)/grid).xy);}
vec2 flow(vec2 q){vec2 px=vec2(q.x,1.-q.y)*size;vec2 w=texture(air,(px/${CELL}.+.5)/grid).xy;float s=length(w);px.y+=origin;
  return s>1.?w/s*max(s-${LIFT}.,0.)*(.45+1.6*noise(px/44.)*noise(px/19.+7.)):vec2(0.);}
void main(){
  vec2 e=${MARKS}./size, q=uv+shift;
  float inside=step(0.,q.y)*step(q.y,1.);
  vec3 old=texture(prev,q).rgb, near=(texture(prev,q+vec2(e.x,0.)).rgb+texture(prev,q-vec2(e.x,0.)).rgb+texture(prev,q+vec2(0.,e.y)).rgb+texture(prev,q-vec2(0.,e.y)).rgb)*.25;
  float h=old.r;
  vec2 px=vec2(uv.x,1.-uv.y)*size+vec2(0.,origin);
  vec2 wander=vec2(noise(px/37.),noise(px/37.+40.))-.5+.5*(vec2(noise(px/13.+9.),noise(px/13.+70.))-.5);
  float open=texture(shelter,(px+wander*46.)/page).r, gust=max(blow(uv)-${LIFT}.,0.);
  float div=(flow(uv+vec2(e.x*2.,0.)).x-flow(uv-vec2(e.x*2.,0.)).x)-(flow(uv+vec2(0.,e.y*2.)).y-flow(uv-vec2(0.,e.y*2.)).y);
  h=mix(h,near.r,min(1.,dt*16.))*exp(-dt*.42)-div*dt*.085*(.3+.7*open);
  float calm=gust>0.?0.:old.b+dt;
  float back=smoothstep(.6,2.6,calm);
  float loose=.8+.7*noise(px/58.)*noise(px/23.+4.)*2.;
  float bare=mix(old.g,1.,1.-exp(-dt*3.2*loose*pow(gust/220.,1.5)));
  bare=mix(bare,near.g,min(1.,dt*(2.5+9.*back)))-dt*back*.22;
  o=vec4(clamp(h,-4.,4.),clamp(min(bare,open),0.,1.),min(calm,9.),0.)*inside;
}`;
const SHADE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D relief; uniform vec2 size; uniform float origin; uniform float line; uniform sampler2D signs; uniform vec2 torch;
${NOISE}
// the columns of signs; every stretch of wall starts them at another height
float sign_(vec2 px,float soft){return textureLod(signs,vec2(px.x/${WALL[0]}.,px.y/${WALL[1]}.+hash(vec2(floor(px.x/${WALL[0]}.),3.))),soft).r;}
// gold mirrors the light: bright where it faces the sun, dark where it turns away, and it gleams around the mouse
vec3 gold(vec2 px){
  vec2 slope=vec2(sign_(px+vec2(1.,0.),1.7)-sign_(px-vec2(1.,0.),1.7),sign_(px+vec2(0.,1.),1.7)-sign_(px-vec2(0.,1.),1.7));
  slope+=(vec2(noise(px/5.),noise(px/5.+30.))-.5)*.22; // beaten by hand
  vec3 n=normalize(vec3(-slope,1.)), back=reflect(vec3(0.,0.,-1.),n);
  float sun=dot(back,normalize(vec3(-.62,-.55,.72))), near=dot(back,normalize(vec3(torch-px,150.)));
  float light=smoothstep(-.25,1.02,sun)+.12*sin(px.x*.012+px.y*.019+(torch.x+torch.y)*.006);
  vec3 c=mix(vec3(.30,.16,.03),vec3(.80,.53,.14),smoothstep(0.,.62,light));
  c=mix(c,vec3(1.,.86,.47),smoothstep(.62,1.05,light));
  return c+vec3(1.,.88,.58)*(.42*pow(max(near,0.),10.)+.5*pow(max(sun,0.),40.));}
void main(){
  vec2 e=${MARKS}./size, px=vec2(uv.x,1.-uv.y)*size+vec2(0.,origin);
  vec2 g=vec2(texture(relief,uv+vec2(e.x,0.)).r-texture(relief,uv-vec2(e.x,0.)).r,texture(relief,uv-vec2(0.,e.y)).r-texture(relief,uv+vec2(0.,e.y)).r);
  float l=dot(g,vec2(.62,.55)); // the sun is up and to the left, as in the sand picture
  float a=(l>0.?.30*(1.-exp(-l*1.5)):.26*(1.-exp(l*1.7)))*smoothstep(line,line+30.,px.y);
  vec4 sand=vec4((l>0.?vec3(1.,.93,.70):vec3(.50,.29,.08))*a,a);
  float bare=texture(relief,uv).g;
  if(bare<.12){o=sand;return;}
  // the ground below: dark packed earth with small stones, and the sand's ragged edge throwing a shadow on it
  float grit=hash(floor(px*.85)), rough=noise(px/8.)*.5+noise(px/27.)*.5;
  float edge=bare+(rough-.5)*.34+(grit-.5)*.30;
  float open=smoothstep(.44,.62,edge);
  float wall=texture(relief,uv+vec2(-5.,5.)/size).g+(noise((px-5.)/8.)*.5+noise((px-5.)/27.)*.5-.5)*.46;
  float clod=noise(px/5.)*.5+noise(px/13.+8.)*.5, lit=clod-(noise((px+1.6)/5.)*.5+noise((px+1.6)/13.+8.)*.5);
  vec3 earth=mix(vec3(.31,.18,.08),vec3(.52,.335,.16),clod*.55+noise(px/47.+3.)*.30+grit*.22)*(1.+lit*1.9);
  // what is left of the wall: smooth dark stone with chipped edges, its gold flaking near them
  float whole=noise(px/170.+11.)*.62+noise(px/58.+5.)*.24+(rough-.5)*.16, stone=smoothstep(.40,.425,whole);
  if(stone>0.){
    float chip=smoothstep(.0,.05,whole-.40);
    vec3 slab=vec3(.125,.088,.060)*(.80+.34*noise(px/3.)+.30*noise(px/71.+9.))*(1.+.9*(1.-chip)*lit*4.);
    float kept=smoothstep(.0,.012,whole-.415-.10*noise(px/6.+20.)*noise(px/17.+3.)*2.), mark=sign_(px,0.);
    slab*=1.-.55*smoothstep(.1,.7,sign_(px-vec2(1.6,1.6),1.2))*kept; // raised signs throw a small shadow
    earth=mix(earth,mix(slab,gold(px),smoothstep(.35,.65,mark)*kept),stone);
  }
  float dust=smoothstep(.93,.97,grit-.035*stone)*.55; earth=mix(earth,vec3(.90,.70,.36),dust); // a few grains stay behind
  earth*=1.-.36*(1.-smoothstep(.40,.68,wall));
  earth=mix(vec3(.72,.51,.24),earth,.25+.75*smoothstep(.48,.82,bare)); // under a thin layer it is only darker sand
  o=sand*(1.-open)+vec4(earth,1.)*open;
}`;

/* Grains: tiny lit pebbles, each with a soft shadow that slides away as the grain rises. */
const GRAIN_VERT = `#version 300 es
precision highp float; in vec4 body; in vec2 look; uniform vec2 size; uniform float scale; uniform float shadow; uniform float origin; uniform float line;
out vec3 tint; out float alpha; out float blur;
${TINT}
void main(){
  float z=body.z, r=look.x;
  vec2 px=body.xy-vec2(0.,origin)+(shadow>.5?vec2(.62,.55)*z*.8+1.:vec2(0.,-z*.25));
  float s=(1.5+1.7*r*r)*(1.+z*.006);
  blur=clamp(z/40.,0.,1.);
  if(shadow>.5)s*=1.25+blur*1.6;
  gl_Position=vec4(px.x/size.x*2.-1.,1.-px.y/size.y*2.,0.,1.);
  gl_PointSize=body.w>0.?max(s*scale,1.5):0.;
  tint=pick(fract(r*17.31))*(.9+.2*look.y);
  alpha=body.w*(shadow>.5?.17*(1.-.6*blur):.95)*smoothstep(line,line+40.,px.y+origin);
}`;

export async function startWind(host: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = 'wind';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = openGl(canvas);
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;

  const [relief, shade, grain] = [
    build(gl, QUAD, RELIEF, ['p']),
    build(gl, QUAD, SHADE, ['p']),
    build(gl, GRAIN_VERT, GRAIN_FRAG, ['body', 'look']),
  ].map((program) => ({ program, at: uniforms(gl, program) }));
  if (!(await built(gl, [relief.program, shade.program, grain.program]))) return null;

  /* grains: x, y, height, opacity for the graphics card; speed and age stay here */
  const body = new Float32Array(MAX * 4);
  const look = new Float32Array(MAX * 2).map(() => Math.random());
  const speed = new Float32Array(MAX * 3);
  const rest = new Float32Array(MAX); // time since the grain settled; 0 while it flies
  let alive = 0;

  const quadArray = gl.createVertexArray();
  gl.bindVertexArray(quadArray);
  bindQuad(gl);
  const grainArray = gl.createVertexArray();
  gl.bindVertexArray(grainArray);
  const bodies = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bodies);
  gl.bufferData(gl.ARRAY_BUFFER, body.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const looks = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, looks);
  gl.bufferData(gl.ARRAY_BUFFER, look, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

  const air = createTexture(gl);
  const cover = createTexture(gl);
  const signs = createTexture(gl, gl.REPEAT);
  loadPicture(signsUrl).then((picture) => {
    if (!picture) return; // then the ground is simply bare
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, signs);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE0);
  });
  const ground = [0, 1].map(() => ({ image: createTexture(gl), frame: gl.createFramebuffer()! }));
  let turn = 0;

  let width = 0, height = 0, scale = 1, cols = 0, rows = 0;
  let u = new Float32Array(0), v = u, u2 = u, v2 = u, pressure = u, spread = u, packed = u, reach = u;
  let origin = 0; // how far down the page the top of the canvas is
  let limit = 0;
  let line = -1e4; // how far down the page the still picture of the first screen reaches

  /* the shelter map: 1 where the sand lies open, 0 where nothing may be dug out */
  let open = new Uint8Array(1), openCols = 1, openRows = 1;
  /* how bare each spot of the page is, and for how long it has been calm: a coarse copy for the grains */
  let bare = new Float32Array(1), still = bare, pageRows = 1;
  const survey = () => {
    const page = host.getBoundingClientRect();
    limit = host.offsetTop + host.offsetHeight - height;
    openCols = Math.ceil(width / MASK);
    openRows = Math.ceil(page.height / MASK);
    const map = document.createElement('canvas');
    [map.width, map.height] = [openCols, openRows];
    const ink = map.getContext('2d', { willReadFrequently: true })!;
    ink.fillStyle = '#fff';
    ink.fillRect(0, 0, openCols, openRows);
    ink.filter = 'blur(1.5px)';
    ink.fillStyle = '#000';
    const block = (left: number, top: number, w: number, h: number) => ink.fillRect(left / MASK, (top - page.top) / MASK, w / MASK, h / MASK);
    const [scene, foot, river] = ['.scene', '.hero-foot', '.nile'].map((name) => host.querySelector(name)?.getBoundingClientRect());
    if (scene && foot) {
      // halfway between the pyramid and the words in front of it; the edge of a bare patch wanders by up to 35 pixels
      line = (scene.bottom + foot.top) / 2 - page.top;
      block(-40, page.top - 40, width + 80, line + 40 + 35);
    }
    if (river) block(-40, river.top + 210, width + 80, river.height - 290);
    host.querySelectorAll(SHELTERED).forEach((el) => {
      // the words themselves: a heading's own box is as wide as the page
      const words = document.createRange();
      words.selectNodeContents(el);
      const box = words.getBoundingClientRect();
      block(box.left - 30, box.top - 20, box.width + 60, box.height + 40);
    });
    const pixels = ink.getImageData(0, 0, openCols, openRows).data;
    open = Uint8Array.from({ length: openCols * openRows }, (_, i) => pixels[i * 4]);
    gl.bindTexture(gl.TEXTURE_2D, cover);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, openCols, openRows, 0, gl.RED, gl.UNSIGNED_BYTE, open);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const need = Math.ceil(page.height / CELL) + rows + 2;
    if (need !== pageRows || bare.length !== need * cols) {
      pageRows = need;
      [bare, still] = [new Float32Array(need * cols), new Float32Array(need * cols)];
    }
  };
  const openAt = (x: number, y: number) => open[Math.min(openRows - 1, Math.max(0, (y / MASK) | 0)) * openCols + Math.min(openCols - 1, Math.max(0, (x / MASK) | 0))] / 255;

  const resize = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight;
    scale = Math.min(devicePixelRatio, 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    cols = Math.ceil(width / CELL) + 2;
    rows = Math.ceil(height / CELL) + 2;
    [u, v, u2, v2, pressure, spread] = Array.from({ length: 6 }, () => new Float32Array(cols * rows));
    packed = new Float32Array(cols * rows * 2);
    reach = new Float32Array(rows);
    for (const { image, frame } of ground) {
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, Math.ceil(width / MARKS), Math.ceil(height / MARKS), 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    alive = 0;
    survey();
  };

  /* wind at a point on screen */
  const wind = [0, 0];
  const sample = (x: number, y: number, a: Float32Array, b: Float32Array) => {
    const gx = Math.min(cols - 1.001, Math.max(0, x / CELL)), gy = Math.min(rows - 1.001, Math.max(0, y / CELL));
    const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * cols + i;
    const p = (1 - fx) * (1 - fy), q = fx * (1 - fy), r = (1 - fx) * fy, s = fx * fy;
    wind[0] = a[k] * p + a[k + 1] * q + a[k + cols] * r + a[k + cols + 1] * s;
    wind[1] = b[k] * p + b[k + 1] * q + b[k + cols] * r + b[k + cols + 1] * s;
  };

  const mouse = { x: 0, y: 0, seen: false };
  const hand = { x: 0, y: 0, vx: 0, vy: 0 }; // where the wind blows: always on its way to the mouse, as if on a soft spring

  const blow = (dt: number) => {
    let source = 0;
    // how much wind each row lets through: none over the still picture, all of it a little further down
    for (let j = 0; j < rows; j++) {
      const t = Math.min(1, Math.max(0, (j * CELL + origin - line) / RISE));
      reach[j] = t * t * (3 - 2 * t);
    }
    // the hand drags the air around it, along the whole path it took since the last frame
    const from = { ...hand };
    const slack = Math.exp(-dt / LAG);
    const [ox, oy] = [hand.x - mouse.x, hand.y - mouse.y];
    const [tx, ty] = [(hand.vx + ox / LAG) * dt, (hand.vy + oy / LAG) * dt];
    hand.x = mouse.x + (ox + tx) * slack;
    hand.y = mouse.y + (oy + ty) * slack;
    hand.vx = (hand.vx - tx / LAG) * slack;
    hand.vy = (hand.vy - ty / LAG) * slack;
    const dx = hand.x - from.x, dy = hand.y - from.y;
    const pace = Math.hypot(dx, dy) / dt;
    if (pace > 4) {
      // the faster the hand, the harder it blows, but less and less so
      const force = STRONGEST * (1 - Math.exp(-pace / 1000));
      const strength = force / pace;
      source = force;
      const steps = Math.min(8, Math.ceil(Math.hypot(dx, dy) / CELL) + 1);
      for (let s = 1; s <= steps; s++) {
        const cx = (from.x + (dx * s) / steps) / CELL, cy = (from.y + (dy * s) / steps) / CELL;
        for (let j = Math.max(0, Math.ceil(cy - 3)); j <= Math.min(rows - 1, cy + 3); j++) {
          for (let i = Math.max(0, Math.ceil(cx - 3)); i <= Math.min(cols - 1, cx + 3); i++) {
            const w = Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / 2.6) * 0.44 * reach[j];
            const k = j * cols + i;
            u[k] += ((dx / dt) * strength - u[k]) * w;
            v[k] += ((dy / dt) * strength - v[k]) * w;
          }
        }
      }
    }
    // keep the volume of the air constant, which is what makes it curl at the edges of a gust
    pressure.fill(0);
    for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i;
      spread[k] = 0.5 * (u[k + 1] - u[k - 1] + v[k + cols] - v[k - cols]);
    }
    // it also gives off air of its own, which pushes out in every direction
    if (source > 0) {
      const cx = hand.x / CELL, cy = hand.y / CELL;
      for (let j = Math.max(1, Math.ceil(cy - 3)); j <= Math.min(rows - 2, cy + 3); j++) {
        for (let i = Math.max(1, Math.ceil(cx - 3)); i <= Math.min(cols - 2, cx + 3); i++) {
          spread[j * cols + i] -= source * 0.4 * Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / 1.7) * reach[j];
        }
      }
    }
    for (let n = 0; n < 14; n++) for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i;
      pressure[k] = (pressure[k - 1] + pressure[k + 1] + pressure[k - cols] + pressure[k + cols] - spread[k]) * 0.25;
    }
    for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i;
      u[k] -= 0.5 * (pressure[k + 1] - pressure[k - 1]);
      v[k] -= 0.5 * (pressure[k + cols] - pressure[k - cols]);
    }
    // the air carries itself along and dies down
    const fade = Math.exp(-dt * 1.9);
    let top = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      sample(i * CELL - u[k] * dt, j * CELL - v[k] * dt, u, v);
      const keep = fade * reach[j] ** 0.15; // a gust that blows up towards the still picture dies before it gets there
      u2[k] = wind[0] * keep;
      v2[k] = wind[1] * keep;
      packed[k * 2] = u2[k];
      packed[k * 2 + 1] = v2[k];
      top = Math.max(top, Math.abs(u2[k]) + Math.abs(v2[k]));
    }
    [u, u2, v, v2] = [u2, u, v2, v];
    return top;
  };

  const launch = (x: number, y: number, vx: number, vy: number, vz: number) => {
    if (alive >= MAX) return;
    const i = alive++;
    body.set([x, y + origin, 0.1, 1], i * 4);
    speed.set([vx, vy, vz], i * 3);
    rest[i] = 0;
  };
  const drop = (i: number) => {
    const last = --alive;
    body.copyWithin(i * 4, last * 4, last * 4 + 4);
    speed.copyWithin(i * 3, last * 3, last * 3 + 3);
    rest[i] = rest[last];
    const [a, b] = [look[i * 2], look[i * 2 + 1]]; // each grain keeps its own looks
    look.copyWithin(i * 2, last * 2, last * 2 + 2);
    look[last * 2] = a;
    look[last * 2 + 1] = b;
  };

  const fly = (dt: number) => {
    // lift: the amount of moving sand grows steeply once the wind passes the threshold
    const top = Math.round(origin / CELL);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i, spot = (j + top) * cols + i;
      const s = Math.hypot(u[k], v[k]) - LIFT;
      if (s <= 0) {
        if (!(bare[spot] > 0.02)) continue;
        // calm again: grains roll back into the bare patch from the sand around it
        still[spot] += dt;
        if (still[spot] < 0.8) continue;
        bare[spot] = Math.max(0, bare[spot] - dt * 0.24);
        if (Math.random() > bare[spot] * dt * 60 * 0.09 || !i || i === cols - 1) continue;
        const gx = bare[spot + 1] - bare[spot - 1], gy = (bare[spot + cols] ?? 0) - (bare[spot - cols] ?? 0);
        const g = Math.hypot(gx, gy) || 1, way = Math.random() * 1.2 - 0.6;
        const [ix, iy] = [(gx - gy * way) / g, (gy + gx * way) / g];
        launch((i - ix * 0.6 + Math.random() - 0.5) * CELL, (j - iy * 0.6 + Math.random() - 0.5) * CELL, ix * 70, iy * 70, 30 + Math.random() * 40);
        continue;
      }
      const loose = openAt(i * CELL, j * CELL + origin);
      bare[spot] += (loose - bare[spot]) * (1 - Math.exp(-dt * 3.2 * (s / 220) ** 1.5));
      still[spot] = 0;
      // a light spray while there is sand to take, less once the ground is bare, and none from the sky or the river
      let n = Math.min(0.2, 0.0001 * s ** 1.45) * dt * 60 * loose * (1 - 0.72 * bare[spot]);
      n = (n | 0) + (Math.random() < n % 1 ? 1 : 0);
      while (n-- > 0) {
        const kick = 0.25 + Math.random() * 0.3;
        launch((i + Math.random() - 0.5) * CELL, (j + Math.random() - 0.5) * CELL, u[k] * kick, v[k] * kick, 28 + Math.random() ** 2 * (55 + s * 0.4));
      }
    }
    for (let i = alive - 1; i >= 0; i--) {
      const b = i * 4, s = i * 3;
      if (rest[i] > 0) {
        // settled: lie still for a moment, then become part of the ground again
        rest[i] += dt;
        body[b + 3] = Math.min(1, Math.max(0, (1.5 + look[i * 2 + 1] - rest[i]) * 1.4));
        if (body[b + 3] <= 0) drop(i);
        continue;
      }
      sample(body[b], body[b + 1] - origin, u, v);
      const size = look[i * 2];
      const drag = Math.min(1, dt * (6.5 - 3.6 * size)); // small grains follow the air, big ones lag
      const reach = 0.55 + Math.min(body[b + 2], 40) / 60; // wind is weaker close to the ground
      const jitter = Math.hypot(wind[0], wind[1]) * 0.4;
      speed[s] += (wind[0] * reach - speed[s]) * drag + (Math.random() - 0.5) * jitter * drag * 3;
      speed[s + 1] += (wind[1] * reach - speed[s + 1]) * drag + (Math.random() - 0.5) * jitter * drag * 3;
      speed[s + 2] -= 300 * dt; // lighter than in life, so they float more than they fall
      body[b] += speed[s] * dt;
      body[b + 1] += speed[s + 1] * dt;
      body[b + 2] += speed[s + 2] * dt;
      if (body[b + 2] > 0) continue;
      body[b + 2] = 0;
      const force = Math.hypot(wind[0], wind[1]);
      if (force > LIFT * 0.7 && Math.random() < 0.72) {
        speed[s + 2] = -speed[s + 2] * (0.38 + Math.random() * 0.3) + 14;
        if (Math.random() < 0.12) launch(body[b] + 2, body[b + 1] - origin, speed[s] * 0.4, speed[s + 1] * 0.4, 30 + Math.random() * 50);
      } else if (Math.hypot(speed[s], speed[s + 1]) > 26) {
        speed[s + 2] = 0; // roll to a stop
        speed[s] *= 1 - Math.min(1, dt * 11);
        speed[s + 1] *= 1 - Math.min(1, dt * 11);
      } else rest[i] = 0.001;
    }
  };

  const draw = (dt: number, shift: number) => {
    gl.bindVertexArray(quadArray);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, air);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, packed);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ground[turn].image);
    turn = 1 - turn;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ground[turn].frame);
    gl.viewport(0, 0, Math.ceil(width / MARKS), Math.ceil(height / MARKS));
    gl.useProgram(relief.program);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, cover);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(relief.at('air'), 1);
    gl.uniform1i(relief.at('shelter'), 2);
    gl.uniform2f(relief.at('page'), openCols * MASK, openRows * MASK);
    gl.uniform2f(relief.at('size'), width, height);
    gl.uniform2f(relief.at('grid'), cols, rows);
    gl.uniform2f(relief.at('shift'), 0, shift);
    gl.uniform1f(relief.at('dt'), dt);
    gl.uniform1f(relief.at('origin'), origin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, ground[turn].image);
    gl.useProgram(shade.program);
    gl.uniform2f(shade.at('size'), width, height);
    gl.uniform1f(shade.at('origin'), origin);
    gl.uniform1f(shade.at('line'), line);
    gl.uniform1i(shade.at('signs'), 3);
    gl.uniform2f(shade.at('torch'), mouse.x, mouse.y + origin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!alive) return;
    gl.bindVertexArray(grainArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, bodies);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, body, 0, alive * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, looks);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, look, 0, alive * 2);
    gl.useProgram(grain.program);
    gl.uniform2f(grain.at('size'), width, height);
    gl.uniform1f(grain.at('scale'), scale);
    gl.uniform1f(grain.at('origin'), origin);
    gl.uniform1f(grain.at('line'), line);
    for (const shadow of [1, 0]) {
      gl.uniform1f(grain.at('shadow'), shadow);
      gl.drawArrays(gl.POINTS, 0, alive);
    }
  };

  let frame = 0;
  let last = 0;
  let calm = 0; // seconds since anything last moved
  const tick = (now: number) => {
    if (now - last < 14) {
      frame = requestAnimationFrame(tick); // 60 frames a second is enough
      return;
    }
    const dt = Math.min(0.04, Math.max(1 / 120, (now - last) / 1000));
    last = now;
    // The canvas is part of the page, so it scrolls with the sand and only then catches up.
    const next = Math.max(0, Math.min(limit, scrollY - host.offsetTop));
    const shift = (origin - next) / height;
    if (next !== origin) {
      origin = next;
      canvas.style.transform = `translateY(${origin}px)`;
    }
    const top = blow(dt);
    fly(dt);
    draw(dt, shift);
    calm = top > LIFT * 0.6 || alive ? 0 : calm + dt;
    if (calm < 6 && !document.hidden) {
      frame = requestAnimationFrame(tick);
      return;
    }
    frame = 0;
    if (calm >= 6) canvas.style.visibility = 'hidden';
  };
  const wake = () => {
    if (frame) return;
    calm = 0;
    last = performance.now() - 16;
    canvas.style.visibility = '';
    frame = requestAnimationFrame(tick);
  };

  resize();
  host.prepend(canvas);
  origin = Math.max(0, Math.min(limit, scrollY - host.offsetTop));
  canvas.style.transform = `translateY(${origin}px)`;
  addEventListener('resize', resize);
  let later = 0;
  new ResizeObserver(() => {
    clearTimeout(later);
    later = window.setTimeout(survey, 150);
  }).observe(host);
  document.addEventListener('visibilitychange', () => !document.hidden && alive && wake());
  // a mouse that comes back somewhere else does not blow its way there
  document.documentElement.addEventListener('pointerleave', () => (mouse.seen = false));
  return (x: number, y: number) => {
    [mouse.x, mouse.y] = [x, y];
    const still = y + scrollY - host.offsetTop < line;
    if (still || !mouse.seen) [hand.x, hand.y, hand.vx, hand.vy, mouse.seen] = [x, y, 0, 0, true];
    if (still) return; // over the still picture there is nothing to blow, and nothing to draw
    wake();
  };
}
