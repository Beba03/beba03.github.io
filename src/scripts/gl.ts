/** What the sand, the wind and the river share for drawing with the graphics card. */

export type Canvas = HTMLCanvasElement | OffscreenCanvas;

/** One triangle that covers the whole canvas. Its corners come from `bindQuad`. */
export const QUAD_VERT = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

export const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`;

/* One look for every loose grain on the page: a tiny pebble lit from the upper left, with a soft shadow. */
export const TINT = `
const vec3 PAL[6]=vec3[6](vec3(.96,.80,.46),vec3(.89,.65,.29),vec3(.99,.90,.66),vec3(.78,.51,.20),vec3(.56,.35,.15),vec3(1.,.97,.88));
vec3 pick(float k){return PAL[k<.38?0:k<.70?1:k<.86?2:k<.95?3:k<.975?4:5];}`;

export const GRAIN_FRAG = `#version 300 es
precision highp float; in vec3 tint; in float alpha; in float blur; out vec4 o; uniform float shadow;
void main(){
  vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q);
  if(shadow>.5){float a=alpha*smoothstep(1.,mix(.35,0.,blur),d);o=vec4(vec3(.27,.15,.04)*a,a);return;}
  float a=alpha*smoothstep(1.,.62,d); if(a<=0.)discard;
  vec3 n=vec3(q,sqrt(max(1.-d,0.)));
  float l=max(dot(n,vec3(-.62,-.55,.56)),0.);
  vec3 c=tint*(.70+.44*l)+pow(l,22.)*.16;
  o=vec4(min(c,1.)*a,a);
}`;

export function openGl(canvas: Canvas, options?: WebGLContextAttributes) {
  return canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true, ...options }) as WebGL2RenderingContext | null;
}

/** Starts building a program on the graphics card. Finish with `built` before using it. */
export function build(gl: WebGL2RenderingContext, vert: string, frag: string, attributes: string[] = []) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  return program;
}

/** Waits for the programs without holding up the page: asking for the result too early would freeze it. */
export async function built(gl: WebGL2RenderingContext, programs: WebGLProgram[]) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (parallel) {
    while (!gl.isContextLost() && !programs.every((program) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
  }
  const failed = programs.find((program) => !gl.getProgramParameter(program, gl.LINK_STATUS));
  if (failed) console.warn('Sand could not be drawn', gl.getProgramInfoLog(failed));
  return !failed;
}

/** Finds the settings of a program by name, and remembers where they are. */
export function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const found = new Map<string, WebGLUniformLocation | null>();
  return (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
    return found.get(name) ?? null;
  };
}

/** Puts the corners of `QUAD_VERT` in attribute 0. */
export function bindQuad(gl: WebGL2RenderingContext) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}

/** Fetches a picture, ready for the graphics card. */
export const loadPicture = (url: string) =>
  fetch(url)
    .then((response) => response.blob())
    .then((blob) => createImageBitmap(blob))
    .catch(() => null);

/** An empty texture with soft edges between its pixels, left bound so it can be filled. */
export function createTexture(gl: WebGL2RenderingContext, wrap: number = gl.CLAMP_TO_EDGE) {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, wrap);
  return texture;
}
