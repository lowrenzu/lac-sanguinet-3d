/**
 * Moteur léger de rendu 3D Gaussian Splatting pour Three.js (sans dépendance externe).
 * Supporte :
 *  - .splat (format binaire 32 octets/splat : pos f32x3, scale f32x3, rgba u8x4, rot u8x4)
 *  - .ply   (format binaire little-endian 3DGS exporté par vid2scene / gsplat / nerfstudio)
 *
 * Tri en profondeur par radix/counting sort (O(N)) déclenché uniquement quand la caméra bouge.
 * Compositing hybride : depthTest=true, depthWrite=false -> les meshes solides Three.js
 * occultent proprement les splats au pixel près.
 */
import * as THREE from 'three';

const SH_C0 = 0.28209479177387814;

/**
 * Parse un buffer binaire .splat (32 octets / splat).
 * @param {ArrayBuffer} buffer
 */
export function parseSplatBuffer(buffer) {
  const count = Math.floor(buffer.byteLength / 32);
  const f32 = new Float32Array(buffer, 0, count * 8);
  const u8 = new Uint8Array(buffer, 0, count * 32);

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const colors = new Float32Array(count * 4);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i < count; i++) {
    const f = i * 8;
    const b = i * 32;
    // Convention .splat (Y vers le bas en CV) -> repère Three.js (Y vers le haut)
    const x = f32[f];
    const y = -f32[f + 1];
    const z = -f32[f + 2];

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }

    scales[i * 3] = Math.max(1e-4, Math.min(20, f32[f + 3]));
    scales[i * 3 + 1] = Math.max(1e-4, Math.min(20, f32[f + 4]));
    scales[i * 3 + 2] = Math.max(1e-4, Math.min(20, f32[f + 5]));

    colors[i * 4] = u8[b + 24] / 255;
    colors[i * 4 + 1] = u8[b + 25] / 255;
    colors[i * 4 + 2] = u8[b + 26] / 255;
    colors[i * 4 + 3] = u8[b + 27] / 255;

    let qw = (u8[b + 28] - 128) / 128;
    let qx = (u8[b + 29] - 128) / 128;
    let qy = (u8[b + 30] - 128) / 128;
    let qz = (u8[b + 31] - 128) / 128;
    const len = Math.hypot(qw, qx, qy, qz) || 1;
    // Miroir Y/Z cohérent avec (x, -y, -z)
    rotations[i * 4] = qw / len;
    rotations[i * 4 + 1] = qx / len;
    rotations[i * 4 + 2] = -qy / len;
    rotations[i * 4 + 3] = -qz / len;
  }

  return { count, positions, scales, rotations, colors, min, max };
}

/**
 * Parse un fichier .ply binaire little-endian 3DGS (vid2scene / gsplat / Polycam).
 * @param {ArrayBuffer} buffer
 */
export function parsePlyBuffer(buffer) {
  const u8 = new Uint8Array(buffer);
  const headerSlice = new TextDecoder().decode(u8.subarray(0, Math.min(8192, u8.length)));
  const endMarker = 'end_header\n';
  const endIdx = headerSlice.indexOf(endMarker);
  if (endIdx < 0) throw new Error('En-tête PLY introuvable.');

  const headerText = headerSlice.slice(0, endIdx);
  const dataOffset = endIdx + endMarker.length;

  let count = 0;
  const props = [];
  let inVertex = false;
  const typeSize = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, int: 4, uint: 4, short: 2, ushort: 2 };

  for (const rawLine of headerText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('element vertex')) {
      count = parseInt(line.split(/\s+/)[2], 10);
      inVertex = true;
    } else if (line.startsWith('element ')) {
      inVertex = false;
    } else if (inVertex && line.startsWith('property ')) {
      const [, type, name] = line.split(/\s+/);
      props.push({ type, name, size: typeSize[type] ?? 4 });
    }
  }

  if (!count) throw new Error('Aucun sommet dans le fichier PLY.');

  let stride = 0;
  const offsets = {};
  for (const p of props) {
    offsets[p.name] = { offset: stride, type: p.type };
    stride += p.size;
  }

  const dv = new DataView(buffer, dataOffset);
  const readVal = (base, propName, fallback = 0) => {
    const p = offsets[propName];
    if (!p) return fallback;
    if (p.type === 'uchar' || p.type === 'uint8') return dv.getUint8(base + p.offset);
    if (p.type === 'double') return dv.getFloat64(base + p.offset, true);
    return dv.getFloat32(base + p.offset, true);
  };

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const colors = new Float32Array(count * 4);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const hasFdc = Boolean(offsets.f_dc_0);

  for (let i = 0; i < count; i++) {
    const base = i * stride;
    const x = readVal(base, 'x');
    const y = -readVal(base, 'y');
    const z = -readVal(base, 'z');
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;

    scales[i * 3] = Math.min(20, Math.exp(readVal(base, 'scale_0', -4)));
    scales[i * 3 + 1] = Math.min(20, Math.exp(readVal(base, 'scale_1', -4)));
    scales[i * 3 + 2] = Math.min(20, Math.exp(readVal(base, 'scale_2', -4)));

    if (hasFdc) {
      colors[i * 4] = Math.min(1, Math.max(0, 0.5 + SH_C0 * readVal(base, 'f_dc_0')));
      colors[i * 4 + 1] = Math.min(1, Math.max(0, 0.5 + SH_C0 * readVal(base, 'f_dc_1')));
      colors[i * 4 + 2] = Math.min(1, Math.max(0, 0.5 + SH_C0 * readVal(base, 'f_dc_2')));
    } else {
      colors[i * 4] = readVal(base, 'red', 200) / 255;
      colors[i * 4 + 1] = readVal(base, 'green', 200) / 255;
      colors[i * 4 + 2] = readVal(base, 'blue', 200) / 255;
    }
    const op = readVal(base, 'opacity', 2);
    colors[i * 4 + 3] = 1 / (1 + Math.exp(-op));

    let qw = readVal(base, 'rot_0', 1);
    let qx = readVal(base, 'rot_1', 0);
    let qy = readVal(base, 'rot_2', 0);
    let qz = readVal(base, 'rot_3', 0);
    const len = Math.hypot(qw, qx, qy, qz) || 1;
    rotations[i * 4] = qw / len;
    rotations[i * 4 + 1] = qx / len;
    rotations[i * 4 + 2] = -qy / len;
    rotations[i * 4 + 3] = -qz / len;
  }

  return { count, positions, scales, rotations, colors, min, max };
}

const VERT = /* glsl */ `
precision highp float;

attribute vec3 aSplatPos;
attribute vec3 aSplatScale;
attribute vec4 aSplatRot;
attribute vec4 aSplatColor;

uniform vec2 uViewport;
uniform vec2 uFocal;
uniform float uSplatScale;

varying vec4 vColor;
varying vec2 vQuad;

mat3 quatToMat3(vec4 q) {
  float w = q.x, x = q.y, y = q.z, z = q.w;
  return mat3(
    1.0 - 2.0*(y*y + z*z), 2.0*(x*y + w*z),       2.0*(x*z - w*y),
    2.0*(x*y - w*z),       1.0 - 2.0*(x*x + z*z), 2.0*(y*z + w*x),
    2.0*(x*z + w*y),       2.0*(y*z - w*x),       1.0 - 2.0*(x*x + y*y)
  );
}

void main() {
  vec4 viewPos = modelViewMatrix * vec4(aSplatPos, 1.0);
  if (viewPos.z > -0.15) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    vColor = vec4(0.0);
    vQuad = vec2(0.0);
    return;
  }

  vec4 clipCenter = projectionMatrix * viewPos;
  vec3 ndcCenter = clipCenter.xyz / clipCenter.w;
  if (abs(ndcCenter.x) > 1.35 || abs(ndcCenter.y) > 1.35) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    vColor = vec4(0.0);
    vQuad = vec2(0.0);
    return;
  }

  mat3 R = quatToMat3(aSplatRot);
  vec3 sc = aSplatScale * uSplatScale;
  mat3 S = mat3(sc.x, 0.0, 0.0, 0.0, sc.y, 0.0, 0.0, 0.0, sc.z);
  mat3 M = mat3(modelViewMatrix) * R * S;
  mat3 cov3d = M * transpose(M);

  float z = -viewPos.z;
  float tx = clamp(viewPos.x / z, -1.3, 1.3) * z;
  float ty = clamp(viewPos.y / z, -1.3, 1.3) * z;

  mat3 J = mat3(
    uFocal.x / z, 0.0, -(uFocal.x * tx) / (z * z),
    0.0, uFocal.y / z, -(uFocal.y * ty) / (z * z),
    0.0, 0.0, 0.0
  );
  mat3 cov2d = J * cov3d * transpose(J);

  float a = cov2d[0][0] + 0.3;
  float b = cov2d[0][1];
  float c = cov2d[1][1] + 0.3;

  float mid = 0.5 * (a + c);
  float det = max(0.0, a * c - b * b);
  float root = sqrt(max(0.01, mid * mid - det));
  float lambda1 = mid + root;
  float lambda2 = max(0.1, mid - root);

  vec2 diagVec = normalize(vec2(b, lambda1 - a) + vec2(1e-6, 0.0));
  vec2 majorAxis = min(sqrt(2.0 * lambda1), 240.0) * diagVec;
  vec2 minorAxis = min(sqrt(2.0 * lambda2), 240.0) * vec2(diagVec.y, -diagVec.x);

  vec2 quad = position.xy;
  vec2 offsetPx = quad.x * majorAxis + quad.y * minorAxis;
  vec2 offsetNdc = (offsetPx / uViewport) * 2.0;

  gl_Position = vec4(ndcCenter.xy + offsetNdc, ndcCenter.z, 1.0);
  vColor = aSplatColor;
  vQuad = quad * 2.0;
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec4 vColor;
varying vec2 vQuad;

void main() {
  float r2 = dot(vQuad, vQuad);
  if (r2 > 4.0) discard;
  float alpha = exp(-0.5 * r2) * vColor.a;
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(vColor.rgb * alpha, alpha);
}
`;

export class GaussianSplatMesh extends THREE.Mesh {
  constructor(data) {
    const baseQuad = new THREE.PlaneGeometry(2, 2);
    const geom = new THREE.InstancedBufferGeometry();
    geom.index = baseQuad.index;
    geom.attributes.position = baseQuad.attributes.position;
    geom.instanceCount = data.count;
    baseQuad.dispose();

    const posAttr = new THREE.InstancedBufferAttribute(new Float32Array(data.positions), 3);
    const scaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(data.scales), 3);
    const rotAttr = new THREE.InstancedBufferAttribute(new Float32Array(data.rotations), 4);
    const colAttr = new THREE.InstancedBufferAttribute(new Float32Array(data.colors), 4);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    scaleAttr.setUsage(THREE.DynamicDrawUsage);
    rotAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);

    geom.setAttribute('aSplatPos', posAttr);
    geom.setAttribute('aSplatScale', scaleAttr);
    geom.setAttribute('aSplatRot', rotAttr);
    geom.setAttribute('aSplatColor', colAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uViewport: { value: new THREE.Vector2(1280, 720) },
        uFocal: { value: new THREE.Vector2(800, 800) },
        uSplatScale: { value: 1.0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });

    super(geom, mat);
    this.frustumCulled = false;
    this.renderOrder = 2;

    this._src = data;
    this._count = data.count;
    this._depths = new Float32Array(data.count);
    this._order = new Uint32Array(data.count);
    this._buckets = new Uint32Array(65536);
    this._lastViewDir = new THREE.Vector3(99, 99, 99);
    this._lastCamPos = new THREE.Vector3(99, 99, 99);

    // Recentrer l'objet horizontalement avec base au sol
    const cx = (data.min[0] + data.max[0]) * 0.5;
    const cz = (data.min[2] + data.max[2]) * 0.5;
    const minY = data.min[1];
    this.position.set(-cx, -minY, -cz);
  }

  get splatCount() {
    return this._count;
  }

  /**
   * Met à jour les uniforms de projection et trie les splats d'avant en arrière
   * (compatible avec le blending front-to-back OneMinusDstAlpha / One).
   */
  update(camera, renderer) {
    const size = renderer.getSize(new THREE.Vector2());
    const dpr = renderer.getPixelRatio();
    const w = size.x * dpr;
    const h = size.y * dpr;
    this.material.uniforms.uViewport.value.set(w, h);

    const fy = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
    this.material.uniforms.uFocal.value.set(fy, fy);

    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    if (
      camDir.distanceToSquared(this._lastViewDir) < 1e-4 &&
      camera.position.distanceToSquared(this._lastCamPos) < 1e-4
    ) {
      return;
    }
    this._lastViewDir.copy(camDir);
    this._lastCamPos.copy(camera.position);

    this._sortFrontToBack(camera);
  }

  _sortFrontToBack(camera) {
    const n = this._count;
    if (!n) return;
    const m = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, this.matrixWorld);
    const e = m.elements;
    const m2 = e[2], m6 = e[6], m10 = e[10], m14 = e[14];
    const srcPos = this._src.positions;
    const depths = this._depths;

    let minD = Infinity;
    let maxD = -Infinity;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      const d = -(m2 * srcPos[j] + m6 * srcPos[j + 1] + m10 * srcPos[j + 2] + m14);
      depths[i] = d;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }

    const range = Math.max(1e-5, maxD - minD);
    const invRange = 65535 / range;
    const buckets = this._buckets;
    buckets.fill(0);

    for (let i = 0; i < n; i++) {
      const key = Math.min(65535, Math.max(0, ((depths[i] - minD) * invRange) | 0));
      buckets[key]++;
    }

    let sum = 0;
    for (let k = 0; k < 65536; k++) {
      const c = buckets[k];
      buckets[k] = sum;
      sum += c;
    }

    const order = this._order;
    for (let i = 0; i < n; i++) {
      const key = Math.min(65535, Math.max(0, ((depths[i] - minD) * invRange) | 0));
      order[n - 1 - buckets[key]++] = i;
    }

    const posArr = this.geometry.attributes.aSplatPos.array;
    const scaleArr = this.geometry.attributes.aSplatScale.array;
    const rotArr = this.geometry.attributes.aSplatRot.array;
    const colArr = this.geometry.attributes.aSplatColor.array;
    const { scales, rotations, colors } = this._src;

    for (let i = 0; i < n; i++) {
      const srcIdx = order[i];
      const i3 = i * 3, s3 = srcIdx * 3;
      const i4 = i * 4, s4 = srcIdx * 4;
      posArr[i3] = srcPos[s3];
      posArr[i3 + 1] = srcPos[s3 + 1];
      posArr[i3 + 2] = srcPos[s3 + 2];
      scaleArr[i3] = scales[s3];
      scaleArr[i3 + 1] = scales[s3 + 1];
      scaleArr[i3 + 2] = scales[s3 + 2];
      rotArr[i4] = rotations[s4];
      rotArr[i4 + 1] = rotations[s4 + 1];
      rotArr[i4 + 2] = rotations[s4 + 2];
      rotArr[i4 + 3] = rotations[s4 + 3];
      colArr[i4] = colors[s4];
      colArr[i4 + 1] = colors[s4 + 1];
      colArr[i4 + 2] = colors[s4 + 2];
      colArr[i4 + 3] = colors[s4 + 3];
    }

    this.geometry.attributes.aSplatPos.needsUpdate = true;
    this.geometry.attributes.aSplatScale.needsUpdate = true;
    this.geometry.attributes.aSplatRot.needsUpdate = true;
    this.geometry.attributes.aSplatColor.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
