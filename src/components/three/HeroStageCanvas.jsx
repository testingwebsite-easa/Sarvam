import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildSarvam3DGeometries } from './SarvamGlyphGeometry';

function createBrushedMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9E9270';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const h = 14 + Math.random() * 64;
    const v = 120 + Math.floor(Math.random() * 120);
    ctx.fillStyle = `rgba(${v}, ${Math.round(v * 0.9)}, ${Math.round(v * 0.55)}, 0.24)`;
    ctx.fillRect(x, y, 1 + Math.random() * 1.4, h);
  }
  for (let i = 0; i < 450; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 10 + Math.random() * 44;
    const v = 140 + Math.floor(Math.random() * 105);
    ctx.fillStyle = `rgba(${v}, ${Math.round(v * 0.88)}, ${Math.round(v * 0.5)}, 0.16)`;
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

  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 24 + Math.random() * 75;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, 'rgba(12, 12, 16, 0.78)');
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
  grad.addColorStop(0, 'rgba(255, 240, 196, 0.95)');
  grad.addColorStop(0.3, 'rgba(214, 142, 255, 0.55)');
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

  // Golden-white anamorphic cinema streak
  const streak = ctx.createLinearGradient(0, 64, 512, 64);
  streak.addColorStop(0, 'rgba(255, 190, 40, 0)');
  streak.addColorStop(0.24, 'rgba(255, 210, 70, 0.55)');
  streak.addColorStop(0.5, 'rgba(255, 252, 232, 1)');
  streak.addColorStop(0.76, 'rgba(255, 210, 70, 0.55)');
  streak.addColorStop(1, 'rgba(255, 190, 40, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, 60, 512, 8);

  const soft = ctx.createRadialGradient(256, 64, 2, 256, 64, 114);
  soft.addColorStop(0, 'rgba(255, 255, 245, 0.98)');
  soft.addColorStop(0.25, 'rgba(255, 214, 72, 0.68)');
  soft.addColorStop(0.6, 'rgba(168, 85, 247, 0.22)');
  soft.addColorStop(1, 'rgba(121, 56, 255, 0)');
  ctx.fillStyle = soft;
  ctx.beginPath();
  ctx.arc(256, 64, 114, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}

function createSparkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 240, 1)');
  grad.addColorStop(0.32, 'rgba(255, 216, 68, 0.92)');
  grad.addColorStop(0.7, 'rgba(255, 130, 16, 0.35)');
  grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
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

function easeInExpo(t) {
  const x = Math.max(0, Math.min(1, t));
  return x === 0 ? 0 : Math.pow(2, 10 * x - 10);
}

function CinematicTrailerScene({ pointerRef, startTimeMs, prefersReduced }) {
  const { camera, size } = useThree();
  const titleGroupRef = useRef(null);
  const flareRef = useRef(null);
  const coreBurstRef = useRef(null);
  const shockwaveRef = useRef(null);
  const backLightRef = useRef(null);
  const sparksRef = useRef(null);
  const smokeRefs = useRef([]);
  const rayRefs = useRef([]);
  const lookAtVec = useMemo(() => new THREE.Vector3(0, 0.45, 0), []);

  const { letters } = useMemo(() => buildSarvam3DGeometries(), []);

  const brushedMetalTex = useMemo(() => createBrushedMetalTexture(), []);
  const wetStoneTex = useMemo(() => createWetStoneTexture(), []);
  const smokeTex = useMemo(() => createSmokeCloudTexture(), []);
  const godRayTex = useMemo(() => createGodRayTexture(), []);
  const flareTex = useMemo(() => createAnamorphicFlareTexture(), []);
  const sparkTex = useMemo(() => createSparkTexture(), []);

  useEffect(() => {
    return () => {
      brushedMetalTex.dispose();
      wetStoneTex.dispose();
      smokeTex.dispose();
      godRayTex.dispose();
      flareTex.dispose();
      sparkTex.dispose();
      letters.forEach((l) => l.geometry.dispose());
    };
  }, [brushedMetalTex, wetStoneTex, smokeTex, godRayTex, flareTex, sparkTex, letters]);

  const smokeParticles = useMemo(() => {
    const items = [];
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

  // Rising & bursting golden ember sparks for Tamil cinema mass title-card energy
  const sparkCount = 130;
  const sparkMeta = useMemo(() => {
    const positions = new Float32Array(sparkCount * 3);
    const speeds = new Float32Array(sparkCount);
    const drift = new Float32Array(sparkCount);
    const phases = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 11.5;
      positions[i * 3 + 1] = Math.random() * 4.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
      speeds[i] = 0.65 + Math.random() * 1.45;
      drift[i] = (Math.random() - 0.5) * 0.85;
      phases[i] = Math.random() * Math.PI * 2;
    }
    return { positions, speeds, drift, phases };
  }, []);

  useFrame((state) => {
    const elapsed = prefersReduced
      ? 11.0
      : Math.max(0, (performance.now() - startTimeMs) / 1000);
    const t = state.clock.getElapsedTime();

    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
    const wideZ = Math.max(8.6, Math.min(24.0, 12.6 / aspect));

    // Tamil Cinema Mass Intro Camera + Slam Choreography
    // 0.0s-1.5s: Storm cloud burst + low silhouette
    // 1.5s-3.8s: Fast heroic whip-sweep across blazing golden SARVAM letters
    // 3.8s-4.55s: Rapid pull-back + monolith rises slightly then SLAMS down at 4.55s!
    // 4.55s-5.2s: Micro camera-shake impact thud + expanding golden shockwave ring
    // 5.2s-7.4s: Golden-white anamorphic lens flare blazes across SARVAM '27
    let camX = 0;
    let camY = 0.88;
    let camZ = wideZ;
    let lookX = 0;
    let lookY = 0.52;

    if (elapsed < 1.5) {
      const p = easeInOutCubic(elapsed / 1.5);
      camX = THREE.MathUtils.lerp(-0.4, -3.2, p);
      camY = THREE.MathUtils.lerp(0.65, 0.25, p);
      camZ = THREE.MathUtils.lerp(4.4, 3.15, p);
      lookX = THREE.MathUtils.lerp(-0.2, -1.65, p);
      lookY = THREE.MathUtils.lerp(0.65, 0.58, p);
    } else if (elapsed < 3.8) {
      const p = easeInOutCubic((elapsed - 1.5) / 2.3);
      camX = THREE.MathUtils.lerp(-3.2, 0.85, p);
      camY = THREE.MathUtils.lerp(0.25, 0.42, p);
      camZ = THREE.MathUtils.lerp(3.15, 3.95, p);
      lookX = THREE.MathUtils.lerp(-1.65, 0.75, p);
      lookY = THREE.MathUtils.lerp(0.58, 0.62, p);
    } else if (elapsed < 4.55) {
      const p = easeOutCubic((elapsed - 3.8) / 0.75);
      camX = THREE.MathUtils.lerp(0.85, 0, p);
      camY = THREE.MathUtils.lerp(0.42, 0.88, p);
      camZ = THREE.MathUtils.lerp(3.95, wideZ, p);
      lookX = THREE.MathUtils.lerp(0.75, 0, p);
      lookY = THREE.MathUtils.lerp(0.62, 0.52, p);
    } else {
      const px = pointerRef?.current?.x || 0;
      const py = pointerRef?.current?.y || 0;
      camX = THREE.MathUtils.lerp(camera.position.x, px * 0.45, 0.05);
      camY = THREE.MathUtils.lerp(camera.position.y, 0.88 + py * 0.22, 0.05);
      camZ = THREE.MathUtils.lerp(camera.position.z, wideZ, 0.08);
      lookX = 0;
      lookY = 0.52;
    }

    // Mass Title-Card SLAM onto the stage floor at t = 4.55s
    const slamStart = 4.15;
    const slamImpact = 4.55;
    if (titleGroupRef.current) {
      if (elapsed >= slamStart && elapsed < slamImpact) {
        // Hover & zoom forward slightly before the slam
        const prep = elapsed < 4.35 ? easeOutCubic((elapsed - slamStart) / 0.2) : 1 - easeInExpo((elapsed - 4.35) / 0.2);
        titleGroupRef.current.position.set(0, prep * 0.42, -0.2 + prep * 0.85);
        const sc = 1 + prep * 0.14;
        titleGroupRef.current.scale.set(sc, sc, sc);
      } else if (elapsed >= slamImpact && elapsed < slamImpact + 0.55) {
        const dtImpact = elapsed - slamImpact;
        const bounce = Math.exp(-dtImpact * 9.5) * Math.abs(Math.sin(dtImpact * 22)) * 0.06;
        titleGroupRef.current.position.set(0, bounce, -0.2);
        titleGroupRef.current.scale.set(1, 1, 1);
      } else {
        titleGroupRef.current.position.set(0, 0, -0.2);
        titleGroupRef.current.scale.set(1, 1, 1);
      }

      // Apply micro camera shake right at the slam impact (4.55s -> 5.15s)
      if (!prefersReduced && elapsed >= slamImpact && elapsed < slamImpact + 0.6) {
        const dtShake = elapsed - slamImpact;
        const decay = Math.exp(-dtShake * 7.5);
        camX += Math.sin(dtShake * 68) * 0.14 * decay;
        camY += Math.cos(dtShake * 54) * 0.16 * decay;
        camZ -= Math.sin(dtShake * 45) * 0.18 * decay;
      }
    }

    camera.position.set(camX, camY, camZ);
    lookAtVec.set(lookX, lookY, 0);
    camera.lookAt(lookAtVec);

    // Expanding Golden-Violet Shockwave Ring on Slam Impact
    if (shockwaveRef.current) {
      if (!prefersReduced && elapsed >= slamImpact && elapsed < slamImpact + 1.35) {
        const sp = (elapsed - slamImpact) / 1.35;
        const eased = easeOutCubic(sp);
        const ringScale = 0.5 + eased * 15.5;
        shockwaveRef.current.scale.set(ringScale, ringScale, 1);
        shockwaveRef.current.material.opacity = (1 - eased) * 0.85;
      } else {
        shockwaveRef.current.material.opacity = 0;
      }
    }

    // Rising Golden Embers (surging faster during impact!)
    if (sparksRef.current && !prefersReduced) {
      const posAttr = sparksRef.current.geometry.attributes.position;
      const arr = posAttr.array;
      const impactBoost =
        elapsed >= slamImpact && elapsed < slamImpact + 1.2 ? 3.2 : 1.0;

      for (let i = 0; i < sparkCount; i++) {
        let y = arr[i * 3 + 1] + sparkMeta.speeds[i] * 0.016 * impactBoost;
        let x =
          arr[i * 3] +
          Math.sin(t * 1.4 + sparkMeta.phases[i]) * 0.008 +
          sparkMeta.drift[i] * 0.006 * impactBoost;

        if (y > 4.6) {
          y = -0.05;
          x = (Math.random() - 0.5) * 11.0;
        }
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;
    }

    // Smoke curtains & floor mist
    const curtainPart = easeOutCubic(Math.min(1, elapsed / 4.4));
    for (let i = 0; i < smokeParticles.length; i++) {
      const mesh = smokeRefs.current[i];
      if (!mesh) continue;
      const p = smokeParticles[i];
      const driftX = Math.sin(t * p.speed + p.phase) * 0.48;
      const driftY = Math.cos(t * p.speed * 0.8 + p.phase) * 0.16;

      if (p.role === 'curtainLeft') {
        mesh.position.set(p.baseX - curtainPart * 4.0 + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (1 - curtainPart * 0.62);
      } else if (p.role === 'curtainRight') {
        mesh.position.set(p.baseX + curtainPart * 4.0 + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (1 - curtainPart * 0.62);
      } else if (p.role === 'floorMist') {
        mesh.position.set(p.baseX + driftX * 1.4, p.baseY + driftY * 0.35, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (0.45 + 0.55 * curtainPart);
      } else {
        mesh.position.set(p.baseX + driftX, p.baseY + driftY, p.baseZ);
        mesh.material.opacity = p.baseOpacity * (0.85 + Math.sin(t * 0.5 + p.phase) * 0.15);
      }
      mesh.rotation.z = p.phase + t * p.rotSpeed;
    }

    // Center Volumetric Burst (peaks at launch & slam)
    if (coreBurstRef.current) {
      const impactFlash =
        elapsed >= slamImpact && elapsed < slamImpact + 0.9
          ? Math.sin(((elapsed - slamImpact) / 0.9) * Math.PI) * 0.6
          : 0;
      const burstPulse =
        elapsed < 2.0
          ? 0.92 * easeOutCubic(Math.min(1, elapsed / 0.7))
          : 0.46 + impactFlash + Math.sin(t * 1.1) * 0.06;
      coreBurstRef.current.material.opacity = Math.min(1, burstPulse);
      const s =
        elapsed < 2.0
          ? 4.2 + elapsed * 1.8
          : 7.8 + impactFlash * 3.5 + Math.sin(t * 0.8) * 0.4;
      coreBurstRef.current.scale.set(s, s * 0.75, 1);
    }

    if (backLightRef.current) {
      const impactBoost =
        elapsed >= slamImpact && elapsed < slamImpact + 0.8
          ? Math.sin(((elapsed - slamImpact) / 0.8) * Math.PI) * 42
          : 0;
      backLightRef.current.intensity =
        (elapsed < 2.2 ? 28 + elapsed * 14 : 60 + Math.sin(t * 1.4) * 6) + impactBoost;
    }

    // God rays shimmer
    for (let i = 0; i < godRays.length; i++) {
      const rMesh = rayRefs.current[i];
      if (!rMesh) continue;
      const ray = godRays[i];
      const reveal = easeOutCubic(Math.min(1, Math.max(0, (elapsed - 0.5) / 2.6)));
      rMesh.material.opacity = reveal * (0.3 + Math.sin(t * 0.9 + ray.phase) * 0.09);
    }

    // Golden-White Anamorphic Horizontal Lens Flare Sweep (5.3s -> 7.6s)
    if (flareRef.current) {
      if (elapsed >= 5.3 && elapsed <= 7.6) {
        const fp = (elapsed - 5.3) / 2.3;
        const eased = easeInOutCubic(fp);
        const sweepX = THREE.MathUtils.lerp(-4.3, 1.65, eased);
        const bell = Math.sin(fp * Math.PI);
        flareRef.current.position.set(sweepX, 0.07, 0.58);
        flareRef.current.scale.set(6.4 + bell * 4.8, 1.2 + bell * 0.65, 1);
        flareRef.current.material.opacity = 0.2 + bell * 0.8;
      } else if (elapsed > 7.6) {
        const pulse = 0.24 + Math.sin(t * 1.6) * 0.08;
        flareRef.current.position.set(1.65, 0.07, 0.58);
        flareRef.current.scale.set(3.4, 0.75, 1);
        flareRef.current.material.opacity = pulse;
      } else {
        flareRef.current.material.opacity = 0;
      }
    }
  });

  return (
    <group>
      {/* Golden Key + Warm Rim + Royal Violet Backlight */}
      <ambientLight intensity={0.48} color="#3B2354" />
      <directionalLight position={[3, 6, 5]} intensity={2.6} color="#FFF3B0" />
      <directionalLight position={[-5, 3, 4]} intensity={1.9} color="#FFD23F" />
      <directionalLight position={[0, 1.5, 6]} intensity={1.3} color="#FFE57F" />
      <pointLight
        ref={backLightRef}
        position={[0, 1.4, -1.4]}
        intensity={60}
        color="#A855F7"
        distance={15}
      />
      <pointLight position={[0, -0.1, 2.5]} intensity={18} color="#FFD24C" distance={9} />

      {/* Wet Reflective Stage Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[36, 26]} />
        <meshStandardMaterial
          color="#171122"
          metalness={0.74}
          roughness={0.4}
          roughnessMap={wetStoneTex}
          bumpMap={wetStoneTex}
          bumpScale={0.015}
        />
      </mesh>

      {/* Expanding Mass Impact Shockwave Ring */}
      <mesh
        ref={shockwaveRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.01, -0.2]}
      >
        <ringGeometry args={[0.78, 0.94, 64]} />
        <meshBasicMaterial
          color="#FFD84D"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Center Volumetric Burst Glow */}
      <mesh ref={coreBurstRef} position={[0, 0.9, -1.6]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={smokeTex}
          color="#FDE68A"
          transparent
          opacity={0.62}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Radial Purple & Gold God-Rays Behind SARVAM '27 */}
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
            color={idx % 2 === 0 ? '#C084FC' : '#FCD34D'}
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Monumental 3D Golden-Yellow Metallic SARVAM '27 Letters */}
      <group ref={titleGroupRef} position={[0, 0, -0.2]}>
        {letters.map((item, idx) => (
          <mesh key={`${item.char}-${idx}`} geometry={item.geometry} position={[item.xOffset, 0, 0]}>
            <meshStandardMaterial
              color="#FFD53D"
              metalness={0.88}
              roughness={0.24}
              roughnessMap={brushedMetalTex}
              bumpMap={brushedMetalTex}
              bumpScale={0.016}
              emissive="#8A5200"
              emissiveIntensity={0.44}
            />
          </mesh>
        ))}

        {/* Warm Golden Mirrored Floor Reflection Ghost of SARVAM '27 */}
        <group scale={[1, -0.68, 1]} position={[0, -0.04, 0]}>
          {letters.map((item, idx) => (
            <mesh
              key={`ref-${item.char}-${idx}`}
              geometry={item.geometry}
              position={[item.xOffset, 0, 0]}
            >
              <meshBasicMaterial
                color="#E5A91A"
                transparent
                opacity={0.2}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Rising Golden Spark Embers */}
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
          opacity={0.92}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>

      {/* Golden-White Anamorphic Horizontal Lens Flare Sweep */}
      <mesh ref={flareRef} position={[0, 0.07, 0.58]}>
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
