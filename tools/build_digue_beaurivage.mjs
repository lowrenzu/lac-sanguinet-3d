// Construit la digue de Beau-Rivage et l'installe dans les GLB du port (l'ancienne, décalée de 5 m, est retirée).
// node build.mjs <dossier des GLB d'origine> <dossier de sortie> <dossier des textures ground_tiles>
import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS,KHRDracoMeshCompression} from '@gltf-transform/extensions'; import {prune} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf'; import sharp from 'sharp'; import Delaunator from 'delaunator'; import fs from 'node:fs'; import path from 'node:path';
import {DIKE_QUAY,DIKE_END,DIKE_BANK,DIKE_LAND,DIKE_OUTLINE,inDike,dikeSurfaceY,distToLine} from '../src/beaurivageDike.js';
const [,,SRC,OUT,TEX]=process.argv; const OX=4850,OZ=-280;
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
const mix3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const noise=(x,z)=>.5+.25*Math.sin(x*.9+Math.sin(z*.7)*1.3)+.25*Math.sin(z*1.15-x*.45+1.7);
let seed=7; const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647);
const resample=(pts,step)=>{const o=[];for(let i=0;i<pts.length-1;i++){const [a,b]=[pts[i],pts[i+1]],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let k=0;k<n;k++)o.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}o.push(pts.at(-1));return o};

function lawn(step){ // sol continu : herbe, berge de terre, feuilles mortes
  const B=resample([...DIKE_OUTLINE,DIKE_OUTLINE[0]],step).slice(0,-1); const P=B.map(p=>[...p]); const nb=P.length;
  for(const d of [.9,1.8,2.8,4]) for(const [x,z] of resample(DIKE_BANK,step)){ // rangées serrées sur la pente
    for(const a of [0]){ let best=null; for(let k=0;k<32;k++){const t=k/32*2*Math.PI,q=[x+Math.cos(t)*d,z+Math.sin(t)*d];const dd=distToLine(q[0],q[1],DIKE_BANK);if(inDike(...q)&&dd>d*.97&&(!best||dd>best[2]))best=[...q,dd]} if(best)P.push([best[0],best[1]])}}
  const g=step*1.5; for(let x=4922;x<5018;x+=g)for(let z=-790;z<-712;z+=g){const q=[x+(rnd()-.5)*g*.5,z+(rnd()-.5)*g*.5];if(inDike(...q)&&distToLine(...q,DIKE_BANK)>4.4&&distToLine(...q,[...DIKE_OUTLINE,DIKE_OUTLINE[0]])>g*.45)P.push(q)}
  const D=Delaunator.from(P).triangles, idx=[];
  for(let t=0;t<D.length;t+=3){const [a,b,c]=[P[D[t]],P[D[t+1]],P[D[t+2]]];const ar=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(ar<1e-3||!inDike((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3))continue;
    const s=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]); idx.push(...(s<0?[D[t],D[t+1],D[t+2]]:[D[t],D[t+2],D[t+1]]))}
  const H=(x,z)=>{const l=distToLine(x,z,DIKE_LAND);const w=distToLine(x,z,DIKE_QUAY);return dikeSurfaceY(x,z)-.45*(1-smooth(0,1.6,l))*smooth(.0,.8,w)};
  const pos=[],nor=[],uv=[],col=[];
  for(const [x,z] of P){const y=H(x,z);pos.push(x-OX,y,z-OZ);const e=.35,dx=(H(x+e,z)-H(x-e,z))/(2*e),dz=(H(x,z+e)-H(x,z-e))/(2*e),l=Math.hypot(dx,1,dz);nor.push(-dx/l,1/l,-dz/l);uv.push(x/6,z/6);
    const n=noise(x,z),n2=noise(x*2.7+9,z*2.7);const bank=distToLine(x,z,DIKE_BANK),quay=distToLine(x,z,DIKE_QUAY);
    let c=mix3([.66,.78,.44],[.88,.93,.60],n);
    const worn=smooth(13,5,Math.hypot((x-4996)*.62,(z+729)*1.0))*(.35+.5*n2); c=mix3(c,[1,.80,.52],worn*.75);      // passage usé à la racine
    const path=(1-smooth(.5,1.5,Math.abs(quay-1.5)))*smooth(4935,4945,x)*(1-smooth(4990,4998,x)); c=mix3(c,[1,.86,.56],path*.28); // trace le long du quai
    const litter=(1-smooth(3.5,7.5,bank))*smooth(.42,.75,n2); c=mix3(c,[.92,.50,.30],litter*.65);                      // feuilles mortes sous les arbres
    c=mix3(c,[.62,.36,.27],(1-smooth(.62,.80,y+.10*(n2-.5)))*(1-smooth(3.6,5,bank)));                                        // berge de terre
    c=mix3(c,[.26,.20,.16],1-smooth(-.15,.28,y)); col.push(...c.map(v=>Math.min(1,Math.max(0,v))),1)}
  return {pos,nor,uv,col,idx}}

const mesh=()=>({pos:[],nor:[],uv:[],col:[],idx:[]});
function box(m,c,ax,hx,hy,hz,y,color,jit=.08){ // boîte orientée : ax = direction horizontale de l'axe x local
  const X=[ax[0],0,ax[1]],Y=[0,1,0],Z=[-ax[1],0,ax[0]];const k=1-jit+rnd()*jit*2,C=color.map(v=>Math.min(1,v*k));
  for(const [n,u,v,hn,hu,hv] of [[X,Y,Z,hx,hy,hz],[Y,Z,X,hy,hz,hx],[Z,X,Y,hz,hx,hy]])for(const s of [1,-1]){const b=m.pos.length/3;
    for(const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]){m.pos.push(...[0,1,2].map(i=>[c[0]-OX,y,c[1]-OZ][i]+n[i]*hn*s+u[i]*hu*p+v[i]*hv*q));m.nor.push(...n.map(w=>w*s));m.uv.push(q*hv/1.2,p*hu/1.2);m.col.push(...C,1)}
    m.idx.push(...(s>0?[b,b+1,b+2,b,b+2,b+3]:[b,b+2,b+1,b,b+3,b+2]))}}
const WOOD=[.50,.42,.34],DARK=[.26,.21,.17],CAP=[.86,.80,.70];
function walls(lod){const m=mesh(); const run=(pts,plank)=>{for(let i=0;i<pts.length-1;i++){const [a,b]=[pts[i],pts[i+1]],L=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L];let o=[d[1],-d[0]];
      const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]; if(inDike(mid[0]+o[0]*.6,mid[1]+o[1]*.6))o=[-o[0],-o[1]]; const at=(t,off)=>[a[0]+d[0]*t+o[0]*off,a[1]+d[1]*t+o[1]*off];
      const top=dikeSurfaceY(mid[0]-o[0]*.4,mid[1]-o[1]*.4);const T=Math.max(.78,top);
      const n=lod?1:Math.round(L/plank);for(let k=0;k<n;k++)box(m,at((k+.5)*L/n,.06+(lod?0:(k%2)*.035)),d,L/n/2*(lod?1:.97),(T+1.45)/2,.05,(T-1.45)/2,DARK,lod?0:.22);
      box(m,at(L/2,-.02),d,L/2+.07,.07,.17,T+.02,CAP,.04);            // lisse de couronnement
      if(!lod){box(m,at(L/2,.15),d,L/2,.08,.05,.34,WOOD,.05); for(let t=1.2;t<L;t+=2.4)box(m,at(t,.24),d,.085,1.2,.085,-.18,WOOD,.15)}}};
  run(DIKE_QUAY,.24); run(DIKE_END,.24);
  // petit appontement du bout, dans le prolongement du mur (visible sur la photo IGN)
  const a=DIKE_QUAY[0],b=[4935.9,-795.4],L=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L];const at=(t,o)=>[a[0]+d[0]*t-d[1]*o,a[1]+d[1]*t+d[0]*o];
  if(lod)box(m,at(L/2,0),d,L/2,.04,.6,.72,WOOD,0); else{for(let t=.08;t<L;t+=.16)box(m,at(t,0),d,.072,.02,.6,.74,[.62,.55,.46],.14);for(const s of [-.48,.48]){box(m,at(L/2,s),d,L/2,.07,.04,.65,WOOD);for(let t=.3;t<=L;t+=2.4)box(m,at(Math.min(t,L-.1),s),d,.08,1.15,.08,-.28,DARK)}}
  return m}

const PONTOON=[[4989.3,-771],[5017.6,-746.2]];
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'draco3d.encoder':await draco3d.createEncoderModule()});
const oldDike=(x,z)=>{const dx=x-4940,dz=z+786,t=dx*.75156+dz*.65967,s=-dx*.65967+dz*.75156;return t>-13&&t<60&&s>-7&&s<10.5};
const inner=(x,z)=>inDike(x,z)&&distToLine(x,z,DIKE_LAND)>1.1;
for(const f of ['port_beaurivage_port.glb','port_beaurivage_port_lod1.glb','port_beaurivage_port_lod2.glb','port_beaurivage.glb']){
  const doc=await io.read(path.join(SRC,f)); const root=doc.getRoot(),lod=/lod2/.test(f)?2:/lod1/.test(f)?1:0; const log={};
  for(const n of root.listNodes()){const nm=(n.getName()||'').toLowerCase().replace(/\.\d+$/,''); if(!n.getMesh()||n.getExtension('EXT_mesh_gpu_instancing'))continue; const M=n.getWorldMatrix();
    for(const p of n.getMesh().listPrimitives()){const mn=(p.getMaterial()?.getName()||'').toLowerCase(); const kind=/^(grass|sable|lit|gravel|beton|bois)$/.test(nm)?nm:null; if(!kind)continue;
      const a=p.getAttribute('POSITION'),ix=p.getIndices(),keep=[];let cut=0; const W=i=>{const e=a.getElement(i,[]);return[M[0]*e[0]+M[4]*e[1]+M[8]*e[2]+M[12]+OX,M[1]*e[0]+M[5]*e[1]+M[9]*e[2]+M[13],M[2]*e[0]+M[6]*e[1]+M[10]*e[2]+M[14]+OZ]};
      for(let t=0;t<ix.getCount();t+=3){const I=[0,1,2].map(k=>ix.getScalar(t+k)),q=I.map(W),x=(q[0][0]+q[1][0]+q[2][0])/3,y=(q[0][1]+q[1][1]+q[2][1])/3,z=(q[0][2]+q[1][2]+q[2][2])/3;
        let drop=false;
        if(kind==='grass'||kind==='sable'||kind==='gravel') drop=inner(x,z)||oldDike(x,z)||(kind!=='gravel'&&x>4918&&x<5004&&z>-800&&z<-718);
        else if(kind==='lit') drop=inner(x,z)&&y>-.8;
        else drop=x>4925&&x<5016.5&&z<-712&&z>-800&&distToLine(x,z,PONTOON)>2.2&&!(x>5007&&z<-747)&&(inDike(x,z)||distToLine(x,z,DIKE_QUAY)<4||oldDike(x,z));
        if(drop)cut++; else keep.push(...I)}
      if(cut){log[kind]=(log[kind]||0)+cut; p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new (a.getCount()>65535?Uint32Array:Uint16Array)(keep)).setBuffer(root.listBuffers()[0]))}}}
  const buf=root.listBuffers()[0]; const px=[512,256,256][lod];
  const tex=async(n,srgb)=>doc.createTexture('digue_'+n).setMimeType('image/webp').setImage(new Uint8Array(await sharp(path.join(TEX,`lawn_meadow_${n}.webp`)).resize(px,px).modulate(srgb?{brightness:1.4,saturation:1.2}:{}).webp({quality:srgb?82:80}).toBuffer()));
  const mh=doc.createMaterial('digue_herbe').setBaseColorTexture(await tex('albedo',1)).setRoughnessFactor(.95).setMetallicFactor(0); if(!lod)mh.setNormalTexture(await tex('normal',0)).setNormalScale(.55);
  const woodTex=root.listMaterials().find(m=>/^bois/.test(m.getName())&&m.getBaseColorTexture())?.getBaseColorTexture()||null;
  const mw=doc.createMaterial('digue_mur').setRoughnessFactor(.88).setMetallicFactor(0); if(woodTex)mw.setBaseColorTexture(woodTex);
  const add=(name,g,mat)=>{const acc=(t,A)=>doc.createAccessor().setType(t).setArray(A).setBuffer(buf);const pr=doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR',new Uint16Array(g.idx))).setAttribute('POSITION',acc('VEC3',new Float32Array(g.pos))).setAttribute('NORMAL',acc('VEC3',new Float32Array(g.nor))).setAttribute('TEXCOORD_0',acc('VEC2',new Float32Array(g.uv))).setAttribute('COLOR_0',acc('VEC4',new Float32Array(g.col)));
    root.getDefaultScene()?.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr)))||root.listScenes()[0].addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr))); log[name]=g.idx.length/3};
  add('digue_herbe',lawn([.9,1.6,2.6][lod]),mh); add('digue_mur',walls(lod),mw);
  await doc.transform(prune({keepAttributes:true,keepLeaves:true}));
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({method:KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,quantizationBits:{POSITION:16,NORMAL:10,COLOR:8,TEX_COORD:12,GENERIC:12}});
  fs.mkdirSync(OUT,{recursive:true}); await io.write(path.join(OUT,f),doc); console.log(f,fs.statSync(path.join(SRC,f)).size,'->',fs.statSync(path.join(OUT,f)).size,JSON.stringify(log));
}
