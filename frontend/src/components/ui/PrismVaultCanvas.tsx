import { useEffect, useId, useRef } from 'react';

const vertexShader = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
const fragmentShader = `
  varying vec2 vUv;
  uniform vec2 uPointer;
  uniform float uAspect;
  uniform float uDark;
  uniform float uAssetRatio;

  float lightBand(float distance, float falloff) {
    return exp(-abs(distance) * falloff);
  }

  void main() {
    vec2 p = (vUv - vec2(.59, .62)) * vec2(uAspect, 1.);
    p += uPointer * .07;
    vec2 q = mat2(.82, -.57, .57, .82) * p;
    // A folded refractive field: a sharp inner fold, a broad face and a dispersed edge.
    float fold = q.y + .23 * sqrt(q.x * q.x + .007) - .09 * q.x * q.x;
    float pane = lightBand(fold - .08, 8.);
    float edge = lightBand(fold - .08, 87.);
    float blue = lightBand(fold + .06, 24.);
    float green = lightBand(fold + .13, 23.);
    float violet = lightBand(fold + .22, 32.);
    float bands = blue + green + violet;
    float falloff = exp(-1.65 * dot(q, q)) * smoothstep(.03, .52, vUv.x);
    vec3 cobalt = vec3(.145, .388, .92);
    vec3 jade = vec3(.063, .725, .505);
    vec3 indigo = vec3(.39, .40, .95);
    vec3 spectral = (blue * cobalt + green * jade + violet * indigo) / max(bands, .001);
    vec3 silver = vec3(.91, .95, 1.);
    vec3 light = mix(spectral, silver, clamp(pane * .57 + edge * .2, 0., 1.));
    vec3 vault = mix(vec3(.11, .31, .76), vec3(.16, .82, .62), clamp(green + uAssetRatio * .48, 0., 1.));
    vault = mix(vault, vec3(.65, .89, 1.), edge * .45);
    float coverage = falloff * (bands * .28 + pane * .34 + edge * .21);
    gl_FragColor = vec4(mix(light, vault, uDark), clamp(coverage * mix(.54, .78, uDark), 0., .65));
  }
`;

function mountPrism(host: HTMLDivElement, ratio: () => number) {
  const card = host.parentElement;
  if (!card) return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: false, depth: false, antialias: false, powerPreference: 'low-power',
  });
  if (!gl) return;
  let disposed = false;
  let disposeRenderer: (() => void) | undefined;
  let invalidate: (() => void) | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    disposeRenderer?.();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };

  const setup = async () => {
    const { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } = await import('three');
    if (disposed) return;
    const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, premultipliedAlpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new PlaneGeometry(2, 2);
    const uniforms = {
      uAspect: { value: 1 }, uPointer: { value: new Vector2() },
      uDark: { value: 0 }, uAssetRatio: { value: ratio() },
    };
    const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    let frame = 0;
    let sizeDirty = true;
    let drawFailed = false;
    const pointer = new Vector2();
    renderer.debug.onShaderError = () => { drawFailed = true; };

    const queue = () => {
      if (!disposed && !frame && !document.hidden) frame = requestAnimationFrame(draw);
    };
    function draw() {
      frame = 0;
      if (document.hidden || disposed) return;
      if (sizeDirty) {
        const width = host.clientWidth, height = host.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        uniforms.uAspect.value = width / height;
        sizeDirty = false;
      }
      const active = uniforms.uPointer.value;
      active.lerp(pointer, .14);
      uniforms.uDark.value = Number(document.documentElement.classList.contains('dark'));
      uniforms.uAssetRatio.value = ratio();
      try { renderer.render(scene, camera); } catch { dispose(); return; }
      if (drawFailed) { dispose(); return; }
      if (!canvas.isConnected) host.append(canvas);
      // Demand-driven parallax: a still pointer does not keep a render loop alive.
      if (active.distanceToSquared(pointer) > .00001) queue();
    }

    const resize = new ResizeObserver(() => { sizeDirty = true; queue(); });
    const theme = new MutationObserver(queue);
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = card.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width - .5, .5 - (event.clientY - rect.top) / rect.height);
      queue();
    };
    const leave = () => { pointer.set(0, 0); queue(); };
    const visible = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else queue();
    };
    const lost = () => dispose();
    disposeRenderer = () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', visible);
      canvas.removeEventListener('webglcontextlost', lost);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    };
    resize.observe(host);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    card.addEventListener('pointermove', move, { passive: true });
    card.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', visible);
    canvas.addEventListener('webglcontextlost', lost, { once: true });
    invalidate = queue;
    queue();
  };

  void setup().catch(dispose);
  return { dispose, invalidate: () => invalidate?.() };
}

export function PrismVaultCanvas({ assetRatio }: { assetRatio: number }) {
  const host = useRef<HTMLDivElement>(null);
  const ratio = useRef(assetRatio);
  const drawing = useRef<ReturnType<typeof mountPrism>>();
  const facet = useId();
  const edge = useId();
  useEffect(() => {
    ratio.current = assetRatio;
    drawing.current?.invalidate();
  }, [assetRatio]);
  useEffect(() => {
    const visual = host.current;
    if (!visual) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      drawing.current?.dispose();
      drawing.current = reduced.matches ? undefined : mountPrism(visual, () => ratio.current);
    };
    sync();
    reduced.addEventListener('change', sync);
    return () => {
      reduced.removeEventListener('change', sync);
      drawing.current?.dispose();
      drawing.current = undefined;
    };
  }, []);

  return <div ref={host} className="ledger-prism" aria-hidden="true">
    <svg viewBox="0 0 480 340" preserveAspectRatio="xMidYMid slice" className="ledger-prism-vector">
      <defs>
        <linearGradient id={facet} x1="0" x2="1" y1="1" y2=".25">
          <stop stopColor="hsl(var(--primary))" stopOpacity=".06" />
          <stop offset=".48" stopColor="hsl(var(--primary))" stopOpacity=".21" />
          <stop offset=".82" stopColor="hsl(var(--positive))" stopOpacity=".23" />
          <stop offset="1" stopColor="hsl(var(--card))" stopOpacity=".3" />
        </linearGradient>
        <linearGradient id={edge} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="hsl(var(--primary))" stopOpacity=".05" />
          <stop offset=".5" stopColor="hsl(var(--primary))" stopOpacity=".43" />
          <stop offset="1" stopColor="hsl(var(--positive))" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <path d="M120 310 292 68 492 22 410 178 240 344Z" fill={`url(#${facet})`} stroke={`url(#${edge})`} />
      <path d="M292 68 356 136 492 22 410 178 240 344 260 257Z" fill={`url(#${facet})`} opacity=".75" />
      <g fill="none" stroke={`url(#${edge})`}>
        <path d="M111 308 288 61 492 11 M136 331 306 84 512 35 M155 344 320 97 528 48" />
        <path d="M120 310 356 136 492 22 M292 68 356 136 240 344 M356 136 410 178" />
        <path d="M226 340C279 258 310 244 396 196S493 102 523 40M248 340C291 270 333 243 412 200S500 115 528 56" />
      </g>
    </svg>
  </div>;
}
