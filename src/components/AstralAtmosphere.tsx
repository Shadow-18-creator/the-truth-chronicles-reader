import { useEffect, useRef, useState } from "react";

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Procedural warped FBM nebula + 3-layer parallax starfield + arcane gold dust,
// adapted to The Truth Chronicles deep navy, celestial blue, and gold palette.
const FRAGMENT_SHADER = `
precision mediump float;
uniform vec2 iResolution;
uniform float iTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.0 + vec2(100.0);
    a *= 0.5;
  }
  return v;
}

vec3 starLayer(vec2 uv, float scale, float timeOffset) {
  uv *= scale;
  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);
  vec3 col = vec3(0.0);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offs = vec2(float(x), float(y));
      float n = hash21(id + offs);
      if (n > 0.85) {
        vec2 pos = offs + vec2(n, fract(n * 34.0)) - 0.5;
        float d = length(gv - pos);
        float size = fract(n * 123.4) * 0.04 + 0.01;
        float twinkle = sin(iTime * 3.0 + n * 62.8 + timeOffset) * 0.3 + 0.7;
        float star = smoothstep(size, 0.0, d) * twinkle;

        // Blue-white to warm arcane gold star variation
        vec3 starCol = mix(vec3(0.66, 0.82, 1.0), vec3(0.98, 0.84, 0.52), fract(n * 10.0));
        col += star * starCol;
      }
    }
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / max(iResolution.y, 1.0);
  float t = iTime * 0.05;

  // Base deep void navy
  vec3 col = vec3(0.012, 0.018, 0.045);

  // Warped FBM nebula clouds (indigo-blue, celestial cyan, faint arcane gold)
  vec2 q = vec2(fbm(uv * 2.0 + t), fbm(uv * 2.0 + vec2(5.2, 1.3) - t));
  float n1 = fbm(uv * 3.0 + q * 1.5);
  float n2 = fbm(uv * 4.0 - q * 1.2 + t);
  float n3 = fbm(uv * 2.6 + q * 0.9 - t * 0.6);

  vec3 nebulaIndigo = vec3(0.16, 0.14, 0.44) * smoothstep(0.32, 0.9, n1);
  vec3 nebulaBlue = vec3(0.05, 0.32, 0.58) * smoothstep(0.4, 0.95, n2);
  vec3 nebulaGold = vec3(0.55, 0.41, 0.14) * smoothstep(0.62, 0.98, n3);
  col += (nebulaIndigo + nebulaBlue) * 0.72 + nebulaGold * 0.38;

  // 3-layer parallax starfield
  col += starLayer(uv + vec2(t * 0.2, 0.0), 8.0, 0.0);
  col += starLayer(uv + vec2(t * 0.4, 0.0), 15.0, 2.0) * 0.7;
  col += starLayer(uv + vec2(t * 0.7, 0.0), 28.0, 4.0) * 0.4;

  // Soft vignette for crisp text readability
  col *= 1.0 - dot(uv, uv) * 0.45;

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Lazy-loaded Astral Mode backdrop:
 * - Runs a GPU-accelerated WebGL GLSL shader (warped FBM nebula + 3-layer parallax starfield)
 * - Falls back automatically to CSS drifting nebula clouds + box-shadow twinkling stars if WebGL is unavailable
 * - Auto-pauses when the tab is hidden to conserve battery
 */
export function AstralAtmosphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [useCssFallback, setUseCssFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      setUseCssFallback(true);
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vert || !frag) {
      setUseCssFallback(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setUseCssFallback(true);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setUseCssFallback(true);
      return;
    }

    gl.useProgram(program);

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, "iResolution");
    const uTime = gl.getUniformLocation(program, "iTime");

    let rafId = 0;
    let running = document.visibilityState === "visible";
    const startTime = performance.now();

    const resize = () => {
      // Cap DPR to 1.25 so the FBM shader stays silky smooth across high-DPI displays
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const width = Math.max(1, Math.floor(window.innerWidth * dpr));
      const height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      gl.viewport(0, 0, width, height);
    };

    const render = (now: number) => {
      if (!running) return;
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = window.requestAnimationFrame(render);
    };

    const onVisibility = () => {
      running = document.visibilityState === "visible";
      if (running) {
        rafId = window.requestAnimationFrame(render);
      } else {
        window.cancelAnimationFrame(rafId);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      running = false;
      window.cancelAnimationFrame(rafId);
      setUseCssFallback(true);
    };

    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("webglcontextlost", onContextLost);
    if (running) rafId = window.requestAnimationFrame(render);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      gl.deleteBuffer(posBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {useCssFallback ? (
        <div className="astral-css-space">
          <div className="astral-css-stars" />
          <div className="astral-nebula astral-nebula-1" />
          <div className="astral-nebula astral-nebula-2" />
          <div className="astral-nebula astral-nebula-3" />
        </div>
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}

      {/* Subtle rotating arcane astrolabe watermark */}
      <svg
        viewBox="0 0 400 400"
        className="astral-astrolabe absolute -right-28 top-1/4 h-[520px] w-[520px] opacity-[0.06]"
        fill="none"
      >
        <circle cx="200" cy="200" r="185" stroke="currentColor" strokeWidth="0.7" />
        <circle
          cx="200"
          cy="200"
          r="150"
          stroke="currentColor"
          strokeWidth="0.6"
          strokeDasharray="4 6"
        />
        <circle cx="200" cy="200" r="105" stroke="currentColor" strokeWidth="0.7" />
        <line x1="200" y1="5" x2="200" y2="395" stroke="currentColor" strokeWidth="0.4" />
        <line x1="5" y1="200" x2="395" y2="200" stroke="currentColor" strokeWidth="0.4" />
        <polygon points="200,25 225,200 200,375 175,200" stroke="currentColor" strokeWidth="0.6" />
        <polygon points="25,200 200,175 375,200 200,225" stroke="currentColor" strokeWidth="0.6" />
      </svg>
    </div>
  );
}

export default AstralAtmosphere;
