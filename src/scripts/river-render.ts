/** Draws the Nile: water flowing past sandy banks and islands. Runs in a worker, so it never holds up the page.
    Dry land is left see-through, which lets the page's own sand show. */
import { QUAD_VERT, bindQuad, build, built, openGl, uniforms, type Canvas } from './gl';

export interface RiverState {
  width: number;
  height: number;
  scale: number;
  /** Where the upper and lower banks sit on the left edge, and how much they climb towards the right. */
  banks: [number, number, number];
  /** Islands: x, y, width, height. */
  islands: [number, number, number, number][];
  /** Where a heading floats on the water, which stays calm and dark there: x, y, width, height. */
  calm: [number, number, number, number];
  /** The part of the river that is on screen, from top to bottom. */
  view: [number, number];
  moving: boolean;
}
export type Drop = [x: number, y: number, strength: number];

const ISLANDS = 3;
const DROPS = 8;
const FRAG = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D waves; uniform vec2 size; uniform float scale; uniform float time; uniform vec3 banks;
uniform vec4 land[${ISLANDS}]; uniform vec4 calm; uniform vec4 drops[${DROPS}];
vec4 W(vec2 p){return texture(waves,p);}
float line(float x,float s){return (W(vec2(x/2100.+s,.37+s)).r-.5)*150.+(W(vec2(x/560.+s*3.,.71)).r-.5)*44.;}
float box(vec2 p,vec4 b){vec2 q=abs(p-b.xy-b.zw*.5)-b.zw*.5+84.;return length(max(q,0.))+min(max(q.x,q.y),0.)-84.;}
// distance to the nearest land in CSS pixels, less than zero on land
float shore(vec2 p){
  float x=p.x/size.x;
  float d=min(p.y-banks.x+banks.z*x-line(p.x,.1),banks.y-banks.z*(1.-x)+line(p.x,.6)-p.y);
  for(int i=0;i<${ISLANDS};i++)if(land[i].z>0.)d=min(d,box(p,land[i])+(W(p/470.+float(i)*.37).r-.5)*46.);
  return d+(W(p/150.).a-.5)*13.;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y*scale-gl_FragCoord.y)/scale;
  float d=shore(p);
  float swell=W(p/700.+vec2(0.,time*.004)).r*13.;
  d+=4.5*sin(time*.75+swell)+2.*sin(time*1.6+swell*1.7);            // small waves run up the sand and back
  if(d<-52.){o=vec4(0.);return;}
  vec4 fine=W(p/61.+vec2(-time*.012,0.));
  if(d<0.){                                                          // wet sand, darkest at the edge
    float wet=smoothstep(-50.,-4.,d+(fine.a-.5)*16.);
    float a=.40*wet; o=vec4(vec3(.27,.17,.06)*a,a);
    float foam=smoothstep(-7.,-1.,d)*smoothstep(.35,.62,fine.r)*.55;
    o=o*(1.-foam)+vec4(vec3(.99,.95,.84)*foam,foam);return;}
  vec2 q=p*vec2(1.,1.85);                                            // ripples look flatter seen at an angle
  vec4 a=W(q/760.+vec2(-time*.016,time*.002)), b=W(q/330.+vec2(-time*.040,-time*.005)+.31), c=W(q/118.+vec2(-time*.086,time*.012)+.63);
  vec2 n=(a.gb-.5)*1.0+(b.gb-.5)*1.15+(c.gb-.5)*.75;
  for(int i=0;i<${DROPS};i++){                                       // rings where the mouse touched the water
    vec4 r=drops[i]; if(r.w<=0.)continue;
    vec2 v=(p-r.xy)*vec2(1.,1.5); float l=length(v)+.01, front=r.z*92.;
    float ring=sin((l-front)*.21)*exp(-pow((l-front)/17.,2.))*r.w*exp(-r.z*1.5);
    n+=v/l*ring*.75;}
  float quiet=1.-smoothstep(-20.,90.,box(p,calm));
  n*=1.-.45*quiet;
  float sunk=quiet*smoothstep(4.,34.,d);                              // it is deep there too, right up to the shore
  float deep=max(smoothstep(30.,330.,d+(a.r-.5)*150.),.7*sunk);
  vec3 col=mix(vec3(.205,.385,.262),vec3(.045,.196,.160),deep);
  col*=.86+.42*a.r;
  float lean=n.y*2.3+n.x*.7, tilt=.5+.5*lean/sqrt(1.+lean*lean);
  col=mix(col,vec3(.62,.66,.46),pow(tilt,4.)*.26);                  // the sky, reflected on the slopes facing it
  col*=1.-.26*pow(1.-tilt,2.4);
  float gl=max(dot(normalize(vec3(n*2.1,1.)),normalize(vec3(-.40,.46,.80))),0.);
  float patch_=smoothstep(.46,.70,W(p/1500.+vec2(-time*.003,.2)).a);
  col=mix(col,vec3(1.,.93,.72),min(pow(gl,52.)*(.16+.80*patch_)*(1.-.9*quiet),.92));                // the sun on the water
  float shallow=(1.-smoothstep(4.,120.,d))*(1.-.95*sunk);
  float net=pow(1.-min(abs(a.r-b.r)*2.6+abs(b.a-c.a)*.9,1.),5.);
  col=mix(col,vec3(.50,.47,.25),shallow*.62)+vec3(.95,.80,.46)*net*shallow*.20;
  float alpha=max(mix(.30,1.,smoothstep(0.,74.,d)),sunk);                      // the sand shows through where it is shallow
  float edge=smoothstep(8.,1.,abs(d-2.5))*smoothstep(.30,.60,fine.r+.12);
  float second=smoothstep(5.,0.,abs(d-25.-9.*sin(time*.6+swell*1.3)))*smoothstep(.50,.72,fine.r)*.6;
  float foam=clamp(edge*.85+second,0.,1.);
  col=mix(min(col,1.),vec3(.99,.95,.85),foam);alpha=max(alpha,foam*.95);
  o=vec4(col*alpha,alpha);
}`;

/** A picture of ripples that repeats without a seam. Red: height. Green and blue: slope. Alpha: finer ripples. */
function ripples(n: number) {
  const layer = (seed: number, periods: number[]) => {
    const sum = new Float32Array(n * n);
    periods.forEach((period, k) => {
      const grid = Float32Array.from({ length: period * period }, (_, i) => {
        const x = Math.sin((i + 1) * 127.1 + seed * 311.7 + k * 74.7) * 43758.5453;
        return x - Math.floor(x);
      });
      const at = (x: number, y: number) => grid[(y % period) * period + (x % period)];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x / n) * period, v = (y / n) * period, i = Math.floor(u), j = Math.floor(v);
        const f = u - i, g = v - j, s = f * f * f * (f * (f * 6 - 15) + 10), t = g * g * g * (g * (g * 6 - 15) + 10);
        sum[y * n + x] += ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t - 0.5) * 0.56 ** k;
      }
    });
    return sum;
  };
  const high = layer(1, [6, 12, 24, 48]), fine = layer(2, [10, 22, 46]);
  const out = new Uint8Array(n * n * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, at = (dx: number, dy: number) => high[((y + dy + n) % n) * n + ((x + dx + n) % n)];
    out.set([byte(high[i] * 0.95 + 0.5), byte((at(1, 0) - at(-1, 0)) * 3.4 + 0.5), byte((at(0, 1) - at(0, -1)) * 3.4 + 0.5), byte(fine[i] * 1.05 + 0.5)], i * 4);
  }
  return out;
}

export async function createRiver(canvas: Canvas, first: RiverState, ready: () => void) {
  const gl = openGl(canvas, { preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = build(gl, QUAD_VERT, FRAG, ['p']);
  if (!(await built(gl, [program]))) return null;
  gl.useProgram(program);
  bindQuad(gl);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, ripples(256));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.SCISSOR_TEST);
  const at = uniforms(gl, program);

  let state = first;
  let sized = '';
  let frame = 0;
  let last = 0;
  let time = 20;
  const drops = new Float32Array(DROPS * 4);
  let turn = 0;

  const draw = (from: number, to: number) => {
    const size = [state.width, state.height, state.scale].join();
    if (size !== sized) {
      sized = size;
      canvas.width = Math.round(state.width * state.scale);
      canvas.height = Math.round(state.height * state.scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (frame) [from, to] = [0, state.height];
    }
    const top = Math.max(0, from), bottom = Math.min(state.height, to);
    if (bottom <= top) return;
    gl.scissor(0, Math.floor((state.height - bottom) * state.scale), canvas.width, Math.ceil((bottom - top) * state.scale) + 1);
    gl.uniform2f(at('size'), state.width, canvas.height / state.scale);
    gl.uniform1f(at('scale'), state.scale);
    gl.uniform1f(at('time'), time);
    gl.uniform3f(at('banks'), ...state.banks);
    gl.uniform4fv(at('land'), Float32Array.from({ length: ISLANDS * 4 }, (_, i) => state.islands[i >> 2]?.[i % 4] ?? 0));
    gl.uniform4f(at('calm'), ...state.calm);
    gl.uniform4fv(at('drops'), drops);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = (now: number) => {
    frame = state.moving ? requestAnimationFrame(tick) : 0;
    if (now - last < 26) return; // water looks smooth at this pace, and it leaves the graphics card room
    const dt = Math.min(now - last, 80) / 1000;
    last = now;
    time += dt;
    for (let i = 0; i < DROPS; i++) {
      drops[i * 4 + 2] += dt;
      if (drops[i * 4 + 2] > 3) drops[i * 4 + 3] = 0;
    }
    draw(state.view[0] - 260, state.view[1] + 260);
  };
  // The first picture goes in strips, one per frame: all at once would hold up scrolling.
  for (let y = 0; y < state.height; y += 160) {
    draw(y, y + 160);
    await new Promise(requestAnimationFrame);
  }
  ready();
  if (state.moving) frame = requestAnimationFrame(tick);
  return {
    update(next: RiverState) {
      const look = ({ view, moving, ...rest }: RiverState) => JSON.stringify(rest);
      const redraw = look(next) !== look(state);
      state = next;
      if (redraw) draw(0, state.height);
      if (state.moving && !frame) frame = requestAnimationFrame(tick);
    },
    touch([x, y, strength]: Drop) {
      drops.set([x, y, 0, strength], turn * 4);
      turn = (turn + 1) % DROPS;
    },
  };
}
