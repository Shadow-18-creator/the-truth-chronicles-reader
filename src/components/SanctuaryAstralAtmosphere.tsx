import { useEffect, useRef, useState } from "react";
import { getSanctuaryAstralPalette } from "@/lib/sanctuary-astral-palettes";
import type { SanctuaryThemeId } from "@/lib/sanctuary-themes";

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Parameterized FBM aurora + parallax starfield/light-mote shader scoped to each sanctuary theme.
const FRAGMENT_SHADER = `
precision mediump float;
uniform vec2 iResolution;
uniform float iTime;
uniform vec3 uBase;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform vec3 uAuroraC;
uniform vec3 uStarA;
uniform vec3 uStarB;
uniform float uIsLight;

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
      if (n > 0.86) {
        vec2 pos = offs + vec2(n, fract(n * 34.0)) - 0.5;
        float d = length(gv - pos);
        float size = fract(n * 123.4) * 0.042 + 0.01;
        float twinkle = sin(iTime * 2.8 + n * 62.8 + timeOffset) * 0.3 + 0.7;
        float star = smoothstep(size, 0.0, d) * twinkle;
        vec3 starCol = mix(uStarA, uStarB, fract(n * 10.0));
        col += star * starCol;
      }
    }
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / max(iResolution.y, 1.0);
  float t = iTime * 0.05;

  // Flowing warped FBM aurora ribbons
  vec2 q = vec2(fbm(uv * 2.0 + t), fbm(uv * 2.0 + vec2(5.2, 1.3) - t));
  float n1 = smoothstep(0.30, 0.90, fbm(uv * 2.8 + q * 1.45));
  float n2 = smoothstep(0.38, 0.94, fbm(uv * 3.8 - q * 1.2 + t));
  float n3 = smoothstep(0.58, 0.96, fbm(uv * 2.5 + q * 0.9 - t * 0.6));

  vec3 stars =
    starLayer(uv + vec2(t * 0.18, 0.0), 8.0, 0.0) +
    starLayer(uv + vec2(t * 0.36, 0.0), 15.0, 2.0) * 0.65 +
    starLayer(uv + vec2(t * 0.62, 0.0), 26.0, 4.0) * 0.35;

  vec3 col;
  if (uIsLight > 0.5) {
    // Light themes: airy sunlit/pearl washes + subtle floating dust motes
    col = uBase;
    col = mix(col, uAuroraA, n1 * 0.28);
    col = mix(col, uAuroraB, n2 * 0.24);
    col = mix(col, uAuroraC, n3 * 0.18);
    col = mix(col, uStarA, clamp(length(stars) * 0.22, 0.0, 0.28));
    col *= 1.0 - dot(uv, uv) * 0.06;
  } else {
    // Dark themes: deep void + glowing aurora ribbons + twinkling starfield
    col = uBase;
    col += (uAuroraA * n1 + uAuroraB * n2) * 0.72 + uAuroraC * n3 * 0.42;
    col += stars;
    col *= 1.0 - dot(uv, uv) * 0.40;
  }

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

type SanctuaryAstralAtmosphereProps = {
  themeId: SanctuaryThemeId;
  showParticles?: boolean;
};

const PARTICLE_DOTS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 19 + 7) % 98}%`,
  top: `${(i * 29 + 11) % 94}%`,
  size: `${2 + (i % 3)}px`,
  delay: `${(i * 0.7).toFixed(1)}s`,
  duration: `${7 + (i % 5) * 1.6}s`,
}));

/**
 * Sanctuary-only Astral Mode atmosphere:
 * - Mounted strictly inside SanctuaryLayout, so it never alters the main site.
 * - Matches whichever of the 10 templates is active (live-swaps on preview without restarting WebGL).
 * - Automatically falls back to CSS clouds & twinkling motes if WebGL is unavailable.
 */
export function SanctuaryAstralAtmosphere({
  themeId,
  showParticles = true,
}: SanctuaryAstralAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paletteRef = useRef(getSanctuaryAstralPalette(themeId));
  const [useCssFallback, setUseCssFallback] = useState(false);

  paletteRef.current = getSanctuaryAstralPalette(themeId);
  const palette = paletteRef.current;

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
    const uBase = gl.getUniformLocation(program, "uBase");
    const uAuroraA = gl.getUniformLocation(program, "uAuroraA");
    const uAuroraB = gl.getUniformLocation(program, "uAuroraB");
    const uAuroraC = gl.getUniformLocation(program, "uAuroraC");
    const uStarA = gl.getUniformLocation(program, "uStarA");
    const uStarB = gl.getUniformLocation(program, "uStarB");
    const uIsLight = gl.getUniformLocation(program, "uIsLight");

    let rafId = 0;
    let running = document.visibilityState === "visible";
    const startTime = performance.now();

    const resize = () => {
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
      const p = paletteRef.current;
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.uniform3f(uBase, p.base[0], p.base[1], p.base[2]);
      gl.uniform3f(uAuroraA, p.auroraA[0], p.auroraA[1], p.auroraA[2]);
      gl.uniform3f(uAuroraB, p.auroraB[0], p.auroraB[1], p.auroraB[2]);
      gl.uniform3f(uAuroraC, p.auroraC[0], p.auroraC[1], p.auroraC[2]);
      gl.uniform3f(uStarA, p.starA[0], p.starA[1], p.starA[2]);
      gl.uniform3f(uStarB, p.starB[0], p.starB[1], p.starB[2]);
      gl.uniform1f(uIsLight, p.isLight ? 1.0 : 0.0);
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {useCssFallback ? (
        <div className="astral-css-space" style={{ background: palette.css.base }}>
          <div
            className="astral-css-stars"
            style={{ color: palette.css.mote, opacity: palette.isLight ? 0.35 : 0.85 }}
          />
          <div
            className="astral-nebula astral-nebula-1"
            style={{
              background: `radial-gradient(circle, ${palette.css.cloudA} 0%, transparent 70%)`,
            }}
          />
          <div
            className="astral-nebula astral-nebula-2"
            style={{
              background: `radial-gradient(circle, ${palette.css.cloudB} 0%, transparent 70%)`,
            }}
          />
          <div
            className="astral-nebula astral-nebula-3"
            style={{
              background: `radial-gradient(circle, ${palette.css.cloudC} 0%, transparent 68%)`,
            }}
          />
        </div>
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}

      {showParticles && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {PARTICLE_DOTS.map((dot, idx) => (
            <span
              key={idx}
              className="sanctuary-ambient-mote absolute rounded-full"
              style={{
                left: dot.left,
                top: dot.top,
                width: dot.size,
                height: dot.size,
                backgroundColor: palette.css.mote,
                opacity: palette.isLight ? 0.35 : 0.65,
                animationDelay: dot.delay,
                animationDuration: dot.duration,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default SanctuaryAstralAtmosphere;
