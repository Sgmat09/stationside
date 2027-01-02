// The studio: each room is a session, each dev a conversation, each robot an agent.
// Contract with the server: docs/PROTOCOL.md. Hand-written WebGL2, no library.
// This file is the base. The scenes that follow computer usage are modules (machines.js, genres.js, ambiances.js, moments.js); what they
// can call: MODULES, PC, grains, lumiere, confie, placeLibre.
'use strict';

// ───────────────────────── Tools ─────────────────────────
const PARAM = new URLSearchParams(location.search);
const borne = (v, a, b) => v < a ? a : v > b ? b : v;
const mel = (a, b, t) => a + (b - a) * t;
const doux = (a, b, v) => { const t = borne((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const empreinte = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
const alea = graine => () => { graine = (graine + 0x6D2B79F5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const memoCoul = new Map();
const lin = hex => { let c = memoCoul.get(hex); if (!c) { const f = v => Math.pow(v / 255, 2.2); c = [f(hex >> 16 & 255), f(hex >> 8 & 255), f(hex & 255)]; memoCoul.set(hex, c); } return c; };
const nuance = (hex, k) => { const f = d => borne(Math.round((hex >> d & 255) * k), 0, 255) << d; return f(16) | f(8) | f(0); };

// Matrices: [X axis, Y axis, Z axis, position]
const ID = [1,0,0, 0,1,0, 0,0,1, 0,0,0];
const mul = (a, b) => [
  a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
  a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
  a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
  a[0]*b[9]+a[3]*b[10]+a[6]*b[11]+a[9], a[1]*b[9]+a[4]*b[10]+a[7]*b[11]+a[10], a[2]*b[9]+a[5]*b[10]+a[8]*b[11]+a[11]];
const TR = (m, x, y, z) => [m[0],m[1],m[2],m[3],m[4],m[5],m[6],m[7],m[8], m[0]*x+m[3]*y+m[6]*z+m[9], m[1]*x+m[4]*y+m[7]*z+m[10], m[2]*x+m[5]*y+m[8]*z+m[11]];
const RX = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [1,0,0, 0,c,s, 0,-s,c, 0,0,0]); };
const RY = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c,0,-s, 0,1,0, s,0,c, 0,0,0]); };
const RZ = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c,s,0, -s,c,0, 0,0,1, 0,0,0]); };
const pt = (m, x, y, z) => [m[0]*x+m[3]*y+m[6]*z+m[9], m[1]*x+m[4]*y+m[7]*z+m[10], m[2]*x+m[5]*y+m[8]*z+m[11]];

// ───────────────────────── Instance batches ─────────────────────────
const PAS = 24;                                    // numbers per instance
class Lot {
  constructor(n = 256) { this.d = new Float32Array(n * PAS); this.n = 0; }
  vide() { this.n = 0; }
  met(m, hx, hy, hz, r, hex, emis = 0, tp = 0, mat = 0, p1 = 0, p2 = 0) {
    if ((this.n + 1) * PAS > this.d.length) { const v = new Float32Array(this.d.length * 2); v.set(this.d); this.d = v; }
    const d = this.d, o = this.n++ * PAS, c = lin(hex);
    d[o]=m[0]; d[o+1]=m[3]; d[o+2]=m[6]; d[o+3]=m[9]; d[o+4]=m[1]; d[o+5]=m[4]; d[o+6]=m[7]; d[o+7]=m[10]; d[o+8]=m[2]; d[o+9]=m[5]; d[o+10]=m[8]; d[o+11]=m[11];
    d[o+12]=hx; d[o+13]=hy; d[o+14]=hz; d[o+15]=Math.min(r, hx, hy, hz);
    d[o+16]=c[0]; d[o+17]=c[1]; d[o+18]=c[2]; d[o+19]=emis; d[o+20]=tp; d[o+21]=mat; d[o+22]=p1; d[o+23]=p2;
  }
}
// A drawing = three shapes: plain rounded box, fine rounded box (spheres, limbs), chamfered cylinder.
class Dessin {
  constructor() { this.b = new Lot(1024); this.s = new Lot(1024); this.c = new Lot(512); }
  vide() { this.b.vide(); this.s.vide(); this.c.vide(); }
  // y = bottom of the shape; l, h, p = width, height, depth
  boite(M, x, y, z, l, h, p, r, hex, o = 0) {
    let m = TR(M, x, y + h / 2, z); if (o) { if (o.ry) m = RY(m, o.ry); if (o.rx) m = RX(m, o.rx); if (o.rz) m = RZ(m, o.rz); }
    (o && o.fin ? this.s : this.b).met(m, l / 2, h / 2, p / 2, r, hex, o ? o.e || 0 : 0, o ? o.tp || 0 : 0, o ? o.mat || 0 : 0, o ? o.p1 || 0 : 0, o ? o.p2 || 0 : 0);
  }
  cyl(M, x, y, z, r, h, b, hex, o = 0) {
    let m = TR(M, x, y + h / 2, z); if (o) { if (o.ry) m = RY(m, o.ry); if (o.rx) m = RX(m, o.rx); if (o.rz) m = RZ(m, o.rz); }
    this.c.met(m, r, h / 2, o && o.rz2 ? o.rz2 : r, b, hex, o ? o.e || 0 : 0, o ? o.tp || 0 : 0, o ? o.mat || 0 : 0, o ? o.p1 || 0 : 0, o ? o.p2 || 0 : 0);
  }
  boule(M, x, y, z, r, hex, e = 0) { this.s.met(TR(M, x, y, z), r, r, r, r, hex, e); }
  // rounded limb between two points of the frame M
  membre(M, a, b, r, hex, r2) {
    let dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2]; const L = Math.hypot(dx, dy, dz) || 1e-5; dx /= L; dy /= L; dz /= L;
    let ux = -dz, uz = dx, uy = 0; let k = Math.hypot(ux, uz); if (k < 1e-3) { ux = 1; uz = 0; } else { ux /= k; uz /= k; }
    const vx = uy*dz - uz*dy, vy = uz*dx - ux*dz, vz = ux*dy - uy*dx;
    const m = mul(M, [ux,uy,uz, dx,dy,dz, vx,vy,vz, (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
    this.s.met(m, r, L / 2 + r * .85, r, r, hex, 0, r2 ? 1 - r2 / r : 0);
  }
}

// ───────────────────────── WebGL ─────────────────────────
const toile = document.getElementById('toile');
const gl = toile.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: PARAM.has('fige') });
if (!gl) { document.getElementById('ligne').textContent = T('3D is not available on this computer.'); document.getElementById('ligne').hidden = false; throw new Error('no WebGL2'); }

function programme(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n' + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(p, i).name; u[nom] = gl.getUniformLocation(p, nom); }
  return { p, u };
}
function tampon(donnees) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.STATIC_DRAW); return b; }
function maillage(som, idx) {
  const vb = tampon(new Float32Array(som)), ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { vb, ib, n: idx.length };
}
function maillageBoite(k) {
  const som = [], idx = [], l = []; for (const s of [-1, 1]) for (let i = 0; i <= k; i++) l.push([s, s < 0 ? -Math.PI/4 * (1 - i/k) : Math.PI/4 * i/k]);
  const n = l.length;
  for (let f = 0; f < 3; f++) for (const sf of [-1, 1]) {
    const base = som.length / 6, u = (f + 1) % 3, v = (f + 2) % 3;
    for (const [su, au] of l) for (const [sv, av] of l) {
      const c = [0,0,0], N = [0,0,0]; c[f]=sf; c[u]=su; c[v]=sv; N[f]=sf; N[u]=Math.tan(au); N[v]=Math.tan(av); const L = Math.hypot(...N);
      som.push(c[0],c[1],c[2], N[0]/L,N[1]/L,N[2]/L);
    }
    for (let i = 0; i < n-1; i++) for (let j = 0; j < n-1; j++) { const a = base+i*n+j, b = a+n, c = b+1, d = a+1; sf > 0 ? idx.push(a,b,c, a,c,d) : idx.push(a,c,b, a,d,c); }
  }
  return maillage(som, idx);
}
function maillageCylindre(k) {
  const som = [], idx = [], prof = [[0,-1,0,-1],[1,-1,0,-1],[1,-1,.7071,-.7071],[1,-1,1,0],[1,1,1,0],[1,1,.7071,.7071],[1,1,0,1],[0,1,0,1]], m = prof.length;
  for (let i = 0; i <= k; i++) { const a = i/k*Math.PI*2, c = Math.cos(a), s = Math.sin(a); for (const [f, y, nr, ny] of prof) som.push(c*f, y, s*f, c*nr, ny, s*nr); }
  for (let i = 0; i < k; i++) for (let j = 0; j < m-1; j++) { const a = i*m+j, b = a+m; idx.push(a,a+1,b+1, a,b+1,b); }
  return maillage(som, idx);
}
const MAILLES = { b: maillageBoite(1), s: maillageBoite(3), c: maillageCylindre(28) };

function faitVao(m, inst) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(2+i); gl.vertexAttribPointer(2+i, 4, gl.FLOAT, false, PAS*4, i*16); gl.vertexAttribDivisor(2+i, 1); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bindVertexArray(null); return v;
}
class Envoi {                                       // a Dessin put on the graphics card
  constructor() { this.t = {}; for (const k of 'bsc') { const b = gl.createBuffer(); this.t[k] = { b, v: faitVao(MAILLES[k], b), n: 0, cap: 0 }; } }
  charge(d, usage) { for (const k of 'bsc') { const t = this.t[k], L = d[k]; t.n = L.n; if (!L.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, t.b);
    if (L.d.byteLength > t.cap) { t.cap = L.d.byteLength; gl.bufferData(gl.ARRAY_BUFFER, t.cap, usage); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, L.d, 0, L.n * PAS); } }
  dessine() { for (const k of 'bsc') { const t = this.t[k]; if (!t.n) continue; gl.bindVertexArray(t.v); gl.drawElementsInstanced(gl.TRIANGLES, MAILLES[k].n, gl.UNSIGNED_SHORT, 0, t.n); } gl.bindVertexArray(null); }
}

const VS_FORME = `
layout(location=0) in vec3 coin; layout(location=1) in vec3 nor;
layout(location=2) in vec4 i0; layout(location=3) in vec4 i1; layout(location=4) in vec4 i2; layout(location=5) in vec4 i3; layout(location=6) in vec4 i4; layout(location=7) in vec4 i5;
uniform mat4 uVP;
out vec3 vP; out vec3 vN; out vec3 vL; flat out vec3 vH; out vec3 vNL; flat out vec4 vC; flat out vec4 vX;
void main(){
  vec3 p = coin*(i3.xyz-i3.w)+nor*i3.w;
  float k = 1.-i5.x*(p.y/max(i3.y,1e-4)*.5+.5); p.xz*=k;
  vec3 w = vec3(dot(i0.xyz,p)+i0.w, dot(i1.xyz,p)+i1.w, dot(i2.xyz,p)+i2.w);
  vP=w; vN=vec3(dot(i0.xyz,nor),dot(i1.xyz,nor),dot(i2.xyz,nor)); vL=p; vH=i3.xyz; vNL=nor; vC=i4; vX=i5;
  gl_Position=uVP*vec4(w,1.);
}`;
const COMMUN = `
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
`;
const FS_FORME = COMMUN + `
in vec3 vP; in vec3 vN; in vec3 vL; flat in vec3 vH; in vec3 vNL; flat in vec4 vC; flat in vec4 vX;
uniform vec3 uSol; uniform vec3 uOeil; uniform float uTemps; uniform float uDyn; uniform float uVerre;
uniform mat4 uOmbre; uniform sampler2DShadow uCarteS; uniform sampler2DShadow uCarteD; uniform sampler2D uLum,uLum2; uniform vec4 uLumR; uniform vec3 uTeinte,uFonds; uniform float uTexel; uniform highp sampler2DArray uPortes;
out vec4 sortie;
float ombre(sampler2DShadow s, vec3 q, float r, float g){
  float a=0.; float ang=g*6.2831; mat2 R=mat2(cos(ang),sin(ang),-sin(ang),cos(ang));
  for(int i=0;i<16;i++){ float f=(float(i)+.5)/16.; float t=float(i)*2.39996; vec2 o=R*vec2(cos(t),sin(t))*sqrt(f)*r; a+=texture(s,vec3(q.xy+o,q.z)); }
  return a/16.;
}
float trait(float d,float l){ float w=fwidth(d)+1e-4; return 1.-smoothstep(l,l+w,abs(d)); }
void main(){
  vec3 N=normalize(vN); vec3 alb=vC.rgb; float em=vC.a; int mat=int(vX.y+.5); float p1=vX.z,p2=vX.w;
  vec3 add=vec3(0.);
  if(uVerre>.5){ // window panes
    float bord=max(abs(vL.x)/vH.x, abs(vL.y)/vH.y); float refl=smoothstep(.0,.02,sin((vP.x+vP.z*.6-vP.y*.9)*1.1)-.86);
    float a=em+smoothstep(.96,1.,bord)*.12+refl*.07*step(.5,p1); sortie=vec4(alb*(.8+refl*.5)*uTeinte,a); sortie.rgb=pow(sortie.rgb,vec3(1./2.2)); return; }
  bool devant=vNL.z>.8; vec2 uv=vL.xy/vH.xy*.5+.5; float gloss=0.;
  if(mat==1){ // wooden floor: boards along x
    float r=floor(vP.z/.34); float dec=h11(r)*3.; float c=floor((vP.x+dec)/1.7); float v=h21(vec2(c,r)+3.);
    float px=fract((vP.x+dec)/1.7); float jz=trait(fract(vP.z/.34+.5)-.5,.012), jx=trait((fract(px+.5)-.5)*1.7,.008);
    float veine=sin((vP.z*38.+sin(vP.x*1.6+v*20.)*1.6))*.5+.5;
    alb*=.88+.2*v+.035*veine; alb*=1.-.33*max(jz*.8,jx*.8); gloss=.25; }
  else if(mat==2){ // screen: lines of code, graphs, plans
    if(devant){ float t=uTemps*p2; float g=p1; float type=mod(floor(g)+.5,8.); vec3 f=vec3(.012,.03,.055)+.02*uv.y; vec3 c=f;
      if(em>.01){
      if(type<1.){ float n=9.; float defil=floor(t*1.6+h11(g)*40.); float y=(1.-uv.y)*n; float l=floor(y)+defil; float fy=fract(y); float ind=floor(h11(l*1.7+g)*4.)*.07+.05; float L=.2+.62*h11(l*3.1+g);
        float dern=step(n-1.2,y); L*=mix(1.,fract(t*1.6),dern); float seg=h11(floor(uv.x*9.)+l*7.); 
        vec3 col=seg<.3?vec3(.25,.85,.95):seg<.55?vec3(.95,.72,.3):seg<.7?vec3(.95,.4,.55):vec3(.62,.75,.95);
        float m=step(ind,uv.x)*step(uv.x,ind+L)*step(.24,fy)*step(fy,.74)*step(.12,fract(uv.x*9.)+h11(l+floor(uv.x*9.))*.8); c+=col*m*.95; }
      else if(type<2.){ float x=uv.x; float y=.3+.22*sin(x*7.+t*.8+g)+.12*sin(x*17.-t*1.3); c+=vec3(.2,.9,.6)*(smoothstep(.03,.0,abs(uv.y-y))+.16*step(uv.y,y)); c+=vec3(.12,.2,.3)*max(trait(fract(uv.x*6.)-.5,.02),trait(fract(uv.y*4.)-.5,.02)); }
      else if(type>=3.&&type<4.){ float h=h11(floor(g)*.37); vec2 q=vec2(uv.x,uv.y-fract(t*.03)*.0); vec3 p=vec3(.60,.65,.70); if(q.y>.88) p=mix(vec3(.10,.26,.48),vec3(.75,.35,.2),step(.93,q.x)); else { float y=(.86-q.y)*13.+floor(t*.35)*1.; float l=floor(y), k=mod(l,9.); float im=step(5.,k)*step(k,7.5)*step(.08,q.x)*step(q.x,.44); float dx=step(5.,k)*step(k,7.5)*.42; float L=.08+dx+(.84-dx)*(.55+.45*h11(l+h*9.)); float m=step(.25,fract(y))*step(fract(y),.62)*step(.08+dx,q.x)*step(q.x,L)*(k<.5?0.:1.); p=mix(p,k<1.5?vec3(.08,.12,.2):vec3(.27,.32,.38),m); p=mix(p,.35+.35*cos(vec3(0.,.8,1.7)+h*6.+floor(l/9.)*2.+q.x*3.),im); } c=p; }
      else if(type>=4.&&type<5.){ vec2 q=(uv-.5)*vec2(vH.x/vH.y,1.)*2.2; float r=length(q), a=atan(q.y,q.x); c+=vec3(.1,.45,.5)*(smoothstep(.03,0.,abs(r-.45))+smoothstep(.03,0.,abs(r-.9)))+vec3(.1,.7,.6)*.6*fract((a+t*1.3)/6.2832)*step(r,.9); for(int i=0;i<5;i++){ float f=float(i)+floor(mod(g,97.)); vec2 d=vec2(h11(f)-.5,h11(f+7.)-.5)*1.5+.06*sin(t*.4+f); c+=vec3(1.,.8,.4)*smoothstep(.09,.03,length(q-d)); } }
      else if(type>=5.&&type<6.){ float h=h11(floor(g)*.71)*6.; c=mix(vec3(.55,.35,.22),vec3(.06,.10,.28),smoothstep(.1,.95,uv.y))+.08*cos(h+vec3(0.,1.,2.)); vec2 q=(uv-vec2(.70,.64))*vec2(vH.x/vH.y,1.); c=mix(c,vec3(.95,.78,.5)*(.6+q.y*2.+.4),smoothstep(.21,.19,length(q))); float m=.30+.10*sin(uv.x*5.+h)+.05*sin(uv.x*13.+h*2.); c=mix(c,vec3(.10,.16,.24),step(uv.y,m)); m=.17+.07*sin(uv.x*7.+h*3.); c=mix(c,vec3(.04,.08,.12),step(uv.y,m)); }
      else if(type>=6.&&type<7.){ vec2 q=(uv-vec2(.5,.52))*vec2(vH.x/vH.y,1.)*2.; float k=.55+.45*sin(uTemps*4.); c=vec3(.16,.06,.01); float d=max(abs(q.x)*.87+q.y*.5,-q.y)-.36; c=mix(c,vec3(1.,.52,.12)*(.45+.55*k),smoothstep(.02,0.,d)); c=mix(c,vec3(.12,.05,.0),step(abs(q.x),.05)*step(-.05,q.y)*step(q.y,.36)+step(length(q-vec2(0.,-.17)),.06)); }
      else if(type>=7.){ vec2 p=floor(uv*vec2(22.,19.)); vec2 q=p; q.x-=floor(3.*sin(t*1.2)); vec2 b=mod(q,vec2(5.,4.)); float inv=step(9.,p.y)*step(p.y,17.)*step(1.,q.x)*step(q.x,20.)*step(1.,b.x)*step(b.x,3.)*step(1.,b.y)*step(b.y,2.); c+=vec3(.5,.95,.45)*inv; float x=floor(11.+7.*sin(t*.9)); c+=vec3(.4,.8,1.)*step(abs(p.x-x),1.)*step(abs(p.y-2.),.5); c+=vec3(1.,.8,.3)*step(abs(p.x-floor(11.+7.*sin(floor(t*1.2)))),.1)*step(abs(p.y-3.-floor(fract(t*1.2)*14.)),.6); }
      else { vec2 q=(uv-.5)*vec2(vH.x/vH.y,1.)*2.; float a=t*.5; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; float d=max(abs(q.x)*.9+abs(q.y)*.45,abs(q.y)*.95)-.62; c+=vec3(.95,.75,.35)*smoothstep(.06,.0,abs(d))+vec3(.3,.6,.95)*.35*step(d,0.)+vec3(.3,.7,1.)*smoothstep(.04,0.,abs(length(q)-.95)); }
      c*=.94+.06*sin(uv.y*160.);
      alb=c*em; em=1.; } else { alb=vec3(.012,.018,.028); em=0.; gloss=.6; } }
    else { alb=vec3(.025,.032,.045); em=0.; } }
  else if(mat==3){ // front of a compute cabinet
    if(devant){ vec2 g=vec2(6.,11.); vec2 c=floor(uv*g); vec2 f=fract(uv*g)-.5; float baie=trait(fract(uv.y*5.5)-.5,.05); alb=mix(vec3(.02,.026,.036),vec3(.055,.07,.09),step(.5,h11(floor(uv.y*5.5)+3.)*.6+.3)); alb*=1.-.6*baie;
      vec2 w=fwidth(uv*g); float b=(1.-smoothstep(.3-w.x*.5,.3+w.x*.5,abs(f.x)))*(1.-smoothstep(.2-w.y*.5,.2+w.y*.5,abs(f.y))); float actif=abs(p1); float r=h21(c+p2*7.);
      if(p1>0.){ float t=floor(uTemps*3.5+r*9.); float on=step(h21(c+t*.37+p2),.18+.75*actif); vec3 col=r<.62?vec3(.25,1.,.62):r<.86?vec3(.25,.75,1.):vec3(1.,.8,.3); add=col*b*(on*1.35+.05); em=b*on; }
      else { float on=step(r,.10); add=(p1<-.5?vec3(1.,.42,.12):vec3(.10,.26,.36))*b*on*.5; em=b*on*.5; } } }
  else if(mat==4){ // fan seen from above
    if(vNL.y>.8){ float d=length(vL.xz)/vH.x; float a=atan(vL.z,vL.x)+p1; float pale=smoothstep(.0,.25,sin(a*5.+d*1.8)); alb=mix(vec3(.015),vec3(.19,.23,.28),pale); alb=mix(alb,vec3(.3,.35,.4),step(d,.24)); alb=mix(alb,vec3(.10,.12,.15),step(.86,d)); } }
  else if(mat==5){ // wall screen showing progress
    if(devant){ vec3 bar=p2<.5?vec3(.30,.85,.55):vec3(1.,.55,.18); vec2 q=uv; alb=vec3(.014,.032,.06); float dans=step(.08,q.x)*step(q.x,.92)*step(.22,q.y)*step(q.y,.44); float x=(q.x-.08)/.84; float plein=step(x,p1); 
      alb+=dans*mix(vec3(.05,.08,.12),bar*(.8+.25*sin(x*40.-uTemps*4.)*(1.-p2)),plein);
      float gx=.55+.22*sin(q.x*9.+p1*20.)+.09*sin(q.x*23.); alb+=vec3(.3,.65,1.)*.7*smoothstep(.028,.0,abs(q.y-gx*.55-.38))*step(.08,q.x)*step(q.x,.08+.84*p1); em=1.; }
    else {alb=vec3(.03,.04,.055); em=0.;} }
  else if(mat==6){ // carpet tiles
    vec2 c=floor(vP.xz/.62), f=abs(fract(vP.xz/.62)-.5); alb*=.94+.10*mod(c.x+c.y,2.)+.05*h21(c); alb*=1.-.10*smoothstep(.475,.5,max(f.x,f.y)); alb*=.96+.08*h21(floor(vP.xz*42.)); }
  else if(mat==7){ // metal floor of the corridor
    vec2 f=abs(fract(vP.xz/vec2(1.35,.9)+.5)-.5)*vec2(1.35,.9); float j=1.-smoothstep(.010,.030,min(f.x,f.y)); vec2 c=floor(vP.xz/vec2(1.35,.9)+.5); alb*=.93+.12*h21(c+9.); alb*=1.-.42*j; gloss=.5; }
  else if(mat==8){ // whiteboard
    if(vNL.x>.8||devant){ vec2 q=vNL.x>.8?vec2(-vL.z/vH.z,vL.y/vH.y):vL.xy/vH.xy; float s=p1; vec3 enc=vec3(.12,.3,.75);
      for(int i=0;i<5;i++){ float fi=float(i); float y=.72-fi*.3; float L=-.75+1.3*h11(fi+s)*.8; float m=smoothstep(.05,.02,abs(q.y-y+.03*sin(q.x*26.+fi)))*step(-.85,q.x)*step(q.x,L); alb=mix(alb,h11(fi*3.+s)>.65?vec3(.8,.16,.12):enc,m*.85); }
      vec2 c=q-vec2(.52,-.28); float d=abs(length(c*vec2(1.6,1.))-.4); alb=mix(alb,vec3(.1,.5,.25),smoothstep(.07,.03,d)); d=abs(max(abs(c.x+.03)*2.2,abs(c.y-.72))-.2); alb=mix(alb,vec3(.8,.3,.1),smoothstep(.06,.03,d)); } }
  else if(mat==9){ // hull
    vec3 q=uDyn>.5?vL:vP; /* what moves carries its plates along */ vec2 u=abs(vNL.y)>.7?q.xz:abs(vNL.x)>.7?q.zy:q.xy; vec2 g=vec2(1.7,1.7); if(abs(vNL.y)<=.7) g=vec2(1.7,.62); float r=floor(u.y/g.y); u.x+=mod(r,2.)*.85; vec2 c=floor(u/g); vec2 f=abs(fract(u/g+.0)-.5)*g; vec2 b=g*.5-f; float j=1.-smoothstep(.012,.035,min(b.x,b.y)); alb*=.84+.28*h21(c+31.); alb*=1.-.45*j; gloss=.3; }
  else if(mat==10){ // bookshelves
    if(devant){ float n=3.; float y=uv.y*n; float e=floor(y); float fy=fract(y); float x=uv.x*vH.x*26.; float c=floor(x); float r=h21(vec2(c,e+p1)); float ht=.55+.32*h21(vec2(c+4.,e+p1)); vec3 k=r<.22?vec3(.5,.10,.08):r<.42?vec3(.08,.22,.42):r<.6?vec3(.62,.42,.12):r<.78?vec3(.10,.32,.26):vec3(.55,.52,.46); float m=step(.1,fy)*step(fy,ht)*step(.1,fract(x))*step(.18,h21(vec2(floor(c/5.),e*3.+p1))); alb=mix(alb*.28,k,m); alb=mix(alb,vC.rgb*1.05,step(fy,.1)); } }
  else if(mat==11){ // solar panel
    vec2 f=abs(fract(vL.xz/vec2(.5,.36))-.5); float j=smoothstep(.45,.485,max(f.x,f.y)); alb=mix(alb*(.85+.3*h21(floor(vL.xz/vec2(.5,.36)))),vec3(.35,.42,.5),j*.7); gloss=1.; }
  else if(mat==12){ // hazard stripes
    float s=step(.5,fract((vP.x+vP.z)*1.6)); alb=mix(vec3(.02,.025,.03),alb,s); }
  else if(mat==13){ // rug with a border
    vec2 q=abs(vL.xz)/vH.xz; vec2 d=(1.-q)*vH.xz; float b=min(d.x,d.y); float w=fwidth(b); alb=mix(alb,vec3(.82,.80,.74),smoothstep(.10-w,.10+w,b)*(1.-smoothstep(.16-w,.16+w,b))); alb*=.95+.1*h21(floor(vP.xz*36.)); }
  else if(mat==14){ // checkered tiles
    vec2 u=vP.xz/.68, c=floor(u), f=abs(fract(u)-.5); alb=mix(alb,vec3(.80,.78,.72),mod(c.x+c.y,2.)*.55); alb*=.96+.06*h21(c); alb*=1.-.28*smoothstep(.482,.496,max(f.x,f.y)); gloss=.6; }
  else if(mat==15){ // grass
    vec2 c=floor(vP.xz*vec2(26.,17.)); float r=h21(c); alb*=.80+.34*r+.10*sin(vP.x*1.9)*sin(vP.z*2.3); alb=mix(alb,vec3(.75,.72,.35),step(.985,h21(floor(vP.xz*9.)))*.7); }
  else if(mat==16){ // painted door (portes.js): p1 = picture + how much it shows, p2 = side of the leaf; it slides into the wall, its picture with it
    float X=p2*(vH.x+p2*vL.x), sens=vNL.z<0.?-1.:1.; vec2 q=vec2(sens*X/1.32+.5,1.-(vL.y+vH.y)/1.9); vec4 im=texture(uPortes,vec3(q,floor(p1))); vec4 nu=texture(uPortes,vec3(q,0.));
    if(abs(vNL.z)>.8){ float m=im.r*fract(p1)/.9; alb*=1.-.42*nu.g; alb*=1.+.10*nu.b; alb=mix(alb,vec3(.93,.95,.97),m); em=m*.30; } gloss=.35; }
  // lighting
  vec4 o=uOmbre*vec4(vP+N*.035,1.); vec3 q=o.xyz*.5+.5; q.z-=.0012; float g=h21(gl_FragCoord.xy*.71+.5);
  float ndl=max(dot(N,uSol),0.); float s=1.; if(ndl>0.){ s=ombre(uCarteS,q,uTexel,g); if(uDyn>.5) s*=mix(1.,ombre(uCarteD,q,uTexel*.6,g),.75); }
  vec2 ou=(vP.xz+N.xz*.30-uLumR.xy)*uLumR.zw; vec3 lm=texture(uLum,ou).rgb*2.; if(uDyn>.5) lm=lm*uTeinte+uFonds+texture(uLum2,ou).rgb*2.;
  vec3 amb=mix(vec3(.26,.28,.37),vec3(.49,.52,.60),N.y*.5+.5); if(uDyn>.5) amb*=mix(.72,1.,smoothstep(0.,.55,vP.y));
  float fres=pow(1.-max(dot(N,uOeil),0.),3.);
  vec3 H=normalize(uSol+uOeil); float spec=pow(max(dot(N,H),0.),40.)*gloss*s;
  vec3 c=alb*lm*(amb+vec3(1.50,1.31,1.03)*ndl*s)+lm*(spec*.22+fres*(.03+.09*uDyn)*vec3(.7,.85,1.));
  if(mat!=3) c=mix(c,alb*1.3*max(em,1.),min(em,1.)); c+=add;
  c=c*(1.+c*.12)/(1.+c*.42)*1.18; c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.13),0.); c=pow(max(c,0.),vec3(1./2.2)); sortie=vec4(c,uDyn>.5?1.:1.-min(em,1.));
}`;
const FS_VIDE = `out vec4 s; void main(){ s=vec4(1.); }`;
const VS_PLEIN = `out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const P_FORME = programme(VS_FORME, FS_FORME), P_OMBRE = programme(VS_FORME, FS_VIDE);
// ambient occlusion, computed only when the scenery is redrawn
const P_AO = programme(VS_PLEIN, COMMUN + `in vec2 uv; out float s; uniform sampler2D uProf; uniform vec4 uE; // width, height, k, range
vec3 pos(vec2 q){ float d=texelFetch(uProf,ivec2(clamp(q,vec2(0.),uE.xy-1.)),0).r; return vec3(q/uE.z,-(d*2.-1.)*uE.w); }
void main(){ vec2 f=floor(gl_FragCoord.xy); vec3 p=pos(f); if(p.z<-uE.w*.98){ s=1.; return; }
 vec3 a=pos(f+vec2(1,0))-p,b=p-pos(f-vec2(1,0)),c=pos(f+vec2(0,1))-p,d=p-pos(f-vec2(0,1)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 float t=0.,t2=0.,ph=h21(f)*6.283; for(int i=0;i<24;i++){ float r=(float(i)+.5)/24.; float an=ph+float(i)*2.39996; vec2 o=vec2(cos(an),sin(an))*r*r; 
  vec3 v=pos(f+o*.95*uE.z)-p; float dd=dot(v,v); t+=max(0.,dot(v,n)-.02)/(dd+.03)*step(dd,2.2); }
 s=clamp(1.-t/24.*1.15,0.,1.); }`);
const P_FLOU = programme(VS_PLEIN, `in vec2 uv; out float s; uniform sampler2D uA; uniform sampler2D uProf; uniform vec2 uD; void main(){ ivec2 f=ivec2(gl_FragCoord.xy); float d=texelFetch(uProf,f,0).r; float a=0.,w=0.; ivec2 m=textureSize(uA,0)-1;
 for(int i=-4;i<=4;i++){ ivec2 q=clamp(f+ivec2(uD*float(i)),ivec2(0),m); float k=exp(-float(i*i)*.09)*step(abs(texelFetch(uProf,q,0).r-d),.0022); a+=texelFetch(uA,q,0).r*k; w+=k; } s=a/max(w,1e-4); }`);
const P_LUEUR = programme(VS_PLEIN, `in vec2 uv; out vec4 s; uniform sampler2D uA; uniform vec2 uD; uniform float uPrem; void main(){ vec3 a=vec3(0.); float w=0.; for(int i=-7;i<=7;i++){ float k=exp(-float(i*i)*.055); vec4 t=texture(uA,uv+uD*float(i)); a+=(uPrem>.5?t.rgb*(1.-t.a):t.rgb)*k; w+=k; } s=vec4(a/w,1.); }`);
const P_COMPO = programme(VS_PLEIN, COMMUN + `in vec2 uv; out vec4 s; uniform sampler2D uCoul,uAO,uLue; void main(){ ivec2 f=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(uCoul,f,0); float ao=texelFetch(uAO,f,0).r;
 vec3 o=c.rgb*mix(vec3(1.),mix(vec3(.13,.15,.24),vec3(1.),ao),c.a); vec3 l=texture(uLue,uv).rgb; o+=l*.85*(1.-o*.6); s=vec4(o+(h21(uv*917.)-.5)/255.,c.a); }`);   // alpha: 0 = what glows by itself (screens, indicator lights), which the night does not dim
const P_FOND = programme(VS_PLEIN, `in vec2 uv; out vec4 s; uniform sampler2D uFond; void main(){ s=vec4(texture(uFond,vec2(uv.x,1.-uv.y)).rgb,1.); }`);
// The scenery is drawn only once; night, heat and passing lights are added here, at copy time: depth gives back the
// position of each point, and its colour is corrected by the ratio between the wanted light and the one it was drawn with.
const P_COPIE = programme(VS_PLEIN, `out vec4 s; uniform sampler2D uA,uProf,uLum,uLum2; uniform vec4 uLumR,uVue; uniform vec3 uR,uU,uE,uC,uTeinte,uFonds; uniform float uActif,uNuit;
 void main(){ ivec2 f=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(uA,f,0); float d=texelFetch(uProf,f,0).r; gl_FragDepth=d; s=vec4(c.rgb,1.); if(uActif<.5) return;
 if(d>.99999){ vec2 z=vec2(textureSize(uA,0)); float R=z.y*.235, pl=smoothstep(1.,1.3,length(vec2(gl_FragCoord.x-z.x+R*.62,z.y-gl_FragCoord.y-R*1.12))/R); s.rgb=c.rgb*mix(1.,.82+1.1*smoothstep(.13,.5,dot(c.rgb,vec3(.3,.59,.11))),uNuit*pl); return; } // the sky: brighter stars at night, except the planet
 vec2 q=(gl_FragCoord.xy-uVue.xy)/uVue.z; vec3 p=uC+uR*q.x+uU*q.y-uE*(d*2.-1.)*uVue.w; vec2 ou=(p.xz-uLumR.xy)*uLumR.zw; vec3 lm=max(texture(uLum,ou).rgb*2.,vec3(.03));
 vec3 Y=pow(c.rgb,vec3(2.2))/1.18, k=1.-.42*Y, x=(sqrt(k*k+.48*Y)-k)/.24; // the colour before the final rendering of the shapes, then the same rendering
 x*=min((lm*uTeinte+uFonds+texture(uLum2,ou).rgb*2.)/lm,vec3(14.)); s.rgb=mix(c.rgb,pow(x*(1.+.12*x)/(1.+.42*x)*1.18,vec3(1./2.2)),c.a); }`);
// shadows of the characters laid on the floors, in small tiles with no overlap
const P_SOL = programme(`layout(location=0) in vec4 c; uniform mat4 uVP; out vec3 vP; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vP=vec3(c.x+q.x*c.z,c.y,c.w+q.y*c.z); gl_Position=uVP*vec4(vP,1.); }`,
 COMMUN + `in vec3 vP; out vec4 s; uniform mat4 uOmbre; uniform sampler2DShadow uCarteS,uCarteD; uniform float uTexel; 
 float om(sampler2DShadow t,vec3 q,float r,float g){ float a=0.; mat2 R=mat2(cos(g),sin(g),-sin(g),cos(g)); for(int i=0;i<16;i++){ float f=(float(i)+.5)/16.; float k=float(i)*2.39996; a+=texture(t,vec3(q.xy+R*vec2(cos(k),sin(k))*sqrt(f)*r,q.z)); } return a/16.; }
 void main(){ vec3 q=(uOmbre*vec4(vP,1.)).xyz*.5+.5; q.z-=.0008; float g=h21(gl_FragCoord.xy*.71)*6.283; float d=1.-om(uCarteD,q,uTexel,g); if(d<.01) discard; s=vec4(.03,.04,.09,d*om(uCarteS,q,uTexel,g)*.52); }`);
const P_HALO = programme(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform mat4 uVP; uniform vec3 uR,uU,uOeil; uniform float uPlat; out vec2 q; out vec4 c; void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; c=b; vec3 p=a.xyz+(b.a<0.?vec3(q.x,0.,q.y)*a.w:(uR*q.x+uU*q.y)*a.w+uOeil*.25); gl_Position=uVP*vec4(p,1.); }`,
 `in vec2 q; in vec4 c; out vec4 s; void main(){ float d=max(0.,1.-length(q)); float f=d*d; s=c.a<0.?vec4(0.,0.,0.,-c.a*smoothstep(0.,1.,d)):vec4(c.rgb*f*c.a,0.); }`);

// Particles (steam, sparks, confetti…): a single draw call for all. Those that emit no light take the light of the place.
const P_GRAIN = programme(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 f; uniform mat4 uVP; uniform vec3 uR,uU,uE,uTeinte,uFonds; uniform vec4 uLumR; uniform sampler2D uLum,uLum2; out vec2 q; out vec4 c; flat out vec2 g;
 void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec2 r=q*a.w; if(f.x>.5&&f.x<1.5) r.y*=.25+.75*abs(cos(f.y*1.7)); if(f.x>1.5&&f.x<2.5) r.x*=f.z; float s=sin(f.y),k=cos(f.y); r=vec2(k*r.x-s*r.y,s*r.x+k*r.y); g=f.xw;
  vec2 ou=(a.xz-uLumR.xy)*uLumR.zw; vec3 lm=textureLod(uLum,ou,0.).rgb*2.*uTeinte+uFonds+textureLod(uLum2,ou,0.).rgb*2.; c=vec4(b.rgb*mix(min(lm*.92+.06,vec3(1.25)),vec3(1.),f.w),b.a); gl_Position=uVP*vec4(a.xyz+uR*r.x+uU*r.y+uE*.12,1.); }`,
 `in vec2 q; in vec4 c; flat in vec2 g; out vec4 s; void main(){ float d=length(q); float k=max(0.,1.-d); vec3 o=c.rgb; if(g.x<.5) k=k*k*(3.-2.*k); else if(g.x<1.5) k=1.; else if(g.x<2.5) k*=k*2.; else { k=smoothstep(1.,.8,d); o*=.78+.30*max(0.,1.-length(q-vec2(-.3,.4))); }
  k=min(k,1.)*c.a; s=vec4(pow(o,vec3(1./2.2))*k,k*(1.-g.y)); }`);

// ───────────────────────── Render targets ─────────────────────────
const CARTE = 4096, CARTE_D = 2048;
function carteOmbre(t) { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, t, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, x, 0); gl.drawBuffers([gl.NONE]); return { x, f, t }; }
const omS = carteOmbre(CARTE), omD = carteOmbre(CARTE_D);
let cib = null;
function tex(l, h, fmt, filtre) { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, l, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtre); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return x; }
function fbo(x, prof) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); if (prof) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, prof, 0); return f; }
function cibles(l, h) {
  if (cib && cib.l === l && cib.h === h) return;
  if (cib) { cib.t.forEach(x => gl.deleteTexture(x)); cib.fs.forEach(x => gl.deleteFramebuffer(x)); cib.rb.forEach(x => gl.deleteRenderbuffer(x)); }
  const c = { l, h, N: gl.NEAREST }; const ech = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ech, gl.RGBA8, l, h); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ech, gl.DEPTH_COMPONENT24, l, h);
  c.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, c.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
  c.coul = tex(l, h, gl.RGBA8, gl.LINEAR); c.prof = tex(l, h, gl.DEPTH_COMPONENT24, gl.NEAREST); c.simple = fbo(c.coul, c.prof);
  c.ao1 = tex(l, h, gl.R8, gl.NEAREST); c.ao2 = tex(l, h, gl.R8, gl.NEAREST); c.fao1 = fbo(c.ao1); c.fao2 = fbo(c.ao2);
  c.ql = Math.max(1, l >> 2); c.qh = Math.max(1, h >> 2); c.lu1 = tex(c.ql, c.qh, gl.RGBA8, gl.LINEAR); c.lu2 = tex(c.ql, c.qh, gl.RGBA8, gl.LINEAR); c.flu1 = fbo(c.lu1); c.flu2 = fbo(c.lu2);
  c.fin = tex(l, h, gl.RGBA8, gl.NEAREST); c.ffin = fbo(c.fin);
  c.t = [c.coul, c.prof, c.ao1, c.ao2, c.lu1, c.lu2, c.fin]; c.fs = [c.ms, c.simple, c.fao1, c.fao2, c.flu1, c.flu2, c.ffin]; c.rb = [rc, rd]; cib = c;
}
const vaoVide = gl.createVertexArray();
const texte = (unite, x) => { gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, x); };
const plein = () => { gl.bindVertexArray(vaoVide); gl.drawArrays(gl.TRIANGLES, 0, 3); };

// Background: stars, nebula, planet (drawn once per window size)
const texFond = gl.createTexture();
function faitFond(l, h, simple) {
  const c = document.createElement('canvas'); c.width = l; c.height = h; const g = c.getContext('2d'), r = alea(77);
  const G = g.createLinearGradient(0, 0, l, h); G.addColorStop(0, '#0b1220'); G.addColorStop(.5, '#0d1524'); G.addColorStop(1, '#0a101b'); g.fillStyle = G; g.fillRect(0, 0, l, h);
  const tache = (x, y, R, col) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, col); q.addColorStop(1, 'rgba(10,16,28,0)'); g.fillStyle = q; g.fillRect(0, 0, l, h); };
  tache(l*.12, h*.86, h*.75, 'rgba(48,92,140,.30)'); tache(l*.30, h*1.02, h*.5, 'rgba(120,70,130,.20)'); tache(l*.88, h*.2, h*.7, 'rgba(60,80,150,.24)'); tache(l*.62, h*.05, h*.4, 'rgba(180,120,80,.08)');
  const n = Math.round(l * h / 2600); for (let i = 0; i < n; i++) { const x = r()*l, y = r()*h, b = Math.pow(r(), 5), t = r(); g.globalAlpha = .18 + b*.8; g.fillStyle = t < .15 ? '#ffd9b0' : t < .4 ? '#a9c9ff' : '#ffffff'; const R = .45 + b*1.25; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); if (b > .7) { const q = g.createRadialGradient(x, y, 0, x, y, R*5); q.addColorStop(0, 'rgba(190,215,255,.35)'); q.addColorStop(1, 'rgba(190,215,255,0)'); g.fillStyle = q; g.fillRect(x-R*5, y-R*5, R*10, R*10); } } g.globalAlpha = 1;
  if (!simple) { // planet at the top right
    const R = h*.235, x = l - R*.62, y = R*1.12; let q = g.createRadialGradient(x, y, R*.96, x, y, R*1.35); q.addColorStop(0, 'rgba(110,180,255,.42)'); q.addColorStop(.25, 'rgba(90,150,240,.16)'); q.addColorStop(1, 'rgba(60,110,200,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, R*1.4, 0, 7); g.fill();
    { const n = Math.ceil(R*2+4), pc = document.createElement('canvas'); pc.width = pc.height = n; const pg = pc.getContext('2d'), im = pg.createImageData(n, n), px = im.data;
      const h3 = (a, b, c) => { let v = Math.imul(a, 374761393)^Math.imul(b, 668265263)^Math.imul(c, 2147483629); v = Math.imul(v^(v >>> 13), 1274126177); return ((v^(v >>> 16)) >>> 0)/4294967296; };
      const bruit = (X, Y, Z) => { const a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z); let u = X-a, v = Y-b, w = Z-c; u *= u*(3-2*u); v *= v*(3-2*v); w *= w*(3-2*w); const f = (i, j, k) => h3(a+i, b+j, c+k); return mel(mel(mel(f(0,0,0), f(1,0,0), u), mel(f(0,1,0), f(1,1,0), u), v), mel(mel(f(0,0,1), f(1,0,1), u), mel(f(0,1,1), f(1,1,1), u), v), w); };
      const fbm = (X, Y, Z, o) => { let v = 0, k = .5; for (let i = 0; i < o; i++) { v += k*bruit(X, Y, Z); X = X*2.03+7.1; Y = Y*2.03+3.7; Z = Z*2.03+1.9; k *= .5; } return v; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i+.5-n/2)/R, v = (j+.5-n/2)/R, d2 = u*u+v*v; if (d2 > 1.02) continue; const w = Math.sqrt(Math.max(0, 1-d2)), c = Math.cos(.42), q = Math.sin(.42), X = u*c+v*q, Y = -u*q+v*c;
        const e = fbm(X*2.1+5.3, Y*2.1+1.7, w*2.1+9.2, 6), t = doux(.485, .515, e), alt = doux(.51, .66, e), po = doux(.80, .93, Math.abs(Y)+(e-.5)*.4);
        let A = [mel(24, 48, doux(.36, .5, e)), mel(74, 128, doux(.36, .5, e)), mel(128, 168, doux(.36, .5, e))]; const B = [mel(94, 176, alt), mel(132, 152, alt), mel(82, 104, alt)]; A = A.map((a, k) => mel(mel(a, B[k], t), 236, po));
        const nu = doux(.50, .68, fbm(X*2.6+fbm(X*3, Y*3, w*3, 2)*1.3, Y*5.2+4, w*2.6+3, 5))*.85, om = u*-.62+v*-.55+w*.56, jour = doux(-.12, .75, om), bord = Math.pow(1-w, 2.6), al = borne((1-Math.sqrt(d2))*R+.5, 0, 1), o = (j*n+i)*4;
        for (let k = 0; k < 3; k++) { let c = mel(A[k], 244, nu)*(.04+.86*jour)+[8, 13, 26][k]*(1-jour); c = mel(c, [120, 185, 255][k]*(.18+.9*jour), bord*.75); px[o+k] = c; } px[o+3] = 255*al; }
      pg.putImageData(im, 0, 0); g.drawImage(pc, x-n/2, y-n/2); }
    const LX = x - R*1.55, LY = y + R*.62, lr = R*.085; q = g.createRadialGradient(LX-lr*.4, LY-lr*.4, lr*.1, LX, LY, lr); q.addColorStop(0, '#d9d2c6'); q.addColorStop(.6, '#8d8a88'); q.addColorStop(1, '#20283a'); g.fillStyle = q; g.beginPath(); g.arc(LX, LY, lr, 0, 7); g.fill();
  }
  gl.bindTexture(gl.TEXTURE_2D, texFond); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
}

// ───────────────────────── Camera ─────────────────────────
const PORTEE = 90;
const cam = { az: .5, el: .755, k: 40, x: 0, y: 0, z: 0, l: 1, h: 1, dx: 0, dy: 0 };   // k = pixels per metre; dx, dy = offset of the centre in pixels
function majCam() {
  const ca = Math.cos(cam.az), sa = Math.sin(cam.az), ce = Math.cos(cam.el), se = Math.sin(cam.el);
  cam.R = [ca, 0, -sa]; cam.E = [sa*ce, se, ca*ce]; cam.U = [-sa*se, ce, -ca*se];
  const c = [cam.x, cam.y, cam.z], d = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sx = 2*cam.k/cam.l, sy = 2*cam.k/cam.h, sz = -1/PORTEE;
  const { R, U, E } = cam;
  cam.VP = new Float32Array([R[0]*sx, U[0]*sy, E[0]*sz, 0, R[1]*sx, U[1]*sy, E[1]*sz, 0, R[2]*sx, U[2]*sy, E[2]*sz, 0, -d(R,c)*sx + 2*cam.dx/cam.l, -d(U,c)*sy - 2*cam.dy/cam.h, -d(E,c)*sz, 1]);
}
const ecran = (x, y, z) => { const { R, U } = cam, a = x-cam.x, b = y-cam.y, c = z-cam.z; return [cam.l/2 + cam.dx + (R[0]*a+R[2]*c)*cam.k, cam.h/2 + cam.dy - (U[0]*a+U[1]*b+U[2]*c)*cam.k]; };
function auSol(px, py, y = 0) { // point of the plane at height y under the pixel
  const u = (px - cam.l/2 - cam.dx)/cam.k, v = -(py - cam.h/2 - cam.dy)/cam.k, { R, U, E } = cam; const P = [cam.x+R[0]*u+U[0]*v, cam.y+U[1]*v, cam.z+R[2]*u+U[2]*v]; const t = (y - P[1]) / E[1]; return [P[0]+E[0]*t, P[2]+E[2]*t]; }

// Studio sun and shadow frame
const SOL = (() => { const v = [-.62, 1, .30], n = Math.hypot(...v); return v.map(a => a/n); })();
let OMB = null, tailleOmbre = 1;
function cadreOmbre(x0, x1, y0, y1, z0, z1) {
  const E = SOL, R0 = [E[2], 0, -E[0]], n = Math.hypot(...R0), R = R0.map(v => v/n), U = [E[1]*R[2]-E[2]*R[1], E[2]*R[0]-E[0]*R[2], E[0]*R[1]-E[1]*R[0]];
  const m = [[1e9,-1e9],[1e9,-1e9],[1e9,-1e9]]; for (const x of [x0,x1]) for (const y of [y0,y1]) for (const z of [z0,z1]) [R,U,E].forEach((A, i) => { const v = A[0]*x+A[1]*y+A[2]*z; m[i][0] = Math.min(m[i][0], v); m[i][1] = Math.max(m[i][1], v); });
  const s = m.map(a => 2/(a[1]-a[0])), o = m.map(a => (a[0]+a[1])/2);
  tailleOmbre = Math.max(m[0][1]-m[0][0], m[1][1]-m[1][0]);
  OMB = new Float32Array([R[0]*s[0],U[0]*s[1],-E[0]*s[2],0, R[1]*s[0],U[1]*s[1],-E[1]*s[2],0, R[2]*s[0],U[2]*s[1],-E[2]*s[2],0, -o[0]*s[0],-o[1]*s[1],o[2]*s[2],1]);
}

// Light map of the rooms (top view)
const LUM = { pas: 5, l: 1, h: 1, x: 0, z: 0, x_: null, d: null, p: null, j0: 0, j1: -1 };   // d: light of the rooms · p: passing lights, with their touched rows (j0 to j1)
function initLum(x0, z0, x1, z1) { LUM.x = x0; LUM.z = z0; LUM.l = Math.ceil((x1-x0)*LUM.pas); LUM.h = Math.ceil((z1-z0)*LUM.pas); LUM.d = new Uint8Array(LUM.l*LUM.h*4); LUM.p = new Uint8Array(LUM.l*LUM.h*4); LUM.j0 = 0; LUM.j1 = -1; for (const k of ['tex', 'tex2']) { if (LUM[k]) gl.deleteTexture(LUM[k]); LUM[k] = tex(LUM.l, LUM.h, gl.RGBA8, gl.LINEAR); } LUM.neuve = true; }
function envoieLum() { gl.bindTexture(gl.TEXTURE_2D, LUM.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUM.l, LUM.h, gl.RGBA, gl.UNSIGNED_BYTE, LUM.d); }
// A passing light, for this frame only: ask for it again at each dessine(t). It adds to the light of the rooms, on the scenery as on
// the characters. teinte 0xrrggbb, force 1 = a good lamp. Outside the station, it also lights the hull.
let passages = 0;
function lumiere(x, z, rayon, teinte, force = 1, vu = null) {
  if (!LUM.p || force <= .01 || rayon <= 0) return; const c = lin(teinte), P = LUM.p, k = force*127, i0 = Math.max(0, Math.floor((x-rayon-LUM.x)*LUM.pas)), i1 = Math.min(LUM.l-1, Math.ceil((x+rayon-LUM.x)*LUM.pas)), j0 = Math.max(0, Math.floor((z-rayon-LUM.z)*LUM.pas)), j1 = Math.min(LUM.h-1, Math.ceil((z+rayon-LUM.z)*LUM.pas)); if (i0 > i1 || j0 > j1) return;
  passages++; if (LUM.j1 < LUM.j0) { LUM.j0 = j0; LUM.j1 = j1; } else { LUM.j0 = Math.min(LUM.j0, j0); LUM.j1 = Math.max(LUM.j1, j1); }
  for (let j = j0; j <= j1; j++) { const dz = (LUM.z+(j+.5)/LUM.pas-z)/rayon; for (let i = i0; i <= i1; i++) { const dx = (LUM.x+(i+.5)/LUM.pas-x)/rayon, d = 1-dx*dx-dz*dz; if (d <= 0 || vu && !vu(x+dx*rayon, z+dz*rayon)) continue; const f = d*d*k, o = (j*LUM.l+i)*4; P[o] = Math.min(255, P[o]+c[0]*f); P[o+1] = Math.min(255, P[o+1]+c[1]*f); P[o+2] = Math.min(255, P[o+2]+c[2]*f); } }
}
// What stops the light of a lamp held in the hand: the walls (even those drawn low, so that one sees into the rooms), their windows, and the doors
// as far as they are closed. Lines seen from above, [x0, z0, x1, z1], always straight. paroisPres: those nearer than r; portee: the distance to the
// first one; eclaire: the question to give to lumiere(..., vu), is this point lit from (x, z)?
let parois = [], paroisDe = null;
function paroisPres(x, z, r) {
  if (paroisDe !== PLAN) {
    paroisDe = PLAN; parois = []; const { D, L, pont } = PLAN, zb = PROF+COULOIR, mur = (x0, z0, x1, z1) => parois.push([x0, z0, x1, z1]), perce = (a, b, c, dl, f) => { f(a, c-dl); f(c+dl, b); };
    for (const s of PLAN.salles) { const a = s.x, b = s.x+s.l, h = s.z, f = s.z+s.p, po = s.p2;
      for (const q of [a, b]) { const c = portes.find(o => o.cote && Math.abs(o.x-q) < .01 && o.z > h && o.z < f); if (c) perce(h, f, c.z, c.dl, (u, v) => mur(q, u, q, v)); else mur(q, h, q, f); }
      if (s.genre === 'bureau') { const d = salle('#quartiers').p2; perce(a, b, d.x, d.dl, (u, v) => mur(u, 0, v, 0)); perce(a, b, po.x, po.dl, (u, v) => mur(u, po.z, v, po.z)); } else if (s.pont) { mur(a, h, b, h); if (!s.fond) mur(a, f, b, f); } else { mur(a, s.haut ? 0 : D, b, s.haut ? 0 : D); perce(a, b, po.x, po.dl, (u, v) => mur(u, po.z, v, po.z)); } }
    for (const x1 of [pont.xp, pont.xq]) mur(x1, D, x1, pont.z0); mur(pont.xp, pont.z1, pont.xq, pont.z1); mur(L, PROF, L, zb); mur(SAS, PROF, 0, PROF); mur(SAS, zb, 0, zb); mur(SAS, PROF, SAS, PLAN.zc-.8); mur(SAS, PLAN.zc+.8, SAS, zb);
  }
  const P = parois.filter(q => q[0] < x+r && q[2] > x-r && q[1] < z+r && q[3] > z-r);
  for (const po of portes) { if (Math.abs(po.x-x) > r+1 || Math.abs(po.z-z) > r+1) continue; const w = po.dl*(1-po.o*.86); for (const d of [-po.dl, po.dl-w]) P.push(po.cote || po.sas ? [po.x, po.z+d, po.x, po.z+d+w] : [po.x+d, po.z, po.x+d+w, po.z]); }
  return P;
}
const coupe = (q, ax, az, bx, bz) => { const i = q[0] === q[2] ? 0 : 1, a = i ? az : ax, b = i ? bz : bx, m = q[i]; if ((a-m)*(b-m) >= 0) return 2; const u = (m-a)/(b-a), v = i ? ax+(bx-ax)*u : az+(bz-az)*u; return v > q[1-i]-.01 && v < q[3-i]+.01 ? u : 2; };   // how much of the way is done at the crossing; 2: no crossing
const portee = (P, x, z, dx, dz, r) => r*Math.min(1, ...P.map(q => coupe(q, x, z, x+dx*r, z+dz*r)));
const eclaire = (P, x, z) => (u, v) => { for (const q of P) if (coupe(q, x, z, u, v) < 1) return false; return true; };
const ecart = (P, x, z) => Math.min(9, ...P.map(q => Math.hypot(Math.max(q[0]-x, 0, x-q[2]), Math.max(q[1]-z, 0, z-q[3]))));   // to the nearest one
function videPassages() { if (LUM.p && LUM.j1 >= LUM.j0) LUM.p.fill(0, LUM.j0*LUM.l*4, (LUM.j1+1)*LUM.l*4); passages = 0; }   // the previous rows still have to be sent again, unlit
function envoiePassages() { if (!LUM.p || LUM.j1 < LUM.j0) return; const n = LUM.j1-LUM.j0+1; gl.bindTexture(gl.TEXTURE_2D, LUM.tex2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, LUM.j0, LUM.l, n, gl.RGBA, gl.UNSIGNED_BYTE, LUM.p, LUM.j0*LUM.l*4); if (!passages) { LUM.j0 = 0; LUM.j1 = -1; } }

// ───────────────────────── Rendering ─────────────────────────
const decor = new Dessin(), vivant = new Dessin(), vitres = new Dessin();
const eDecor = new Envoi(), eVivant = new Envoi(), eVitres = new Envoi();
const halos = [], taches = []; const MAX_HALOS = 1600; let bHalo = gl.createBuffer(), vHalo = gl.createVertexArray(), dHalo = new Float32Array(8*MAX_HALOS);
gl.bindVertexArray(vHalo); gl.bindBuffer(gl.ARRAY_BUFFER, bHalo); gl.bufferData(gl.ARRAY_BUFFER, dHalo.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i*16); gl.vertexAttribDivisor(i, 1); }
let bSol = gl.createBuffer(), vSol = gl.createVertexArray(), dSol = new Float32Array(4*4000);
gl.bindVertexArray(vSol); gl.bindBuffer(gl.ARRAY_BUFFER, bSol); gl.bufferData(gl.ARRAY_BUFFER, dSol.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
let decorSale = true, decorNeuf = true, nbDecor = 0;
const halo = (p, t, hex, a) => { const c = lin(hex); halos.push(p[0], p[1], p[2], t, c[0], c[1], c[2], a); };

// General light: 1 by day; night and heat tint it. Applied to what moves, and to the scenery when it is copied
const TEINTE = [1, 1, 1], FONDS = [0, 0, 0], NUIT = [.20, .26, .52], CHAUD = [1.36, .95, .60], JAUNE = [1.16, .84, .30], ROUGE = [1.06, .19, .17];
function majTeinte() { for (let i = 0; i < 3; i++) { TEINTE[i] = mel(1, NUIT[i], PC.nuit)*mel(1, CHAUD[i], PC.chaud*(1-PC.nuit)); FONDS[i] = [.012, .02, .045][i]*PC.nuit; } if (!ALERTE.panne) for (let i = 0; i < 3; i++) { TEINTE[i] = mel(mel(TEINTE[i], JAUNE[i]*(.92+.16*ALERTE.bat), ALERTE.jaune), ROUGE[i]*(.74+.36*ALERTE.bat), ALERTE.rouge); FONDS[i] += [.05, .003, .003][i]*ALERTE.rouge; } }   // the alert takes precedence over the heat
function ambiance(u) { texte(3, LUM.tex2); gl.uniform1i(u.uLum2, 3); gl.uniform4f(u.uLumR, LUM.x, LUM.z, LUM.pas/LUM.l, LUM.pas/LUM.h); gl.uniform3fv(u.uTeinte, TEINTE); gl.uniform3fv(u.uFonds, FONDS); }
function reglesForme(dyn, t) {
  const { p, u } = P_FORME; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, cam.VP); gl.uniformMatrix4fv(u.uOmbre, false, OMB); gl.uniform3fv(u.uSol, SOL); gl.uniform3fv(u.uOeil, cam.E); gl.uniform1f(u.uTemps, t); gl.uniform1f(u.uDyn, dyn); gl.uniform1f(u.uVerre, 0); gl.uniform1f(u.uTexel, .11/tailleOmbre);
  texte(0, omS.x); texte(1, omD.x); texte(2, LUM.tex); gl.uniform1i(u.uCarteS, 0); gl.uniform1i(u.uCarteD, 1); gl.uniform1i(u.uLum, 2); ambiance(u); PORTES.branche(u.uPortes);
}
function rendDecor() {
  nbDecor++; const c = cib;
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  if (decorNeuf) { decorNeuf = false; eDecor.charge(decor, gl.STATIC_DRAW); eVitres.charge(vitres, gl.STATIC_DRAW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, omS.f); gl.viewport(0, 0, CARTE, CARTE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P_OMBRE.p); gl.uniformMatrix4fv(P_OMBRE.u.uVP, false, OMB); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); eDecor.dessine(); gl.disable(gl.POLYGON_OFFSET_FILL); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.ms); gl.viewport(0, 0, c.l, c.h); gl.clearColor(.05, .08, .13, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P_FOND.p); texte(0, texFond); gl.uniform1i(P_FOND.u.uFond, 0); plein(); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); reglesForme(0, 0); eDecor.dessine();
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, c.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, c.simple); gl.blitFramebuffer(0, 0, c.l, c.h, 0, 0, c.l, c.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, c.l, c.h, 0, 0, c.l, c.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  let q = P_AO; gl.bindFramebuffer(gl.FRAMEBUFFER, c.fao1); gl.useProgram(q.p); texte(0, c.prof); gl.uniform1i(q.u.uProf, 0); gl.uniform4f(q.u.uE, c.l, c.h, cam.k, PORTEE); plein();
  q = P_FLOU; gl.useProgram(q.p); gl.uniform1i(q.u.uA, 0); gl.uniform1i(q.u.uProf, 1); texte(1, c.prof);
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fao2); texte(0, c.ao1); gl.uniform2f(q.u.uD, 1, 0); plein(); gl.bindFramebuffer(gl.FRAMEBUFFER, c.fao1); texte(0, c.ao2); gl.uniform2f(q.u.uD, 0, 1); plein();
  q = P_LUEUR; gl.useProgram(q.p); gl.uniform1i(q.u.uA, 0); gl.viewport(0, 0, c.ql, c.qh); gl.bindFramebuffer(gl.FRAMEBUFFER, c.flu1); texte(0, c.coul); gl.uniform2f(q.u.uD, 1/c.ql, 0); gl.uniform1f(q.u.uPrem, 1); plein(); gl.bindFramebuffer(gl.FRAMEBUFFER, c.flu2); texte(0, c.lu1); gl.uniform2f(q.u.uD, 0, 1/c.qh); gl.uniform1f(q.u.uPrem, 0); plein();
  q = P_COMPO; gl.useProgram(q.p); gl.viewport(0, 0, c.l, c.h); gl.bindFramebuffer(gl.FRAMEBUFFER, c.ffin); [['uCoul', c.coul], ['uAO', c.ao1], ['uLue', c.lu2]].forEach(([n, x], i) => { texte(i, x); gl.uniform1i(q.u[n], i); }); plein();
}
function rendImage(t) {
  const c = cib; envoiePassages(); if (decorSale) { rendDecor(); decorSale = false; }
  // shadows of the characters
  eVivant.charge(vivant, gl.DYNAMIC_DRAW); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, omD.f); gl.viewport(0, 0, CARTE_D, CARTE_D); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P_OMBRE.p); gl.uniformMatrix4fv(P_OMBRE.u.uVP, false, OMB); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); eVivant.dessine(); gl.disable(gl.POLYGON_OFFSET_FILL);
  // precomputed scenery + its depth
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.l, c.h); gl.depthFunc(gl.ALWAYS); gl.disable(gl.CULL_FACE); gl.useProgram(P_COPIE.p); texte(0, c.fin); texte(1, c.prof); { const u = P_COPIE.u; gl.uniform1i(u.uA, 0); gl.uniform1i(u.uProf, 1); const actif = passages || PC.nuit > .001 || PC.chaud > .001 || ALERTE.jaune+ALERTE.rouge > .001; gl.uniform1f(u.uActif, actif ? 1 : 0); texte(2, LUM.tex); gl.uniform1i(u.uLum, 2); ambiance(u); gl.uniform1f(u.uNuit, PC.nuit); gl.uniform4f(u.uVue, cam.l/2+cam.dx, cam.h/2-cam.dy, cam.k, PORTEE); gl.uniform3fv(u.uR, cam.R); gl.uniform3fv(u.uU, cam.U); gl.uniform3fv(u.uE, cam.E); gl.uniform3f(u.uC, cam.x, cam.y, cam.z); } plein(); gl.depthFunc(gl.LEQUAL);
  // shadows on the floor
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  let n = 0; const vus = new Set(); for (const [x, z, y] of taches) { const i0 = Math.floor((x-.5)/.5), j0 = Math.floor((z-1.0)/.5); for (let i = i0; i < i0+5; i++) for (let j = j0; j < j0+4; j++) { const cle = i*4096+j; if (vus.has(cle) || n >= 4000) continue; vus.add(cle); dSol[n*4] = i*.5; dSol[n*4+1] = y; dSol[n*4+2] = .5; dSol[n*4+3] = j*.5; n++; } }
  if (n) { const q = P_SOL; gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uVP, false, cam.VP); gl.uniformMatrix4fv(q.u.uOmbre, false, OMB); gl.uniform1f(q.u.uTexel, .09/tailleOmbre); texte(0, omS.x); texte(1, omD.x); gl.uniform1i(q.u.uCarteS, 0); gl.uniform1i(q.u.uCarteD, 1); gl.bindBuffer(gl.ARRAY_BUFFER, bSol); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dSol, 0, n*4); gl.bindVertexArray(vSol); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  // contact spots then halos: same program
  const passe = (liste) => { const nb = Math.min(liste.length/8, MAX_HALOS); if (!nb) return; dHalo.set(nb*8 === liste.length ? liste : liste.slice(0, nb*8)); const q = P_HALO; gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uVP, false, cam.VP); gl.uniform3fv(q.u.uR, cam.R); gl.uniform3fv(q.u.uU, cam.U); gl.uniform3fv(q.u.uOeil, cam.E); gl.bindBuffer(gl.ARRAY_BUFFER, bHalo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dHalo, 0, nb*8); gl.bindVertexArray(vHalo); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb); };
  const contacts = []; for (const [x, z, y, r] of taches) contacts.push(x, y + .005, z, r || .42, 0, 0, 0, -.42); passe(contacts);
  gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); reglesForme(1, t); eVivant.dessine();
  gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(P_FORME.u.uVerre, 1); eVitres.dessine();
  gl.disable(gl.CULL_FACE); grains.dessine(); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); passe(halos); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
}

// ───────────────────────── The received state ─────────────────────────
// The contract is in docs/PROTOCOL.md. Everything coming from sessions is foreign text: cleaned here, escaped on screen.
const FICTIF = PARAM.has('demo') || PARAM.has('exemple') || (location.protocol === 'file:' && !PARAM.has('etat'));
const MAX_SALLES = 12, MAX_ROBOTS = 6;
const mot = (v, n = 4000) => v === null || v === undefined ? '' : String(v).slice(0, n);
const nombre = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const dateSure = v => nombre(v) !== null && Math.abs(v) < 1e11 ? v : null;               // a date, in seconds; outside the calendar, it would break the display
const objets = v => Array.isArray(v) ? v.filter(o => o && typeof o === 'object') : [];
const ETATS = ['travail', 'calcul', 'attend', 'repos'], COULEURS = ['bon', 'attente', 'alerte'], REGIMES = ['tranquille', 'normal', 'charge', 'fond'], TRAVAUX = ['compile', 'essais', 'simule', 'jeu', 'images', 'envoi'];
const part = v => nombre(v) === null ? null : borne(v, 0, 100);
function auPropre(b) {
  b = b && typeof b === 'object' ? b : {}; const pc = b.pc || {}, vus = new Set();
  const n = { version: mot(b.version), reductible: b.reductible !== false, maintenant: dateSure(b.maintenant) ?? Date.now()/1000, heure: mot(b.heure, 20), enJeu: !!b.enJeu, caches: nombre(b.caches) || 0, avis: mot(b.avis, 300),
    pc: { reserve: !!pc.reserve, jusqua: mot(pc.jusqua, 60), ralentis: nombre(pc.ralentis) || 0, prochain: mot(pc.prochain, 80), processeur: part(pc.processeur), carte: part(pc.carte), memoire: part(pc.memoire), disques: objets(pc.disques).map(d => ({ nom: mot(d.nom, 20), part: part(d.part) || 0, ...(nombre(d.total) > 0 && nombre(d.libre) !== null ? { libre: borne(d.libre, 0, d.total), total: d.total } : { libre: null, total: null }) })).filter(d => d.nom).slice(0, 26),
      reseau: pc.reseau && typeof pc.reseau === 'object' ? { recu: Math.max(0, nombre(pc.reseau.recu) || 0), envoye: Math.max(0, nombre(pc.reseau.envoye) || 0) } : null, regime: REGIMES.includes(pc.regime) ? pc.regime : 'normal', gourmande: mot(pc.gourmande) || null, nuit: pc.nuit === true, present: pc.present !== false,
      retour: pc.retour && typeof pc.retour === 'object' && mot(pc.retour.id) ? { id: mot(pc.retour.id), absence: mot(pc.retour.absence, 40), finis: nombre(pc.retour.finis) || 0, rates: nombre(pc.retour.rates) || 0, attendent: nombre(pc.retour.attendent) || 0 } : null, moments: objets(pc.moments).map(m => ({ id: m.id, texte: mot(m.texte, 200) })) },
    sessions: objets(b.sessions).filter(s => { const id = mot(s.id); if (!id || vus.has(id)) return false; vus.add(id); return true; }).slice(0, MAX_SALLES).map(s => ({
      id: mot(s.id), nom: mot(s.nom, 200) || T('Unnamed session'), etat: ETATS.includes(s.etat) ? s.etat : 'repos', depuis: mot(s.depuis, 40), geste: mot(s.geste, 300), question: mot(s.question), sansDev: !!s.sansDev, genre: TRAVAUX.includes(s.genre) ? s.genre : '', pose: dateSure(s.pose), prend: s.prend && typeof s.prend === 'object' ? { processeur: part(s.prend.processeur) || 0, carte: part(s.prend.carte) || 0, memoire: part(s.prend.memoire) || 0 } : null,
      agents: objets(s.agents).map((a, i) => ({ id: mot(a.id) || String(i), nom: mot(a.nom, 120), geste: mot(a.geste, 200) })).filter((a, i, t) => t.findIndex(b => b.id === a.id) === i),
      travaux: objets(s.travaux).map(t => ({ nom: mot(t.nom), titre: mot(t.titre, 300) || T('Task in progress'), detail: mot(t.detail), fraction: nombre(t.fraction) === null ? null : borne(t.fraction, 0, 1), fin: mot(t.fin, 40), calculee: !!t.calculee, annoncee: mot(t.annoncee, 40), depasse: !!t.depasse,
        coeurs: nombre(t.coeurs) || 0, ailleurs: mot(t.ailleurs, 40), mesure: mot(t.mesure, 600), pourquoi: mot(t.pourquoi, 600), couleur: COULEURS.includes(t.couleur) ? t.couleur : 'bon', etapes: (Array.isArray(t.etapes) ? t.etapes : []).filter(Array.isArray).map(e => [mot(e[0], 20), mot(e[1], 400)]), journal: (Array.isArray(t.journal) ? t.journal : []).map(l => mot(l, 600)) })) })),
    eteintes: objets(b.eteintes).map(s => ({ id: mot(s.id), nom: mot(s.nom, 200), depuis: mot(s.depuis, 40) })),
    finis: objets(b.finis).map((f, i) => ({ id: mot(f.id) || [f.session, f.titre, f.date, i].join('/'), quand: mot(f.quand, 20), date: dateSure(f.date), session: mot(f.session), sessionNom: mot(f.sessionNom, 200), titre: mot(f.titre, 300), resultat: mot(f.resultat, 1200), bon: f.bon !== false, duree: f.duree >= 0 ? nombre(f.duree) : null })),
    ordinateurs: objets(b.ordinateurs).filter((o, i, t) => mot(o.nom, 40) && t.findIndex(q => q.nom === o.nom) === i).map(o => ({ nom: mot(o.nom, 40), etat: ['ouvert', 'eteint', 'pause', 'inconnu'].includes(o.etat) ? o.etat : 'inconnu', processeur: part(o.processeur), memoire: part(o.memoire), coeurs: nombre(o.coeurs) || 0, pris: nombre(o.pris) || 0, pourquoi: mot(o.pourquoi, 300),
      taches: objets(o.taches).map(t => ({ id: mot(t.id), titre: mot(t.titre, 300), session: mot(t.session), coeurs: nombre(t.coeurs) || 0, depuis: mot(t.depuis, 40) })) })),
    notes: objets(b.notes).map(q => ({ id: mot(q.id), nom: mot(q.nom, 200), date: nombre(q.date) || 0, quand: mot(q.quand, 20), duree: mot(q.duree, 40), erreur: !!q.erreur, texte: mot(q.texte, 600) })).filter(q => q.id),
    messages: objets(b.messages).map(m => ({ id: mot(m.id), de: mot(m.de), vers: mot(m.vers), texte: mot(m.texte, 2000), date: nombre(m.date) })).filter(m => m.id) };
  n.par = new Map(n.sessions.map(s => [s.id, s])); return n;
}
let etat = null;

// The look of a dev and of its room comes from the id of its conversation. Two rooms open together do not share a colour: the most
// recent one takes the next colour and keeps it (remembered by the browser), even when other rooms open or close.
const TEINTES = [0xd9574e, 0x2fa79b, 0xe5b53a, 0x8b6fd6, 0x4b8be0, 0x67b05a, 0xe2853a, 0xdc6f9e, 0x46b4d6, 0xa9c04a, 0xb0745a, 0x9aa7b8];
const LOOK = Object.create(null);
const garde = { lit(c) { try { return JSON.parse(localStorage.getItem(c)); } catch { return null; } }, ecrit(c, v) { try { localStorage.setItem(c, JSON.stringify(v)); } catch { /* nothing serious */ } } };
let VISAGES = garde.lit('visages'); if (!Array.isArray(VISAGES)) VISAGES = [];     // [id, tint, hairstyle, favourite object, layout], from oldest to newest
function visages(sessions) {
  let neuf = false; const range = [TEINTES.length, 10, 7, AMENAGEMENTS.length], pris = range.map(() => new Set());
  const la = s => LOOK[s.id] && (!PLAN || PLAN.de(s.id)); for (const s of sessions) if (la(s)) LOOK[s.id].choix.forEach((c, i) => pris[i].add(c));
  for (const s of sessions) { if (la(s)) continue; const h = empreinte(s.id), m = VISAGES.find(v => Array.isArray(v) && v[0] === s.id);
    const choix = [h, h >>> 5, h >>> 23, h >>> 14].map((v, i) => { const n = range[i], r = m && m[i+1]; if (Number.isInteger(r) && r >= 0 && r < n && !(i === 0 && pris[0].has(r) && pris[0].size < n)) return r; let c = v % n; if (pris[i].size < n) while (pris[i].has(c)) c = (c+1) % n; return c; });
    choix.forEach((c, i) => pris[i].add(c)); if (!m || m[1] !== choix[0] || m[4] !== choix[3]) { VISAGES = VISAGES.filter(v => v !== m); VISAGES.push([s.id, ...choix]); neuf = true; }
    LOOK[s.id] = { choix, haut: s.sansDev ? 0x8a9bb0 : TEINTES[choix[0]], coiffe: choix[1], favori: choix[2], bois: (h & 1) === 0, peau: [0xf1c7a2, 0xd99f74, 0x9c6644, 0xf5d3b5, 0x7a4c33, 0xe5b48a][(h >>> 9) % 6], cheveu: [0x2b1d18, 0x5a3722, 0xc98f45, 0x15161b, 0x9c4a26, 0xd9c7a0, 0x6b6f78][(h >>> 13) % 7], bas: [0x33415a, 0x4a4038, 0x2c3540, 0x5b6474][(h >>> 17) % 4], lunettes: (h >>> 19) % 3 === 0, casque: (h >>> 21) % 3 === 0, capuche: choix[1] % 2 === 0, tasse: TEINTES[choix[0]] }; }
  if (amenage(sessions)) neuf = true;
  if (neuf && !FICTIF) { VISAGES = VISAGES.slice(-120); garde.ecrit('visages', VISAGES); }
}

// ───────────────────────── Scenes and computer usage ─────────────────────────
// Each module is stored in MODULES (declared in salles.js, read first). One that crashes is set aside: the studio goes on without it.
function modules(quoi, a, b, c) { for (const m of MODULES) { if (m.panne || !m[quoi]) continue; try { m[quoi](a, b, c); } catch (e) { m.panne = true; console.error(`Module "${m.nom}" set aside (${quoi})`, e); if (m.arret) try { m.arret(); } catch { /* too bad */ } } } }
// Computer usage, smoothed: proc, carte and mem follow the measure (0 to 1); fond, charge, calme, nuit and chaud go from 0 to 1 in a few seconds.
const PC = { proc: 0, carte: 0, mem: 0, fond: 0, charge: 0, calme: 0, nuit: 0, chaud: 0, regime: 'normal', brut: { fond: 0, charge: 0, calme: 0, nuit: 0, chaud: 0 } };
const BASCULES = { fond: [3, 6], charge: [3, 5], calme: [5, 3], nuit: [11, 4], chaud: [10, 10] };   // seconds to rise, to fall
function pasPC(dt, net) { // net: at once, nobody was watching
  const p = etat.pc, k = net ? 1 : 1-Math.exp(-dt*.9), g = p.regime; PC.regime = g; PC.proc += ((p.processeur || 0)/100-PC.proc)*k; PC.carte += ((p.carte || 0)/100-PC.carte)*k; PC.mem += ((p.memoire || 0)/100-PC.mem)*k;
  for (const n in BASCULES) { const but = n === 'fond' || n === 'chaud' ? g === 'fond' : n === 'charge' ? g === 'fond' || g === 'charge' : n === 'calme' ? g === 'tranquille' : p.nuit, [m, d] = BASCULES[n], b = PC.brut; b[n] = net ? +but : but ? Math.min(1, b[n]+dt/m) : Math.max(0, b[n]-dt/d); PC[n] = doux(0, 1, b[n]); }
  majTeinte();
}
// A bounded pool of small particles: when full, it reuses the oldest. No memory taken along the way.
const GRAINS = { // forme: 0 soft round · 1 confetti · 2 streak · 3 ball; poids: downwards; add: lights instead of covering; repos: stays on the floor
  vapeur:    { forme: 0, poids: -.35, frein: .9,  croit: .34, alpha: .24, add: 0, vie: [1.5, 2.8], t: .12,  teinte: 0xe6eef8, haut: .60, large: .30 },
  fumee:     { forme: 0, poids: -.30, frein: .8,  croit: .42, alpha: .34, add: 0, vie: [2.0, 3.6], t: .13,  teinte: 0x3c424c, haut: .62, large: .32 },
  etincelle: { forme: 2, poids: 9,    frein: .5,  croit: 0,   alpha: 1,   add: 1, vie: [.35, .95], t: .026, teinte: 0xffb040, haut: 2.0, large: 1.9, rebond: .38 },
  confetti:  { forme: 1, poids: 3.4,  frein: 1.7, croit: 0,   alpha: 1,   add: 0, vie: [4.0, 6.5], t: .052, teinte: 0,        haut: 4.6, large: 1.9, rebond: 0, repos: 1 },
  mousse:    { forme: 3, poids: 6,    frein: 1.1, croit: .03, alpha: .96, add: 0, vie: [2.2, 4.0], t: .065, teinte: 0xf4f8fb, haut: 1.2, large: 1.0, rebond: 0, repos: 1 },
  braise:    { forme: 0, poids: -.45, frein: .7,  croit: 0,   alpha: 1,   add: 1, vie: [1.0, 2.4], t: .050, teinte: 0xff5a1c, haut: .55, large: .35 } };
const COUL_CONFETTI = [0xf2c14e, 0xe0574e, 0x4fb3e8, 0x67c07a, 0xb07ae0, 0xf4f1e8], NB_GRAINS = 1500;
const grains = (() => {
  const N = NB_GRAINS, F = () => new Float32Array(N), x = F(), y = F(), z = F(), vx = F(), vy = F(), vz = F(), age = F(), vie = F(), taille = F(), ang = F(), tour = F(), cr = F(), cg = F(), cb = F(), genre = new Array(N).fill(null), d = new Float32Array(N*12), h = alea(4242); let i0 = 0, vivants = 0, dernier = 0;
  const b = gl.createBuffer(), v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i*16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  // a single particle, at any speed; t (size) and duree are optional
  function met(quoi, X, Y, Z, VX, VY, VZ, teinte, t, duree) { const g = GRAINS[quoi]; if (!g) return; const i = i0; i0 = (i0+1) % N; if (!genre[i]) vivants++; genre[i] = g; x[i] = X; y[i] = Y; z[i] = Z; vx[i] = VX; vy[i] = VY; vz[i] = VZ; age[i] = 0; vie[i] = duree || mel(g.vie[0], g.vie[1], h()); taille[i] = (t || g.t)*(.75+.5*h()); ang[i] = h()*6.283; tour[i] = (h()-.5)*9; const c = lin(teinte || g.teinte || COUL_CONFETTI[Math.floor(h()*COUL_CONFETTI.length)]); cr[i] = c[0]; cg[i] = c[1]; cb[i] = c[2]; dernier = Math.max(dernier, i+1); }
  // n particles rising in a spray
  function jet(quoi, X, Y, Z, n = 1, force = 1, teinte = 0) { const g = GRAINS[quoi]; if (g) for (let i = 0; i < n; i++) { const a = h()*6.283, r = Math.sqrt(h())*g.large*force; met(quoi, X, Y, Z, Math.sin(a)*r, g.haut*force*(.55+.75*h()), Math.cos(a)*r, teinte); } }
  // n particles thrown in a direction (dx, dy, dz = speed), more or less tightly
  function vers(quoi, X, Y, Z, dx, dy, dz, n = 1, ecart = .25, teinte = 0) { const e = Math.hypot(dx, dy, dz)*ecart; for (let i = 0; i < n; i++) met(quoi, X, Y, Z, dx+(h()-.5)*2*e, dy+(h()-.5)*2*e, dz+(h()-.5)*2*e, teinte); }
  // a steady rate (particles per second), to call in pas(dt)
  function flux(quoi, X, Y, Z, parSeconde, dt, force = 1, teinte = 0) { jet(quoi, X, Y, Z, Math.floor(parSeconde*dt+h()), force, teinte); }
  function pas(dt) { if (!vivants) return; let fin = 0; for (let i = 0; i < dernier; i++) { const g = genre[i]; if (!g) continue; age[i] += dt; if (age[i] >= vie[i]) { genre[i] = null; vivants--; continue; } fin = i+1; const f = Math.exp(-g.frein*dt); vy[i] = (vy[i]-g.poids*dt)*f; vx[i] *= f; vz[i] *= f; x[i] += vx[i]*dt; y[i] += vy[i]*dt; z[i] += vz[i]*dt; ang[i] += tour[i]*dt; if (g.croit) taille[i] += g.croit*dt; if (!g.forme) { vx[i] += Math.sin(age[i]*3.1+i*1.7)*.9*dt; vz[i] += Math.cos(age[i]*2.7+i*2.3)*.9*dt; }   // the smoke wavers
      if (g.poids > 0 && y[i] < .03 && vy[i] < 0 && y[i] > -.25 && PLAN.dedans(x[i], z[i])) { y[i] = .03; if (g.repos) { vx[i] = vy[i] = vz[i] = 0; tour[i] = 0; } else { vy[i] *= -g.rebond; vx[i] *= .6; vz[i] *= .6; } } } dernier = fin; }
  function dessine() { if (!vivants) return; let n = 0; const { R, U } = cam; for (let i = 0; i < dernier; i++) { const g = genre[i]; if (!g) continue; const u = age[i]/vie[i], o = n++*12; d[o] = x[i]; d[o+1] = y[i]; d[o+2] = z[i]; d[o+3] = taille[i]; d[o+4] = cr[i]; d[o+5] = cg[i]; d[o+6] = cb[i]; d[o+7] = g.alpha*(g.forme === 0 ? Math.min(1, u*7)*(1-u) : u > .8 ? (1-u)*5 : 1)*(g.add && !g.forme ? .7+.3*Math.sin(age[i]*17+i) : 1); d[o+8] = g.forme; d[o+11] = g.add;
      if (g.forme === 2) { const a = R[0]*vx[i]+R[2]*vz[i], c = U[0]*vx[i]+U[1]*vy[i]+U[2]*vz[i]; d[o+9] = Math.atan2(c, a); d[o+10] = 1.5+Math.hypot(a, c)*1.6; } else { d[o+9] = g.forme === 1 ? ang[i] : 0; d[o+10] = 1; } }
    const { p, u } = P_GRAIN; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, cam.VP); gl.uniform3fv(u.uR, cam.R); gl.uniform3fv(u.uU, cam.U); gl.uniform3fv(u.uE, cam.E); texte(2, LUM.tex); gl.uniform1i(u.uLum, 2); ambiance(u); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n*12); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  function vide() { genre.fill(null); vivants = dernier = 0; }
  return { met, jet, vers, flux, pas, dessine, vide, get nombre() { return vivants; } };
})();

// ───────────────────────── Studio floor plan (computed) ─────────────────────────
const PROF = 5.4, COULOIR = 2.7, MUR = .16;
// The lower deck, in front of the bottom row: the crew quarters (and beyond them, reached only through them, the sleep pods), a landing, the engine
// room. A footbridge links it to the passage cut through the bottom row. allee: the door of the quarters, and the one of the pods facing it.
const PONT = { ecart: 1.7, p: 5.2, equipage: 6.6, sommeil: 4.7, coursive: 1.7, machines: 15.4, mur: 1.45, porte: 2.1, allee: 2.85, dl: .62 };
// The user's quarters, behind their desk, through the door at the back of the office. porte: measured from the right-hand wall.
const FOND = { p: 4.8, l: 5.6, reste: 2.35, porte: 1.06, mur: 2.35 };
const SAS = -3.0;                                    // the airlock extends the corridor to the left
let PLAN = null;
// Compute cabinets of a room: they arrive as soon as a calculation shows up, and leave only long after, to avoid redrawing everything all the time.
const ARMOIRES = new Map();
function armoiresDe(e) {
  const c = Math.max(0, ...e.travaux.map(t => t.coeurs)), veut = !c && !e.travaux.some(t => e.etat === 'calcul' || t.couleur === 'alerte') ? 0 : c >= 12 ? 4 : c >= 7 ? 3 : c >= 3 ? 2 : 1, a = ARMOIRES.get(e.id), t = performance.now();
  if (!a || veut >= a.n) { ARMOIRES.set(e.id, { n: veut, vu: t }); return veut; }
  if (t-a.vu > (veut ? 600000 : 90000)) { a.n = veut; a.vu = t; } return a.n;
}
const signeDe = n => JSON.stringify([n.sessions.filter(s => !s.sansDev).map(s => [s.id, armoiresDe(s)]), Math.min(15, n.eteintes.length), baieDe(n), ['processor', 'graphics', 'memory', 'disks', 'network'].map(vuM)]);
function baieDe(n) { return n.pc.disques.slice(0, 4).map(d => d.nom); }   // the disks of the rack (machines.js): one plugged in or taken out rebuilds the room
function fabriquePlan(etat) {
  const S = etat.sessions.filter(s => !s.sansDev).map(s => ({ genre: 'session', id: s.id, l: 6.0, nArm: armoiresDe(s), amen: amenDe(s.id), amb: ambDe(s.id, amenDe(s.id)) }));
  const bureau = { genre: 'bureau', id: '#bureau', l: 7.6 }, cafe = { genre: 'cafe', id: '#cafe', l: 10.4 }, arch = { genre: 'archives', id: '#archives', l: 4.7 }, cour = { genre: 'coursive', id: '#coursive', l: PONT.coursive };
  const fixes = [arch, cour, cafe], lf = fixes.reduce((a, b) => a + b.l, 0);
  const n = S.length, nb = borne(Math.round((n + (lf - bureau.l) / 6.0) / 2), Math.min(1, n), n);
  const haut = S.slice(0, nb), bas = S.slice(nb); haut.splice(Math.ceil(nb / 2), 0, bureau); bas.splice(Math.min(bas.length, Math.max(1, bas.length >> 1)), 0, ...fixes);   // at least one room on their left: the deck stays clear of the panel
  const larg = r => r.reduce((a, b) => a + b.l, 0), L = Math.max(larg(haut), larg(bas));
  const salles = []; [haut, bas].forEach((r, i) => { const plus = (L - larg(r)) / r.filter(s => s !== cour).length; let x = 0; for (const s of r) { if (s !== cour) s.l += plus; s.x = x; s.z = i ? PROF + COULOIR : 0; s.p = PROF; s.haut = !i; s.cx = x + s.l / 2; x += s.l; if (s !== cour) salles.push(s); } });
  const D = PROF * 2 + COULOIR, z0 = D + PONT.ecart, xp = cour.x, xe = xp - PONT.equipage, x0 = xe - (etat.eteintes.length ? PONT.sommeil : 0), x1 = xp + PONT.coursive + PONT.machines, z1 = z0 + PONT.p, pont = { x0, x1, z0, z1, xp, xe, xq: xp + PONT.coursive };
  for (const [genre, id, x, l] of [['equipage', '#equipage', xe, PONT.equipage], ...(x0 < xe ? [['eteint', '#eteintes', x0, PONT.sommeil]] : []), ['machines', '#machines', pont.xq, PONT.machines]]) salles.push({ genre, id, pont: true, x, l, z: z0, p: PONT.p, cx: x + l / 2 });
  { const l = Math.min(FOND.l, bureau.l - FOND.reste), x = bureau.x + bureau.l - l; salles.push({ genre: 'quartiers', id: '#quartiers', pont: true, fond: true, x, l, z: -FOND.p, p: FOND.p, cx: x + l / 2 }); }   // pont: outside the two rows; fond: behind the office
  const par = new Map(salles.map(s => [s.id, s]));
  for (const s of salles) s.cz = s.z + s.p / 2;
  const couloir = (x, z) => x > SAS && x < L && z > PROF && z < PROF + COULOIR, coursive = (x, z) => x > xp && x < pont.xq && z >= PROF + COULOIR && z < z1;
  return { L, D, N: -FOND.p, F: z1, X0: Math.min(SAS, x0), X: Math.max(L, x1), pont, coursive, dedans: (x, z) => couloir(x, z) || coursive(x, z) || salles.some(s => x > s.x && x < s.x + s.l && z > s.z && z < s.z + s.p), zc: PROF + COULOIR / 2, salles, nEteintes: Math.min(15, etat.eteintes.length), baie: baieDe(etat), signe: signeDe(etat), de: id => par.get(id) };
}

// ───────────────────────── Walking grid ─────────────────────────
const G = { c: .2 }; let bloque, cout, gene;           // work spots, to walk around
function videGrille() { G.x = Math.min(SAS - 2.4, PLAN.X0 - 1); G.z = PLAN.N - 1.4; G.l = Math.ceil((PLAN.X + 1 - G.x) / G.c); G.h = Math.ceil((PLAN.F + 1.4 - G.z) / G.c); bloque = new Uint8Array(G.l * G.h); cout = new Float32Array(G.l * G.h); gene = new Uint8Array(G.l * G.h); }
const MARGE = .25;
function obstacle(x0, z0, x1, z1, marge = MARGE) { const a = Math.max(0, Math.ceil((x0-marge-G.x)/G.c-.5)), b = Math.min(G.l-1, Math.floor((x1+marge-G.x)/G.c-.5)), c = Math.max(0, Math.ceil((z0-marge-G.z)/G.c-.5)), d = Math.min(G.h-1, Math.floor((z1+marge-G.z)/G.c-.5)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) bloque[j*G.l+i] = 1; }
const caseDe = (x, z) => [borne(Math.floor((x-G.x)/G.c), 0, G.l-1), borne(Math.floor((z-G.z)/G.c), 0, G.h-1)];
const libre = (x, z) => { const [i, j] = caseDe(x, z); return !bloque[j*G.l+i]; };
const alAise = (x, z) => libre(x-.08, z) && libre(x+.08, z) && libre(x, z-.08) && libre(x, z+.08); // enough to step aside without brushing furniture
function finGrille() { for (let j = 0; j < G.h; j++) for (let i = 0; i < G.l; i++) { let v = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i+a, y = j+b; if (x < 0 || y < 0 || x >= G.l || y >= G.h || bloque[y*G.l+x]) v = Math.max(v, 3 - Math.max(Math.abs(a), Math.abs(b))); } cout[j*G.l+i] = v * .9; }
  for (const s of PLAN.salles) for (const q of s.postes || []) { const [a, b] = caseDe(q.x, q.z); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i*i+j*j < 11) { const k = (b+j)*G.l+a+i; if (k >= 0 && k < cout.length) { cout[k] += 3; gene[k] = 1; } } } }
function procheLibre(x, z) { let [i, j] = caseDe(x, z); if (!bloque[j*G.l+i]) return [i, j]; let m = 1e9, r = [i, j]; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) { const u = i+a, v = j+b; if (u < 0 || v < 0 || u >= G.l || v >= G.h || bloque[v*G.l+u]) continue; const d = a*a+b*b; if (d < m) { m = d; r = [u, v]; } } return r; }
// Where to put an object of l × p in a room, during batis(): the centre { x, z } in the room frame, or null if there is no space. Everything
// people go to (seats, desks, board, visitor, door…) stays free and reachable. o.x, o.z: preferred spot (else the middle); o.marge: margin left free.
function placeLibre(s, l, p, o = {}) {
  const m = o.marge ?? MARGE, [i0, j0] = caseDe(s.x+.02, s.z+.02), [i1, j1] = caseDe(s.x+s.l-.02, s.z+s.p-.02), W = i1-i0+1, H = j1-j0+1, plein = (i, j) => bloque[(j0+j)*G.l+i0+i]; let but = [];
  for (const q of [s.siege && { x: s.siege.ax, z: s.siege.az }, ...(s.postes || []), s.tableau, s.tableau && { x: s.tableau.bx, z: s.tableau.bz }, s.visite, s.devant, s.passage, s.depot, s.comptoir, ...(s.rond || []), ...(s.attente || []).slice(0, 4), ...(s.places || []).map(a => ({ x: a.ax, z: a.az })), ...(s.libres || [])]) if (q) { const [i, j] = procheLibre(q.x, q.z), a = i-i0, b = j-j0; if (a >= 0 && b >= 0 && a < W && b < H) but.push(b*W+a); }
  const joint = (x0, z0, x1, z1) => { const vu = new Uint8Array(W*H), pile = [but[0]]; const dans = (i, j) => { const x = G.x+(i0+i+.5)*G.c-s.x, z = G.z+(j0+j+.5)*G.c-s.z; return x > x0 && x < x1 && z > z0 && z < z1; }; if (dans(but[0]%W, Math.floor(but[0]/W))) return null; vu[but[0]] = 1; while (pile.length) { const k = pile.pop(), i = k%W, j = (k-i)/W; for (const [a, b] of [[i+1, j], [i-1, j], [i, j+1], [i, j-1]]) { if (a < 0 || b < 0 || a >= W || b >= H) continue; const q = b*W+a; if (vu[q] || plein(a, b) || dans(a, b)) continue; vu[q] = 1; pile.push(q); } } return vu; };
  if (!but.length) but = [0]; const avant = joint(-9, -9, -9, -9), sur = but.filter(k => avant[k]), px = o.x ?? s.l/2, pz = o.z ?? s.p/2, L = [];
  for (let z = .1+p/2; z <= s.p-.1-p/2+.001; z += .1) boucle: for (let x = .1+l/2; x <= s.l-.1-l/2+.001; x += .1) { for (let b = Math.floor((s.z+z-p/2-G.z)/G.c+.5); G.z+(b+.5)*G.c < s.z+z+p/2; b++) for (let a = Math.floor((s.x+x-l/2-G.x)/G.c+.5); G.x+(a+.5)*G.c < s.x+x+l/2; a++) if (bloque[b*G.l+a]) continue boucle; L.push([Math.hypot(x-px, z-pz), x, z]); }
  L.sort((a, b) => a[0]-b[0]); for (const [, x, z] of L) { const vu = joint(x-l/2-m, z-p/2-m, x+l/2+m, z+p/2+m); if (vu && sur.every(k => vu[k])) return { x, z }; } return null;
}
function vueLibre(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx-ax, bz-az) / .07); for (let i = 1; i < n; i++) { const t = i/n, x = ax+(bx-ax)*t, z = az+(bz-az)*t, [a, b] = caseDe(x, z), k = b*G.l+a; if (bloque[k] || (gene[k] && Math.hypot(x-ax, z-az) > .3 && Math.hypot(x-bx, z-bz) > .7)) return false; } return true; }
function chemin(x0, z0, x1, z1) {
  const [ai, aj] = procheLibre(x0, z0), [bi, bj] = procheLibre(x1, z1), N = G.l*G.h, g = new Float32Array(N).fill(1e9), de = new Int32Array(N).fill(-1), fait = new Uint8Array(N), tas = [];
  const H = (i, j) => { const a = Math.abs(i-bi), b = Math.abs(j-bj); return a+b-.586*Math.min(a, b); };
  const pousse = (f, k) => { let i = tas.length; tas.push([f, k]); while (i) { const p = (i-1) >> 1; if (tas[p][0] <= f) break; tas[i] = tas[p]; i = p; } tas[i] = [f, k]; };
  const tire = () => { const r = tas[0], v = tas.pop(); if (tas.length) { let i = 0; for (;;) { let c = 2*i+1; if (c >= tas.length) break; if (c+1 < tas.length && tas[c+1][0] < tas[c][0]) c++; if (tas[c][0] >= v[0]) break; tas[i] = tas[c]; i = c; } tas[i] = v; } return r; };
  const k0 = aj*G.l+ai, k1 = bj*G.l+bi; g[k0] = 0; pousse(H(ai, aj), k0);
  while (tas.length) { const k = tire()[1]; if (fait[k]) continue; fait[k] = 1; if (k === k1) break; const i = k % G.l, j = (k-i)/G.l;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const u = i+a, v = j+b; if (u < 0 || v < 0 || u >= G.l || v >= G.h) continue; const q = v*G.l+u; if (bloque[q] || fait[q]) continue; if (a && b && (bloque[j*G.l+u] || bloque[v*G.l+i])) continue; const c = g[k] + (a && b ? 1.414 : 1)*(1+cout[q]); if (c < g[q]) { g[q] = c; de[q] = k; pousse(c+H(u, v), q); } } }
  if (k1 !== k0 && de[k1] < 0) return [[x0, z0], [x1, z1]];
  const br = []; for (let k = k1; k >= 0; k = de[k]) { const i = k % G.l; br.push([G.x+(i+.5)*G.c, G.z+((k-i)/G.l+.5)*G.c]); if (k === k0) break; } br.reverse();
  const li = [br[0]]; let i = 0; while (i < br.length-1) { let j = Math.min(br.length-1, i+60); while (j > i+1 && !vueLibre(br[i][0], br[i][1], br[j][0], br[j][1])) j--; li.push(br[j]); i = j; }
  if (li.length > 1 || k0 === k1) { li[0] = [x0, z0]; if (li.length > 1) li[li.length-1] = [x1, z1]; else li.push([x1, z1]); }
  for (let k = li.length-2; k > 0; k--) if (Math.hypot(li[k][0]-li[k-1][0], li[k][1]-li[k-1][1]) < .02 || Math.hypot(li[k][0]-li[k+1][0], li[k][1]-li[k+1][1]) < .02) li.splice(k, 1);
  // softened corners
  let r = [li[0]]; for (let k = 1; k < li.length-1; k++) { const [a, b, c] = [li[k-1], li[k], li[k+1]], la = Math.hypot(b[0]-a[0], b[1]-a[1]), lc = Math.hypot(c[0]-b[0], c[1]-b[1]), da = Math.min(.42, la*.45)/la, dc = Math.min(.42, lc*.45)/lc; const p = [mel(b[0],a[0],da), mel(b[1],a[1],da)], q = [mel(b[0],c[0],dc), mel(b[1],c[1],dc)]; for (let t = 0; t <= 4; t++) { const s = t/4; r.push([(1-s)*(1-s)*p[0]+2*s*(1-s)*b[0]+s*s*q[0], (1-s)*(1-s)*p[1]+2*s*(1-s)*b[1]+s*s*q[1]]); } } r.push(li[li.length-1]); return r;
}

// ───────────────────────── Furniture ─────────────────────────
const COUL = { mur: 0xdfe3e6, murBas: 0xb9c3cd, coupe: 0x2b3747, coque: 0x55677d, coque2: 0x3a495c, coque3: 0x26313f, acier: 0x8fa0b2, blanc: 0xeef1f4, noir: 0x1a2029, bois: 0xc08d5c, boisClair: 0xd9b283, boisFonce: 0x7d5536, vert: 0x4f9a55, vert2: 0x3b7f4a, vert3: 0x79b85c, terre: 0xc9694a };
const D = decor, SOLS = [0xc49a6c, 0x7f93a8, 0xb08a66, 0x7b9a98, 0xcbaa80, 0x8d8fae];
const ecrans = [], armoires = [], voyants = [], portes = [], fixes3 = [];      // everything that lights up or moves
const repere = s => TR(ID, s.x, 0, s.z);

function plante(M, x, z, t = 1, genre = 0) {
  D.cyl(M, x, 0, z, .2*t, .34*t, .03, genre === 1 ? 0xe8e4da : genre === 2 ? 0x4b6b8c : COUL.terre, { tp: -.22 }); D.cyl(M, x, .3*t, z, .2*t, .05, .01, 0x3a2a20);
  const r = alea(Math.round((x*31+z*17+genre)*97));
  if (genre === 1) { for (let i = 0; i < 9; i++) { const a = i*2.4, h = (.5+r()*.45)*t, e = .12+r()*.22; D.boite(M, x+Math.sin(a)*e*t*.55, .3*t, z+Math.cos(a)*e*t*.55, .09*t, h, .05*t, .024, [COUL.vert, COUL.vert2, COUL.vert3][i%3], { ry: a, rx: e*1.3, fin: 1, tp: .55 }); } }
  else if (genre === 2) { D.cyl(M, x, .3*t, z, .035*t, .55*t, .01, 0x6b4a30); for (let i = 0; i < 8; i++) { const a = i*2.4, R = .2*t*(.6+r()*.6); D.boule(M, x+Math.sin(a)*R, (.85+r()*.35)*t, z+Math.cos(a)*R, (.13+r()*.07)*t, [COUL.vert, COUL.vert2, COUL.vert3][i%3]); } }
  else { for (let i = 0; i < 11; i++) { const a = i*2.4, inc = .5+r()*.6, L = (.42+r()*.26)*t; const m = RX(RY(TR(M, x, .34*t, z), a), inc); D.s.met(TR(m, 0, L*.75, 0), .075*t, L*.5, .016, .016, [COUL.vert, COUL.vert2, COUL.vert3][i%3], 0, .25); D.membre(m, [0,0,0], [0,L*.4,0], .012, COUL.vert2); } }
}
function chaise(M, x, z, ry, hex) { const m = RY(TR(M, x, 0, z), ry); for (let i = 0; i < 5; i++) D.boite(RY(m, i*1.2566), 0, .03, .13, .05, .04, .26, .015, COUL.noir); D.cyl(m, 0, .05, 0, .035, .36, .01, 0x4a5666); D.boite(m, 0, .40, 0, .46, .09, .44, .045, hex, { fin: 1 }); D.boite(m, 0, .52, -.24, .42, .52, .08, .04, hex, { rx: -.12, fin: 1 }); for (const s of [-1, 1]) D.boite(m, s*.25, .60, -.02, .05, .035, .26, .015, COUL.noir); }
function tabouret(M, x, z, hex) { D.cyl(M, x, 0, z, .15, .03, .01, 0x49566a); D.cyl(M, x, .02, z, .03, .42, .01, 0x8fa0b2); D.cyl(M, x, .41, z, .19, .08, .035, hex); }
function table(M, x, z, l, p, hex, h = .78) { D.boite(M, x, h-.07, z, l, .07, p, .03, hex); for (const a of [-1, 1]) { D.boite(M, x+a*(l/2-.09), 0, z, .06, h-.07, p*.78, .02, 0x3d4a5b); } }
function ecran3(M, x, y, z, l, h, ry, salle, o = {}) { // flat screen: fixed frame + lit panel
  const m = RY(TR(M, x, 0, z), ry); D.boite(m, 0, y, 0, l+.05, h+.05, .05, .02, COUL.noir); if (!o.mural) { D.boite(m, 0, y-.14, -.03, .06, .2, .04, .01, 0x4a5666); D.boite(m, 0, y-.16, -.02, .26, .025, .16, .01, 0x4a5666); }
  if (o.logo) D.boite(m, 0, y+h/2-.03, -.03, .09, .09, .012, .006, o.logo, { e: .8 });
  const e = { m: TR(m, 0, y+.025+h/2, .022), l, h, salle, type: o.type ?? ecrans.length % 3, poste: o.poste, role: o.role || 0, on: 0, c: pt(m, 0, y+h/2, .18) }; ecrans.push(e); return e;
}
function portable(M, x, y, z, ry, salle, poste) { const m = RY(TR(M, x, y, z), ry); D.boite(m, 0, 0, 0, .44, .025, .3, .012, 0x9fb0c2); D.boite(m, 0, .024, .02, .36, .006, .16, .003, 0x2a3442); const c = RX(TR(m, 0, .02, -.15), -.28); D.boite(c, 0, 0, 0, .44, .3, .022, .011, 0x9fb0c2); D.boite(c, 0, .11, -.012, .07, .07, .008, .004, 0xe6edf5, { e: .5 }); const e = { m: TR(c, 0, .155, .006), l: .4, h: .26, salle, poste, role: 0, type: ecrans.length % 3, on: 0, c: pt(m, 0, .2, 0) }; ecrans.push(e); }
function tasse(M, x, y, z, hex) { D.cyl(M, x, y, z, .05, .1, .012, hex); }
function livres(M, x, y, z, n, g) { const r = alea(g); let h = y; for (let i = 0; i < n; i++) { D.boite(M, x, h, z, .26+r()*.06, .045, .2, .01, [0x3f6fa8, 0xc9694a, 0xe0b34d, 0x5a8f6b, 0xe8e2d6][Math.floor(r()*5)], { ry: r()*.5-.25 }); h += .046; } }
function lampe(M, x, y, z, hex) { D.cyl(M, x, y, z, .08, .025, .01, hex); D.membre(M, [x, y+.02, z], [x-.1, y+.28, z], .012, 0x9fb0c2); D.membre(M, [x-.1, y+.28, z], [x+.08, y+.42, z+.03], .012, 0x9fb0c2); D.cyl(M, x+.1, y+.36, z+.04, .075, .07, .015, hex, { tp: .4 }); }
function rayonnage(M, x, z, l, h, ry, g) { const m = RY(TR(M, x, 0, z), ry); D.boite(m, 0, 0, 0, l, h, .3, .025, COUL.boisClair, { mat: 10, p1: g }); D.boite(m, 0, h, 0, l+.04, .04, .34, .015, COUL.bois); }
function canape(M, x, z, ry, l, hex) { const m = RY(TR(M, x, 0, z), ry); D.boite(m, 0, .06, 0, l, .3, .72, .08, nuance(hex, .8), { fin: 1 }); D.boite(m, 0, .22, -.34, l, .52, .22, .1, hex, { fin: 1 }); for (const s of [-1, 1]) { D.boite(m, s*(l/2-.08), .1, .02, .2, .46, .76, .09, hex, { fin: 1 }); D.boite(m, s*(l/4-.05), .32, .06, l/2-.18, .14, .56, .06, nuance(hex, 1.12), { fin: 1 }); } }
function cadre(M, x, y, z, l, h, g) { D.boite(M, x, y, z, l, h, .035, .012, 0x33404f); D.boite(M, x, y+.04, z+.012, l-.08, h-.08, .03, .006, [0x274a72, 0x7a3f4a, 0x2f6a62, 0x8a6a34][g%4]); D.boule(M, x+(g%2?.1:-.1)*l*2, y+h*.55, z+.012, h*.17, [0xe0b34d, 0xd9e6f2, 0xe2853a, 0x9fd0e6][(g+1)%4]); }

function murs(s) {
  const M = repere(s), l = s.l, p = PROF, A = LOOK[s.id] ? LOOK[s.id].haut : { bureau: 0xd9b45a, cafe: 0xe0954a, archives: 0x5b8cc0, eteint: 0x3a4a60 }[s.genre];
  s.accent = A; const px = s.porte = s.amen ? s.amen.porte(s) : s.genre === 'bureau' ? 1.9 : s.genre === 'cafe' ? l*.5 : s.genre === 'archives' ? l*.62 : l*.35, dl = .66, ep = MUR;
  const eteint = s.genre === 'eteint', cm = eteint ? 0x8b97a6 : s.amb ? s.amb.mur : COUL.mur;
  const mur = (x0, z0, x1, z1, h, o = {}) => { const lx = Math.max(ep, x1-x0), lz = Math.max(ep, z1-z0), cx = (x0+x1)/2, cz = (z0+z1)/2; D.boite(M, cx, 0, cz, lx, h, lz, .015, o.c || cm); D.boite(M, cx, h, cz, lx+.05, .07, lz+.05, .025, COUL.coupe); if (!o.sans) obstacle(s.x+cx-lx/2, s.z+cz-lz/2, s.x+cx+lx/2, s.z+cz+lz/2); };
  if (s.haut) { // solid back wall, with a large porthole on space
    const H = 2.35; const vit = s.vitre = s.genre === 'bureau' ? null : s.amen ? s.amen.vitre(l, Math.min(4, s.nArm)) : [1, 3, 1, 2], g = s.genre === 'bureau' ? salle('#quartiers').x-s.x : l; const [a, b, y0, y1] = vit || [g, g, 0, H];   // g: where the tall wall stops; beyond it, the low wall of the user's quarters (mursFond)
    const bout = (x0, x1, yb, yh) => { D.boite(M, (x0+x1)/2, yb, 0, x1-x0, yh-yb, ep, .012, cm); };
    bout(0, a, 0, H); if (vit) { bout(b, l, 0, H); bout(a, b, 0, y0); bout(a, b, y1, H); } D.boite(M, g/2, H, 0, g+.05, .09, ep+.06, .025, COUL.coupe); obstacle(s.x, -.1, s.x+g, .1);
    if (vit) { const f = (x, y, w, h) => D.boite(M, x, y, .02, w, h, ep+.10, .03, 0x5c6c80); f((a+b)/2, y0-.05, b-a+.14, .08); f((a+b)/2, y1-.03, b-a+.14, .08); f(a-.03, y0-.05, .08, y1-y0+.1); f(b+.03, y0-.05, .08, y1-y0+.1); if (b-a <= 2.6) f((a+b)/2, y0, .05, y1-y0);
    for (let k = 1; k < Math.round((b-a)/1.1); k++) if (b-a > 2.6) f(mel(a, b, k/Math.round((b-a)/1.1)), y0, .05, y1-y0);
    vitres.boite(M, (a+b)/2, y0, 0, b-a, y1-y0, .02, .005, 0x9fd0ff, { e: .10, p1: 1 }); }
    D.boite(M, g/2, 0, .095, g-.1, .62, .03, .01, nuance(A, .92)); D.boite(M, g/2, .62, .10, g-.1, .04, .04, .01, COUL.blanc);
    // low sill on the corridor side
    for (const [x0, x1] of [[0, px-dl], [px+dl, l]]) mur(x0, p-ep/2, x1, p-ep/2, .36);
  } else { // corridor wall: solid bottom + glass
    for (const [x0, x1] of [[0, px-dl], [px+dl, l]]) { mur(x0, ep/2, x1, ep/2, .82); const c = (x0+x1)/2, w = x1-x0; vitres.boite(M, c, .89, ep/2, w-.08, .92, .025, .006, 0xa9d4ff, { e: .085, p1: 1 }); D.boite(M, c, 1.80, ep/2, w, .05, .07, .015, 0x5c6c80); const n = Math.max(1, Math.round(w/1.5)); for (let i = 1; i < n; i++) D.boite(M, x0+w*i/n, .86, ep/2, .04, .96, .05, .01, 0x5c6c80); D.boite(M, c, .10, ep+.02, w-.06, .5, .03, .01, nuance(A, .92)); }
    D.boite(M, l/2, 0, p-ep/2, l, .36, ep, .015, cm); D.boite(M, l/2, .36, p-ep/2, l+.05, .07, ep+.05, .025, COUL.coupe); obstacle(s.x, s.z+p-ep, s.x+l, s.z+p);
  }
  if (s.amb) for (const [a, b, h] of s.haut ? [[.09, 1.13, 2.33], [1.13, 2.08, 1.33], [2.08, PROF-.18, .49]] : [[.18, 1.48, .84], [1.48, PROF-.18, .49]]) { D.boite(M, .092, 0, (a+b)/2, .03, h, b-a, .008, cm); D.boite(M, .100, 0, (a+b)/2, .03, Math.min(h-.1, .62), b-a, .008, nuance(A, .92)); }   // the visible partition also takes the wall colour
  // door frame + two sliding leaves
  const zp = s.haut ? p-ep/2 : ep/2; for (const k of [-1, 1]) D.boite(M, px+k*(dl+.05), 0, zp, .13, 2.0, .24, .03, 0x5c6c80); D.boite(M, px, 1.92, zp, dl*2+.23, .16, .26, .04, 0x5c6c80);
  const po = { x: s.x+px, z: s.z+zp, dl, o: 0, hs: 1.90, salle: s }; portes.push(po); s.p2 = po;
  voyants.push({ m: TR(M, px, 2.0, zp+.135), l: .62, h: .045, p: .02, salle: s, genre: 'porte' }); voyants.push({ m: TR(M, px, 2.085, zp), l: .62, h: .02, p: .10, salle: s, genre: 'porte' });
  const zl = s.haut ? p-ep/2 : p-ep/2; if (s.haut) for (const [x0, x1] of [[.1, px-dl-.15], [px+dl+.15, l-.1]]) voyants.push({ m: TR(M, (x0+x1)/2, .44, zl), l: x1-x0, h: .025, p: .07, salle: s, genre: 'bord' }); else voyants.push({ m: TR(M, l/2, .44, zl), l: l-.2, h: .025, p: .07, salle: s, genre: 'bord' });
}
function cloisons() { // walls between neighbouring rooms: high at the back, low at the front
  for (const s of PLAN.salles) if (!s.pont) for (const x of s.x < .01 || !s.haut && Math.abs(s.x-PLAN.pont.xq) < .01 ? [0, s.l] : [s.l]) {
    const M = repere(s), P = s.haut ? [[.08, 1.15, 2.35], [1.15, 2.1, 1.35], [2.1, PROF, .5]] : [[.16, 1.5, .86], [1.5, PROF, .5]];
    P.forEach(([a, b, h], i) => { D.boite(M, x, 0, (a+b)/2, MUR, h, b-a, .015, COUL.mur); D.boite(M, x, h, (a+b)/2, MUR+.05, .07, b-a+.05, .025, COUL.coupe); });
    obstacle(s.x+x-MUR/2, s.z, s.x+x+MUR/2, s.z+PROF);
  }
}
const sol = (s, hex, mat, o = {}) => D.boite(repere(s), s.l/2, -.1, s.p/2, s.l, .1, s.p, .005, hex, { mat, ...o });
// The lower deck: low walls (you must see inside, with nothing hidden behind), two side doors on the landing; at the far end of the
// crew quarters, the door of the sleep pods, the only way in.
function mursPont() {
  const { x0, x1, z0, z1, xp, xe, xq } = PLAN.pont, H = PONT.mur, dl = PONT.dl, F = z0+1.35, C = z0+2.9, eq = salle('#equipage'), so = salle('#eteintes'), ma = salle('#machines'), za = z0+PONT.allee; eq.accent = 0x4f9c93; ma.accent = 0xe0954a; if (so) so.accent = 0x3a4a60;
  const mur = (ax, az, bx, bz, h, c) => { const lx = Math.max(MUR, bx-ax), lz = Math.max(MUR, bz-az), cx = (ax+bx)/2, cz = (az+bz)/2; D.boite(ID, cx, 0, cz, lx, h, lz, .015, c); D.boite(ID, cx, h, cz, lx+.05, .07, lz+.05, .025, COUL.coupe); obstacle(cx-lx/2, cz-lz/2, cx+lx/2, cz+lz/2); }, ce = 0x8fa6a4, cs = 0x8b97a6, cm = 0x8a97a7;
  for (const [s, c] of [[eq, ce], [so, cs], [ma, cm]]) if (s) { s.hMur = H; mur(s.x, z0, s.x+s.l, z0, H, c); mur(s.x, z1-MUR/2, s.x+s.l, z1-MUR/2, .36, c); D.boite(ID, s.cx, 0, z0+.095, s.l-.1, s === ma ? .34 : .62, .03, .01, nuance(s.accent, .8)); voyants.push({ m: TR(ID, s.cx, .44, z1-MUR/2), l: s.l-.2, h: .025, p: .07, salle: s, genre: 'bord' }); }
  for (const x of [x0, x1]) for (const [a, b, h] of [[z0, F, H], [F, C, .9], [C, z1, .46]]) mur(x, a, x, b, h, x === x0 ? so ? cs : ce : cm); mur(xp, z1-MUR/2, xq, z1-MUR/2, .36, COUL.mur);
  // one door per room, in a side wall; k: which way you go when you enter
  for (const [s, x, k, zd] of [[eq, xp, -1, za], [so, xe, -1, za], [ma, xq, 1, z0+PONT.porte]]) { if (!s) continue; for (const [a, b, h] of [[z0, Math.min(F, zd-dl), H], [F, zd-dl, .9], [zd+dl, z1, .46]]) if (b > a) mur(x, a, x, b, h, COUL.mur); for (const q of [-1, 1]) D.boite(ID, x, 0, zd+q*(dl+.05), .24, 1.9, .13, .03, 0x5c6c80); D.boite(ID, x, 1.82, zd, .26, .16, dl*2+.23, .04, 0x5c6c80);
    const po = { x, z: zd, dl, o: 0, hs: 1.80, salle: s, cote: true }; portes.push(po); s.p2 = po; s.porte = x-s.x; voyants.push({ m: TR(ID, x+.135, 1.90, zd), l: .02, h: .045, p: dl, salle: s, genre: 'porte' }); voyants.push({ m: TR(ID, x, 1.985, zd), l: .10, h: .02, p: dl, salle: s, genre: 'porte' });
    s.passage = { x: x+k*.62, z: zd, r: k*Math.PI/2 }; s.entree = { x: x-k*.62, z: zd, r: k*Math.PI/2 }; }
}
// The user's quarters, behind their desk: a low wall in between (you must see inside), the door on the right, and a large porthole at the back
function mursFond() {
  const s = salle('#quartiers'), b = salle('#bureau'), M = repere(s), l = s.l, p = s.p, H = s.hMur = FOND.mur, c = 0x8f96b4, xd = l-FOND.porte, dl = PONT.dl, A = s.accent = 0x7f8fd6;
  const mur = (ax, az, bx, bz, h) => { const lx = Math.max(MUR, bx-ax), lz = Math.max(MUR, bz-az), cx = (ax+bx)/2, cz = (az+bz)/2; D.boite(M, cx, 0, cz, lx, h, lz, .015, c); D.boite(M, cx, h, cz, lx+.05, .07, lz+.05, .025, COUL.coupe); obstacle(s.x+cx-lx/2, s.z+cz-lz/2, s.x+cx+lx/2, s.z+cz+lz/2); };
  { const [x0, x1, y0, y1] = [1.15, 3.45, 1.02, 2.06]; for (const [u, v, bas, haut] of [[0, x0, 0, H], [x1, l, 0, H], [x0, x1, 0, y0], [x0, x1, y1, H]]) D.boite(M, (u+v)/2, bas, 0, v-u, haut-bas, MUR, .012, c); D.boite(M, l/2, H, 0, l+.2, .09, MUR+.06, .025, COUL.coupe); obstacle(s.x, s.z-.08, s.x+l, s.z+.08);
    for (const [x, y, w, h] of [[(x0+x1)/2, y0-.05, x1-x0+.14, .08], [(x0+x1)/2, y1-.03, x1-x0+.14, .08], [x0-.03, y0-.05, .08, y1-y0+.1], [x1+.03, y0-.05, .08, y1-y0+.1], [(x0+x1)/2, y0, .05, y1-y0]]) D.boite(M, x, y, .02, w, h, MUR+.10, .03, 0x5c6c80); vitres.boite(M, (x0+x1)/2, y0, 0, x1-x0, y1-y0, .02, .005, 0x9fd0ff, { e: .10, p1: 1 }); }
  D.boite(M, l/2, 0, .095, l-.1, .62, .03, .01, nuance(A, .8)); D.boite(M, l/2, .62, .10, l-.1, .04, .04, .01, COUL.blanc);
  for (const x of [0, l]) for (const [a, q, h] of [[0, 1.1, H], [1.1, 2.0, 1.35], [2.0, p, .5]]) mur(x, a, x, q, h);
  for (const [a, q] of [[0, xd-dl], [xd+dl, l]]) if (q-a > .02) { mur(a, p, q, p, .5); D.boite(M, (a+q)/2, .02, p+.095, q-a-.04, .44, .03, .01, nuance(b.accent, .92)); }
  for (const k of [-1, 1]) D.boite(M, xd+k*(dl+.05), 0, p, .13, 2.0, .24, .03, 0x5c6c80); D.boite(M, xd, 1.92, p, dl*2+.23, .16, .26, .04, 0x5c6c80);
  const po = { x: s.x+xd, z: s.z+p, dl, o: 0, hs: 1.90, salle: s }; portes.push(po); s.p2 = po; s.porte = xd; voyants.push({ m: TR(M, xd, 2.0, p+.135), l: .62, h: .045, p: .02, salle: s, genre: 'porte' }); voyants.push({ m: TR(M, xd, 2.085, p), l: .62, h: .02, p: .10, salle: s, genre: 'porte' });
  s.passage = { x: po.x, z: po.z-.62, r: Math.PI }; s.entree = b.entree = { x: po.x, z: .75, r: Math.PI };
}
// Furnished here as simply as possible: machines.js and moments.js do the rest
function salleMachines(s) { const M = repere(s); sol(s, 0x5f6b7a, 7); D.cyl(M, 6, 0, s.p/2+.1, 1.55, .012, .004, 0xe5b53a, { mat: 12 }); D.cyl(M, 6, .012, s.p/2+.1, 1.32, .006, .002, 0x4a5563); }
function salleQuartiers(s) { const M = repere(s); sol(s, 0x8a5f3f, 1); D.boite(M, s.l*.5, 0, s.p*.56, 2.5, .025, 2.0, .012, 0x3a4a78, { mat: 13 }); }
function salleEquipage(s) { sol(s, 0x77655a, 1); EQUIPAGE.meuble(s); }   // equipage.js

function salleBureau(s) {
  const M = repere(s), l = s.l; sol(s, 0x8a5f3f, 1); D.boite(M, l*.52, 0, 2.85, l*.78, .025, 3.0, .012, 0x2c4468, { mat: 13 });
  const x = l-1.95, z = 2.55; // large lengthwise desk, the user on the right, visitors on the left
  D.boite(M, x, .72, z, 1.02, .09, 2.5, .04, COUL.boisFonce); D.boite(M, x-.34, 0, z, .08, .72, 2.2, .02, nuance(COUL.boisFonce, .85)); D.boite(M, x-.385, .1, z, .02, .5, 2.0, .005, 0xd9b45a); D.boite(M, x-.39, .13, z, .02, .44, 1.92, .005, nuance(COUL.boisFonce, .95)); for (const k of [-1, 1]) D.boite(M, x+.1, 0, z+k*1.0, .72, .72, .4, .03, nuance(COUL.boisFonce, .9));
  for (const [k, r] of [[-.62, .24], [0, 0], [.62, -.24]]) ecran3(M, x-.2+Math.abs(k)*.12, .98, z+k, .62, .42, Math.PI/2+r, s, { poste: 'moi', logo: 0xd9b45a, type: k === 0 ? 2 : 0 }); D.boite(M, x+.24, .81, z, .18, .025, .56, .01, 0x2a3442); lampe(M, x+.1, .81, z-1.08, 0xd9b45a); livres(M, x+.1, .81, z+1.05, 3, 12); tasse(M, x+.3, .81, z+.55, 0xd9b45a);
  chaise(M, x+.95, z, -Math.PI/2, 0x2f3a4a); obstacle(s.x+x-.5, z-1.25, s.x+x+.52, z+1.25); obstacle(s.x+x+.75, z-.25, s.x+x+1.2, z+.25, .1);
  s.siege = { x: s.x+x+.88, z, r: -Math.PI/2, ax: s.x+x+1.0, az: z-.75 }; 
  // waiting corner: floor marks, bench, plant
  s.attente = []; for (let k = 0; k < 12; k++) { const r = Math.floor(k/4), c = k%4; s.attente.push({ x: s.x+l-3.22-c*.92-(r%2)*.4, z: 2.35+r*.95-(c%2)*.15+(c > 1 ? .1 : 0), r: 1.0 }); }
  s.attente.slice(0, 4).forEach(a => { D.cyl(TR(ID, a.x, 0, a.z), 0, .022, 0, .27, .012, .003, 0xd9b45a); D.cyl(TR(ID, a.x, 0, a.z), 0, .03, 0, .22, .008, .002, 0x2c4468); });
  canape(M, 1.55, .58, 0, 1.75, 0x3f6d9a); obstacle(s.x+.6, .1, s.x+2.5, .95); plante(M, .42, 1.55, 1.25, 1); obstacle(s.x+.2, 1.35, s.x+.65, 1.8); plante(M, l-.42, PROF-.5, 1.2, 2); obstacle(s.x+l-.65, PROF-.75, s.x+l-.2, PROF-.2);
  cadre(M, 1.0, 1.25, .1, .62, .5, 0); cadre(M, 1.85, 1.35, .1, .5, .42, 1);
  // model spaceship on a console
  const cx = l*.54; D.boite(M, cx, 0, .42, 1.7, .62, .42, .03, COUL.boisFonce); const v = TR(M, cx, .82, .42); D.cyl(M, cx, .62, .42, .1, .03, .01, 0xd9b45a); D.membre(M, [cx,.64,.42], [cx,.78,.42], .015, 0xd9b45a); D.boite(v, 0, 0, 0, .82, .13, .16, .05, 0xdfe6ec, { fin: 1 }); D.boite(v, -.24, -.02, 0, .26, .08, .5, .03, 0x8fa0b2); D.boite(v, .1, .11, 0, .22, .08, .1, .03, 0x5b8cc0); for (const k of [-1, 1]) D.cyl(v, -.45, .03, k*.16, .045, .16, .01, 0x55677d, { rz: Math.PI/2 }); obstacle(s.x+cx-.85, .1, s.x+cx+.85, .65);
  const m = RY(TR(M, .32, 0, 3.6), Math.PI/2); D.boite(m, 0, 0, 0, 1.4, .8, .36, .03, COUL.boisFonce); D.boite(m, 0, .8, 0, .7, .03, .3, .01, 0xd9b45a); for (let k = 0; k < 3; k++) { D.cyl(m, -.2+k*.2, .83, 0, .05, .12+.05*(k===1), .01, 0xd9b45a, { tp: -.4 }); } obstacle(s.x+.1, 2.9, s.x+.52, 4.3);
}
function salleCafe(s) {
  const M = repere(s), l = s.l; sol(s, 0xcf9f6b, 1); const pl = 0xf1ece2;
  // counter along the back wall on the left
  const cl = l*.5-1.6; D.boite(M, .2+cl/2, 0, .5, cl, .86, .6, .03, 0x3f6f73); D.boite(M, .2+cl/2, .86, .5, cl+.06, .07, .68, .025, pl); for (let k = 0; k < 3; k++) D.boite(M, .2+cl*(k+.5)/3, .1, .81, cl/3-.08, .68, .02, .008, 0x4b8287);
  D.boite(M, .75, .93, .45, .62, .56, .46, .05, 0xb8483e, { fin: 1 }); D.boite(M, .75, 1.0, .69, .42, .24, .03, .01, COUL.noir); D.boite(M, .75, 1.3, .69, .4, .08, .02, .008, 0xffe0a0, { e: .9 }); D.cyl(M, .75, .94, .72, .05, .09, .01, 0xffffff); s.machine = pt(M, .75, 1.2, .72); for (let k = 0; k < 5; k++) tasse(M, 1.3+k*.15, .93, .38+(k%2)*.12, [0xe5b53a, 0xd9574e, 0xeef1f4, 0x4b8be0, 0x67b05a][k]); D.cyl(M, cl-.15, .93, .45, .2, .05, .02, 0xeef1f4, { tp: -.3 }); [[0,0xd9574e],[.12,0xe2853a],[-.1,0xe5b53a],[.02,0x67b05a]].forEach(([d, c], k) => D.boule(M, cl-.15+d, 1.02+(k>2?.08:0), .45+(k%2)*.1-.04, .075, c)); obstacle(s.x+.1, s.z+.1, s.x+.25+cl, s.z+.86);
  s.comptoir = { x: s.x+.85, z: s.z+1.2, r: Math.PI };
  // vending machine
  const dx = l-.62; D.boite(M, dx, 0, .5, .8, 1.62, .62, .06, 0x34557d); D.boite(M, dx-.08, .5, .815, .5, .95, .02, .01, 0x9fd8ff, { e: .55 }); const r = alea(5); for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) D.cyl(M, dx-.25+k*.115, .55+j*.23, .835, .035, .13, .01, TEINTES[Math.floor(r()*8)], { e: .25 }); D.boite(M, dx-.08, .2, .815, .46, .16, .02, .01, COUL.noir); obstacle(s.x+dx-.4, s.z+.1, s.x+dx+.4, s.z+.86); plante(M, l-1.4, .5, 1.05, 0); obstacle(s.x+l-1.65, s.z+.3, s.x+l-1.15, s.z+.75);
  s.places = []; const tables = [[l*.25, 2.72, [0, 1.257, 2.513, -2.513, -1.257]], [l*.475, 3.95, [Math.PI/2, -Math.PI/2, Math.PI]]]; tables.forEach(([x, z, sieges], k) => { D.cyl(M, x, 0, z, 1.15, .025, .01, [0xb5533c, 0xd3a13c][k]); D.cyl(M, x, .026, z, 1.02, .006, .002, [0xc7684c, 0xe0b356][k]); D.cyl(M, x, 0, z, .3, .04, .015, 0x3d4a5b); D.cyl(M, x, .03, z, .05, .7, .01, 0x8fa0b2); D.cyl(M, x, .70, z, .52, .055, .02, pl); obstacle(s.x+x-.48, s.z+z-.48, s.x+x+.48, s.z+z+.48);
    if (!k) { D.cyl(M, x, .755, z, .07, .12, .02, 0x4b8287); D.boule(M, x, .95, z, .1, COUL.vert3); D.boule(M, x+.05, 1.0, z+.03, .05, 0xe2853a); }   // on the other one, a chessboard (ambiances.js)
    for (const a of sieges) { const u = x+Math.sin(a)*.92, v = z+Math.cos(a)*.92; tabouret(M, u, v, [0xe5b53a, 0xd9574e][k]); s.places.push({ x: s.x+u, z: s.z+v, r: Math.atan2(x-u, z-v), t: k, a, ax: s.x+x+Math.sin(a)*1.32, az: s.z+z+Math.cos(a)*1.32, face: Math.cos(a) < .01 }); } });
  // two sofas: the left one is only used when everything else is taken, people nap there; on the right, they watch the table football (ambiances.js). Twelve seats in all
  for (const [x, z, q, L, t] of [[.62, 4.3, 1, 1.7, 9], [l-.62, 4.4, -1, 1.5, 8]]) { canape(M, x, z, q*Math.PI/2, L, 0xd98a4a); obstacle(s.x+x-.38, s.z+z-L/2-.05, s.x+x+.38, s.z+z+L/2); for (const k of [-.36, .36]) s.places.push({ x: s.x+x+q*.10, z: s.z+z+k, r: q*Math.PI/2, ax: s.x+x+q*.68, az: s.z+z+k, t, face: true }); }
  s.places.sort((a, b) => ((a.t === 9)-(b.t === 9))*9 + (b.face-a.face)*4 + (a.t-b.t)*.1); plante(M, l-.42, 1.32, .95, 1); obstacle(s.x+l-.6, s.z+1.12, s.x+l-.2, s.z+1.52); plante(M, .42, 1.5, .8, 2); obstacle(s.x+.25, s.z+1.3, s.x+.6, s.z+1.7);
}
function salleArchives(s) {
  const M = repere(s), l = s.l; sol(s, 0x7e8fa3, 6); s.caisses = [];
  // crate shelves: against the corridor wall and along the left wall
  const etagere = (m, n, et, h) => { const w = n*.56; for (let i = 0; i <= 1; i++) for (const z of [-.22, .22]) D.boite(m, (i-.5)*w, 0, z, .05, et*h+.12, .05, .01, 0x4a5a6d); for (let e = 0; e < et; e++) { D.boite(m, 0, .12+e*h, 0, w+.08, .04, .52, .012, 0x73849a); for (let k = 0; k < n; k++) s.caisses.push(TR(m, (k+.5-n/2)*.56, .16+e*h, 0)); } };
  const n1 = Math.max(2, Math.floor((s.porte-.95)/.56)); etagere(TR(M, .28+n1*.28, 0, .46), n1, 2, .5); obstacle(s.x+.1, s.z+.1, s.x+.36+n1*.56, s.z+.78); const m2 = RY(TR(M, .44, 0, 3.15), Math.PI/2); etagere(m2, 5, 2, .5); obstacle(s.x+.1, s.z+1.65, s.x+.76, s.z+4.65);
  // drop-off counter and trolley
  const cx = l-1.35, cz = 3.4; D.boite(M, cx, 0, cz, 1.7, .74, .72, .04, 0x3d5878); D.boite(M, cx, .74, cz, 1.8, .06, .82, .025, COUL.blanc); D.boite(M, cx+.45, .80, cz, .56, .03, .5, .01, 0x2a3442); ecran3(M, cx-.5, .98, cz+.12, .5, .34, Math.PI, s, { poste: 'arch', type: 1, logo: 0x5b8cc0 }); obstacle(s.x+cx-.9, s.z+cz-.41, s.x+cx+.9, s.z+cz+.41); s.depot = { x: s.x+cx+.45, z: s.z+cz-.82, r: 0, px: s.x+cx+.45, py: .83, pz: s.z+cz };
  D.boite(M, l-.75, .12, 4.75, .9, .06, .56, .02, 0xe0954a); for (const a of [-1, 1]) for (const b of [-1, 1]) D.cyl(M, l-.75+a*.35, 0, 4.75+b*.2, .07, .05, .01, COUL.noir, { rx: Math.PI/2 }); D.boite(M, l-1.18, .18, 4.75, .04, .7, .5, .015, 0x8fa0b2); obstacle(s.x+l-1.25, s.z+4.4, s.x+l-.25, s.z+5.1); caisseEn(D, TR(M, l-.62, .18, 4.75), 0x5b8cc0, 1);
  plante(M, l-.42, .6, .95, 0); obstacle(s.x+l-.65, s.z+.4, s.x+l-.2, s.z+.85); { const h = alea(23); for (let i = s.caisses.length-1; i > 0; i--) { const j = Math.floor(h()*(i+1)); [s.caisses[i], s.caisses[j]] = [s.caisses[j], s.caisses[i]]; } } s.rond = [{ x: s.x+1.35, z: s.z+2.2, r: -Math.PI/2 }, { x: s.x+1.35, z: s.z+3.9, r: -Math.PI/2 }, { x: s.x+1.2, z: s.z+1.25, r: Math.PI }, { x: s.x+cx-.5, z: s.z+cz-.85, r: 0 }];
}
function caisseEn(d, m, hex, k = 1) { d.boite(m, 0, 0, 0, .44*k, .34*k, .38*k, .03, hex); d.boite(m, 0, .34*k, 0, .46*k, .05*k, .40*k, .02, nuance(hex, .72)); d.boite(m, 0, .11*k, .19*k, .2*k, .12*k, .02, .006, 0xf3f0e6); for (const a of [-1, 1]) d.boite(m, a*.17*k, 0, 0, .035*k, .345*k, .395*k, .01, nuance(hex, .6)); }
function salleEteinte(s) { // sleep pods: one per sleeping session, two rows at the back and one in front; between them, the aisle to the door (the third row fills up from the far end)
  const M = repere(s), l = s.l; sol(s, 0x55647a, 6); const n = PLAN.nEteintes, pas = (l-.2)/5, k = pas-.12; s.capsules = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i/5), x = r === 2 ? .1+pas*(i%5+.5) : l-.1-pas*(i%5+.5), z = [.72, 3.98, 1.78][r]; D.boite(M, x, 0, z, k, .30, 1.0, .06, 0x6d7d92); D.boite(M, x, .28, z, k*.84, .06, .86, .03, 0xc9d3de); D.boite(M, x, .33, z+.06, k*.6, .10, .58, .05, 0x54719a, { fin: 1 }); D.boite(M, x, .33, z-.30, k*.46, .09, .2, .04, 0xe8edf2, { fin: 1 }); D.boule(M, x, .44, z-.28, .105, [0xf1c7a2, 0xd99f74, 0x9c6644, 0xe5b48a][i%4]); D.boule(M, x, .46, z-.32, .11, [0x2b1d18, 0x5a3722, 0xc98f45, 0x15161b][(i*7)%4]);
    vitres.boite(M, x, .33, z, k*.9, .34, .92, .15, 0x8fc4ff, { e: .16, fin: 1 }); s.capsules.push(pt(M, x+k*.36, .36, z+.46)); obstacle(s.x+x-k/2, s.z+z-.5, s.x+x+k/2, s.z+z+.5); }
}
function couloir() {
  const z0 = PROF, z1 = PROF+COULOIR, zc = PLAN.zc, L = PLAN.L; D.boite(ID, (SAS+L)/2, -.1, zc, L-SAS, .1, COULOIR, .005, 0x77879a, { mat: 7 });
  for (const k of [-1, 1]) D.boite(ID, L/2, 0, zc+k*(COULOIR/2-.34), L-.3, .008, .05, .002, 0x4fb6e8, { e: .85 }); for (let x = 1.5; x < L-1; x += 3) D.boite(ID, x, 0, zc, .5, .006, .05, .002, 0xd9e4ee, { e: .15 });
  // airlock on the left
  D.boite(ID, SAS/2, 0, zc, -SAS-.2, .012, COULOIR-.5, .004, 0x5a6878, { mat: 7 }); for (const x of [SAS+.25, -.18]) D.boite(ID, x, .004, zc, .26, .014, COULOIR-.3, .004, 0xe5b53a, { mat: 12 });
  D.boite(ID, SAS/2, 0, z0+.04, -SAS, 1.9, .2, .03, COUL.mur); D.boite(ID, SAS/2, 1.9, z0+.04, -SAS+.05, .08, .26, .025, COUL.coupe); D.boite(ID, SAS/2, .25, z0+.15, -SAS-.6, .5, .04, .015, 0xe0954a); D.boite(ID, SAS/2, 0, z1-.04, -SAS, .4, .2, .03, COUL.mur); D.boite(ID, SAS/2, .4, z1-.04, -SAS+.05, .07, .26, .025, COUL.coupe); obstacle(SAS-1.5, z0-.6, 0, z0+.12); obstacle(SAS-1.5, z1-.12, 0, z1+.6);
  for (const k of [-1, 1]) { D.boite(ID, SAS, 0, zc+k*1.12, .34, 2.15, .62, .05, 0x5c6c80); D.boite(ID, SAS+.18, .2, zc+k*1.12, .03, 1.6, .2, .01, 0xe5b53a, { mat: 12 }); } D.boite(ID, SAS, 1.95, zc, .40, .36, 2.86, .08, 0x5c6c80); obstacle(SAS-.2, z0, SAS+.2, zc-.72); obstacle(SAS-.2, zc+.72, SAS+.2, z1);
  portes.push({ x: SAS, z: zc, dl: .80, o: 0, hs: 1.92, sas: true }); voyants.push({ m: TR(ID, SAS+.21, 2.13, zc), l: .03, h: .08, p: 1.1, genre: 'sas' });
  [[SAS+.72, 0xe0954a], [SAS+1.42, 0x5b8cc0]].forEach(([x, c]) => { const z = z0+.32, b = 0xe8ecf0, F = { fin: 1 }; D.boite(ID, x, .5, z0+.17, .5, 1.25, .06, .02, 0x4a5a6d); D.boite(ID, x, .80, z-.06, .36, .46, .16, .05, 0x9fb0c2, F); D.boite(ID, x, .78, z, .36, .48, .24, .09, b, F); D.boite(ID, x, 1.02, z+.10, .2, .13, .08, .02, c, F); D.boite(ID, x, .76, z, .38, .06, .26, .03, c, F);
    for (const k of [-1, 1]) { D.membre(ID, [x+k*.21, 1.16, z], [x+k*.29, .86, z+.03], .075, b); D.membre(ID, [x+k*.29, .86, z+.03], [x+k*.27, .64, z+.08], .065, b); D.boule(ID, x+k*.27, .58, z+.09, .07, c); D.membre(ID, [x+k*.10, .74, z], [x+k*.11, .30, z+.01], .09, b); D.boite(ID, x+k*.11, .12, z+.05, .17, .14, .28, .05, 0x3d4a5b, F); }
    D.cyl(ID, x, 1.24, z, .15, .06, .02, c); D.boule(ID, x, 1.46, z, .20, b); D.s.met(TR(ID, x, 1.45, z+.10), .155, .115, .125, .10, 0x9a6a1e); D.s.met(TR(ID, x-.05, 1.50, z+.215), .045, .018, .012, .01, 0xffe6a8, .8); });
  // end of the corridor on the right: low bay window
  D.boite(ID, L, 0, zc, MUR, .42, COULOIR, .015, COUL.mur); D.boite(ID, L, .42, zc, MUR+.05, .07, COULOIR, .025, COUL.coupe); obstacle(L-.1, z0, L+.1, z1); plante(ID, L-.5, zc+.8, 1.25, 1); plante(ID, L-.5, zc-.8, 1.1, 0); obstacle(L-.75, zc+.5, L, zc+1.1); obstacle(L-.75, zc-1.1, L, zc-.5);
  // the passage, in the bottom row, then the footbridge and the lower deck landing
  const { xp, xq, z0: zp, z1: zf } = PLAN.pont, xm = (xp+xq)/2, lm = xq-xp, D1 = PLAN.D; D.boite(ID, xm, -.1, (z1+zf)/2, lm, .1, zf-z1, .005, 0x77879a, { mat: 7 }); for (const k of [-1, 1]) { D.boite(ID, xm+k*(lm/2-.24), 0, (z1+zf)/2, .05, .008, zf-z1-.5, .002, 0x4fb6e8, { e: .85 }); D.boite(ID, xm+k*(lm/2-.02), 0, z1+.09, .17, 1.95, .24, .03, 0x5c6c80); }
  D.boite(ID, xm, 1.90, z1+.09, lm+.14, .16, .26, .04, 0x5c6c80); voyants.push({ m: TR(ID, xm, 1.98, z1+.225), l: .8, h: .045, p: .02, genre: 'porte' }); voyants.push({ m: TR(ID, xm, 2.065, z1+.09), l: .8, h: .02, p: .10, genre: 'porte' });
  for (const k of [-1, 1]) { const x = xm+k*(lm/2-.03); D.boite(ID, x, .40, (D1+zp)/2, .07, .05, zp-D1, .015, 0x8fa0b2); for (const z of [D1+.05, (D1+zp)/2, zp-.05]) D.boite(ID, x, 0, z, .06, .42, .06, .012, 0x5c6c80); vitres.boite(ID, x, .05, (D1+zp)/2, .02, .34, zp-D1-.1, .005, 0xa9d4ff, { e: .10 }); obstacle(x-.05, D1-.1, x+.05, zp+.1, .2); }
  D.boite(ID, xm, -.38, (D1+zp)/2, lm+.24, .27, zp-D1+.6, .05, COUL.coque, { mat: 9 }); for (const k of [-1, 1]) D.boite(ID, xm+k*(lm/2+.13), -.26, (D1+zp)/2, .03, .05, zp-D1, .01, 0x4fb6e8, { e: .7 });
  // plants and benches against the walls, away from the doors
  const pr = PLAN.salles.filter(s => !s.pont).map(s => ({ x: s.x+s.porte, h: s.haut })); let k = 0; for (const s of PLAN.salles) { if (s.haut || s.pont) continue; const x = s.x+s.l-.02; if (x > L-2 || x > xp-1 && x < xq+1 || pr.some(p => !p.h && Math.abs(p.x-x) < 1.5)) continue; if (k++ % 2) { D.boite(ID, x, .26, z1-.28, 1.3, .08, .34, .03, COUL.boisClair); for (const a of [-.5, .5]) D.boite(ID, x+a, 0, z1-.28, .06, .27, .28, .02, 0x3d4a5b); obstacle(x-.65, z1-.45, x+.65, z1, .1); } else { plante(ID, x, z1-.3, .82, k%3); obstacle(x-.2, z1-.5, x+.2, z1, .1); } }
}
function coque() {
  const L = PLAN.L, P = PLAN.D, x0 = SAS, r = alea(9), B = (x, y, z, l, h, p, c, o) => D.boite(ID, x, y, z, l, h, p, o && o.r || .06, c, o);
  B(L/2, -.62, P/2, L+.9, .52, P+.9, COUL.coque, { mat: 9, r: .1 }); B(L/2, -1.1, P/2, L+.3, .5, P+.3, COUL.coque3, { mat: 9 }); B(L/2, -1.72, P/2, L-1.6, .64, P-2.2, COUL.coque2, { mat: 9, r: .1 }); B(L/2, -.16, P/2, L+.5, .12, P+.5, 0x8b9bad, { r: .04 });
  B(SAS/2-.2, -.62, PLAN.zc, -SAS+1, .52, COULOIR+.5, COUL.coque, { mat: 9, r: .1 }); B(SAS/2-.2, -1.05, PLAN.zc, -SAS+.6, .45, COULOIR-.4, COUL.coque3, { mat: 9 });
  // light trim and portholes of the lower deck
  for (let x = .8; x < L-.4; x += 1.62) { B(x, -.98, P+.17, .62, .15, .05, 0xffd9a0, { e: r() < .72 ? .85 : .08, r: .02 }); } for (let z = .8; z < P-.4; z += 1.62) B(L+.17, -.98, z, .05, .15, .62, 0xffd9a0, { e: r() < .7 ? .8 : .08, r: .02 });
  B(L/2, -.36, P+.47, L-.6, .05, .04, 0x4fb6e8, { e: .7, r: .015 }); B(L+.47, -.36, P/2, .04, .05, P-.6, 0x4fb6e8, { e: .7, r: .015 });
  // ribs, thrusters and tanks
  for (let x = 1.6; x < L; x += 5.2) { B(x, -1.2, P+.22, .5, .95, .5, COUL.coque2, { r: .08 }); B(x, -.62, P+.42, .34, .42, .2, 0xe0954a, { r: .05 }); } for (let z = 1.4; z < P; z += 3.6) { B(L+.22, -1.2, z, .5, .95, .5, COUL.coque2, { r: .08 }); D.cyl(ID, L+.35, -1.5, z, .24, .4, .05, 0x2b3645, { tp: -.3 }); D.cyl(ID, L+.35, -1.52, z, .22, .03, .01, 0x7fd0ff, { e: .8 }); }
  // solar panels: on the right and at the back
  const panneau = (x, y, z, l, p, ry) => { const m = RY(TR(ID, x, y, z), ry || 0); D.boite(m, 0, 0, 0, l, .06, p, .02, 0x274a86, { mat: 11, rx: .10 }); D.boite(m, 0, -.03, 0, l+.1, .05, .1, .02, 0x9fb0c2); };
  D.membre(ID, [L+.4, -.5, 2.7], [L+8.6, -.5, 2.7], .09, 0x8fa0b2); for (let i = 0; i < 3; i++) { panneau(L+2.2+i*2.5, -.45, 1.15, 2.2, 2.5); panneau(L+2.2+i*2.5, -.45, 4.25, 2.2, 2.5); }
  // the lower deck, smaller, in the same metal
  { const { x0, x1, z0, z1 } = PLAN.pont, X = (x0+x1)/2, Z = (z0+z1)/2, l = x1-x0, p = z1-z0; B(X, -.62, Z, l+.8, .52, p+.8, COUL.coque, { mat: 9, r: .1 }); B(X, -1.1, Z, l+.2, .5, p+.2, COUL.coque3, { mat: 9 }); B(X, -1.62, Z, l-1.8, .54, p-1.8, COUL.coque2, { mat: 9, r: .1 }); B(X, -.16, Z, l+.4, .12, p+.4, 0x8b9bad, { r: .04 });
    for (let x = x0+.9; x < x1-.4; x += 1.62) B(x, -.98, z1+.12, .62, .15, .05, 0xffd9a0, { e: r() < .72 ? .85 : .08, r: .02 }); for (let z = z0+.9; z < z1-.4; z += 1.62) B(x1+.12, -.98, z, .05, .15, .62, 0xffd9a0, { e: .8, r: .02 }); B(X, -.36, z1+.42, l-.6, .05, .04, 0x4fb6e8, { e: .7, r: .015 }); B(x1+.42, -.36, Z, .04, .05, p-.6, 0x4fb6e8, { e: .7, r: .015 });
    for (let x = x0+1.5; x < x1; x += 4.6) { B(x, -1.2, z1+.17, .5, .95, .5, COUL.coque2, { r: .08 }); B(x, -.62, z1+.37, .34, .42, .2, 0xe0954a, { r: .05 }); } }
  // the quarters behind the office
  { const q = salle('#quartiers'), X = q.x+q.l/2, z = PLAN.N-.4, p = -.47-z, Z = z+p/2, l = q.l; B(X, -.62, Z, l+.8, .52, p, COUL.coque, { mat: 9, r: .1 }); B(X, -1.1, Z, l+.2, .5, p-.2, COUL.coque3, { mat: 9 }); B(X, -.16, (z+.15-.26)/2, l+.4, .12, -.26-z-.15, 0x8b9bad, { r: .04 }); for (let k = z+1.3; k < -1; k += 1.62) B(q.x+l+.37, -.48, k, .05, .15, .62, 0xffd9a0, { e: .8, r: .02 }); B(q.x+l+.42, -.24, Z, .04, .05, p-.6, 0x4fb6e8, { e: .7, r: .015 }); }
  // dish and masts at the back
  const ax = L+1.75, az = P-1.9, m = RX(RY(TR(ID, ax, .55, az), 1.1), .62); D.membre(ID, [L+.3, -.6, az], [ax, -.45, az], .10, 0x8fa0b2); D.membre(ID, [ax, -.45, az], [ax, .55, az], .08, 0x8fa0b2); D.boule(ID, ax, .5, az, .16, 0x55677d); D.cyl(m, 0, 0, 0, .75, .16, .05, 0xdfe6ec, { tp: -.5 }); D.cyl(m, 0, .15, 0, 1.12, .035, .012, 0xdfe6ec); D.cyl(m, 0, .176, 0, .98, .012, .004, 0x9fb0c2); D.cyl(m, 0, .18, 0, .55, .012, .004, 0xb9c6d3); for (const k of [0, 2.1, 4.2]) D.membre(m, [Math.sin(k)*.95, .16, Math.cos(k)*.95], [0, .72, 0], .018, 0x8fa0b2); D.membre(m, [0,.1,0], [0,.7,0], .025, 0x8fa0b2); D.boule(m, 0, .7, 0, .06, 0xe06a5a, .9); fixes3.push({ p: pt(m, 0, .7, 0), c: 0xff6a50 });
  const qr = salle('#quartiers'); let xa = -9; for (let x of [L*.62, L*.9]) { if (x > qr.x-.6 && x < qr.x+qr.l+.6) x = x > L*.7 && qr.x > 3 ? qr.x-.9 : qr.x+qr.l+1; if (Math.abs(x-xa) < 2) x = xa-2.6; xa = x; D.membre(ID, [x, -.4, -.7], [x, 3.4, -.9], .03, 0x8fa0b2); D.boule(ID, x, 3.45, -.9, .06, 0xe06a5a, .9); fixes3.push({ p: [x, 3.45, -.9], c: 0xff6a50 }); }
}
function navette() { const x = SAS-1.95, z = PLAN.zc, M = TR(ID, x, 0, z); // hidden behind the airlock: the robots come from it
  D.boite(M, .85, -.05, 0, 1.3, 1.95, 1.7, .22, 0x8b9bad, { fin: 1 }); D.boite(M, -1.1, -.35, 0, 3.4, 2.1, 2.3, .5, 0xe3e8ed, { fin: 1 }); D.boite(M, -1.1, .35, 0, 3.0, .24, 2.34, .08, 0xe0954a, { fin: 1 }); D.boite(M, -2.55, .85, 0, .9, .55, 1.5, .24, 0x1d2c44, { fin: 1 }); for (const k of [-1, 1]) { D.boite(M, -.6, -.15, k*1.45, 1.7, .5, .7, .2, 0x55677d, { fin: 1 }); D.cyl(M, .3, -.12, k*1.45, .22, .3, .05, 0x2b3645, { rz: Math.PI/2 }); D.boite(M, -1.2, .95, k*.9, .5, .3, .5, .1, 0x9fd8ff, { e: .5, fin: 1 }); } D.boite(M, -.2, 1.7, 0, 1.0, .12, .9, .05, 0xb9c3cd); fixes3.push({ p: pt(M, -.2, 1.9, 0), c: 0xffb050 }); D.boule(M, -.2, 1.85, 0, .06, 0xffb050, .9); }

// All the fixed scenery, the walking grid and the light: rebuilt together when a room opens or closes
function batis() {
  decor.vide(); vitres.vide(); for (const l of [ecrans, armoires, voyants, portes, fixes3, vies]) l.length = 0; nbChats = 0; videGrille();
  for (const s of PLAN.salles) if (!s.pont) murs(s); cloisons(); mursPont(); mursFond();
  for (const s of PLAN.salles) { if (!s.pont) s.passage = { x: s.x+s.porte, z: s.haut ? s.z+PROF-.6 : s.z+.55 }; ({ machines: salleMachines, quartiers: salleQuartiers, equipage: salleEquipage, session: salleSession, bureau: salleBureau, cafe: salleCafe, archives: salleArchives, eteint: salleEteinte })[s.genre](s); }
  couloir(); coque(); navette(); dehors(); obstacle(G.x, G.z, SAS-.1, PROF+.3); obstacle(G.x, PROF+COULOIR-.3, SAS-.1, PLAN.D);
  const { x0, x1, z0, z1, xp, xq } = PLAN.pont, fx = PLAN.X+2, fz = PLAN.F+2, q = salle('#quartiers'); obstacle(G.x, G.z, q.x, 0); obstacle(q.x+q.l, G.z, fx, 0); obstacle(G.x, G.z, fx, PLAN.N); obstacle(G.x, PLAN.D, xp, z0); obstacle(xq, PLAN.D, fx, z0); obstacle(G.x, z0, x0, fz); obstacle(x1, z0, fx, fz); obstacle(G.x, z1, fx, fz); obstacle(PLAN.L, 0, fx, PLAN.D); obstacle(G.x, 0, 0, PROF); obstacle(G.x, PROF+COULOIR, 0, PLAN.D+.5);   // nobody walks outside
  modules('batis'); finGrille();
  initLum(Math.min(SAS-6, PLAN.X0-3), PLAN.N-3, PLAN.X+4, PLAN.F+3); cadreOmbre(Math.min(SAS-3.6, PLAN.X0-1), PLAN.X+1, -1, 2.6, PLAN.N-1, PLAN.F+1); decorNeuf = decorSale = true;
}

// ───────────────────────── Room lighting ─────────────────────────
const AMB = { travail: [1.22, 1.10, .93], calcul: [.60, .77, 1.10], attend: [.86, .53, .25], repos: [.13, .175, .32] };
let pcDoux = 0; const COUR = [.86, .92, 1.0], SASL = [1.0, .86, .66];
function cibleLum(s) { const c = lumSalle(s); return ouvert && !reduit && salle(ouvert) && s.id !== ouvert ? c.map(v => v*.42) : c; }
function lumSalle(s) { if (s.genre === 'bureau') return mel3([.98, .90, .74], [1.18, 1.02, .74], pcDoux); const k = 1-.38*pcDoux; if (s.genre === 'cafe') return [1.06*k, .92*k, .74*k]; if (s.genre === 'archives') return [.74*k, .84*k, .98*k]; if (s.genre === 'eteint') return [.15, .20, .34]; if (s.genre === 'machines') return [.78*k, .86*k, .98*k]; if (s.genre === 'quartiers') return [.70, .61, .56]; if (s.genre === 'equipage') return [.56*k, .53*k, .60*k]; const e = sess(s.id); const c = AMB[e ? e.etat : 'repos']; return c.map(v => v*(e && (e.etat === 'travail' || e.etat === 'calcul') ? 1-.45*pcDoux : 1)); }
const mel3 = (a, b, t) => [mel(a[0],b[0],t), mel(a[1],b[1],t), mel(a[2],b[2],t)];
function majLumiere(dt, force) {
  let bouge = force || LUM.neuve; LUM.neuve = false; /* rebuilt with the plan: empty, it would leave everything black */ for (const s of PLAN.salles) { const c = cibleLum(s); if (!s.lum) { s.lum = c.slice(); bouge = true; } for (let i = 0; i < 3; i++) { const d = c[i]-s.lum[i]; if (Math.abs(d) > .004) { s.lum[i] += d*(1-Math.exp(-dt*3.2)); bouge = true; } } }
  if (!bouge) return; const d = LUM.d, k = 1-.3*pcDoux;
  for (let j = 0; j < LUM.h; j++) for (let i = 0; i < LUM.l; i++) { const x = LUM.x+(i+.5)/LUM.pas, z = LUM.z+(j+.5)/LUM.pas; let r = .50, g = .58, b = .74;
    if (x > PLAN.X0 && x < PLAN.X && z > PLAN.N && z < PLAN.F) { if (PLAN.coursive(x, z)) { r = COUR[0]*k; g = COUR[1]*k; b = COUR[2]*k; } else if (x > SAS && x < PLAN.L && z > PROF && z < PROF+COULOIR) { const o = x < 0 ? SASL : COUR, q = 1-.16*Math.abs(Math.sin(x*1.05)); r = o[0]*q*k; g = o[1]*q*k; b = o[2]*q*k; }
      else if (x > 0 || z > PLAN.D) for (const s of PLAN.salles) if (x >= s.x && x < s.x+s.l && z >= s.z && z < s.z+s.p) { const u = (x-s.cx)/s.l, v = (z-s.z-s.p*.52)/s.p, q = 1.16-1.25*(u*u+v*v); r = s.lum[0]*q; g = s.lum[1]*q; b = s.lum[2]*q; if (s.genre === 'session') { const e = sess(s.id), f = s.armoires ? Math.max(0, 1-Math.hypot(x-s.armoires[0].dev[0], z-s.armoires[0].dev[2])/2.4) : 0, st = s.armoires ? calculDe(e) : 0; const a = e && e.etat === 'travail' ? Math.max(0, 1-Math.hypot(x-s.siege.x, z-s.siege.z)/1.9)*(1-.6*pcDoux) : 0; r += a*.34; g += a*.25; b += a*.10; if (st > 0) { g += f*.36*st; b += f*.30*st; } else if (st < 0) { r += f*.30; g += f*.11; } } break; } }
    const o = (j*LUM.l+i)*4; d[o] = Math.min(255, r*127); d[o+1] = Math.min(255, g*127); d[o+2] = Math.min(255, b*127); d[o+3] = 255; }
  envoieLum(); decorSale = true;
}
// 0 = no calculation · positive = running · negative = stopped
function calculDe(e) { if (!e || !e.travaux.length) return 0; let v = 0; for (const t of e.travaux) { if (t.coeurs && t.couleur !== 'alerte') v = Math.max(v, .35+.65*Math.min(1, t.coeurs/8)); else if (t.couleur === 'alerte') v = v || -1; } return v; }

// ───────────────────────── Articulated characters ─────────────────────────
const V = vivant; let nPerso = 0;
class Perso {
  constructor(genre, x, z, r, look) {
    Object.assign(this, { genre, x, z, y: 0, r, look, vue: true, v: 0, ph: 0, assis: 0, mode: 'debout', porte: null, regard: 0, tangage: 0, penche: 0, t: 0, n: nPerso++, ox: 0, oz: 0, ex: 0, ez: 0, echelle: genre === 'humain' ? 1.17 : 1.15, cligne: 1 });
    this.al = alea(this.n*7919+13); this.mg = [.3, .6, 0]; this.md = [-.3, .6, 0]; this.ry2 = 0; this.incl = 0; this.regT = 0; this.prochain = 1+this.al()*3; this.rebond = 0;
  }
}
const angle = (a, b) => { let d = (b-a) % (Math.PI*2); if (d > Math.PI) d -= Math.PI*2; if (d < -Math.PI) d += Math.PI*2; return d; };
function coude(a, c, l, pole) { // joint between a and c
  let d = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], L = Math.hypot(...d); const max = l*1.98; if (L > max) { d = d.map(v => v*max/L); c = [a[0]+d[0], a[1]+d[1], a[2]+d[2]]; L = max; }
  const u = d.map(v => v/(L||1)), h = Math.sqrt(Math.max(0, l*l-L*L/4)); const k = pole[0]*u[0]+pole[1]*u[1]+pole[2]*u[2]; let p = [pole[0]-u[0]*k, pole[1]-u[1]*k, pole[2]-u[2]*k]; const n = Math.hypot(...p) || 1; return [[a[0]+d[0]/2+p[0]/n*h, a[1]+d[1]/2+p[1]/n*h, a[2]+d[2]/2+p[2]/n*h], c];
}
const vers = (p, x, z) => borne(angle(p.r, Math.atan2(x-p.x, z-p.z)), -1.15, 1.15);

// Wanted pose according to what the character does (t moves slower when the computer is taken)
function poseHumain(p, dt) {
  const t = p.t, w = doux(.05, .9, p.v), s = p.assis, bl = (f, d) => Math.sin(t*f+p.n*d); let g = [mel(.275, .16, s), mel(.515, .66, s), mel(.04, .25, s)], d = [-g[0], g[1], g[2]], incl = .02, tang = 0, rot = 0; const hS = mel(.60, .55/p.echelle, s);
  if (p.v > .05) { const a = Math.sin(p.ph)*.20*w, h = b => .515+Math.max(0, b)*.42+Math.max(0, -b)*.12; g = [.275, h(-a), -a+.03]; d = [-.275, h(a), a+.03]; incl = .03+.05*w; }
  else if (p.mode === 'tape') { const rafale = Math.sin(t*.9+p.n) > -.72 ? 1 : 0; g = [.13+.02*bl(3, 1), .845+Math.max(0, Math.sin(t*17))*.035*rafale, .52]; d = [-.13+.02*bl(2.3, 2), .845+Math.max(0, Math.sin(t*15+2))*.035*rafale, .52]; incl = .16; tang = .16; if (!rafale) { d = [-.40, .86, .50]; tang = .04; } }
  else if (p.mode === 'detente') { g = [.24, 1.33, -.17]; d = [-.24, 1.33, -.17]; incl = -.24; tang = -.06; }
  else if (p.mode === 'boit') { const c = (t*.22+p.n*.37) % 1, l = doux(.35, .47, c)*(1-doux(.66, .8, c)); d = [mel(-.20, -.05, l), mel(s ? .90 : .92, 1.20, l), mel(.36, .245, l)]; g = s ? [.18, .72, .30] : [.27, .62, .04]; tang = -.22*l; incl = -.05-.05*l; }
  else if (p.mode === 'pense') { d = [-.06, 1.02, .24]; g = [.02, .80, .27]; tang = .08; incl = .07; rot = .04*bl(.7, 1); }
  else if (p.mode === 'attend') { const c = (t*.11+p.n*.31) % 1; if (c < .42) { g = [-.10, .90, .235]; d = [.10, .86, .25]; } else if (c < .62) { const l = doux(.42, .46, c)*(1-doux(.58, .62, c)); d = [mel(-.27, -.40, l), mel(.60, 1.62+.05*Math.sin(t*9), l), .05]; } else if (c < .8) { g = [.05, .98, .30]; d = [-.27, .60, .03]; tang = .32; } else { g = [.24, .70, -.10]; d = [-.24, .70, -.10]; } }
  else if (p.mode === 'parle') { g = [.22+.05*bl(3.1, 1), .92+.12*bl(4.3, 2), .30]; d = [-.22+.05*bl(2.7, 3), .92+.12*bl(3.7, 1), .30]; tang = .06*bl(3.3, 1); }
  else if (p.mode === 'dessine') { d = [-.16+.16*bl(1.7, 1), 1.18+.18*Math.sin(t*2.9), .40]; g = [.22, .66, .02]; }
  else if (p.mode === 'pose') { g = [.2, .84, .40]; d = [-.2, .84, .40]; incl = .18; }
  else if (p.mode === 'cafe') { g = [.12, .98, .42]; d = [-.14, .98, .42]; tang = .15; }
  if (p.v < .05 && (p.mode === 'tape' || p.mode === 'cafe' || p.mode === 'pose')) for (const q of [g, d]) { q[1] /= p.echelle; q[2] /= p.echelle*.97; }
  if (p.porte === 'dossier') { g = [.13, .88, .27]; d = [-.13, .84, .27]; } else if (p.porte === 'caisse') { g = [.25, .88, .30]; d = [-.25, .88, .30]; incl -= .05; } else if (p.porte === 'tasse' && p.v > .05) d = [-.22, .92, .28];
  const k = 1-Math.exp(-dt*13); for (let i = 0; i < 3; i++) { p.mg[i] += (g[i]-p.mg[i])*k; p.md[i] += (d[i]-p.md[i])*k; } p.incl += (incl-p.incl)*k*.6; p.tangage += (tang-p.tangage)*k*.6; p.ry2 += (p.regard-p.ry2)*(1-Math.exp(-dt*7)); p.rot = rot;
  p.cligne = (t+p.n*1.7) % 3.7 < .13 ? .12 : 1; p.hS = hS;
}
// planted foot: moves back at constant speed under the body (no sliding); lifted foot: comes back forward
const pasDe = ph => { const u = ((ph+Math.PI/2) % 6.283185+6.283185) % 6.283185; return u < Math.PI ? Math.sin(ph) : 1-2*(u-Math.PI)/Math.PI; };
function dessHumain(p) {
  const L = p.look, w = doux(.05, .9, p.v), s = p.assis, resp = Math.sin(p.t*2+p.n)*.006, bas = L.bas, h = L.haut, pe = L.peau, ch = L.cheveu; const e = p.echelle;
  let M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r); if (e !== 1) M = M.map((v, i) => i < 9 ? v*e : v);
  if (p.couche) M = RX(M, -Math.PI/2*p.couche);   // lying (0 to 1), set by a scene: on the back, at height p.y, feet at (x, z) and head opposite to p.r
  const hy = p.hS + (Math.abs(Math.cos(p.ph))*.034-.038)*w + resp, sway = Math.sin(p.ph)*.05*w;
  // legs
  for (const k of [1, -1]) { const ph = p.ph+(k < 0 ? Math.PI : 0); const f = [k*mel(.10, .13, s), .055+Math.max(0, Math.cos(ph))*.12*w*(1-s)+(s > .5 && p.mode === 'detente' ? .02 : 0), pasDe(ph)*.28*w*(1-s) + s*.27]; const a = [k*.10, hy, s*.02]; const [ge, c] = coude(a, [f[0], f[1]+.05, f[2]], .275, [k*.12, .1, 1]); V.membre(M, a, ge, .088, bas); V.membre(M, ge, c, .078, bas, .07); V.boite(M, c[0], c[1]-.105, c[2]+.05, .15, .11, .25, .05, L.chaussure || 0x2a2f3a, { fin: 1, rx: Math.max(0, -Math.sin(ph))*.5*w*(1-s) }); }
  // torso
  const B = RZ(RY(RX(TR(M, 0, hy, 0), p.incl), (p.rot||0)+Math.sin(p.ph)*.10*w), sway*.6); V.s.met(TR(B, 0, 0, 0), .185, .11, .14, .10, bas); V.s.met(TR(B, 0, .22, 0), .215, .235, .155, .13, h, 0, .10); V.s.met(TR(B, 0, .045, 0), .20, .035, .15, .03, nuance(h, .72));
  if (L.vip) { for (const k of [1, -1]) V.boite(B, k*.19, .37, 0, .13, .04, .18, .015, 0xe5c25f); V.boite(B, 0, .12, .148, .03, .28, .02, .008, 0xe5c25f); } else if (L.capuche) V.s.met(TR(B, 0, .40, -.10), .15, .075, .10, .07, nuance(h, .82)); else V.s.met(TR(B, 0, .43, .0), .10, .04, .10, .035, nuance(h, .8));
  if (!L.vip) V.boite(B, .09, .24, .150, .085, .055, .012, .005, 0xeef1f4);
  // arms
  const ep = k => { const q = [k*.235, .365, 0]; const m = RZ(RY(RX(TR(ID, 0, hy, 0), p.incl), (p.rot||0)+Math.sin(p.ph)*.10*w), sway*.6); return pt(m, ...q); };
  for (const [k, m] of [[1, p.mg], [-1, p.md]]) { const a = ep(k); const [c, f] = coude(a, m, .245, !p.porte && !s && (p.v > .05 || p.mode === 'debout') ? [k*.30, -.25, -1] : [k*.9, m[1] > 1.25 ? .3 : -.6, -.45]); V.membre(M, a, c, .073, h); V.membre(M, c, f, .064, L.manches ? pe : h, .056); V.s.met(TR(M, f[0], f[1], f[2]), .068, .068, .068, .068, pe); if (k > 0) p.mainG = f; else p.mainD = f; }
  // head
  V.s.met(TR(B, 0, .47, 0), .07, .07, .07, .06, pe); const tr = p.ry2; const H = RX(RY(RX(TR(B, 0, .50, 0), -p.incl*.75), tr), p.tangage); tete(H, L, p, pe, ch);
  // held objects
  const mi = [(p.mainG[0]+p.mainD[0])/2, (p.mainG[1]+p.mainD[1])/2, (p.mainG[2]+p.mainD[2])/2];
  if (p.porte === 'dossier') { const m = RX(TR(M, mi[0], mi[1]-.03, mi[2]+.05), -.35); V.boite(m, 0, 0, 0, .36, .27, .035, .008, L.dossier || 0xf0c54c); V.boite(m, -.09, .265, 0, .14, .04, .035, .008, 0xf0c54c); V.boite(m, .01, .02, .02, .31, .235, .012, .004, 0xfaf7ee); V.boite(m, 0, .10, .028, .2, .02, .006, .002, 0x5b8cc0); V.boite(m, -.02, .15, .028, .16, .02, .006, .002, 0x8a9bb0); }
  else if (p.porte === 'caisse') caisseEn(V, TR(M, mi[0], mi[1]-.15, mi[2]+.10), p.teinteCaisse || 0x6cc28a, .95);
  else if (p.porte === 'tasse') { const f = p.mainD; const m = RX(TR(M, f[0]+.02, f[1]-.03, f[2]+.055), p.mode === 'boit' ? -Math.max(0, f[1]-1.05)*2.6 : 0); V.cyl(m, 0, 0, 0, .05, .11, .015, L.tasse || 0xf3f0e6); V.cyl(m, 0, .098, 0, .042, .006, .001, 0x4a2c1a); if (!p.v && f[1] < 1.0) { const q = pt(M, f[0], f[1]+.14, f[2]+.05); for (let i = 0; i < 2; i++) { const c = (p.t*.5+i*.5) % 1; halo([q[0]+Math.sin(p.t*2+i*3)*.03, q[1]+c*.26, q[2]], .05+c*.07, 0xcfd8e4, .22*(1-c)*Math.min(1, c*5)); } } }
}
function tete(H, L, p, pe, ch) {
  V.s.met(TR(H, 0, .235, .0), .245, .235, .225, .19, pe); V.s.met(TR(H, 0, .195, .225), .03, .026, .03, .022, nuance(pe, .93)); for (const k of [1, -1]) V.s.met(TR(H, k*.245, .215, -.01), .035, .055, .045, .034, nuance(pe, .95));
  const c = p.cligne; for (const k of [1, -1]) { V.s.met(TR(H, k*.092, .245, .218), .030, .042*c, .014, .014, 0x1b1e27); if (c > .5) V.s.met(TR(H, k*.092+.010, .262, .232), .009, .011, .005, .005, 0xffffff, .7); V.s.met(RZ(TR(H, k*.094, .322, .214), k*(p.mode === 'pense' ? .3 : -.12)), .038, .011, .012, .01, nuance(ch, .8)); V.s.met(TR(H, k*.145, .165, .195), .032, .02, .012, .012, 0xe58e7a); }
  const bouche = p.mode === 'parle' ? .012+.016*Math.abs(Math.sin(p.t*9)) : .008; V.s.met(TR(H, 0, .125, .213), .036, bouche, .012, .008, 0x8e3f3a);
  if (L.lunettes) { for (const k of [1, -1]) { const m = RX(TR(H, k*.096, .245, .238), Math.PI/2); V.c.met(m, .066, .007, .066, .003, 0x222a36); V.c.met(m, .053, .009, .053, .003, 0xd8ebf7); V.c.met(RX(TR(H, k*.088, .243, .243), Math.PI/2), .027, .010, .038*Math.max(.2, c), .003, 0x1b1e27); if (c > .5) V.s.met(TR(H, k*.088+.009, .258, .254), .008, .010, .004, .004, 0xffffff, .7); } V.boite(H, 0, .243, .24, .05, .014, .014, .004, 0x222a36); }
  const cap = (x, y, z, a, b, d, r, c = ch) => V.s.met(TR(H, x, y, z), a, b, d, r, c), hh = nuance(ch, .88);
  switch (L.coiffe) {
    case 0: cap(0, .405, -.03, .262, .115, .245, .11); cap(0, .29, -.16, .258, .17, .115, .11); cap(.07, .44, .15, .15, .07, .09, .06); cap(-.12, .43, .14, .09, .055, .08, .05); break;              // short, lock
    case 1: cap(0, .40, -.03, .262, .12, .25, .11); cap(0, .29, -.15, .26, .18, .13, .11); V.boule(H, 0, .575, -.10, .115, ch); V.c.met(TR(H, 0, .50, -.10), .075, .018, .075, .008, 0xe5b53a); break;     // bun
    case 2: cap(0, .40, -.03, .268, .125, .25, .11); cap(0, .16, -.17, .272, .32, .115, .10); for (const k of [1, -1]) cap(k*.235, .17, -.02, .05, .26, .13, .045); cap(.06, .42, .15, .17, .06, .08, .05); for (const k of [-.15, 0, .15]) cap(k, .10+.03*(k === 0), -.262, .075, .27, .045, .04, hh); break; // long
    case 3: cap(0, .39, -.045, .255, .13, .235, .12); cap(0, .29, -.15, .25, .17, .12, .11); for (let i = 0; i < 15; i++) { const a = i*2.4, r = .06+.17*Math.sqrt((i+.5)/15); V.boule(H, Math.sin(a)*r, .43-.6*r*r-.02*(i%2), -.03+Math.cos(a)*r, .098, i%3 ? ch : hh); } for (let i = 0; i < 5; i++) V.boule(H, -.2+i*.1, .24, -.19, .095, ch); break; // curly
    case 4: cap(0, .40, -.02, .26, .115, .24, .11); cap(0, .29, -.15, .256, .17, .12, .11); { const q = Math.sin(p.ph)*.18*doux(.1, 1, p.v); const m = RZ(RX(TR(H, 0, .42, -.25), .55), q); V.s.met(TR(m, 0, -.15, -.02), .07, .2, .07, .068, ch); V.c.met(m, .06, .02, .06, .01, 0xd9574e); } break; // ponytail
    case 5: cap(0, .12, .06, .235, .13, .185, .11, ch); cap(0, .18, .19, .10, .03, .05, .028, ch); V.s.met(TR(H, 0, .125, .245), .035, .01, .012, .008, 0x8e3f3a); break;                                      // bald, beard
    case 6: cap(0, .42, -.03, .30, .15, .28, .145); cap(0, .30, -.12, .31, .21, .20, .17); for (const k of [1, -1]) cap(k*.24, .30, -.02, .085, .14, .14, .08); break;                                       // afro
    case 7: cap(0, .335, -.12, .254, .13, .16, .11, hh); cap(0, .38, -.02, .25, .08, .22, .07, hh); for (let i = 0; i < 5; i++) cap(0, .49-Math.abs(i-1.5)*.02, .15-i*.095, .045, .10, .058, .042, ch); break;   // mohawk
    case 8: cap(0, .37, -.12, .256, .15, .16, .11); { const c2 = L.haut; cap(0, .435, -.03, .268, .095, .25, .09, c2); V.s.met(RX(TR(H, 0, .405, .27), -.12), .15, .016, .10, .015, nuance(c2, .72)); V.boule(H, 0, .525, -.02, .03, nuance(c2, .75)); } break; // cap
    default: cap(0, .41, -.02, .27, .12, .25, .11); cap(0, .22, -.13, .275, .25, .15, .11); for (const k of [1, -1]) cap(k*.238, .25, .06, .045, .17, .12, .042); cap(0, .40, .17, .22, .055, .07, .05);              // bob, fringe
  }
  if (L.casque) { const g = [2, 3, 6].includes(L.coiffe) ? .035 : .01; for (const k of [1, -1]) { V.c.met(RZ(TR(H, k*.285, .225, -.01), Math.PI/2), .085, .035, .085, .02, 0x2a3340); V.c.met(RZ(TR(H, k*.318, .225, -.01), Math.PI/2), .05, .012, .05, .006, L.haut); } for (let i = 0; i < 7; i++) { const a = -1.35+i*.45; V.boite(RZ(TR(H, Math.sin(a)*(.305+g), .235+Math.cos(a)*(.315+g), -.01), -a), 0, -.012, 0, .165, .034, .06, .014, 0x2a3340); } }
}

function poseRobot(p, dt) {
  const t = p.t, bl = (f, d) => Math.sin(t*f+p.n*d); let g = [.29, .50, .05], d = [-.29, .50, .05], tang = 0, incl = borne(p.v*.09, 0, .2);
  if (p.v < .05) {
    if (p.mode === 'tape') { const c = (t*.13+p.n*.29) % 1; g = [.17+.07*bl(2.3, 1), .875+Math.max(0, Math.sin(t*19))*.05, .43]; d = [-.17+.07*bl(1.9, 2), .875+Math.max(0, Math.sin(t*16+1))*.05, .43]; incl = .09; tang = .12; if (c > .82) { d = [-.36, 1.22+.05*Math.sin(t*10), .12]; tang = -.1; } }
    else if (p.mode === 'dessine') { d = [-.12+.16*bl(1.9, 1), 1.05+.18*Math.sin(t*3.1), .40]; }
    else if (p.mode === 'parle') { g = [.32, .78+.16*bl(5, 1), .22]; d = [-.32, .78+.16*bl(4.1, 2), .22]; tang = .10*bl(5, 1); }
    else if (p.mode === 'pose') { g = [.2, .82, .42]; d = [-.2, .82, .42]; }
  } else { g = [.31, .56+.03*bl(7, 1), -.08]; d = [-.31, .56-.03*bl(7, 1), -.08]; }
  if (p.v < .05 && (p.mode === 'tape' || p.mode === 'pose')) for (const q of [g, d]) { q[1] /= q[1] < 1 ? p.echelle : 1; q[2] /= p.echelle; }
  if (p.porte === 'caisse') { g = [.25, .74, .30]; d = [-.25, .74, .30]; } else if (p.porte === 'dossier') { g = [.13, .78, .30]; d = [-.13, .74, .30]; }
  const k = 1-Math.exp(-dt*14); for (let i = 0; i < 3; i++) { p.mg[i] += (g[i]-p.mg[i])*k; p.md[i] += (d[i]-p.md[i])*k; } p.incl += (incl-p.incl)*k*.4; p.tangage += (tang-p.tangage)*k*.6; p.ry2 += (p.regard-p.ry2)*(1-Math.exp(-dt*6)); p.cligne = (t+p.n*1.3) % 4.1 < .14 ? .12 : 1;
}
function dessRobot(p) {
  const A = p.look.haut, bl = p.look.corps || 0xdde4ea, e = p.echelle; let M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r); if (e !== 1) M = M.map((v, i) => i < 9 ? v*e : v);
  const bob = Math.sin(p.t*3.2+p.n*2)*.012+(p.mode === 'tape' && p.v < .05 ? Math.abs(Math.sin(p.t*6+p.n))*.012 : 0);
  // ball wheel and skirt
  const R = RX(TR(M, 0, .17, 0), p.ph*1.4); V.s.met(R, .17, .17, .17, .17, 0x323c4a); for (const a of [0, 1.57]) V.c.met(RX(R, a), .174, .018, .174, .008, 0x4c596a); V.c.met(TR(M, 0, .285, 0), .185, .045, .185, .03, 0x5a6878, 0, .12);
  const B = RX(TR(M, 0, .30+bob, 0), p.incl); V.s.met(TR(B, 0, .235, 0), .205, .225, .165, .125, bl, 0, -.08); V.s.met(TR(B, 0, .115, 0), .212, .035, .172, .034, A); V.s.met(TR(B, 0, .29, .160), .095, .065, .016, .015, 0x1a2230); for (let i = 0; i < 3; i++) V.s.met(TR(B, -.05+i*.05, .29, .176), .014, .014+.018*Math.abs(Math.sin(p.t*(5+i)+i*2+p.n)), .004, .003, i === 1 ? 0xffd070 : 0x6fe0ff, 1); V.boite(B, 0, .10, -.21, .24, .28, .11, .04, nuance(A, .85), { fin: 1 });
  for (const [k, m] of [[1, p.mg], [-1, p.md]]) { const a = pt(RX(TR(ID, 0, .30+bob, 0), p.incl), k*.235, .36, 0); const [c, f] = coude(a, m, .235, [k, -.4, -.4]); V.s.met(TR(M, ...a), .068, .068, .068, .068, A); V.membre(M, a, c, .038, 0x6d7d90); V.s.met(TR(M, ...c), .05, .05, .05, .05, bl); V.membre(M, c, f, .042, bl); V.s.met(TR(M, ...f), .062, .055, .062, .055, 0x3a4656); if (k > 0) p.mainG = f; else p.mainD = f; }
  V.c.met(TR(B, 0, .475, 0), .07, .04, .07, .01, 0x5a6878); const H = RZ(RX(RY(TR(B, 0, .50, 0), p.ry2), p.tangage), Math.sin(p.t*1.1+p.n)*.05); V.s.met(TR(H, 0, .175, 0), .255, .175, .205, .135, bl); V.s.met(TR(H, 0, .175, .055), .215, .125, .168, .10, 0x121926); for (const k of [1, -1]) { V.c.met(RZ(TR(H, k*.262, .175, 0), Math.PI/2), .07, .03, .07, .015, A); }
  // eyes
  const off = p.eteint, c = p.cligne, oeil = p.look.oeil || 0x6fe8ff, tape = p.mode === 'tape' && p.v < .05 ? Math.sin(p.t*2.3+p.n)*.018 : 0; if (!off) { for (const k of [1, -1]) V.s.met(TR(H, k*.085+tape, .185, .222), .034, .05*c, .010, .010, oeil, 1.25); if (p.mode === 'parle') V.s.met(TR(H, 0, .105, .222), .035, .008+.012*Math.abs(Math.sin(p.t*11)), .008, .007, oeil, 1); halo(pt(H, 0, .18, .26), .30, oeil, .30); }
  V.membre(H, [.10,.33,0], [.13,.47,-.02], .012, 0x6d7d90); V.boule(H, .13, .495, -.02, .034, A, .35+.6*Math.max(0, Math.sin(p.t*4+p.n*2)));
  if (p.look.archiviste) { V.c.met(TR(H, 0, .37, 0), .19, .045, .19, .02, 0x3f6fa8); V.s.met(TR(H, 0, .335, .19), .13, .014, .10, .013, 0x2c4f7a); }
  const mi = [(p.mainG[0]+p.mainD[0])/2, (p.mainG[1]+p.mainD[1])/2, (p.mainG[2]+p.mainD[2])/2]; if (p.porte === 'caisse') caisseEn(V, TR(M, mi[0], mi[1]-.15, mi[2]+.10), p.teinteCaisse || 0x5b8cc0, .9); else if (p.porte === 'dossier') V.boite(TR(M, mi[0], mi[1]-.05, mi[2]+.04), 0, 0, 0, .34, .26, .03, .008, 0xf0c54c);
}
// small vacuum cleaner of the corridor
function dessAspirateur(p) { const M = RY(TR(ID, p.x, 0, p.z), p.r); V.c.met(TR(M, 0, .075, 0), .21, .055, .21, .03, 0x33404f); V.c.met(TR(M, 0, .135, 0), .17, .012, .17, .008, 0xe3e8ed); V.boite(M, 0, .13, .06, .06, .035, .05, .012, 0x6cc28a, { e: .9 });
  const c = 0xe89a4c, c2 = 0xc9742e, b = 0xfbeedd, t = p.t, H = RY(TR(M, 0, .50+.006*Math.sin(t*2), .10), .55*Math.sin(t*.45)*doux(.2, .8, Math.abs(Math.sin(t*.45)))); // a cat walks around there
  V.s.met(TR(M, 0, .26, -.03), .115, .115, .15, .10, c); V.s.met(TR(M, 0, .30, .07), .085, .12, .075, .07, b); for (const k of [-1, 1]) V.membre(M, [k*.05, .28, .11], [k*.05, .17, .14], .03, b); for (const z of [-.10, -.03]) V.s.met(TR(M, 0, .345, z), .08, .03, .02, .018, c2);
  V.s.met(H, .125, .105, .11, .095, c); V.s.met(TR(H, 0, -.03, .085), .055, .038, .04, .035, b); V.s.met(TR(H, 0, -.012, .122), .014, .01, .01, .009, 0xd9707a); for (const k of [-1, 1]) { V.s.met(TR(H, k*.05, .025, .104), .016, (t+.6) % 4.3 < .15 ? .003 : .022, .008, .003, 0x1b1e27); V.boite(RZ(TR(H, k*.075, .07, 0), -k*.25), 0, 0, 0, .07, .095, .04, .01, c, { tp: .8 }); }
  const q = Math.sin(t*1.6)*.12; V.membre(M, [0, .20, -.16], [q*.5, .30, -.27], .028, c); V.membre(M, [q*.5, .30, -.27], [q, .46, -.27], .026, c2); }

// ───────────────────────── Studio life ─────────────────────────
const persos = [], devs = Object.create(null), robots = Object.create(null), journalVie = []; let temps = 0, pcPris = false, moi = null, archiviste = null, aspi = null, sasLibre = 0;
const sess = id => etat && etat.par.get(id), salle = id => PLAN.de(id);
const majuscule = t => t.charAt(0).toUpperCase()+t.slice(1), abrege = (t, n) => t.length > n ? t.slice(0, n-1).trimEnd()+'…' : t;
const nomDe = id => { const e = sess(id) || etat.eteintes.find(q => q.id === id); return e ? e.nom : ''; };
let etatChange = true;

// Movements: generators that yield at each step. "tant" says whether the trip still makes sense; else we stop on the way.
function* attendre(p, s, tant) { while (s > 0 && !(tant && !tant())) { s -= p.dt; yield; } }
function* tourner(p, r, v = 9) { while (Math.abs(angle(p.r, r)) > .06) { p.r += borne(angle(p.r, r), -v*p.dt, v*p.dt); yield; } p.r = r; }
// The doors a path goes through, and how far along it. Only those open: whoever just walks past a door leaves it closed.
function franchies(ch, cum) {
  const L = []; for (const po of portes) { const u = po.sas || po.cote ? 0 : 1, v = 1-u, c = u ? po.z : po.x, d = u ? po.x : po.z; for (let i = 1; i < ch.length; i++) { const a = ch[i-1][u]-c, b = ch[i][u]-c; if (a*b > 0 || a === b) continue; const t = a/(a-b); if (Math.abs(mel(ch[i-1][v], ch[i][v], t)-d) < po.dl+.15) L.push([po, mel(cum[i-1], cum[i], t)]); } } return L;
}
function ouverte(po, p) { // p goes through this door, or stands in it
  const j = p.trajet; if (j && j.t >= temps-p.dt*1.5 && j.seuils.some(([q, u]) => q === po && u-j.s < .95+.3*p.v && j.s-u < .75)) return true;
  const a = Math.abs(p.x-po.x), b = Math.abs(p.z-po.z); return po.sas || po.cote ? a < .3 && b < po.dl : b < .3 && a < po.dl;
}
function* aller(p, x, z, o = {}) { // returns true once arrived, false if the trip no longer makes sense
  const ch = chemin(p.x, p.z, x, z), cum = [0]; for (let i = 1; i < ch.length; i++) cum.push(cum[i-1]+Math.hypot(ch[i][0]-ch[i-1][0], ch[i][1]-ch[i-1][1])); const L = cum[cum.length-1]; if (L < .04) return true;
  const vm = (o.v || ALLURE)*(p.genre === 'robot' ? 1.05 : 1); let s = 0, i = 1, halte = false; const lieuA = u => { let k = 1; while (k < ch.length-1 && cum[k] < u) k++; const t = borne((u-cum[k-1])/((cum[k]-cum[k-1])||1), 0, 1); return [mel(ch[k-1][0], ch[k][0], t), mel(ch[k-1][1], ch[k][1], t)]; };
  const seuils = franchies(ch, cum);
  const d0 = lieuA(Math.min(L, .35)), r0 = Math.atan2(d0[0]-p.x, d0[1]-p.z); if (Math.abs(angle(p.r, r0)) > 1.2) yield* tourner(p, r0, 10); p.regard = 0;
  while (s < L-.01) { if (o.tant && !o.tant()) halte = true; const lent = p.lent || 1, but = halte ? 0 : Math.min(vm*lent, Math.sqrt(2*3.2*Math.max(.004, L-s))+.12); p.v += borne(but-p.v, -9*p.dt, 4.5*p.dt); if (halte && p.v < .12) { p.v = 0; p.x += p.ox; p.z += p.oz; p.ox = p.oz = 0; return false; }
    s = Math.min(L, s+p.v*p.dt); p.trajet = { seuils, s, t: temps }; const q = lieuA(s), a = lieuA(Math.min(L, s+.28)); p.x = q[0]; p.z = q[1]; if (L-s > .05) { const r = Math.atan2(a[0]-q[0], a[1]-q[1]); p.r += angle(p.r, r)*(1-Math.exp(-p.dt*12)); } p.ph += p.v*p.dt*(p.genre === 'humain' ? 4.79/Math.max(.35, doux(.05, .9, p.v)) : 3.5);
    // each keeps to the right: two people pass without touching
    const dec = L > 2 ? .20*doux(0, 1.1, s)*doux(0, 1.1, L-s) : 0; let ox = -Math.cos(p.r)*dec, oz = Math.sin(p.r)*dec; if (!alAise(p.x+ox, p.z+oz)) { ox = oz = 0; } p.ox += (ox-p.ox)*(1-Math.exp(-p.dt*6)); p.oz += (oz-p.oz)*(1-Math.exp(-p.dt*6)); yield; }
  p.v = 0; p.x = x; p.z = z; p.ox = p.oz = 0; return true;
}
const ALLURE = 1.5;
function* asseoir(p, s, tant) { if (!(yield* aller(p, s.ax, s.az, { tant }))) return false; yield* tourner(p, s.r); const x = p.x, z = p.z; let t = 0; while (t < 1) { t = Math.min(1, t+p.dt/.7); const k = doux(0, .75, t); p.x = mel(x, s.x, k); p.z = mel(z, s.z, k); p.assis = doux(.3, 1, t); yield; } p.siege = s; p.assis = 1; return true; }
function* lever(p) { if (p.couchette) yield* EQUIPAGE.descend(p); const s = p.siege; if (!s) return; if (p.porte === 'tasse') p.porte = null; p.mode = 'debout'; p.regard = 0; let t = 0; while (t < 1) { t = Math.min(1, t+p.dt/.55); const k = doux(.2, 1, t); p.x = mel(s.x, s.ax, k); p.z = mel(s.z, s.az, k); p.assis = 1-doux(0, .7, t); yield; } p.assis = 0; p.siege = null; }
const poseEn = (p, s) => { p.x = s.x; p.z = s.z; p.r = s.r; p.siege = s; p.assis = 1; };

// Shared spots (user's desk, cafeteria, bunks): each character holds its own by number
const places = quoi => quoi === 'cafe' ? salle('#cafe').places : quoi === 'lits' ? salle('#equipage').lits : salle('#bureau').attente;
function place(p, quoi) { const L = places(quoi); if (!p.place || p.place.quoi !== quoi || p.place.i >= L.length) { const pris = new Set(); for (const q of persos) if (q !== p && q.place && q.place.quoi === quoi) pris.add(q.place.i); let i = 0; while (i < L.length-1 && pris.has(i)) i++; p.place = { quoi, i }; } return L[p.place.i]; }
const rendre = p => { p.place = null; };
const bulle = (p, texte, genre, d) => { if (p) p.bulle = { texte, genre, fin: temps+d }; };
const raconte = (texte, entier) => { journalVie.unshift({ texte, h: etat.heure, entier }); journalVie.length = Math.min(journalVie.length, 3); etatChange = true; };

// Idle: the cafeteria, then a bed after half an hour (night_after_minutes). When nobody works nor is in the cafeteria any more, it is night
const auLit = e => e.etat === 'repos' && (etat.pc.nuit || e.pose !== null && etat.maintenant-e.pose > CONTRACT.settings.night_after_minutes*60);
// Whoever needs an answer waits at the desk; at night, they leave a note with the question there (notes.js) and go to bed
const lieuVoulu = e => e.etat === 'attend' ? etat.pc.nuit ? 'lits' : 'bureau' : e.etat !== 'repos' ? 'salle' : auLit(e) ? 'lits' : 'cafe';
// Where this dev wants to be. A session silent for a few seconds between two actions does not send it to the cafeteria.
const veut = p => { const e = sess(p.id); if (!e) return p.lieu; const l = lieuVoulu(e); return (l === 'cafe' || l === 'lits') && p.lieu === 'salle' && temps < (p.pauseA || 0) ? 'salle' : l; };
function installe(p, lieu) { // immediate placement
  p.lieu = lieu; p.v = 0; p.ex = p.ez = p.ox = p.oz = 0; p.siege = null; p.assis = 0; p.porte = null; p.etiq = null; p.couchette = null;
  if (lieu === 'lits') EQUIPAGE.pose(p, place(p, 'lits')); else if (lieu === 'salle') { rendre(p); poseEn(p, salle(p.id).siege); } else if (lieu === 'cafe') { poseEn(p, place(p, 'cafe')); p.porte = 'tasse'; } else { const q = place(p, 'bureau'); p.x = q.x; p.z = q.z; p.r = q.r; }
}
function* sortirDuSas(p, v = 1.3) { p.x = SAS-1.5; p.z = PLAN.zc; p.r = Math.PI/2; p.lieu = 'route'; const t = Math.max(0, sasLibre-temps); sasLibre = Math.min(temps+9, Math.max(temps, sasLibre)+1.4); yield* attendre(p, .4+t); yield* aller(p, SAS+1.2, PLAN.zc, { v }); }
function* rentrerAuSas(p, tant) { if (!(yield* aller(p, SAS+1.1, PLAN.zc, { tant }))) return false; if (!(yield* aller(p, SAS-1.5, PLAN.zc, { v: 1.35, tant }))) return false; p.vue = false; p.fini = true; return true; }
function* vieDev(p) {
  let pause = 6+p.al()*8;
  for (;;) {
    if (p.part) { // its session closes (leaves through the airlock) or falls asleep (goes to bed)
      const tant = () => !!p.part; yield* lever(p); rendre(p); p.mode = 'debout'; p.porte = null; p.lieu = 'route'; p.cours = null; p.courses.length = 0; const lit = p.part === 'dort' && salle('#eteintes'); p.etiq = ['port', lit ? T('Good night') : T('See you')];
      if (lit) { if (yield* aller(p, lit.passage.x, lit.passage.z, { tant })) { p.vue = false; p.fini = true; } } else yield* rentrerAuSas(p, tant);
      p.etiq = null; if (p.fini) return; yield; continue; }
    if (p.arrive) { const lit = p.arrive === 'dort' && salle('#eteintes'); if (lit) { p.x = lit.passage.x; p.z = lit.passage.z; p.lieu = 'route'; } else yield* sortirDuSas(p, 1.4); p.arrive = null; bulle(p, T('Hello!'), 'ok', 2.2); yield; continue; }
    if (p.cours || p.courses.length) { p.cours = p.cours || p.courses.shift(); yield* lever(p); rendre(p); p.lieu = 'route'; p.mode = 'debout'; yield* COURSES[p.cours.quoi](p, p.cours); p.cours = null; p.porte = null; p.etiq = null; p.mode = 'debout'; yield; continue; }
    const but = veut(p);
    if (p.lieu !== but) { yield* lever(p); if (!p.place || p.place.quoi !== but) rendre(p); p.lieu = 'route'; p.mode = 'debout'; p.porte = null; const tant = () => !p.part && !p.courses.length && veut(p) === but; let la = false;
      if (but === 'salle') la = yield* asseoir(p, salle(p.id).siege, tant);
      else if (but === 'cafe') { const c = salle('#cafe'); p.etiq = ['port', T('Break')]; la = yield* aller(p, c.comptoir.x+(p.n%3)*.5, c.comptoir.z, { tant }); p.etiq = null; if (la) { yield* tourner(p, Math.PI); p.mode = 'cafe'; yield* attendre(p, 1.8, tant); p.porte = 'tasse'; p.mode = 'debout'; la = yield* asseoir(p, place(p, 'cafe'), tant); } }
      else if (but === 'lits') { const q = place(p, 'lits'); p.etiq = ['port', T('Off to bed')]; la = yield* EQUIPAGE.approche(p, q, tant); p.etiq = null; if (la) la = yield* EQUIPAGE.monte(p, q, tant); }
      else { const q = place(p, 'bureau'); la = yield* aller(p, q.x, q.z, { tant }); if (la) yield* tourner(p, q.r); }
      p.etiq = null; if (la) { p.lieu = but; pause = 6+p.al()*6; } yield; continue; }
    // on the spot
    const e = sess(p.id), s = salle(p.id); if (!e || !s) { yield; continue; }
    pause -= p.dt; const c = (p.t+p.n*3.1) % 17;
    if (but === 'cafe') { p.mode = 'boit'; p.porte = 'tasse'; const v = voisin(p); if (v && c > 9) { p.regard = vers(p, v.x, v.z); if (c > 11 && c < 13.5) p.mode = 'parle', p.porte = null; } else p.regard = c > 5 && c < 7 ? .5 : 0; }
    else if (but === 'lits') EQUIPAGE.dort(p);
    else if (but === 'bureau') { p.mode = 'attend'; const b = salle('#bureau').siege; p.regard = c < 9 ? vers(p, b.x, b.z)*.8 : c < 12 ? -.5 : .35; }
    else if (e.etat === 'calcul') { const st = calculDe(e); p.porte = null; if (st < 0) { p.mode = c < 11 ? 'pense' : 'tape'; p.regard = c < 4 ? -.7 : c < 8 ? .25 : 0; } else if (c < 7.5) { p.mode = 'detente'; p.regard = c < 3 ? -.75 : .15; } else if (c < 13) { p.mode = 'boit'; p.porte = 'tasse'; p.regard = 0; } else { p.mode = 'tape'; p.regard = 0; } }
    else { p.mode = 'tape'; p.porte = null; p.regard = c > 6 && c < 7.6 ? (c < 6.8 ? .6 : -.6) : 0;
      if (pause < 0 && Object.values(robots).some(r => r.id === p.id && r.lieu === 'route')) pause = 1.5;
      if (pause < 0 && !pcPris) { pause = 9+p.al()*9; const tant = () => !p.part && !p.courses.length && veut(p) === 'salle', rob = Object.values(robots).filter(r => r.id === p.id && !r.part && r.lieu === 'poste'); yield* lever(p); p.lieu = 'balade';
        if (rob.length && p.al() < .6) { const r = rob[Math.floor(p.al()*rob.length)], q = aCote(r, p) || s.visite; if (yield* aller(p, q.x, q.z, { tant })) { yield* tourner(p, Math.atan2(r.x-p.x, r.z-p.z)); p.mode = 'parle'; r.ecoute = 2.6; yield* attendre(p, 2.6, tant); } }
        else if (yield* aller(p, s.tableau.x, s.tableau.z, { tant })) { yield* tourner(p, s.tableau.r); p.mode = 'dessine'; yield* attendre(p, 3.6, tant); }
        p.mode = 'debout'; } }
    yield;
  }
}
function aCote(q, p) { let m = 1e9, r = null; for (let i = 0; i < 12; i++) { const a = i*Math.PI/6, x = q.x+Math.sin(a)*.85, z = q.z+Math.cos(a)*.85; if (!libre(x, z) || !libre(x+.15, z) || !libre(x-.15, z)) continue; const d = Math.hypot(x-p.x, z-p.z); if (d < m) { m = d; r = { x, z }; } } return r; } // a free spot right next to someone
function voisin(p) { let m = 2.4, r = null; for (const q of persos) if (q !== p && q.genre === 'humain' && q.vue && q.lieu === 'cafe') { const d = Math.hypot(q.x-p.x, q.z-p.z); if (d < m) { m = d; r = q; } } return r; }

// Errands of a dev: at most three waiting, the latest ones. A started errand is finished, even if rooms move meanwhile.
const COURSES = {
  *note(p, c) { yield* NOTES.depose(p, c); },
  *message(p, c) { const s = salle(c.vers), tant = () => !p.part; if (!s || c.remis) return; p.porte = 'dossier'; p.etiq = ['port', T('Message')]; yield* attendre(p, .3);
    const d = devs[c.vers], la = d && d.vue && !d.part, chez = la && d.lieu === 'salle', q = chez ? s.visite : la && d.couchette ? { x: d.couchette.ax, z: d.couchette.az } : la && (d.lieu === 'cafe' || d.lieu === 'bureau') && aCote(d, p) || s.passage; if (!(yield* aller(p, q.x, q.z, { v: 1.8, tant }))) return;
    const f = devs[c.vers]; yield* tourner(p, f && Math.hypot(f.x-p.x, f.z-p.z) < 3 ? Math.atan2(f.x-p.x, f.z-p.z) : q.r || 0); p.mode = 'parle'; p.etiq = null; c.remis = true; bulle(p, c.texte, 'mot', 4.2); if (f && Math.hypot(f.x-p.x, f.z-p.z) < 3) { f.ecoute = 4; f.vu = p; } yield* attendre(p, 1.6); p.porte = null; yield* attendre(p, 2.4, tant); if (f && f.vu === p) bulle(f, T('Got it!'), 'ok', 1.6); yield* attendre(p, .9, tant); p.mode = 'debout'; },
  *caisse(p, c) { const a = salle('#archives'), t = a.depot, tant = () => !p.part; if (c.remis) return; p.porte = 'caisse'; p.etiq = [c.bon ? 'caisse' : 'caisse rate', abrege(c.titre, 40)]; p.teinteCaisse = c.bon ? 0x6cc28a : 0xe0954a; yield* attendre(p, .3); if (!(yield* aller(p, t.x, t.z, { v: 1.7, tant }))) return; yield* tourner(p, t.r); p.mode = 'pose'; yield* attendre(p, .45); p.porte = null; p.etiq = null; c.remis = true; a.colis = { c: p.teinteCaisse }; bulle(p, c.bon ? T('Done') : T('Check this'), c.bon ? 'ok' : 'caisse rate', 2.2); yield* attendre(p, 1, tant); p.mode = 'debout'; }
};
function envoie(p, c) { if (!p || p.part) return false; p.courses.push(c); while (p.courses.length > 3) p.courses.shift(); return true; }
// Crates still on their way: they are not on the shelves
function enTransit(ar) { let n = ar.colis ? 1 : 0; for (const p of persos) { if (p.cours && p.cours.quoi === 'caisse' && !p.cours.remis) n++; if (p.courses) for (const c of p.courses) if (c.quoi === 'caisse') n++; } if (archiviste && archiviste.porte === 'caisse') n++; return n; }

const posteDe = p => { const s = salle(p.id); return s && s.postes ? s.postes[p.ip] : null; };
function* vieRobot(p) {
  let pause = 5+p.al()*9;
  for (;;) {
    if (p.part) { const tant = () => p.part; if (p.lieu === 'poste') { p.mode = 'parle'; bulle(p, T('All done!'), 'ok', 1.6); yield* attendre(p, 1.1, tant); } p.mode = 'debout'; p.lieu = 'route'; p.libere = true; p.etiq = ['caisse', T('Agent done')]; yield* rentrerAuSas(p, tant); if (p.fini) return; p.etiq = null; p.libere = false; yield; continue; }
    if (p.arrive) { const tant = () => !p.part; yield* sortirDuSas(p); p.regard = .6; p.mode = 'parle'; bulle(p, T('Hello!'), 'ok', 2.4); yield* attendre(p, .9, tant); p.regard = 0; p.mode = 'debout'; p.arrive = 0; p.etiq = ['port', T('New agent')]; yield; continue; }
    const q = posteDe(p), s = salle(p.id); if (!q) { yield; continue; } const tant = () => !p.part;
    if (p.lieu !== 'poste') { p.lieu = 'route'; p.mode = 'debout'; const la = yield* aller(p, q.x, q.z, { tant }); p.etiq = null; if (la) { yield* tourner(p, q.r); p.lieu = 'poste'; } yield; continue; }
    p.mode = p.ecoute > 0 ? 'parle' : 'tape'; if (p.ecoute > 0) p.ecoute -= p.dt; const c = (p.t+p.n*2.3) % 11; p.regard = c < 1 ? .7 : c > 6 && c < 6.9 ? -.7 : 0; pause -= p.dt;
    if (pause < 0 && (pcPris || Object.values(robots).some(r => r !== p && r.id === p.id && r.lieu === 'route') || (devs[p.id] && devs[p.id].lieu === 'balade'))) pause = 1.5+p.al()*2;
    if (pause < 0 && !(p.ecoute > 0)) { pause = 8+p.al()*10; const o = p.al(); p.lieu = 'route'; p.mode = 'debout'; let la;
      if (o < .4 && s.devant) { la = yield* aller(p, s.devant.x+p.al()*s.devant.dx, s.devant.z, { tant }); if (la) { yield* tourner(p, s.devant.r); p.mode = 'pose'; } } else if (o < .75) { la = yield* aller(p, s.tableau.bx, s.tableau.bz, { tant }); if (la) { yield* tourner(p, s.tableau.r); p.mode = 'dessine'; } } else { la = yield* aller(p, s.visite.x, s.visite.z, { tant }); if (la) { yield* tourner(p, s.visite.r); p.mode = 'parle'; const d = devs[p.id]; if (d && d.lieu === 'salle') { d.ecoute = 2; d.vu = p; } } }
      if (la) yield* attendre(p, 2.4, tant); p.mode = 'debout'; }
    yield; }
}
function* vieMoi(p) { const b = salle('#bureau'); for (;;) { const tant = () => !p.part;
  if (p.part) { yield* lever(p); p.lieu = 'route'; if (yield* aller(p, b.entree.x, b.entree.z, { tant: () => p.part })) { yield* aller(p, b.entree.x, -.75, { v: 1.4 }); p.fini = true; return; } }
  else if (p.lieu !== 'poste') { if (!p.lieu) { p.x = b.entree.x; p.z = -.75; p.r = 0; p.lieu = 'route'; yield* aller(p, p.x, b.entree.z, { v: 1.4 }); } if (yield* asseoir(p, b.siege, tant)) p.lieu = 'poste'; }
  else { p.mode = 'tape'; const c = p.t % 9; p.regard = c > 6 ? .5 : 0; }
  yield; } }
function* vieArchiviste(p) { const s = salle('#archives'); let i = Math.floor(p.al()*4); for (;;) { if (p.porte === 'caisse' || s.colis) { if (p.porte !== 'caisse') { yield* aller(p, s.depot.x, s.depot.z); yield* tourner(p, 0); p.mode = 'pose'; yield* attendre(p, .5); if (s.colis) { p.teinteCaisse = s.colis.c; s.colis = null; p.porte = 'caisse'; } } if (p.porte === 'caisse') { const q = s.rond[1]; p.mode = 'debout'; yield* aller(p, q.x, q.z, { v: 1.2 }); yield* tourner(p, q.r); p.mode = 'pose'; yield* attendre(p, .6); p.porte = null; } p.mode = 'debout'; }
    const q = s.rond[i++ % s.rond.length]; yield* aller(p, q.x, q.z, { v: 1.1 }); yield* tourner(p, q.r, 5); p.mode = i % 2 ? 'dessine' : 'tape'; yield* attendre(p, 3+p.al()*4, () => !s.colis); p.mode = 'debout'; yield; } }
function* vieAspi(p) { for (;;) { const x = .8+p.al()*(PLAN.L-2), z = PLAN.zc+(p.al()-.5)*1.3; yield* aller(p, x, z, { v: .8 }); yield* attendre(p, .5+p.al()); } }
const VIES = { humain: p => p === moi || p.id === '#moi' ? vieMoi(p) : vieDev(p), robot: p => p.id === '#archives' ? vieArchiviste(p) : p.id === '#mecano' ? vieMeca(p) : vieRobot(p), aspi: vieAspi };

// A module scene takes over a character: gen, a generator, advances one step per frame instead of its usual life. When finished, or
// when the studio is rebuilt, it resumes its life: if it is no longer in place, the scene will have set p.lieu = 'route'. Returns false if already taken.
function confie(p, gen) { if (!p || p.scene || p.part || p.fini) return false; p.scene = gen; return true; }
function vis(p) { if (!p.scene) return p.vie.next(); let fini = true; try { fini = p.scene.next().done; } catch (e) { console.error('Scene stopped', e); p.lieu = 'route'; } if (fini) { p.scene = null; p.vie = VIES[p.genre](p); } }
let moiToujours = false;                             // true: the user is at the studio even when the computer is not reserved (moments.js)
function ajoute(p) { p.vie = VIES[p.genre](p); persos.push(p); return p; }
function nouveauDev(e) { const p = new Perso('humain', 0, 0, 0, LOOK[e.id]); p.id = e.id; p.courses = []; devs[e.id] = p; return p; }
function nouveauMoi() { moi = new Perso('humain', 0, 0, 0, { haut: 0x24344f, coiffe: 0, peau: 0xefc3a0, cheveu: 0x3a2a20, bas: 0x1d2836, vip: true }); moi.id = '#moi'; return moi; }
// A free desk; failing that, that of a leaving robot: it will be gone before the new one arrives from the airlock
function posteLibre(id) { const la = Object.values(robots).filter(q => q.id === id && !q.libere), pris = l => new Set(l.map(q => q.ip)), a = pris(la), b = pris(la.filter(q => !q.part)), P = [0, 1, 2, 3, 4, 5]; return P.find(i => !a.has(i)) ?? P.find(i => !b.has(i)) ?? 5; }
function accordeRobots(direct) { // one robot per agent, six at most per room; those already there keep their spot
  const ici = new Map(), plus = new Map(), moins = new Map(), un = (m, id) => m.set(id, (m.get(id) || 0)+1);
  for (const e of etat.sessions) { if (!salle(e.id)) continue; const la = a => { const r = robots[e.id+'/'+a.id]; return r && !r.libere; }; for (const a of [...e.agents.filter(la), ...e.agents.filter(a => !la(a))].slice(0, MAX_ROBOTS)) ici.set(e.id+'/'+a.id, [e, a]); }
  for (const k in robots) if (!ici.has(k) && !robots[k].part) { robots[k].part = true; un(moins, robots[k].id); }   // first those leaving: their desks become free
  for (const [k, [e, a]] of ici) { let r = robots[k];
    if (r && !r.libere) { if (r.part && Object.values(robots).some(q => q !== r && q.id === r.id && q.ip === r.ip && !q.part)) { r.ip = posteLibre(r.id); r.lieu = 'route'; } r.part = false; r.agent = a; continue; }
    const ip = posteLibre(e.id), q = salle(e.id).postes[ip];
    r = new Perso('robot', q.x, q.z, q.r, { haut: LOOK[e.id].haut }); r.id = e.id; r.ip = ip; r.agent = a; if (direct) r.lieu = 'poste'; else { r.arrive = 1; r.lieu = 'route'; r.x = SAS-1.5; r.z = PLAN.zc; } robots[k] = r; ajoute(r); un(plus, e.id); }
  return [plus, moins];
}
function repeuple() { // each directly where it should be: at opening, or when coming back from a pause
  persos.length = 0; for (const o of [devs, robots]) for (const k in o) delete o[k]; moi = null; sasLibre = 0; pcPris = etat.pc.reserve; pcDoux = pcPris ? 1 : 0; const a = salle('#archives'); a.colis = null;
  for (const e of etat.sessions) if (!e.sansDev && salle(e.id)) { const p = nouveauDev(e); installe(p, lieuVoulu(e)); ajoute(p); }
  accordeRobots(true); if (pcPris || moiToujours) { ajoute(nouveauMoi()); moi.lieu = 'poste'; poseEn(moi, salle('#bureau').siege); }
  archiviste = new Perso('robot', a.rond[0].x, a.rond[0].z, a.rond[0].r, { haut: 0x5b8cc0, corps: 0xd9c9a0, archiviste: true, oeil: 0xffe08a }); archiviste.id = '#archives'; ajoute(archiviste);
  aspi = new Perso('aspi', PLAN.L*.6, PLAN.zc, 0, {}); ajoute(aspi);
  for (let i = 0; i < 20; i++) for (const p of persos) if (p.genre === 'humain') poseHumain(p, .05); else if (p.genre === 'robot') poseRobot(p, .05);
}
// The studio has just been rebuilt: each one gets back its spot, or the place in the corridor where it was
function reloge(avant) {
  const porte = (x, z) => { if (x < 0 && z < PROF+COULOIR+.3) return [x, z]; const s = avant.salles.find(q => x >= q.x && x < q.x+q.l && z >= q.z && z <= q.z+q.p), q = s && salle(s.id); let r;
    if (avant.coursive(x, z)) r = [PLAN.pont.xp+x-avant.pont.xp, z]; else if (q && q.haut === s.haut) r = [x-s.x < s.l/2 ? q.x+x-s.x : q.x+q.l-(s.x+s.l-x), z]; else if (q) r = [q.passage.x, q.passage.z]; else r = [borne(x*PLAN.L/avant.L, .4, PLAN.L-1), s ? PLAN.zc : z]; const [i, j] = procheLibre(...r); return libre(...r) ? r : [G.x+(i+.5)*G.c, G.z+(j+.5)*G.c]; };
  const va = avant.de('#archives'); if (va) salle('#archives').colis = va.colis;
  for (const p of persos) { const lieu = p.lieu; p.ox = p.oz = p.ex = p.ez = p.v = 0; if (p.couchette) { p.x = p.couchette.ax; p.z = p.couchette.az; } p.siege = p.couchette = null;
    if (p.id === '#moi') { if (lieu === 'poste' && !p.part) poseEn(p, salle('#bureau').siege); else { p.assis = 0; const b = avant.de('#bureau'), q = salle('#bureau'); if (p.z < PROF && p.x > b.x && p.x < b.x+b.l) p.x = q.x+q.l-(b.x+b.l-p.x); else [p.x, p.z] = porte(p.x, p.z); } }
    else if (p.genre === 'humain' && !p.part && !p.arrive && ['salle', 'cafe', 'lits', 'bureau'].includes(lieu) && (lieu !== 'salle' || salle(p.id))) { const g = [p.porte, p.etiq]; installe(p, lieu); [p.porte, p.etiq] = g; }
    else if (p.genre === 'robot' && lieu === 'poste' && posteDe(p)) { const q = posteDe(p); p.x = q.x; p.z = q.z; p.r = q.r; }
    else { p.assis = 0; [p.x, p.z] = porte(p.x, p.z); if (p.genre === 'humain' || p.id !== '#archives') p.lieu = 'route'; }
    p.scene = null; p.vie = VIES[p.genre](p); }
}
// What the screens of a room show follows what the session, or the agent, is doing
// 0 code · 1 curves · 2 plan · 3 page · 4 map · 5 image · 6 alert · 7 game
const MONTRE = [[/image|photo|draw|sketch|mockup|model|video|colou?r|dessin|maquette|mod\u00e8le|vid\u00e9o|couleur/i, 5], [/test|comput|calculat|measur|monitor|compar|simul|statist|benchmark|essai|calcul|mesure|surveille/i, 1], [/\bread|review|search|page|document|site|message|question|summar|brief|\blit\b|relit|lecture|cherche|r\u00e9sum|consigne/i, 3]];
const montre = g => (MONTRE.find(([m]) => m.test(g)) || [0, 0])[1];
function majEcrans() {
  for (const e of ecrans) { const s = sess(e.salle.id); if (!s) continue;
    if (e.poste === 'dev') { const t = s.etat === 'calcul' ? 1 : montre(s.geste); e.type = e.role === 0 ? s.travaux.some(bloqueT) ? 6 : t : e.role === 1 ? t === 1 ? 0 : s.travaux.length ? 1 : t === 3 ? 0 : 3 : e.salle.amen.nom === 'pilotage' ? 4 : 2; }
    else if (typeof e.poste === 'number') { const r = Object.values(robots).find(q => q.id === s.id && q.ip === e.poste && !q.part); if (r) e.type = montre(r.agent.geste); } }
}
function pas(dt) {
  temps += dt; if (FICTIF && EXEMPLE.pas(dt)) recu(EXEMPLE.lire()); pasPC(dt);
  pcDoux += ((pcPris ? 1 : 0)-pcDoux)*(1-Math.exp(-dt*2.5)); const allure = 1-.62*pcDoux;
  for (const p of persos) if (p.part && p.arrive && p.x < SAS-.9 && p.z < PROF+COULOIR+.3) p.fini = true;   // sent back before leaving the airlock: nobody saw it
  for (const p of persos) { if (p.fini) continue; const lent = p === moi ? 1 : allure; p.lent = p.genre === 'robot' ? mel(1, .55, pcDoux) : 1; p.dt = dt; vis(p); p.t += dt*(p.genre === 'robot' ? lent : p === moi || p.lieu === 'cafe' || p.lieu === 'lits' ? 1 : mel(1, .6, pcDoux));
    if (p.genre === 'humain') { if (p.ecoute > 0 && p.vu && p.v < .05) { p.ecoute -= dt; p.regard = vers(p, p.vu.x, p.vu.z); p.mode = p.assis ? 'parle' : p.mode; if (p.porte === 'tasse') p.porte = null; } else if (p.ecoute > 0) p.ecoute -= dt; poseHumain(p, dt); } else if (p.genre === 'robot') poseRobot(p, dt); if (p.bulle && p.bulle.fin < temps) p.bulle = null; }
  for (let i = persos.length-1; i >= 0; i--) if (persos[i].fini) { const p = persos[i]; persos.splice(i, 1); for (const o of [robots, devs]) for (const k in o) if (o[k] === p) delete o[k]; if (p === moi) moi = null; }
  // step aside a little when passing too close
  for (const p of persos) { if (p.genre === 'aspi') continue; let sx = 0, sz = 0; if (!p.siege && p.vue) for (const q of persos) { if (q === p || !q.vue || q.genre === 'aspi') continue; const dx = p.x+p.ox-q.x-q.ox-q.ex, dz = p.z+p.oz-q.z-q.oz-q.ez, d = Math.hypot(dx, dz); if (d > .8) continue; const f = (.8-d)*(p.v > .1 ? 1.1 : .35), n = d > .05 ? d : 1; sx += (d > .05 ? dx/n : Math.cos(p.n))*f; sz += (d > .05 ? dz/n : Math.sin(p.n))*f; }
    const l = Math.hypot(sx, sz); if (l > .4) { sx *= .4/l; sz *= .4/l; } if (l && !libre(p.x+p.ox+sx, p.z+p.oz+sz)) { if (libre(p.x+p.ox+sx, p.z+p.oz)) sz = 0; else if (libre(p.x+p.ox, p.z+p.oz+sz)) sx = 0; else sx = sz = 0; } const k = 1-Math.exp(-dt*7); p.ex += (sx-p.ex)*k; p.ez += (sz-p.ez)*k; if (!p.siege && Math.abs(p.ox+p.ex)+Math.abs(p.oz+p.ez) > .02 && !alAise(p.x+p.ox+p.ex, p.z+p.oz+p.ez)) { const f = Math.exp(-dt*9); p.ex *= f; p.ez *= f; p.ox *= f; p.oz *= f; } }
  for (const po of portes) { const pres = persos.some(p => ouverte(po, p)); po.o += ((pres ? 1 : 0)-po.o)*(1-Math.exp(-dt*(pres ? 9 : 4))); }
  for (const a of armoires) { const c = calculDe(sess(a.salle.id)); a.vit = (a.vit ?? Math.max(0, c)*13) + (Math.max(0, c)*13*allure-(a.vit||0))*(1-Math.exp(-dt*1.5)); a.ph += a.vit*dt; }
  for (const e of ecrans) { const s = e.salle, S = sess(s.id); let on = 0; if (e.poste === 'moi') on = pcPris || moi && moi.lieu === 'poste' ? 1 : 0; else if (e.poste === 'arch') on = .8; else if (S) { if (e.poste === 'dev') { const d = devs[s.id]; on = d && d.lieu === 'salle' ? 1 : S.etat === 'travail' || S.etat === 'calcul' ? .55 : 0; } else on = Object.values(robots).some(r => r.id === s.id && !r.part && r.ip === e.poste && r.lieu !== 'route') ? 1 : 0; on *= 1-.35*pcDoux; } e.on += (on-e.on)*(1-Math.exp(-dt*5)); }
  modules('pas', dt); grains.pas(dt);
}

// ───────────────────────── Everything that moves, to draw ─────────────────────────
const TON = { travail: 0x6cc28a, calcul: 0x5aa9f0, attend: 0xff9d3c, repos: 0x51627a };
const LUEURS = [0x5fb8ff, 0x5fe0b0, 0xffc870, 0xcfe0f0, 0x5fb8ff, 0x9fc8ff, 0xff9d3c, 0x7fc8ff];
function dessineVivant() {
  vivant.vide(); halos.length = 0; taches.length = 0; bulles.length = 0; videPassages(); const t = temps, allure = 1-.62*pcDoux;
  for (const p of persos) { if (!p.vue) continue; if (p.dessin) p.dessin(p); else if (p.genre === 'humain') dessHumain(p); else if (p.genre === 'robot') dessRobot(p); else dessAspirateur(p); if (p.x > PLAN.X0-.2 && p.z > PLAN.N-.1) taches.push([p.x+p.ox+p.ex, p.z+p.oz+p.ez, .034, p.genre === 'aspi' ? .36 : p.assis > .5 ? .5 : .40]); }
  for (const po of portes) { const o = po.o*po.dl*.94; for (const k of [-1, 1]) { const larg = po.dl; if (po.sas) V.boite(ID, po.x, .02, po.z+k*(larg/2+o), .12, po.hs, larg, .03, k < 0 ? 0xc9d2db : 0xd6dee6); else PORTES.battant(po, k); } }
  for (const v of voyants) { const s = v.salle, e = s && sess(s.id); let c = 0x7fb4e8, k = .55; if (v.genre === 'sas') { const o = portes.find(p => p.sas).o; c = o > .1 ? 0x6cf09a : 0xff9d3c; k = 1; } else if (e) { const st = calculDe(e) < 0; c = st ? 0xff7a28 : TON[e.etat]; k = e.etat === 'repos' ? .30 : e.etat === 'attend' || st ? .55+.45*Math.sin(t*4) : .95; } else if (!s) k = .75; else { c = s.genre === 'machines' ? PC.fond > .5 ? 0xff8a3c : 0x5ad0ff : s.genre === 'quartiers' ? 0x9aa6f0 : s.genre === 'bureau' ? 0xf0c860 : s.genre === 'cafe' ? 0xffb86a : s.genre === 'equipage' ? 0x7fd0c0 : s.genre === 'eteint' ? 0x31415c : 0x7fb4e8; k = s.genre === 'eteint' ? .25 : .75; }
    V.b.met(v.m, v.l/2, v.h/2, v.p/2, .01, c, Math.max(.05, k)); if (v.genre === 'porte' && v.p > .05) continue; const q = [v.m[9], v.m[10], v.m[11]]; if (v.genre === 'bord') { const n = Math.max(1, Math.round(v.l/.7)); if (k > .3) for (let i = 0; i < n; i++) halo([q[0]-v.l/2+(i+.5)*v.l/n, q[1], q[2]], .5, c, .10*k); } else halo(q, .55, c, .28*k); }
  dessineVies(t, dtVu); dessineDehors(t); if (!reduit) for (const v of ROUTES) dessinePassant(v, t); modules('dessine', t);
  for (const e of ecrans) { const vit = .5+allure; V.b.met(e.m, e.l/2, e.h/2, .012, .006, 0x101820, e.on > .03 ? e.on : 0, 0, 2, e.type+8*(e.rang??=ecrans.indexOf(e)), vit); if (e.on > .1) halo(e.c, .35+e.l*.45, LUEURS[e.type], .16*e.on); }
  for (const a of armoires) { const e = sess(a.salle.id), c = calculDe(e), actif = c > 0 ? c*(1-.75*pcDoux) : c; V.b.met(a.m, a.l/2, a.h/2, .012, .006, 0x0c1118, 0, 0, 3, actif || -.01, a.k*3.3+empreinte(a.salle.id)%50); const h = a.haut; V.cyl(ID, h[0], h[1]+.0, h[2], .26, .05, .015, 0x3a4553, { mat: 4, p1: a.ph }); if (c > 0) halo(a.dev, .95, 0x4dffb0, .13*actif*(1+.25*Math.sin(t*7+a.k*2))); else if (c < 0 && a.k === 0) { const k = .5+.5*Math.sin(t*5); V.cyl(ID, h[0]+.22, h[1]+.03, h[2]+.2, .07, .16, .04, 0xff8a24, { e: .25+.95*k }); halo([h[0]+.22, h[1]+.14, h[2]+.2], .95, 0xff8a24, .55*k); } }
  // archives: stored crates and the parcel just dropped
  const ar = salle('#archives'); { const F = etat.finis, n = ar.caisses.length, base = Math.min(9, Math.max(3, n-F.length)), nb = Math.min(n, Math.max(0, base+F.length-enTransit(ar))), saut = Math.max(0, base+F.length-n); // oldest first: nothing moves when a crate is added
    for (let i = 0; i < nb; i++) { const f = i < base ? null : F[F.length-1-saut-(i-base)]; caisseEn(V, ar.caisses[i], f ? (f.bon ? 0x6cc28a : 0xe0954a) : [0x5b8cc0, 0x8a9bb0, 0xb99a6a][i%3], .92); } if (ar.colis) caisseEn(V, TR(ID, ar.depot.px, ar.depot.py, ar.depot.pz), ar.colis.c, .95); }
  const no = PLAN.salles.find(s => s.genre === 'eteint'); if (no) no.capsules.forEach((c, i) => { const k = .25+.55*Math.max(0, Math.sin(t*.9+i*1.7)); V.boite(ID, c[0], c[1], c[2], .06, .03, .04, .01, 0x6fb4ff, { e: k }); halo(c, .22, 0x6fb4ff, .35*k); });
  for (const f of fixes3) { const k = Math.max(0, Math.sin(t*2.1+f.p[0])); halo(f.p, .55, f.c, .6*k*k); }
}

// ───────────────────────── Interface ─────────────────────────
const $ = id => document.getElementById(id), plan = $('plan'), fige = FICTIF && PARAM.has('fige'); if (fige) document.body.classList.add('fige');
const ech = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); const hexa = n => '#'+n.toString(16).padStart(6, '0');
const MOTS = { get travail() { return T('Working'); }, get calcul() { return T('Running'); }, get attend() { return T('Waiting for you'); }, get repos() { return T('Idle'); } };
let vuL = 0, vuH = 0, vuR = 0, largEti = 0, ratio = 1, reduit = false, bandeau = FICTIF && PARAM.has('reduit'), ouvert = null, survol = null, camBouge = true, muet = false, aDessiner = 0, listeOuverte = PARAM.has('liste') || garde.lit('liste') === true;
// No drawing when nobody is watching: hidden page, game running, silent server
let guideOuvert = false;   // guide.js: the studio rests behind it
const VITRINE = FICTIF && PARAM.get('vitrine'); if (VITRINE) document.body.classList.add('vitrine');   // the demonstration of the guide (guide.js): a room, or '*' for the whole station
const dort = () => !PLAN || document.hidden || etat.enJeu || muet || guideOuvert;
const pct = f => T`${Math.floor(f*100+.001)}%`, s_ = n => n > 1 || (n === 0 && LANG.code !== 'fr') ? 's' : '';   // plural mark: zero is singular in French, plural in English
const bloqueT = t => !!t && t.couleur === 'alerte';
const travailDe = e => e.travaux[0] || null;
const teinte = (e, t) => bloqueT(t) ? 'alerte' : e.sansDev && e.etat === 'repos' ? 'calcul' : e.etat;
const quandFin = t => t.fin ? (t.calculee ? '≈ ' : '')+t.fin : '';
const finDe = t => t.depasse ? T('overdue') : t.fin ? T`ends ${quandFin(t)}` : '';
const jauge = t => t.fraction === null ? '<div class="jauge floue"><i></i></div>' : `<div class="jauge"><i data-w="${(t.fraction*100).toFixed(1)}"></i></div>`;
// No style attribute in the text: widths and colours are set afterwards, one by one (the page stays under a strict rule)
function habille(el) { for (const i of el.querySelectorAll('[data-w]')) i.style.width = i.dataset.w+'%'; for (const i of el.querySelectorAll('[data-f]')) i.style.background = i.dataset.f; }
function metHTML(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; habille(el); return true; } return false; }

// Labels: one per room, kept as long as the room exists
const etiquettes = new Map();
function poseEtiquettes() {
  for (const s of PLAN.salles) { let d = etiquettes.get(s.id); if (!d) { d = document.createElement('div'); d.className = 'eti'+(s.genre === 'session' ? '' : ' petite'); d.onclick = () => ouvre(s.id); d.onmouseenter = () => { survol = salle(s.id) || null; }; d.onmouseleave = () => { survol = null; }; plan.appendChild(d); etiquettes.set(s.id, d); } s.eti = d; s.hEti = 0; d.classList.toggle('vue', s.id === ouvert); }
  for (const [id, d] of etiquettes) if (!PLAN.de(id)) { d.remove(); etiquettes.delete(id); }
}
function etiquetteSession(e) {
  const t = travailDe(e), st = bloqueT(t), na = e.agents.length, plus = e.travaux.length-1; let h = `<div class="in"><div class="nom"><i class="past" data-f="${hexa(LOOK[e.id].haut)}"></i><span>${ech(e.nom)}</span></div>`;
  if (t) { const fin = finDe(t), genre = e.etat === 'calcul' ? T('Running')+' · ' : e.etat === 'travail' ? T('Working')+' · ' : '', droite = e.etat === 'attend' ? T('Needs you') : st ? T('Stalled') : fin ? `<s>${genre.length+fin.length > (plus ? 19 : 23) ? '' : genre}${quandFin(t).length > 9 && !t.depasse ? ech(fin.slice(0, fin.length-quandFin(t).length))+'</s>'+ech(quandFin(t).replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*day /i, '$1 ').replace(/(lun|mar|mer|jeu|ven|sam|dim)[a-z]*(?:di|che) /, '$1. ')) : '</s>'+ech(fin)}` : MOTS[e.etat];
    h += `<div class="av"><span class="pc${t.fraction === null ? ' mot' : ''}">${t.fraction === null ? T('In progress') : pct(t.fraction)}${plus ? `<em${e.travaux.slice(1).some(bloqueT) ? ` class="al" title="${T('Another task is stalled')}"` : ''}>+${plus}</em>` : ''}</span><span>${droite}</span></div>${jauge(t)}`; }
  else { const q = e.etat === 'repos' && !NOTES.panne && NOTES.de(e.id); h += `<div class="et">${q ? `<span class="fini${q.erreur ? ' rate' : ''}">${q.erreur ? T('! Error') : T('✓ Finished')}</span>` : `<span>${MOTS[e.etat]}</span>`}<span>${na ? T`${na} agent${s_(na)}` : e.depuis ? T`for ${ech(e.depuis)}` : ''}</span></div>`; }
  return h+'</div>'+(GOURMANDE.panne ? '' : GOURMANDE.mention(e));
}
function majEtiquettes() {
  const E = etat.sessions.filter(e => !e.sansDev), n = k => E.filter(e => e.etat === k).length;
  for (const s of PLAN.salles) {
    if (s.genre === 'session') { const e = sess(s.id); if (!e) continue; const t = travailDe(e); s.eti.className = `eti c-${teinte(e, t)}${e.etat === 'attend' ? ' attend' : ''}${bloqueT(t) ? ' arret' : ''}${s.id === ouvert ? ' vue' : ''}${!GOURMANDE.panne && GOURMANDE.mention(e) ? ' fortes' : ''}`; if (metHTML(s.eti, etiquetteSession(e))) s.hEti = 0; }
    else { const a = n('attend'), r = E.filter(e => lieuVoulu(e) === 'cafe').length, l = E.filter(e => lieuVoulu(e) === 'lits').length, f = etat.finis.length, z = etat.eteintes.length, m = NOTES.panne ? 0 : NOTES.toutes().length; const h = { machines: () => `${T('Engine room')}<span>${{ tranquille: T('idling'), normal: T('normal load'), charge: T('busy'), fond: T('full power') }[etat.pc.regime]}</span>`, quartiers: () => `${T('Your quarters')}${etat.pc.present ? '' : `<span>${T('away')}</span>`}`, equipage: () => `${T('Crew quarters')}<span>${l ? T`${l} in bed` : T('nobody')}</span>`, bureau: () => `${T('Your desk')}${a ? `<b>${a > 1 ? T`${a} need you` : T`${a} needs you`}</b>` : ''}${m ? `<b class="fini">${m > 1 ? T`${m} notes` : T`${m} note`}</b>` : ''}`, cafe: () => `${T('Cafeteria')}<span>${r ? T`${r} idle` : T('nobody')}</span>`, archives: () => `${T('Archives')}<span>${f ? f > 1 ? T`${f} finished tasks` : T`${f} finished task` : T('empty')}</span>`, eteint: () => T`${z} sleeping session${s_(z)}`+`<span>${T('view')}</span>` }[s.genre](); if (metHTML(s.eti, `<div class="in">${h}</div>`)) s.hEti = 0; }
  }
  metHTML($('compte'), E.length ? [['travail', T('working'), T('working')], ['calcul', T('running'), T('running')], ['attend', T('needs you'), T('need you')], ['repos', T('idle'), T('idle')]].filter(([k]) => n(k)).map(([k, a, b]) => `<span class="c-${k}"><b>${n(k)}</b> ${n(k) > 1 ? b : a}</span>`).join('') : `<span class="c-repos">${T('No active session')}</span>`);
  metHTML($('heure'), ech(etat.heure));
  majPC(); majGauche(); if (ouvert) remplitFiche(); if (reduit) { cadreMini(); majMini(); } camBouge = true;
}

// On the left: the list of all progress (collapsible), then what needs a look
const alertes = () => etat.sessions.flatMap(e => { const r = []; if (e.etat === 'attend' && !e.sansDev) r.push({ id: e.id, genre: '?', titre: e.nom, detail: e.question ? abrege(e.question.replace(/\s+/g, ' '), 130) : e.depuis ? T`Waiting for you for ${e.depuis}` : MOTS.attend }); for (const t of e.travaux) if (bloqueT(t) && !(e.etat === 'attend' && !e.sansDev)) r.push({ id: e.id, genre: '!', titre: t.titre, detail: t.pourquoi || T('Stalled') }); return r; }).sort((a, b) => (b.genre === '?')-(a.genre === '?'));
function majGauche() {
  const L = etat.sessions.flatMap(e => e.travaux.map(t => [e, t])), nb = L.length; $('gauche').classList.toggle('ouverte', listeOuverte);
  metHTML($('btliste'), `<span>${T('Progress')}</span><b>${nb}</b><i></i>`); $('btliste').setAttribute('aria-expanded', listeOuverte);
  if (listeOuverte) metHTML($('listein'), (nb ? L.map(([e, t]) => `<div class="li c-${teinte(e, t)}${bloqueT(t) ? ' arret' : ''}" data-s="${ech(e.id)}"><div class="ti">${ech(t.titre)}</div><div class="ou"><i class="past" data-f="${hexa(LOOK[e.id].haut)}"></i><span>${ech(e.nom)}</span></div><div class="av"><span class="pc${t.fraction === null ? ' mot' : ''}">${t.fraction === null ? T('In progress') : pct(t.fraction)}</span><span>${ech(finDe(t))}</span></div>${jauge(t)}${t.pourquoi ? `<div class="pq r-${t.couleur}">${ech(t.pourquoi)}</div>` : ''}</div>`).join('') : `<p class="rien">${T('No task in progress')}</p>`)+`<div class="pied">${etat.caches ? `<span>${etat.caches > 1 ? T`${etat.caches} silent tasks hidden` : T`${etat.caches} silent task hidden`}</span>` : '<span></span>'}<button data-dossier="1">${T('Open folder')}</button></div>`);
  // the list already shows stalled calculations: keep only the awaited answers here
  const al = alertes().filter(a => !listeOuverte || a.genre === '?'), vus = al.slice(0, innerHeight < 800 ? 2 : 4), reste = al.length-vus.length;
  metHTML($('filin'), `<h2>${al.length ? T('To check') : T('Nothing needs you')}</h2>`+vus.map(a => `<div class="al c-alerte" data-s="${ech(a.id)}"><div>${ech(a.titre)}<small>${ech(a.detail)}</small></div></div>`).join('')+(reste > 0 ? `<div class="reste">${T`and ${reste} other${s_(reste)}`}</div>` : '')+(journalVie.length ? `<div class="vie">${journalVie.map(j => `<div${j.entier ? ' class="entier"' : ''} title="${ech(j.texte)}"><time>${ech(j.h)}</time>${ech(j.texte)}</div>`).join('')}</div>` : '')+(etat.avis ? `<div class="avis">${ech(etat.avis)}</div>` : ''));
  if (!listeOuverte && !reduit && !ouvert && !camLibre && !VITRINE && PLAN && $('fil').offsetHeight > filVu+34) recadre();
}
$('filin').onclick = ev => { const a = ev.target.closest('.al'); if (a) ouvre(a.dataset.s); };
$('listein').onclick = async ev => { if (ev.target.closest('[data-dossier]')) return dire(await agir({ quoi: 'dossier' })); const a = ev.target.closest('.li'); if (a) ouvre(a.dataset.s); };
$('btliste').onclick = () => { listeOuverte = !listeOuverte; garde.ecrit('liste', listeOuverte); majGauche(); recadre(); placeRoutes(); };

// Archives, cafeteria: the lower deck is just in front, so their name sits at the back, against the corridor glass, next to the door
function surLaVitre(s, e) {
  const g = s.porte-.75, d = s.l-s.porte-.75, k = s.genre === 'cafe' || d > g ? 1 : -1, b = ecran(s.x+s.porte+k*.80, 1.05, s.z), m = ecran(s.x+s.porte+k*(.75+(k > 0 ? d : g)/2), 1.05, s.z), w = s.lEti*e/2, cx = k > 0 ? Math.max(m[0]/ratio, b[0]/ratio+w) : Math.min(m[0]/ratio, b[0]/ratio-w);   // cafeteria: on the right, the dance floor is behind the other window
  return [cx-s.lEti/2, m[1]/ratio-s.hEti/2];
}
// A bottom session behind the crew quarters: its label sits outside, to the left of the station, or against the glass when another room stands on its left
function aGauche(s, e) { const m = ecran(s.x-.25, .5, s.z+s.p*.55), x = Math.min(m[0], ecran(s.x-.25, 0, s.z+s.p)[0]+14*ratio)/ratio-s.lEti*(1+e)/2-4; s.vitre = s.x > .01 || !ouvert && x+s.lEti*(1-e)/2 < 4; return s.vitre ? surLaVitre(s, e) : [x, m[1]/ratio-s.hEti/2]; }
// A session whose label would fall on the lower deck: how far to push it, to the left or to the right
function ecartDuPont(s, x, y, e) {
  const { x0, x1, z0, z1, xp } = PLAN.pont, k = s.cx < xp ? -1 : 1, X = k < 0 ? x0-.25 : x1+.25, a = ecran(X, 0, z0), b = ecran(X, 0, z1), h = ecran(X, PONT.mur, z0), ry = s.hEti*(1-e)/2, haut = y+ry, bas = y+s.hEti-ry, bord = k < 0 ? x+s.lEti*(1+e)/2 : x+s.lEti*(1-e)/2; if (bas < h[1]/ratio || haut > b[1]/ratio) return 0;
  const en = v => mel(a[0], b[0], borne((v*ratio-a[1])/(b[1]-a[1]), 0, 1))/ratio, lim = k < 0 ? Math.min(en(haut), en(bas)) : Math.max(en(haut), en(bas)); return k < 0 ? Math.min(0, lim-4-bord) : Math.max(0, lim+4-bord);
}
// the session to the right of the desk: its label moves away from the human's quarters, behind
function ecartDesQuartiers(s, x, y, e) {
  const q = salle('#quartiers'), b = salle('#bureau'); if (s.x < b.x+b.l-.1) return 0; const X = q.x+q.l+.2, h = ecran(X, 0, q.z), g = ecran(X, 0, 0), ry = s.hEti*(1-e)/2, en = v => mel(h[0], g[0], borne((v*ratio-h[1])/(g[1]-h[1]), 0, 1))/ratio;
  return Math.max(0, Math.max(en(y+ry), en(y+s.hEti-ry))+4-x-s.lEti*(1-e)/2);
}
function placeEtiquettes() {
  { const l = Math.round(borne(5.9*cam.k/ratio*Math.cos(cam.az)+14, 178, 236)); if (l !== largEti) { largEti = l; plan.style.setProperty('--le', l+'px'); plan.classList.toggle('serre', l < 218); for (const s of PLAN.salles) s.hEti = 0; } }
  const g = $('gauche'), panneaux = [listeOuverte ? $('liste') : $('btliste'), $('fil')].filter(q => q.offsetHeight).map(q => ({ y: g.offsetTop+(q === $('btliste') ? $('liste').offsetTop : q.offsetTop), x: g.offsetLeft+q.offsetWidth, g: g.offsetLeft, h: q.offsetHeight }));
  const petit = cam.k/ratio < 27; for (const s of PLAN.salles) if (!s.hEti) { const f = s.eti.querySelector('.fort'); s.hEti = s.eti.offsetHeight; s.lEti = s.eti.offsetWidth; s.hFort = f ? f.offsetHeight : 0; }   // hFort: the tag of the heaviest session, hanging below
  const e = petit ? Math.max(.72, cam.k/ratio/27) : 1, droite = s => vuL-4-s.lEti*(1+e)/2, gauche = s => 4-s.lEti*(1-e)/2;
  for (const s of PLAN.salles) { const ses = s.genre === 'session'; let x, y; s.vitre = !ses; if (s.haut || s.fond) { const p = ecran(s.genre === 'bureau' ? s.x+(s.l-salle('#quartiers').l)/2 : s.cx, s.fond && pcPris ? 3.45 : 2.46, s.z); x = p[0]/ratio-s.lEti/2; y = p[1]/ratio-s.hEti-4+(ses ? 8 : 0); if (ses) x += ecartDesQuartiers(s, x, y, e); } else { const p = ecran(s.cx, -.30, s.z+s.p+.45); x = p[0]/ratio-s.lEti/2; y = p[1]/ratio+5; if (!ses && !s.pont) [x, y] = surLaVitre(s, e); else if (s.pont) y = Math.min(y, vuH-s.hEti-8); else if (s.cx < PLAN.pont.xp && s.x+s.l > PLAN.pont.x0) [x, y] = aGauche(s, e); else x += ecartDuPont(s, x, y, e); }
    if (!ouvert) { const rx = s.lEti*(1-e)/2, ry = s.hEti*(1-e)/2; // never half under the left panel, nor outside the page: as close as possible, beside or above
      for (const q of [...panneaux].reverse()) if (y+s.hEti-ry+s.hFort*e > q.y-3 && x+rx < q.x+4 && x+s.lEti-rx > q.g) { const dx = q.x+4-x-rx, dy = y+s.hEti-ry+s.hFort*e-q.y+3; if (dy < dx) y -= dy; else x += dx; }
      x = Math.max(gauche(s), Math.min(x, droite(s))); }
    s.xE = x; s.yE = y; }
  // Two neighbouring labels do not overlap: they move apart a little, else at the top the left one goes up and at the bottom the right one goes down
  const place = (rang, sens) => rang.forEach((s, i) => { const libre = s.yE; for (let tour = 0; tour < 2; tour++) { for (let j = i-1; j >= 0; j--) {
    const v = rang[j], dx = (s.xE+s.lEti/2-v.xE-v.lEti/2)*sens, mx = (s.lEti+v.lEti)/2*e+3-dx, my = (s.hEti+v.hEti)/2*e+(sens > 0 ? v : s).hFort*e+3-(s.yE+s.hEti/2-v.yE-v.hEti/2)*sens; if (mx > 0 && my > 0) { if (mx < 46) s.xE += mx*sens; else s.yE += my*sens; } }
      if (sens < 0 || ouvert || tour) break; let pousse = false; // going down, it may have slid under a panel: move aside, then check the neighbours again
      for (const q of panneaux) { const rx = s.lEti*(1-e)/2; if (s.yE+s.hEti*(1+e)/2+s.hFort*e > q.y-3 && s.yE < q.y+q.h && s.xE+rx < q.x+4 && s.xE+s.lEti-rx > q.g) { s.xE = q.x+4-rx; pousse = true; } } if (!pousse) break; }
    const haut = camLibre ? Math.min(libre, 54) : 60; if (sens < 0 && !ouvert && s.yE < haut) { s.yE = haut; // never under the top bar: if there is no more room in height, move aside
      for (let j = i-1; j >= 0; j--) { const v = rang[j], mx = s.xE+(s.lEti+v.lEti)/2*e+3+(s.lEti-v.lEti)/2-v.xE; if (mx > 0 && Math.abs(s.yE+s.hEti/2-v.yE-v.hEti/2) < (s.hEti+v.hEti)/2*e+(s.yE < v.yE ? s : v).hFort*e) s.xE = Math.max(4-s.lEti*(1-e)/2, s.xE-mx); } }
    if (!ouvert) s.xE = Math.max(gauche(s), Math.min(s.xE, droite(s))); });
  const parX = [...PLAN.salles].sort((a, b) => a.cx-b.cx); for (const v of [false, true]) place(parX.filter(s => !s.haut && !s.pont && s.vitre === v), 1); place(parX.filter(s => !s.haut && !s.pont), 1); place(parX.filter(s => s.pont && !s.fond), 1); { const c = $('coin'), bas = parX.filter(s => !s.haut && !s.pont && s.genre === 'session'), s = bas[bas.length-1], v = bas[bas.length-2], d = s ? s.lEti*(1-e)/2 : 0; // the last one at the bottom stays above the buttons
    if (s && c.offsetWidth && s.yE+s.hEti+s.hFort > c.offsetTop && s.xE+s.lEti-d > c.offsetLeft) { s.yE = c.offsetTop-s.hEti-s.hFort-2; if (v && v.yE+v.hEti+v.hFort > s.yE) { const x = v.xE+v.lEti-v.lEti*(1-e)/2-d+3; if (x <= droite(s)) s.xE = Math.max(s.xE, x); else { s.xE = droite(s); v.yE = Math.min(v.yE, s.yE-v.hEti-v.hFort-3); } } } }
  place(parX.filter(s => s.haut || s.fond).reverse(), -1);
  for (const s of PLAN.salles) s.eti.style.transform = `translate(${Math.round(s.xE)}px,${Math.round(s.yE)}px)${petit ? ` scale(${e.toFixed(2)})` : ''}`;
}
// ───────────────────────── Bubbles ─────────────────────────
const bulles = [];                                   // those a module asks for, to repeat at each dessine(t): [kind, text, x, y, z]
const pool = []; let nBul = 0; function bul(classe, texte, x, y, z) { let b = pool[nBul]; if (!b) { b = document.createElement('div'); plan.appendChild(b); pool.push(b); } nBul++; if (b._v !== 1) { b._v = 1; b.hidden = false; } const c = 'bul '+classe; if (b._c !== c || b._t !== texte) { b.className = b._c = c; b.textContent = b._t = texte; b._l = b.offsetWidth; b._hh = b.offsetHeight; } const p = ecran(x, y, z); b.style.transform = `translate(${(p[0]/ratio-b._l/2).toFixed(1)}px,${(p[1]/ratio-b._hh-7).toFixed(1)}px)`; }
function majBulles() { nBul = 0; if (!reduit) { for (const p of persos) { if (!p.vue) continue; const h = p.haut ?? (p.genre === 'robot' ? 1.42 : p.assis > .5 ? 1.68 : 1.86); if (p.bulle) bul(p.bulle.genre, p.bulle.texte, p.x+p.ox+p.ex, h, p.z+p.oz+p.ez); else if (p.id === '#moi') bul('vous', T('You'), p.x, h, p.z); else if (p.etiq) bul(p.etiq[0], p.etiq[1], p.x+p.ox+p.ex, h, p.z+p.oz+p.ez); else if (p.genre === 'humain' && sess(p.id) && sess(p.id).etat === 'attend' && !p.scene && (p.lieu === 'bureau' || p.lieu === 'route')) bul('q', '?', p.x+p.ox+p.ex, h+.05*Math.sin(temps*3+p.n), p.z+p.oz+p.ez); }
    for (const b of bulles) bul(...b);
    for (const s of PLAN.salles) { if (s.genre !== 'session') continue; const e = sess(s.id); if (!e) continue; if (s.armoires && calculDe(e) < 0) { const a = s.armoires[0].haut; s.haut ? bul('q', '!', a[0], .95+.04*Math.sin(temps*3), a[2]+.5) : bul('q', '!', a[0]+.2, a[1]+.42+.04*Math.sin(temps*3), a[2]+.2); }
      if (e.agents.length > MAX_ROBOTS) bul('port', '+'+(e.agents.length-MAX_ROBOTS), s.plus.x, 1.35, s.plus.z); } } for (let i = nBul; i < pool.length; i++) if (pool[i]._v) { pool[i]._v = 0; pool[i].hidden = true; } while (pool.length > Math.max(nBul, 24)) pool.pop().remove(); }

// Detail panel
const robotSVG = c => `<svg width="30" height="34" viewBox="0 0 30 34"><path d="M15 6V2" stroke="#8a9bb0" stroke-width="2"/><circle cx="15" cy="2.5" r="2.2" fill="${c}"/><rect x="3" y="6" width="24" height="16" rx="7" fill="#eef2f6"/><rect x="6" y="9.5" width="18" height="9.5" rx="4.5" fill="#141b24"/><circle cx="11.5" cy="14" r="2" fill="#6fe8ff"/><circle cx="18.5" cy="14" r="2" fill="#6fe8ff"/><rect x="8" y="23" width="14" height="8" rx="4" fill="${c}"/></svg>`;
function blocTravail(e, t) {
  const st = bloqueT(t), fin = t.depasse ? (t.fin ? T`Overdue (${ech(t.fin)})` : T('Overdue')) : t.fin ? t.calculee ? T`At this rate, ends ≈ ${ech(t.fin)}` : T`Estimated end: ${ech(t.fin)}` : T('End unknown');
  let h = `<div class="bloc c-${teinte(e, t)}${st ? ' arret' : ''}"><div class="ti">${ech(t.titre)}</div><div class="gros"><b${t.fraction === null ? ' class="mot"' : ''}>${t.fraction === null ? T('In progress') : pct(t.fraction)}</b><span>${fin}</span></div>${jauge(t)}`;
  if (t.mesure) h += `<p>${ech(t.mesure)}</p>`; if (t.pourquoi) h += `<p class="r-${t.couleur}">${ech(t.pourquoi)}</p>`; if (t.detail && t.detail !== t.mesure) h += `<p class="pale">${ech(abrege(t.detail, 600))}</p>`;
  if (t.ailleurs) h += `<p class="r-calcul">${T`Computed on ${ech(t.ailleurs)}`}</p>`;
  if (t.annoncee && t.annoncee !== t.fin) h += `<p class="pale">${T`End announced at the start: ${ech(t.annoncee)}`}</p>`; if (t.coeurs) { const c = Math.max(1, Math.round(t.coeurs)); h += `<p class="pale">${T`${c} processor core${s_(c)}`}${pcPris ? T(', slowed down') : ''}</p>`; }
  if (t.etapes.length) h += `<h3>${T('Steps')}</h3><dl class="etp">${t.etapes.map(([a, b]) => `<dt>${ech(a)}</dt><dd>${ech(b)}</dd>`).join('')}</dl>`; if (t.journal.length) h += `<h3>${T('Latest lines')}</h3><p class="jr">${t.journal.map(ech).join('\n')}</p>`; return h+'</div>';
}
function ficheSession(e) {
  let h = `<h2>${ech(e.nom)}</h2>`; if (e.sansDev) h += `<div class="st c-repos">${T('Their session is closed or unknown')}</div>`; else { h += `<div class="st c-${e.etat}">${MOTS[e.etat]}${e.depuis ? ` <i>${T`for ${ech(e.depuis)}`}</i>` : ''}</div>`; if (e.geste && e.geste !== MOTS[e.etat]) h += `<div class="geste">${ech(e.geste)}</div>`; }
  if (!NOTES.panne) h += NOTES.fiche(e.id); if (e.etat === 'attend' && !e.sansDev) h += `<div class="demande">${e.question ? `<h3>${T('It asks you')}</h3><p>${ech(e.question)}</p>` : `<p>${T('It asked you a question.')}</p>`}<small>${T('Answer in its conversation.')}</small></div>`;
  h += e.travaux.map(t => blocTravail(e, t)).join('');
  if (e.agents.length) h += `<h3>${T`${e.agents.length} agent${s_(e.agents.length)} in the room`}</h3>`+e.agents.map(a => `<div class="ag">${robotSVG(hexa(LOOK[e.id].haut))}<div><b>${ech(majuscule(a.nom || T('agent')))}</b><span>${ech(a.geste)}</span></div></div>`).join('');
  const f = etat.finis.filter(q => q.session === e.id).slice(0, 12); if (f.length) h += `<h3>${T('Finished tasks')}</h3>`+f.map(q => ligneFini(q)).join(''); if (!e.travaux.length && !e.agents.length && !f.length && e.etat !== 'attend') h += `<div class="bloc"><p>${T('No task in progress.')}</p></div>`; return h;
}
// Formats made at each use: the language is only known once the state has arrived
const JOUR = { format: d => new Intl.DateTimeFormat(LANG.code, { weekday: 'long', day: 'numeric', month: 'long' }).format(d) }, HEURE = { format: d => new Intl.DateTimeFormat(LANG.code, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
const ligneFini = (f, jour) => `<div class="fi"><time>${ech(jour && f.date !== null ? HEURE.format(new Date(f.date*1000)) : f.quand)}</time><b>${ech(f.titre)}</b>${f.resultat ? `<small class="r-${f.bon ? 'bon' : 'alerte'}">${ech(abrege(f.resultat, 500))}</small>` : ''}${jour && f.sessionNom ? `<em>${ech(f.sessionNom)}</em>` : ''}</div>`;
function jourDe(f) { if (f.date === null) return T('Earlier'); const d = new Date(f.date*1000), a = new Date(etat.maintenant*1000), n = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate())-new Date(d.getFullYear(), d.getMonth(), d.getDate()))/864e5); return n <= 0 ? T('Today') : n === 1 ? T('Yesterday') : majuscule(JOUR.format(d)); }
function contenuFiche() {
  if (ouvert[0] === '@') return ANNEXES.fiche(ouvert);   // annexe.js
  const e = sess(ouvert); if (e) return ficheSession(e);
  if (ouvert === '#archives') { let h = `<h2>${T('Archives')}</h2><div class="st c-repos">${T`Tasks finished in the last ${CONTRACT.settings.archive_days} days`}</div>`, j = ''; for (const f of etat.finis) { const q = jourDe(f); if (q !== j) { j = q; h += `<h3>${ech(q)}</h3>`; } h += ligneFini(f, true); } return h+(etat.finis.length ? '' : `<div class="bloc"><p>${T('Nothing yet.')}</p></div>`); }
  if (ouvert === '#eteintes') { const z = etat.eteintes; return `<h2>${T`${z.length} sleeping session${s_(z.length)}`}</h2><div class="st c-repos">${T('Quiet sessions, and those beyond the number of rooms')}</div><div class="bloc nuit">${z.map(q => `<p><span>${ech(q.nom)}</span><i>${ech(q.depuis)}</i></p>`).join('')}</div>`; }
  const E = etat.sessions.filter(q => !q.sansDev), bloc = (q, l) => `<div class="bloc va" data-s="${ech(q.id)}"><div class="ti">${ech(q.nom)}</div>${l}</div>`;
  if (ouvert === '#bureau') { const a = E.filter(q => q.etat === 'attend'); return `<h2>${T('Your desk')}</h2><div class="st c-or">${a.length ? T('Someone is waiting for you') : T('Nobody is waiting for you')}</div>${pcPris ? `<div class="geste">${ech(phrasePC())}</div>` : ''}`+a.map(q => bloc(q, (q.question ? `<p>${ech(abrege(q.question, 400))}</p>` : '')+`<p class="r-alerte">${q.depuis ? T`Waiting for you for ${ech(q.depuis)}` : MOTS.attend}</p>`)).join('')+(NOTES.panne ? '' : NOTES.liste()); }
  if (ouvert === '#machines') return ficheMachines();   // machines.js
  if (ouvert === '#quartiers') return `<h2>${T('Your quarters')}</h2><div class="st c-or">${etat.pc.present ? T('You are at the computer') : T('You are resting')}</div><div class="bloc"><p>${T`Your character comes to lie down here when you have not touched anything for ${CONTRACT.settings.away_after_minutes} min.`}</p></div>`;
  if (ouvert === '#equipage') { const a = E.filter(q => lieuVoulu(q) === 'lits'); return `<h2>${T('Crew quarters')}</h2><div class="st c-repos">${a.length ? etat.pc.nuit ? T('At night, everyone who is idle sleeps here') : T('Idle for quite a while') : T('Nobody in bed')}</div>`+a.map(q => bloc(q, `<p>${q.etat === 'attend' ? T('Waiting for you') : q.depuis ? T`Idle for ${ech(q.depuis)}` : T('Idle')}</p>`)).join(''); }
  const a = E.filter(q => lieuVoulu(q) === 'cafe'); return `<h2>${T('Cafeteria')}</h2><div class="st c-repos">${a.length ? T('Sessions with no task in progress') : T('Nobody on a break')}</div>`+a.map(q => bloc(q, `<p>${q.depuis ? T`Idle for ${ech(q.depuis)}` : MOTS.repos}</p>`)).join('');
}
const remplitFiche = () => metHTML($('fichein'), contenuFiche());
$('fichein').onclick = ev => { const n = ev.target.closest('[data-note]'); if (n) return NOTES.clic(n.dataset.note); const a = ev.target.closest('.va'); if (a) ouvre(a.dataset.s); }; $('fermer').onclick = () => ferme();
function ouvre(id, sec, seul) { /* seul: drawn again without a gesture of the human, that is not "looking at it" */ if (sess(id) && sess(id).sansDev) id = '#machines'; /* a task without a session has no room: read it in the engine room */ const annexe = !ANNEXES.panne && ANNEXES.de(id); if (!PLAN || !salle(id) && !annexe) return; if (reduit) return; if (ouvert !== id) { $('fiche').scrollTop = 0; if (ouvert) NOTES.regarde(ouvert, true); NOTES.oublie(); } ouvert = id; if (!seul) NOTES.regarde(id); remplitFiche(); $('fiche').classList.add('ouv'); document.body.classList.add('fo'); for (const q of PLAN.salles) q.eti.classList.toggle('vue', q.id === id); if (sec) { for (const q of PLAN.salles) q.lum = null; majLumiere(0, true); } const s = salle(id); vaVers(vise(annexe ? ANNEXES.points(id) : [[s.x-.4, 0, s.z-.3], [s.x+s.l+.4, 0, s.z-.3], [s.x-.4, 0, s.z+s.p+.6], [s.x+s.l+.4, 0, s.z+s.p+.6], [s.x, 2.4, s.z]], cam.l/ratio > 1300 ? [listeOuverte ? 400 : 150, 500, 170, 90] : [listeOuverte && cam.l/ratio > 1180 ? 385 : 40, 470, 130, 60], camBase.k*(annexe ? 3.4 : 2.1)), sec); }
function ferme() { if (!ouvert) return; NOTES.regarde(ouvert, true); NOTES.oublie(); ouvert = null; $('fiche').classList.remove('ouv'); document.body.classList.remove('fo'); for (const q of PLAN.salles) q.eti.classList.remove('vue'); placeRoutes(true); vaVers({ ...camBase }); }

// "I'm using the computer"
// The top bar never pushes a button off the screen: when too full, it removes the least useful first (alert bars, counts,
// slowed calculations, title, alert name). Redone as soon as its content or width changes, before the frame is shown.
const BARRE = document.querySelector('header'), CRANS = ['q1', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9'];
const deborde = () => $('bopt').getBoundingClientRect().right > BARRE.getBoundingClientRect().right-19;
function replie() { BARRE.classList.remove(...CRANS); for (const c of CRANS) { if (!deborde()) return; BARRE.classList.add(c); } }
new ResizeObserver(replie).observe(BARRE); new MutationObserver(replie).observe(BARRE, { subtree: true, childList: true, characterData: true, attributeFilter: ['hidden'] });
const phrasePC = () => { const p = etat.pc; return (p.jusqua ? T`Computer reserved until ${p.jusqua}` : T('Computer reserved until you release it'))+(p.ralentis ? ' · '+T`${p.ralentis} calculation${s_(p.ralentis)} slowed down` : ''); };
const JOURS = [() => T('Mon'), () => T('Tue'), () => T('Wed'), () => T('Thu'), () => T('Fri'), () => T('Sat'), () => T('Sun')]; let pcOuvert = false, prevoit = false;
function majPC() {
  const p = etat.pc; $('bpc').classList.toggle('on', p.reserve); $('bpc').textContent = p.reserve ? T('Release the computer') : T("I'm using the computer"); const mot = p.reserve ? phrasePC() : p.prochain ? /^\d/.test(p.prochain) ? T`Computer yours at ${p.prochain}` : T`Computer yours ${p.prochain}` : '', k = mot.indexOf(' · '); metHTML($('etatpc'), k < 0 ? ech(mot) : `${ech(mot.slice(0, k))}<i>${ech(mot.slice(k))}</i>`); $('etatpc').title = mot; $('etatpc').classList.toggle('bientot', !p.reserve); document.body.classList.toggle('pris', p.reserve);
  $('volet').hidden = !pcOuvert; $('bplus').setAttribute('aria-expanded', pcOuvert); if (!pcOuvert) return; [...$('jours').children].forEach((b, i) => { b.textContent = JOURS[i](); }); $('pour').textContent = p.reserve ? T('Change the duration') : T("I'm taking the computer for"); $('prevoir').hidden = !prevoit; $('bprev').hidden = prevoit;
  metHTML($('moments'), p.moments.length ? p.moments.map((m, i) => `<div><span>${ech(m.texte)}</span><button data-i="${i}">${T('Remove')}</button></div>`).join('') : `<p class="rien">${T('No time planned')}</p>`); $('moments')._m = p.moments;
}
function montrePC(oui) { pcOuvert = oui; if (!oui) prevoit = false; $('errpc').textContent = ''; majPC(); }
$('bpc').onclick = async () => { if (etat.pc.reserve) { montrePC(false); dire(await agir({ quoi: 'rendre' })); } else montrePC(!pcOuvert); }; $('bplus').onclick = () => montrePC(!pcOuvert);
const essaie = async (o, apres) => { $('errpc').textContent = ''; const e = await agir(o); if (e) $('errpc').textContent = e; else if (apres) apres(); };
for (const b of document.querySelectorAll('[data-duree]')) b.onclick = () => essaie({ quoi: 'prendre', duree: b.dataset.duree ? +b.dataset.duree : null }, () => montrePC(false));
$('moments').onclick = ev => { const b = ev.target.closest('button'), m = b && $('moments')._m[b.dataset.i]; if (m) essaie({ quoi: 'oublier', id: m.id }); };
$('bprev').onclick = () => { prevoit = true; majPC(); };
JOURS.forEach((j, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = j(); b.dataset.j = i; b.setAttribute('aria-pressed', false); b.onclick = () => b.setAttribute('aria-pressed', b.classList.toggle('on')); $('jours').appendChild(b); });
$('bajout').onclick = () => { const de = $('de').value, a = $('a').value; if (!de || !a) { $('errpc').textContent = T('Enter a start time and an end time.'); return; } const jours = [...$('jours').children].filter(b => b.classList.contains('on')).map(b => +b.dataset.j); essaie({ quoi: 'prevoir', de, a, jours }, () => { for (const b of $('jours').children) { b.classList.remove('on'); b.setAttribute('aria-pressed', false); } prevoit = false; majPC(); }); };
document.addEventListener('pointerdown', ev => { if (pcOuvert && !ev.target.closest('.boitepc')) montrePC(false); });

// A single line of information, at the top: the most important one wins
let dit = '', ditFin = 0; function dire(t, s = 8) { dit = t || ''; ditFin = performance.now()+s*1000; majLigne(); if (dit) setTimeout(majLigne, s*1000+50); }
function majLigne() { const t = muet ? (etat ? T`No news since ${etat.heure}: this is the last picture` : T('The studio is not responding')) : performance.now() < ditFin && dit ? dit : !etat ? T('The studio is opening…') : ''; $('ligne').textContent = t; $('ligne').hidden = !t; $('ligne').classList.toggle('grave', muet || t === dit && !!dit); const jeu = !!etat && etat.enJeu; $('pause').hidden = !jeu; document.body.classList.toggle('jeu', jeu); }

// Camera: framing
let camBase = { k: 40 }, trajet = null, camLibre = false;             // camLibre: the user has moved the view
function vise(pts, [g, d, h, b], kmax) { const a = cam.R, u = cam.U; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { const X = a[0]*p[0]+a[2]*p[2], Y = u[0]*p[0]+u[1]*p[1]+u[2]*p[2]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const r = ratio, L = cam.l/r, H = cam.h/r; const k = Math.max(4, Math.min((L-g-d)/(x1-x0), (H-h-b)/(y1-y0), (kmax || 1e9)/r)); const cx = (x0+x1)/2 - ((g-d)/2)/k, cy = (y0+y1)/2 + ((h-b)/2)/k; return { k: k*r, x: a[0]*cx+u[0]*cy, y: u[1]*cy, z: a[2]*cx+u[2]*cy }; }
const coins = () => { const L = PLAN.L, P = PLAN.D; return [[SAS-1.5, 0, PLAN.zc-1.4], [SAS-1.5, -.4, PLAN.zc+1.4], [0, 2.4, 0], [L, 2.4, 0], [L+.5, -.6, P+.5], [0, -.6, P+.5], [L+.5, -.6, 0], [PLAN.pont.x0-.4, -.6, PLAN.F-.2], [PLAN.pont.x1+.4, -.6, PLAN.F-.2], ...[0, 1].map(k => { const q = salle('#quartiers'); return [q.x+k*q.l, FOND.mur, q.z]; })]; };
let filVu = 0;                                       // height of the bottom panel when the view was chosen
function cadreTout() {
  const M = VITRINE ? [22, 22, 60, 30] : [listeOuverte && !reduit ? 388 : 22, 22, ANNEXES.combien() && !reduit ? cam.az < .2 ? Math.max(150, .27*cam.h/ratio) : 150 : 108, 74], C = coins(), c = vise(C, M, 78*ratio), f = $('fil'), g = $('gauche'); filVu = f.offsetHeight; if (VITRINE || reduit || listeOuverte || !filVu) return c;
  // the panel at the bottom left never hides the end of the deck: the view moves over, on the side that costs the least
  const X = g.offsetLeft+f.offsetWidth+6, Y = g.offsetTop+f.offsetTop-6, { R, U } = cam, { x0, z0, z1 } = PLAN.pont, dessous = c => [z0, (z0+z1)/2, z1].some(z => { const x = x0+.5-c.x, y = .1-c.y, w = z-c.z; return (R[0]*x+R[1]*y+R[2]*w)*c.k/ratio+cam.l/ratio/2 < X && cam.h/ratio/2-(U[0]*x+U[1]*y+U[2]*w)*c.k/ratio > Y; }); if (!dessous(c)) return c;
  const pousse = (i, max) => { const N = [...M]; while ((N[i] += 24) < max) { const c = vise(C, N, 78*ratio); if (!dessous(c)) return c; } return null; }, a = pousse(0, X+40), b = pousse(3, cam.h/ratio-Y+120), m = !a || b && b.k > a.k ? b : a; return m && m.k > .8*c.k ? m : c;   // never so much that the station gets small
}
function meilleurAngle() { const az = cam.az; let m = null; for (let a = .26; a <= .66; a += .02) { cam.az = a; majCam(); const c = cadreTout(), v = c.k*(1-.30*Math.abs(a-.52)); if (!m || v > m.v) m = { v, a, c }; } cam.az = az; majCam(); return { ...m.c, az: m.a }; }
function vaVers(c, sec) { camLibre = false; if (sec || fige || dort()) { Object.assign(cam, c); trajet = null; camSale(); } else trajet = { de: { k: cam.k, x: cam.x, y: cam.y, z: cam.z, az: cam.az }, a: c, t: 0 }; }
function camSale() { majCam(); decorSale = true; camBouge = true; if (dort()) { aDessiner = 2; reveille(); } }
function recadre(sec) { camBase = meilleurAngle(); if (ouvert) ouvre(ouvert, sec, true); else vaVers({ ...camBase }, sec); }
function placeRoutes(glisse) { const c = { ...cam }, cote = listeOuverte ? borne(440*ratio/cam.l-.285, 0, .10) : 0; Object.assign(cam, camBase); majCam(); for (const v of [...ROUTES, ...LOIN]) { v.r = .088*cam.h/cam.k; const u = (v.e[0]+(v.liste ? cote : 0)-.5)*cam.l/cam.k, w = (.5-v.e[1]+(v.liste && listeOuverte ? .06 : 0))*cam.h/cam.k, { R, U, E } = cam; if (v.bouts) { v.x0 = (v.bouts[0]-v.e[0])*cam.l/cam.k/R[0]; v.d = Math.abs(v.bouts[1]-v.bouts[0])*cam.l/cam.k/R[0]; if (v.liste) v.d = Math.min(v.d, (.5+w*cam.k/cam.h-.028)*cam.h/cam.k/-U[0]); }   // before it leaves the screen at the bottom
    v.p = [0, 1, 2].map(i => [cam.x, cam.y, cam.z][i]+R[i]*u+U[i]*w-E[i]*(v.bouts ? 26 : 34)); } ANNEXES.place(cam, glisse === true); Object.assign(cam, c); majCam(); }
function cadreVitrine() { const s = VITRINE && salle(VITRINE); if (!s) return; trajet = null; Object.assign(cam, vise([[s.x-.4, 0, s.z-.3], [s.x+s.l+.4, 0, s.z-.3], [s.x-.4, 0, s.z+s.p+.8], [s.x+s.l+.4, 0, s.z+s.p+.8], [s.x, 2.4, s.z]], [40, 40, 90, 40])); camSale(); }
// The page takes the size the server gives to the window: when small, it becomes a banner
function taille() {
  vuL = innerWidth; vuH = innerHeight; vuR = devicePixelRatio; if (!PLAN || !vuL || !vuH) return; const petite = !VITRINE && vuL < 640 && vuH < 300, etait = reduit; if (petite) bandeau = false; reduit = petite || bandeau; if (reduit && ouvert) { ouvert = null; $('fiche').classList.remove('ouv'); document.body.classList.remove('fo'); } if (reduit) { montrePC(false); if (guideOuvert) GUIDE.bascule(false); }
  document.body.classList.toggle('reduit', reduit); document.body.classList.toggle('flottant', reduit && !petite); const c = $('cadre').getBoundingClientRect(); ratio = reduit ? 2*(devicePixelRatio || 1) : Math.min(1.5, devicePixelRatio || 1); const l = Math.max(2, Math.round(c.width*ratio)), h = Math.max(2, Math.round(c.height*ratio));
  if (toile.width !== l || toile.height !== h || etait !== reduit) { toile.width = cam.l = l; toile.height = cam.h = h; cibles(l, h); faitFond(l, h, reduit); } majCam(); trajet = null;
  if (reduit) { cam.az = .5; majCam(); cadreMini(true); } else { camBase = meilleurAngle(); placeRoutes(); recadre(true); if (PARAM.has('zoom')) { const [x, z, k] = PARAM.get('zoom').split(',').map(Number); Object.assign(cam, { x, y: .6, z, k: k*ratio }); } cadreVitrine(); }
  camSale(); for (const s of PLAN.salles) s.hEti = 0; etatChange = true; aDessiner = 2; reveille();
}
// Compact mode: the most active room, its progress, the alerts
let vedette = null; const note = e => (e.etat === 'travail' ? 3 : e.etat === 'calcul' ? 2 : 0)+Math.min(6, e.agents.length)+(travailDe(e) ? 1 : 0)-(bloqueT(travailDe(e)) ? 2 : 0)+(e.id === vedette ? 1.5 : 0);   // do not switch rooms for a trifle
const aMontrer = e => e.etat !== 'repos' || !!travailDe(e) || !!devs[e.id] && devs[e.id].lieu === 'salle';   // idle, its dev still at the desk: give it time to leave
const plusActive = () => etat.sessions.filter(aMontrer).reduce((a, b) => !a || note(b) > note(a) ? b : a, null);   // nobody: the cafeteria
function cadreMini(sec) { const e = plusActive(), s = salle(!e ? etat.sessions.some(q => lieuVoulu(q) === 'lits') && !etat.sessions.some(q => lieuVoulu(q) === 'cafe') ? '#equipage' : '#cafe' : e.etat === 'attend' && !travailDe(e) ? '#bureau' : e.sansDev ? '#machines' : e.id); /* one waiting for an answer is at your desk */ if (vedette === s.id && !sec) return; vedette = s.id; vaVers(vise([[s.x+.2, 0, s.z+.5], [s.x+s.l-.2, 0, s.z+.4], [s.x+.2, 0, s.z+PROF-.2], [s.x+s.l-.3, 0, s.z+PROF-.4], [s.x+.4, 1.5, s.z+.5]], [4, cam.l/ratio*.467, 5, 5]), sec); }
function majMini() { const e = plusActive(), t = e && travailDe(e), al = alertes(), nAl = etat.pc.reserve ? 1 : 2, nNotes = NOTES.panne ? 0 : NOTES.toutes().length; const aut = !t && etat.sessions.find(x => travailDe(x) && travailDe(x).fraction !== null), ta = aut && travailDe(aut); /* the room shown has no progress: another one's stays readable */ metHTML($('mini'), `<div class="d ${e ? 'c-'+teinte(e, t) : 'c-repos'}${bloqueT(t) ? ' arret' : ''}"><button title="${T('Expand')}" aria-label="${T('Expand')}">⤢</button><div class="nom">${e ? ech(e.nom) : etat.sessions.length ? T('Everyone is idle') : T('No active session')}</div>${t ? `<div class="g"><b${t.fraction === null ? ' class="mot"' : ''}>${t.fraction === null ? T('In progress') : pct(t.fraction)}</b><span>${bloqueT(t) ? T('stalled') : ech(finDe(t))}</span></div>${jauge(t)}` : e ? `<div class="g"><span>${MOTS[e.etat]}</span></div>` : ''}${ta ? `<div class="aut c-${teinte(aut, ta)}" title="${ech(aut.nom)}"><b>${pct(ta.fraction)}</b><span>${ech(aut.nom)}</span></div>` : ''}<div class="a">${etat.pc.reserve ? `<p>${etat.pc.jusqua ? T`Computer reserved until ${ech(etat.pc.jusqua)}` : T('Computer reserved')}</p>` : ''}${al.length ? al.slice(0, nAl).map(a => `<div title="${ech(T`${a.titre}: ${a.detail}`)}">${a.genre} ${ech(a.titre)}</div>`).join('')+(al.length > nAl ? `<p>${T`and ${al.length-nAl} other${s_(al.length-nAl)}`}</p>` : '') : nNotes || etat.pc.reserve ? '' : `<p>${T('Nothing needs you')}</p>`}${nNotes && al.length <= nAl ? `<p class="r-bon">${nNotes > 1 ? T`${nNotes} notes` : T`${nNotes} note`}</p>` : ''}</div></div>`); }
async function change(quoi) { const e = await agir({ quoi }); if (e) { dire(e); return; } if (FICTIF) { bandeau = quoi === 'reduire'; taille(); } }
$('mini').onclick = () => change('agrandir'); $('bred').onclick = () => { ferme(); change('reduire'); };

// Controls
$('bt').onclick = () => { rot = 0; if (ouvert) ferme(); else { camBase = meilleurAngle(); placeRoutes(true); vaVers({ ...camBase }); } };
let rot = 0; const tourne = d => { const a = borne(cam.az+d, .08, 1.0);
  if (!ouvert && cam.k < camBase.k*1.12) { const az = cam.az; cam.az = a; majCam(); const c = cadreTout(); cam.az = az; majCam(); const v = { ...cam }; Object.assign(cam, c, { az: a }); majCam(); ANNEXES.place(cam, true); Object.assign(cam, v); majCam(); vaVers({ ...c, az: a }); camLibre = true; } else rot = a-cam.az; }; $('bg').onclick = () => tourne(.26); $('bd').onclick = () => tourne(-.26);
let pris = null; const salleSous = (x, y) => { const [a, b] = auSol(x*ratio, y*ratio, .3); return PLAN && PLAN.salles.find(s => a > s.x && a < s.x+s.l && b > s.z && b < s.z+s.p); };
toile.addEventListener('contextmenu', e => e.preventDefault()); toile.addEventListener('pointerdown', e => { if (reduit) return; pris = { x: e.clientX, y: e.clientY, b: e.button, d: 0 }; toile.setPointerCapture(e.pointerId); });
function pivote(da) { const p = auSol(cam.l/2, cam.h/2); cam.az = borne(cam.az+da, .08, 1.25); cam.x = p[0]; cam.y = 0; cam.z = p[1]; camLibre = true; camSale(); }
toile.addEventListener('pointermove', e => { if (reduit) return; if (!pris) { survol = salleSous(e.clientX, e.clientY) || null; toile.classList.toggle('main', !!survol || !!ANNEXES.sous(e.clientX, e.clientY)); return; } const dx = (e.clientX-pris.x)*ratio, dy = (e.clientY-pris.y)*ratio; pris.d += Math.abs(dx)+Math.abs(dy); if (pris.d < 5) return; pris.x = e.clientX; pris.y = e.clientY; toile.classList.add('prend'); trajet = null; camLibre = true; if (pris.b === 2 || e.shiftKey) pivote(-dx*.004); else { const { R, U } = cam; cam.x += (-R[0]*dx+U[0]*dy)/cam.k; cam.y += U[1]*dy/cam.k; cam.z += (-R[2]*dx+U[2]*dy)/cam.k; camSale(); } });
toile.addEventListener('pointerup', e => { if (!pris) return; const c = pris.d < 5; pris = null; toile.classList.remove('prend'); if (c) { const s = salleSous(e.clientX, e.clientY), a = !s && ANNEXES.sous(e.clientX, e.clientY); if (s || a) ouvre(s ? s.id : a); else if (ouvert) ferme(); } }); toile.addEventListener('pointercancel', () => { pris = null; }); toile.addEventListener('pointerleave', () => { survol = null; });
toile.addEventListener('wheel', e => { e.preventDefault(); if (reduit || !PLAN) return; const f = Math.exp(-e.deltaY*.0014), k = borne(cam.k*f, camBase.k*.55, camBase.k*4), g = k/cam.k, ox = (e.clientX*ratio-cam.l/2)/cam.k, oy = -(e.clientY*ratio-cam.h/2)/cam.k, q = 1-1/g; const { R, U } = cam; cam.x += (R[0]*ox+U[0]*oy)*q; cam.y += U[1]*oy*q; cam.z += (R[2]*ox+U[2]*oy)*q; cam.k = k; trajet = null; camLibre = true; camSale(); }, { passive: false });
addEventListener('keydown', e => { if (!PLAN || reduit) return; if (e.key === 'Escape') { if (pcOuvert) montrePC(false); else ferme(); } if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') tourne(.26); if (e.key === 'ArrowRight') tourne(-.26); });
// While the window edge is being dragged, redoing everything (background included) at each step would stutter: at once, then once the edge is released.
let retaille = 0, derTaille = -1e9;
function redimensionne() { clearTimeout(retaille); if (innerWidth === vuL && innerHeight === vuH && devicePixelRatio === vuR) return; if (performance.now()-derTaille < 400) { retaille = setTimeout(redimensionne, 130); return; } taille(); derTaille = performance.now(); if (etat) majGauche(); if (fige) { nImg = 0; reveille(); } }
addEventListener('resize', redimensionne);

// Hovered room: a veil of light and an outline
function dessineSurvol() { const s = survol || (ouvert && salle(ouvert)); if (!s || reduit) return; const M = repere(s), c = 0xffe9b0, l = s.l, a = survol ? 1 : .6; for (const [x, z, w, d] of [[l/2, .03, l, .05], [l/2, s.p-.03, l, .05], [.03, s.p/2, .05, s.p], [l-.03, s.p/2, .05, s.p]]) V.boite(M, x, .036, z, w, .012, d, .004, c, { e: a }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) halo([s.x+l*(i+.5)/4, .1, s.z+s.p*(j+.5)/3], 1.7, c, .045*a); }

// ───────────────────────── From the reading to the action ─────────────────────────
const ancien = (f, n) => f.date !== null && n.maintenant-f.date > 900;   // finished long ago, and only shown again: the archives were made longer in the options
const connus = { messages: new Set(), finis: new Set() };
function porte(m, date) { // a message seen live: the drones module decides, on foot or by air; without it, on foot
  const c = { vers: m.vers, texte: abrege(m.texte.replace(/\s+/g, ' ').trim(), 110) || T('A message for you') };
  if (!DRONES.panne && devs[m.de] && DRONES.connue(m.vers)) { try { DRONES.prend(m.de, c, date); return; } catch (e) { DRONES.panne = true; console.error('Module "drones" set aside (prend)', e); } }
  if (DRONES.panne) DRONES.aPied(c);
  raconte(T`Message from ${nomDe(m.de)} to ${nomDe(m.vers)}`); if (salle(m.vers)) envoie(devs[m.de], { quoi: 'message', ...c });
}
function monte(n) { // (re)builds the studio for these rooms, without reloading the page
  const avant = PLAN; visages(n.sessions); PLAN = fabriquePlan(n); survol = null; batis(); poseEtiquettes();
  if (avant) { for (const s of PLAN.salles) { const a = avant.de(s.id); if (a) s.lum = a.lum; } reloge(avant);
    if (ouvert && !salle(ouvert) && !ANNEXES.de(ouvert)) { ouvert = null; $('fiche').classList.remove('ouv'); document.body.classList.remove('fo'); } camBase = reduit ? camBase : meilleurAngle(); if (reduit) vedette = null; else { placeRoutes(); if (ouvert) recadre(true); else if (camLibre) { cam.x *= PLAN.L/avant.L; camSale(); camLibre = true; } else { vaVers({ ...camBase }, true); cadreVitrine(); } } }
}
function fondu(change) { // the old frame fades over the new one
  rendImage(temps); const v = document.createElement('canvas'); v.className = 'voile'; v.width = toile.width; v.height = toile.height; v.getContext('2d').drawImage(toile, 0, 0); toile.after(v); plan.classList.add('glisse');
  change(); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('part'))); setTimeout(() => { v.remove(); plan.classList.remove('glisse'); }, 700);
}
let avanceVite = false, dernierRecu = 0;
function recu(brut) {
  const n = auPropre(brut), t = performance.now(), premier = !etat, etaitEnJeu = !premier && etat.enJeu, direct = premier || dort() || n.enJeu || (!avanceVite && t-dernierRecu > 20000); dernierRecu = t;   // direct: nobody was watching, each one is put back in place without replaying its comings and goings
  const neuf = premier || signeDe(n) !== PLAN.signe, pose = () => { if (neuf) monte(n); applique(n, premier, direct); };
  if (neuf && !direct && !avanceVite && !fige && !reduit) fondu(pose); else pose();
  if (premier) { majGauche(); taille(); } if (etaitEnJeu !== n.enJeu) { aDessiner = 2; majLigne(); } else majLigne(); reveille();
}
function applique(n, premier, direct) {
  const av = etat; etat = n; etatChange = true; const reserve = n.pc.reserve, change = !premier && pcPris !== reserve;
  if (direct) repeuple();
  else {
    for (const e of n.sessions) { if (e.sansDev || !salle(e.id)) continue; const a = av.par.get(e.id); let p = devs[e.id];
      if (!p) { p = nouveauDev(e); p.arrive = av.eteintes.some(q => q.id === e.id) ? 'dort' : 'sas'; p.lieu = 'route'; p.x = SAS-1.5; p.z = PLAN.zc; ajoute(p); } else if (p.part) p.part = null;
      if (a && a.etat !== e.etat) { if (e.etat === 'repos') p.pauseA = temps+6; if (a.etat === 'attend' && e.etat !== 'repos') bulle(p, T('Thanks!'), 'ok', 2.2); } }
    for (const id in devs) { const e = n.par.get(id); if (!devs[id].part && (!e || e.sansDev)) devs[id].part = n.eteintes.some(q => q.id === id) ? 'dort' : 'sas'; }
    pcPris = reserve; if (reserve || moiToujours) { if (moi) moi.part = false; else ajoute(nouveauMoi()); } else if (moi) moi.part = true;
  }
  if (!premier) for (const e of n.sessions) { const a = av.par.get(e.id); if (e.sansDev) continue; if (!a) raconte(e.etat === 'attend' ? T`${e.nom} is waiting for you` : e.etat === 'repos' ? T`${e.nom} arrives at the studio` : T`${e.nom} gets to work`); else if (a.etat !== e.etat) { if (e.etat === 'attend') raconte(T`${e.nom} is waiting for you`); else if (a.etat === 'attend') raconte(e.etat === 'repos' ? T`${e.nom} no longer needs you` : T`${e.nom} resumes work`); else if (e.etat === 'repos') raconte(T`${e.nom} goes idle`); else if (a.etat === 'repos') raconte(T`${e.nom} is back at work`); } }
  if (!premier) for (const a of av.sessions) if (!a.sansDev && !n.par.has(a.id)) raconte(n.eteintes.some(q => q.id === a.id) ? T`${a.nom} falls asleep` : T`${a.nom} has closed`);
  if (!direct) { const [plus, moins] = accordeRobots(false); for (const [id, k] of plus) raconte(k > 1 ? T`${k} agents join ${nomDe(id)}` : T`An agent joins ${nomDe(id)}`); for (const [id, k] of moins) if (nomDe(id)) raconte(k > 1 ? T`${k} agents finished at ${nomDe(id)}` : T`An agent finished at ${nomDe(id)}`); }
  if (DRONES.panne) DRONES.aPied();
  for (const m of n.messages) { if (connus.messages.has(m.id)) continue; connus.messages.add(m.id); if (premier) continue; const de = nomDe(m.de), a = nomDe(m.vers); if (!de || !a || m.de === m.vers) continue; if (direct) raconte(T`Message from ${de} to ${a}`); else porte(m, m.date ?? n.maintenant); }
  for (const f of [...n.finis].reverse()) { if (connus.finis.has(f.id)) continue; connus.finis.add(f.id); if (premier || ancien(f, n)) continue; const de = f.sessionNom || nomDe(f.session); raconte(de ? T`Done: ${f.titre} (${de})` : T`Done: ${f.titre}`); if (!direct) envoie(devs[f.session], { quoi: 'caisse', titre: f.titre, bon: f.bon }); }
  if (direct) { pasPC(0, true); grains.vide(); } modules('recu', av, n, direct); if (direct) majTeinte();   // the light of an alert already running, even on the frozen frame of a game
 
  if (change) raconte(reserve ? T('You are using the computer: calculations slow down') : T('Computer released: calculations resume'));
}

// ───────────────────────── The source ─────────────────────────
const ADRESSE = PARAM.get('etat') || 'state', SERVI = location.protocol !== 'file:';
const MOTEUR = {   // the engine; contract.js translates both ways
  async lire() { const r = await fetch(ADRESSE, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('response '+r.status); return CONTRACT.read(await r.json()); },
  async agir(o) { const r = await fetch('action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(CONTRACT.action(o)), signal: AbortSignal.timeout(15000) }); return CONTRACT.result(await r.json()); } };
const SOURCE = FICTIF ? { lire: async () => EXEMPLE.lire(), agir: async o => o.quoi === 'reglages' && SERVI ? MOTEUR.agir(o) : EXEMPLE.agir(o) } : MOTEUR;
async function agir(o) { let e = ''; try { const r = await SOURCE.agir(o); if (!r || r.ok !== true) e = majuscule(mot(r && r.erreur, 300) || T('that did not work, try again')); } catch { e = T('The studio is not responding, try again'); } if (FICTIF) recu(EXEMPLE.lire()); else relire(); return e; }
let minuteur = 0, enLecture = false, encore = false, rates = 0, version = null;
async function relire() { // every 3 s; 30 s when the page is hidden or during a game
  if (FICTIF) return; clearTimeout(minuteur); if (enLecture) { encore = true; return; } enLecture = true; let b = null;
  try { b = await SOURCE.lire(); } catch { /* counted below, like an empty answer */ }
  enLecture = false; if (b) { rates = 0; if (muet) { muet = false; dernierRecu = 0; } if (version === null) version = b.version; else if (b.version !== version && !CONTRACT.pending.size) { location.reload(); return; } try { recu(b); } catch (e) { accroc(e); } } else if (++rates >= 3 && !muet) { muet = true; SOUND.hush(); majLigne(); }
  minuteur = setTimeout(relire, encore ? 50 : etat && (document.hidden || etat.enJeu) ? 30000 : 3000); encore = false;
}

// ───────────────────────── Loop ─────────────────────────
let dtVu = 0; window.mesure = 0; const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let reqs = [], msCPU = 0, msGPU = 0, nM = 0, nG = 0;
// Gauge reflections, calls, alert bars: paused CSS animations, moved forward here (see the top of studio.css)
function avanceCSS() { const t = temps*1000; for (const a of document.getAnimations()) if (a instanceof CSSAnimation && a.playState === 'paused') a.currentTime = t; }
function image(dt) {
  const t0 = performance.now(); if (dt) pas(dt); majLumiere(dt || .033);
  if (trajet) { trajet.t = Math.min(1, trajet.t+(dt || .033)/.55); const k = doux(0, 1, trajet.t); for (const c of ['k', 'x', 'y', 'z']) cam[c] = c === 'k' ? Math.exp(mel(Math.log(trajet.de.k), Math.log(trajet.a.k), k)) : mel(trajet.de[c], trajet.a[c], k); if (trajet.a.az !== undefined) cam.az = mel(trajet.de.az, trajet.a.az, k); if (trajet.t >= 1) trajet = null; camSale(); }
  if (Math.abs(rot) > .002) { const d = rot*(1-Math.exp(-(dt || .033)*7)); rot -= d; pivote(d); }
  if (etatChange) { etatChange = false; majEtiquettes(); majEcrans(); } dtVu = dt; dessineVivant(); dessineSurvol();
  let q = null; if (ext && reqs.length < 4) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } rendImage(temps); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); reqs.push(q); }
  if (reqs.length && gl.getQueryParameter(reqs[0], gl.QUERY_RESULT_AVAILABLE)) { const r = reqs.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { nG++; msGPU += (gl.getQueryParameter(r, gl.QUERY_RESULT)/1e6-msGPU)/Math.min(nG, 90); } gl.deleteQuery(r); }
  if (!reduit) { if (camBouge) { placeEtiquettes(); camBouge = false; } majBulles(); } avanceCSS(); const e = performance.now()-t0; nM++; if (nM > 5) msCPU += (e-msCPU)/Math.min(nM-5, 90); window.mesure = +(msCPU+msGPU).toFixed(2); window.mesureDetail = { processeur: +msCPU.toFixed(2), carte: +msGPU.toFixed(2) };
}
// A hiccup does not leave a dead frame: the page reloads, without insisting
const ACCROCS = VITRINE ? 'accrocs-vitrine' : 'accrocs';   // the demonstration of the guide does not count its failures with those of the real studio
function accroc(e) { console.error(e); if (accroc.vu || fige) return; accroc.vu = true; let n = 0; try { n = +sessionStorage.getItem(ACCROCS) || 0; sessionStorage.setItem(ACCROCS, n+1); } catch { n = 9; } dire(n < 3 ? T('The drawing hit a snag, reloading the page') : T('The drawing hit a snag: close the window and open it again'), 3600); if (n < 3) setTimeout(() => location.reload(), 4000); }
setTimeout(() => { try { sessionStorage.removeItem(ACCROCS); } catch { /* nothing */ } }, 600000);
let avant = 0, prochaine = 0, nImg = 0, roule = false; // thirty frames per second at most, whatever the screen; fifteen at night when you are away, except for an alert, a gesture on the page or a shooting star
let geste = -1e9; for (const q of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(q, () => { geste = performance.now(); }, { capture: true, passive: true });
const cadence = () => PC.nuit > .99 && !etat.pc.present && ALERTE.jaune+ALERTE.rouge < .001 && !trajet && Math.abs(rot) < .002 && performance.now()-geste > 8000 && !PC.file ? 1000/15 : 1000/30;
function reveille() { if (roule || !PLAN) return; roule = true; avant = performance.now(); requestAnimationFrame(tour); }
function tour(t) {
  if (accroc.vu) { roule = false; return; }
  try {
    if (fige) { image(0); if (++nImg < 4) requestAnimationFrame(tour); else roule = false; return; }
    if (dort()) { if (document.hidden || !aDessiner) { roule = false; return; } aDessiner--; requestAnimationFrame(tour); image(0); return; }
    requestAnimationFrame(tour); if (t < prochaine-1) return; const C = cadence(); prochaine = t-prochaine > 90 ? t+C : prochaine+C; const d = t-avant; avant = t; image(Math.min(.07, Math.max(.001, d/1000)));
  } catch (e) { roule = false; accroc(e); }
}
toile.addEventListener('webglcontextlost', e => { e.preventDefault(); accroc('graphics card'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { aDessiner = 2; reveille(); relire(); } });
if (PARAM.has('mesure')) setInterval(() => console.log('MESURE', window.mesure, JSON.stringify(window.mesureDetail), 'scenery redrawn', nbDecor, 'shapes', decor.b.n+decor.s.n+decor.c.n, 'moving', vivant.b.n+vivant.s.n+vivant.c.n), 1500);

function ouvrirExemple() {
  avanceVite = true; recu(EXEMPLE.lire()); const n = Math.round((parseFloat(PARAM.get('avance')) || 0)*30); for (let i = 0; i < Math.max(n, 1); i++) pas(1/30); avanceVite = false; for (const s of PLAN.salles) s.lum = null; majLumiere(.03, true);
  const f = PARAM.get('fiche') || (PARAM.has('archives') ? '#archives' : PARAM.has('eteintes') ? '#eteintes' : PARAM.has('bureau') ? '#bureau' : ''); if (f) ouvre(f, true); if (PARAM.has('pc')) { prevoit = PARAM.get('pc') === '2'; pcOuvert = true; majPC(); } etatChange = true; reveille(); if (VITRINE && parent !== window) requestAnimationFrame(() => requestAnimationFrame(() => parent.postMessage('studio pret', '*')));
}
majLigne();
// The demo served by the engine keeps the real settings, and reloads when a file of web/ changes
async function suitMoteur() { try { const b = await MOTEUR.lire(); if (version === null) version = b.version; else if (version !== b.version && !CONTRACT.pending.size) location.reload(); } catch { /* the demo goes on alone */ } }
$('wip').hidden = !PARAM.has('wip');
if (FICTIF) { const s = document.createElement('script'); s.src = 'exemple.js'; s.onload = async () => { if (SERVI && !fige) { await suitMoteur(); setInterval(suitMoteur, 3000); } ouvrirExemple(); }; document.head.appendChild(s); } else relire();

