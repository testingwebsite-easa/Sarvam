import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function CulturalSculpture({ pointer }) {
  const groupRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const coreRef = useRef(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.14;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        pointer.current.y * 0.25,
        0.05
      );
      groupRef.current.rotation.z = THREE.MathUtils.lerp(
        groupRef.current.rotation.z,
        -pointer.current.x * 0.22,
        0.05
      );
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = t * 0.34;
      ring1Ref.current.rotation.y = t * 0.18;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * 0.28;
      ring2Ref.current.rotation.z = t * 0.22;
    }
    if (coreRef.current) {
      coreRef.current.position.y = Math.sin(t * 1.4) * 0.14;
      coreRef.current.rotation.y -= delta * 0.38;
      coreRef.current.rotation.x += delta * 0.22;
    }
  });

  const shards = useMemo(
    () => [
      { pos: [-2.4, 1.2, -0.7], scale: 0.22, color: '#D7FF3F' },
      { pos: [2.5, -0.8, -0.6], scale: 0.25, color: '#FF287B' },
      { pos: [1.85, 1.5, -1.1], scale: 0.18, color: '#FF641E' },
      { pos: [-1.95, -1.35, -0.9], scale: 0.2, color: '#7938FF' },
      { pos: [0.4, -1.85, 0.3], scale: 0.14, color: '#FFF4E4' },
    ],
    []
  );

  return (
    <group ref={groupRef} position={[1.1, 0.15, 0]}>
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.82, 0]} />
        <meshStandardMaterial
          color="#1B1330"
          metalness={0.88}
          roughness={0.16}
          emissive="#7938FF"
          emissiveIntensity={0.45}
        />
      </mesh>

      <mesh>
        <icosahedronGeometry args={[1.22, 1]} />
        <meshStandardMaterial
          color="#D7FF3F"
          wireframe
          transparent
          opacity={0.28}
          emissive="#D7FF3F"
          emissiveIntensity={0.5}
        />
      </mesh>

      <mesh ref={ring1Ref}>
        <torusGeometry args={[1.78, 0.03, 20, 96]} />
        <meshStandardMaterial
          color="#FF287B"
          metalness={0.92}
          roughness={0.14}
          emissive="#FF287B"
          emissiveIntensity={0.7}
        />
      </mesh>

      <mesh ref={ring2Ref}>
        <torusGeometry args={[2.28, 0.024, 16, 96]} />
        <meshStandardMaterial
          color="#FF641E"
          metalness={0.88}
          roughness={0.18}
          emissive="#FF641E"
          emissiveIntensity={0.6}
        />
      </mesh>

      {shards.map((shard, index) => (
        <mesh key={index} position={shard.pos} scale={shard.scale}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color={shard.color}
            metalness={0.78}
            roughness={0.2}
            emissive={shard.color}
            emissiveIntensity={0.75}
          />
        </mesh>
      ))}
    </group>
  );
}

function FloatingEmbers({ count = 140 }) {
  const pointsRef = useRef(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 14;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 9;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    return arr;
  }, [count]);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const t = state.clock.getElapsedTime();
    pointsRef.current.rotation.y = t * 0.025;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.045}
        color="#FFF4E4"
        transparent
        opacity={0.72}
        sizeAttenuation
      />
    </points>
  );
}

export default function HeroStageCanvas({ pointerRef }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 6.2], fov: 45 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ pointerEvents: 'none' }}
    >
      <ambientLight intensity={0.45} />
      <pointLight position={[4, 3, 4]} intensity={48} color="#FF287B" distance={15} />
      <pointLight position={[-4, -2, 3]} intensity={40} color="#D7FF3F" distance={15} />
      <pointLight position={[0, 4, -2]} intensity={38} color="#FF641E" distance={13} />
      <directionalLight position={[0, 5, 5]} intensity={1.4} color="#7938FF" />
      <CulturalSculpture pointer={pointerRef} />
      <FloatingEmbers />
    </Canvas>
  );
}
