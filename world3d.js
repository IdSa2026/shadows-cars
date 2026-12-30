// Shadows Cars – 3D world renderer (three.js). The game logic lives in index.html; this file only draws it.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------- street layout (x across, z = -track distance) ---------- */
const RH=3.6, X_DY=-3.85, X_ONC=-11.1, X_PARK=-13.6, X_RSW=7.6, LAMP_X=-14.0, LAMP_HX=-10.4, LAMP_SP=20;
const THEMES=[
 {top:0x07010c,mid:0x2a0618,hor:0xd03a4a,fog:0x2a0812,fogD:.008,neon:[0xff2040,0xff7080,0xffffff,0xc01030],lamp:0xff6070,wx:'rain',wxn:.6,wxc:0xffc0c8,right:'city',left:'spikes',lit:.22,bld:0x140a14,wet:1},
 {top:0x140300,mid:0x4a1000,hor:0xe07028,fog:0x4a1806,fogD:.008,neon:[0xff7a20,0xffb040,0xff4010,0xffd060],lamp:0xff9a40,wx:'embers',wxc:0xffa040,right:'rocks',left:'braziers',lit:0,bld:0x1a0c08,wet:.55},
 {top:0x020a1c,mid:0x0b2c52,hor:0x7ac8e8,fog:0x1e4a68,fogD:.008,neon:[0x80e8ff,0xffffff,0x40b0ff,0xb0f0ff],lamp:0xa0e8ff,wx:'snow',wxc:0xf0f8ff,right:'ice',left:'crystals',lit:0,bld:0x10223a,wet:.7},
 {top:0x020900,mid:0x0d2a08,hor:0x9ad048,fog:0x18300f,fogD:.0085,neon:[0x9cff2e,0x40ff90,0xe0ff40,0x60ff20],lamp:0xb0ff60,wx:'rain',wxn:.55,wxc:0xc8ffb0,right:'trees',left:'barrels',lit:0,bld:0x0c160a,wet:1},
 {top:0x120624,mid:0x3a1450,hor:0xe0906a,fog:0x6a3450,fogD:.0062,neon:[0x00f0ff,0xff2bd6,0xffd23a,0xa04bff],lamp:0xffb35c,wx:'rain',wxn:1,wxc:0xc8d4ff,right:'city',left:'palms',lit:.55,bld:0x1a1426,wet:1}];
const SIGNS=['HOTEL','ARCADE','TURBO','PIZZA','NEON','DINER','RACE','CAFE','SHADOW','GARAGE','24 HR','MOTEL','IVER','DANCE','BURGER','GAMES'];
const F=v=>(+v).toFixed(3);
const md=(a,n)=>((a%n)+n)%n;
const hsh=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const C=(c,k=1)=>new THREE.Color(c).multiplyScalar(k);

/* ---------- geometry helpers ---------- */
function prep(g){g=g.index?g.toNonIndexed():g;if(g.attributes.uv)g.deleteAttribute('uv');g.computeVertexNormals();return g}
function tbox(x0,x1,y0,y1,z0,z1,tp=0,rs=0,fs=0){const xa=x0+tp,xb=x1-tp,za=z0+rs,zb=z1-fs;
  const v=[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[xa,y1,za],[xb,y1,za],[xb,y1,zb],[xa,y1,zb]];
  const f=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]],p=[];
  for(const t of f)for(const i of [t[0],t[2],t[1]])p.push(...v[i]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();return g}
function canvasTex(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const dotTex=canvasTex(64,64,(g,w)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.5)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
const flameTex=canvasTex(128,128,(g)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,240,1)');r.addColorStop(.18,'rgba(255,220,120,.95)');r.addColorStop(.45,'rgba(255,110,20,.6)');r.addColorStop(1,'rgba(255,40,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);
  g.globalCompositeOperation='lighter';for(let i=0;i<9;i++){const a=i/9*Math.PI*2;g.save();g.translate(64,64);g.rotate(a);const lg=g.createLinearGradient(0,0,56,0);lg.addColorStop(0,'rgba(255,160,40,.7)');lg.addColorStop(1,'rgba(255,60,0,0)');g.fillStyle=lg;g.beginPath();g.moveTo(0,-7);g.quadraticCurveTo(30,-5,58,0);g.quadraticCurveTo(30,5,0,7);g.fill();g.restore()}});
const coneAlpha=canvasTex(4,128,(g)=>{const l=g.createLinearGradient(0,0,0,128);l.addColorStop(0,'#fff');l.addColorStop(.25,'#888');l.addColorStop(1,'#000');g.fillStyle=l;g.fillRect(0,0,4,128)},false);
const mats={};
const M=(key,make)=>mats[key]||(mats[key]=make());
function paintMat(c){return M('p'+c,()=>new THREE.MeshPhysicalMaterial({color:c,roughness:.3,metalness:.18,clearcoat:1,clearcoatRoughness:.07,flatShading:true,envMapIntensity:.75}))}
const glassMat=()=>M('glass',()=>new THREE.MeshPhysicalMaterial({color:0x0a0e18,roughness:.06,metalness:.7,envMapIntensity:1.6,flatShading:true}));
const darkMat=()=>M('dark',()=>new THREE.MeshStandardMaterial({color:0x0e0e12,roughness:.55,metalness:.2,flatShading:true}));
const chromeMat=()=>M('chrome',()=>new THREE.MeshStandardMaterial({color:0xffffff,roughness:.14,metalness:1,envMapIntensity:1.4}));
const tyreMat=()=>M('tyre',()=>new THREE.MeshStandardMaterial({color:0x0b0b0d,roughness:.88}));
const rimMat=()=>M('rim',()=>new THREE.MeshStandardMaterial({color:0x9aa0aa,roughness:.25,metalness:1}));
const basic=(c,k=1,o={})=>new THREE.MeshBasicMaterial({color:C(c,k),toneMapped:false,...o});
const rimTex=canvasTex(128,128,(g)=>{g.fillStyle='#1a1c22';g.beginPath();g.arc(64,64,62,0,7);g.fill();g.strokeStyle='#c8ccd4';g.lineWidth=12;g.beginPath();g.arc(64,64,52,0,7);g.stroke();for(let i=0;i<5;i++){g.save();g.translate(64,64);g.rotate(i*Math.PI*2/5);g.fillStyle='#d8dce4';g.fillRect(-6,-50,12,44);g.restore()}g.fillStyle='#e8ecf2';g.beginPath();g.arc(64,64,12,0,7);g.fill()});
const plateTex=t=>canvasTex(256,80,(g,w,h)=>{g.fillStyle='#f2f2ee';g.fillRect(0,0,w,h);g.strokeStyle='#222';g.lineWidth=6;g.strokeRect(4,4,w-8,h-8);g.fillStyle='#12121a';g.font='bold 48px Bungee,Impact,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t||'SHADOW',w/2,h/2+3)});
const decalTex=(t,col)=>canvasTex(256,64,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle=col;g.font='bold 38px Bungee,Impact,sans-serif';g.textBaseline='middle';g.fillText(t,6,h/2+2)});
const stripeTex=canvasTex(128,64,(g,w,h)=>{['#ff8a2a','#ff3c8a','#a04bff','#00d8ff'].forEach((c,i)=>{g.fillStyle=c;g.beginPath();g.moveTo(i*26,h);g.lineTo(i*26+18,h);g.lineTo(i*26+18+40,0);g.lineTo(i*26+40,0);g.fill()})});

/* ---------- cars ---------- */
function wheel(r,w,side){const g=new THREE.Group(),spin=new THREE.Group();g.add(spin);
  const t=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,22).rotateZ(Math.PI/2),tyreMat());spin.add(t);
  const rim=new THREE.Mesh(new THREE.CircleGeometry(r*.68,20),new THREE.MeshStandardMaterial({map:rimTex,metalness:.9,roughness:.3}));rim.rotation.y=side*Math.PI/2;rim.position.x=side*(w/2+.006);spin.add(rim);
  g.userData={spin,r};return g}
function addLights(grp,list,z,mats){for(const L of list){let m;
  if(L.length===3){const [x,y,r]=L;const o=new THREE.Mesh(new THREE.RingGeometry(r*.62,r,24),mats.ring);const i=new THREE.Mesh(new THREE.CircleGeometry(r*.62,20),mats.tail);for(const q of[o,i]){q.position.set(x,y,z-.012);q.rotation.y=Math.PI;grp.add(q)}if(mats.glow){const gs=new THREE.Sprite(mats.glow);gs.scale.setScalar(r*4.2);gs.position.set(x,y,z-.06);grp.add(gs)}}
  else{const [x0,x1,y0,y1]=L;m=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,y1-y0),mats.tail);m.position.set((x0+x1)/2,(y0+y1)/2,z-.012);m.rotation.y=Math.PI;grp.add(m)}}}
function addPlate(grp,x,y,z,txt){const p=new THREE.Mesh(new THREE.PlaneGeometry(.38,.12),new THREE.MeshStandardMaterial({map:plateTex(txt),roughness:.5}));p.position.set(x,y,z-.014);p.rotation.y=Math.PI;grp.add(p)}
function addExhaust(grp,list,mats){const fl=[];for(const [x,y,z] of list){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.16,14).rotateX(Math.PI/2),chromeMat());pipe.position.set(x,y,z-.04);grp.add(pipe);
    const hole=new THREE.Mesh(new THREE.CircleGeometry(.04,12),darkMat());hole.position.set(x,y,z-.125);hole.rotation.y=Math.PI;grp.add(hole);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,color:C(0xffffff,2.2),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.position.set(x,y,z-.2);grp.add(s);fl.push(s)}return fl}
function tailMats(){return{tail:basic(0xff1208,1),ring:basic(0xff5a10,1),glow:new THREE.SpriteMaterial({map:dotTex,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false})}}
// ---- sculpted body: loft through cross-sections (rear z=0 -> nose) ----
function loft(st,ring,closeEnds=true){const R=st.map(ring),n=R[0].length,p=[];let cx=0,cy=0,cz=0,k=0;
  for(const r of R)for(const q of r){cx+=q[0];cy+=q[1];cz+=q[2];k++}cx/=k;cy/=k;cz/=k;
  const tri=(a,b,c)=>{const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12)return;const mx=(a[0]+b[0]+c[0])/3-cx,my=(a[1]+b[1]+c[1])/3-cy,mz=(a[2]+b[2]+c[2])/3-cz;
    if(nx*mx+ny*my+nz*mz<0)p.push(...a,...c,...b);else p.push(...a,...b,...c)};
  for(let s=0;s<R.length-1;s++)for(let i=0;i<n;i++){const j=(i+1)%n,a=R[s][i],b=R[s][j],c=R[s+1][j],d=R[s+1][i];tri(a,b,c);tri(a,c,d)}
  if(closeEnds)for(const r of[R[0],R[R.length-1]]){const m=[0,0,0];for(const q of r){m[0]+=q[0]/n;m[1]+=q[1]/n;m[2]+=q[2]/n}for(let i=0;i<n;i++)tri(m,r[i],r[(i+1)%n])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();return g}
// body stations: z, bottom half-width, shoulder half-width, shoulder y, deck half-width, deck y, bottom y
const HB=[[0,.93,.99,.5,.8,.64,.15],[.06,.99,1.06,.52,.84,.67,.13],[.98,1.0,1.07,.53,.85,.72,.13],[1.12,.94,.98,.52,.8,.735,.13],[1.55,.9,.93,.5,.77,.72,.13],
  [1.9,.92,.96,.49,.77,.66,.13],[2.05,.97,1.02,.48,.79,.62,.13],[2.5,.97,1.02,.43,.76,.5,.14],[2.74,.9,.94,.35,.7,.39,.15],[2.88,.82,.84,.25,.62,.29,.17],[2.92,.74,.75,.21,.55,.24,.19]];
const hbAt=(z,i)=>{for(let s=0;s<HB.length-1;s++){const a=HB[s],b=HB[s+1];if(z<=b[0]){const t=Math.max(0,(z-a[0])/(b[0]-a[0]));return a[i]+(b[i]-a[i])*t}}return HB[HB.length-1][i]};
function heroSupercar(c,a,o){const body=new THREE.Group(),wh=[];const P=paintMat(c),Ac=paintMat(a),D=darkMat();
  const add=(g,m)=>{const q=new THREE.Mesh(g,m);body.add(q);return q};
  add(loft(HB,([z,wb,ws,ys,wt,yt,yb])=>[[-wb,yb,z],[-ws,ys,z],[-wt,yt,z],[wt,yt,z],[ws,ys,z],[wb,yb,z]]),P);
  // black sills between the arches + rocker under the doors
  for(const s of[-1,1])add(loft([[1.02,0],[1.5,0],[1.95,0]].map(([z])=>[z]),([z])=>{const w=hbAt(z,1)+.012;return[[s*(w-.06),.12,z],[s*w,.15,z],[s*w,.27,z],[s*(w-.04),.27,z]]}),D);
  // canopy: raked glass with body-colour roof and pillars
  const CAB=[[1.1,.66,.47,1.04],[1.3,.7,.52,1.11],[1.62,.71,.52,1.11],[1.86,.71,.5,1.02],[2.35,.72,.64,.6]];
  const glass=M('glass2',()=>new THREE.MeshPhysicalMaterial({color:0x121a2c,roughness:.06,metalness:.15,clearcoat:1,envMapIntensity:1.3,flatShading:true}));
  add(loft(CAB,([z,wb,wt,yt])=>{const yb=hbAt(z,5)-.02;return[[-wb,yb,z],[-wt,yt,z],[wt,yt,z],[wb,yb,z]]}),glass);
  add(loft([[1.27,.53,1.115],[1.62,.535,1.115],[1.84,.51,1.03]],([z,w,y])=>[[-w,y,z],[-w*.9,y+.018,z],[w*.9,y+.018,z],[w,y,z]]),P);
  for(const s of[-1,1]){add(loft([[1.86,0],[2.36,0]].map(([z])=>[z]),([z])=>{const t=(z-1.86)/.5,y=1.02+(.6-1.02)*t+.005,w=(.5+(.64-.5)*t)+.005;const wb=.71+.01*t;return[[s*w,y,z],[s*(w+.03),y+.012,z],[s*(wb*.98),y-.04,z],[s*(w-.02),y-.01,z]]}),P);
    // rear quarter (sail) panel
    add(loft([[1.08,0],[1.32,0]].map(([z])=>[z]),([z])=>{const t=(z-1.08)/.24;const y=.73+(1.1-.73)*t;return[[s*.6,.72,z],[s*.66,.72,z],[s*(.48+.04*t),y,z],[s*(.42+.06*t),y,z]]}),P)}
  // side mirrors on stalks
  for(const s of[-1,1]){const st=add(new THREE.BoxGeometry(.12,.025,.04),D);st.position.set(s*.78,.7,2.02);const mh=add(tbox(-.07,.07,-.045,.045,-.06,.04,.01,.01,.02),P);mh.position.set(s*.88,.72,2.02);
    const mg=add(new THREE.PlaneGeometry(.12,.07),glass);mg.position.set(s*.88,.72,1.955);mg.rotation.y=Math.PI}
  // side intakes ahead of the rear wheels, with strakes
  for(const s of[-1,1]){const z0=1.0,z1=1.42;const w0=hbAt(z0,2)+.004,w1=hbAt(z1,2)+.004;
    add(loft([[z0,w0],[z1,w1]],([z,w])=>[[s*(w-.02),.3,z],[s*w,.3,z],[s*w,.47,z],[s*(w-.02),.47,z]]),D);
    for(const y of[.35,.4,.45])add(tbox(s>0?w0-.005:-w0-.015,s>0?w0+.015:-w0+.005,y,y+.012,z0+.02,z1-.02),P)}
  // racing stripes following the body side
  const stripe=(s,t0,t1,m)=>add(loft(HB.slice(1,10),([z,wb,ws,ys,wt,yt,yb])=>{const q=t=>[s*(wb+(ws-wb)*t+.006),yb+(ys-yb)*t,z];return[q(t0),q(t1),[q(t1)[0]-s*.004,q(t1)[1],z],[q(t0)[0]-s*.004,q(t0)[1],z]]},false),m);
  for(const s of[-1,1]){stripe(s,.74,.84,Ac);stripe(s,.88,.92,M('stripeO',()=>basic(0xff8a2a,1.0)))}
  // deck stripes over the nose
  for(const x of[-.16,.16])add(loft(HB.slice(5,10),([z,wb,ws,ys,wt,yt])=>[[x-.07,yt+.004,z],[x+.07,yt+.004,z],[x+.07,yt+.001,z],[x-.07,yt+.001,z]],false),Ac);
  // pop-up headlight covers, nose slot, indicators
  for(const s of[-1,1]){const z0=2.42,z1=2.68;add(tbox(s>0?.36:-.7,s>0?.7:-.36,hbAt(z1,5)+.004,hbAt(z0,5)+.03,z0,z1,.02,0,.03),P);
    const ind=add(new THREE.PlaneGeometry(.16,.04),M('amber',()=>basic(0xffa020,1.6)));ind.position.set(s*.6,.24,2.885);ind.rotation.x=-.3;
    const hl=add(new THREE.PlaneGeometry(.18,.045),M('hlw',()=>basic(0xfff2dc,2.2)));hl.position.set(s*.4,.27,2.895);hl.rotation.x=-.3}
  add(tbox(-.5,.5,.18,.215,2.86,2.93),D);
  // arch trims
  const archM=M('arch',()=>new THREE.MeshStandardMaterial({color:0x0a0a0d,roughness:.8,side:THREE.DoubleSide}));
  for(const [z,r] of[[.56,.35],[2.2,.32]])for(const s of[-1,1]){const g=new THREE.RingGeometry(r+.015,r+.075,20,1,0,Math.PI);const m=add(g,archM);m.rotation.y=s*Math.PI/2;m.position.set(s*(hbAt(z,1)+.035),r,z)}
  // engine bay: black tray, teal intake pipes and chrome plenum under louvres
  add(tbox(-.66,.66,.7,.74,.16,1.04),D);
  const teal=M('teal',()=>new THREE.MeshStandardMaterial({color:0x1fd6c8,emissive:0x0d6a64,roughness:.3,metalness:.6}));
  for(const z of[.28,.46,.64,.82]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.1,10).rotateZ(Math.PI/2),teal);p.position.set(0,.77,z);body.add(p)}
  for(const z of[.19,.37,.55,.73,.91])add(tbox(-.67,.67,.8,.82,z-.035,z+.035),D);
  add(tbox(-.24,.24,.76,.9,.42,.86,.03),chromeMat());for(let i=0;i<6;i++){const t=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.06,10),D);t.position.set(-.13+(i%3)*.13,.93,.52+(i>2?.22:0));body.add(t)}
  // rear fascia: black light band, decals, plate, diffuser, exhausts
  add(loft([[-.022],[.01]],([z])=>[[-.86,.29,z],[-.89,.58,z],[.89,.58,z],[.86,.29,z]]),D);
  const sp=add(new THREE.PlaneGeometry(.5,.07),new THREE.MeshBasicMaterial({map:stripeTex,transparent:true}));sp.position.set(-.55,.62,-.004);sp.rotation.y=Math.PI;
  for(const [tx,x] of[['IVER RACING',-.52],['TURBO NITE',.52]]){const d=add(new THREE.PlaneGeometry(.42,.07),new THREE.MeshBasicMaterial({map:decalTex(tx,'#202028'),transparent:true}));d.position.set(x,.235,-.004);d.rotation.y=Math.PI}
  const tm=tailMats();addLights(body,[[-.64,.44,.105],[-.36,.44,.105],[.36,.44,.105],[.64,.44,.105]],-.03,tm);addPlate(body,0,.225,-.006,o.pt);
  add(tbox(-.78,.78,.07,.155,-.05,.3),D);for(const x of[-.54,-.27,0,.27,.54])add(tbox(x-.012,x+.012,.05,.155,-.06,.22),D);
  const fl=addExhaust(body,[[-.37,.11,0],[-.21,.11,0],[.21,.11,0],[.37,.11,0]],tm);
  // wing: endplates, swan-neck struts, accent strip; aerial
  for(const s of[-1,1]){add(tbox(s>0?.92:-.965,s>0?.965:-.92,.98,1.17,-.05,.47,0,.12,.1),P);add(tbox(s>0?.92:-.965,s>0?.965:-.92,.95,.99,.02,.4),Ac);add(tbox(s*.45-.03,s*.45+.03,.78,1.06,.12,.3,0,.03,.03),D)}
  add(tbox(-.97,.97,1.05,1.115,-.02,.44,0,.02,.08),P);add(tbox(-.97,.97,1.115,1.124,-.01,.08),Ac);
  const ae=new THREE.Mesh(new THREE.CylinderGeometry(.006,.008,.6,4),D);ae.position.set(-.5,1.13,1.25);ae.rotation.x=-.25;body.add(ae);
  for(const [x,z,r,w,front] of[[-.95,.56,.35,.34,0],[.95,.56,.35,.34,0],[-.9,2.2,.32,.26,1],[.9,2.2,.32,.26,1]]){const g=wheel(r,w,Math.sign(x));g.position.set(x,r,z);g.userData.front=front;wh.push(g)}
  return{body,wheels:wh,flames:fl,tm,h:1.13,len:2.92}}
function genericCar(id,c,a,o,MODELS){const Mo=MODELS[id],body=new THREE.Group(),wh=[],tm=tailMats();
  const parts=Mo.parts(c,a,{ph:0,hc:o.hc,sc:o.sc,pt:o.pt}),G='#141418';
  const matFor=col=>{if(col===c)return paintMat(c);if(col===a)return paintMat(a);if(col==='#101828')return glassMat();if(col===G||col==='#151515')return tyreMat();
    const cc=new THREE.Color(col),lum=(cc.r+cc.g+cc.b)/3,grey=Math.abs(cc.r-cc.g)<.05&&Math.abs(cc.g-cc.b)<.05;if(grey&&lum>.35)return chromeMat();if(lum<.12)return darkMat();return paintMat('#'+cc.getHexString())};
  let rearZ=0;
  for(const p of parts){if(p.sph){const [x,y,z,r]=p.sph;const s=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),paintMat(p.c||a));s.position.set(x,y,z);body.add(s);continue}
    const [x0,x1,y0,y1,z0,z1]=p.b;
    if(p.c===G){const r=(y1-y0)/2,w=x1-x0,g=wheel(r,w,x0<0?-1:1);g.position.set((x0+x1)/2,r,(z0+z1)/2);g.userData.front=(z0+z1)/2>Mo.l*.5;wh.push(g);continue}
    body.add(new THREE.Mesh(tbox(x0,x1,y0,y1,z0,z1,(p.t||0)*(x1-x0)/2,p.rs||0,p.fs||0),matFor(p.c)))}
  const spec={speedster:{bars:[[-.07,.07,.26,.36]],z:0},muscle:{bars:[[-.8,-.3,.5,.64],[.3,.8,.5,.64]],z:0,plate:[0,.4]},rally:{bars:[[-.86,-.7,.42,.72],[.7,.86,.42,.72]],z:0,plate:[0,.42]},
    kart:{bars:[],z:0},monster:{bars:[[-.74,-.62,1.15,1.52],[.62,.74,1.15,1.52]],z:0,plate:[0,1.08]},dragster:{bars:[[-.08,.42,.035],[.08,.42,.035]],z:-.18},
    twin:{bars:[[-.48,.8,.05],[.48,.8,.05]],z:.08},spike:{bars:[[-.48,.8,.05],[.48,.8,.05]],z:.08},triple:{bars:[[-.48,.8,.05],[.48,.8,.05]],z:.08},blaster:{bars:[[-.48,.8,.05],[.48,.8,.05]],z:.08}}[id]||{bars:[],z:0};
  addLights(body,spec.bars,spec.z,tm);if(spec.plate)addPlate(body,spec.plate[0],spec.plate[1],spec.z,o.pt);
  const fl=addExhaust(body,Mo.ex,tm);return{body,wheels:wh,flames:fl,tm,h:Mo.h,len:Mo.l}}
function buildCar(id,c,a,o,MODELS){const Mo=MODELS[id]||MODELS.speedster,k=Mo.k||1;const b=id==='supercar'?heroSupercar(c,a,o):genericCar(MODELS[id]?id:'speedster',c,a,o,MODELS);
  const root=new THREE.Group(),flip=new THREE.Group(),inner=new THREE.Group();root.add(flip);flip.add(inner);flip.position.y=b.h*.45*k;inner.position.y=-b.h*.45;
  inner.add(b.body);for(const w of b.wheels)inner.add(w);inner.rotation.y=Math.PI;inner.scale.setScalar(k);
  const sh=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),M('shadow',()=>new THREE.MeshBasicMaterial({map:dotTex,color:0x000000,transparent:true,opacity:.75,depthWrite:false})));
  sh.scale.set((Mo.w+.5)*k,1,(b.len+.8)*k);sh.position.set(0,.02,-b.len*k/2);root.add(sh);
  return{root,flip,body:b.body,wheels:b.wheels,flames:b.flames,tm:b.tm,len:b.len*k,h:b.h*k,brake:0,spd:0}}
function sedanGeo(){const body=prep(tbox(-.86,.86,.24,.74,-2.15,2.15,.04,.08,.18)),cab=prep(tbox(-.74,.74,.74,1.26,-1.05,1.0,.12,.28,.36)),wheelsG=[];
  for(const [x,z] of[[-.8,-1.35],[.8,-1.35],[-.8,1.35],[.8,1.35]]){const w=new THREE.CylinderGeometry(.33,.33,.24,12).rotateZ(Math.PI/2).translate(x,.33,z);wheelsG.push(prep(w))}
  return{body,cab,wheels:mergeGeometries(wheelsG),head:mergeGeometries([prep(new THREE.BoxGeometry(.34,.13,.04).translate(-.58,.55,2.16)),prep(new THREE.BoxGeometry(.34,.13,.04).translate(.58,.55,2.16))]),tail:mergeGeometries([prep(new THREE.BoxGeometry(.36,.12,.04).translate(-.6,.58,-2.16)),prep(new THREE.BoxGeometry(.36,.12,.04).translate(.6,.58,-2.16))])}}

/* ---------- materials with procedural windows / lava veins ---------- */
function windowMat(base,lit,warm){const m=new THREE.MeshStandardMaterial({color:base,roughness:.92,metalness:.05,envMapIntensity:.25});
  m.onBeforeCompile=s=>{s.uniforms.uLit={value:lit};s.uniforms.uWarm={value:new THREE.Color(...warm)};m.userData.sh=s;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;varying float vSeed;')
      .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;vSeed=instanceMatrix[3].x*.37+instanceMatrix[3].z*.113;\n#else\nvSeed=0.;\n#endif\nq=modelMatrix*q;vWP=q.xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;varying float vSeed;uniform float uLit;uniform vec3 uWarm;\nfloat h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec3 an=abs(vWN);if(an.y<.5){vec2 uv=an.x>.5?vec2(vWP.z,vWP.y):vec2(vWP.x,vWP.y);
        vec2 cl=uv/vec2(1.8,3.1);vec2 id=floor(cl),f=fract(cl);float win=step(.2,f.x)*step(f.x,.8)*step(.24,f.y)*step(f.y,.76)*step(1.,id.y);
        float h=h2(id+vSeed);float on=step(1.-uLit,h);vec3 wc=mix(uWarm,vec3(.55,.75,1.),step(.78,fract(h*7.3)));
        diffuseColor.rgb*=1.-win*.5;totalEmissiveRadiance+=win*on*wc*(.3+fract(h*13.)*.5);
        float shop=step(.5,uv.y)*step(uv.y,2.7)*step(.06,fract(uv.x/3.2))*step(fract(uv.x/3.2),.94);float so=step(.35,h2(vec2(floor(uv.x/3.2),vSeed)));
        totalEmissiveRadiance+=shop*so*uWarm*1.25*step(.5,uLit);}`)};return m}
function lavaMat(){const m=new THREE.MeshStandardMaterial({color:0x1a0c08,roughness:.9,flatShading:true});
  m.onBeforeCompile=s=>{s.uniforms.uT={value:0};m.userData.sh=s;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWP=(modelMatrix*q).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform float uT;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat n=sin(vWP.x*1.7+sin(vWP.y*2.1))*sin(vWP.y*1.3+vWP.z*.9)+sin(vWP.z*2.3+vWP.y*.7);float v=smoothstep(.12,0.,abs(n))*(.7+.3*sin(uT*2.+vWP.y));totalEmissiveRadiance+=vec3(1.,.35,.05)*v*3.;')};return m}

/* ---------- road shader (planar reflection with streaks, puddles and ripples) ---------- */
const RoadShader={name:'WetRoad',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uTime:{value:0},uFog:{value:new THREE.Color()},uFogD:{value:.01},uFinish:{value:-1e6},uLamp:{value:new THREE.Color()},uRain:{value:1},uWet:{value:1},uLine:{value:new THREE.Color(1,.75,.18)}},
  vertexShader:`uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vW;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main(){vUv=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
  #include <logdepthbuf_vertex>
  }`,
  fragmentShader:`uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;varying vec3 vW;uniform float uTime,uFogD,uFinish,uRain,uWet;uniform vec3 uFog,uLamp,uLine;
  #include <logdepthbuf_pars_fragment>
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float bd(float x,float a,float b){return step(a,x)*step(x,b);}
  vec3 walk(float x,float z){vec2 t=fract(vec2(x,z)/1.25);float seam=1.-bd(t.x,.03,.97)*bd(t.y,.03,.97);return vec3(.06,.055,.065)*(1.-seam*.45);}
  void main(){
  #include <logdepthbuf_fragment>
   float x=vW.x,z=vW.z;vec3 base;float refl;float mark=0.;vec3 mc=vec3(.8);
   float n1=vn(vW.xz*.32),n2=vn(vW.xz*1.6),grit=h21(floor(vW.xz*36.));
   float pud=smoothstep(.5,.62,n1*.72+n2*.28);
   if(x>${F(RH+.25)}){base=walk(x,z);refl=.35;}
   else if(x>${F(RH)}){base=vec3(.15,.14,.16);refl=.25;}
   else if(x>${F(X_ONC)}){base=vec3(.02,.02,.026)+grit*.012;refl=.8;
     float dash=step(fract(z/9.),.42);
     mark+=bd(x,-1.27,-1.13)*dash+bd(x,1.13,1.27)*dash+bd(x,${F(RH-.3)},${F(RH-.17)})+bd(x,-7.57,-7.43)*dash+bd(x,${F(X_ONC+.13)},${F(X_ONC+.26)});
     float yel=bd(x,${F(X_DY+.03)},${F(X_DY+.15)})+bd(x,${F(X_DY-.27)},${F(X_DY-.15)});mc=mix(vec3(.82),uLine,step(.5,yel));mark=clamp(mark+yel,0.,1.);
     if(abs(z-uFinish)<1.2&&x>-${F(RH)}&&x<${F(RH)}){float cc=mod(floor(x/.6)+floor((z-uFinish)/.6),2.);base=mix(vec3(.02),vec3(.85),cc);refl=.25;}
   } else if(x>${F(X_ONC-.25)}){base=vec3(.15,.14,.16);refl=.25;}
   else if(x>${F(X_PARK)}){base=vec3(.028,.026,.032)+grit*.01;refl=.75;mark=bd(fract(z/6.5),0.,.03);mc=vec3(.55);}
   else if(x>${F(X_PARK-.25)}){base=vec3(.15,.14,.16);refl=.25;}
   else {base=walk(x,z);refl=.35;}
   refl=mix(refl,1.,pud)*uWet;
   vec2 cell=floor(vW.xz/.75),lc=fract(vW.xz/.75)-.5;float ph=h21(cell);vec2 off=vec2(h21(cell+7.),h21(cell+13.))-.5;float tt=fract(uTime*1.25+ph);float d=length(lc-off*.45);
   float ring=smoothstep(.035,0.,abs(d-tt*.42))*(1.-tt)*uRain*step(.35,h21(cell+3.));
   vec2 uv=vUv.xy/vUv.w;float rough=1.-pud;
   uv.x+=(n2-.5)*.014*rough+ring*.012;uv.y+=ring*.016+(n1-.5)*.01*rough;
   vec3 r=vec3(0.);float ws=0.;float st=.006+.012*rough;
   for(int i=-5;i<=10;i++){float fi=float(i);float w=exp(-fi*fi/40.);vec2 o=vec2(0.,fi*st);r+=texture2D(tDiffuse,uv+o).rgb*w;ws+=w;}
   r/=ws;float lum=dot(r,vec3(.3,.55,.15));r*=smoothstep(.05,.9,lum)*1.3+.06;
   vec3 V=normalize(cameraPosition-vW);float fres=.2+.8*pow(1.-clamp(V.y,0.,1.),4.);
   vec3 col=base+r*refl*fres;
   col=mix(col,mc*.5+r*refl*fres*.25,mark*.9);col+=ring*.05;
   float lz=mod(z,${F(LAMP_SP)})-${F(LAMP_SP/2)};float pool=exp(-((x-(${F(LAMP_HX)}))*(x-(${F(LAMP_HX)}))*.07+lz*lz*.06));col+=uLamp*pool*.3;
   float fd=length(vW-cameraPosition);float f=1.-exp(-fd*fd*uFogD*uFogD);col=mix(col,uFog,f);
   gl_FragColor=vec4(col,1.);
  }`};
const SkyShader={uniforms:{top:{value:new THREE.Color()},mid:{value:new THREE.Color()},hor:{value:new THREE.Color()}},
  vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.9999;}',
  fragmentShader:`uniform vec3 top,mid,hor;varying vec3 vP;void main(){vec3 d=normalize(vP);float h=d.y;
   vec3 c=mix(hor,mid,smoothstep(.0,.14,h));c=mix(c,top,smoothstep(.16,.6,h));if(h<0.)c=mix(hor*.9,hor*.35,smoothstep(0.,-.2,h));
   float g=pow(max(dot(d,normalize(vec3(0.,.02,-1.))),0.),18.)*.9+pow(max(dot(d,normalize(vec3(0.,.02,-1.))),0.),4.)*.25;c+=hor*g*(1.-smoothstep(0.,.25,h));gl_FragColor=vec4(c,1.);}`};
const PostShader={uniforms:{tDiffuse:{value:null},uAmt:{value:.3},uVig:{value:.45}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform sampler2D tDiffuse;uniform float uAmt,uVig;varying vec2 vUv;void main(){vec2 d=vUv-vec2(.5,.56);float r=length(d*vec2(1.,.75));float m=smoothstep(.3,.72,r)*uAmt;vec4 c=vec4(0.);
   for(int i=0;i<8;i++){float t=float(i)/7.;c+=texture2D(tDiffuse,vUv-d*m*t*.07);}c/=8.;float v=smoothstep(1.,.25,r);gl_FragColor=vec4(c.rgb*mix(1.-uVig,1.,v),c.a);}`};

/* ---------- instanced helper ---------- */
function inst(geo,mat,n,color=false){const m=new THREE.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.count=0;if(color)m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(n*3),3);return m}
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_e=new THREE.Euler(),_c=new THREE.Color();
function put(im,x,y,z,sx=1,sy=1,sz=1,ry=0,col){const i=im.count++;if(i>=im.instanceMatrix.count){im.count--;return}_e.set(0,ry,0);_q.setFromEuler(_e);_m.compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz));im.setMatrixAt(i,_m);if(col!==undefined&&im.instanceColor)im.setColorAt(i,col)}

/* ======================================================================= */
export function createWorld3D(canvas,G){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0,.01);
  const camera=new THREE.PerspectiveCamera(46,1,.1,900);
  let W=1,H=1,PR=Math.min(devicePixelRatio||1,1.5),qual=1,theme=-1,TH=THEMES[4],T=0,frame=0;
  const rt=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});
  const composer=new EffectComposer(renderer,rt);composer.addPass(new RenderPass(scene,camera));
  const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.9,.4,1.6);composer.addPass(bloom);
  const post=new ShaderPass(PostShader);composer.addPass(post);composer.addPass(new OutputPass());
  // lights
  const hemi=new THREE.HemisphereLight(0x6040a0,0x100810,.22);scene.add(hemi);
  const key=new THREE.DirectionalLight(0xfff1e6,1.25);scene.add(key);scene.add(key.target);
  const fill=new THREE.PointLight(0xff8a50,0,30,1.6);scene.add(fill);
  // sky
  const sky=new THREE.Mesh(new THREE.SphereGeometry(800,32,16),new THREE.ShaderMaterial({...SkyShader,uniforms:THREE.UniformsUtils.clone(SkyShader.uniforms),side:THREE.BackSide,depthWrite:false,fog:false}));sky.renderOrder=-10;scene.add(sky);
  // road
  const road=new Reflector(new THREE.PlaneGeometry(34,420),{textureWidth:768,textureHeight:768,clipBias:.003,shader:RoadShader});road.rotation.x=-Math.PI/2;scene.add(road);
  const RU=road.material.uniforms;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(900,900).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x050407,roughness:1}));ground.position.y=-.02;scene.add(ground);
  // scenery instanced meshes
  const winM=windowMat(0x1a1426,.5,[1,.72,.42]);
  const bld=inst(new THREE.BoxGeometry(1,1,1).translate(0,.5,0),winM,260);
  const pil=inst(new THREE.BoxGeometry(1,1,1).translate(0,.5,0),new THREE.MeshStandardMaterial({color:0x3a3048,roughness:.7}),500,true);
  const neon=inst(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),500,true);
  const awn=inst(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.6}),120,true);
  const skyM=new THREE.MeshBasicMaterial({color:0xffffff,fog:false});const uHaze={value:new THREE.Color()};
  skyM.onBeforeCompile=sh=>{sh.uniforms.uHaze=uHaze;sh.vertexShader='varying float vH;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvH=position.y;');
    sh.fragmentShader='uniform vec3 uHaze;varying float vH;\n'+sh.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor.rgb=mix(uHaze,gl_FragColor.rgb,smoothstep(.0,.75,vH));\n#include <dithering_fragment>')};
  const sky2=inst(new THREE.BoxGeometry(1,1,1).translate(0,.5,0),skyM,90,true);
  const trunkG=new THREE.CylinderGeometry(.13,.24,8.4,6,6,false);{const p=trunkG.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)+4.2;p.setX(i,p.getX(i)+Math.pow(y/8.4,2)*.9);p.setY(i,y)}trunkG.computeVertexNormals()}
  const frondG=(()=>{const gs=[];for(let i=0;i<9;i++){const g=new THREE.PlaneGeometry(.7,3.4,1,6);const p=g.attributes.position;for(let j=0;j<p.count;j++){const v=p.getY(j)+1.7;const w=Math.sin(Math.min(1,v/3.4)*Math.PI)*.6+.15;p.setX(j,p.getX(j)*w);p.setZ(j,-Math.pow(v/3.4,2)*1.6);p.setY(j,v)}
      g.rotateX(-1.05);g.rotateY(i/9*Math.PI*2);g.translate(.9,8.3,0);gs.push(prep(g))}return mergeGeometries(gs)})();
  const palmM=new THREE.MeshStandardMaterial({color:0x0c1410,roughness:.9,side:THREE.DoubleSide,flatShading:true});
  const trunks=inst(prep(trunkG),palmM,40),fronds=inst(frondG,palmM,40);
  const poleG=mergeGeometries([prep(new THREE.CylinderGeometry(.09,.13,7.6,8).translate(0,3.8,0)),prep(new THREE.BoxGeometry(3.7,.12,.12).translate(1.85,7.5,0)),prep(new THREE.BoxGeometry(.7,.16,.34).translate(3.6,7.42,0))]);
  const poles=inst(poleG,new THREE.MeshStandardMaterial({color:0x121018,roughness:.5,metalness:.6}),40);
  const bulbs=inst(new THREE.BoxGeometry(.5,.05,.24),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),40,true);
  const coneM=new THREE.MeshBasicMaterial({color:0xffffff,alphaMap:coneAlpha,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,fog:false});
  const cones=inst(new THREE.ConeGeometry(2.4,7.3,24,1,true).translate(0,-3.65,0),coneM,40,true);
  const gantG=mergeGeometries([prep(new THREE.CylinderGeometry(.14,.18,6.6,8).translate(0,3.3,0)),prep(new THREE.BoxGeometry(8.8,.2,.2).translate(-4.4,6.3,0)),...[-6.9,-4.6,-2.3].map(x=>prep(new THREE.BoxGeometry(.48,1.3,.4).translate(x,5.55,0)))]);
  const gants=inst(gantG,new THREE.MeshStandardMaterial({color:0x0f0d14,roughness:.6,metalness:.5}),6);
  const sigG=inst(new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),40,true);
  const sd=sedanGeo(),carBodyM=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.35,metalness:.3,clearcoat:.8,flatShading:true});
  const parkB=inst(sd.body,carBodyM,70,true),parkC=inst(sd.cab,glassMat(),70),parkW=inst(sd.wheels,tyreMat(),70);
  const trB=inst(sd.body,carBodyM,10,true),trC=inst(sd.cab,glassMat(),10),trW=inst(sd.wheels,tyreMat(),10),trH=inst(sd.head,basic(0xfff2d8,4),10),trT=inst(sd.tail,basic(0xff1010,2.5),10);
  const glareM=new THREE.SpriteMaterial({map:dotTex,color:C(0xfff0d0,2.5),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
  const glares=Array.from({length:20},()=>{const s=new THREE.Sprite(glareM);s.scale.set(1.6,1.0,1);scene.add(s);return s});
  // theme props
  const rockI=inst(new THREE.IcosahedronGeometry(1,0),lavaMat(),130),crysI=inst(new THREE.CylinderGeometry(.6,1,1,6).translate(0,.5,0),new THREE.MeshPhysicalMaterial({color:0x9fdcff,roughness:.08,metalness:.1,transparent:true,opacity:.75,emissive:0x1a5a8a,flatShading:true}),150);
  const treeG=(()=>{const gs=[prep(new THREE.CylinderGeometry(.18,.4,7,6).translate(0,3.5,0))];for(let i=0;i<6;i++){const b=new THREE.CylinderGeometry(.05,.12,2.6,4).translate(0,1.3,0);b.rotateZ((i%2?1:-1)*(.7+i*.08));b.rotateY(i*1.7);b.translate(0,3+i*.6,0);gs.push(prep(b))}return mergeGeometries(gs)})();
  const treeI=inst(treeG,new THREE.MeshStandardMaterial({color:0x0b140a,roughness:1,flatShading:true}),110);
  const spikeI=inst(new THREE.ConeGeometry(.8,1,5).translate(0,.5,0),new THREE.MeshStandardMaterial({color:0x0a0408,roughness:.4,metalness:.6,emissive:0x2a0006,flatShading:true}),80);
  const barrelI=inst(new THREE.CylinderGeometry(.32,.32,.9,12).translate(0,.45,0),new THREE.MeshStandardMaterial({color:0x1d3a10,roughness:.6}),40),barrelTop=inst(new THREE.CircleGeometry(.3,12).rotateX(-Math.PI/2).translate(0,.91,0),basic(0x9cff2e,3),40);
  const lavaRiver=new THREE.Mesh(new THREE.PlaneGeometry(70,420).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:{uT:{value:0}},vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'uniform float uT;varying vec3 vW;void main(){float n=sin(vW.x*.6+uT)*sin(vW.z*.35+uT*.7)+sin(vW.z*.9-uT*1.3+vW.x*.2);float v=.5+.5*n;gl_FragColor=vec4(vec3(1.,.32,.04)*(1.2+v*1.8)+vec3(1.,.8,.3)*smoothstep(.85,1.,v)*2.,1.);}',toneMapped:false}));lavaRiver.position.set(48,-.01,0);
  const allInst=[bld,pil,neon,awn,trunks,fronds,poles,bulbs,cones,gants,sigG,parkB,parkC,parkW,rockI,crysI,treeI,spikeI,barrelI,barrelTop];
  for(const m of[...allInst,trB,trC,trW,trH,trT])scene.add(m);scene.add(sky2);scene.add(lavaRiver);
  // signs
  const signTex={};const signTx=(w,c)=>{const k=w+c;return signTex[k]||(signTex[k]=canvasTex(128,128*Math.max(4,w.length)*.62|0,(g,cw,ch)=>{g.fillStyle='#07040c';g.fillRect(0,0,cw,ch);const css='#'+new THREE.Color(c).getHexString();g.strokeStyle=css;g.lineWidth=7;g.strokeRect(8,8,cw-16,ch-16);g.font=`bold ${Math.min(72,ch/w.length*.8)|0}px Bungee,Impact,sans-serif`;g.textAlign='center';g.textBaseline='middle';
    for(let i=0;i<w.length;i++){const y=(i+.5)*ch/w.length;g.shadowColor=css;g.shadowBlur=14;g.fillStyle=css;g.fillText(w[i],cw/2,y);g.shadowBlur=0;g.fillStyle='rgba(255,255,255,.85)';g.fillText(w[i],cw/2,y)}}))};
  const signs=Array.from({length:30},()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({toneMapped:false,color:C(0xffffff,2.2)}));m.visible=false;scene.add(m);return m});
  const braz=Array.from({length:16},()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,color:C(0xffffff,2.5),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.visible=false;scene.add(s);return s});
  /* ---------- precipitation ---------- */
  function makeLines(n,box,len,op){const pos=new Float32Array(n*6),e=new Float32Array(n*2);for(let i=0;i<n;i++){const x=box[0]+Math.random()*(box[1]-box[0]),y=Math.random()*box[3],z=box[4]+Math.random()*(box[5]-box[4]);pos.set([x,y,z,x,y,z],i*6);e[i*2+1]=1}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aE',new THREE.BufferAttribute(e,1));
    const m=new THREE.ShaderMaterial({uniforms:{uT:{value:0},uFall:{value:18},uVz:{value:10},uLen:{value:len},uH:{value:box[3]},uZ0:{value:box[4]},uD:{value:box[5]-box[4]},uCol:{value:new THREE.Color(1,1,1)},uOp:{value:op}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,
      vertexShader:'attribute float aE;uniform float uT,uFall,uVz,uLen,uH,uZ0,uD;varying float vA;void main(){vec3 p=position;p.y=mod(p.y-uT*uFall,uH);p.z=uZ0+mod(p.z-uZ0+uT*uVz,uD);vec3 dir=normalize(vec3(0.,-uFall,uVz));p-=dir*uLen*aE;vec4 mv=modelViewMatrix*vec4(p,1.);vA=(1.-aE*.6)*exp(-length(mv.xyz)*.035)*smoothstep(0.,1.5,-mv.z);gl_Position=projectionMatrix*mv;}',
      fragmentShader:'uniform vec3 uCol;uniform float uOp;varying float vA;void main(){gl_FragColor=vec4(uCol,uOp*vA);}'});
    const L=new THREE.LineSegments(g,m);L.frustumCulled=false;return L}
  function makeFlakes(n,box,size){const pos=new Float32Array(n*3),ph=new Float32Array(n);for(let i=0;i<n;i++){pos.set([box[0]+Math.random()*(box[1]-box[0]),Math.random()*box[3],box[4]+Math.random()*(box[5]-box[4])],i*3);ph[i]=Math.random()*6.28}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aP',new THREE.BufferAttribute(ph,1));
    const m=new THREE.ShaderMaterial({uniforms:{uT:{value:0},uFall:{value:2},uVz:{value:6},uH:{value:box[3]},uZ0:{value:box[4]},uD:{value:box[5]-box[4]},uCol:{value:new THREE.Color()},uSize:{value:size},uMap:{value:dotTex},uS:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,
      vertexShader:'attribute float aP;uniform float uT,uFall,uVz,uH,uZ0,uD,uSize,uS;varying float vA;void main(){vec3 p=position;p.y=mod(p.y-uT*uFall,uH);p.x+=sin(uT*.8+aP)*.6;p.z=uZ0+mod(p.z-uZ0+uT*uVz,uD);vec4 mv=modelViewMatrix*vec4(p,1.);vA=exp(-length(mv.xyz)*.03)*(.6+.4*sin(uT*4.+aP));gl_PointSize=uSize*uS/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader:'uniform vec3 uCol;uniform sampler2D uMap;varying float vA;void main(){gl_FragColor=vec4(uCol,texture2D(uMap,gl_PointCoord).a*vA);}'});
    const P=new THREE.Points(g,m);P.frustumCulled=false;return P}
  const precip=new THREE.Group();scene.add(precip);
  const rainFar=makeLines(3200,[-24,24,0,16,-75,-5],.45,.22),rainNear=makeLines(420,[-3.4,3.4,0,4.5,-5.5,-.4],.9,.32),flakes=makeFlakes(1400,[-24,24,0,14,-70,-2],5);
  precip.add(rainFar,rainNear,flakes);
  // points: splashes, spray and game particles
  function makePts(n,size,add=true){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setDrawRange(0,0);
    const p=new THREE.Points(g,new THREE.PointsMaterial({size,map:dotTex,vertexColors:true,transparent:true,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,toneMapped:false,sizeAttenuation:true}));p.frustumCulled=false;scene.add(p);return p}
  const splashP=makePts(300,.09),sprayP=makePts(500,.18),glowP=makePts(600,.38),smokeP=makePts(300,.6,false);smokeP.material.opacity=.55;
  const splashes=[],spray=[];
  /* ---------- theme ---------- */
  let envTex=null;
  function setTheme(i){theme=i;TH=THEMES[i]||THEMES[4];
    scene.fog.color.set(TH.fog);scene.fog.density=TH.fogD;const su=sky.material.uniforms;su.top.value.set(TH.top);su.mid.value.set(TH.mid);su.hor.value.set(TH.hor);uHaze.value.set(TH.hor).lerp(new THREE.Color(TH.mid),.25);
    RU.uFog.value.set(TH.fog);RU.uFogD.value=TH.fogD;RU.uLamp.value.set(TH.lamp);RU.uWet.value=TH.wet;RU.uRain.value=TH.wx==='rain'?1:0;
    hemi.color.set(TH.mid).lerp(new THREE.Color(0x8060c0),.4);
    // environment map for glossy paint
    const es=new THREE.Scene();const sm=new THREE.Mesh(new THREE.SphereGeometry(50,24,12),new THREE.ShaderMaterial({...SkyShader,uniforms:THREE.UniformsUtils.clone(SkyShader.uniforms),side:THREE.BackSide}));const u=sm.material.uniforms;u.top.value.set(TH.top);u.mid.value.set(TH.mid);u.hor.value.set(TH.hor).multiplyScalar(1.4);es.add(sm);
    TH.neon.forEach((c,k)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(5,16),new THREE.MeshBasicMaterial({color:C(c,3),side:THREE.DoubleSide}));const ang=k/TH.neon.length*Math.PI*2+.5;m.position.set(Math.cos(ang)*22,7,Math.sin(ang)*22);m.lookAt(0,7,0);es.add(m)});
    for(let k=0;k<6;k++){const m=new THREE.Mesh(new THREE.PlaneGeometry(3,1.2),new THREE.MeshBasicMaterial({color:C(TH.lamp,4),side:THREE.DoubleSide}));m.position.set((k%2?8:-8),16,-30+k*12);m.rotation.x=Math.PI/2;es.add(m)}
    const pm=new THREE.PMREMGenerator(renderer);if(envTex)envTex.dispose();envTex=pm.fromScene(es,.04).texture;pm.dispose();scene.environment=envTex;
    const city=TH.right==='city';winM.color.set(TH.bld);
    pil.material.color.set(new THREE.Color(TH.bld).lerp(new THREE.Color(0x8070a0),.25));lavaRiver.visible=TH.right==='rocks';
    precip.children.forEach(o=>o.visible=false);
    if(TH.wx==='rain'){rainFar.visible=rainNear.visible=true;rainFar.material.uniforms.uCol.value.set(TH.wxc);rainNear.material.uniforms.uCol.value.set(TH.wxc);rainFar.material.uniforms.uOp.value=.24*TH.wxn;rainNear.material.uniforms.uOp.value=.34*TH.wxn}
    else{flakes.visible=true;flakes.material.uniforms.uCol.value.set(TH.wxc).multiplyScalar(TH.wx==='embers'?2.2:1.2)}
    rebuildAll=true;playerKey='';rivKey=''}
  /* ---------- recycled street chunks ---------- */
  let rebuildAll=true,lastSlot=-999;
  function buildStreet(P){const k0=Math.floor((P-30)/12),k1=Math.floor((P+300)/12);for(const m of allInst)m.count=0;let si=0,bi=0;
    const city=TH.right==='city',nc=TH.neon.map(c=>C(c,3.2));
    for(let k=k0;k<=k1;k++){const z0=-k*12,h=hsh(k*1.37+theme*7),h2=hsh(k*2.71+3),h3=hsh(k*5.13+11);
      if(city){const dep=8+h*6,ht=10+Math.floor(h2*8)*3,len=11.4;put(bld,X_RSW+dep/2,0,z0-6,dep,ht,len);
        if(h3>.35)put(bld,X_RSW+dep/2+1.2,ht,z0-6,dep*.72,ht*.38,len*.75);if(h3>.75)put(bld,X_RSW+dep/2+1.8,ht*1.38,z0-6,dep*.35,ht*.22,len*.35);
        for(let j=0;j<5;j++)put(pil,X_RSW-.1,0,z0-1.2-j*2.4,.2,ht,.32,0,_c.set(TH.bld).lerp(new THREE.Color(0x9080b0),.3));
        const nc1=nc[md(k+1,4)],nc2=nc[md(k+3,4)];put(neon,X_RSW-.16,ht/2,z0-.4,.09,ht,.09,0,nc1);put(neon,X_RSW-.16,ht+.05,z0-6,.09,.09,11.4,0,nc2);if(h3>.35)put(neon,X_RSW+1.08,ht*1.38,z0-6,.07,.07,len*.75,0,nc1);
        put(awn,X_RSW-.65,3.1,z0-6,1.3,.18,8.6,0,_c.set(nc[md(k+2,4)]).multiplyScalar(.12));put(neon,X_RSW-1.28,2.98,z0-6,.06,.06,8.6,0,_c.set(TH.lamp).multiplyScalar(2.2));
        if(h2>.25&&si<signs.length){const s=signs[si++],w=SIGNS[md(k*7+theme,SIGNS.length)],len2=Math.max(2.2,w.length*.62);s.visible=true;s.material.map=signTx(w,TH.neon[md(k+2,4)]);s.material.needsUpdate=true;s.scale.set(.95,len2,1);s.position.set(X_RSW-.85,4+len2/2+h3*2,z0-.8)}
        if(h>.45){const dep2=7+h2*5,ht2=8+h3*20;put(bld,-21-dep2/2,0,z0-6,dep2,ht2,11)}}
      else if(TH.right==='rocks'){for(let j=0;j<2;j++){const hh=4+hsh(k*3+j)*12;put(rockI,X_RSW+3+hsh(k*9+j)*10,hh*.4,z0-3-j*6,2+h*2,hh,2+h2*2,h*6)}}
      else if(TH.right==='ice'){for(let j=0;j<3;j++){const hh=3+hsh(k*4+j)*13;put(crysI,X_RSW+2+hsh(k*7+j)*12,0,z0-2-j*4,1+h*1.2,hh,1+h2,h*3+j)}}
      else if(TH.right==='trees'){for(let j=0;j<2;j++)put(treeI,X_RSW+2+hsh(k*5+j)*9,0,z0-3-j*6,1+h*.6,1+h2*.8,1+h*.6,h*6+j)}
      // left side: palms / theme props, parked cars
      if(TH.left==='palms'){if(k%1===0&&h3>.2)put(trunks,-15.4,0,z0-4,1,.9+h*.3,1,h*6),put(fronds,-15.4,(.9+h*.3-1)*8.4,z0-4,1,1,1,h*6)}
      else if(TH.left==='spikes'){put(spikeI,-16+h*1.5,0,z0-4,1+h,3+h2*6,1+h,h*3)}
      else if(TH.left==='crystals'){put(crysI,-16-h*2,0,z0-4,.6+h*.5,2+h2*5,.6+h2*.5,h)}
      else if(TH.left==='barrels'){put(barrelI,-14.8,0,z0-5);put(barrelTop,-14.8,0,z0-5);put(treeI,-17.5-h*3,0,z0-8,.8+h*.5,.8+h2*.5,.8,h*4)}
      else if(TH.left==='braziers'&&bi<braz.length){const s=braz[bi++];s.visible=true;s.position.set(-14.6,1.1,z0-5);s.scale.set(1.1,1.5,1);put(rockI,-19-h*4,2+h2*3,z0-6,2+h*2,5+h2*8,2,h*5)}
      for(let j=0;j<2;j++){if(hsh(k*11+j*3)>.45)put(parkB,X_PARK+1.15,0,z0-3-j*6.2,1,1,1,0,_c.setHSL(hsh(k+j),.35,.32+hsh(k*3+j)*.2)),put(parkC,X_PARK+1.15,0,z0-3-j*6.2),put(parkW,X_PARK+1.15,0,z0-3-j*6.2)}}
    for(let i=si;i<signs.length;i++)signs[i].visible=false;for(let i=bi;i<braz.length;i++)braz[i].visible=false;
    // streetlights every LAMP_SP, gantries every 160
    const l0=Math.floor((P-20)/LAMP_SP),l1=Math.floor((P+300)/LAMP_SP);for(let k=l0;k<=l1;k++){const z=-k*LAMP_SP;put(poles,LAMP_X,0,z);put(bulbs,LAMP_HX,7.32,z,1,1,1,0,C(TH.lamp,5));put(cones,LAMP_HX,7.3,z,1,1,1,0,C(TH.lamp,.1))}
    const g0=Math.floor((P-20)/160),g1=Math.floor((P+300)/160);for(let k=g0;k<=g1;k++){const z=-(k*160+80);put(gants,4.6,0,z);for(const x of[-2.3,0,2.3]){put(sigG,x,5.12,z+.21,1,1,1,0,C(0x30ff80,4));put(sigG,x,5.95,z+.21,1,1,1,0,C(0x400808,1))}}
    for(const m of allInst){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
  // distant skyline ring
  function buildSkyline(){sky2.count=0;for(let i=0;i<90;i++){const a=hsh(i*3.3),b=hsh(i*7.7),side=i%3;const x=side===0?(-140+a*280):(side===1?-60-a*120:60+a*120),z=side===0?-330-b*140:-140-b*300;put(sky2,x,0,z,14+a*22,30+b*90,14+a*20,0,_c.set(TH.mid).lerp(new THREE.Color(TH.top),.35).lerp(new THREE.Color(TH.hor),.12))}sky2.instanceMatrix.needsUpdate=true;sky2.instanceColor.needsUpdate=true}
  /* ---------- oncoming traffic ---------- */
  const traffic=Array.from({length:10},(_,i)=>({z:-30-i*28,lane:i%2,spd:18+Math.random()*10,col:new THREE.Color().setHSL(Math.random(),.4,.35+Math.random()*.25)}));
  function updTraffic(dt,camZ){trB.count=trC.count=trW.count=trH.count=trT.count=0;let gi=0;
    for(const t of traffic){t.z+=t.spd*dt;if(t.z>camZ+12){t.z=camZ-260-Math.random()*120;t.lane=Math.random()<.5?0:1;t.spd=16+Math.random()*12}
      const x=t.lane?-9.3:-5.75;for(const im of[trB,trC,trW,trH,trT])put(im,x,0,t.z,1,1,1,0,im===trB?t.col:undefined);
      if(gi<glares.length-1){for(const dx of[-.58,.58]){const g=glares[gi++];g.position.set(x+dx,.56,t.z+2.3);const d=camZ-t.z;g.material.opacity=1;g.scale.set(1.2+Math.min(2,d*.01),.7,1)}}}
    for(let i=gi;i<glares.length;i++)glares[i].visible=false;for(let i=0;i<gi;i++)glares[i].visible=true;
    for(const m of[trB,trC,trW,trH,trT]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
  /* ---------- cars ---------- */
  let playerCar=null,playerKey='',rivCars=[],rivKey='';
  function carFrom(id,c,a,o){const car=buildCar(id,c,a,o,G.MODELS);scene.add(car.root);return car}
  function dropCar(car){if(car){scene.remove(car.root)}}
  function updCar(car,x,y,z,rot,tilt,steer,speed,dt,flame,boost,turbo,brake){const r=car.root;r.position.set(x,Math.max(0,y),z);car.flip.rotation.z=-(rot||0);car.body.rotation.z=(tilt||0)*.6;r.children[1].visible=y<1.5;
    for(const w of car.wheels){w.userData.spin.rotation.x+=speed*dt/w.userData.r;if(w.userData.front)w.rotation.y=-(steer||0)}
    car.brake+=((brake||0)-car.brake)*Math.min(1,dt*10);const k=1+car.brake*1.4;car.tm.tail.color.setRGB(1.05*k,.0,.0);car.tm.ring.color.setRGB(1.5*k,.1*k,.0);if(car.tm.glow)car.tm.glow.color.setRGB(.55*k,.03*k,.01*k);
    for(const f of car.flames){f.visible=!!flame;if(!flame)continue;const s=(.16+boost*.5+(turbo?.5:0))*(.85+Math.random()*.3);f.scale.set(s,s,1);f.material.color.setRGB(turbo?1.2:2.4,turbo?2:1.6,turbo?3.4:1.2)}}
  /* ---------- game object pools ---------- */
  const sprTex={};const spriteTex=k=>sprTex[k]||(sprTex[k]=(()=>{const t=new THREE.CanvasTexture(G.tex(k));t.colorSpace=THREE.SRGBColorSpace;return t})());
  class Pool{constructor(make){this.make=make;this.free=[];this.used=new Map()}get(key){let o=this.used.get(key);if(!o){o=this.free.pop()||this.make();o.visible=true;scene.add(o);this.used.set(key,o)}o.userData.seen=frame;return o}
    sweep(){for(const [k,o] of this.used)if(o.userData.seen!==frame){scene.remove(o);this.used.delete(k);this.free.push(o)}}}
  const hazTex=canvasTex(128,128,(g)=>{g.fillStyle='#120408';g.fillRect(0,0,128,128);g.strokeStyle='#ff1838';g.lineWidth=16;for(let i=-2;i<5;i++){g.beginPath();g.moveTo(i*36,128);g.lineTo(i*36+70,0);g.stroke()}});
  const barTex=canvasTex(64,128,(g)=>{g.fillStyle='#d01a24';g.fillRect(0,0,64,128);g.fillStyle='#111';g.fillRect(0,22,64,10);g.fillRect(0,96,64,10);g.fillStyle='#ffd400';g.beginPath();g.moveTo(32,44);g.lineTo(50,80);g.lineTo(14,80);g.fill()});
  const chevTex=canvasTex(128,128,(g)=>{g.fillStyle='#ffcc00';g.fillRect(0,0,128,128);g.strokeStyle='#111';g.lineWidth=14;for(const y of[40,90]){g.beginPath();g.moveTo(16,y+20);g.lineTo(64,y-10);g.lineTo(112,y+20);g.stroke()}});
  const finTex=canvasTex(512,64,(g,w,h)=>{for(let i=0;i<32;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#fff':'#111';g.fillRect(i*16,j*16,16,16)}g.fillStyle='rgba(0,0,0,.55)';g.fillRect(150,6,212,52);g.font='bold 40px Bungee,Impact';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffc93c';g.fillText('FINISH',256,34)});
  const mk={
    wall:()=>{const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.BoxGeometry(1.9,2.3,.9).translate(0,1.15,-.45),new THREE.MeshStandardMaterial({color:0x1a1020,roughness:.4,metalness:.6})));const f=new THREE.Mesh(new THREE.PlaneGeometry(1.88,2.28),new THREE.MeshBasicMaterial({map:hazTex,color:C(0xffffff,1.6),toneMapped:false}));f.position.set(0,1.15,.005);g.add(f);
      for(let i=0;i<5;i++){const c=new THREE.Mesh(new THREE.ConeGeometry(.15,.45,8),chromeMat());c.position.set(-.76+i*.38,2.52,-.45);g.add(c)}return g},
    barrel:()=>{const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({map:barTex,roughness:.35,metalness:.3});for(const x of[-.42,.42]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.37,.37,1.3,18),m);c.position.set(x,.65,-.4);g.add(c)}return g},
    rock:()=>{const m=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0x3b2d42,roughness:.8,flatShading:true}));m.scale.set(.9,.6,.8);m.position.y=.35;const g=new THREE.Group();g.add(m);m.position.z=-.5;return g},
    oil:()=>{const m=new THREE.Mesh(new THREE.CircleGeometry(.95,24).rotateX(-Math.PI/2),new THREE.MeshPhysicalMaterial({color:0x050508,roughness:.05,metalness:.2,iridescence:1,iridescenceIOR:1.6}));m.scale.z=1.2;m.position.set(0,.02,-.9);const g=new THREE.Group();g.add(m);return g},
    ramp:()=>{const g=new THREE.BufferGeometry(),v=[-.95,0,0,.95,0,0,.95,1,-2.6,-.95,0,0,.95,1,-2.6,-.95,1,-2.6,-.95,0,0,-.95,1,-2.6,-.95,0,-2.6,.95,0,0,.95,0,-2.6,.95,1,-2.6,-.95,1,-2.6,.95,1,-2.6,.95,0,-2.6,-.95,1,-2.6,.95,0,-2.6,-.95,0,-2.6];g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
      const uv=[0,0,1,0,1,1,0,0,1,1,0,1,0,0,0,1,0,0,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0,0,0,0];g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const o=new THREE.Group();o.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:chevTex,roughness:.5,side:THREE.DoubleSide})));return o},
    flame:()=>{const g=new THREE.Group();const d=new THREE.Mesh(new THREE.CircleGeometry(.9,18).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x1a0805,roughness:1}));d.position.set(0,.02,-.8);g.add(d);for(let i=0;i<4;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,color:C(0xffffff,2.5),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.position.set(-.6+i*.4,.5,-.8);g.add(s)}return g},
    bolt:()=>{const g=new THREE.Group();const m=new THREE.Mesh(new THREE.CylinderGeometry(.32,.32,.12,6).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:0xffc93c,metalness:1,roughness:.25,emissive:0x5a3a00}));g.add(m);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dotTex,color:C(0xffb030,1.2),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.scale.setScalar(1.3);g.add(s);g.userData.spin=m;return g},
    heart:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:spriteTex('heart'),color:C(0xffffff,1.6),toneMapped:false}));s.scale.setScalar(.9);return s},
    fire:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,color:C(0xffffff,2.6),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.scale.setScalar(1.1);return s},
    grum:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:spriteTex('grum')}));s.scale.setScalar(2.0);return s},
    flyer:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:spriteTex('flyer0')}));s.scale.setScalar(2.8);return s},
    boss:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:spriteTex('boss')}));s.scale.setScalar(7);return s},
    hrock:()=>{const m=new THREE.Mesh(new THREE.IcosahedronGeometry(.5,0),new THREE.MeshStandardMaterial({color:0x5a4a3a,roughness:.9,flatShading:true,emissive:0x401000}));return m},
    bomb:()=>{const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.SphereGeometry(.32,14,10),new THREE.MeshStandardMaterial({color:0x111111,roughness:.3,metalness:.5})));const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dotTex,color:C(0xffd400,3),blending:THREE.AdditiveBlending,toneMapped:false}));s.scale.setScalar(.35);s.position.y=.38;g.add(s);return g},
    ring:()=>{const m=new THREE.Mesh(new THREE.RingGeometry(.72,.95,32).rotateX(-Math.PI/2),basic(0xff2238,2.5,{transparent:true,depthWrite:false}));m.position.y=.03;return m},
    tape:()=>{const g=new THREE.Group();const t=new THREE.Mesh(new THREE.TorusGeometry(.24,.08,8,20),new THREE.MeshStandardMaterial({color:0xffd400,emissive:0x8a6a00,roughness:.4}));g.add(t);const tr=new THREE.Mesh(new THREE.PlaneGeometry(.22,2.4).rotateX(-Math.PI/2).translate(0,0,1.2),new THREE.MeshBasicMaterial({color:C(0xffd400,1.2),toneMapped:false,transparent:true,opacity:.8,side:THREE.DoubleSide}));g.add(tr);g.userData.spin=t;return g},
    fball:()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,color:C(0xffffff,3.5),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));s.scale.setScalar(1.3);return s}};
  const pools={};for(const k in mk)pools[k]=new Pool(mk[k]);
  const arch=new THREE.Group();{const pm=new THREE.MeshStandardMaterial({color:0x222228,metalness:.6,roughness:.4});for(const x of[-RH-.5,RH+.5]){const p=new THREE.Mesh(new THREE.BoxGeometry(.3,5.4,.3).translate(0,2.7,0),pm);p.position.x=x;arch.add(p)}const b=new THREE.Mesh(new THREE.PlaneGeometry(2*RH+1.3,1.2),new THREE.MeshBasicMaterial({map:finTex,color:C(0xffffff,1.3),toneMapped:false}));b.position.y=4.8;arch.add(b)}scene.add(arch);
  /* ---------- per-frame ---------- */
  const tmpV=new THREE.Vector3(),fwd=new THREE.Vector3();let fpsAvg=60,lowT=0,camZ=0;
  function cssColor(c){return _c.set(c)}
  function render(dt){T+=dt;frame++;const S=G.state,P=G.P,pl=G.player,M=G.MODELS;
    if(G.track!==theme)setTheme(G.track);
    // quality auto-tune
    fpsAvg=fpsAvg*.95+(1/Math.max(dt,.001))*.05;if(fpsAvg<40){lowT+=dt;if(lowT>2.5&&qual>.55){qual-=.15;lowT=0;resize(W,H)}}else lowT=0;
    // camera
    const car=M[G.carId]||M.speedster,tall=Math.max(0,car.h*(car.k||1)-1.25);const port=H>W;
    const dist=(port?4.9:3.5)+tall*1.2,ch=(port?1.85:1.38)+tall*.9,camX=pl.x*.8,sh=G.shake||0;
    camZ=-P+dist;camera.fov=port?66:46;camera.aspect=W/H;camera.updateProjectionMatrix();
    camera.position.set(camX+(Math.random()-.5)*sh*.012,ch+(Math.random()-.5)*sh*.01,camZ);camera.lookAt(camX*.92,.78+tall*.5,-P-9);
    sky.position.copy(camera.position);sky2.position.z=camZ;road.position.set(-5,0,camZ-170);ground.position.set(0,-.02,camZ-200);lavaRiver.position.z=camZ-170;
    key.position.set(camX+2.5,3.2,camZ+9);key.target.position.set(pl.x,.5,-P-2);
    // light pulse when passing a streetlight
    const lz=((P%LAMP_SP)+LAMP_SP)%LAMP_SP;fill.position.set(pl.x-2,4,-P+1.5);fill.color.set(TH.lamp);fill.intensity=8*Math.exp(-Math.pow((lz-10)/4,2));
    // street rebuild
    const slot=Math.floor(P/12);if(rebuildAll||slot!==lastSlot){buildStreet(P);if(rebuildAll)buildSkyline();rebuildAll=false;lastSlot=slot}
    updTraffic(dt,camZ);
    if(winM.userData.sh)winM.userData.sh.uniforms.uLit.value=TH.lit;for(const m of[rockI.material,lavaRiver.material]){const u=m.userData.sh?m.userData.sh.uniforms:m.uniforms;if(u&&u.uT)u.uT.value=T}
    for(const s of braz)if(s.visible){const f=.85+Math.random()*.3;s.scale.set(1.1*f,1.6*f,1)}
    // player car
    const col=G.colors,pk=G.carId+col[0]+col[1]+G.plate+G.helmet;if(pk!==playerKey){dropCar(playerCar);playerCar=carFrom(G.carId,col[0],col[1],{pt:G.plate,hc:G.helmet,sc:G.helmet});playerKey=pk}
    const steer=clamp((G.laneX-pl.x)*.35,-.5,.5),racing=S==='race'||S==='finished'||S==='menu'||S==='countdown';
    const brake=(pl.spinT>0||G.braking)?1:0;
    updCar(playerCar,pl.x,pl.y,-P,pl.rot,pl.tilt*2+steer*.08,steer,pl.speed,dt,pl.flipT<=0,Math.min(1,pl.speed/34),G.boostT>0,brake);
    playerCar.root.visible=!(pl.inv>0&&pl.flipT<=0&&(T*12|0)%2);
    // rivals
    const rv=G.rivals,rk=rv.map(r=>r.m+r.c).join()+theme;if(rk!==rivKey){rivCars.forEach(dropCar);rivCars=rv.map(r=>carFrom(r.m,r.c,r.a,{pt:r.n.toUpperCase(),hc:G.rivAv(r.n),sc:G.rivAv(r.n)}));rivKey=rk}
    rv.forEach((r,i)=>{const cc=rivCars[i];if(!cc)return;const rel=r.d-P;cc.root.visible=rel>-4&&rel<190;if(!cc.root.visible)return;const ys=Math.min(r.y,.6+Math.max(0,rel)*.25);updCar(cc,r.x,ys,-r.d,r.rot,(LAN(r)-r.x)*.12,(LAN(r)-r.x)*.3,r.speed,dt,r.state==='race',Math.min(1,r.speed/40),false,r.state!=='race'?1:0)});
    // obstacles, pickups, baddies, boss, hazards, shots
    for(const o of G.obstacles){if(o.dead)continue;const rel=o.d-P;if(rel<-6||rel>190)continue;const ob=pools[o.type].get(o);ob.position.set(o.x,0,-o.d);if(o.type==='flame'){const lf=Math.min(1,o.life==null?1:o.life);ob.children.slice(1).forEach((s,j)=>{const f=(.8+.4*Math.sin(T*14+j*2))*lf;s.scale.set(.6*f,1.1*f,1);s.position.y=.45*f})}
      if(o.type==='rock'){ob.children[0].material.color.set(G.ice?0x7fb6d6:0x3b2d42)}if(o.type==='oil'){ob.children[0].material.color.set(G.ice?0xd0f0ff:0x050508)}}
    for(const k of G.pickups){if(k.got)continue;const rel=k.d-P;if(rel<-4||rel>190)continue;const ob=pools[k.type==='bolt'?'bolt':k.type==='heart'?'heart':'fire'].get(k);ob.position.set(k.x,.8+Math.sin(T*4+k.d)*.15,-k.d);if(ob.userData.spin)ob.userData.spin.rotation.y=T*4+k.d}
    for(const b of G.baddies){if(b.dead)continue;const rel=b.d-P;if(rel<-4||rel>190)continue;if(b.kind==='flyer'){const s=pools.flyer.get(b);s.material.map=spriteTex((T*8|0)%2?'flyer0':'flyer1');s.position.set(b.x,b.y,-b.d)}
      else{const s=pools.grum.get(b);s.position.set(b.x+(b.state==='wind'?Math.sin(T*70)*.07:0),b.y+.72,-b.d);s.material.rotation=b.state==='fly'?b.t*8:0}}
    if(G.boss){const b=G.boss,s=pools.boss.get(b);s.material.map=spriteTex(b.hit>0?'bossF':b.arm>0?'bossA':'boss');s.position.set(b.x,b.y+2.95,-b.d);const k=b.state==='dead'?Math.max(0,1-b.t):1;s.scale.set(7*(1+(1-k)*.5),7*k,1);s.material.opacity=k;s.material.transparent=true}
    for(const h of G.hazards){const o=pools[h.kind==='rock'?'hrock':'bomb'].get(h);o.position.set(h.x,h.y,-h.d);o.rotation.set(T*6,T*4,0);const r=pools.ring.get(h.td+'_'+h.tx);r.position.set(h.tx,.03,-h.td);const p=.75+.25*Math.sin(T*18);r.scale.set(p,1,p*.9)}
    for(const s of G.shots){const o=pools[s.type==='tape'?'tape':'fball'].get(s);o.position.set(s.x,s.y,-s.d);if(o.userData.spin)o.userData.spin.rotation.z=T*20}
    for(const k in pools)pools[k].sweep();
    arch.position.set(0,0,-G.RACE);arch.visible=Math.abs(G.RACE-P)<200;RU.uFinish.value=-G.RACE;
    // particles
    fillPts(glowP,G.parts.filter(p=>p.glow),P);fillPts(smokeP,G.parts.filter(p=>!p.glow),P,true);
    updRainFX(dt,P,pl,racing);
    // uniforms
    RU.uTime.value=T;const spd=(S==='race'||S==='finished')?pl.speed:(S==='menu'?14:0);
    for(const L of[rainFar,rainNear]){const u=L.material.uniforms;u.uT.value=T;u.uVz.value=4+spd*.9;u.uFall.value=19}
    const fu=flakes.material.uniforms;fu.uT.value=T;fu.uS.value=H*PR*qual*.02;if(TH.wx==='embers'){fu.uFall.value=-1.6;fu.uVz.value=2+spd*.4}else{fu.uFall.value=2.2;fu.uVz.value=3+spd*.7}
    precip.position.copy(camera.position);
    post.uniforms.uAmt.value=.18+Math.min(1,spd/40)*.45+(G.boostT>0?.5:0);
    // keep rain out of the reflection pass
    composer.render(dt)}
  const LAN=r=>G.LANES[r.lane];
  function fillPts(pts,list,P,smoke){const pos=pts.geometry.attributes.position.array,col=pts.geometry.attributes.color.array;let n=0;const max=pos.length/3;
    for(const p of list){if(n>=max)break;const a=Math.max(0,Math.min(1,p.life/p.max));pos[n*3]=p.x;pos[n*3+1]=p.y;pos[n*3+2]=-p.d;cssColor(p.c);const k=smoke?1:a*1.8;col[n*3]=_c.r*k;col[n*3+1]=_c.g*k;col[n*3+2]=_c.b*k;n++}
    pts.geometry.setDrawRange(0,n);pts.geometry.attributes.position.needsUpdate=true;pts.geometry.attributes.color.needsUpdate=true}
  function updRainFX(dt,P,pl,racing){const wet=TH.wx==='rain';
    if(wet){for(let i=0;i<10;i++)splashes.push({x:-12+Math.random()*16,y:0,z:-P-1-Math.random()*40,vy:1+Math.random()*1.5,vx:(Math.random()-.5)*.6,life:.28})}
    const spd=pl.speed;if(racing&&spd>4&&pl.y<.2){const n=wet?5:2;for(let i=0;i<n;i++)for(const sx of[-.9,.9])spray.push({x:pl.x+sx+(Math.random()-.5)*.3,y:.1,z:-P+.2,vx:sx*.6*Math.random(),vy:.8+Math.random()*1.6,vz:spd*.35+Math.random()*2,life:.45+Math.random()*.25,m:.5})}
    const fill=(pts,arr,bright)=>{const pos=pts.geometry.attributes.position.array,col=pts.geometry.attributes.color.array,max=pos.length/3;let n=0;
      for(let i=arr.length-1;i>=0;i--){const p=arr[i];p.life-=dt;if(p.life<=0||n>=max){arr.splice(i,1);continue}p.x+=(p.vx||0)*dt;p.y+=p.vy*dt;p.vy-=7*dt;p.z+=(p.vz||0)*dt;if(p.y<0)p.y=0;pos[n*3]=p.x;pos[n*3+1]=p.y;pos[n*3+2]=p.z;const a=Math.min(1,p.life*3)*bright;col[n*3]=.75*a;col[n*3+1]=.8*a;col[n*3+2]=.95*a;n++}
      pts.geometry.setDrawRange(0,n);pts.geometry.attributes.position.needsUpdate=true;pts.geometry.attributes.color.needsUpdate=true};
    fill(splashP,splashes,1.2);fill(sprayP,spray,wet?.5:.25)}
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  // rain must not show up in the road reflection
  const ob=road.onBeforeRender;road.onBeforeRender=function(...a){const v=precip.visible,sv=splashP.visible;precip.visible=false;splashP.visible=sprayP.visible=false;ob.apply(this,a);precip.visible=v;splashP.visible=sprayP.visible=sv};
  function resize(w,h){W=w;H=h;const pr=Math.min(devicePixelRatio||1,1.5)*qual;PR=pr;renderer.setPixelRatio(pr);renderer.setSize(w,h,false);composer.setPixelRatio(pr);composer.setSize(w,h);
road.getRenderTarget().setSize(Math.round(w*pr*.5),Math.round(h*pr*.5))}
  function project(x,y,rel){tmpV.set(x,y,-(G.P+rel)).project(camera);camera.getWorldDirection(fwd);const d=Math.max(.3,(-(G.P+rel)-camera.position.z)*fwd.z+(y-camera.position.y)*fwd.y+(x-camera.position.x)*fwd.x);
    return{x:(tmpV.x+1)/2*W,y:(1-tmpV.y)/2*H,s:(H/2)/Math.tan(camera.fov*Math.PI/360)/d,vis:tmpV.z<1}}
  /* ---------- showroom renderer for garage / podium pictures ---------- */
  let SR=null;
  function showroom(){if(SR)return SR;const c=document.createElement('canvas');const r=new THREE.WebGLRenderer({canvas:c,antialias:true,alpha:true,preserveDrawingBuffer:true});r.toneMapping=THREE.ACESFilmicToneMapping;r.outputColorSpace=THREE.SRGBColorSpace;
    const s=new THREE.Scene();const cam=new THREE.PerspectiveCamera(30,1.6,.1,100);s.add(new THREE.HemisphereLight(0x8060c0,0x100810,.8));const d=new THREE.DirectionalLight(0xffe0f0,2);d.position.set(3,6,6);s.add(d);const d2=new THREE.DirectionalLight(0x40e0ff,1.2);d2.position.set(-5,3,-4);s.add(d2);
    const es=new THREE.Scene();const sm=new THREE.Mesh(new THREE.SphereGeometry(50,24,12),new THREE.ShaderMaterial({...SkyShader,uniforms:THREE.UniformsUtils.clone(SkyShader.uniforms),side:THREE.BackSide}));const u=sm.material.uniforms;u.top.value.set(0x1b0a38);u.mid.value.set(0x5a1c5e);u.hor.value.set(0xffb070).multiplyScalar(1.4);es.add(sm);
    [0x00f0ff,0xff2bd6,0xffd23a,0xa04bff].forEach((c2,k)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(5,16),new THREE.MeshBasicMaterial({color:C(c2,3),side:THREE.DoubleSide}));const ang=k/4*Math.PI*2+.5;m.position.set(Math.cos(ang)*22,7,Math.sin(ang)*22);m.lookAt(0,7,0);es.add(m)});
    const pm=new THREE.PMREMGenerator(r);s.environment=pm.fromScene(es,.04).texture;pm.dispose();
    const fl=new THREE.Mesh(new THREE.CircleGeometry(4,40).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x0a0810,roughness:.25,metalness:.6}));s.add(fl);
    SR={r,s,cam,cars:{}};return SR}
  function snapshot(id,c,a,o,w,h,ang=.55,bg=false){const sr=showroom(),key=id+c+a+(o.pt||'')+(o.hc||'');let car=sr.cars[key];
    if(!car){car=buildCar(id,c,a,o,G.MODELS);sr.cars[key]=car}for(const k in sr.cars)sr.cars[k].root.visible=false;if(!car.root.parent)sr.s.add(car.root);car.root.visible=true;
    for(const f of car.flames){f.visible=true;const s=.4*(.9+Math.random()*.2);f.scale.set(s,s,1)}
    car.root.rotation.y=ang;car.root.position.set(car.len/2*Math.sin(ang),0,car.len/2*Math.cos(ang));
    const L=Math.max(car.len,2.6),dd=L*2.3;sr.cam.aspect=w/h;sr.cam.position.set(0,L*.55+car.h*.3,dd);sr.cam.lookAt(0,car.h*.45,0);sr.cam.updateProjectionMatrix();
    sr.r.setPixelRatio(Math.min(2,devicePixelRatio||1));sr.r.setSize(w,h,false);sr.s.background=bg?new THREE.Color(0x120a1e):null;sr.r.render(sr.s,sr.cam);return sr.r.domElement}
  return{_dbg:{RU,bloom,scene,renderer,cones,glares,post,key,hemi,sky,road},render,resize,project,snapshot,get fps(){return fpsAvg},get quality(){return qual}}}
