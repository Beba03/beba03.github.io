/** Draws the sand that buries each project. Runs in a worker where possible. */
import { GRAIN_FRAG, NOISE, QUAD_VERT, TINT, bindQuad, build, built, createTexture, openGl, uniforms, type Canvas } from './gl';

export interface CoverState {
  width: number;
  height: number;
  scale: number;
  /** The buried box inside the canvas: x, y, width, height in CSS pixels. */
  box: [number, number, number, number];
  /** Which way the wind blows: 1 is right, -1 is left. */
  wind: number;
  /** 0 is buried, 1 is clear. */
  progress: number;
  visible: boolean;
  /** Where the canvas sits on the page, so its sand lines up with the ground around it. */
  anchor: [number, number];
}

/** How a project lies in the sand: tilted, a little deeper and further away, then level once it is out. */
export function pose(progress: number, wind: number) {
  const t = Math.min(1, Math.max(0, (progress - 0.1) / 0.84));
  const left = 1 - t * t * (3 - 2 * t);
  return { angle: wind * 0.125 * left, scale: 1 - 0.07 * left, sunk: 22 * left };
}

/** Follows the scroll with a little lag, so even a jump looks like a gust. */
export function follow(now: number, goal: number, dt: number) {
  const next = now + (goal - now) * Math.min(1, dt * 5);
  return Math.abs(goal - next) < 0.0008 ? goal : next;
}

/** Size of the sand picture on the page, in CSS pixels. The same as in global.css. */
const TILE = 512;

const RELEASE = `${NOISE}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.07+3.1;a*=.5;}return v;}
uniform vec2 size; uniform vec4 box; uniform float wind; uniform float prog; uniform float seed;
// How far through the reveal the sand at this point lets go. The windward side goes first.
float release(vec2 px){
  vec2 q=(px-box.xy)/box.zw; if(wind<0.)q.x=1.-q.x;
  return .06+.60*q.x+.08*q.y+.34*(fbm(px/150.+seed)-.47);
}`;

/* The slow part: the pattern of the sand. Drawn once per size into a small texture.
   Red: when each spot lets go. Green: soft unevenness. Blue: unevenness of the edge. Alpha: broad shape of the mound. */
const PATTERN_FRAG = `#version 300 es
precision highp float;${RELEASE}
uniform vec2 texels; out vec4 o;
void main(){
  vec2 px=vec2(gl_FragCoord.x,texels.y-gl_FragCoord.y)/texels*size;
  float uneven=noise(px/70.+seed)*.65+noise(px/27.+3.)*.35;
  o=vec4(clamp(release(px)*.5+.25,0.,1.),uneven,noise(px/88.+seed)*.7+noise(px/33.+9.)*.3,noise(px/210.+seed*2.)*.65+noise(px/96.+5.)*.35);
}`;

const COVER_FRAG = `#version 300 es
precision highp float; out vec4 o;${NOISE}
uniform sampler2D pattern; uniform sampler2D sand; uniform vec2 size; uniform vec2 anchor; uniform float scale; uniform float prog;
uniform vec4 box; uniform float wind; uniform vec3 lie; // tilt, size, depth
// Sand at this point. x: how long it still holds, y: unevenness, z: distance to the tilted project (less than 0 over it), w: mound.
vec4 at(vec2 px){
  vec4 s=texture(pattern,vec2(px.x,size.y-px.y)/size);
  vec2 q=px-box.xy-box.zw*.5-vec2(0.,lie.z); float c=cos(lie.x),n=sin(lie.x); q=vec2(c*q.x+n*q.y,c*q.y-n*q.x);
  vec2 h=box.zw*.5*lie.y, o=abs(q)-h;
  float edge=length(max(o,0.))+min(max(o.x,o.y),0.)+(s.b-.5)*46.;
  // the raised corner is never quite buried
  float corner=length(q-vec2(-wind,-1.)*h)+(s.b-.5)*90.;
  // a low heap that follows the project only loosely, so its outline gives nothing away
  vec2 k=smoothstep(vec2(46.),-h*.95,o+(s.a-.5)*vec2(300.,230.));
  return vec4(s.r*2.-.5-prog-.75*smoothstep(150.,40.,corner),s.g,edge,k.x*k.y);}
float height(vec4 s){return smoothstep(0.,.13,s.x)*(8.*smoothstep(16.,-46.,s.z)+34.*s.w)+s.y*7.*smoothstep(60.,-40.,s.z);}
void main(){
  vec2 px=vec2(gl_FragCoord.x/scale,size.y-gl_FragCoord.y/scale);
  vec4 s=at(px);
  float m=1.-smoothstep(24.,74.,s.z);
  if(m<=0.)discard;
  float grain=hash(floor(px*.9));
  float d=s.x+(grain-.5)*.026;
  if(d<-.055)discard;
  float cover=smoothstep(0.,.006,d)*smoothstep(0.,.5,m+(grain-.5)*.3*step(m,.9));
  // the sand still standing throws a small shadow on what it has just uncovered
  float shadow=(1.-smoothstep(0.,.006,d))*smoothstep(-.055,0.,d)*.46*smoothstep(26.,0.,s.z);
  float h=height(s);
  vec2 g=vec2(height(at(px+vec2(3.,0.)))-h,height(at(px+vec2(0.,3.)))-h)/3.;
  float light=dot(normalize(vec3(-g,1.)),normalize(vec3(-.62,-.55,.95)));
  // the very same sand as the page, lit by the shape of the mound
  vec3 c=texture(sand,(anchor+px)/${TILE}.).rgb*(1.+(light-.753)*(light>.753?.9:.62));
  o=vec4(min(c,1.)*cover,cover+shadow*(1.-cover));
}`;

const GRAIN_VERT = `#version 300 es
precision highp float;${RELEASE}${TINT}
in vec4 seedling; uniform float time; uniform float gust; uniform float scale; uniform float shadow;
out vec3 tint; out float alpha; out float blur;
void main(){
  vec2 home=box.xy+seedling.xy*box.zw; float r1=seedling.z,r2=seedling.w;
  float rel=release(home); float age; float a;
  if(r2<.72){ age=(prog-rel)*3.1*(.7+r1*.7); a=gust; }               // lifted as the sand lets go
  else { age=fract(time*(.35+r1*.4)+r2*37.); a=.85*step(abs(rel-prog-.015),.035); } // always trickling off the edge
  a*=step(0.,age)*smoothstep(1.,.45,age);
  float reach=age*(.45+age*.9)*(150.+330.*r1);
  float curl=sin(age*7.+r1*40.+home.y*.02)*16.*age;
  // grains travel in hops: up, over, down, and each hop is lower than the last
  float z=abs(sin(age*(5.+7.*fract(r1*9.7))))*(14.+58.*fract(r1*3.1))*(1.-age*.55);
  vec2 px=home+vec2(wind*reach,curl-age*14.)+(shadow>.5?vec2(.62,.55)*z*.8+1.:vec2(0.,-z*.4));
  gl_Position=vec4(px.x/size.x*2.-1.,1.-px.y/size.y*2.,0.,1.);
  blur=clamp(z/40.,0.,1.);
  float k=fract(r1*5.3), s=(1.5+1.7*k*k)*(1.+z*.006)*(shadow>.5?1.25+blur*1.6:1.);
  gl_PointSize=a>0.?max(s*scale,1.5):0.;
  tint=pick(fract(r1*13.7))*(.9+.2*r2);
  alpha=a*(shadow>.5?.2*(1.-.6*blur):.96);
}`;

export async function createSand(canvas: Canvas, first: CoverState, picture: Promise<ImageBitmap | null>) {
  const gl = openGl(canvas);
  if (!gl) return null;
  const [sheet, pattern, grains] = [
    build(gl, QUAD_VERT, COVER_FRAG, ['p']),
    build(gl, QUAD_VERT, PATTERN_FRAG, ['p']),
    build(gl, GRAIN_VERT, GRAIN_FRAG, ['seedling']),
  ].map((program) => ({ program, at: uniforms(gl, program) }));
  if (!(await built(gl, [sheet.program, pattern.program, grains.program]))) return null;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  bindQuad(gl);
  const count = Math.round(Math.min(9000, first.box[2] * first.box[3] * 0.032));
  const cloud = gl.createVertexArray();
  gl.bindVertexArray(cloud);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: count * 4 }, Math.random), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const seed = Math.random() * 40;
  const texture = createTexture(gl);
  const target = gl.createFramebuffer();
  // plain sand colour until the picture arrives
  gl.activeTexture(gl.TEXTURE1);
  createTexture(gl, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([234, 184, 94, 255]));
  gl.activeTexture(gl.TEXTURE0);

  let state = first;
  let now = first.progress;
  let gust = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let sized = '';

  const use = ({ program, at: u }: typeof sheet) => {
    gl.useProgram(program);
    gl.uniform2f(u('size'), state.width, state.height);
    gl.uniform4f(u('box'), ...state.box);
    gl.uniform1f(u('wind'), state.wind);
    gl.uniform1f(u('prog'), now * 1.36 - 0.06);
    gl.uniform1f(u('seed'), seed);
    gl.uniform1f(u('scale'), state.scale);
    gl.uniform1f(u('time'), time);
    gl.uniform1f(u('gust'), gust);
    gl.uniform2f(u('anchor'), ...state.anchor);
    const { angle, scale, sunk } = pose(now, state.wind);
    gl.uniform3f(u('lie'), angle, scale, sunk);
    gl.uniform1i(u('sand'), 1);
  };
  const fill = () => {
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    canvas.width = Math.max(1, Math.round(state.width * state.scale));
    canvas.height = Math.max(1, Math.round(state.height * state.scale));
    const w = Math.max(1, Math.round(state.width / 2));
    const h = Math.max(1, Math.round(state.height / 2));
    // fine steps, where the graphics card allows it: coarse ones show up as contour lines in the sand
    if (gl.getExtension('EXT_color_buffer_float')) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    use(pattern);
    gl.uniform2f(pattern.at('texels'), w, h);
    fill();
    gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const draw = () => {
    const size = `${state.width}x${state.height}`;
    if (size !== sized) {
      sized = size;
      resize();
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (now > 0.999) return;
    use(sheet);
    fill();
    if (now < 0.001) return;
    use(grains);
    gl.bindVertexArray(cloud);
    for (const shadow of [1, 0]) {
      gl.uniform1f(grains.at('shadow'), shadow);
      gl.drawArrays(gl.POINTS, 0, count);
    }
  };
  const tick = (at: number) => {
    if (at - last < 14) {
      frame = requestAnimationFrame(tick); // 60 frames a second is enough
      return;
    }
    const dt = Math.min(at - last, 60) / 1000;
    last = at;
    time += dt;
    const before = now;
    now = follow(now, state.progress, dt);
    const speed = Math.min(1, (Math.abs(now - before) / Math.max(dt, 0.001)) * 5);
    gust += (speed - gust) * Math.min(1, dt * (speed > gust ? 12 : 2.2));
    draw();
    // fully buried or fully clear needs no more frames until something changes
    const resting = now === state.progress && (now <= 0 || now >= 1);
    frame = state.visible && !resting ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame || !state.visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  // Draw one unseen half-blown frame now, so the graphics card is ready before the first scroll.
  now = 0.5;
  gust = 1;
  draw();
  now = first.progress;
  gust = 0;
  draw();
  wake();
  picture.then((image) => {
    if (!image) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.activeTexture(gl.TEXTURE0);
    if (!frame) draw();
  });
  return (next: CoverState) => {
    const moved = next.anchor[0] !== state.anchor[0] || next.anchor[1] !== state.anchor[1];
    state = next;
    if (moved || `${state.width}x${state.height}` !== sized) draw();
    wake();
  };
}
