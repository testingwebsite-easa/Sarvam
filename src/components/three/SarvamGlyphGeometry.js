import * as THREE from 'three';

function createS() {
  const s = new THREE.Shape();
  // Bold geometric S (0..0.78 width, 0..1.14 height)
  s.moveTo(0.74, 0.90);
  s.lineTo(0.55, 0.90);
  s.quadraticCurveTo(0.54, 0.97, 0.39, 0.97);
  s.quadraticCurveTo(0.24, 0.97, 0.24, 0.86);
  s.quadraticCurveTo(0.24, 0.77, 0.44, 0.71);
  s.lineTo(0.54, 0.68);
  s.quadraticCurveTo(0.78, 0.61, 0.78, 0.36);
  s.quadraticCurveTo(0.78, 0.00, 0.39, 0.00);
  s.quadraticCurveTo(0.02, 0.00, 0.01, 0.34);
  s.lineTo(0.22, 0.34);
  s.quadraticCurveTo(0.23, 0.17, 0.39, 0.17);
  s.quadraticCurveTo(0.56, 0.17, 0.56, 0.32);
  s.quadraticCurveTo(0.56, 0.44, 0.38, 0.50);
  s.lineTo(0.27, 0.53);
  s.quadraticCurveTo(0.03, 0.60, 0.03, 0.85);
  s.quadraticCurveTo(0.03, 1.14, 0.39, 1.14);
  s.quadraticCurveTo(0.73, 1.14, 0.74, 0.90);
  s.closePath();
  return { shape: s, width: 0.80 };
}

function createA() {
  const s = new THREE.Shape();
  s.moveTo(0.00, 0.00);
  s.lineTo(0.28, 1.14);
  s.lineTo(0.58, 1.14);
  s.lineTo(0.86, 0.00);
  s.lineTo(0.64, 0.00);
  s.lineTo(0.58, 0.26);
  s.lineTo(0.28, 0.26);
  s.lineTo(0.22, 0.00);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(0.32, 0.44);
  hole.lineTo(0.54, 0.44);
  hole.lineTo(0.43, 0.92);
  hole.closePath();
  s.holes.push(hole);

  return { shape: s, width: 0.86 };
}

function createR() {
  const s = new THREE.Shape();
  s.moveTo(0.00, 0.00);
  s.lineTo(0.00, 1.14);
  s.lineTo(0.48, 1.14);
  s.quadraticCurveTo(0.79, 1.14, 0.79, 0.80);
  s.quadraticCurveTo(0.79, 0.54, 0.56, 0.48);
  s.lineTo(0.81, 0.00);
  s.lineTo(0.57, 0.00);
  s.lineTo(0.35, 0.46);
  s.lineTo(0.22, 0.46);
  s.lineTo(0.22, 0.00);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(0.22, 0.64);
  hole.lineTo(0.22, 0.96);
  hole.lineTo(0.44, 0.96);
  hole.quadraticCurveTo(0.57, 0.96, 0.57, 0.80);
  hole.quadraticCurveTo(0.57, 0.64, 0.44, 0.64);
  hole.closePath();
  s.holes.push(hole);

  return { shape: s, width: 0.82 };
}

function createV() {
  const s = new THREE.Shape();
  s.moveTo(0.00, 1.14);
  s.lineTo(0.23, 1.14);
  s.lineTo(0.43, 0.28);
  s.lineTo(0.63, 1.14);
  s.lineTo(0.86, 1.14);
  s.lineTo(0.55, 0.00);
  s.lineTo(0.31, 0.00);
  s.closePath();
  return { shape: s, width: 0.86 };
}

function createM() {
  const s = new THREE.Shape();
  s.moveTo(0.00, 0.00);
  s.lineTo(0.00, 1.14);
  s.lineTo(0.25, 1.14);
  s.lineTo(0.49, 0.42);
  s.lineTo(0.73, 1.14);
  s.lineTo(0.98, 1.14);
  s.lineTo(0.98, 0.00);
  s.lineTo(0.77, 0.00);
  s.lineTo(0.77, 0.72);
  s.lineTo(0.57, 0.14);
  s.lineTo(0.41, 0.14);
  s.lineTo(0.21, 0.72);
  s.lineTo(0.21, 0.00);
  s.closePath();
  return { shape: s, width: 0.98 };
}

function createApostrophe() {
  const s = new THREE.Shape();
  s.moveTo(0.06, 0.76);
  s.lineTo(0.18, 0.76);
  s.lineTo(0.24, 1.14);
  s.lineTo(0.04, 1.14);
  s.closePath();
  return { shape: s, width: 0.26 };
}

function create2() {
  const s = new THREE.Shape();
  s.moveTo(0.02, 0.00);
  s.lineTo(0.02, 0.19);
  s.lineTo(0.42, 0.62);
  s.quadraticCurveTo(0.55, 0.76, 0.55, 0.86);
  s.quadraticCurveTo(0.55, 0.97, 0.40, 0.97);
  s.quadraticCurveTo(0.24, 0.97, 0.23, 0.80);
  s.lineTo(0.02, 0.80);
  s.quadraticCurveTo(0.03, 1.14, 0.40, 1.14);
  s.quadraticCurveTo(0.77, 1.14, 0.77, 0.85);
  s.quadraticCurveTo(0.77, 0.65, 0.58, 0.47);
  s.lineTo(0.29, 0.18);
  s.lineTo(0.78, 0.18);
  s.lineTo(0.78, 0.00);
  s.closePath();
  return { shape: s, width: 0.80 };
}

function create7() {
  const s = new THREE.Shape();
  s.moveTo(0.02, 1.14);
  s.lineTo(0.78, 1.14);
  s.lineTo(0.78, 0.96);
  s.lineTo(0.38, 0.00);
  s.lineTo(0.14, 0.00);
  s.lineTo(0.53, 0.95);
  s.lineTo(0.02, 0.95);
  s.closePath();
  return { shape: s, width: 0.80 };
}

const GLYPHS = {
  S: createS,
  A: createA,
  R: createR,
  V: createV,
  M: createM,
  "'": createApostrophe,
  '2': create2,
  '7': create7,
};

export function buildSarvam3DGeometries() {
  const tokens = ['S', 'A', 'R', 'V', 'A', 'M', ' ', "'", '2', '7'];
  const kerning = 0.12;
  const spaceGap = 0.24;

  const extrudeSettings = {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.032,
    bevelOffset: 0,
    bevelSegments: 3,
    curveSegments: 16,
  };

  let cursor = 0;
  const items = [];

  for (const ch of tokens) {
    if (ch === ' ') {
      cursor += spaceGap;
      continue;
    }
    const factory = GLYPHS[ch];
    if (!factory) continue;
    const { shape, width } = factory();
    const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geometry.computeVertexNormals();
    items.push({
      char: ch,
      geometry,
      xOffset: cursor,
      width,
    });
    cursor += width + kerning;
  }

  const totalWidth = Math.max(0, cursor - kerning);
  const centerShift = totalWidth * 0.5;
  for (const item of items) {
    item.xOffset -= centerShift;
  }

  return {
    letters: items,
    totalWidth,
    height: 1.14,
  };
}
