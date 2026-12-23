// The GLBs contain conventional materials as well as a standalone greeting clip.
// Keep the stitches smooth and build a short nap on the plush parts in the browser.
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from './three.min.js';

const vertex = `
  varying vec3 n, point;
  varying vec2 tex;
  varying float tone;
  #ifdef PILE
    attribute float fibre;
  #endif
  void main(){
    point = position;
    tex = uv;
    n = normalMatrix * normal;
    tone = 1.;
    #ifdef PILE
      tone = fibre;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;
const fragment = `
  varying vec3 n, point;
  varying vec2 tex;
  varying float tone;
  uniform vec3 dye;
  uniform sampler2D fleece;
  uniform float cushion, embroidery;
  uniform float plush, belly, chin;
  float hash(vec3 v){
    v=fract(v*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yxz+33.33);
    return fract((v.x+v.y)*v.z);
  }
  void main(){
    vec3 N=normalize(n);
    vec3 key=normalize(vec3(-.54,.82,.87));
    float lit=clamp(.5+.5*dot(N,key),0.,1.);
    float rim=pow(1.-clamp(N.z,0.,1.),2.);
    float shadow=1.-belly*.135*smoothstep(10.,41.,point.y)-chin*.062*(1.-smoothstep(-45.,-16.,point.y));
    vec3 base=dye;
    #ifdef WEAVE
      base=1.055*pow(max(vec3(0.),texture2D(fleece,tex).rgb),vec3(1./2.4))-.055;
    #endif
    vec3 c=base*(.49+.57*lit)*shadow;
    c+=vec3(1.,.89,.73)*(.056*pow(lit,6.)+rim*(.039+.116*plush));
    c+=vec3(.022,.016,.027)*max(0.,-N.x);
    c*=tone;
    vec3 grain=point*vec3(2.9,1.2,2.4);
    grain.x+=.86*sin(.47*point.y+.12*point.x);
    c+=plush*.034*(hash(floor(grain))-.5);
    c+=embroidery*.019*sin(23.*point.y+point.x*5.);
    if(cushion>.5){
       vec2 v=point.xy*vec2(371.,458.);
       c*=.92+.085*smoothstep(0.,.2,point.z);
       c+=.045*(hash(floor(point*333.))-.5)+.014*sin(v.x+cos(v.y));
    }
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }`;

const nap = { Marigold: 4.1, Fawn: 4.25, Mocha: 1.28, Peach: 0.8 };
function fabric(mesh, furry, pile = false) {
  return new ShaderMaterial({
    uniforms: {
      fleece: { value: mesh.material.map },
      cushion: { value: Number(mesh.name === 'Cushion') },
      embroidery: { value: Number(['Thread', 'Red', 'Velvet'].includes(mesh.material.name)) },
      dye: { value: mesh.material.color.clone().convertLinearToSRGB() },
      plush: { value: furry ? 1 : 0 },
      belly: { value: Number(mesh.name === 'Belly') },
      chin: { value: Number(mesh.name === 'Face') },
    },
    defines: { ...(pile && { PILE: 1 }), ...(mesh.material.map && { WEAVE: 1 }) },
    side: DoubleSide,
    vertexShader: vertex,
    fragmentShader: fragment,
  });
}

// Sample by triangle area, not vertex count, so the nap stays even at the poles.
// One triangle per tapered strand. The strands follow their parent joint.
function strands(mesh, length, random) {
  const {
    index,
    attributes: { position, normal, uv },
  } = mesh.geometry;
  const xyz = [],
    norm = [],
    tex = [],
    shade = [];
  const a = new Vector3(),
    b = a.clone(),
    c = a.clone(),
    na = a.clone(),
    nb = a.clone(),
    nc = a.clone();
  const u = a.clone(),
    v = a.clone(),
    p = a.clone(),
    n = a.clone(),
    side = a.clone(),
    tip = a.clone();
  const face = mesh.name === 'Face';
  const density = length > 2 ? 0.68 : 0.43;
  for (let i = 0; i < index.count; i += 3) {
    const [i0, i1, i2] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    a.fromBufferAttribute(position, i0);
    b.fromBufferAttribute(position, i1);
    c.fromBufferAttribute(position, i2);
    na.fromBufferAttribute(normal, i0);
    nb.fromBufferAttribute(normal, i1);
    nc.fromBufferAttribute(normal, i2);
    const count = Math.floor(
      u.subVectors(b, a).cross(v.subVectors(c, a)).length() * 0.5 * density + random(),
    );
    for (let j = 0; j < count; j++) {
      const s = Math.sqrt(random()),
        t = random() * s;
      p.copy(a)
        .multiplyScalar(1 - s)
        .addScaledVector(b, s - t)
        .addScaledVector(c, t);
      n.copy(na)
        .multiplyScalar(1 - s)
        .addScaledVector(nb, s - t)
        .addScaledVector(nc, t)
        .normalize();
      const short =
        (mesh.name.startsWith('Fur') && p.z > 8) ||
        (face && p.z > 13 && p.y < 23 && p.y > -31 && Math.abs(p.x) < 42);
      if (uv && mesh.material.map) {
        const x = uv.getX(i0) * (1 - s) + uv.getX(i1) * (s - t) + uv.getX(i2) * t;
        const y = uv.getY(i0) * (1 - s) + uv.getY(i1) * (s - t) + uv.getY(i2) * t;
        tex.push(x, y, x, y, x, y);
      }
      const h = length * (0.48 + random() * 0.88) * (short ? 0.3 : 1);
      side
        .set(random() - 0.5, random() - 0.5, random() - 0.5)
        .cross(n)
        .normalize()
        .multiplyScalar(0.24 + random() * 0.39);
      tip.copy(p).addScaledVector(n, h * 0.5);
      const flow = Math.sin(p.y * 0.097 + p.x * 0.071) + 0.39 * Math.sin(p.y * 0.21 - p.x * 0.13);
      tip.x += h * (0.42 * flow + (random() - 0.5) * 0.67);
      tip.y += h * (0.58 * random() - 0.75 + 0.21 * flow);
      tip.z += h * (random() - 0.5);
      p.addScaledVector(n, -0.09);
      xyz.push(
        p.x - side.x,
        p.y - side.y,
        p.z - side.z,
        p.x + side.x,
        p.y + side.y,
        p.z + side.z,
        tip.x,
        tip.y,
        tip.z,
      );
      const color = 0.9 + random() * 0.185;
      shade.push(color * 0.88, color * 0.88, color * 1.105);
      for (let k = 0; k < 3; k++) norm.push(n.x, n.y, n.z);
    }
  }
  const geometry = new BufferGeometry();
  if (tex.length) geometry.setAttribute('uv', new Float32BufferAttribute(tex, 2));
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(norm, 3));
  geometry.setAttribute('fibre', new Float32BufferAttribute(shade, 1));
  return new Mesh(geometry, fabric(mesh, true, true));
}

export function dress(root) {
  let seed = 187;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const parts = [],
    fur = [];
  root.traverse((m) => {
    if (m.isMesh) parts.push(m);
  });
  for (const part of parts) {
    const length = nap[part.material.name];
    if (length) {
      const hair = strands(part, length, random);
      part.add(hair);
      fur.push(hair);
    }
    part.material = fabric(part, !!length);
  }
  return fur;
}
