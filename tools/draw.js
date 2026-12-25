/* Runs inside Chrome, where chrome.mjs loads it. Draws the .glsl files of this folder. */

/** Draws in small tiles: one large, slow drawing would make the graphics card give up. */
function tiled(gl, width, height, size, after) {
  gl.enable(gl.SCISSOR_TEST);
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      gl.scissor(x, y, size, size);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      after();
    }
  }
}

/** Builds a drawing. `defines` are added at its top as constants. Returns a function that looks up its settings. */
function load(gl, source, width, height, defines = {}) {
  const constants = Object.entries(defines).map(([name, value]) => `#define ${name} ${value}\n`);
  const program = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}'],
    [gl.FRAGMENT_SHADER, source.replace('\n', () => `\n${constants.join('')}`)],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, width, height);
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform2f(at('res'), width, height);
  return at;
}

/** Draws once and returns a PNG as base64. */
function paint(source, width, height, settings = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  const at = load(gl, source, width, height);
  for (const [name, value] of Object.entries(settings)) gl.uniform1f(at(name), value);
  tiled(gl, width, height, 160, () => gl.finish());
  return canvas.toDataURL('image/png').split(',')[1];
}

/** Averages many noisy passes of a path tracer. Returns light and coverage as base64 of 32-bit floats, bottom row first. */
function trace(source, width, height, samples, { mode = 0, defines = {} } = {}) {
  const PER_PASS = 2;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl.getExtension('EXT_color_buffer_float')) throw Error('This graphics card cannot draw into float textures');
  const at = load(gl, source, width, height, { SPP: PER_PASS, ...defines });

  // each pass adds to the one before, going back and forth between two textures
  const sums = [0, 1].map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, null);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame };
  });
  gl.uniform1f(at('mode'), mode);

  const passes = Math.ceil(samples / PER_PASS);
  const wait = new Float32Array(4);
  for (let i = 0; i < passes; i++) {
    gl.uniform1f(at('seed'), i + 1 + ((i * 0.618) % 1));
    gl.bindTexture(gl.TEXTURE_2D, sums[i % 2].texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sums[1 - (i % 2)].frame);
    tiled(gl, width, height, 128, () => gl.flush());
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, wait); // lets the graphics card catch up
  }
  const out = new Float32Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, out);
  for (let i = 0; i < out.length; i++) out[i] /= passes * PER_PASS;
  const bytes = new Uint8Array(out.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(text);
}
