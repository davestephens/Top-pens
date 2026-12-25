// HDR pipeline: multisampled scene, bloom, depth of field for cinematics, filmic grade.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({uniforms, vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false});

export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.down = pass({t: {value: null}, px: {value: new THREE.Vector2()}, cut: {value: 0}}, `uniform sampler2D t; uniform vec2 px; uniform float cut; vec3 s(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; return min(c, vec3(24.)); }
      void main(){ vec3 c = s(vec2(0)) * .25 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .125 + (s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2))) * .0625; if (cut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut * 2.4, l); } gl_FragColor = vec4(c, 1.); }`);
    this.up = pass({t: {value: null}, b: {value: null}, px: {value: new THREE.Vector2()}, k: {value: .8}}, `uniform sampler2D t, b; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.); for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) c += texture2D(t, vUv + vec2(i, j) * px).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(texture2D(b, vUv).rgb + c / 16. * k, 1.); }`);
    this.dof = pass({t: {value: null}, soft: {value: null}, d: {value: null}, near: {value: .1}, far: {value: 500}, focus: {value: 8}, amount: {value: 0}, px: {value: new THREE.Vector2()}, front: {value: 1}, taps: {value: 40}}, `uniform sampler2D t, soft, d; uniform float near, far, focus, amount, front, taps; uniform vec2 px;
      float z(vec2 u){ float v = texture2D(d, u).r; return near * far / (far - v * (far - near)); } float coc(float q){ return clamp(abs(q - focus) / q * amount * (q < focus ? front : 1.) - .06, 0., 1.); }
      void main(){ float z0 = z(vUv), c0 = coc(z0); if (front == 0. && c0 <= 0.) { gl_FragColor = texture2D(t, vUv); return; } vec3 a = mix(texture2D(t, vUv).rgb, texture2D(soft, vUv).rgb, smoothstep(.12, .4, c0)); float w = 1.; float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283; float r = 2.2; for (int i = 0; i < 40; i++) { if (float(i) >= taps) break; float an = float(i) * 2.39996 + turn; r = sqrt(float(i) + .5) * 2.3; vec2 u = vUv + vec2(cos(an), sin(an)) * r * px; float zi = z(u), ci = coc(zi); if (zi > z0) ci = min(ci, c0 * 1.4); float k = smoothstep(r - 1.8, r + 1.8, ci * 15.); a += min(texture2D(soft, u).rgb, vec3(4.)) * k; w += k; } gl_FragColor = vec4(a / w, 1.); }`);
    this.final = pass({t: {value: null}, b: {value: null}, time: {value: 0}, bloom: {value: .5}, exposure: {value: 1}, vig: {value: .2}, grain: {value: .022}, sat: {value: 1}, focusFx: {value: 0}, flash: {value: 0}, tint: {value: new THREE.Vector3(1, 1, 1)}}, `uniform sampler2D t, b; uniform float time, bloom, exposure, vig, grain, sat, focusFx, flash; uniform vec3 tint;
      vec3 film(vec3 x){ x = max(vec3(0.), x); const mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x = A * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(B * x, 0., 1.); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
      void main(){ vec2 q = vUv - .5; float r2 = dot(q, q); float ca = focusFx * .006 * r2 * 4.; vec3 c = vec3(texture2D(t, vUv + q * ca).r, texture2D(t, vUv).g, texture2D(t, vUv - q * ca).b); c += texture2D(b, vUv).rgb * bloom; c *= exposure * tint; c = film(c * 1.35);
        float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, sat * (1. - .30 * focusFx)); c *= 1. - (vig + .55 * focusFx) * smoothstep(.12, .62, r2 * 1.6); c = mix(c, vec3(1.), flash); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .16); c += (h(vUv * 917.) - .5) * grain; gl_FragColor = vec4(c, 1.); }`);
  }
  size(w, h, {samples = 4, bloom = true} = {}) {
    [this.main, this.soft, this.half, ...(this.mips || [])].forEach(t => t?.dispose()); const o = {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false};
    this.main = new THREE.WebGLRenderTarget(w, h, {...o, samples, depthBuffer: true}); this.main.depthTexture = new THREE.DepthTexture(w, h); this.soft = new THREE.WebGLRenderTarget(w, h, o); this.half = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.mips = [];
    if (bloom) for (let i = 0, a = w, b = h; i < 6 && b > 16; i++) { a = Math.max(4, a >> 1); b = Math.max(4, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, o)); } this.w = w; this.h = h;
  }
  #draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, {dof = 0, focus = 8, front = 1, time = 0} = {}) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); let src = this.main.texture;
    if (dof > .01) { const u = this.dof.uniforms; const p = this.down.uniforms; p.t.value = src; p.px.value.set(1 / this.w, 1 / this.h); p.cut.value = 0; this.#draw(this.down, this.half); u.t.value = src; u.soft.value = this.half.texture; u.d.value = this.main.depthTexture; u.near.value = camera.near; u.far.value = camera.far; u.focus.value = focus; u.amount.value = dof; u.front.value = front; u.taps.value = front ? 40 : 14; u.px.value.set(this.h / 900 / this.w, this.h / 900 / this.h); this.#draw(this.dof, this.soft); src = this.soft.texture; }
    const m = this.mips; if (m.length) {
      let t = src, w = this.w, h = this.h; m.forEach((x, i) => { const u = this.down.uniforms; u.t.value = t; u.px.value.set(1 / w, 1 / h); u.cut.value = i ? 0 : 1.0; this.#draw(this.down, x); t = x.texture; w = x.width; h = x.height; });
      // Upsample additively into the next mip; blending avoids a second chain of targets.
      this.up.blending = THREE.AdditiveBlending; this.up.transparent = true; for (let i = m.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = m[i].texture; u.b.value = this.black ||= new THREE.DataTexture(new Uint8Array(4), 1, 1); this.black.needsUpdate = true; u.px.value.set(1 / m[i].width, 1 / m[i].height); r.autoClear = false; this.#draw(this.up, m[i - 1]); } r.autoClear = true;
    }
    const f = this.final.uniforms; f.t.value = src; f.b.value = m[0]?.texture ?? (this.black ||= new THREE.DataTexture(new Uint8Array(4), 1, 1)); f.time.value = time % 10; this.#draw(this.final, null);
  }
}
