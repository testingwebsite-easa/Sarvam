import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntroElapsed;
  uniform vec2 uResolution;
  uniform vec2 uPointer;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 pointerShift = uPointer * 0.04;

    // Storm smoke parting progression (0..3.5s)
    float reveal = clamp(uIntroElapsed / 3.2, 0.0, 1.0);
    float smoothReveal = reveal * reveal * (3.0 - 2.0 * reveal);

    // Dual-warped FBM for organic billowing cinema smoke
    vec2 flow = p * 1.9 + pointerShift;
    float qx = fbm(flow + vec2(0.0, -uTime * 0.09));
    float qy = fbm(flow + vec2(5.2, 1.3) + vec2(uTime * 0.06, -uTime * 0.07));
    float smoke = fbm(flow + 1.55 * vec2(qx, qy) + vec2(0.0, -uTime * 0.06));

    // Symmetrical billowing stage plumes rising from bottom & framing sides
    float sidePlume = smoothstep(0.15, 0.95, abs(p.x) + (1.0 - smoothReveal) * 0.55);
    float floorSmoke = smoothstep(0.45, -0.45, p.y);
    float smokeMask = clamp(smoke * (0.45 + 0.55 * sidePlume + 0.45 * floorSmoke), 0.0, 1.0);
    smokeMask = smoothstep(0.18, 0.88, smokeMask);

    // Radial volumetric god-rays behind SARVAM '27 center
    vec2 rayOrigin = vec2(0.0, -0.02) + pointerShift * 0.5;
    vec2 toFrag = p - rayOrigin;
    float angle = atan(toFrag.y, toFrag.x);
    float dist = length(toFrag);
    float rayPattern = 0.5 + 0.5 * sin(angle * 11.0 + uTime * 0.45 + fbm(vec2(angle * 3.0, uTime * 0.2)) * 2.5);
    float rayUpward = smoothstep(-0.2, 0.35, toFrag.y);
    float rays = pow(rayPattern, 2.2) * rayUpward * exp(-dist * 1.45);

    // Center burst flash at intro start (0.0 -> 1.2s) & mass slam flash (~2.65s)
    float startBurst = exp(-pow(uIntroElapsed - 0.35, 2.0) * 3.2) * 0.85;
    float slamFlash = exp(-pow(uIntroElapsed - 2.65, 2.0) * 18.0) * 0.95;
    float coreGlow = exp(-dist * (2.6 - startBurst * 0.8)) * (0.55 + startBurst + slamFlash);

    // Wet reflective stage floor zone below y = 0.33
    float floorLine = smoothstep(0.35, 0.28, uv.y);
    float floorRipples = fbm(vec2(p.x * 4.5, p.y * 14.0 - uTime * 0.25));
    float floorSheen = floorLine * smoothstep(0.38, 0.85, floorRipples) * exp(-abs(p.x) * 1.3);

    // Deep obsidian-violet -> royal purple -> golden highlight palette
    vec3 bgDark = vec3(0.020, 0.008, 0.045);
    vec3 smokeDeep = vec3(0.24, 0.07, 0.42);
    vec3 smokeBright = vec3(0.56, 0.28, 0.82);
    vec3 goldGlow = vec3(1.0, 0.82, 0.26);
    vec3 violetCore = vec3(0.74, 0.46, 1.0);

    vec3 col = bgDark;
    col += mix(smokeDeep, smokeBright, smoke) * smokeMask * 0.78;
    col += mix(violetCore, goldGlow, 0.35) * rays * (0.45 + 0.45 * smoothReveal);
    col += mix(violetCore, goldGlow, 0.55) * coreGlow * 0.72;
    col += mix(smokeBright, goldGlow, 0.45) * floorSheen * 0.58;

    // Subtle dark edge vignette so golden typography pops cleanly
    float vig = smoothstep(1.25, 0.32, length((uv - 0.5) * vec2(1.15, 1.25)));
    col *= (0.35 + 0.65 * vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSparkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 240, 1)');
  grad.addColorStop(0.32, 'rgba(255, 214, 56, 0.92)');
  grad.addColorStop(0.7, 'rgba(255, 130, 16, 0.32)');
  grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

function ShaderSmokeAndEmbers({ pointerRef, startTimeMs, prefersReduced }) {
  const { size } = useThree();
  const matRef = useRef(null);
  const sparksRef = useRef(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntroElapsed: { value: prefersReduced ? 10 : 0 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uPointer: { value: new THREE.Vector2(0, 0) },
    }),
    [prefersReduced]
  );

  const sparkTex = useMemo(() => createSparkTexture(), []);
  const sparkCount = 120;
  const sparkMeta = useMemo(() => {
    const positions = new Float32Array(sparkCount * 3);
    const speeds = new Float32Array(sparkCount);
    const phases = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = 0.2;
      speeds[i] = 0.55 + Math.random() * 1.4;
      phases[i] = Math.random() * Math.PI * 2;
    }
    return { positions, speeds, phases };
  }, []);

  useEffect(() => {
    return () => {
      sparkTex.dispose();
    };
  }, [sparkTex]);

  useFrame((state) => {
    const elapsed = prefersReduced
      ? 10.0
      : Math.max(0, (performance.now() - startTimeMs) / 1000);
    const t = state.clock.getElapsedTime();

    if (matRef.current) {
      matRef.current.uniforms.uTime.value = prefersReduced ? 2.5 : t;
      matRef.current.uniforms.uIntroElapsed.value = elapsed;
      matRef.current.uniforms.uResolution.value.set(size.width, size.height);
      matRef.current.uniforms.uPointer.value.lerp(
        new THREE.Vector2(pointerRef?.current?.x || 0, pointerRef?.current?.y || 0),
        0.05
      );
    }

    if (sparksRef.current && !prefersReduced) {
      const posAttr = sparksRef.current.geometry.attributes.position;
      const arr = posAttr.array;
      const slamBoost = elapsed >= 2.55 && elapsed <= 3.6 ? 2.8 : 1.0;

      for (let i = 0; i < sparkCount; i++) {
        let y = arr[i * 3 + 1] + sparkMeta.speeds[i] * 0.018 * slamBoost;
        let x = arr[i * 3] + Math.sin(t * 1.5 + sparkMeta.phases[i]) * 0.008;
        if (y > 4.2) {
          y = -4.2;
          x = (Math.random() - 0.5) * 13;
        }
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;
    }
  });

  return (
    <>
      <mesh frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      <points ref={sparksRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={sparkCount}
            array={sparkMeta.positions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.14}
          map={sparkTex}
          color="#FFE066"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </>
  );
}

export default function HeroStageCanvas({
  pointerRef,
  startTimeMs,
  prefersReduced = false,
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 6], fov: 45 }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      style={{ pointerEvents: 'none', width: '100%', height: '100%' }}
    >
      <ShaderSmokeAndEmbers
        pointerRef={pointerRef}
        startTimeMs={startTimeMs}
        prefersReduced={prefersReduced}
      />
    </Canvas>
  );
}
