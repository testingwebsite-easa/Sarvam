import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildSarvam3DGeometries } from './SarvamGlyphGeometry';

function createBrushedMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const h = 14 + Math.random() * 64;
    const v = 90 + Math.floor(Math.random() * 120);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v + 8}, 0.22)`;
    ctx.fillRect(x, y, 1 + Math.random() * 1.4, h);
  }
  for (let i = 0; i < 450; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 10 + Math.random() * 44;
    const v = 110 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.14)`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createWetStoneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#484848';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark stone grit
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.5;
    const v = 32 + Math.floor(Math.random() * 90);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v + 12}, 0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy wet puddle patches (darker in roughnessMap = mirror-like)
  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 24 + Math.random() * 75;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, 'rgba(14, 14, 18, 0.72)');
    grad.addColorStop(0.65, 'rgba(26, 24, 34, 0.35)');
    grad.addColorStop(1, 'rgba(72, 72, 72, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function createSmokeCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const lobes = [
    [128, 128, 110, 0.55],
    [94, 114, 78, 0.44],
    [164, 118, 74, 0.42],
    [118, 158, 72, 0.38],
    [146, 90, 68, 0.38],
    [74, 144, 56, 0.32],
    [182, 146, 58, 0.3],
  ];

  for (const [cx, cy, rad, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.45, `rgba(216, 178, 255, ${alpha * 0.52})`);
    grad.addColorStop(1, 'rgba(60, 20, 100, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(canvas);
}

function createGodRayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255, 240, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(186, 108, 255, 0.55)');
  grad.addColorStop(0.75, 'rgba(121, 56, 255, 0.14)');
  grad.addColorStop(1, 'rgba(20, 6, 36, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(46, 256);
  ctx.lineTo(82, 256);
  ctx.lineTo(124, 0);
  ctx.lineTo(4, 0);
  ctx.closePath();
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}

function createAnamorphicFlareTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  // Wide horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, 64, 512, 64);
  streak.addColorStop(0, 'rgba(121, 56, 255, 0)');
  streak.addColorStop(0.28, 'rgba(180, 118, 255, 0.45)');
  streak.addColorStop(0.5, 'rgba(255, 250, 255, 1)');
  streak.addColorStop(0.72, 'rgba(180, 118, 255, 0.45)');
  streak.addColorStop(1, 'rgba(121, 56, 255, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, 61, 512, 6);

  // Soft outer horizontal glow
  const soft = ctx.createRadialGradient(256, 64, 2, 256, 64, 110);
  soft.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  soft.addColorStop(0.25, 'rgba(216, 152, 255, 0.6)');
  soft.addColorStop(0.65, 'rgba(121, 56, 255, 0.16)');
  soft.addColorStop(1, 'rgba(121, 56, 255, 0)');
  ctx.fillStyle = soft;
  ctx.beginPath();
  ctx.arc(256, 64, 110, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function CinematicTrailerScene({ pointerRef, startTimeMs, prefersReduced }) {
  const { camera, size } = useThree();
  const groupRef = useRef(null);
  const flareRef = useRef(null);
  const coreBurstRef = useRef(null);
  const backLightRef = useRef(null);
  const smokeRefs = useRef([]);
  const rayRefs = useRef([]);
  const lookAtVec = useMemo(() => new THREE.Vector3(0, 0.45, 0), []);

  const { letters } = useMemo(() => buildSarvam3DGeometries(), []);

  const brushedMetalTex = useMemo(() => createBrushedMetalTexture(), []);
  const wetStoneTex = useMemo(() => createWetStoneTexture(), []);
  const smokeTex = useMemo(() => createSmokeCloudTexture(), []);
  const godRayTex = useMemo(() => createGodRayTexture(), []);
  const flareTex = useMemo(() => createAnamorphicFlareTexture(), []);

  useEffect(() => {
    return () => {
      brushedMetalTex.dispose();
      wetStoneTex.dispose();
      smokeTex.dispose();
      godRayTex.dispose();
      flareTex.dispose();
      letters.forEach((l) => l.geometry.dispose());
    };
  }, [brushedMetalTex, wetStoneTex, smokeTex, godRayTex, flareTex, letters]);

  const smokeParticles = useMemo(() => {
    const items = [];
    // Background storm clouds + parting curtain clouds + foreground mist + ground mist
    for (let i = 0; i < 40; i++) {
      const role =
        i < 10 ? 'curtainLeft' : i < 20 ? 'curtainRight' : i < 30 ? 'floorMist' : 'backPlume';
      let x = (Math.random() - 0.5) * 14;
      let y = 0.2 + Math.random() * 2.6;
      let z = -1.8 + Math.random() * 2.4;
      let scale = 3.2 + Math.random() * 3.4;
      let baseOpacity = 0.45;
      let color = '#6E32AD';

      if (role === 'curtainLeft') {
        x = -1.2 - Math.random() * 2.8;
        y = 0.4 + Math.random() * 2.2;
        z = 1.2 + Math.random() * 1.8;
        scale = 3.8 + Math.random() * 2.4;
        baseOpacity = 0.72;
        color = i % 2 === 0 ? '#3E1B66' : '#6A32A8';
      } else if (role === 'curtainRight') {
        x = 1.2 + Math.random() * 2.8;
        y = 0.4 + Math.random() * 2.2;
        z = 1.2 + Math.random() * 1.8;
        scale = 3.8 + Math.random() * 2.4;
        baseOpacity = 0.72;
        color = i % 2 === 0 ? '#3E1B66' : '#6A32A8';
      } else if (role === 'floorMist') {
        x = (Math.random() - 0.5) * 11.5;
        y = 0.05 + Math.random() * 0.45;
        z = 0.35 + Math.random() * 1.4;
        scale = 2.6 + Math.random() * 2.2;
        baseOpacity = 0.34;
        color = '#9C62DA';
      } else {
        x = (Math.random() - 0.5) * 10;
        y = 0.8 + Math.random() * 2.4;
        z = -1.6 - Math.random() * 1.4;
        scale = 4.2 + Math.random() * 3.2;
        baseOpacity = 0.55;
        color = '#7C3AED';
      }

      items.push({
        role,
        baseX: x,
        baseY: y,
        baseZ: z,
        scale,
        baseOpacity,
        color,
        speed: 0.22 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.08,
      });
    }
    return items;
  }, []);

  const godRays = useMemo(
    () => [
      { x: -3.1, rot: 0.34, width: 2.2, height: 6.4, phase: 0.1 },
      { x: -1.8, rot: 0.2, width: 2.4, height: 7.0, phase: 1.2 },
      { x: -0.6, rot: 0.08, width: 2.6, height: 7.6, phase: 2.1 },
      { x: 0.5, rot: -0.07, width: 2.8, height: 7.8, phase: 0.7 },
      { x: 1.9, rot: -0.2, width: 2.4, height: 7.0, phase: 1.9 },
      { x: 3.2, rot: -0.34, width: 2.2, height: 6.4, phase: 2.7 },
    ],
    []
  );

  useFrame((state) => {
    const elapsed = prefersReduced
      ? 11.0
      : Math.max(0, (performance.now() - startTimeMs) / 1000);
    const t = state.clock.getElapsedTime();

    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
    const wideZ = Math.max(8.6, Math.min(24.0, 12.6 / aspect));

    // Camera choreography matching 00:00 -> 00:15 storyboard
    let camX = 0;
    let camY = 0.88;
    let camZ = wideZ;
    let lookX = 0;
    let lookY = 0.52;

    if (elapsed < 1.8) {
      // 00:00 - 00:02: Burst from center mist into angled silhouette
      const p = easeInOutCubic(elapsed / 1.8);
      camX = THREE.MathUtils.lerp(-0.4, -3.1, p);
      camY = THREE.MathUtils.lerp(0.65, 0.28, p);
      camZ = THREE.MathUtils.lerp(4.4, 3.25, p);
      lookX = THREE.MathUtils.lerp(-0.2, -1.5, p);
      lookY = THREE.MathUtils.lerp(0.65, 0.58, p);
    } else if (elapsed < 4.6) {
      // 00:03 - 00:04: Dramatic low-angle sweep across SARVAM monoliths
      const p = easeInOutCubic((elapsed - 1.8) / 2.8);
      camX = THREE.MathUtils.lerp(-3.1, -0.65, p);
      camY = THREE.MathUtils.lerp(0.28, 0.36, p);
      camZ = THREE.MathUtils.lerp(3.25, 3.9, p);
      lookX = THREE.MathUtils.lerp(-1.5, 0.35, p);
      lookY = THREE.MathUtils.lerp(0.58, 0.62, p);
    } else if (elapsed < 7.0) {
      // 00:06: Pull back to full centered monument on wet stage floor
      const p = easeOutCubic((elapsed - 4.6) / 2.4);
      camX = THREE.MathUtils.lerp(-0.65, 0, p);
      camY = THREE.MathUtils.lerp(0.36, 0.88, p);
      camZ = THREE.MathUtils.lerp(3.9, wideZ, p);
      lookX = THREE.MathUtils.lerp(0.35, 0, p);
      lookY = THREE.MathUtils.lerp(0.62, 0.52, p);
    } else {
      // 00:08 - 00:15+: Subtle mouse parallax on wide center stage
      const px = pointerRef?.current?.x || 0;
      const py = pointerRef?.current?.y || 0;
      camX = THREE.MathUtils.lerp(camera.position.x, px * 0.45, 0.04);
      camY = THREE.MathUtils.lerp(camera.position.y, 0.88 + py * 0.22, 0.04);
      camZ = THREE.MathUtils.lerp(camera.position.z, wideZ, 0.06);
      lookX = 0;
      lookY = 0.52;
    }

    camera.position.set(camX, camY, camZ);
    lookAtVec.set(lookX, lookY, 0);
    camera.lookAt(lookAtVec);

    // 00:00 -> 00:06: Parting foreground clouds + ambient billowing smoke
    const curtainPart = easeOutCubic(Math.min(1, elapsed / 5.4));
    for (let i = 0; i < smokeParticles.length; i++) {
      const mesh = smokeRefs.current[i];
      if (!mesh) continue;
      const p = smokeParticles[i];
      const driftX = Math.sin(t * p.speed + p.phase) * 0.45;
      const driftY = Math.cos(t * p.speed * 0.8 + p.phase) * 0.16;

      if (p.role === 'curtainLeft') {
        mesh.position.set(p.baseX - curtainPart * 3.8 + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (1 - curtainPart * 0.58);
      } else if (p.role === 'curtainRight') {
        mesh.position.set(p.baseX + curtainPart * 3.8 + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (1 - curtainPart * 0.58);
      } else if (p.role === 'floorMist') {
        mesh.position.set(p.baseX + driftX * 1.4, p.baseY + driftY * 0.35, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (0.45 + 0.55 * curtainPart);
      } else {
        mesh.position.set(p.baseX + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (0.85 + Math.sin(t * 0.5 + p.phase) * 0.15);
      }
      mesh.rotation.z = p.phase + t * p.rotSpeed;
    }

    // Center volumetric light burst (00:00 -> 00:02 peak, then steady backlight)
    if (coreBurstRef.current) {
      const burstPulse =
        elapsed < 2.2
          ? 0.95 * easeOutCubic(Math.min(1, elapsed / 0.8))
          : 0.48 + Math.sin(t * 1.1) * 0.06;
      coreBurstRef.current.material.opacity = burstPulse;
      const s = elapsed < 2.0 ? 4.2 + elapsed * 1.8 : 7.8 + Math.sin(t * 0.8) * 0.4;
      coreBurstRef.current.scale.set(s, s * 0.75, 1);
    }

    if (backLightRef.current) {
      backLightRef.current.intensity =
        elapsed < 2.5 ? 25 + elapsed * 14 : 56 + Math.sin(t * 1.4) * 6;
    }

    // God rays shimmer
    for (let i = 0; i < godRays.length; i++) {
      const rMesh = rayRefs.current[i];
      if (!rMesh) continue;
      const ray = godRays[i];
      const reveal = easeOutCubic(Math.min(1, Math.max(0, (elapsed - 0.6) / 3.0)));
      rMesh.material.opacity = reveal * (0.28 + Math.sin(t * 0.9 + ray.phase) * 0.09);
    }

    // 00:08 Anamorphic horizontal lens flare sweep across base of SARVAM '27
    if (flareRef.current) {
      if (elapsed >= 6.8 && elapsed <= 9.2) {
        const fp = (elapsed - 6.8) / 2.4;
        const eased = easeInOutCubic(fp);
        const sweepX = THREE.MathUtils.lerp(-4.2, 1.55, eased);
        const bell = Math.sin(fp * Math.PI);
        flareRef.current.position.set(sweepX, 0.06, 0.58);
        flareRef.current.scale.set(5.8 + bell * 4.5, 1.15 + bell * 0.65, 1);
        flareRef.current.material.opacity = 0.15 + bell * 0.85;
      } else if (elapsed > 9.2) {
        // Gentle lingering pinpoint glint at '27 base
        const pulse = 0.2 + Math.sin(t * 1.6) * 0.08;
        flareRef.current.position.set(1.55, 0.06, 0.58);
        flareRef.current.scale.set(3.2, 0.72, 1);
        flareRef.current.material.opacity = pulse;
      } else {
        flareRef.current.material.opacity = 0;
      }
    }
  });

  return (
    <group ref={groupRef}>
      {/* Lighting for Brushed Metallic Monolith + Purple Backlight */}
      <ambientLight intensity={0.4} color="#281642" />
      <directionalLight position={[3, 6, 5]} intensity={1.8} color="#EDE9FE" />
      <directionalLight position={[-5, 3, 4]} intensity={1.1} color="#C084FC" />
      <pointLight
        ref={backLightRef}
        position={[0, 1.4, -1.4]}
        intensity={55}
        color="#A855F7"
        distance={14}
      />
      <pointLight position={[0, -0.2, 2.2]} intensity={14} color="#DDD6FE" distance={8} />

      {/* Wet Reflective Stage Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[36, 26]} />
        <meshStandardMaterial
          color="#171122"
          metalness={0.72}
          roughness={0.42}
          roughnessMap={wetStoneTex}
          bumpMap={wetStoneTex}
          bumpScale={0.015}
        />
      </mesh>

      {/* Center Volumetric Burst Glow */}
      <mesh ref={coreBurstRef} position={[0, 0.9, -1.6]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={smokeTex}
          color="#E9D5FF"
          transparent
          opacity={0.6}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Radial Purple God-Rays Behind SARVAM '27 */}
      {godRays.map((ray, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            rayRefs.current[idx] = el;
          }}
          position={[ray.x, 2.3, -1.35]}
          rotation={[0, 0, ray.rot]}
        >
          <planeGeometry args={[ray.width, ray.height]} />
          <meshBasicMaterial
            map={godRayTex}
            color="#C084FC"
            transparent
            opacity={0.3}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Monumental 3D Brushed-Metallic SARVAM '27 Letters */}
      <group position={[0, 0, -0.2]}>
        {letters.map((item, idx) => (
          <mesh key={`${item.char}-${idx}`} geometry={item.geometry} position={[item.xOffset, 0, 0]}>
            <meshStandardMaterial
              color="#9B97A9"
              metalness={0.92}
              roughness={0.32}
              roughnessMap={brushedMetalTex}
              bumpMap={brushedMetalTex}
              bumpScale={0.018}
              emissive="#1C0C33"
              emissiveIntensity={0.22}
            />
          </mesh>
        ))}

        {/* Subtle Mirrored Floor Reflection Ghost of SARVAM '27 */}
        <group scale={[1, -0.68, 1]} position={[0, -0.04, 0]}>
          {letters.map((item, idx) => (
            <mesh
              key={`ref-${item.char}-${idx}`}
              geometry={item.geometry}
              position={[item.xOffset, 0, 0]}
            >
              <meshBasicMaterial
                color="#7E48C2"
                transparent
                opacity={0.14}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Anamorphic Horizontal Lens Flare Sweep (00:08) */}
      <mesh ref={flareRef} position={[0, 0.06, 0.58]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={flareTex}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Volumetric Smoke & Storm Cloud Layers */}
      {smokeParticles.map((p, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            smokeRefs.current[idx] = el;
          }}
          position={[p.baseX, p.baseY, p.baseZ]}
          scale={[p.scale, p.scale * 0.72, 1]}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={smokeTex}
            color={p.color}
            transparent
            opacity={p.baseOpacity}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

export default function HeroStageCanvas({
  pointerRef,
  startTimeMs,
  prefersReduced = false,
}) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.88, 9.2], fov: 42, near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ pointerEvents: 'none', width: '100%', height: '100%' }}
    >
      <color attach="background" args={['#05020A']} />
      <fog attach="fog" args={['#080312', 9, 26]} />
      <CinematicTrailerScene
        pointerRef={pointerRef}
        startTimeMs={startTimeMs}
        prefersReduced={prefersReduced}
      />
    </Canvas>
  );
}
