// The gallery on the Projects page: a white museum you can walk through.
//
// One tall hall under a coffered ceiling, and in it a field of square blocks,
// eleven by eleven, each of which can stand at any height. Low blocks are floors
// and terraces, tall ones are towers, flights of steps join the levels: a white
// concrete citadel of courts, wall-walks and stairs (after Bofill's Muralla Roja,
// with the weight of a brutalist interior: board-marked concrete, beams that
// slide out of the towers, patches of cubes pushed out of their sides).
//
// Each field has its own quarter at its own level, entered under a beam with its
// name, and the quarters make one loop: the entrance court (AI), up to the east
// terrace (physical interaction), up to the north-east (XR), along the wall-walk
// and down through the north court (architecture) to the theater's forecourt
// (films, and what was made out of interest), and back. The console stands on
// its own block in the middle.
//
// The console's filter (the keys over the stage, or the keys on the console)
// rebuilds the museum for one field: every block travels to a new height. The
// beams and cubes draw back into the towers, the citadel goes down into the floor
// (leaving a plain white floor), a
// terrace rises around the console, and one tower per work comes up around it,
// each a little taller than the last.
//
// Page:   the building as a model, roof off, slowly turning. A click walks in.
// Inside: drag to look, W A S D / arrows to walk, click a place or a work to go
//         there, the plan (bottom right) to jump. Esc leaves.
//
// Nothing here is needed to reach a project: without WebGL the stage stays the
// plain page head and the index does the work.
import * as THREE from "../vendor/three/three.module.min.js";
import { createSound } from "./gallery-sound.js";

const sound = createSound(); // every sound is made in gallery-sound.js; silent until the first click or key inside

const stage = document.querySelector("[data-gallery]");
if (stage) init().catch((e) => console.warn("gallery:", e));

async function init() {
  const cards = [...document.querySelectorAll("[data-index] .card")];
  if (!cards.length) return;

  // ------------------------------------------------------------------ renderer
  const canvas = document.createElement("canvas");
  canvas.className = "gx-canvas";
  canvas.tabIndex = -1;
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    // antialias only on touch devices: everywhere else the scene is drawn to a multisampled texture
    // of its own (see ao) and the window only receives one flat picture, so a multisampled window
    // buffer on top of that was memory (some 130 MB on a 2560 by 1600 screen) for nothing
    renderer = new THREE.WebGLRenderer({ canvas, antialias: matchMedia("(pointer: coarse)").matches, powerPreference: "high-performance" });
  } catch (e) {
    return; // no WebGL: the index below is the page
  }
  stage.prepend(canvas);
  stage.classList.add("is-live");

  const coarse = matchMedia("(pointer: coarse)").matches;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SANS = '"Geist Variable", "Helvetica Neue", Arial, sans-serif';
  const MONO = '"Geist Mono Variable", ui-monospace, Menlo, monospace';
  const BG = 0xf5f5f5;
  const ACCENT = "#ff5722";
  const EYE = 1.62;
  const M = 4.6, N = 11, MID = (N - 1) / 2, HALF = (M * N) / 2; // the field of blocks: 11 by 11, each 4.6 m across
  const U = 1.8; // one level: ten steps
  const CEIL = 19.8; // the hall's ceiling: eleven levels up
  const WELL = 9; // how far down the well over the console comes
  const PIC = { w: 3, h: 2, y: 1.95 }; // a hung work
  const CON = { x: 0, y: 2 * U, z: 0 }; // the console, on its own block in the middle
  const DAIS = { n: 5, rise: 0.18, run: 0.22 }; // the steps it stands on: a low pyramid over the whole block
  const BOUNDS = { x0: -HALF + 0.5, x1: HALF - 0.5, z0: -HALF + 0.5, z1: HALF - 0.5 };
  const MAP = { x0: -27, x1: 27, z0: -27, z1: 27 };
  const TH = { x0: -24.3, x1: -12.3, z0: -24.6, z1: -11.6, h: 4.8, t: 0.3, door: 3.6 }; // the theater, in the north-west corner
  const THX = (TH.x0 + TH.x1) / 2;
  const SCREEN = { w: 6.4, h: 3.6, y: 2.3, z: TH.z0 + TH.t / 2 + 0.02 };

  // Which graphics chip the browser gave the page. A laptop with two often gives it the weak one
  // (Intel's, built into the processor), whatever powerPreference asks: there everything is lighter.
  const gpu = (() => {
    try {
      const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch (e) {
      return "";
    }
  })();
  const weak = /intel|uhd|iris|swiftshader|llvmpipe|microsoft basic/i.test(gpu) && !/arc/i.test(gpu);
  // Every pixel is drawn several times over (shadows, occlusion, lit air), so there is a limit to how
  // many are drawn at all: a ratio of 1.5 at most, and no more than PIXELS in all (set in resize()).
  // Without the second limit a full 2560 by 1600 screen meant 4.1 million pixels, each sampled four times.
  const PIXELS = weak ? 2e6 : 4.2e6; // 4.2 million: a full 2560 by 1600 screen at its own sharpness on a strong chip; only larger screens are held back
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 60, 200);
  // near 0.3, not 0.1: three times the depth precision, which a phone's coarser depth buffer needs
  // to keep a picture apart from the wall behind it at a distance (one cannot get nearer than 0.4 to a wall)
  const camera = new THREE.PerspectiveCamera(30, 1.6, 0.3, 500);
  camera.rotation.order = "YXZ";

  // the ground sends back less light than the sky: floors are white, the sides of the blocks a shade of grey
  // Two lights, and two ways of using them. Seen as a model in the page (LIGHT.out) the hall is
  // evenly lit, white on the page's white. Inside (LIGHT.in) the ceiling is closed but for a few
  // skylights: little light from the sky, a strong sun that comes down through the skylights only,
  // so most of the hall is in shade and the sun falls in patches. frame() moves between the two.
  const LIGHT = {
    out: { sky: 2.2, ground: new THREE.Color(0xe2e2e2), sun: 0.85, haze: new THREE.Color(BG) },
    in: { sky: 1.8, ground: new THREE.Color(0xb6b6b6), sun: 3.6, haze: new THREE.Color(0xdcdedf) },
  };
  const sky = new THREE.HemisphereLight(0xffffff, 0xe2e2e2, 2.2);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  const SUN = new THREE.Vector3(-8, 30, -15).normalize(); // towards the sun: it stands in the north-west, so from the way in one looks into the light
  sun.position.copy(SUN).multiplyScalar(60);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  const mapSize = coarse || weak ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 140 });
  // Hardly any bias: the first values (-0.0005 of a 139 m depth range is 7 cm, and 3 cm along the
  // normal) left a strip of light between a block and its shadow. Shadows are drawn from the blocks'
  // far sides, which is what keeps lit faces free of stripes, not the bias.
  sun.shadow.bias = -0.00003;
  sun.shadow.normalBias = 0.012;
  scene.add(sun, sun.target);
  // The lights stand still, so the shadows only change when something in the building moves: they
  // are drawn again for a few frames after that (stale(), from wherever a thing moves), not every frame.
  renderer.shadowMap.autoUpdate = false;
  let staleShadows = 3, awake = performance.now();
  // wake(): something is happening (a key, the pointer, a block moving): frames at full pace for a while. See frame().
  const wake = () => (awake = performance.now());
  const stale = () => {
    staleShadows = 2;
    wake();
  };

  // Ambient occlusion: corners, the foot of a wall, the underside of a beam are a little darker,
  // as where less of the sky's light can reach. Done on the picture, from its depths: the scene is
  // drawn to a texture, a second pass measures at each point how much of the half-space in front of
  // the surface is blocked nearby, and a third multiplies the picture by that (blurred) and shows it.
  // Not on phones (three passes), nor where the browser cannot draw to a float texture.
  const ao = (() => {
    if (coarse || !renderer.capabilities.isWebGL2 || !renderer.extensions.has("EXT_color_buffer_float")) return null;
    const picture = new THREE.WebGLRenderTarget(4, 4, { samples: weak ? 2 : 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) });
    const shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
    const haze = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); // the lit air (see scatter, below)
    const hazeGain = { value: 0 };
    const depthAt = `
        float viewZ(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).x; return (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * d - uNearFar.y); }`;
    const measure = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: picture.depthTexture }, uProj: { value: camera.projectionMatrix }, uCam: { value: camera.matrixWorld }, uCeil: { value: 19.74 }, uNearFar: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() } },
      vertexShader,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDepth; uniform mat4 uProj; uniform mat4 uCam; uniform float uCeil; uniform vec2 uNearFar; uniform vec2 uTexel;
        varying vec2 vUv;
        ${depthAt}
        vec3 viewPos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * -z / vec2(uProj[0][0], uProj[1][1]), z); }
        void main() {
          float z = viewZ(vUv);
          if (z < -150.0) { gl_FragColor = vec4(1.0); return; }
          vec3 p = viewPos(vUv, z);
          // the skylights are the light itself: nothing darkens them
          if ((uCam * vec4(p, 1.0)).y > uCeil) { gl_FragColor = vec4(1.0); return; }
          // the surface's direction, from whichever neighbours lie on the same surface
          vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
          float zl = viewZ(vUv - dx), zr = viewZ(vUv + dx), zb = viewZ(vUv - dy), zt = viewZ(vUv + dy);
          vec3 ddx = abs(zl - z) < abs(zr - z) ? p - viewPos(vUv - dx, zl) : viewPos(vUv + dx, zr) - p;
          vec3 ddy = abs(zb - z) < abs(zt - z) ? p - viewPos(vUv - dy, zb) : viewPos(vUv + dy, zt) - p;
          vec3 n = normalize(cross(ddx, ddy));
          vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 b = cross(n, t);
          // four turns of the sample pattern, one per pixel of a 2 by 2 tile: the 2 by 2 blur that follows
          // averages them all (sixteen turns and a 4 by 4 blur cost three times as much for little more)
          vec2 tile = mod(floor(gl_FragCoord.xy), 2.0);
          float noise = (tile.x * 2.0 + tile.y + 0.5) / 4.0;
          const int N = 10;
          float radius = 1.1, blocked = 0.0;
          for (int i = 0; i < N; i++) {
            float fi = float(i), a = (noise + fi * 0.618034) * 6.2831853, r = sqrt((fi + 0.5) / float(N));
            vec3 dir = t * cos(a) * r + b * sin(a) * r + n * sqrt(1.0 - r * r);
            vec3 sp = p + dir * radius * mix(0.2, 1.0, fract(noise * 7.0 + fi * 0.37));
            vec4 c = uProj * vec4(sp, 1.0);
            float sz = viewZ(c.xy / c.w * 0.5 + 0.5);
            blocked += step(sp.z + 0.05, sz) * smoothstep(0.0, 1.0, radius / max(0.0001, abs(p.z - sz)));
          }
          float open = 1.0 - blocked / float(N);
          gl_FragColor = vec4(vec3(mix(open, 1.0, smoothstep(55.0, 140.0, -z))), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    const show = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: picture.texture }, tShade: { value: shade.texture }, tHaze: { value: haze.texture }, tDepth: { value: picture.depthTexture }, uNearFar: measure.uniforms.uNearFar, uTexel: { value: new THREE.Vector2() }, uHazeTexel: { value: new THREE.Vector2() }, uHaze: { value: 0 }, uExposure: { value: 1 }, uStrength: { value: 0.7 } },
      vertexShader,
      fragmentShader: `
        uniform sampler2D tColor; uniform sampler2D tShade; uniform sampler2D tHaze; uniform sampler2D tDepth; uniform vec2 uNearFar; uniform vec2 uTexel; uniform vec2 uHazeTexel; uniform float uHaze; uniform float uExposure; uniform float uStrength;
        varying vec2 vUv;
        ${depthAt}
        void main() {
          // a small blur, but only over neighbours at about this pixel's depth: the shade of one
          // surface does not run onto another in front of or behind it (it did, as a dark rim)
          float zc = viewZ(vUv), a = 0.0, n = 0.0, lit = 0.0;
          // the lit air: four taps a texel apart, each the mean of four texels, so its 4 by 4 pattern is averaged
          for (int x = -1; x < 1; x++) for (int y = -1; y < 1; y++) lit += textureLod(tHaze, vUv + (vec2(float(x), float(y)) * 2.0 + 1.0) * uHazeTexel, 0.0).r;
          // the shade: 3 by 3 with the middle weighted (1 2 1), which gives each of the pattern's four turns the same share
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
            vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
            float w = step(abs(viewZ(uv) - zc), 0.05 - 0.03 * zc) * float((2 - abs(x)) * (2 - abs(y)));
            a += w * textureLod(tShade, uv, 0.0).r;
            n += w;
          }
          a = n > 0.0 ? a / n : 1.0;
          // occlusion is the shade of what the sky's light cannot reach: where the sun or a lit
          // surface makes the picture bright, there is little of it to take away
          vec3 c = texture2D(tColor, vUv).rgb;
          float k = uStrength * (1.0 - smoothstep(0.75, 1.0, max(c.r, max(c.g, c.b))));
          gl_FragColor = vec4((c * mix(1.0, a * a, k) + vec3(lit / 4.0 * uHaze)) * uExposure, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    // Lit air (the Tyndall effect), from the sun's own shadow map: along the line of sight to each
    // pixel, twelve points are asked whether the sun reaches them, and the pixel is brightened by how
    // many metres of lit air lie on the way. So shafts and shadows are one thing: light shows in the
    // air exactly where it falls on the floor, between the beams, beside a tower, not under the well.
    // (Before this the lit air was a few translucent sheets, whose edges matched nothing.)
    const scatter = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: picture.depthTexture }, tShadow: { value: null }, uProj: { value: camera.projectionMatrix }, uCam: { value: camera.matrixWorld }, uShadowMatrix: { value: sun.shadow.matrix }, uNearFar: measure.uniforms.uNearFar, uCamPos: { value: new THREE.Vector3() }, uCeil: { value: 19.74 }, uWell: { value: new THREE.Vector4(CON.x, CON.z, M / 2 - 0.3, WELL) }, uWellGain: { value: 12 } },
      vertexShader,
      fragmentShader: `
        precision highp float;
        #include <packing>
        uniform sampler2D tDepth; uniform sampler2D tShadow; uniform mat4 uProj; uniform mat4 uCam; uniform mat4 uShadowMatrix; uniform vec2 uNearFar; uniform vec3 uCamPos; uniform float uCeil; uniform vec4 uWell; uniform float uWellGain;
        varying vec2 vUv;
        ${depthAt}
        vec3 viewPos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * -z / vec2(uProj[0][0], uProj[1][1]), z); }
        void main() {
          float z = max(viewZ(vUv), -90.0);
          vec3 ray = (uCam * vec4(viewPos(vUv, z), 1.0)).xyz - uCamPos;
          vec2 tile = mod(floor(gl_FragCoord.xy), 4.0);
          float jitter = (tile.x * 4.0 + tile.y + 0.5) / 16.0, lit = 0.0;
          const int N = 12;
          for (int i = 0; i < N; i++) {
            vec3 p = uCamPos + ray * ((float(i) + jitter) / float(N));
            vec4 sc = uShadowMatrix * vec4(p, 1.0);
            vec3 c = sc.xyz / sc.w;
            if (p.y < uCeil && c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0) lit += step(c.z - 0.002, unpackRGBAToDepth(textureLod(tShadow, c.xy, 0.0)));
            // And the light that comes down the well over the console, which is meant to be seen: the
            // column inside its walls, and under it, opening a little as it falls, soft at its edge,
            // and several times as bright in the air as the sun's (uWellGain).
            float reach = uWell.z + max(0.0, uWell.w - p.y) * 0.12;
            if (p.y < uCeil) lit += uWellGain * (1.0 - smoothstep(reach - 0.4, reach + 0.05, max(abs(p.x - uWell.x), abs(p.z - uWell.y))));
          }
          gl_FragColor = vec4(vec3(1.0 - exp(-lit / float(N) * length(ray) * 0.02)), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), measure);
    quad.frustumCulled = false;
    const size = new THREE.Vector2();
    return {
      // The shade is measured at the picture's own size (at half of it, it was coarse and crawled as
      // one moved). On a machine that cannot keep up with that, frame() calls coarser(): half size.
      scale: weak ? 0.5 : 1,
      hazeGain,
      wellGain: scatter.uniforms.uWellGain, // how bright the well's light is in the air
      exposure: show.uniforms.uExposure, // the whole picture, a little darker when the eye has got used to the light
      coarser() {
        this.scale = 0.5;
        this.resize();
      },
      resize() {
        renderer.getDrawingBufferSize(size);
        const w = Math.max(2, size.x), h = Math.max(2, size.y), sw = Math.max(1, Math.round(w * this.scale)), sh = Math.max(1, Math.round(h * this.scale));
        picture.setSize(w, h);
        shade.setSize(sw, sh);
        measure.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        show.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2)); // the lit air at half size: it is soft anyway
        haze.setSize(hw, hh);
        show.uniforms.uHazeTexel.value.set(1 / hw, 1 / hh);
      },
      render() {
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        measure.uniforms.uNearFar.value.set(camera.near, camera.far);
        quad.material = measure;
        renderer.setRenderTarget(shade);
        renderer.render(quad, lens);
        const air = hazeGain.value > 0.002 && sun.shadow.map;
        if (air) {
          scatter.uniforms.tShadow.value = sun.shadow.map.texture;
          scatter.uniforms.uCamPos.value.copy(camera.position);
          quad.material = scatter;
          renderer.setRenderTarget(haze);
          renderer.render(quad, lens);
        }
        show.uniforms.uHaze.value = air ? hazeGain.value : 0;
        quad.material = show;
        renderer.setRenderTarget(null);
        renderer.render(quad, lens);
      },
    };
  })();

  if (document.fonts && document.fonts.load) {
    await Promise.race([
      Promise.all([
        document.fonts.load('600 60px "Geist Variable"'),
        document.fonts.load('400 20px "Geist Variable"'),
        document.fonts.load('400 20px "Geist Mono Variable"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => {});
  }

  // ------------------------------------------------------------------ drawing helpers
  function canvasTexture(c) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ANISO;
    return t;
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function spaced(ctx, px) {
    if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px";
  }

  const overlay = { transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

  // A line of type as a plane. em: the font size in metres.
  function type(text, o) {
    const px = o.px || 120, font = (o.weight || 600) + " " + px + "px " + (o.mono ? MONO : SANS);
    const probe = makeCanvas(4, 4).getContext("2d");
    probe.font = font;
    spaced(probe, (o.tracking || 0) * px);
    const w = Math.ceil(probe.measureText(text).width) + 8, h = Math.ceil(px * 1.24);
    const c = makeCanvas(w, h), ctx = c.getContext("2d");
    ctx.font = font;
    spaced(ctx, (o.tracking || 0) * px);
    ctx.fillStyle = o.color || "#000";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, 4, px * 0.94);
    const s = o.em / px;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w * s, h * s),
      new THREE.MeshBasicMaterial({ map: canvasTexture(c), ...overlay })
    );
    mesh.userData.w = w * s;
    return mesh;
  }

  // Type on a wall, centred on (x, y, z) and facing the way the wall does.
  function wallType(text, x, y, z, rot, o, part) {
    const m = type(text, o);
    m.rotation.y = rot;
    m.position.set(x, y, z);
    (part ? part.g : scene).add(m);
    return m;
  }

  // ------------------------------------------------------------------ the works
  const works = cards.map((li, i) => {
    const a = li.querySelector("a"), media = li.querySelector("img, video");
    const text = (s) => (li.querySelector(s) || {}).textContent || "";
    return {
      i,
      n: text(".card-n").trim(),
      title: text(".card-title").trim(),
      topics: text(".card-topics").trim(),
      year: text(".card-year").trim(),
      href: a.getAttribute("href"),
      cover: media ? media.getAttribute("src") : "",
      video: !!media && media.tagName === "VIDEO",
      fields: (li.dataset.fields || "").split(" ").filter(Boolean),
      film: li.dataset.film || "",
      live: li.hasAttribute("data-live"),
      hobby: [...document.querySelectorAll("[data-index] .px-group")].indexOf(li.closest(".px-group")) > 0,
      slot: null, // where it hangs now
      tex: null,
      cap: null,
    };
  });
  const films = works.filter((w) => w.film);
  const hung = works.filter((w) => !w.film);

  const loader = new THREE.TextureLoader();
  const videos = [];
  const slots = [];
  // a work's image arrived: put it on whichever panel shows that work
  function arrived(w, t) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ANISO;
    w.tex = t;
    for (const s of slots) if (s.work === w) show(s, w);
  }
  for (const w of works) {
    if (!w.cover) continue;
    if (w.video) {
      const v = document.createElement("video");
      Object.assign(v, { src: w.cover, muted: true, loop: true, playsInline: true, preload: "auto" });
      v.setAttribute("playsinline", "");
      v.addEventListener("loadeddata", () => arrived(w, new THREE.VideoTexture(v)), { once: true });
      videos.push(v);
    } else {
      loader.load(w.cover, (t) => {
        arrived(w, t);
        w.image = t.image;
        if (w.film) paintScreen(w);
      });
    }
  }

  // Caption under the image: number, title, year; topics; a live dot for playable works.
  function caption(w) {
    const ink = "#000", dim = "rgba(0,0,0,0.5)";
    const c = makeCanvas(1200, 210), ctx = c.getContext("2d");
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = dim;
    ctx.font = "400 23px " + MONO;
    ctx.fillText(w.n, 0, 76);
    ctx.textAlign = "right";
    ctx.fillText(w.year, 1200, 76);
    ctx.textAlign = "left";
    ctx.fillStyle = ink;
    let px = 62;
    do {
      ctx.font = "600 " + px + "px " + SANS;
      spaced(ctx, -0.045 * px);
      px -= 2;
    } while (ctx.measureText(w.title).width > 940 && px > 30);
    ctx.fillText(w.title, 62, 78);
    ctx.fillStyle = dim;
    ctx.font = "400 19px " + SANS;
    spaced(ctx, 1.4);
    ctx.fillText(w.topics.toUpperCase(), 62, 128);
    const tag = w.film ? "FILM · IN THE THEATER" : w.live ? "LIVE · PLAYABLE" : "";
    if (tag) {
      ctx.textAlign = "right";
      ctx.fillText(tag, 1200, 128);
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(1200 - tw - 16, 121, 6, 0, 7);
      ctx.fill();
    }
    return canvasTexture(c);
  }
  works.forEach((w) => (w.cap = caption(w)));

  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const wallWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  // Concrete as it leaves the formwork, in white: one panel (2.3 m by one level), its board marks,
  // the joint along its top and side, four tie holes.
  const formCanvas = makeCanvas(512, 400);
  {
    const ctx = formCanvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 512, 400);
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    for (let k = 1; k < 5; k++) ctx.fillRect(0, k * 80, 512, 2);
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.fillRect(0, 0, 512, 3);
    ctx.fillRect(0, 0, 3, 400);
    ctx.fillStyle = "rgba(0,0,0,0.13)";
    for (const [x, y] of [[128, 110], [384, 110], [128, 300], [384, 300]]) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 7);
      ctx.fill();
    }
  }
  const formwork = (across, up) => {
    const t = canvasTexture(formCanvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(across, up);
    return new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: 0.95, metalness: 0 });
  };
  const pickables = [];

  // ------------------------------------------------------------------ the building
  // The theater (and the ceiling) are parts that sink into the floor and rise again.
  const parts = [];
  function part(h = CEIL) {
    const p = { g: new THREE.Group(), h, up: 1, want: 1, boxes: [], ceil: [], anim: null };
    scene.add(p.g);
    parts.push(p);
    return p;
  }

  // one square of floor: white, with a hairline along two edges, so the blocks' grid is drawn
  const tileCanvas = makeCanvas(256, 256);
  {
    const ctx = tileCanvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(0,0,0,0.085)";
    ctx.fillRect(0, 0, 256, 2);
    ctx.fillRect(0, 0, 2, 256);
  }
  const tile = canvasTexture(tileCanvas);
  {
    const grid = canvasTexture(tileCanvas);
    grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
    grid.repeat.set(400 / M, 400 / M);
    const off = 1 - (((200 - HALF) / M) % 1);
    grid.offset.set(off, off);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: grid, roughness: 1, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    floor.userData.floor = true;
    scene.add(floor);
    pickables.push(floor);
  }

  // the ceiling: a lit grid, drawn only from below so the model is open from above
  function ceiling(p, x0, x1, z0, z1, y) {
    // It is the sky seen through the coffers, not a surface: it writes no depth, so the occlusion
    // pass does not take it for a lid over the beams (it darkened the tops of their sides).
    const t = canvasTexture(tileCanvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((x1 - x0) / M, (z1 - z0) / M);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true, depthWrite: false }));
    m.rotation.x = Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    scene.add(m);
    p.ceil.push(m);
  }

  // obstacles: boxes in plan the visitor cannot walk through, kept by the part they belong to
  let building = null; // the part that wall() adds to
  function wall(x, z, hw, hd) {
    building.boxes.push({ x, z, hw, hd, rot: 0 });
  }

  // the sides a block has: north, east, south, west
  const DIRS = [
    { x: 0, z: -1, rot: Math.PI },
    { x: 1, z: 0, rot: Math.PI / 2 },
    { x: 0, z: 1, rot: 0 },
    { x: -1, z: 0, rot: -Math.PI / 2 },
  ];

  // what never moves: the hall (its walls are drawn only from inside, so the model stays open), its ceiling, the console
  const fixed = part();
  ceiling(fixed, -HALF, HALF, -HALF, HALF, CEIL);
  const hallWall = formwork(N * 2, CEIL / U), blockSide = formwork(2, CEIL / U);
  hallWall.shadowSide = THREE.DoubleSide;

  // Many boxes as one mesh's geometry. Each: [centre x, y, z, size x, y, z].
  function boxes(list) {
    const pos = [], nor = [];
    for (const [cx, cy, cz, sx, sy, sz] of list)
      for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const a = n[0] ? [0, 1, 0] : [1, 0, 0], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
        const q = (u, v) => [cx + ((n[0] + a[0] * u + b[0] * v) * sx) / 2, cy + ((n[1] + a[1] * u + b[1] * v) * sy) / 2, cz + ((n[2] + a[2] * u + b[2] * v) * sz) / 2];
        pos.push(...q(-1, -1), ...q(1, -1), ...q(1, 1), ...q(-1, -1), ...q(1, 1), ...q(-1, 1));
        for (let k = 0; k < 6; k++) nor.push(...n);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return geo;
  }

  // The relief on walls and towers is a massing, in the manner of the walls in Control: not a
  // pattern, and not scattered either. Large blocks hang from the top of the field; from each a run
  // of further blocks steps away, down and to one side, each lower, narrower and shallower than
  // the last and overlapping it, ending in a few small steps; thin slabs cross the runs and open
  // frames stand beside them. Everything is on one module, so edges meet and line up (the care for
  // the joint is what is kept from Scarpa). No two fields are alike; all follow these rules.
  // The field: across u0..u1, up y0..y1, module g. o: { runs, w, h, steps: [least, most] in modules,
  // out: [least, most] depth of a run's first block, slabs, frames, lean: -1 or 1 if every run
  // should step that way }. A bar: { u: where across, y0, y1, w: width, out: depth }.
  const G = M / 10;
  function massing(seed, u0, u1, y0, y1, g, o) {
    const bars = [], r = (a, b) => rnd(seed, a, b), span = u1 - u0;
    const pick = ([a, b], n, k) => a + Math.floor(r(n, k) * (b - a + 1));
    const put = (x0, x1, yb, yt, out) => {
      x0 = Math.max(u0, u0 + Math.round((x0 - u0) / g) * g);
      x1 = Math.min(u1, u0 + Math.round((x1 - u0) / g) * g);
      yb = Math.max(y0, y1 - Math.round((y1 - yb) / (g / 2)) * (g / 2));
      yt = Math.min(y1, y1 - Math.round((y1 - yt) / (g / 2)) * (g / 2));
      if (x1 - x0 > g * 0.9 && yt - yb > g * 0.4 && out > 0.1) bars.push({ u: (x0 + x1) / 2, y0: yb, y1: yt, w: x1 - x0, out });
    };
    for (let c = 0; c < o.runs; c++) {
      const from = o.lean ? -o.lean : c % 2 ? 1 : -1, dir = -from; // the end it starts at, the way it steps
      let w = g * pick(o.w, c, 1), h = g * pick(o.h, c, 2), out = o.out[0] + r(c, 3) * (o.out[1] - o.out[0]);
      let x = from < 0 ? u0 + r(c, 4) * span * 0.3 + (c >> 1) * 2 * g : u1 - r(c, 4) * span * 0.3 - (c >> 1) * 2 * g - w;
      let top = y1 - (c > 1 ? g * pick([1, 4], c, 5) : 0);
      const n = pick(o.steps, c, 6), dx = g * pick([1, 3], c, 7), dy = g * pick([1, 2], c, 8);
      for (let k = 0; k < n; k++) {
        put(x, x + w, top - h, top, out);
        const less = g * pick([1, 2], c, 10 + k), right = x + w;
        w = Math.max(2 * g, w - less);
        x = dir > 0 ? x + dx : right - dx - w;
        top -= dy;
        if (r(c, 30 + k) < 0.4) h = Math.max(g, h - g);
        out *= 0.72;
      }
      for (let k = 0; k < 3; k++) put(dir > 0 ? x + k * g : x, dir > 0 ? x + w : x + w - k * g, top - (k + 1) * g * 0.5, top - k * g * 0.5, out * (1 - k * 0.28));
    }
    for (let k = 0; k < (o.slabs || 0); k++) {
      const len = span * (0.3 + r(50 + k, 1) * 0.4), x = u0 + r(50 + k, 2) * (span - len), y = y1 - g * pick([2, 7], 50 + k, 3);
      put(x, x + len, y - g / 2, y, 0.3 + r(50 + k, 4) * (o.out[0] * 0.6));
    }
    for (let k = 0; k < (o.frames || 0); k++) {
      const w = g * pick([4, 7], 70 + k, 1), h = g * pick([3, 5], 70 + k, 2), x = u0 + r(70 + k, 3) * (span - w), y = y1 - g * pick([1, 5], 70 + k, 4), out = o.out[0] * (0.5 + r(70 + k, 5) * 0.4);
      put(x, x + w, y - g / 2, y, out);
      put(x, x + w, y - h, y - h + g / 2, out);
      put(x, x + g, y - h, y, out);
      put(x + w - g, x + w, y - h, y, out);
    }
    return bars;
  }

  // a number between 0 and 1 that is always the same for the same three whole numbers
  const rnd = (a, b, c) => {
    let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // the ceiling's coffers: a beam over every line of the grid. Shown only from below (see frame()).
  const coffers = new THREE.Group();
  {
    // one mesh: the beams across whole, the beams along in pieces between them, so nowhere do two
    // beams occupy the same place (where they crossed, their undersides were one surface twice)
    const list = [];
    for (let k = 0; k <= N; k++) {
      const at = -HALF + k * M;
      list.push([0, CEIL - 0.85, at, M * N, 1.7, 0.6]);
      for (let j = 0; j < N; j++) list.push([at, CEIL - 0.85, -HALF + (j + 0.5) * M, 0.6, 1.7, M - 0.6]);
    }
    const beams = new THREE.Mesh(boxes(list), wallWhite);
    beams.castShadow = beams.receiveShadow = true; // they shade the hall, and each other
    coffers.add(beams);
  }
  // Every coffer is a skylight ([column, row] of the grid). The beams between them throw a grid of
  // shadow, and the sun comes down between the beams: its patch lands about one block east and
  // two south of its coffer. (The console's own coffer has the well under it, and no slanting shaft.)
  scene.add(coffers);

  // The air under the skylights is lit. Not a shaft for every coffer (that was 120 of them drawn over
  // one another, costly and sharper than wanted) but a few broad sheets, each crossing the hall under
  // one row of coffers in the sun's direction, in two layers, a wide faint one and a narrow one
  // inside it, so its edges are soft; with slow drifting haze. (Falling dust specks were tried and
  // read as cheap snow: none.) The shadows on the floor and walls stay exact: those are the sun's.
  const shafts = new THREE.Group();
  const shaftGeo = new THREE.BufferGeometry();
  {
    const pos = [], nor = [];
    for (const [ax, az, bx, bz, nx, nz] of [[-0.5, 0.5, 0.5, 0.5, 0, 1], [0.5, 0.5, 0.5, -0.5, 1, 0], [0.5, -0.5, -0.5, -0.5, 0, -1], [-0.5, -0.5, -0.5, 0.5, -1, 0]]) {
      pos.push(ax, 0, az, bx, 0, bz, bx, 1, bz, ax, 0, az, bx, 1, bz, ax, 1, az);
      for (let k = 0; k < 6; k++) nor.push(nx, 0, nz);
    }
    shaftGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    shaftGeo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  }
  const DOWN = SUN.clone().multiplyScalar(-1 / SUN.y); // the way the light travels, per metre it comes down
  const shaftTime = { value: 0 }, shaftGain = { value: 0 };
  const shaftDark = { value: new THREE.Vector3(TH.x1, TH.h, TH.z1) }; // with uDarkMin, the theater: a box the lit air does not enter
  const shaftTop = CEIL - 1.7;
  {
    const at = [], size = [], gain = [];
    for (const j of [1, 4, 7, 10])
      for (const [deep, g] of [[1.5 * M, 0.5], [0.7 * M, 1]]) {
        at.push(0, shaftTop, (j - MID) * M + DOWN.z * 1.5);
        size.push(M * N - 1.2, deep);
        gain.push(g);
      }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", shaftGeo.getAttribute("position"));
    geo.setAttribute("normal", shaftGeo.getAttribute("normal"));
    geo.setAttribute("iAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    geo.setAttribute("iSize", new THREE.InstancedBufferAttribute(new Float32Array(size), 2));
    geo.setAttribute("iGain", new THREE.InstancedBufferAttribute(new Float32Array(gain), 1));
    geo.instanceCount = gain.length;
    const material = new THREE.ShaderMaterial({
      uniforms: { uDir: { value: new THREE.Vector3(DOWN.x, -1, DOWN.z) }, uLen: { value: shaftTop }, uGain: shaftGain, uTime: shaftTime, uDarkMin: { value: new THREE.Vector3(TH.x0, -1, TH.z0) }, uDarkMax: shaftDark, uWellMin: { value: new THREE.Vector3(CON.x - M / 2 - 0.3, WELL, CON.z - M / 2 - 0.3) }, uWellMax: { value: new THREE.Vector3(CON.x + M / 2 + 0.3, CEIL + 1, CON.z + M / 2 + 0.3) } },
      vertexShader: `
        attribute vec3 iAt; attribute vec2 iSize; attribute float iGain;
        uniform vec3 uDir; uniform float uLen;
        varying float vT; varying vec3 vN; varying vec3 vW; varying float vGain;
        void main() {
          vec3 p = iAt + vec3(position.x * iSize.x, 0.0, position.z * iSize.y) + uDir * (position.y * uLen);
          vT = position.y; vN = normal; vW = p; vGain = iGain;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uGain; uniform float uTime; uniform vec3 uDir; uniform vec3 uDarkMin; uniform vec3 uDarkMax; uniform vec3 uWellMin; uniform vec3 uWellMax;
        varying float vT; varying vec3 vN; varying vec3 vW; varying float vGain;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        // Is p inside the box (mn to mx), or does the way from p up towards the sun pass through it?
        // Then the sun does not reach p: the air there is not lit. Worked out exactly, as a ray against
        // the box (testing a few heights along the way was tried: it left the shadow's edge in steps).
        bool shaded(vec3 p, vec3 mn, vec3 mx) {
          vec3 d = vec3(-uDir.x, 1.0, -uDir.z);
          vec3 a = (mn - p) / d, b = (mx - p) / d, lo = min(a, b), hi = max(a, b);
          return min(min(hi.x, hi.y), hi.z) >= max(max(lo.x, lo.y), max(lo.z, 0.0));
        }
        void main() {
          // no lit air inside the theater or the well over the console, nor in their shadow
          if (shaded(vW, uDarkMin, uDarkMax) || shaded(vW, uWellMin, uWellMax)) discard;
          vec3 v = normalize(cameraPosition - vW);
          float facing = abs(dot(normalize(vN), v));
          float along = mix(1.0, 0.45, vT) * smoothstep(1.0, 0.85, vT);
          float haze = 0.55 + 0.45 * noise(vW * vec3(0.3, 0.16, 0.3) + vec3(uTime * 0.04, uTime * 0.015, 0.0));
          gl_FragColor = vec4(1.0, 1.0, 1.0, uGain * vGain * facing * along * haze);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    shafts.add(mesh);
  }
  shafts.visible = false;
  scene.add(shafts);
  let mood = 0; // 0: seen as a model. 1: inside.
  let wasInside = null, adapted = 0; // adapted: how far the eye has got used to the well's light (0 to 1)
  function light(dt, time) {
    const inside = mode === "walk" && pose.y < CEIL - 1.8;
    mood += ((inside ? 1 : 0) - mood) * Math.min(1, dt * 2.4);
    if (mood < 0.002) mood = 0;
    const a = LIGHT.out, b = LIGHT.in;
    sky.intensity = a.sky + (b.sky - a.sky) * mood;
    sky.groundColor.lerpColors(a.ground, b.ground, mood);
    sun.intensity = a.sun + (b.sun - a.sun) * mood;
    scene.fog.color.lerpColors(a.haze, b.haze, mood);
    if (inside !== wasInside) stale(); // the ceiling and the walls throw shadows only inside
    wasInside = inside;
    coffers.visible = hanging.visible = inside;
    // The eye gets used to the light: seen from the hall, the well's light is a bright column, but to
    // someone who has stood under it at the console for a second it thins out, the picture comes down
    // a little, and the console's face and keys read clearly instead of through a glare.
    const under = inside ? 1 - Math.min(1, Math.max(0, (Math.hypot(pose.x - CON.x, pose.z - CON.z) - 2.4) / 2.1)) : 0;
    adapted += (under - adapted) * Math.min(1, dt * 1.5);
    if (ao) {
      ao.wellGain.value = 12 - 10 * adapted;
      ao.exposure.value = 1 - 0.1 * adapted;
    }
    lamp.intensity = (3.4 - 1.1 * adapted) * mood;
    for (const w of hallWalls) {
      w.g.visible = (pose.x - w.x) * w.nx + (pose.z - w.z) * w.nz > 0;
      // Inside, the walls and what stands out of them throw shadows (the sun comes in through the
      // roof, not through the walls). Seen as a model they throw none: the near walls are not drawn
      // there, and the blocks of the others shadowed the floor as shapes with no wall behind them.
      w.m.castShadow = w.inst.castShadow = inside;
    }
    if (ao) ao.hazeGain.value = 0.42 * mood; // the lit air, measured from the shadows themselves
    shafts.visible = !ao && mood > 0.01 && !insideTheater(pose); // only where that pass does not run (phones): the old sheets
    if (!shafts.visible) return;
    shaftGain.value = 0.13 * mood;
    shaftTime.value = time;
    shaftDark.value.y = TH.h * theater.up; // no roof once the theater has gone down
  }
  // Each wall of the hall: concrete all the way up to the ceiling (a band of light under the ceiling was tried: it read as
  // the walls not reaching it); and high on it, a massing of large blocks (see massing). A wall is shown only to
  // someone on its inner side, so the model stays open (see frame()).
  const hallWalls = DIRS.map((d, wi) => {
    const g = new THREE.Group(), along = { x: -d.z, z: d.x };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(M * N, CEIL), hallWall);
    m.position.set(d.x * HALF, CEIL / 2, d.z * HALF);
    m.rotation.y = Math.atan2(-d.x, -d.z);
    m.receiveShadow = true;
    m.userData.wall = true;
    pickables.push(m);
    // Each wall its own massing, large, from the line under the ceiling's beams down.
    // (a quarter of a module off the blocks' grid, and standing 4 cm clear of the wall's plane: on
    // the grid and against the wall, their faces fell exactly on the faces of the towers at the hall's
    // edge, the same surface twice, which flickers)
    const bars = massing(wi * 7 + 3, -HALF + G / 4, HALF - G / 4, 8, CEIL - 1.7, 2 * G, { runs: 6, w: [6, 12], h: [3, 6], steps: [3, 6], out: [1.4, 3.2], slabs: 3, frames: 2 });
    const inst = new THREE.Mesh(
      boxes(bars.map((b) => [d.x * (HALF - 0.04 - b.out / 2) + along.x * b.u, (b.y0 + b.y1) / 2, d.z * (HALF - 0.04 - b.out / 2) + along.z * b.u, d.x ? b.out : b.w, b.y1 - b.y0, d.x ? b.w : b.out])),
      wallWhite
    );
    inst.castShadow = inst.receiveShadow = true;
    g.add(m, inst);
    scene.add(g);
    return { g, m, inst, x: d.x * HALF, z: d.z * HALF, nx: -d.x, nz: -d.z };
  });
  const theater = part(TH.h + TH.t);

  // The plan, north at the top. 0 to 3: a floor at that level (1.8 m each). a to e: a tower
  // (5.4, 7.2, 9, 10.8, 12.6 m). x: the theater. Steps are listed after it.
  const ROWS = [
    "xxx11333322",
    "xxx11dedc22",
    "xxx1c1d2222",
    "000011c2d22",
    "0c0b112221c",
    "00000221111",
    "d0b0022c1b1",
    "00000111111",
    "c00cd0dd1c1",
    "000000011b1",
    "b0c000b1d11",
  ];
  const TOWER = { a: 3, b: 4, c: 5, d: 6, e: 7 };
  // Whose quarter each block is in. a p x r: the four fields, in the console's order (AI, physical
  // interaction, XR, architecture); f: the theater's forecourt (films, out of interest); t: the theater.
  const ZONES = [
    "tttrrrrrrxx",
    "tttrrrrxxxx",
    "tttrrrxxxxx",
    "fffrrrxxxxx",
    "fffrrrxxxxx",
    "fffaaaxpppp",
    "aaaaaappppp",
    "aaaaaappppp",
    "aaaaaappppp",
    "aaaaaappppp",
    "aaaaaappppp",
  ];
  const zoneKeys = [...stage.querySelectorAll("[data-gx-field]")].filter((k) => k.dataset.gxField !== "all");
  const ZONE = { f: { name: "out of interest" }, t: { name: "theater" } };
  [..."apxr"].forEach((z, n) => (ZONE[z] = { key: zoneKeys[n] ? zoneKeys[n].dataset.gxField : "", name: zoneKeys[n] ? zoneKeys[n].firstChild.textContent.trim() : "" }));
  [..."apxrft"].forEach((z, n) => (ZONE[z].sign = String(n + 1).padStart(2, "0") + " " + ZONE[z].name));

  const cellGeo = new THREE.BoxGeometry(M, CEIL, M);
  cellGeo.translate(0, -CEIL / 2, 0);
  const cells = [];
  ROWS.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const c = { i, j, k: j * N + i, x: (i - MID) * M, z: (j - MID) * M, h: 0, want: 0, solid: false, dark: 0, darkWant: 0, anim: null, stairs: [], g: null, top: null, crown: null, crownUp: 0, crownWant: 0 };
      cells.push(c);
      if (ch === "x") return; // the theater stands here
      c.top = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tile, roughness: 1, metalness: 0 });
      const m = new THREE.Mesh(cellGeo, [blockSide, blockSide, c.top, blockSide, blockSide, blockSide]);
      m.castShadow = m.receiveShadow = true;
      m.userData.cell = c;
      c.g = new THREE.Group();
      c.g.position.set(c.x, 0, c.z);
      c.g.add(m);
      scene.add(c.g);
      // A tower's top is a small massing too (regular tiers were tried and read as too orderly; and
      // before them battlements, too much Muralla Roja): two to four blocks, each standing on the
      // last, cut back by different amounts on different sides and of different heights, so no two
      // tops are alike; a low bar off to one side; one top in six left flat. Shown only while the
      // block is a tower.
      {
        const list = [], r = (a) => rnd(i * 13 + j, a, 41), e = M / 2;
        if (r(0) > 0.17) {
          let x0 = -e, x1 = e, z0 = -e, z1 = e, y = 0;
          const n = 2 + Math.floor(r(1) * 3);
          for (let k = 0; k < n; k++) {
            const cut = (q) => G * Math.floor(r(10 + k * 5 + q) * (k ? 3.4 : 2.4));
            x0 += cut(0);
            x1 -= cut(1);
            z0 += cut(2);
            z1 -= cut(3);
            if (x1 - x0 < 2 * G || z1 - z0 < 2 * G) break;
            const h = G * (0.5 + 0.5 * Math.floor(r(14 + k * 5) * 3.6));
            list.push([(x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0]);
            y += h;
          }
          // a low bar along one edge
          const side = Math.floor(r(2) * 4), len = G * (3 + Math.floor(r(3) * 5)), at = -e + r(4) * (M - len), bar = side < 2 ? [at + len / 2, 0, (side ? 1 : -1) * (e - G / 2), len, 0, G] : [(side === 2 ? -1 : 1) * (e - G / 2), 0, at + len / 2, G, 0, len];
          bar[4] = G * (0.5 + Math.floor(r(5) * 2) * 0.5);
          bar[1] = bar[4] / 2;
          list.push(bar);
        }
        if (list.length) {
          c.crown = new THREE.Mesh(boxes(list), wallWhite);
          c.crown.castShadow = c.crown.receiveShadow = true;
          c.crown.visible = false;
          c.g.add(c.crown);
        }
      }
      pickables.push(m);
    })
  );
  const cellAt = (x, z) => {
    const i = Math.floor((x + HALF) / M), j = Math.floor((z + HALF) / M);
    return i < 0 || j < 0 || i >= N || j >= N ? null : cells[j * N + i];
  };
  function placeCell(c) {
    if (c.crown) {
      c.crown.scale.y = Math.max(0.001, c.crownUp);
      c.crown.visible = c.crownUp > 0.01;
    }
    c.g.position.y = c.h;
    c.top.color.setScalar(1 - c.dark); // dark: a black top. Only the road to the theater is (black squares where towers had gone down were tried: not liked)
  }

  // A flight of steps on a block, climbing towards side d from level lo to level hi.
  // w: its width; off: how far it stands from the block's middle, to the right of someone going up.
  const stairs = [];
  const stepMats = [wallWhite, wallWhite, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), wallWhite, wallWhite, wallWhite];
  // A flight of steps: plain solid steps, all one mesh. (Stepped parapets and treads standing proud
  // of their risers were both tried; the user asked for the plain monolithic flight back.)
  // With a second side (d2) the flight turns the corner: a second, steeper flight climbs towards
  // that side over the half of the block nearest it, and the two meet in L-shaped steps, so one can
  // go up either way. The near half of the foot stays as it was, the whole flight's width to walk in
  // by. (With the second flight over the whole block the only way in was one corner.)
  function stair(i, j, d, lo, hi, w = M, off = 0, d2 = null) {
    const c = cells[j * N + i], dir = DIRS[d], n = Math.round((hi - lo) * 10), rise = (hi - lo) * U, len = M / n;
    // along: up the flight; across: to the right of someone going up
    const box = (along, across, y0, y1, sizeAlong, sizeAcross) => [dir.x * along - dir.z * across, (y0 + y1) / 2, dir.z * along + dir.x * across, dir.x ? sizeAlong : sizeAcross, y1 - y0, dir.x ? sizeAcross : sizeAlong];
    const list = [];
    if (d2 === null) for (let k = 1; k <= n; k++) list.push(box((-0.5 + (k - 0.5) / n) * M, off, 0, (k * rise) / n, len, w));
    else {
      // a, b: how far across the block towards side d and towards side d2, from 0 to 1
      const other = DIRS[d2];
      const part = (a0, a1, b0, b1, top) => {
        const a = ((a0 + a1) / 2 - 0.5) * M, b = ((b0 + b1) / 2 - 0.5) * M, sa = (a1 - a0) * M, sb = (b1 - b0) * M;
        list.push([dir.x * a + other.x * b, top / 2, dir.z * a + other.z * b, dir.x ? sa : sb, top, dir.x ? sb : sa]);
      };
      for (let k = 1; k <= n; k++) {
        part((k - 1) / n, k / n, 0, 0.5 + k / (2 * n), (k * rise) / n);
        if (k > 1) part(0, (k - 1) / n, 0.5 + (k - 1) / (2 * n), 0.5 + k / (2 * n), (k * rise) / n);
      }
    }
    const g = new THREE.Mesh(boxes(list), wallWhite);
    g.castShadow = g.receiveShadow = true;
    g.userData.floor = true;
    pickables.push(g);
    c.g.add(g);
    const s = { cell: c, d, dir, d2, dir2: d2 === null ? null : DIRS[d2], lo, hi, n, rise, w, off, g, up: 0, want: 0, anim: null };
    c.stairs.push(s);
    stairs.push(s);
    return s;
  }
  function placeStair(s) {
    s.g.position.y = -(1 - s.up) * (s.rise + 0.02);
    s.g.visible = s.up > 0.001;
  }

  // how high the floor is at a point
  function ground(q) {
    const c = cellAt(q.x, q.z);
    if (!c || !c.g) return 0;
    let h = c.h;
    for (const s of c.stairs) {
      if (s.up < 0.01) continue;
      const dx = q.x - c.x, dz = q.z - c.z, l = dz * s.dir.x - dx * s.dir.z;
      let t = (dx * s.dir.x + dz * s.dir.z) / M + 0.5;
      if (s.dir2) t = Math.max(t, ((dx * s.dir2.x + dz * s.dir2.z) / M) * 2); // a corner flight: whichever way is further up; the second flight is on the far half only
      else if (Math.abs(l - s.off) > s.w / 2) continue;
      h += (Math.min(s.n, Math.floor(t * s.n) + 1) * s.rise * s.up) / s.n;
    }
    if (c.i === MID && c.j === MID) h += DAIS.rise * Math.min(DAIS.n, Math.floor((M / 2 - Math.max(Math.abs(q.x - c.x), Math.abs(q.z - c.z))) / DAIS.run) + 1);
    return h;
  }

  // A place on the side of a block where a work can hang. base: the level of the floor in front of it;
  // lv: the level the block stands at in the show this place belongs to (the place rides the block).
  const pictureGeo = new THREE.PlaneGeometry(PIC.w, PIC.h);
  const captionGeo = new THREE.PlaneGeometry(PIC.w, PIC.w * (210 / 1200));
  const marks = (() => {
    // corner ticks around every hung work, like crop marks
    const pad = 0.14, w = PIC.w + pad * 2, h = PIC.h + pad * 2, k = 400, c = makeCanvas(w * k, h * k), ctx = c.getContext("2d");
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = 3;
    const L = 0.16 * k;
    for (const [x, y, dx, dy] of [[2, 2, 1, 1], [c.width - 2, 2, -1, 1], [2, c.height - 2, 1, -1], [c.width - 2, c.height - 2, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * L, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * L);
      ctx.stroke();
    }
    return { geo: new THREE.PlaneGeometry(w, h), mat: new THREE.MeshBasicMaterial({ map: canvasTexture(c), ...overlay }) };
  })();

  function slot(c, d, base, lv, depth) {
    const dir = DIRS[d], out = M / 2 + 0.02; // 2 cm proud of the wall, and the picture another centimetre: nearer, they flickered against it far off on phones
    const g = new THREE.Group();
    g.position.set(dir.x * out, (base - lv) * U, dir.z * out);
    g.rotation.y = dir.rot;
    const corners = new THREE.Mesh(marks.geo, marks.mat);
    corners.position.y = PIC.y;
    corners.visible = false;
    const turn = new THREE.Group(); // the panel that turns in the wall when the show is rehung
    const image = new THREE.Mesh(pictureGeo, new THREE.MeshBasicMaterial({ color: 0xe4e4e4, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    image.position.set(0, PIC.y, 0.012);
    const cap = new THREE.Mesh(captionGeo, new THREE.MeshBasicMaterial({ ...overlay }));
    cap.position.set(0, PIC.y - PIC.h / 2 - 0.1 - captionGeo.parameters.height / 2, 0.012);
    turn.add(image, cap);
    turn.visible = false;
    g.add(corners, turn);
    c.g.add(g);
    const s = { x: c.x + dir.x * out, z: c.z + dir.z * out, y: base * U, rot: dir.rot, n: { x: dir.x, z: dir.z }, depth, turn, image, cap, corners, cell: c, work: null, want: null, anim: null };
    image.userData.slot = s;
    pickables.push(image);
    slots.push(s);
    return s;
  }

  function show(s, w) {
    s.work = w;
    s.turn.visible = s.corners.visible = !!w;
    if (!w) return;
    s.image.material.map = w.tex;
    s.image.material.color.set(w.tex ? 0xffffff : 0xe4e4e4);
    s.image.material.needsUpdate = true;
    s.cap.material.map = w.cap;
    s.cap.material.needsUpdate = true;
  }

  // A show: every block's level, whether it is a tower (solid) and whether its top is black, the
  // flights of steps that stand, and what hangs where.
  const research = hung.filter((w) => !w.hobby), hobbies = hung.filter((w) => w.hobby);
  const total = works.length;
  const base = { lv: [], solid: [], dark: [], stairs: [], hang: [], theater: true };
  ROWS.forEach((row) =>
    [...row].forEach((ch) => {
      const t = TOWER[ch];
      base.lv.push(t || +ch || 0);
      base.solid.push(!!t);
      base.dark.push(0);
    })
  );
  base.stairs = [
    stair(6, 9, 1, 0, 1), // from the entrance court up to the east terrace
    stair(9, 4, 0, 1, 2, M, 0, 3), // up to the north-east terrace: round the corner, north onto it or west onto its near end
    stair(9, 0, 3, 2, 3), // up to the wall-walk along the north side
    stair(4, 0, 1, 1, 3), // the wall-walk's steep flight down into the north court
    stair(3, 3, 1, 0, 1, M, 0, 0), // from the theater's forecourt up into the north court: round the corner, east or north
    stair(4, 6, 1, 0, 2, 2.6), // the steep flight straight up to the console
  ];
  // for a field's terrace: two flights up from the entrance side, where its edge is
  const approach = {
    1: [stair(MID, MID + 2, 0, 1, 2), stair(MID, MID + 3, 0, 0, 1)],
    2: [stair(MID, MID + 3, 0, 1, 2), stair(MID, MID + 4, 0, 0, 1)],
  };
  // and in the whole museum too: from the way in, two flights straight up to the console, between two towers
  base.stairs.push(...approach[1]);

  // Every side of a block that stands two levels or more above an open floor next to it can take a work.
  function findFaces(P) {
    const steps = new Set(P.stairs.map((s) => s.cell.k)), out = [];
    const open = (i, j) => i >= 0 && j >= 0 && i < N && j < N && cells[j * N + i].g && !P.solid[j * N + i] && !steps.has(j * N + i);
    for (const c of cells) {
      if (!c.g || steps.has(c.k)) continue;
      DIRS.forEach((dir, d) => {
        const i = c.i + dir.x, j = c.j + dir.z;
        if (!open(i, j)) return;
        const lv = P.lv[j * N + i];
        if (P.lv[c.k] - lv < 2) return;
        let depth = 1;
        while (open(c.i + dir.x * (depth + 1), c.j + dir.z * (depth + 1)) && P.lv[(c.j + dir.z * (depth + 1)) * N + c.i + dir.x * (depth + 1)] === lv) depth++;
        out.push({ c, d, base: lv, depth, x: c.x + dir.x * M, z: c.z + dir.z * M });
      });
    }
    return out;
  }
  // put places in the order of a walk: always on to the nearest one not yet seen
  function chain(list, from) {
    const left = list.slice(), out = [];
    let at = from;
    while (left.length) {
      let best = 0, bestD = Infinity;
      left.forEach((f, k) => {
        const d = Math.hypot(f.x - at.x, f.z - at.z) + Math.abs(f.base - at.base) * 12;
        if (d < bestD) (bestD = d), (best = k);
      });
      at = left.splice(best, 1)[0];
      out.push(at);
    }
    return out;
  }
  const thin = (list, n) => (list.length <= n ? list.slice() : Array.from({ length: n }, (_, k) => list[Math.floor(((k + 0.5) * list.length) / n)]));
  // Which floors can be walked to from the entrance: over floors of one level and up or down the steps.
  function unreachable(P) {
    const st = new Map(P.stairs.map((f) => [f.cell.k, f]));
    const ok = (i, j) => i >= 0 && j >= 0 && i < N && j < N && cells[j * N + i].g && !P.solid[j * N + i];
    // the level at which one crosses side d of block k
    const level = (k, d) => {
      const f = st.get(k);
      if (f && f.d2 !== null) return d === f.d || d === f.d2 ? f.hi : f.lo; // a corner flight: two top sides, two bottom ones
      return !f ? P.lv[k] : d === f.d ? f.hi : d === (f.d + 2) % 4 || f.w < M ? f.lo : null;
    };
    // P.far: for every floor, how many blocks one walks from the way in to get there
    const seen = new Map([[(N - 1) * N + MID, 0]]), queue = [...seen.keys()];
    while (queue.length) {
      const c = cells[queue.shift()];
      DIRS.forEach((dir, d) => {
        const i = c.i + dir.x, j = c.j + dir.z, n = j * N + i;
        if (!ok(i, j) || seen.has(n)) return;
        const a = level(c.k, d), b = level(n, (d + 2) % 4);
        if (a !== null && a === b) seen.set(n, seen.get(c.k) + 1), queue.push(n);
      });
    }
    P.far = seen;
    return cells.filter((c) => ok(c.i, c.j) && !seen.has(c.k)).map((c) => c.i + "," + c.j);
  }
  {
    const lost = unreachable(base);
    if (lost.length) console.warn("gallery: floors nobody can walk to:", lost.join(" "));
    base.lost = lost;
  }

  {
    // Each research work hangs in the quarter of one of its fields; films beside the theater's door,
    // and what was made out of interest around its forecourt. The index's order is an order of
    // importance, and the hang keeps it: the earlier a work comes in the index, the nearer the way
    // in it hangs (in the nearest of its quarters that still has room, and on the nearest place in it).
    const found = findFaces(base);
    found.forEach((f) => (f.zone = ZONES[f.c.j + DIRS[f.d].z][f.c.i + DIRS[f.d].x]));
    const door = { x: THX, z: TH.z1 + M / 2 }, used = new Set(), left = [];
    const put = (faces, ws) =>
      ws.forEach((w, k) => {
        const f = faces[k];
        if (!f) return left.push(w);
        used.add(f);
        w.zone = f.zone;
        base.hang.push([slot(f.c, f.d, f.base, base.lv[f.c.k], f.depth), w]);
      });
    const court = found.filter((f) => f.zone === "f").sort((a, b) => Math.hypot(a.x - door.x, a.z - door.z) - Math.hypot(b.x - door.x, b.z - door.z));
    put(court.slice(0, films.length), films);
    // How hard a place is to come to and see, for someone who has just walked in and is looking up
    // the steps: the blocks they walk to stand before it; as much again as they must turn from
    // straight ahead to find it (three blocks a radian); more if it does not face them; a little
    // more if there is no room to step back from it.
    const far = (f) => {
      const dir = DIRS[f.d], k = (f.c.j + dir.z) * N + f.c.i + dir.x;
      const vx = f.c.x + (dir.x * M) / 2, vz = f.c.z + (dir.z * M) / 2 - 22.2, len = Math.hypot(vx, vz) || 1;
      const turn = Math.acos(Math.max(-1, Math.min(1, -vz / len))), facing = -(dir.x * vx + dir.z * vz) / len;
      return (base.far.has(k) ? base.far.get(k) : 99) + turn * 3 + (facing < 0.2 ? 4 : 0) + (f.depth > 1 ? 0 : 0.5);
    };
    const nearestFirst = (a, b) => far(a) - far(b);
    put(thin(court.slice(films.length), hobbies.length).sort(nearestFirst), hobbies);
    const quarters = [..."apxr"].map((z) => ({ z, key: ZONE[z].key, faces: found.filter((f) => f.zone === z), works: [] }));
    const share = (q) => (q.works.length + 1) / Math.max(1, q.faces.length);
    // the quarters in the order one comes to them, each taking its fair part of the works and one more
    const reach = (q) => Math.min(99, ...q.faces.map(far));
    const inOrder = quarters.slice().sort((a, b) => reach(a) - reach(b)), part = Math.ceil(research.length / quarters.length) + 1;
    for (const w of research) {
      const mine = inOrder.filter((q) => w.fields.includes(q.key)), pool = mine.length ? mine : inOrder;
      (pool.find((q) => q.works.length < Math.min(part, q.faces.length)) || pool.slice().sort((a, b) => share(a) - share(b))[0]).works.push(w);
    }
    // where a walk through each quarter begins
    const from = { a: [MID, N - 1], p: [7, 9], x: [9, 3], r: [4, 3] };
    for (const q of quarters) {
      q.works.sort((a, b) => a.i - b.i);
      const roomy = q.faces.filter((f) => f.depth > 1), pool = roomy.length >= q.works.length ? roomy : q.faces;
      const [i, j] = from[q.z];
      // half the quarter's works take its easiest places outright; the rest are spread over what is left of it
      const ranked = pool.slice().sort(nearestFirst), lead = ranked.slice(0, Math.ceil(q.works.length / 2));
      const rest = thin(chain(ranked.slice(lead.length), { x: (i - MID) * M, z: (j - MID) * M, base: pool.length ? pool[0].base : 0 }), q.works.length - lead.length);
      put([...lead, ...rest].sort(nearestFirst), q.works);
    }
    // anything a quarter had no place for goes wherever there is one
    const spare = found.filter((f) => !used.has(f)).sort(nearestFirst);
    left.splice(0).forEach((w, k) => put([spare[k]], [w]));
    base.places = found.length;
    base.quarters = Object.fromEntries(quarters.map((q) => [q.z, q.works.length + "/" + q.faces.length]));
  }

  // The show for one field: a terrace at the console's level around it, and around the terrace one
  // tower per work, clockwise from the north-west, each a little taller than the one before. Where
  // no tower stands the terrace runs out to its edge. Everything else lies flat.
  function citadel(chosen, key) {
    const n = chosen.length, R = n <= 11 ? 1 : 2, C = MID, at = (i, j) => j * N + i;
    const P = { lv: base.lv.map(() => 0), solid: base.lv.map(() => false), dark: base.lv.map(() => 0), stairs: approach[R], hang: [], rise: new Map(), theater: false };
    for (let j = C - R - 1; j <= C + R + 1; j++)
      for (let i = C - R - 1; i <= C + R + 1; i++) {
        P.lv[at(i, j)] = 2;
        P.dark[at(i, j)] = 0;
      }
    P.lv[at(C, C + R + 1)] = 1; // the upper flight stands on this one
    const ring = [];
    for (let i = C - R; i <= C + R; i++) ring.push([i, C - R - 1, 2]);
    for (let j = C - R; j <= C + R; j++) ring.push([C + R + 1, j, 3]);
    for (let i = C + R; i >= C - R; i--) if (i !== C) ring.push([i, C + R + 1, 0]);
    for (let j = C + R; j >= C - R; j--) ring.push([C - R - 1, j, 1]);
    // The towers stand clockwise round the terrace, each taller than the last; but which work hangs
    // on which goes by the index: the earlier a work, the nearer its tower is to straight ahead of
    // someone at the console (the north side's middle first, then outwards, the side behind last).
    const towers = chosen.map((w, q) => {
      const [i, j, d] = ring[Math.floor(((q + 0.5) * ring.length) / n)];
      return { i, j, d, q, off: Math.abs(Math.atan2(i - C, C - j)) + (i > C ? 0.01 : 0) };
    });
    const ahead = towers.slice().sort((a, b) => a.off - b.off);
    chosen.forEach((w, rank) => {
      const { i, j, d, q } = ahead[rank], k = at(i, j);
      const lv = 4 + (n > 1 ? (3 * q) / (n - 1) : 0);
      P.lv[k] = lv;
      P.solid[k] = true;
      P.rise.set(k, q);
      P.hang.push([slot(cells[k], d, 2, lv, 2), w]);
      // cubes above the work, and on the tower's back
      // above the work, pipes in a chevron (longer the taller the tower); on the tower's back, slabs
      patch(cells[k], d, 2 * U + 3.7, lv * U, P, 0);
      patch(cells[k], (d + 2) % 4, 2 * U + 0.6, lv * U, P, 2);
    });
    // the way in: a post either side of the steps and a beam across with the field's name
    const posts = [at(C - 1, C + R + 1), at(C + 1, C + R + 1)];
    posts.forEach((k, q) => {
      if (P.solid[k]) return;
      P.lv[k] = 5;
      P.solid[k] = true;
      P.rise.set(k, n + q);
    });
    const y1 = Math.min(P.lv[posts[0]], P.lv[posts[1]]) * U - 0.2, zone = Object.values(ZONE).find((z) => z.key === key);
    const beam = extra(C - 1, C + R + 1, 1, y1 - 1.2, y1, M, 1, 0, P, P.lv[posts[0]] * U);
    if (zone) sign(beam, zone.sign);
    return P;
  }
  const ROOM = 4 * 5 - 1; // the most works a field's terrace can take

  // The show for the theater: everything lies flat except the console and its steep flight, and from
  // the foot of that flight a black road runs to the theater's door between towers that rise as the
  // road goes, the films' posters on the last four.
  function road() {
    const at = (i, j) => j * N + i;
    const P = { lv: base.lv.map(() => 0), solid: base.lv.map(() => false), dark: base.lv.map(() => 0), stairs: [base.stairs[5]], hang: [], rise: new Map(), first: new Set([at(4, 6)]), theater: true };
    P.lv[at(MID, MID)] = P.lv[at(MID, MID + 1)] = 2;
    for (const [i, j] of [[3, 6], [2, 6], [1, 6], [1, 5], [1, 4], [1, 3]]) {
      P.dark[at(i, j)] = 1;
      P.first.add(at(i, j));
    }
    [[3, 5], [3, 7], [2, 5], [2, 7], [1, 7], [0, 7], [0, 6], [0, 5], [2, 4], [0, 4], [2, 3], [0, 3]].forEach(([i, j], q) => {
      const k = at(i, j), lv = 3 + q * 0.25;
      P.lv[k] = lv;
      P.solid[k] = true;
      P.dark[k] = 0;
      P.rise.set(k, q);
      DIRS.forEach((dir, d) => patch(cells[k], d, 3.7, lv * U, P, 1));
    });
    films.slice(0, 4).forEach((w, q) => {
      const k = at(q % 2 ? 2 : 0, 3 + (q >> 1));
      P.hang.push([slot(cells[k], q % 2 ? 3 : 1, 0, P.lv[k], 1), w]);
    });
    return P;
  }
  let theRoad = null;

  // Pieces that slide out of the side of a tower, and back into it when the museum is rebuilt:
  // beams from tower to tower (a quarter's gate, with its name), cantilevers, patches of cubes.
  // side d of block (i, j); from y0 to y1 above the hall's floor; len out from the side, wid across, off sideways.
  // show: the show it belongs to (it is out only in that one); top: how high its block stands in it.
  const extras = [];
  function extra(i, j, d, y0, y1, len, wid, off = 0, show = base, top = base.lv[j * N + i] * U) {
    const c = cells[j * N + i], dir = DIRS[d];
    const g = new THREE.Group();
    g.position.set((dir.x * M) / 2 - dir.z * off, (y0 + y1) / 2 - top, (dir.z * M) / 2 + dir.x * off);
    const m = new THREE.Mesh(new THREE.BoxGeometry(dir.x ? len : wid, y1 - y0, dir.x ? wid : len), wallWhite);
    m.position.set((dir.x * len) / 2, 0, (dir.z * len) / 2);
    m.castShadow = m.receiveShadow = true;
    m.userData.wall = true;
    g.add(m);
    c.g.add(g);
    pickables.push(m);
    const e = { g, m, dir, len, wid, show, up: show === base ? 1 : 0, want: 0, anim: null };
    extras.push(e);
    placeExtra(e);
    return e;
  }
  function placeExtra(e) {
    const k = Math.max(0.001, e.up);
    if (e.relief) e.g.scale.set(1, 1, k);
    else e.g.scale.set(e.dir.x ? k : 1, 1, e.dir.z ? k : 1);
    e.g.visible = e.up > 0.002;
  }
  // a name along both sides of a beam
  function sign(e, text) {
    for (const side of [1, -1]) {
      const t = type(text, { em: 0.95, px: 200, tracking: -0.05 });
      t.scale.setScalar(Math.min(1, (e.len - 1) / t.userData.w));
      t.position.set(-e.dir.z * side * (e.wid / 2 + 0.006), 0, e.dir.x * side * (e.wid / 2 + 0.006));
      t.rotation.y = Math.atan2(-e.dir.z * side, e.dir.x * side);
      e.m.add(t);
    }
  }
  const taken = new Set(); // sides of towers that already carry something
  const gate = (z, i, j, d, y0, len, ...also) => {
    sign(extra(i, j, d, y0, y0 + 1.6, len, 1), ZONE[z].sign);
    [[i, j, d], ...also].forEach((t) => taken.add(t.join()));
  };
  gate("a", 0, 8, 1, 5.6, 2 * M, [3, 8, 3]); // across the entrance court's west side
  gate("p", 7, 8, 2, 5.6, 2 * M); // over the top of the first flight
  gate("x", 8, 3, 1, 7.4, 2 * M); // over the top of the second
  gate("r", 4, 2, 2, 5.6, 2 * M); // over the north court
  gate("f", 3, 4, 3, 3.75, M, [1, 4, 1]); // between the forecourt's two towers
  taken.add("4,8,1").add("4,8,2").add("6,8,3").add("6,8,2"); // the two towers of the way in stay plain
  extra(9, 8, 3, 6.1, 7.3, M, 2.2); // a shelf over the east terrace
  taken.add("9,8,3");
  // A relief on side d of a tower: bars (see pipes, strata) as one mesh, which draws back into the
  // tower as a whole when the museum is rebuilt. Across the face, u runs to the right of someone
  // looking at it.
  function relief(c, d, bars, show = base, top = base.lv[c.k] * U) {
    if (!bars.length) return;
    const dir = DIRS[d], g = new THREE.Group();
    g.position.set((dir.x * M) / 2, -top, (dir.z * M) / 2);
    g.rotation.y = dir.rot;
    const m = new THREE.Mesh(boxes(bars.map((b) => [b.u, (b.y0 + b.y1) / 2, b.out / 2, b.w, b.y1 - b.y0, b.out])), wallWhite);
    m.castShadow = m.receiveShadow = true;
    m.userData.wall = true;
    g.add(m);
    c.g.add(g);
    pickables.push(m);
    const e = { g, m, relief: true, show, up: show === base ? 1 : 0, want: 0, anim: null };
    extras.push(e);
    placeExtra(e);
  }
  // What a tower's side carries above its work, from `from` up to just under its top: a small
  // massing, whose runs step towards the console, so the whole museum's relief leans to its middle.
  function patch(c, d, from, top, show, kind = 0) {
    const line = top - 0.15, room = line - from;
    if (room < 3 * G) return;
    const dir = DIRS[d], right = { x: Math.cos(dir.rot), z: -Math.sin(dir.rot) };
    const lean = (CON.x - c.x) * right.x + (CON.z - c.z) * right.z >= 0 ? 1 : -1;
    relief(c, d, massing(c.k * 4 + d + kind * 97, -M / 2, M / 2, from, line, G, { runs: room > 3 ? 2 : 1, w: [4, 7], h: [2, 4], steps: [2, 4], out: [0.35, 0.85], slabs: 1, frames: room > 4.5 ? 1 : 0, lean }), show, top);
  }
  // on the upper part of some tall towers' open sides
  for (const c of cells) {
    if (!base.solid[c.k] || base.lv[c.k] < 4) continue;
    DIRS.forEach((dir, d) => {
      const i = c.i + dir.x, j = c.j + dir.z, n = j * N + i;
      if (i < 0 || j < 0 || i >= N || j >= N || !cells[n].g || base.solid[n] || taken.has([c.i, c.j, d].join())) return;
      patch(c, d, base.lv[n] * U + 3.7, base.lv[c.k] * U, base);
    });
  }

  // "projects" up the tower beside the way in
  const labels = [];
  {
    const small = { em: 0.3, px: 72, mono: true, weight: 400, tracking: 0.04, color: "rgba(0,0,0,0.55)" };
    const tower = cells[8 * N + 4], top = base.lv[tower.k] * U;
    const name = type("projects", { em: 1.7, px: 300, tracking: -0.06 });
    name.rotation.z = Math.PI / 2;
    name.position.set(0.6, 7.1 - top, M / 2 + 0.008);
    // under it the years only (the count of projects was here too: the user asked for it to go)
    const count = type((((stage.querySelector(".pg-aside") || {}).textContent || "").split("·")[1] || "").trim() || " ", small);
    count.position.set(M / 2 - 0.4 - count.userData.w / 2, 3.55 - top, M / 2 + 0.008); // against the edge nearer the way in, well inside the face
    tower.g.add(name, count);
    labels.push(name, count);
    // each quarter's number painted on its floor, to be read from the entrance side and from above
    for (const [z, i, j] of [["a", 1, 9], ["p", 8, 7], ["x", 10, 2], ["r", 4, 4], ["f", 0, 3]]) {
      const c = cells[j * N + i], g = new THREE.Group();
      const no = type(ZONE[z].sign.slice(0, 2), { em: 3, px: 400, tracking: -0.06 });
      no.position.set(0, 0.35, 0);
      const word = type(ZONE[z].name.toUpperCase(), small);
      word.scale.setScalar(Math.min(1, (M - 0.8) / word.userData.w));
      word.position.set(0, -1.75, 0);
      g.add(no, word);
      g.rotation.x = -Math.PI / 2;
      g.position.y = 0.012;
      c.g.add(g);
      labels.push(g);
    }
  }

  // The theater: a black box with a lit screen.
  const screen = { mesh: null, textures: new Map(), still: null, dark: new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }) };
  let theaterTop = null; // what stands on its roof: flattened when the theater goes down, or it would stand up out of the floor
  building = theater;
  {
    const ext = formwork(4, 8 / 3); // outside it is concrete like everything else; only inside is it black
    const box = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || ext);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      m.userData.wall = true;
      theater.g.add(m);
      pickables.push(m);
      return m;
    };
    const W = TH.x1 - TH.x0, D = TH.z1 - TH.z0, cz = (TH.z0 + TH.z1) / 2, t = TH.t, side = (W - TH.door) / 2;
    box(W + t, TH.h, t, THX, TH.h / 2, TH.z0);
    box(t, TH.h, D + t, TH.x0, TH.h / 2, cz);
    box(t, TH.h, D + t, TH.x1, TH.h / 2, cz);
    box(side, TH.h, t, TH.x0 + side / 2, TH.h / 2, TH.z1);
    box(side, TH.h, t, TH.x1 - side / 2, TH.h / 2, TH.z1);
    box(TH.door, TH.h - 3, t, THX, 3 + (TH.h - 3) / 2, TH.z1);
    box(W + t, t, D + t, THX, TH.h + t / 2, cz);
    wall(THX, TH.z0, W / 2 + t, t / 2);
    wall(TH.x0, cz, t / 2, D / 2);
    wall(TH.x1, cz, t / 2, D / 2);
    wall(TH.x0 + side / 2, TH.z1, side / 2, t / 2);
    wall(TH.x1 - side / 2, TH.z1, side / 2, t / 2);
    for (const sgn of [-1, 1]) wall(THX + sgn * (TH.door / 2 + side / 2), TH.z1 + t / 2 + 0.45, side / 2, 0.45); // the frames, fins and plinths at its foot

    // inside: the screen's glow fading down the room, painted rather than lit
    const glow = (stops, vertical) => {
      const c = makeCanvas(256, 256), ctx = c.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, vertical ? 0 : 256, vertical ? 256 : 0);
      stops.forEach((s, k) => g.addColorStop(k / (stops.length - 1), s));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      return new THREE.MeshBasicMaterial({ map: canvasTexture(c), toneMapped: false, fog: false });
    };
    const inFloor = new THREE.Mesh(new THREE.PlaneGeometry(W - t, D - t), glow(["#1e1e1e", "#131313", "#0c0c0c", "#090909"], true));
    inFloor.rotation.x = -Math.PI / 2;
    inFloor.position.set(THX, 0.008, cz);
    inFloor.userData.floor = true;
    theater.g.add(inFloor);
    pickables.push(inFloor);
    const wallGlow = glow(["#1d1d1d", "#0e0e0e", "#0a0a0a", "#080808"], false);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(D - t, TH.h), wallGlow);
      m.rotation.y = (-s * Math.PI) / 2;
      m.scale.x = s; // both gradients start at the screen
      wallGlow.side = THREE.DoubleSide;
      m.position.set(THX + s * (W / 2 - t / 2 - 0.004), TH.h / 2, cz);
      theater.g.add(m);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W - t, D - t), new THREE.MeshBasicMaterial({ color: 0x070707, fog: false }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(THX, TH.h - 0.004, cz);
    theater.g.add(ceil);
    const behind = new THREE.Mesh(new THREE.PlaneGeometry(W - t, TH.h), new THREE.MeshBasicMaterial({ color: 0x101010, fog: false }));
    behind.position.set(THX, TH.h / 2, TH.z0 + t / 2 + 0.004);
    theater.g.add(behind);
    // the door wall from inside: two side pieces and a lintel around the opening
    const inFront = new THREE.MeshBasicMaterial({ color: 0x080808, fog: false });
    for (const [w, h, x, y] of [[side - t / 2, TH.h, TH.x0 + t / 2 + (side - t / 2) / 2, TH.h / 2], [side - t / 2, TH.h, TH.x1 - t / 2 - (side - t / 2) / 2, TH.h / 2], [TH.door, TH.h - 3, THX, 3 + (TH.h - 3) / 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inFront);
      m.rotation.y = Math.PI;
      m.position.set(x, y, TH.z1 - t / 2 - 0.004);
      theater.g.add(m);
    }

    const seatTop = new THREE.MeshBasicMaterial({ color: 0x2a2a2a, fog: false }), seatSide = new THREE.MeshBasicMaterial({ color: 0x161616, fog: false });
    for (const z of [TH.z0 + 4.8, TH.z0 + 7.6, TH.z0 + 10.4]) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 0.55), [seatSide, seatSide, seatTop, seatSide, seatSide, seatSide]);
        m.position.set(THX + s * 2.7, 0.21, z);
        theater.g.add(m);
        wall(THX + s * 2.7, z, 1.8, 0.275);
      }
    }

    wallType("theater", THX, TH.h - 0.6, TH.z1 + t / 2 + 0.008, 0, { em: 0.6, px: 170, tracking: -0.05 }, theater);

    // Outside, the same massing as the walls and towers: on the door wall either side of the door
    // (above head height, and clear of the name over the door), all along the east wall, and on the
    // roof a few large blocks, one of them out over the door as a canopy.
    {
      const list = [], top = TH.h + t;
      const south = (b) => list.push([b.u, (b.y0 + b.y1) / 2, TH.z1 + t / 2 + b.out / 2, b.w, b.y1 - b.y0, b.out]);
      const east = (b) => list.push([TH.x1 + t / 2 + b.out / 2, (b.y0 + b.y1) / 2, b.u, b.out, b.y1 - b.y0, b.w]);
      const small = { runs: 2, w: [4, 7], h: [2, 4], steps: [2, 4], out: [0.35, 0.8], slabs: 1, frames: 0 };
      massing(301, TH.x0, THX - TH.door / 2 - 0.6, 2.4, top, G, { ...small, lean: 1 }).forEach(south);
      massing(302, THX + TH.door / 2 + 0.6, TH.x1, 2.4, top, G, { ...small, lean: -1 }).forEach(south);
      // The door itself: two frames round the opening, the outer standing further out than the
      // inner; beside them three fins a side, each shorter and shallower than the last; a low
      // plinth in two steps at either end of those; and under the canopy a second, shorter slab.
      const bar = (x0, x1, y0, y1, out) => south({ u: (x0 + x1) / 2, y0, y1, w: x1 - x0, out });
      const half = TH.door / 2;
      for (let k = 0; k < 2; k++) {
        const in0 = half + k * 0.3, out = 0.28 * (k + 1), up = 3 + k * 0.3;
        for (const sgn of [-1, 1]) bar(THX + sgn * in0 - (sgn < 0 ? 0.3 : 0), THX + sgn * in0 + (sgn > 0 ? 0.3 : 0), 0, up + 0.3, out);
        bar(THX - in0, THX + in0, up, up + 0.3, out);
      }
      for (const sgn of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const x = THX + sgn * (half + 0.9 + k * 0.62);
          bar(x - 0.16, x + 0.16, 0, 4.7 - k * 0.8, 0.62 - k * 0.17);
        }
      for (const sgn of [-1, 1]) {
        const a = THX + sgn * (half + 2.7), b = THX + sgn * (W / 2);
        bar(Math.min(a, b), Math.max(a, b), 0, 0.92, 0.9);
        bar(Math.min(a, b) + (sgn > 0 ? 0.6 : 0), Math.max(a, b) - (sgn < 0 ? 0.6 : 0), 0.92, 1.38, 0.5);
      }
      bar(THX - 2.9, THX + 3.5, top - 0.4, top, 0.75);
      massing(303, TH.z0, TH.z1, 2.4, top, G, { runs: 4, w: [5, 9], h: [2, 4], steps: [3, 5], out: [0.4, 0.95], slabs: 2, frames: 1 }).forEach(east);
      const walls = new THREE.Mesh(boxes(list), wallWhite);
      walls.castShadow = walls.receiveShadow = true;
      walls.userData.wall = true;
      theater.g.add(walls);
      pickables.push(walls);
      // on the roof: [x0, x1, z0, z1, height], measured from the theater's north-west corner
      const roof = [
        [0, 7.4, 0, 5.5, 2.3],
        [1.8, 5.5, 1.4, 4.1, 3.2],
        [5.5, W + 0.9, 3.2, 8.3, 1.4],
        [2.8, 9.2, 7.4, D + 1.3, 0.9],
        [W - 3.7, W + 0.5, D - 3.2, D + 0.5, 1.85],
        [0, 2.3, 8.7, D, 0.46],
        [6.4, W, 0.9, 2.3, 0.46],
      ].map(([x0, x1, z0, z1, h]) => [TH.x0 + (x0 + x1) / 2, h / 2, TH.z0 + (z0 + z1) / 2, x1 - x0, h, z1 - z0]);
      theaterTop = new THREE.Mesh(boxes(roof), wallWhite);
      theaterTop.position.y = top;
      theaterTop.castShadow = theaterTop.receiveShadow = true;
      theater.g.add(theaterTop);
    }

    screen.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, toneMapped: false, fog: false }));
    screen.still = screen.mesh.material;
    screen.mesh.position.set(THX, SCREEN.y, SCREEN.z);
    screen.mesh.userData.screen = true;
    theater.g.add(screen.mesh);
    pickables.push(screen.mesh);

  }

  // What the screen shows before a film starts: its still, title, and a way to start.
  function paintScreen(w) {
    const c = makeCanvas(1280, 720), ctx = c.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 1280, 720);
    if (w.image) {
      const iw = w.image.width, ih = w.image.height, s = Math.max(1280 / iw, 720 / ih);
      ctx.drawImage(w.image, (1280 - iw * s) / 2, (720 - ih * s) / 2, iw * s, ih * s);
      const g = ctx.createLinearGradient(0, 0, 0, 720);
      g.addColorStop(0, "rgba(0,0,0,0.25)");
      g.addColorStop(1, "rgba(0,0,0,0.78)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1280, 720);
    }
    ctx.fillStyle = "#fff";
    ctx.font = "600 118px " + SANS;
    spaced(ctx, -0.055 * 118);
    ctx.fillText(w.title, 56, 640);
    ctx.font = "400 20px " + MONO;
    spaced(ctx, 1.2);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText((w.n + "  ·  " + w.year + "  ·  FILM").toUpperCase(), 60, 86);
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff";
    ctx.fillText("PLAY", 1224, 86);
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(1224 - ctx.measureText("PLAY").width - 16, 79, 6, 0, 7);
    ctx.fill();
    const old = screen.textures.get(w);
    if (old) old.dispose();
    screen.textures.set(w, canvasTexture(c));
    showFilm();
  }

  // The console: a white desk with a row of keys, one per field, and a display.
  const consoleKeys = [];
  const hanging = new THREE.Group(); // the well that comes down from the ceiling over the console; like the ceiling, shown only from below
  const lamp = new THREE.SpotLight(0xffffff, 0, 0, 0.1, 0.25, 0); // the sky's light down the well
  const consoleUi = { canvas: makeCanvas(2000, 720), texture: null, led: null };
  const hudKeys = [...stage.querySelectorAll("[data-gx-field]")];
  const FIELDS = hudKeys.map((k) => ({ key: k.dataset.gxField, label: k.firstChild.textContent.trim() }));
  {
    const g = new THREE.Group();
    // The console is a massing too: a plinth, a taller block behind it, a cheek at either side (one
    // high, one low, stepping down), a shelf under the panel's front edge, small steps at its foot,
    // with joints between them. The panel leans on the back block at 45 degrees, its middle about a
    // metre above the steps. x: to the visitor's right; z: towards the visitor.
    const stand = new THREE.Mesh(
      boxes(
        [
          [-1.2, 1.2, 0, 0.62, -0.5, 0.5], // the plinth
          [-1.0, 1.0, 0.66, 0.74, -0.3, 0.38], // a neck on it, set in: a joint all round
          [-0.9, 0.9, 0.74, 0.98, -0.24, 0.16], // what the panel rests on
          [-1.3, 0.8, 0, 1.38, -0.66, -0.24], // the block behind, up to the panel's top edge
          [0.8, 1.42, 0, 1.04, -0.6, -0.3], // and its lower end
          [-1.42, -1.04, 0, 0.92, -0.42, 0.64], // the high cheek
          [-1.42, -1.16, 0.92, 1.1, -0.42, 0.1],
          [1.04, 1.42, 0, 0.44, -0.3, 0.52], // the low cheek, stepping down to the front
          [1.16, 1.42, 0, 0.24, 0.52, 0.72],
          [-1.02, 1.02, 0.52, 0.6, 0.5, 0.64], // the shelf
          [-0.7, 0.3, 0, 0.3, 0.5, 0.66], // steps at the foot
          [-0.7, -0.2, 0, 0.14, 0.66, 0.8],
        ].map(([x0, x1, y0, y1, z0, z1]) => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0])
      ),
      wallWhite
    );
    stand.castShadow = stand.receiveShadow = true;
    const desk = new THREE.Group();
    desk.position.set(0, 1.06, 0.06);
    desk.rotation.x = Math.PI / 4;
    const slabMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.8), wallWhite);
    slabMesh.position.y = -0.05;
    slabMesh.castShadow = slabMesh.receiveShadow = true;
    consoleUi.texture = canvasTexture(consoleUi.canvas);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.72), new THREE.MeshBasicMaterial({ map: consoleUi.texture, ...overlay }));
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.032;
    desk.add(slabMesh, face);
    const keyGeo = new THREE.BoxGeometry(0.15, 0.04, 0.15);
    const keyMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.9 }); // white keys on a black face
    const all = [...FIELDS, { key: "theater", label: "theater" }];
    all.forEach((f, k) => {
      const key = new THREE.Mesh(keyGeo, keyMat);
      key.position.set(-1 + 0.2 + k * 0.32, 0.05, -0.36 + 0.44);
      key.castShadow = true;
      key.userData.key = f;
      desk.add(key);
      consoleKeys.push(key);
      pickables.push(key);
    });
    consoleUi.led = new THREE.Mesh(new THREE.CircleGeometry(0.017, 24), new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }));
    consoleUi.led.rotation.x = -Math.PI / 2;
    consoleUi.led.position.set(0, 0.034, -0.36 + 0.31);
    desk.add(consoleUi.led);
    building = fixed;
    g.add(stand, desk);
    g.position.set(CON.x, CON.y + DAIS.n * DAIS.rise, CON.z - 0.35);

    // the steps under it
    const block = cells[MID * N + MID];
    for (let k = 0; k < DAIS.n; k++) {
      const side = M - 2 * k * DAIS.run;
      const m = new THREE.Mesh(new THREE.BoxGeometry(side, DAIS.rise, side), stepMats);
      m.position.y = (k + 0.5) * DAIS.rise;
      m.castShadow = m.receiveShadow = true;
      m.userData.floor = true;
      block.g.add(m);
      pickables.push(m);
    }
    // Over it the ceiling comes down: the four beams around the console's coffer go on down as the
    // walls of a square well, as thick as the beams and exactly over the steps, open at the top like
    // every other coffer. The sky's light falls straight down it onto the console (`lamp`, far above
    // the ceiling, so the well's walls shape its light), and the air under the well is lit.
    {
      // The walls hang from the underside of the beams (not from the ceiling: for the beams' depth
      // wall and beam would be the same surface twice, which flickers), and the east and west ones
      // stop short of the north and south ones instead of running through them.
      const foot = CON.y + DAIS.n * DAIS.rise, tall = CEIL - 1.7 - WELL;
      for (const d of DIRS) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(d.x ? 0.6 : M + 0.6, tall, d.x ? M - 0.6 : 0.6), wallWhite);
        m.position.set((d.x * M) / 2, WELL + tall / 2, (d.z * M) / 2);
        m.castShadow = m.receiveShadow = true;
        m.userData.wall = true;
        hanging.add(m);
        pickables.push(m);
      }
      // (the lit air under the well is measured with the rest, in `scatter`: as a mesh of its own its
      // edges stood a little off the well's walls)
      hanging.position.set(CON.x, 0, CON.z);
      scene.add(hanging);
      lamp.position.set(CON.x, CEIL + 34, CON.z);
      lamp.target.position.set(CON.x, foot, CON.z);
      lamp.angle = Math.atan(3.4 / 34);
      lamp.penumbra = 0.25;
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(1024, 1024);
      lamp.shadow.camera.near = 28;
      lamp.shadow.camera.far = 62;
      lamp.shadow.bias = -0.0001;
      scene.add(lamp, lamp.target);
    }
    scene.add(g);
    stand.userData.console = slabMesh.userData.console = true;
    pickables.push(stand, slabMesh);
    wall(CON.x, CON.z - 0.3, 1.5, 0.8);
  }

  function paintConsole() {
    const c = consoleUi.canvas, ctx = c.getContext("2d");
    // the sloped face is one black panel: what can be seen of the console from the way in
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, c.width, c.height);
    // display
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(120, 70, 1010, 190);
    const shown = standing().length;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#fff";
    // the field's name, from the left of the display and small enough to leave the count its room
    // (textAlign is still "center" from the key names of the last time this was painted)
    ctx.textAlign = "left";
    const name = theaterShow ? "theater" : fieldLabel(field);
    let px = 84;
    do {
      ctx.font = "600 " + px + "px " + SANS;
      spaced(ctx, -0.045 * px);
      px -= 4;
    } while (ctx.measureText(name).width > 660 && px > 40);
    ctx.fillText(name, 160, 196);
    ctx.textAlign = "right";
    ctx.font = "400 30px " + MONO;
    spaced(ctx, 1.5);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(String(shown).padStart(2, "0") + " / " + String(total).padStart(2, "0"), 1090, 190);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "400 26px " + SANS;
    spaced(ctx, 2);
    ctx.fillText("CONSOLE", 1230, 110);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillText("PRESS A KEY: THE MUSEUM WILL REBUILD", 1230, 150);
    // key names
    ctx.textAlign = "center";
    ctx.font = "400 27px " + SANS;
    spaced(ctx, 0);
    consoleKeys.forEach((key) => {
      const f = key.userData.key, x = (key.position.x + 1) * 1000;
      const on = f.key === (theaterShow ? "theater" : field);
      ctx.fillStyle = on ? "#fff" : "rgba(255,255,255,0.6)";
      const words = f.label.split(" ");
      words.forEach((wd, k) => ctx.fillText(wd, x, 608 + k * 32));
      if (on) consoleUi.led.position.x = key.position.x;
    });
    consoleUi.texture.needsUpdate = true;
  }

  // floor marks: where a click would take you, and where you are going
  const ringGeo = new THREE.RingGeometry(0.17, 0.2, 56);
  const reticle = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x000000, ...overlay, opacity: 0.55 }));
  const marker = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x000000, ...overlay }));
  for (const m of [reticle, marker]) {
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.014;
    m.visible = false;
    m.renderOrder = 2;
    scene.add(m);
  }

  // ------------------------------------------------------------------ arrangement
  let field = "all", theaterShow = false; // theaterShow: the museum is laid out as a road to the theater
  const fieldLabel = (key) => (FIELDS.find((f) => f.key === key) || FIELDS[0]).label;
  const inField = (w) => field === "all" || w.fields.includes(field);
  // the works on the walls right now, in index order
  const standing = () => works.filter((w) => w.slot);

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t) => t * t * t;

  let obstacles = [], limits = BOUNDS, settled = 0.3, labelsDue = 0;

  function place(p) {
    p.g.position.y = -(1 - p.up) * (p.h - 0.012);
    if (p === theater && theaterTop) theaterTop.scale.y = Math.max(0.001, p.up);
  }

  const seconds = (p) => 0.75 + p.h * 0.075; // how long a part takes to go down or come up

  const shows = new Map();
  function showFor(key) {
    if (theaterShow) return theRoad || (theRoad = road());
    if (key === "all") return base;
    if (!shows.has(key)) shows.set(key, citadel(hung.filter((w) => w.fields.includes(key)).slice(0, ROOM), key));
    return shows.get(key);
  }

  // Send every block to its height in the show for this field, and rehang: panels turn away,
  // what must go down goes down from the edges inwards, what must come up comes up after it
  // (a field's towers one by one, clockwise), the steps come out, the new hang turns in.
  // Where a sound at (x, z) is for the visitor: to the left or right, and how near (1 beside them).
  // Seen as a model from outside, everything is in the middle and at one distance.
  let audible = false, stride = 0, climbed = 0, leftFoot = false, inTheater = false;
  function heard(x, z) {
    if (mode !== "walk") return { pan: 0, near: 0.6 };
    const dx = x - pose.x, dz = z - pose.z, d = Math.hypot(dx, dz);
    return { pan: d > 0.01 ? ((dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw)) / d) * Math.min(1, d / 8) * 0.8 : 0, near: 1 / (1 + d / 14) };
  }

  function arrange(instant) {
    stale();
    const P = showFor(field), plan = new Map(P.hang);
    obstacles = P.theater ? [...fixed.boxes, ...theater.boxes] : fixed.boxes;
    if (P !== base || instant) for (const m of labels) m.visible = P === base;
    let end = 0.3;
    for (const c of cells) {
      if (!c.g) continue;
      const want = P.lv[c.k] * U, dark = P.dark[c.k], move = Math.abs(want - c.h);
      c.solid = P.solid[c.k];
      c.crownWant = c.solid ? 1 : 0;
      c.want = want;
      c.darkWant = dark;
      if (instant) {
        c.h = want;
        c.dark = dark;
        c.crownUp = c.crownWant;
        c.anim = null;
        placeCell(c);
        continue;
      }
      if (move < 0.001 && dark === c.dark && c.crownUp === c.crownWant) {
        c.anim = null;
        continue;
      }
      const far = Math.abs(c.i - MID) + Math.abs(c.j - MID);
      const delay = P.first && P.first.has(c.k) ? 0.2 : want < c.h - 0.001 ? 0.25 + 0.07 * (2 * MID - far) : move < 0.001 ? 0.25 : P.rise && P.rise.has(c.k) ? 1.1 + P.rise.get(c.k) * 0.09 : 1.25 + 0.06 * far;
      c.anim = { t: -delay, from: c.h, darkFrom: c.dark, crownFrom: c.crownUp, dur: 0.7 + move * 0.09, rank: P.rise && P.rise.has(c.k) ? P.rise.get(c.k) : -1, of: P.rise ? P.rise.size : 0 };
      end = Math.max(end, delay + c.anim.dur);
    }
    theater.want = P.theater ? 1 : 0;
    if (instant) {
      theater.up = theater.want;
      theater.anim = null;
      place(theater);
    } else if (theater.up !== theater.want) {
      const delay = theater.want ? 1.2 : 0.3;
      theater.anim = { t: -delay, from: theater.up, dur: seconds(theater) };
      end = Math.max(end, delay + seconds(theater));
    }
    let after = end;
    for (const s of stairs) {
      s.want = P.stairs.includes(s) ? 1 : 0;
      if (instant) {
        s.up = s.want;
        s.anim = null;
        placeStair(s);
      } else if (s.up !== s.want) {
        const delay = s.want ? Math.max(0.3, end - 0.5) : 0;
        s.anim = { t: -delay, from: s.up, dur: s.want ? 0.7 : 0.45 };
        after = Math.max(after, delay + s.anim.dur);
      }
    }
    // beams and cubes: back into the towers at once, out again when everything stands
    extras.forEach((e, k) => {
      e.want = e.show === P ? 1 : 0;
      if (instant) {
        e.up = e.want;
        e.anim = null;
        placeExtra(e);
      } else if (e.up !== e.want) {
        const delay = e.want ? end - 0.5 + (k % 40) * 0.02 : (k % 40) * 0.008;
        e.anim = { t: -delay, from: e.up, dur: e.want ? 0.55 : 0.32 };
        after = Math.max(after, delay + e.anim.dur);
      }
    });
    settled = after;
    labelsDue = P === base && !instant ? settled - 0.3 : 0;

    // the hang
    works.forEach((w) => (w.slot = null));
    let k = 0;
    for (const q of slots) {
      const w = plan.get(q) || null;
      if (w) w.slot = q;
      q.want = w;
      if (instant) {
        q.anim = null;
        q.turn.scale.x = 1;
        show(q, w);
      } else if (q.work !== w) {
        // a work turns in while its own block is still coming up (about half way), riding it; not after
        // the whole museum has settled, which left the walls bare for seconds
        const a = q.cell.anim, due = a ? Math.max(0.35, -a.t + a.dur * 0.45) : 0.35 + (k % 5) * 0.05;
        k++;
        q.anim = { t: 0, at: w ? due : 0, hidden: !q.work };
      }
    }
  }

  function moveParts(dt) {
    if (parts.some((p) => p.anim) || cells.some((c) => c.anim) || stairs.some((f) => f.anim) || extras.some((e) => e.anim)) stale();
    if (labelsDue > 0 && (labelsDue -= dt) <= 0) for (const m of labels) m.visible = true;
    for (const p of parts) {
      const a = p.anim;
      if (!a) continue;
      a.t += dt;
      if (a.t < 0) continue;
      const r = Math.min(1, a.t / a.dur);
      p.up = a.from + (p.want - a.from) * ease(r);
      if (r >= 1) {
        p.anim = null;
        if (audible) sound.block(false, 0, 0, mode === "walk" ? 0.8 : 0.6); // the theater has come to rest
      }
      place(p);
    }
    let mover = null, movers = 0;
    for (const c of cells) {
      const a = c.anim;
      if (!a) continue;
      a.t += dt;
      // a field's towers each sound their note, one after another up the scale, 0.3 s into their rise.
      // (On arrival, about 1.4 s in, the run came late; 0.85 s before the rise, too early: the user
      // asked for half way between.)
      if (audible && a.rank >= 0 && !a.sung && a.t >= 0.3 && c.want > a.from + 0.5) {
        a.sung = true;
        const at = heard(c.x, c.z);
        sound.rise(a.rank, a.of, at.pan, at.near);
      }
      if (a.t < 0) continue;
      if (audible && !a.slid && Math.abs(c.want - a.from) > 0.5) {
        // a block sets off: it slides in its shaft like a drawer (not every one is heard: see slide)
        a.slid = true;
        const at = heard(c.x, c.z);
        sound.slide(a.dur, at.pan, at.near, c.want < a.from);
      }
      const r = Math.min(1, a.t / a.dur), e = ease(r);
      c.h = a.from + (c.want - a.from) * e;
      c.dark = a.darkFrom + (c.darkWant - a.darkFrom) * e;
      c.crownUp = a.crownFrom + (c.crownWant - a.crownFrom) * e;
      if (r >= 1) {
        c.anim = null;
        // one that sank comes to rest with a thump
        if (audible && c.want < a.from - 0.5) {
          const at = heard(c.x, c.z);
          sound.block(false, c.want, at.pan, at.near);
        }
      } else if (Math.abs(c.want - a.from) > 0.5 && Math.random() * ++movers < 1) mover = c; // one of those moving, any of them as likely
      placeCell(c);
    }
    // The gear train: it runs for as long as any block is moving (the user's wish; at first each block
    // knocked once, on arriving). Each tick takes its place and its pitch from one of the blocks
    // moving just then.
    if (audible && mover) {
      const at = heard(mover.x, mover.z);
      sound.clatter(mover.h, at.pan, at.near);
    }
    // and the rubbing of the blocks in their shafts, for as long as any moves, stronger the more of
    // them do (called every frame, with 0 when all is still, so that it dies away)
    {
      const at = mover && audible ? heard(mover.x, mover.z) : null;
      sound.moving(at ? Math.min(1, Math.sqrt(movers / 8)) * (0.6 + 0.4 * at.near) : 0, at ? at.pan * 0.5 : 0);
    }
    for (const s of stairs) {
      const a = s.anim;
      if (!a) continue;
      a.t += dt;
      if (a.t < 0) continue;
      if (audible && s.want && !a.drawn) {
        // a flight of steps slides out of its block like a drawer
        a.drawn = true;
        const at = heard(s.cell.x, s.cell.z);
        sound.drawer(a.dur, at.pan, at.near);
      }
      const r = Math.min(1, a.t / a.dur);
      s.up = a.from + (s.want - a.from) * easeOut(r);
      if (r >= 1) {
        s.anim = null;
        if (audible && s.want) {
          const at = heard(s.cell.x, s.cell.z);
          sound.block(true, 2 * U, at.pan, at.near);
        }
      }
      placeStair(s);
    }
    for (const e of extras) {
      const a = e.anim;
      if (!a) continue;
      a.t += dt;
      if (a.t < 0) continue;
      const r = Math.min(1, a.t / a.dur);
      e.up = a.from + (e.want - a.from) * (e.want ? easeOut(r) : easeIn(r));
      if (r >= 1) e.anim = null;
      placeExtra(e);
    }
  }

  function turnPanels(dt) {
    for (const s of slots) {
      const a = s.anim;
      if (!a) continue;
      a.t += dt;
      if (!a.hidden) {
        // turn away
        const r = Math.min(1, a.t / 0.24);
        s.turn.scale.x = Math.max(0.001, 1 - easeIn(r));
        if (r >= 1) {
          a.hidden = true;
          show(s, null);
        }
      } else if (!s.want) s.anim = null;
      else if (a.t >= a.at) {
        // turn in with the new work
        if (s.work !== s.want) {
          show(s, s.want);
          if (audible) {
            const at = heard(s.x, s.z);
            sound.flip(at.pan, at.near);
          }
        }
        const r = Math.min(1, (a.t - a.at) / 0.42);
        s.turn.scale.x = Math.max(0.001, easeOut(r));
        if (r >= 1) s.anim = null;
      }
    }
  }

  // ------------------------------------------------------------------ walking
  // Push a point out of every obstacle it is nearer to than rad. Returns true if it was touching one.
  function collide(p, rad) {
    let hit = false;
    for (const o of obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z;
      if (Math.abs(dx) + Math.abs(dz) > o.hw + o.hd + rad + 1) continue;
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const nx = Math.max(-o.hw, Math.min(o.hw, lx)), nz = Math.max(-o.hd, Math.min(o.hd, lz));
      let ox = lx - nx, oz = lz - nz;
      const d = Math.hypot(ox, oz);
      if (d >= rad) continue;
      hit = true;
      if (d > 1e-6) {
        lx = nx + (ox / d) * rad;
        lz = nz + (oz / d) * rad;
      } else if (o.hw - Math.abs(lx) < o.hd - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (o.hw + rad);
      else lz = (lz < 0 ? -1 : 1) * (o.hd + rad);
      p.x = o.x + lx * c + lz * s;
      p.z = o.z - lx * s + lz * c;
    }
    return hit;
  }

  // Can someone who stands at height h0 be at p? Not inside a tower, not up or down more than a
  // step at once (so terraces have edges without rails), and not with a shoulder in a wall.
  const AROUND = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.28, 0.28], [-0.28, 0.28], [0.28, -0.28], [-0.28, -0.28]];
  function canStand(p, h0) {
    const c = cellAt(p.x, p.z);
    if (c && c.solid) return false;
    const h = ground(p);
    if (Math.abs(h - h0) > 0.3) return false;
    for (const [ox, oz] of AROUND) {
      const q = { x: p.x + ox, z: p.z + oz }, n = cellAt(q.x, q.z);
      if ((n && n.solid) || ground(q) > h + 0.75) return false;
    }
    return true;
  }

  function clearPath(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(d / 0.2));
    let h = ground(a);
    for (let k = 1; k <= steps; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
      if (collide(p, 0.3) || !canStand(p, h)) return false;
      h = ground(p);
    }
    return true;
  }

  const walkFov = () => (camera.aspect < 1 ? 76 : 60);
  const START = () => ({ x: 0, y: EYE, z: 22.2, yaw: 0, pitch: 0.1, fov: walkFov(), fogN: 12, fogF: 135 });
  const pose = { x: 0, y: 30, z: 60, yaw: 0, pitch: -0.5, fov: 30, fogN: 60, fogF: 200 };
  const vel = { x: 0, z: 0 };
  const keys = new Set();
  let mode = "model"; // "model": seen from above, in the page. "walk": inside.
  let tween = null, walkTo = null, orbit = 0.42, focus = null, filmIndex = 0, playing = false;

  // The hall as a model: a slow turn around it, from above.
  function modelPose() {
    const a = orbit, asp = camera.aspect, D = 120 * Math.pow(Math.max(1, 1.5 / asp), 0.6), el = 0.74;
    const tx = 0, tz = 0, ty = -3;
    const x = tx + Math.sin(a) * Math.cos(el) * D, z = tz + Math.cos(a) * Math.cos(el) * D, y = ty + Math.sin(el) * D;
    return { x, y, z, yaw: Math.atan2(x - tx, z - tz), pitch: -Math.atan2(y - ty, Math.hypot(x - tx, z - tz)), fov: 30, fogN: D * 1.7, fogF: D * 4.2 };
  }

  const turn = (from, to) => from + ((((to - from + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

  function fly(to, seconds, done) {
    walkTo = null;
    marker.visible = false;
    vel.x = vel.z = 0;
    const target = { ...START(), ...to };
    // a glide along the floor keeps to the floor: up and down the steps on its way
    const follow = to.y === undefined && mode === "walk" && Math.abs(pose.y - EYE - ground(pose)) < 0.6;
    if (follow) delete target.y;
    else if (to.y === undefined) target.y = EYE + ground(target);
    tween = { from: { ...pose }, to: target, t: 0, dur: still ? 0.01 : seconds, done, follow };
    tween.to.yaw = turn(pose.yaw, tween.to.yaw);
  }

  // Go somewhere: glide if the way is clear and short, otherwise a white dip covers the jump.
  const dip = stage.querySelector(".gx-dip");
  function go(to, done) {
    stopFilm();
    const d = Math.hypot(to.x - pose.x, to.z - pose.z);
    if (!still && d < 26 && clearPath(pose, to)) {
      if (d > 2) sound.glide();
      return fly(to, Math.min(1.7, 0.55 + d * 0.07), done);
    }
    jump(to, done);
  }

  function jump(to, done) {
    tween = { hold: true };
    sound.jump();
    dip.classList.add("is-on");
    setTimeout(() => {
      Object.assign(pose, START(), to);
      if (to.y === undefined) pose.y = EYE + ground(pose);
      vel.x = vel.z = 0;
      walkTo = null;
      marker.visible = false;
      tween = null;
      dip.classList.remove("is-on");
      if (done) done();
    }, 200);
  }

  function viewOf(w) {
    const s = w.slot;
    const d = Math.min(s.depth * M - 0.7, Math.max(3.7, 1.75 / (Math.tan(THREE.MathUtils.degToRad(walkFov() / 2)) * camera.aspect)));
    return { x: s.x + s.n.x * d, z: s.z + s.n.z * d, yaw: s.rot, pitch: 0.02 };
  }

  function goWork(w) {
    if (!w || !w.slot) return;
    setFocus(w);
    go(viewOf(w));
  }

  const consolePose = { x: CON.x, z: CON.z + 1.6, yaw: 0, pitch: -0.2 };
  const atConsole = () => Math.hypot(pose.x - CON.x, pose.z - CON.z) < 4.2 && Math.abs(pose.y - EYE - ground(pose)) < 0.5 && ground(pose) > CON.y - 0.1;
  const insideTheater = (p) => p.x > TH.x0 && p.x < TH.x1 && p.z > TH.z0 && p.z < TH.z1;

  // ------------------------------------------------------------------ the theater
  function showFilm() {
    const w = films[filmIndex];
    if (!w) return;
    const t = screen.textures.get(w);
    screen.mesh.material = playing ? screen.dark : screen.still;
    if (t && screen.still.map !== t) {
      screen.still.map = t;
      screen.still.color.set(0xffffff);
      screen.still.needsUpdate = true;
    }
  }

  // The camera on the screen's axis, far enough back for the whole picture.
  function seat() {
    const tan = Math.tan(THREE.MathUtils.degToRad(walkFov() / 2));
    const d = Math.min(TH.z1 - 0.9 - SCREEN.z, Math.max(SCREEN.w / 2 / 0.84 / (tan * camera.aspect), SCREEN.h / 2 / 0.72 / tan));
    return { x: THX, y: SCREEN.y, z: SCREEN.z + d, yaw: 0, pitch: 0 };
  }

  const filmBox = stage.querySelector(".gx-film");
  function playFilm(w) {
    if (w && films.includes(w)) filmIndex = films.indexOf(w);
    const film = films[filmIndex];
    if (!film) return;
    showFilm();
    setFocus(film);
    go(seat(), () => {
      playing = true;
      sound.film(true);
      showFilm();
      const f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(film.film) + "?rel=0&playsinline=1&autoplay=1";
      f.title = film.title;
      f.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
      f.allowFullscreen = true;
      filmBox.replaceChildren(f);
      filmBox.hidden = false;
      stage.classList.add("is-playing");
      layFilm();
      renderCard();
    });
  }

  function stopFilm() {
    if (!playing) return;
    playing = false;
    sound.film(false);
    filmBox.hidden = true;
    stage.classList.remove("is-playing");
    filmBox.replaceChildren();
    showFilm();
    renderCard();
  }

  // Keep the player exactly over the screen as drawn.
  const corner = new THREE.Vector3();
  function layFilm() {
    const w = stage.clientWidth, h = stage.clientHeight;
    corner.set(THX - SCREEN.w / 2, SCREEN.y + SCREEN.h / 2, SCREEN.z).project(camera);
    const x0 = (corner.x + 1) / 2 * w, y0 = (1 - corner.y) / 2 * h;
    corner.set(THX + SCREEN.w / 2, SCREEN.y - SCREEN.h / 2, SCREEN.z).project(camera);
    const x1 = (corner.x + 1) / 2 * w, y1 = (1 - corner.y) / 2 * h;
    Object.assign(filmBox.style, { left: x0 + "px", top: y0 + "px", width: x1 - x0 + "px", height: y1 - y0 + "px" });
  }

  // The theater key: the museum is rebuilt as a road to the theater, and the visitor, at the
  // console, is turned to face it. They walk it themselves (walking them down it was tried and not wanted).
  const theaterKey = stage.querySelector("[data-gx-theater]");
  const syncKeys = () => {
    hudKeys.forEach((k) => k.setAttribute("aria-pressed", !theaterShow && k.dataset.gxField === field ? "true" : "false"));
    theaterKey.setAttribute("aria-pressed", theaterShow ? "true" : "false");
  };
  let trip = 0;
  function goTheater() {
    if (mode !== "walk") return open(() => goTheater());
    if (tween && tween.hold) return;
    trip++;
    // the way the road goes: down the steep flight on the console's west side. Seen from where the
    // visitor stands if they are at the console (they are only turned, not moved), else from before it.
    const from = atConsole() ? pose : consolePose;
    const look = { x: from.x, z: from.z, yaw: Math.atan2(4 * M + from.x, from.z - M), pitch: -0.14 };
    if (!theaterShow) {
      theaterShow = true;
      if (field !== "all") {
        field = "all";
        document.dispatchEvent(new CustomEvent("index:field", { detail: field }));
      }
      syncKeys();
      audible = true;
      arrange(still);
      if (!still) sound.rebuild(settled, "theater");
      paintConsole();
    }
    // no walking for the visitor: only stand them at the console (if they are elsewhere) and turn them to the road
    if (atConsole()) fly(look, 1.1);
    else jump(look);
  }

  // ------------------------------------------------------------------ the console's filter
  function setField(next, o = {}) {
    if (!FIELDS.some((f) => f.key === next)) next = "all";
    if (next === field && !o.force && !theaterShow) return;
    theaterShow = false;
    trip++;
    field = next;
    syncKeys();
    // heard when it is chosen here (the console, the keys over the stage, the keyboard) or by someone
    // inside; a filter set in the index below, with the museum only a model up the page, is silent
    audible = !(o.instant || still) && (!o.fromIndex || mode === "walk");
    arrange(o.instant || still);
    if (audible) sound.rebuild(settled, field === "all" ? "all" : "field");
    paintConsole();
    if (focus && !standing().includes(focus)) setFocus(null);
    if (!o.fromIndex) document.dispatchEvent(new CustomEvent("index:field", { detail: field }));
    // Someone at the console stays exactly where they stand (they were once walked to one fixed spot
    // on every key: not wanted). Only someone elsewhere in the museum is brought to it, because the
    // floor they are on may be about to go.
    if (mode === "walk" && !o.instant && !o.stay && !atConsole()) go(consolePose);
  }

  hudKeys.forEach((k) =>
    k.addEventListener("click", () => {
      sound.start();
      sound.key(k.dataset.gxField);
      setField(k.getAttribute("aria-pressed") === "true" ? "all" : k.dataset.gxField);
    })
  );
  theaterKey.addEventListener("click", () => {
    sound.start();
    sound.key("theater");
    goTheater();
  });
  // the index answering what was just sent to it is not a new choice
  document.addEventListener("index:set", (e) => e.detail !== field && setField(e.detail, { fromIndex: true }));

  // ------------------------------------------------------------------ the card
  const card = stage.querySelector(".gx-card");
  const cardEl = {
    n: card.querySelector(".gx-card-n"),
    title: card.querySelector(".gx-card-title"),
    topics: card.querySelector(".gx-card-topics"),
    open: card.querySelector("[data-gx-open]"),
    play: card.querySelector("[data-gx-play]"),
    playLabel: card.querySelector("[data-gx-play-label]"),
  };

  function setFocus(w) {
    if (w === focus) return;
    focus = w;
    if (w && mode === "walk") sound.arrive();
    renderCard();
  }

  function renderCard() {
    const w = focus;
    card.hidden = !w;
    if (!w) return;
    cardEl.n.textContent = w.n + " · " + w.year;
    cardEl.title.textContent = w.title;
    cardEl.title.href = cardEl.open.href = w.href;
    cardEl.topics.textContent = w.topics;
    cardEl.open.firstChild.textContent = w.film ? "about the film " : w.live ? "open and play " : "open project ";
    cardEl.play.hidden = !w.film;
    cardEl.playLabel.textContent = playing ? "stop" : "play film";
  }

  function step(by) {
    const inTheater = insideTheater(pose);
    const list = inTheater ? films : standing();
    if (!list.length) return;
    const at = list.indexOf(focus);
    const next = list[(at < 0 ? (by > 0 ? 0 : list.length - 1) : at + by + list.length) % list.length];
    if (inTheater) {
      const was = playing;
      stopFilm();
      filmIndex = films.indexOf(next);
      showFilm();
      setFocus(next);
      if (was) playFilm(next);
    } else goWork(next);
  }

  card.querySelector("[data-gx-prev]").addEventListener("click", () => (sound.tick(), step(-1)));
  card.querySelector("[data-gx-next]").addEventListener("click", () => (sound.tick(), step(1)));
  for (const el of stage.querySelectorAll(".gx-top button, .gx-card button, .gx-card a")) el.addEventListener("pointerenter", () => mode === "walk" && sound.hover());
  cardEl.play.addEventListener("click", () => (playing ? stopFilm() : playFilm(focus)));

  // Which work is the visitor standing in front of?
  function lookAround() {
    if (tween) return;
    if (insideTheater(pose)) return setFocus(films[filmIndex] || null);
    const fx = -Math.sin(pose.yaw), fz = -Math.cos(pose.yaw);
    let best = null, bestD = 9.5;
    for (const w of standing()) {
      const s = w.slot;
      if (s.anim) continue;
      const vx = pose.x - s.x, vz = pose.z - s.z, d = Math.hypot(vx, vz);
      if (d >= bestD || d < 0.01 || Math.abs(pose.y - EYE - s.y) > 0.6) continue;
      if ((vx * s.n.x + vz * s.n.z) / d < 0.45) continue; // too far to the side
      if ((-vx * fx - vz * fz) / d < 0.82) continue; // not looking at it
      if (!clearPath(pose, { x: s.x + s.n.x * 0.8, z: s.z + s.n.z * 0.8 })) continue; // a wall is in the way
      best = w;
      bestD = d;
    }
    setFocus(best);
  }

  // ------------------------------------------------------------------ in and out
  const hint = stage.querySelector(".gx-hint");
  hint.textContent = coarse ? "drag to look · tap a place or a work to go there" : "drag to look · W A S D to walk · click a place or a work to go there · esc to leave";
  let hintTimer = 0;

  function open(then) {
    if (mode === "walk") return;
    mode = "walk";
    sound.start();
    sound.enter();
    stage.classList.add("is-open");
    stage.classList.remove("has-cursor");
    document.documentElement.classList.add("gx-lock");
    resize();
    videos.forEach((v) => v.play().catch(() => {}));
    canvas.focus({ preventScroll: true });
    hint.classList.add("is-on");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove("is-on"), 9000);
    fly(START(), 1.9, then); // always in by the way in, facing the steps and the console
  }

  function close() {
    if (mode !== "walk") return;
    stopFilm();
    sound.leave();
    mode = "model";
    keys.clear();
    setFocus(null);
    reticle.visible = false;
    stage.classList.remove("is-open", "is-dark", "has-cursor", "is-dragging");
    document.documentElement.classList.remove("gx-lock");
    hint.classList.remove("is-on");
    resize();
    fly(modelPose(), 1.4);
  }

  stage.querySelector("[data-gx-enter]").addEventListener("click", () => open());
  stage.querySelector("[data-gx-exit]").addEventListener("click", close);

  // sound on / off, remembered
  const soundKey = stage.querySelector("[data-gx-sound]");
  const paintSound = () => {
    if (!soundKey) return;
    soundKey.setAttribute("aria-pressed", sound.enabled ? "true" : "false");
    soundKey.firstElementChild.textContent = sound.enabled ? "on" : "off";
  };
  const toggleSound = () => {
    sound.start();
    sound.setEnabled(!sound.enabled);
    paintSound();
  };
  if (soundKey) soundKey.addEventListener("click", toggleSound);
  paintSound();

  // ------------------------------------------------------------------ pointer
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const cursor = stage.querySelector(".gx-cursor"), cursorLabel = cursor.firstElementChild;
  let drag = null, hoverXY = null;

  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (!hit || hit.object.userData.wall) return null;
    const u = hit.object.userData;
    // a block: its top is a floor, unless it is a tower; its sides are walls
    if (u.cell) return hit.face.normal.y > 0.5 && !u.cell.solid ? { floor: true, point: hit.point } : null;
    if (u.slot) return u.slot.work && !u.slot.anim ? { work: u.slot.work, point: hit.point } : null;
    return { ...u, point: hit.point };
  }

  function hover() {
    if (!hoverXY) return;
    const e = hoverXY;
    hoverXY = null;
    const r = stage.getBoundingClientRect();
    cursor.style.transform = "translate(" + (e.clientX - r.left) + "px," + (e.clientY - r.top) + "px)";
    let label = "";
    reticle.visible = false;
    if (mode !== "walk") label = "enter";
    else if (!drag && !tween) {
      const hit = pick(e);
      if (hit && hit.work) label = "view";
      else if (hit && hit.key) label = hit.key.label.split(" ")[0];
      else if (hit && hit.console) label = "console";
      else if (hit && hit.screen) label = playing ? "" : "play";
      else if (hit && hit.floor && !playing) {
        reticle.position.set(hit.point.x, ground(hit.point) + 0.014, hit.point.z);
        reticle.material.color.set(insideTheater(hit.point) ? 0xffffff : 0x000000);
        reticle.visible = true;
      }
    }
    if (label && mode === "walk" && (!stage.classList.contains("has-cursor") || label !== cursorLabel.textContent)) sound.hover();
    cursorLabel.textContent = label || cursorLabel.textContent;
    stage.classList.toggle("has-cursor", !!label);
  }

  canvas.addEventListener("pointermove", (e) => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6 && mode === "walk" && !tween && !playing) {
        // a mouse steers the view (drag right looks right), and faster; a finger pulls the picture along
        const touch = e.pointerType === "touch";
        const k = (THREE.MathUtils.degToRad(camera.fov) / stage.clientHeight) * (touch ? 1.15 : 2.5);
        const dir = touch ? 1 : -1;
        pose.yaw += dx * k * dir;
        pose.pitch = Math.max(-1.1, Math.min(1.1, pose.pitch + dy * k * dir));
        if (walkTo) walkTo.turn = false;
        stage.classList.add("is-dragging");
        stage.classList.remove("has-cursor");
        reticle.visible = false;
      }
      return;
    }
    if (e.pointerType === "mouse") hoverXY = e;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    if (mode === "walk") {
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
    stage.classList.add("is-pressed");
  });

  const release = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const click = e.type === "pointerup" && drag.moved <= 6 && performance.now() - drag.t < 600;
    drag = null;
    stage.classList.remove("is-pressed", "is-dragging");
    if (!click) return;
    if (mode !== "walk") return open();
    if (tween) return;
    const hit = pick(e);
    if (!hit) return;
    if (hit.work) goWork(hit.work);
    else if (hit.key) pressKey(hit.key);
    else if (hit.console) go(consolePose);
    else if (hit.screen) playing ? stopFilm() : playFilm();
    else if (hit.floor) {
      stopFilm();
      const p = { x: Math.max(limits.x0, Math.min(limits.x1, hit.point.x)), z: Math.max(limits.z0, Math.min(limits.z1, hit.point.z)) };
      collide(p, 0.45);
      const there = cellAt(p.x, p.z);
      if (there && there.solid) return;
      // another level, or something in the way: a jump
      if (!clearPath(pose, p)) return jump({ x: p.x, z: p.z, yaw: pose.yaw, pitch: pose.pitch });
      walkTo = { ...p, turn: true, stuck: 0 };
      marker.position.set(p.x, ground(p) + 0.014, p.z);
      marker.material.color.set(insideTheater(p) ? 0xffffff : 0x000000);
      marker.visible = true;
    }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    hoverXY = null;
    reticle.visible = false;
    stage.classList.remove("has-cursor");
  });

  function pressKey(f) {
    const key = consoleKeys.find((k) => k.userData.key === f);
    if (key) key.userData.press = 1;
    sound.start();
    sound.key(f.key);
    if (f.key === "theater") return goTheater();
    setField(f.key === field ? "all" : f.key);
  }

  // the plan: click to jump
  const map = stage.querySelector(".gx-map"), mapCtx = map.getContext("2d");
  map.addEventListener("click", (e) => {
    if (mode !== "walk" || (tween && tween.hold)) return;
    const r = map.getBoundingClientRect();
    const p = {
      x: MAP.x0 + ((e.clientX - r.left) / r.width) * (MAP.x1 - MAP.x0),
      z: MAP.z0 + ((e.clientY - r.top) / r.height) * (MAP.z1 - MAP.z0),
    };
    p.x = Math.max(limits.x0, Math.min(limits.x1, p.x));
    p.z = Math.max(limits.z0, Math.min(limits.z1, p.z));
    collide(p, 0.5);
    const there = cellAt(p.x, p.z);
    if (there && there.solid) return;
    stopFilm();
    jump({ x: p.x, z: p.z, yaw: pose.yaw, pitch: 0 });
  });

  function drawMap() {
    const dpr = Math.min(devicePixelRatio || 1, 2), cw = map.clientWidth, ch = map.clientHeight;
    if (!cw) return;
    if (map.width !== Math.round(cw * dpr)) {
      map.width = Math.round(cw * dpr);
      map.height = Math.round(ch * dpr);
    }
    const s = cw / (MAP.x1 - MAP.x0), X = (x) => (x - MAP.x0) * s, Z = (z) => (z - MAP.z0) * s;
    const dark = stage.classList.contains("is-dark"), ink = dark ? "255,255,255" : "0,0,0";
    const c = mapCtx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    c.fillStyle = dark ? "rgba(10,10,10,0.9)" : "rgba(245,245,245,0.9)";
    c.fillRect(0, 0, cw, ch);
    c.lineCap = "butt";
    for (const b of cells) {
      if (!b.g) continue;
      // towers in ink (a faint square where one has gone down), terraces a shade per level
      const a = b.solid ? 0.2 + 0.7 * Math.min(1, b.h / (3 * U)) : Math.max(b.dark * 0.14, Math.min(0.24, (b.h / U) * 0.07));
      if (a < 0.01) continue;
      c.fillStyle = "rgba(" + ink + "," + a + ")";
      c.fillRect(X(b.x - M / 2), Z(b.z - M / 2), M * s + 0.4, M * s + 0.4);
    }
    c.strokeStyle = "rgba(" + ink + ",0.55)";
    c.lineWidth = 1;
    for (const f of stairs) {
      if (f.up < 0.5) continue;
      c.beginPath();
      for (let k = 0; k < 5; k++) {
        const along = (-0.4 + k * 0.2) * M, x = f.cell.x + f.dir.x * along - f.dir.z * f.off, z = f.cell.z + f.dir.z * along + f.dir.x * f.off;
        c.moveTo(X(x + (f.dir.z * f.w) / 2), Z(z - (f.dir.x * f.w) / 2));
        c.lineTo(X(x - (f.dir.z * f.w) / 2), Z(z + (f.dir.x * f.w) / 2));
      }
      c.stroke();
    }
    c.fillStyle = "rgba(" + ink + "," + (0.14 + 0.8 * theater.up) + ")";
    c.fillRect(X(TH.x0), Z(TH.z0), (TH.x1 - TH.x0) * s, (TH.z1 - TH.z0) * s);
    for (const p of slots) {
      if (!p.work) continue;
      const hw = (PIC.w / 2) * s, cx = Math.cos(p.rot) * hw, sz = -Math.sin(p.rot) * hw, ox = p.n.x * 2, oz = p.n.z * 2;
      c.strokeStyle = p.work === focus ? ACCENT : "rgba(" + ink + ",0.6)";
      c.lineWidth = p.work === focus ? 3 : 1.5;
      c.beginPath();
      c.moveTo(X(p.x) + ox - cx, Z(p.z) + oz - sz);
      c.lineTo(X(p.x) + ox + cx, Z(p.z) + oz + sz);
      c.stroke();
    }
    c.strokeStyle = dark ? "#fff" : "#000";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(X(CON.x), Z(CON.z), 3, 0, 7);
    c.stroke();
    {
      const here = cellAt(pose.x, pose.z), z = here ? ZONES[here.j][here.i] : "";
      const name = (theaterShow ? ZONE.t.sign : field !== "all" ? fieldLabel(field) : ZONE[z] ? ZONE[z].sign : "") || "";
      c.fillStyle = dark ? "rgba(10,10,10,0.9)" : "rgba(245,245,245,0.9)";
      c.fillRect(0, ch - 14, cw, 14);
      c.fillStyle = dark ? "#fff" : "#000";
      c.font = "400 8.5px " + MONO;
      c.textBaseline = "alphabetic";
      c.fillText(name.toUpperCase(), 5, ch - 4);
    }
    // you
    const px = X(pose.x), pz = Z(pose.z), fx = -Math.sin(pose.yaw), fz = -Math.cos(pose.yaw);
    c.fillStyle = ACCENT;
    c.beginPath();
    c.moveTo(px + fx * 8, pz + fz * 8);
    c.lineTo(px - fx * 3 - fz * 4.4, pz - fz * 3 + fx * 4.4);
    c.lineTo(px - fx * 3 + fz * 4.4, pz - fz * 3 - fx * 4.4);
    c.closePath();
    c.fill();
  }

  // ------------------------------------------------------------------ keys
  const MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1 };
  addEventListener("keydown", (e) => {
    if (mode !== "walk" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    if (e.code === "Escape") return playing ? stopFilm() : close();
    if (MOVE[e.code]) {
      keys.add(e.code);
      if (!e.code.startsWith("Shift")) {
        stopFilm();
        hint.classList.remove("is-on");
      }
      e.preventDefault();
      return;
    }
    if (e.target.closest && e.target.closest("button, a")) return; // Enter and Space belong to the control
    if (e.code === "KeyE") sound.tick(), step(1);
    else if (e.code === "KeyQ") sound.tick(), step(-1);
    else if (e.code === "KeyM") toggleSound();
    else if (e.code === "KeyT") sound.key("theater"), goTheater();
    else if (e.code === "Enter" && focus) location.href = focus.href;
    else if (e.code === "Space" && focus && focus.film) playing ? stopFilm() : playFilm(focus);
    else if (/^Digit[1-9]$/.test(e.code) && FIELDS[+e.code.slice(5) - 1]) {
      const f = FIELDS[+e.code.slice(5) - 1].key;
      sound.key(f);
      setField(f === field ? "all" : f);
    } else return;
    e.preventDefault();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  // ------------------------------------------------------------------ frame
  function walk(dt) {
    const f = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const s = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const t = (keys.has("ArrowLeft") ? 1 : 0) - (keys.has("ArrowRight") ? 1 : 0);
    pose.yaw += t * 1.9 * dt;
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 8 : 4.4;
    let wx = 0, wz = 0;
    if (f || s) {
      walkTo = null;
      marker.visible = false;
      const fx = -Math.sin(pose.yaw), fz = -Math.cos(pose.yaw), l = Math.hypot(f, s);
      wx = ((fx * f - fz * s) / l) * speed;
      wz = ((fz * f + fx * s) / l) * speed;
    } else if (walkTo) {
      const dx = walkTo.x - pose.x, dz = walkTo.z - pose.z, d = Math.hypot(dx, dz);
      if (d < 0.12 || walkTo.stuck > 0.5) {
        walkTo = null;
        marker.visible = false;
      } else {
        const v = Math.min(speed * 1.25, 1 + d * 3);
        wx = (dx / d) * v;
        wz = (dz / d) * v;
        if (walkTo.turn && d > 1.2) {
          const want = turn(pose.yaw, Math.atan2(-dx, -dz));
          pose.yaw += (want - pose.yaw) * Math.min(1, dt * 2.6);
          pose.pitch += (0 - pose.pitch) * Math.min(1, dt * 2);
        }
      }
    }
    const k = 1 - Math.exp(-dt * 11);
    vel.x += (wx - vel.x) * k;
    vel.z += (wz - vel.z) * k;
    const before = { x: pose.x, z: pose.z }, h0 = ground(pose);
    const free = !canStand(before, h0); // caught somewhere one cannot stand (a block rose): let them out
    const tryAt = (x, z) => {
      const p = { x, z };
      collide(p, 0.45);
      p.x = Math.max(limits.x0, Math.min(limits.x1, p.x));
      p.z = Math.max(limits.z0, Math.min(limits.z1, p.z));
      return free || canStand(p, h0) ? p : null;
    };
    // the whole step, or else slide along whatever is in the way
    const to = tryAt(pose.x + vel.x * dt, pose.z + vel.z * dt) || tryAt(pose.x + vel.x * dt, pose.z) || tryAt(pose.x, pose.z + vel.z * dt);
    if (to) {
      pose.x = to.x;
      pose.z = to.z;
    }
    // footsteps: one every 1.7 m walked, another sound on a flight of steps
    stride += Math.hypot(pose.x - before.x, pose.z - before.z);
    climbed += Math.abs(ground(pose) - h0);
    if (stride > 1.7) {
      sound.step(climbed > 0.12, (leftFoot = !leftFoot));
      stride = climbed = 0;
    }
    if (walkTo) walkTo.stuck = Math.hypot(pose.x - before.x, pose.z - before.z) < 0.4 * dt ? walkTo.stuck + dt : 0;
    if (!playing) pose.y += (EYE + ground(pose) - pose.y) * Math.min(1, dt * 8);
    pose.fov += (walkFov() - pose.fov) * Math.min(1, dt * 6);
  }

  let slowFrames = 0;
  let lookTimer = 0, running = false, visible = true, then = 0, ready = false;
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    // Pace. The browser asks for a frame at the screen's own rate, which on a 240 Hz laptop is 240 a
    // second: drawn every time, that kept the graphics chip flat out for as long as the page was
    // open, for nothing one can see. So: 60 a second at most while something is happening; 30 for the
    // model turning slowly in the page; and inside, when nothing has moved for a second and a half,
    // 5 (30 if a moving picture hangs somewhere). Any key, pointer movement or moving block wakes it.
    const active = now - awake < 1500 || !!tween || keys.size > 0 || !!walkTo || staleShadows > 0 || playing;
    const pace = active ? 60 : mode === "model" || videos.length ? 30 : 5;
    if (now - then < 1000 / pace - 3) return;
    const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
    then = now;

    moveParts(dt);
    turnPanels(dt);
    for (const key of consoleKeys) {
      if (key.userData.press > 0) {
        stale();
        key.userData.press = Math.max(0, key.userData.press - dt * 4);
        key.position.y = 0.05 - 0.022 * Math.sin(key.userData.press * Math.PI);
      }
    }
    if (marker.visible) marker.scale.setScalar(1 + 0.18 * Math.sin(now / 160));

    if (!still && mode === "model") orbit += dt * 0.035;
    if (tween && !tween.hold) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const e = ease(tween.t), to = mode === "model" ? Object.assign(tween.to, modelPose(), { yaw: turn(tween.from.yaw, modelPose().yaw) }) : tween.to;
      for (const key in to) pose[key] = tween.from[key] + (to[key] - tween.from[key]) * e;
      if (tween.follow) pose.y += (EYE + ground(pose) - pose.y) * Math.min(1, dt * 8);
      if (tween.t >= 1) {
        const done = tween.done;
        tween = null;
        if (done) done();
      }
    } else if (!tween && mode === "model") Object.assign(pose, modelPose());
    else if (!tween) walk(dt);

    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw, 0);
    if (Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    scene.fog.near = pose.fogN;
    scene.fog.far = pose.fogF;
    camera.updateMatrixWorld();
    light(dt, now / 1000);

    const inside = mode === "walk" && insideTheater(pose);
    if (inside !== inTheater) sound.theater((inTheater = inside)); // in there the hall is heard through the walls
    if (mode === "walk") {
      stage.classList.toggle("is-dark", inside);
      if ((lookTimer -= dt) < 0) {
        lookTimer = 0.12;
        lookAround();
      }
      if (playing) layFilm();
      drawMap();
    }
    hover();
    if (staleShadows > 0) {
      renderer.shadowMap.needsUpdate = true;
      staleShadows--;
    }
    // forty slow frames in a row inside (under 40 a second): the occlusion goes to half size, once
    if (ao && ao.scale === 1 && mode === "walk" && !tween && (slowFrames = dt > 0.025 ? slowFrames + 1 : 0) > 40) ao.coarser();
    if (ao) ao.render();
    else renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      stage.classList.add("is-ready");
    }
  }

  function run() {
    const should = visible && !document.hidden && !contextLost;
    if (should && !running) {
      running = true;
      then = performance.now();
      requestAnimationFrame(frame);
    } else if (!should) running = false;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    wake();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(PIXELS / (w * h))));
    renderer.setSize(w, h, false);
    if (ao) ao.resize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    consolePose.z = CON.z + (w < h ? 2.25 : 1.6); // on the steps before the console; a narrow screen stands a step further back
  }

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    run();
  }).observe(stage);
  document.addEventListener("visibilitychange", run);
  for (const name of ["pointermove", "pointerdown", "wheel"]) stage.addEventListener(name, wake, { passive: true });
  addEventListener("keydown", wake);
  addEventListener("keyup", wake);
  document.addEventListener("index:set", wake);
  // The graphics driver can take the context away (it restarts, or the system is short of memory).
  // Then: stop drawing, let the browser give it back, and draw again when it does.
  let contextLost = false;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
    running = false;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    stale();
    resize();
    run();
  });

  // ------------------------------------------------------------------ begin
  resize();
  field = "";
  setField(new URLSearchParams(location.search).get("field") || "all", { instant: true, fromIndex: true, force: true });
  showFilm();
  Object.assign(pose, modelPose());
  run();

  // advance(seconds): step the rebuild by hand, for tests where frames do not run
  const advance = (sec) => { for (let t = 0; t < sec; t += 1 / 60) { moveParts(1 / 60); turnPanels(1 / 60); } };
  // heights: the blocks as rows of metres; parts: how far up the theater is; places: sides that could take a work
  const heights = () => ROWS.map((r, j) => cells.slice(j * N, j * N + N).map((c) => (c.g ? +c.h.toFixed(1) : "x")).join(" "));
  stage.__gx = { gpu, weak, info: renderer.info, drawn: () => renderer.getDrawingBufferSize(new THREE.Vector2()).toArray(), scene, advance, heights, ground, clearPath, places: base.places, lost: base.lost, quarters: base.quarters, extras: extras.length, get settled() { return settled; }, get parts() { return parts.map((p) => +p.up.toFixed(2)); }, pose, works, open, close, setField, goWork, playFilm, stopFilm, goTheater, get field() { return field; }, get focus() { return focus; }, get playing() { return playing; }, get mode() { return mode; }, get busy() { return !!tween || slots.some((s) => s.anim) || parts.some((p) => p.anim) || cells.some((c) => c.anim) || stairs.some((f) => f.anim) || extras.some((e) => e.anim); } };
}
