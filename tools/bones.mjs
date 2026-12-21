// glb の骨の休み姿勢の世界座標を出す（ragdoll の寸法を決める）
import fs from 'fs';
const f = process.argv[2];
const b = fs.readFileSync(f);
const len = b.readUInt32LE(12);
const j = JSON.parse(b.slice(20, 20 + len).toString());
const N = j.nodes;
const par = {};
N.forEach((n, i) => (n.children || []).forEach(c => par[c] = i));
function mat(n) { // TRS -> 4x4 (列優先)
  const t = n.translation || [0,0,0], r = n.rotation || [0,0,0,1], s = n.scale || [1,1,1];
  const [x,y,z,w] = r;
  const m = [1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0, 2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0, 2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0, t[0], t[1], t[2], 1];
  for (let i=0;i<3;i++){ m[i]*=s[0]; m[4+i]*=s[1]; m[8+i]*=s[2]; }
  return m;
}
function mul(a,b){const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function world(i){ let m = mat(N[i]); let p = par[i]; while (p !== undefined) { m = mul(mat(N[p]), m); p = par[p]; } return m; }
const want = ['pelvis','spine_01','spine_02','spine_03','neck_01','head','clavicle_l','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l','ball_l','upperarm_r','lowerarm_r','hand_r','thigh_r','calf_r','foot_r','ball_r'];
const out = {};
N.forEach((n,i) => { if (want.includes(n.name)) { const m = world(i); out[n.name] = [m[12],m[13],m[14]].map(v=>+v.toFixed(3)); } });
console.log(JSON.stringify(out));
console.log('meshes', j.meshes.map(m=>m.name), 'skins', j.skins.length, 'images', (j.images||[]).length);
