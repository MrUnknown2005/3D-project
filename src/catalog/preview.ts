import * as THREE from 'three';

const cameraDirection = new THREE.Vector3(3.3, 2.35, 4.0).normalize();
const screenRight = new THREE.Vector3(0, 1, 0).cross(cameraDirection).normalize();
const screenUp = cameraDirection.clone().cross(screenRight);
const lightDirection = new THREE.Vector3(-.39, .62, .70).normalize();
const lateral = new THREE.Vector3();
const vertical = new THREE.Vector3();
const normal = new THREE.Vector3();

type Face = {
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
  depth: number;
  fill: string;
  opacity: number;
};

function pointToScreen(point: THREE.Vector3): THREE.Vector3 {
  return new THREE.Vector3(
    point.dot(screenRight),
    point.dot(screenUp),
    point.dot(cameraDirection),
  );
}

function shadeColor(color: THREE.RGB, shade: number): string {
  const channels = [color.r, color.g, color.b].map((channel) => Math.min(255, Math.round(channel * shade * 255)));
  return 'rgb(' + channels.join(',') + ')';
}

export function renderThumbnail(object: THREE.Object3D): string {
  const canvas = document.createElement('canvas');
  canvas.width = 216;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const sceneBounds = new THREE.Box2();
  const faces: Face[] = [];
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const worldPoint = new THREE.Vector3();
  object.updateMatrixWorld(true);

  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !(child.material instanceof THREE.MeshStandardMaterial)) return;
    const geometry = child.geometry as THREE.BufferGeometry;
    const mat = child.material;
    geometries.add(geometry);
    materials.add(mat);
    const positions = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const vertices = Array.from({ length: positions.count }, (_, i) => {
      const point = pointToScreen(worldPoint.fromBufferAttribute(positions, i).applyMatrix4(child.matrixWorld));
      sceneBounds.expandByPoint(new THREE.Vector2(point.x, point.y));
      return point;
    });
    const color = mat.color.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    const opacity = mat.transparent ? mat.opacity : 1;
    const triangleIndices = index?.count ?? vertices.length;
    const shadeCache = new Map<number, string>();
    for (let i = 0; i < triangleIndices; i += 3) {
      const a = vertices[index ? index.getX(i) : i];
      const b = vertices[index ? index.getX(i + 1) : i + 1];
      const c = vertices[index ? index.getX(i + 2) : i + 2];
      if (!a || !b || !c) continue;
      lateral.subVectors(b, a);
      vertical.subVectors(c, a);
      normal.crossVectors(lateral, vertical);
      if (normal.z <= 1e-12) continue;
      const diffuse = Math.max(0, normal.normalize().dot(lightDirection));
      const shade = Math.round((.69 + diffuse * .35 + mat.emissiveIntensity * .03 * Number(mat.emissive.getHex() !== 0)) * 20);
      if (!shadeCache.has(shade)) shadeCache.set(shade, shadeColor(color, shade / 20));
      faces.push({ a, b, c, depth: (a.z + b.z + c.z) / 3, fill: shadeCache.get(shade)!, opacity });
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  if (sceneBounds.isEmpty()) return '';

  const size = sceneBounds.getSize(new THREE.Vector2());
  const center = sceneBounds.getCenter(new THREE.Vector2());
  const scale = Math.min((canvas.width - 31) / size.x, (canvas.height - 25) / size.y);
  const left = canvas.width * .5 - center.x * scale;
  const top = canvas.height * .49 + center.y * scale;
  const bottom = top - sceneBounds.min.y * scale;
  const shadowWidth = Math.min(canvas.width * .37, size.x * scale * .32);
  const shade = ctx.createRadialGradient(canvas.width * .5, bottom - 2, 0, canvas.width * .5, bottom - 2, shadowWidth);
  shade.addColorStop(0, 'rgba(40,40,28,.24)');
  shade.addColorStop(1, 'rgba(40,40,28,0)');
  ctx.save();
  ctx.translate(0, bottom - 2);
  ctx.scale(1, .17);
  ctx.translate(0, 2 - bottom);
  ctx.fillStyle = shade;
  ctx.fillRect(0, bottom - shadowWidth - 2, canvas.width, shadowWidth * 2 + 3);
  ctx.restore();

  faces.sort((a, b) => a.depth - b.depth);
  ctx.lineJoin = 'round';
  ctx.lineWidth = .45;
  for (const face of faces) {
    ctx.beginPath();
    ctx.moveTo(left + face.a.x * scale, top - face.a.y * scale);
    ctx.lineTo(left + face.b.x * scale, top - face.b.y * scale);
    ctx.lineTo(left + face.c.x * scale, top - face.c.y * scale);
    ctx.closePath();
    ctx.globalAlpha = face.opacity;
    ctx.fillStyle = face.fill;
    ctx.fill();
    if (face.opacity === 1) {
      ctx.strokeStyle = face.fill;
      ctx.stroke();
    }
  }
  return canvas.toDataURL('image/png');
}

