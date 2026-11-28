import{P as e,Pt as t,Wt as n,X as r,Y as i,_ as a,dt as o,h as s,j as c,mn as l,mt as u,nn as d,pt as f,u as p,vt as m}from"./three-DgBhqksv.js";import{l as h}from"./animate-KshayJdS.js";import{t as g}from"./tree-CoWsaGaa.js";import{n as _,t as v}from"./ezTreeTextures-CUmCK2lM.js";function y(e){try{let t=e.getContext(),n=t.getExtension(`WEBGL_debug_renderer_info`),r=String(n?t.getParameter(n.UNMASKED_RENDERER_WEBGL):t.getParameter(t.RENDERER)).toLowerCase();return/intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(r)&&!/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(r)}catch{return!1}}function b({renderer:e,composer:n=null,fxaaPass:r=null,camera:i}){let a=window.devicePixelRatio||1,o=typeof matchMedia<`u`&&matchMedia(`(max-width: 768px), (pointer: coarse)`).matches,s=y(e),c=Math.max(1,innerWidth*innerHeight),u=e.getContextAttributes?.()?.antialias?115e4:155e4,d=Math.min(1,Math.sqrt(u/c)),f=s||o?Math.max(.65,Math.min(a,Math.round(d*20)/20)):Math.min(a,1.5),p=Math.max(.6,Math.min(.8,f*.8)),m=f,h=0,g=16.6,_=0,v=!1,b=!1,x=0,S=!1,C=new l,w=new t,T=t=>{Math.abs(t-h)<.001||(h=t,e.setPixelRatio(t),e.setSize(innerWidth,innerHeight,!1),n&&(n.setPixelRatio(t),n.setSize(innerWidth,innerHeight)),r&&r.material.uniforms.resolution.value.set(1/(innerWidth*t),1/(innerHeight*t)))};return T(m),{frame:(e,t,n=!1)=>{let r=i.position.distanceToSquared(C)>1e-4||1-Math.abs(i.quaternion.dot(w))>1e-10;C.copy(i.position),w.copy(i.quaternion);let a=r||n||S;a&&(x=t),a?(e>0&&e<110&&(g+=(e-g)*.08),!b&&g>28?++_>45&&(v=!0):_=Math.max(0,_-2)):v&&t-x>450&&(v=!1,b=!0,m=Math.max(p,Math.round((m-.2)/.1)*.1),T(m))},resize:()=>{let e=h||m;h=0,T(e)},setInteracting:e=>{S=e,e&&(x=performance.now())},get state(){return{still:performance.now()-x>420,pixelRatio:h,prMove:m,prStill:m,integrated:s,ema:+g.toFixed(1),downgraded:b}}}}var x=e=>1-(1-Math.min(Math.max(e,0),1))**3.4,S=e=>e<.5?4*e*e*e:1-(-2*e+2)**3/2;function C(e=!1){let t=new Map,n=(n,r,i,a,o,s=`out`)=>{if(e||a<=0||Math.abs(i-r)<1e-5){t.delete(n),o(i,1);return}let c=t.get(n);c||(c={from:0,to:0,elapsed:0,ms:1,onApply:null,easeFn:x},t.set(n,c)),c.from=r,c.to=i,c.elapsed=0,c.ms=a,c.onApply=o,c.easeFn=s===`inout`?S:x};return{to:n,color:(r,i,o,s,c,l=`out`)=>{if(!c)return;if(e||s<=0){t.delete(r),c.set(o);return}let u=new a(i),d=new a(o);Math.abs(u.r-d.r)+Math.abs(u.g-d.g)+Math.abs(u.b-d.b)<1e-4?(t.delete(r),c.copy(d)):n(r,0,1,s,e=>{c.copy(u).lerp(d,e)},l)},cancel:e=>{t.delete(e)},step:e=>{if(t.size===0)return!1;let n=Math.min(Math.max(e,0),64);for(let[e,r]of t){r.elapsed+=n;let i=Math.min(r.elapsed/r.ms,1),a=r.easeFn(i);r.onApply(r.from+(r.to-r.from)*a,i),i>=1&&t.delete(e)}return!0},get active(){return t.size>0}}}var w=!1;function T(){if(w||typeof document>`u`)return;w=!0;let e=document.createElement(`style`);e.id=`lac-transitions-css`,e.textContent=`
    #lac-portal {
      position: fixed;
      inset: 0;
      z-index: 90;
      display: grid;
      place-items: center;
      pointer-events: none;
      opacity: 0;
      background:
        radial-gradient(ellipse 64% 56% at 50% 50%, rgba(10, 25, 42, 0.78) 0%, rgba(6, 15, 26, 0.96) 74%, #060f1a 100%);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      will-change: opacity;
      transition: opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #lac-portal.active {
      opacity: 1;
      pointer-events: auto;
    }
    #lac-portal-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 9px 18px;
      border-radius: 999px;
      background: var(--glass-bg-strong);
      box-shadow: var(--ring, 0 0 0 1px rgba(255, 255, 255, 0.09)), 0 20px 52px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.10);
      color: var(--text, #eef5fc);
      font-size: 13px;
      letter-spacing: 0.005em;
      transform: translate3d(0, 8px, 0) scale(0.97);
      opacity: 0;
      will-change: transform, opacity;
      transition:
        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.20s ease;
    }
    #lac-portal.active #lac-portal-pill {
      transform: translate3d(0, 0, 0) scale(1);
      opacity: 1;
    }
    @keyframes lacPortalPulse {
      0%, 100% { transform: scale(1); opacity: 0.82; }
      50% { transform: scale(1.38); opacity: 1; }
    }
    #lac-portal-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent, #38bdf8);
      box-shadow: 0 0 10px rgba(56, 189, 248, 0.85);
      flex-shrink: 0;
    }
    #lac-portal.active #lac-portal-dot {
      animation: lacPortalPulse 0.85s ease-in-out infinite;
    }
    #lac-portal-sub {
      color: var(--muted, rgba(203, 219, 236, 0.85));
      font-size: 11.5px;
      padding-left: 8px;
      border-left: 1px solid rgba(255, 255, 255, 0.12);
    }
  `,document.head.appendChild(e)}function ee(e){let t=/^\.?\/?(index|gourgue|caton|ports|sanguinet|musee)\.html(\?.*)?$/.exec(e||``);if(!t)return null;let n=t[1],r=t[2]||``;if(n===`ports`){let e=new URLSearchParams(r).get(`port`)||`beaurivage`;return{page:n,query:r,zone:h.find(t=>t.portKey===e)||{name:`Maquettes des Ports`,sub:`6 ports en coupe`,box:null}}}return n===`musee`?{page:n,query:r,zone:{name:`Musée du Lac · Histoire 3D`,sub:`3 800 ans de submersion`,box:null}}:{page:n,query:r,zone:h.find(e=>e.page===n)||h[0]}}function E({reducedMotion:e=!1,onBeforeLeave:t=null}={}){T(),typeof window<`u`&&(window.__lacPortalReady=!0);let n=document.getElementById(`lac-portal`);n||(n=document.createElement(`div`),n.id=`lac-portal`,n.setAttribute(`aria-hidden`,`true`),n.innerHTML=`
      <div id="lac-portal-pill">
        <span id="lac-portal-dot"></span>
        <span id="lac-portal-name"></span>
        <span id="lac-portal-sub"></span>
      </div>
    `,document.body.appendChild(n));let r=n.querySelector(`#lac-portal-name`),i=n.querySelector(`#lac-portal-sub`),a=!1,o=()=>{a=!1,n.classList.remove(`active`)};return window.addEventListener(`pageshow`,o),document.addEventListener(`click`,s=>{if(s.defaultPrevented||a||s.button!==0||s.metaKey||s.ctrlKey||s.shiftKey||s.altKey)return;let c=s.target.closest&&s.target.closest(`a[href]`);if(!c||c.hasAttribute(`download`)||c.target===`_blank`)return;let l=c.getAttribute(`href`),u=ee(l);if(!u)return;s.preventDefault(),a=!0;let d=window.top&&typeof window.top.__lacGo==`function`?window.top.__lacGo:null;if(e)d?(o(),d(u.page,u.query)):window.location.href=l;else{if(r&&(r.textContent=u.zone.name||u.zone.short||`Navigation`),i&&(i.textContent=u.zone.sub||``,i.style.display=u.zone.sub?``:`none`),t)try{t(u.zone,u)}catch{}n.offsetWidth,n.classList.add(`active`),setTimeout(()=>{d?(d(u.page,u.query),setTimeout(o,200)):window.location.href=l},220)}}),{resetPortal:o}}function te({camera:e,controls:t,homePos:n,homeTarget:r,revealIds:i=[`ui`,`top-tools`,`zone-map-card`,`pois`,`hud-bottom`],reducedMotion:a=!1}){if(a){let i=t.enableDamping;return t.enableDamping=!1,e.position.copy(n),t.target.copy(r),t.update(),t.enableDamping=i,{step:()=>!1,get active(){return!1}}}i.forEach((e,t)=>{let n=document.getElementById(e);if(!n)return;let r=e===`pois`?0:10;n.animate([{opacity:0,transform:r?`translate3d(0, ${r}px, 0)`:`none`},{opacity:1,transform:`none`}],{duration:460,delay:30+t*55,easing:`cubic-bezier(0.16, 1, 0.3, 1)`,fill:`backwards`})});let s=n.clone().sub(r),c=new d().setFromVector3(s);c.makeSafe();let u=new d,f=c.radius*1.22,p=o.clamp(c.phi*.86,.12,Math.PI*.48),m=c.theta-.2,h=r.clone().add(new l(0,-14,0)),g=new l,_=!0,v=0,y=n=>{let i=1-(1-n)**3.6,a=.5-.5*Math.cos(Math.PI*n);u.set(f+(c.radius-f)*i,p+(c.phi-p)*(.3*a+.7*i),m+(c.theta-m)*(.35*a+.65*i)),g.lerpVectors(h,r,i);let o=t.enableDamping;t.enableDamping=!1,t.target.copy(g),e.position.setFromSpherical(u).add(g),t.update(),t.enableDamping=o};y(0);let b=()=>{_=!1};return t.addEventListener(`start`,b),t.domElement&&(t.domElement.addEventListener(`pointerdown`,b,{passive:!0,once:!0}),t.domElement.addEventListener(`wheel`,b,{passive:!0,once:!0})),window.addEventListener(`keydown`,b,{passive:!0,once:!0}),{step(e){if(!_)return!1;v+=Math.min(Math.max(e,0),60);let t=Math.min(v/900,1);return y(t),t>=1&&(_=!1),!0},cancel:b,get active(){return _}}}function D(){if(typeof document>`u`)return;let e=document.querySelectorAll(`.seg`),t=[];e.forEach(e=>{if(e.querySelector(`:scope > .seg-glider`))return;let n=document.createElement(`span`);n.className=`seg-glider`,n.setAttribute(`aria-hidden`,`true`),e.insertBefore(n,e.firstChild);let r=!1,i=()=>{let t=e.querySelector(`:scope > button.active, :scope > .pill.active`);if(!t||!e.offsetWidth||!t.offsetWidth){n.style.opacity=`0`,r=!1;return}let i=t.offsetLeft,a=t.offsetTop,o=t.offsetWidth,s=t.offsetHeight,c=t.matches(`[data-restit="strict"], [data-restit="domaine"], [data-amode="strict"], [data-amode="domaine"]`);n.classList.toggle(`is-amber`,c),r?(n.style.width=`${o}px`,n.style.height=`${s}px`,n.style.transform=`translate3d(${i}px, ${a}px, 0)`,n.style.opacity=`1`):(n.style.transition=`none`,n.style.width=`${o}px`,n.style.height=`${s}px`,n.style.transform=`translate3d(${i}px, ${a}px, 0)`,n.style.opacity=`1`,n.offsetWidth,n.style.transition=``,r=!0)};t.push(i),requestAnimationFrame(i),new MutationObserver(()=>requestAnimationFrame(i)).observe(e,{subtree:!0,attributes:!0,attributeFilter:[`class`]}),typeof ResizeObserver<`u`&&new ResizeObserver(i).observe(e)}),window.addEventListener(`resize`,()=>{for(let e of t)e()},{passive:!0})}function O(e,t){let n=e.clone(),r=t.clone();n.computeBoundingBox(),r.computeBoundingBox();let i=n.boundingBox.clone().union(r.boundingBox),a=Math.max(.01,i.max.y-i.min.y),o=1/Math.max(Math.abs(i.min.x),Math.abs(i.max.x),Math.abs(i.min.z),Math.abs(i.max.z),.01),s=1/a,c=i.min.y;for(let e of[n,r]){let t=e.attributes.position;for(let e=0;e<t.count;e++)t.setXYZ(e,t.getX(e)*o,(t.getY(e)-c)*s,t.getZ(e)*o);t.needsUpdate=!0,e.computeBoundingBox(),e.computeBoundingSphere()}return{trunkGeo:n,crownGeo:r}}function k(e){let t=new g;t.loadFromJson(e);let n=O(t.branchesMesh.geometry,t.leavesMesh.geometry);return t.branchesMesh.geometry.dispose(),t.leavesMesh.geometry.dispose(),n}var A={seed:44166,type:`deciduous`,bark:{type:`pine`,tint:14205874,flatShading:!1,textured:!0,textureScale:{x:1,y:2}},branch:{levels:2,angle:{1:68,2:48,3:45},children:{0:7,1:3,2:0},force:{direction:{x:0,y:1,z:0},strength:.015},gnarliness:{0:.04,1:.07,2:.06,3:0},length:{0:36,1:12,2:6.5,3:1},radius:{0:1.05,1:.55,2:.55,3:.5},sections:{0:7,1:4,2:3,3:2},segments:{0:6,1:5,2:4,3:3},start:{1:.64,2:.35,3:.3},taper:{0:.52,1:.68,2:.72,3:.7},twist:{0:.04,1:.05,2:0,3:0}},leaves:{type:`pine`,billboard:`double`,angle:28,count:9,start:.15,size:7.5,sizeVariance:.35,tint:10074250,alphaTest:.36},trellis:{enabled:!1}},ne={...A,seed:71903,branch:{...A.branch,angle:{1:78,2:52,3:45},children:{0:9,1:2,2:0},length:{0:38,1:10.5,2:5.5,3:1},start:{1:.48,2:.3,3:.3}},leaves:{...A.leaves,count:8,size:6.8}},j={seed:35729,type:`deciduous`,bark:{type:`oak`,tint:13353652,flatShading:!1,textured:!0,textureScale:{x:1,y:3}},branch:{levels:2,angle:{1:54,2:56,3:35},children:{0:6,1:4,2:0},force:{direction:{x:0,y:1,z:0},strength:-.008},gnarliness:{0:.06,1:.14,2:.16,3:0},length:{0:26,1:12.5,2:8.5,3:1},radius:{0:1.45,1:.72,2:.62,3:.5},sections:{0:6,1:4,2:3,3:2},segments:{0:6,1:5,2:4,3:3},start:{1:.36,2:.18,3:.2},taper:{0:.62,1:.58,2:.65,3:.7},twist:{0:-.14,1:.25,2:0,3:0}},leaves:{type:`oak`,billboard:`double`,angle:40,count:10,start:.12,size:7.4,sizeVariance:.45,tint:12761222,alphaTest:.42},trellis:{enabled:!1}},re={...j,seed:19042,branch:{...j.branch,children:{0:5,1:3,2:0},length:{0:14,1:9.5,2:6,3:1},start:{1:.22,2:.12,3:.2}},leaves:{...j.leaves,count:9,size:6.2}},M=null;function ie(){if(M)return M;let e=new m({map:v(`pine`,`color`,{x:1,y:2}),color:`#d4b8a4`,roughness:.94}),t=new m({map:v(`oak`,`color`,{x:1,y:3}),color:`#bfb7aa`,roughness:.95}),n=new m({map:_(`pine`),color:`#9db88a`,alphaTest:.36,side:2,roughness:.88}),r=new m({map:_(`oak`),color:`#b8b27c`,alphaTest:.4,side:2,roughness:.9});return M={pineA:{...k(A),trunkMat:e,crownMat:n},pineB:{...k(ne),trunkMat:e,crownMat:n},oak:{...k(j),trunkMat:t,crownMat:r},shrub:{...k(re),trunkMat:t,crownMat:r}},M}var N={port:`<circle cx="12" cy="5" r="2.2"/><path d="M12 7.2V21M7 11h10M4.5 14a7.5 7.5 0 0 0 15 0"/>`,plage:`<path d="M4 12a8 8 0 0 1 16 0z"/><path d="M12 12v7.5"/><path d="M3 21h18"/>`,ville:`<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v10h12V10"/><path d="M10.5 20v-5h3v5"/>`,fond:`<path d="M3 7c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/><path d="M12 11v9"/><path d="m8.5 16.5 3.5 3.5 3.5-3.5"/>`,eau:`<path d="M3 9c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/><path d="M3 15c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/>`,pont:`<path d="M2 17h20"/><path d="M4 17v-2.5a8 8 0 0 1 16 0V17"/><path d="M9 17v-4M15 17v-4"/>`,archeo:`<path d="M4 20h16"/><path d="M6 17h12"/><path d="M7.5 17V10M12 17V10M16.5 17V10"/><path d="M5 10h14l-7-5z"/>`,lieu:`<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/>`,cafe:`<path d="M4.5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2a4.5 4.5 0 0 1-4.5-4.5z"/><path d="M15.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.5"/><path d="M8 3.5c-.8 1 .8 2 0 3M11.5 3.5c-.8 1 .8 2 0 3"/>`,musee:`<path d="M3.5 20.5h17"/><path d="M5 17.5h14"/><path d="M6.5 17.5v-7M10.5 17.5v-7M13.5 17.5v-7M17.5 17.5v-7"/><path d="M4 10.5h16L12 4.5z"/>`},ae={port:`#38bdf8`,plage:`#f5b971`,ville:`#e2e8f0`,fond:`#818cf8`,eau:`#5eead4`,pont:`#c4a484`,archeo:`#fbbf24`,lieu:`#94a3b8`,cafe:`#fbbf24`,musee:`#38bdf8`},P=(e,t=!1)=>{if(t)return`archeo`;let n=e.toLowerCase();return/port|halte|ponton|flotte|digue/.test(n)?`port`:/plage|bassin & plage|spot/.test(n)?`plage`:/pont/.test(n)?`pont`:/rivi|gourgue|anse|mouillage|roseli/.test(n)?/vall|engloutie|\(\d+ m\)/.test(n)?`fond`:`eau`:/fosse|vallée|\(\d+ m\)/.test(n)?`fond`:/sanguinet|baie|bourg/.test(n)?`ville`:`lieu`},oe=`
@keyframes poiDotPulse {
  0%, 100% { box-shadow: 0 0 0 2px rgba(10, 17, 27, 0.55), 0 0 8px var(--poi-c); }
  50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--poi-c) 32%, transparent), 0 0 14px var(--poi-c); }
}
.poi {
  --poi-c: var(--accent, #38bdf8);
  --poi-dx: 0px;
  --poi-dy: 0px;
  position: absolute;
  transform: translate(calc(-50% + var(--poi-dx, 0px)), calc(-100% - 15px + var(--poi-dy, 0px)));
  scale: 1;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 27px;
  padding: 3px 11px 3px 3.5px;
  border-radius: 999px;
  background: var(--glass-bg);
  backdrop-filter: blur(16px) saturate(165%);
  -webkit-backdrop-filter: blur(16px) saturate(165%);
  border: 1px solid transparent;                       /* anneau d'ombre plutôt que bordure (ui-surfaces) */
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.10), 0 8px 22px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.09);
  color: var(--text, #eef5fc);
  font: 300 12px/1.15 "IBM Plex Sans Variable", "IBM Plex Sans", -apple-system, "Segoe UI", system-ui, sans-serif;
  letter-spacing: -0.005em;
  white-space: nowrap;
  cursor: pointer;
  will-change: translate;
  transition:
    scale 0.15s ease-out,
    background 0.18s ease,
    box-shadow 0.2s ease,
    color 0.18s ease;
}
/* tige vers le lieu et point lumineux posé dessus (reste ancré au point 3D même si --poi-dy décale la pastille) */
.poi::after {
  content: "";
  position: absolute;
  left: calc(50% - var(--poi-dx, 0px));
  top: 100%;
  width: 1.5px;
  height: calc(14px - var(--poi-dy, 0px));
  transform: translateX(-50%);
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0.58), rgba(255, 255, 255, 0.10));
  pointer-events: none;
  transition: background 0.2s ease;
}
.poi::before {
  content: "";
  position: absolute;
  left: calc(50% - var(--poi-dx, 0px));
  top: calc(100% + 12px - var(--poi-dy, 0px));
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translateX(-50%);
  scale: 1;
  background: var(--poi-c);
  box-shadow: 0 0 0 2px rgba(10, 17, 27, 0.55), 0 0 8px var(--poi-c);
  pointer-events: none;
  transition: scale 0.18s ease-out;
}
.poi-ico {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 50%;
  color: var(--poi-c);
  background: color-mix(in srgb, var(--poi-c) 20%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--poi-c) 45%, transparent);
  scale: 1;
  transition: scale 0.18s ease-out, background 0.18s ease;
}
.poi-ico svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.poi:hover, .poi:focus-visible {
  background: var(--glass-bg-strong);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--poi-c) 68%, transparent), 0 14px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.poi:hover .poi-ico {
  scale: 1.08;
  background: color-mix(in srgb, var(--poi-c) 28%, transparent);
}
.poi:hover::before { scale: 1.18; }
.poi:active {
  scale: 0.97;
  transition-duration: 0.08s;
}
.poi.is-selected {
  background: var(--glass-bg-strong);
  color: #ffffff;
  box-shadow:
    0 0 0 1.5px color-mix(in srgb, var(--poi-c) 82%, white),
    0 14px 32px rgba(0, 0, 0, 0.46),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.poi.is-selected::after {
  background: linear-gradient(to bottom, var(--poi-c), rgba(255, 255, 255, 0.2));
}
.poi.is-selected::before {
  animation: poiDotPulse 1.8s ease-in-out infinite;
}
.poi:focus-visible { outline: 2px solid var(--accent, #38bdf8); outline-offset: 2px; }
.poi[data-kind="port"]   { --poi-c: #38bdf8; }
.poi[data-kind="plage"]  { --poi-c: #f5b971; }
.poi[data-kind="ville"]  { --poi-c: #e2e8f0; }
.poi[data-kind="fond"]   { --poi-c: #818cf8; }
.poi[data-kind="eau"]    { --poi-c: #5eead4; }
.poi[data-kind="pont"]   { --poi-c: #c4a484; }
.poi[data-kind="archeo"] { --poi-c: #fbbf24; color: #fef3c7; }
.poi[data-kind="lieu"]   { --poi-c: #94a3b8; }
.poi[data-kind="cafe"]   { --poi-c: #fbbf24; }
.poi[data-kind="musee"]  { --poi-c: #38bdf8; }
`,F=!1,se=()=>{if(F||typeof document>`u`)return;F=!0;let e=document.createElement(`style`);e.id=`poi-style`,e.textContent=oe,document.head.appendChild(e)},I=null,ce=e=>{I&&I!==e&&I.classList.remove(`is-selected`),I=e||null,I&&I.classList.add(`is-selected`)},L=(e,t,n,r=``)=>{se();let i=n||P(t);e.classList.add(`poi`),e.dataset.kind=i,e.setAttribute(`aria-label`,r?`${t} · ${r}`:t);let a=t.match(/^(.*?)\s*\((\d+(?:[,.]\d+)?\s?m)\)\s*$/),o=a?a[1]:t;if(e.innerHTML=`<span class="poi-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${N[i]||N.lieu}</svg></span><span class="poi-txt"></span>`,e.querySelector(`.poi-txt`).textContent=o,a){let t=document.createElement(`span`);t.className=`poi-meta`,t.setAttribute(`aria-hidden`,`true`),t.textContent=a[2].replace(/\s?m$/,` m`),e.appendChild(t)}if(r){let t=document.createElement(`span`);t.className=`poi-tag`,t.setAttribute(`aria-hidden`,`true`),t.textContent=r,e.appendChild(t)}return e};function R({camera:e,controls:t,reducedMotion:n=!1,minY:r=null}){let i=null,a=e.fov,s=new d,c=new d,u=new d,f=new l,p=new l,m=new l,h=new l,g=new l,_=new l,v=new l,y=new l,b=e=>{if(e<=0)return 0;if(e>=1)return 1;let t=e*e*(3-2*e),n=1-(1-e)**4.2;return t*.3+n*.7},x=()=>{Math.abs(e.fov-a)>.01&&(e.fov=a,e.updateProjectionMatrix())},S=()=>{i&&(i=null,x())};t.addEventListener(`start`,S),t.domElement&&(t.domElement.addEventListener(`wheel`,S,{passive:!0}),t.domElement.addEventListener(`pointerdown`,S,{passive:!0}));let C=(r,a,l=null,u={})=>{if(n||l===0||l===1){t.target.copy(r),e.position.copy(a);let n=t.enableDamping;t.enableDamping=!1,t.update(),t.enableDamping=n,i=null;return}m.copy(t.target),h.copy(e.position),g.copy(r),_.copy(a);let d=Math.hypot(g.x-m.x,g.z-m.z),p=h.distanceTo(_),v=o.clamp(440+Math.sqrt(d+p*.5)*9.2,480,1080),y=l==null?v:Math.min(l,1100);s.setFromVector3(f.copy(h).sub(m)),c.setFromVector3(f.copy(_).sub(g)),s.makeSafe(),c.makeSafe();let b=c.theta-s.theta;b=Math.atan2(Math.sin(b),Math.cos(b));let x=u.arcScale??.19,S=u.maxArc??1450,C=Math.min(d*x,S),w=d>1200?Math.min(2.4,(d-1200)*8e-4):0;i={elapsed:0,ms:y,r0:s.radius,r1:c.radius,p0:s.phi,p1:c.phi,th0:s.theta,dTheta:b,arcHeight:C,fovPulse:w}};return{flyTo:C,focusPoint:(n,{zoomFactor:r=.76,minDist:i=65,maxDist:a=2800,durationMs:s=null,maxArc:c=600}={})=>{v.copy(n),f.copy(e.position).sub(t.target);let l=f.length(),u=o.clamp(l*r,i,Math.min(l,a));f.normalize().multiplyScalar(u),f.y=Math.max(f.y,u*.34),y.copy(v).add(f),C(v,y,s,{arcScale:.14,maxArc:c})},cancel:S,step:n=>{if(!i)return!1;i.elapsed+=Math.min(Math.max(n,0),64);let s=Math.min(i.elapsed/i.ms,1),c=b(s),l=.5-.5*Math.cos(Math.PI*s);p.lerpVectors(m,g,c);let d=i.r0+(i.r1-i.r0)*c+i.arcHeight*.35*Math.sin(Math.PI*s),f=o.clamp(i.p0+(i.p1-i.p0)*c,.04,Math.PI*.96),h=i.th0+i.dTheta*(.35*l+.65*c);if(u.set(Math.max(d,t.minDistance||8),f,h),t.target.copy(p),e.position.setFromSpherical(u).add(p),e.position.y+=i.arcHeight*Math.sin(Math.PI*s)**1.12,i.fovPulse>.02&&(e.fov=a+i.fovPulse*Math.sin(Math.PI*s),e.updateProjectionMatrix()),r!=null){let t=typeof r==`function`?r():r;t!=null&&e.position.y<t&&(e.position.y=t)}let _=t.enableDamping;return t.enableDamping=!1,t.update(),t.enableDamping=_,s>=1&&(i=null,x()),!0},get active(){return i!==null}}}function z(t){let a=new e;a.visible=!1,a.renderOrder=6,t.add(a);let l=new n(.82,1,48);l.rotateX(-Math.PI/2);let d=new s(.55,28);d.rotateX(-Math.PI/2);let m=new p().setAttribute(`position`,new c([0,0,0,0,1,0],3)),h=[0,1,2].map(()=>{let e=new u({color:`#38bdf8`,transparent:!0,opacity:0,depthWrite:!1,depthTest:!1,blending:2,side:2,forceSinglePass:!0}),t=new f(l,e);return a.add(t),{mesh:t,mat:e}}),g=new u({color:`#f0f9ff`,transparent:!0,opacity:0,depthWrite:!1,depthTest:!1,blending:2,side:2,forceSinglePass:!0}),_=new f(d,g);a.add(_);let v=new r({color:`#7dd3fc`,transparent:!0,opacity:0,depthWrite:!1,depthTest:!1}),y=new i(m,v);a.add(y);let b=-1e9,x=.85;return{trigger:(e,t,n,r=`#38bdf8`)=>{a.position.set(e,t+.35,n);for(let e of h)e.mat.color.set(r);v.color.set(r),b=performance.now()/1e3,a.visible=!0},update:e=>{if(!a.visible)return;let t=performance.now()/1e3-b;if(t>=x||t<0){a.visible=!1;return}let n=e.position.distanceTo(a.position),r=o.clamp(n*.013,1.8,95);for(let e=0;e<h.length;e++){let n=e*.1,i=o.clamp((t-n)/(x-n),0,1),a=1-(1-i)**3;h[e].mesh.scale.setScalar(r*(.28+a*2.35)),h[e].mat.opacity=i<=0?0:(1-i)**1.85*(.82-e*.16)}let i=(1-Math.min(t/(x*.65),1))**2;_.scale.setScalar(r*(.36+(1-i)*.25)),g.opacity=i*.92;let s=Math.sin(Math.min(t/(x*.72),1)*Math.PI);y.scale.set(1,r*(1.2+t/x*1.6),1),v.opacity=Math.max(0,s)*.68},dispose:()=>{l.dispose(),d.dispose(),m.dispose();for(let e of h)e.mat.dispose();g.dispose(),v.dispose()},group:a}}var B=(e,t=1)=>e.toLocaleString(`fr-FR`,{minimumFractionDigits:t,maximumFractionDigits:t});function V(e,t=new Set){let n=new Set,r=new Set;e.traverse(i=>{i.geometry&&!i.geometry.userData?.shared&&!n.has(i.geometry)&&(n.add(i.geometry),i.geometry.dispose());let a=Array.isArray(i.material)?i.material:i.material?[i.material]:[];for(let e of a)if(!(!e||e.userData?.shared||r.has(e))){r.add(e);for(let n of Object.values(e))n&&n.isTexture&&!n.userData?.shared&&!t.has(n)&&n.dispose();e.dispose()}(i.isInstancedMesh||typeof i.dispose==`function`&&i!==e)&&i.dispose()})}function H(e,t,n=!1){let r=0,i=0,a=()=>{i=innerWidth>=640&&t&&!t.classList.contains(`collapsed`)?t.getBoundingClientRect().right*.45:0};return a(),addEventListener(`resize`,()=>{a(),r>.25&&e.setViewOffset(innerWidth,innerHeight,-r,0,innerWidth,innerHeight)}),{updateWant:a,step(){Math.abs(i-r)<.25&&r===i||(r+=(i-r)*(n?1:.14),Math.abs(i-r)<.25&&(r=i),r>.25?e.setViewOffset(innerWidth,innerHeight,-r,0,innerWidth,innerHeight):e.clearViewOffset())}}}function U(){let e=document.getElementById(`top-tools`);if(!e)return;let t=document.getElementById(`compass-needle`);if(t&&t.tagName.toLowerCase()!==`svg`){let e=document.createElementNS(`http://www.w3.org/2000/svg`,`svg`);e.id=`compass-needle`,e.setAttribute(`viewBox`,`0 0 24 24`),e.setAttribute(`fill`,`none`),e.setAttribute(`aria-hidden`,`true`),e.innerHTML=`<polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="#f87171"/><polygon points="12,21 15.5,12 12,13.5 8.5,12" fill="rgba(226,232,240,0.45)"/><circle cx="12" cy="12" r="1.4" fill="#f8fafc"/>`,t.replaceWith(e)}let n=document.getElementById(`btn-measure`);if(n&&!n.querySelector(`svg`)&&(n.innerHTML=`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg><span>${n.textContent.trim()||`Coupe`}</span>`),!document.getElementById(`btn-back-lake`)){let t=document.createElement(`a`);t.id=`btn-back-lake`,t.className=`tool-pill`,t.href=`index.html`,t.title=`Retourner à la vue du lac entier`,t.innerHTML=`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Lac entier</span>`,e.insertBefore(t,e.firstChild)}if(document.getElementById(`btn-maq`))return;let r=[...e.querySelectorAll(`a.tool-pill`)].filter(e=>e.id!==`btn-back-lake`&&!e.getAttribute(`href`)?.includes(`index.html`));if(r.length<2)return;let i=document.createElement(`button`);i.id=`btn-maq`,i.type=`button`,i.className=`tool-pill`,i.setAttribute(`aria-haspopup`,`true`),i.setAttribute(`aria-expanded`,`false`),i.setAttribute(`aria-controls`,`maq-list`),i.innerHTML=`<span>Maquettes</span><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;let a=document.createElement(`div`);a.id=`maq-list`;let o=r[0];e.insertBefore(i,o),e.insertBefore(a,o);for(let e of r)a.appendChild(e);let s=t=>{e.classList.toggle(`maq-open`,t),i.setAttribute(`aria-expanded`,String(t))};i.addEventListener(`click`,t=>{t.stopPropagation(),s(!e.classList.contains(`maq-open`))}),document.addEventListener(`click`,t=>{e.contains(t.target)||s(!1)}),document.addEventListener(`keydown`,e=>{e.key===`Escape`&&s(!1)})}function W(e=[`ui`,`top-tools`,`zone-map-card`,`hud-bottom`,`archeo-card`,`profile-box`]){let t=[],n=-1e9,r=r=>{n=r,t=[];for(let n of e){let e=document.getElementById(n);if(!e)continue;let r=getComputedStyle(e);if(r.display===`none`||r.visibility===`hidden`||+r.opacity<.05)continue;let i=e.getBoundingClientRect();i.width>0&&i.height>0&&t.push(i)}},i=e=>{for(let n of t)if(e[2]>n.left-5&&e[0]<n.right+5&&e[3]>n.top-5&&e[1]<n.bottom+5)return!0;return!1},a=new WeakMap;return function(e,t,o,s=performance.now(),c=null){t.updateMatrixWorld(),s-n>320&&r(s);let l=[],u=a.get(e);u||(u=[...e.filter(e=>e.archeo),...e.filter(e=>!e.archeo)],a.set(e,u));let d=innerWidth,f=innerHeight;for(let e of u){let n=e.el,r=c?c(e):e.y;o.set(e.x,r,e.z).project(t);let a=o.z<1&&o.x>=-.995&&o.x<=.995&&o.y>=-.995&&o.y<=.995,s=(o.x*.5+.5)*d,u=(-o.y*.5+.5)*f,p=0;if(a){e._shown&&!e._w&&(e._w=n.offsetWidth,e._h=n.offsetHeight);let t=e._w||46+(e.label||n.textContent).length*7.1,r=e._h||27,o=Math.max(0,t*.5-14);s-t*.5<8?p=Math.min(o,8-(s-t*.5)):s+t*.5>d-8&&(p=-Math.min(o,s+t*.5-(d-8)));let c=[s+p-t*.5-3,u-15-r-3,s+p+t*.5+3,u+4];c[0]<4||c[2]>d-4||c[1]<6||c[3]>f-6||i(c)||l.some(e=>c[0]<e[2]&&c[2]>e[0]&&c[1]<e[3]&&c[3]>e[1])?a=!1:l.push(c)}if(a!==e._shown&&(n.style.display=a?``:`none`,e._shown=a,a&&!e._w)){e._w=n.offsetWidth,e._h=n.offsetHeight;let t=Math.max(0,e._w*.5-14);s-e._w*.5<8?p=Math.min(t,8-(s-e._w*.5)):s+e._w*.5>d-8&&(p=-Math.min(t,s+e._w*.5-(d-8)));let r=[s+p-e._w*.5-3,u-15-e._h-3,s+p+e._w*.5+3,u+4];if(r[0]<4||r[2]>d-4||r[1]<6||r[3]>f-6||i(r)){n.style.display=`none`,e._shown=!1,l.pop();continue}l[l.length-1]=r}if(a){e._anchored||=(n.style.left=`0px`,n.style.top=`0px`,!0);let t=`${p.toFixed(1)}px`;t!==e._dx&&(n.style.setProperty(`--poi-dx`,t),e._dx=t);let r=`${s.toFixed(1)}px ${u.toFixed(1)}px`;r!==e._tr&&(n.style.translate=r,e._tr=r)}}}}function le({canvas:e,statsEl:t,sites:n=[],onFrameProfile:r=null,onClickSample:i=null,onHoverSample:a,onLeave:o}){let s=null,c=[],l=-1,u=e=>{if(!e||!n.length||e.samples.length<2||e.dist<5)return[];let t=e.samples[0],r=e.samples[e.samples.length-1],i=(r.x-t.x)/e.dist,a=(r.z-t.z)/e.dist,o=Math.max(95,Math.min(e.dist*.14,240)),s=[];for(let r of n){let n=r.x-t.x,c=r.z-t.z,l=n*i+c*a,u=Math.abs(-n*a+c*i);if(l>=-20&&l<=e.dist+20&&u<=o){let t=Math.min(Math.max(l,0),e.dist),n=Math.round(t/e.dist*(e.samples.length-1));s.push({site:r,along:t,depth:e.samples[n].depth})}}return s.sort((e,t)=>e.along-t.along)},d=t?.parentElement;if(d&&!d.querySelector(`.profile-csv-btn`)){let e=document.createElement(`div`);if(e.style.cssText=`display:inline-flex;align-items:center;gap:6px;flex-shrink:0;`,r){let t=document.createElement(`button`);t.type=`button`,t.className=`chip profile-frame-btn`,t.title=`Placer la caméra 3D de profil face au trait de coupe`,t.textContent=`Cadrer 3D`,t.hidden=!0,t.addEventListener(`click`,()=>{s&&r(s)}),e.appendChild(t)}let t=document.createElement(`button`);t.type=`button`,t.className=`chip profile-csv-btn`,t.title=`Exporter les points de la coupe au format CSV`,t.textContent=`CSV`,t.hidden=!0,t.addEventListener(`click`,()=>{if(!s)return;let e=[`distance_m;profondeur_m;x_m;z_m`];for(let t of s.samples)e.push(`${t.dist.toFixed(2)};${t.depth.toFixed(2)};${t.x.toFixed(2)};${t.z.toFixed(2)}`);let t=new Blob([`﻿`+e.join(`
`)],{type:`text/csv;charset=utf-8`}),n=document.createElement(`a`);n.href=URL.createObjectURL(t),n.download=`coupe_lac_sanguinet_${Math.round(s.dist)}m.csv`,n.click(),setTimeout(()=>URL.revokeObjectURL(n.href),1500)});let n=d.querySelector(`#profile-close`);n&&(d.insertBefore(e,n),e.append(t,n))}let f=d?.querySelector(`.profile-csv-btn`),p=d?.querySelector(`.profile-frame-btn`),m=()=>{if(!e)return;let t=Math.min(window.devicePixelRatio||1,2),n=Math.max(260,e.clientWidth||480),r=Math.max(96,e.clientHeight||110);(e.width!==Math.round(n*t)||e.height!==Math.round(r*t))&&(e.width=Math.round(n*t),e.height=Math.round(r*t));let i=e.getContext(`2d`);if(i.save(),i.scale(t,t),i.clearRect(0,0,n,r),!s||!s.samples.length){i.restore();return}let{dist:a,maxD:o,samples:u}=s,d=Math.max(Math.ceil(o/2)*2,2),f=n-34-10,p=r-10-20,m=e=>34+e/Math.max(1,u.length-1)*f,h=e=>10+Math.min(e,d)/d*p;i.font=`300 9.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,i.textAlign=`right`,i.textBaseline=`middle`;for(let[e,t,n]of[[0,.42,[3,3]],[d*.5,.16,[]],[d,.22,[]]]){let r=h(e);i.strokeStyle=`rgba(165, 210, 235, ${t})`,i.lineWidth=1,i.setLineDash(n),i.beginPath(),i.moveTo(34,r),i.lineTo(34+f,r),i.stroke(),i.setLineDash([]),i.fillStyle=`rgba(186, 230, 253, 0.78)`,i.fillText(`${B(e,e%1?1:0)} m`,29,r)}let g=i.createLinearGradient(0,10,0,10+p);if(g.addColorStop(0,`rgba(88, 199, 203, 0.48)`),g.addColorStop(1,`rgba(10, 56, 110, 0.86)`),i.fillStyle=g,i.beginPath(),i.moveTo(34,10),u.forEach((e,t)=>i.lineTo(m(t),h(e.depth))),i.lineTo(34+f,10),i.closePath(),i.fill(),i.strokeStyle=`#ffd166`,i.lineWidth=1.9,i.lineJoin=`round`,i.beginPath(),u.forEach((e,t)=>{t===0?i.moveTo(m(t),h(e.depth)):i.lineTo(m(t),h(e.depth))}),i.stroke(),c.length){let e=-1e9;i.font=`300 9.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,c.forEach((t,n)=>{let r=34+t.along/Math.max(a,1)*f,o=h(t.depth);i.strokeStyle=`rgba(251, 191, 36, 0.82)`,i.lineWidth=1.1,i.setLineDash([2,2]),i.beginPath(),i.moveTo(r,10),i.lineTo(r,o),i.stroke(),i.setLineDash([]),i.fillStyle=`#fbbf24`,i.beginPath(),i.arc(r,o,3.3,0,Math.PI*2),i.fill();let s=t.site.short.replace(/\s*\([^)]*\)/,``),c=r-e<54&&n%2==1?28:18;(r-e>=54||n%2==0)&&(e=r),i.fillStyle=`#fde68a`,i.textBaseline=`middle`,i.textAlign=r<64?`left`:r>34+f-30?`right`:`center`,i.fillText(s,r,c)})}if(i.fillStyle=`rgba(207, 230, 245, 0.8)`,i.textBaseline=`alphabetic`,i.textAlign=`left`,i.fillText(`0 m`,34,r-4),i.textAlign=`center`,i.fillText(`${B(a*.5,0)} m`,34+f*.5,r-4),i.textAlign=`right`,i.fillText(`${B(a,0)} m`,34+f,r-4),l>=0&&l<u.length){let e=u[l],t=m(l),n=h(e.depth);i.strokeStyle=`rgba(255, 209, 102, 0.72)`,i.lineWidth=1,i.setLineDash([2,2]),i.beginPath(),i.moveTo(t,10),i.lineTo(t,10+p),i.stroke(),i.setLineDash([]),i.fillStyle=`#ffd166`,i.beginPath(),i.arc(t,n,3.4,0,Math.PI*2),i.fill();let r=`${B(e.dist,0)} m · ${B(e.depth,1)} m`;i.font=`300 10.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let a=i.measureText(r).width+10,o=Math.min(Math.max(t-a*.5,36),34+f-a-2),s=Math.max(12,n-22);i.fillStyle=`rgba(10, 17, 27, 0.88)`,i.beginPath(),i.roundRect(o,s,a,17,5),i.fill(),i.fillStyle=`#fef3c7`,i.textAlign=`left`,i.textBaseline=`middle`,i.fillText(r,o+5,s+8.5)}i.restore()};return e&&(e.style.cursor=`crosshair`,e.addEventListener(`pointermove`,t=>{if(!s||!s.samples.length)return;let n=e.getBoundingClientRect(),r=Math.min(Math.max((t.clientX-n.left-34)/Math.max(1,n.width-34-10),0),1);l=Math.round(r*(s.samples.length-1)),m(),a&&a(s.samples[l])}),e.addEventListener(`pointerleave`,()=>{l!==-1&&(l=-1,m(),o&&o())}),e.addEventListener(`click`,t=>{if(!s||!s.samples.length||!i)return;let n=e.getBoundingClientRect(),r=Math.min(Math.max((t.clientX-n.left-34)/Math.max(1,n.width-34-10),0),1);i(s.samples[Math.round(r*(s.samples.length-1))])})),{render(e){if(s=e,c=u(e),l=-1,f&&(f.hidden=!e),p&&(p.hidden=!e),e&&t){let n=e.maxSlope>.5?` · Pente max ${B(Math.min(e.maxSlope,99),0)} %`:``,r=c.length?` · ${c.length} site${c.length>1?`s`:``} archéo`:``;t.textContent=`Distance ${B(e.dist,0)} m · Max ${B(e.maxD,1)} m · Moy. ${B(e.avgD,1)} m${n}${r}`}requestAnimationFrame(m)},clear(){s=null,c=[],l=-1,f&&(f.hidden=!0),p&&(p.hidden=!0),m()}}}function ue(e,t){if(!e||!t)return;let n=e.querySelector(`#archeo-title`),r=e.querySelector(`#archeo-meta`),i=e.querySelector(`#archeo-desc`);n&&(n.textContent=t.name),r&&(r.textContent=`${t.period} · Prof. ${t.depthLabel}`),i&&(i.textContent=t.desc);let a=e.querySelector(`#archeo-evidence`);if(!a&&t.evidence?.length&&(a=document.createElement(`ul`),a.id=`archeo-evidence`,e.appendChild(a)),a){let e={A:`Attesté`,R:`Restitution`,H:`Hypothèse`};a.replaceChildren();for(let[n,r]of t.evidence||[]){let t=document.createElement(`li`);t.className=`ev ev-${n}`;let i=document.createElement(`span`);i.className=`ev-tag`,i.textContent=e[n]||n,t.append(i,document.createTextNode(r)),a.appendChild(t)}a.hidden=!a.children.length}e.classList.add(`open`),e.inert=!1}var G=[[0,`#c8b282`],[1.2,`#4c7378`],[3.5,`#22414a`],[9,`#0e2436`],[22,`#06101e`]],K=[[0,`#d6c499`],[2.5,`#a89268`],[6.5,`#7c6b4c`],[13.5,`#524633`],[22,`#362f23`]];function de({mode:e=`bathy`,depthStops:t,dMax:n=22}){let r=document.getElementById(`legend-bar`);if(!r)return;let i=e===`dry`?K:e===`natural`||e===`nat`?G:t;if(!i||!i.length)return;r.style.background=`linear-gradient(90deg, ${i.map(([e,t])=>`${t} ${(e/n*100).toFixed(2)}%`).join(`, `)})`;let a=document.querySelector(`#legend-title > span:first-child`);a&&(a.textContent=e===`dry`?`Fond à sec (m)`:e===`nat`||e===`natural`?`Eau naturelle (m)`:`Profondeur (m)`)}function fe({idleAfterMs:e=1650,sleepIntervalMs:t=240}={}){let n=performance.now(),r=0,i=()=>{n=performance.now()};for(let e of[`pointermove`,`pointerdown`,`wheel`,`keydown`,`input`,`change`,`click`,`touchstart`,`resize`])addEventListener(e,i,{passive:!0,capture:!0});return{wake:i,shouldRender(i,a=!1){return a?(n=i,r=i,!0):i-n<e||i-r>=t?(r=i,!0):!1}}}var q=0;function J(e){let t=document.getElementById(`app-toast`);t||(t=document.createElement(`div`),t.id=`app-toast`,t.setAttribute(`role`,`status`),t.setAttribute(`aria-live`,`polite`),document.body.appendChild(t)),t.textContent=e,t.classList.add(`show`),clearTimeout(q),q=setTimeout(()=>t.classList.remove(`show`),2400)}function pe({renderer:e,scene:t,camera:n,controls:r=null,getTitle:i=()=>document.title,getSubtitle:a=()=>``,getFilename:o=()=>`lac_sanguinet_maquette.png`,getLegendStops:s=null,dMax:c=22}={}){let l=!1;if(n&&r){let e=location.hash.startsWith(`#`)?location.hash.slice(1):``;if(e.includes(`v=`)){let t=new URLSearchParams(e).get(`v`)?.split(`,`).map(Number);if(t&&t.length===6&&t.every(Number.isFinite)){let e=r.enableDamping;r.enableDamping=!1,r.target.set(t[0],t[1],t[2]),n.position.set(t[3],Math.max(4,t[4]),t[5]),r.update(),r.enableDamping=e,l=!0}}}let u=document.getElementById(`ui-body`);if(!u||u.querySelector(`.quick-actions`))return{hasSharedCam:l};let d=document.createElement(`div`);d.className=`quick-actions`;let f=document.createElement(`button`);f.type=`button`,f.id=`btn-share`,f.className=`qbtn`,f.title=`Copier le lien direct vers cette vue 3D`,f.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg><span>Partager</span>`,f.addEventListener(`click`,async()=>{let e=window.location.href;if(n&&r){let t=new URLSearchParams;t.set(`v`,[Math.round(r.target.x),Math.round(r.target.y),Math.round(r.target.z),Math.round(n.position.x),Math.round(n.position.y),Math.round(n.position.z)].join(`,`));let i=`#${t.toString()}`;try{history.replaceState(null,``,i)}catch{}e=`${location.origin}${location.pathname}${location.search}${i}`}try{await navigator.clipboard.writeText(e),J(`Lien de la vue copié dans le presse-papiers`)}catch{J(`Lien mis à jour dans la barre d’adresse`)}});let p=document.createElement(`button`);return p.type=`button`,p.id=`btn-shot`,p.className=`qbtn`,p.title=`Télécharger une capture PNG haute définition avec cartouche (Maj+Clic : image brute)`,p.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Capture HD</span>`,p.addEventListener(`click`,r=>{if(!e||!t||!n)return;let l=e.getPixelRatio(),u=Math.min(window.devicePixelRatio||1,2);u>l&&e.setPixelRatio(u),e.render(t,n);let d=e.domElement,f=document.createElement(`canvas`);f.width=d.width,f.height=d.height;let p=f.getContext(`2d`);if(p.drawImage(d,0,0),u!==l&&e.setPixelRatio(l),!r.shiftKey){let e=f.width/Math.max(innerWidth,1),t=Math.round(18*e),n=i()||`Lac de Cazaux-Sanguinet 3D`,r=a()||``,o=typeof s==`function`?s():null;p.save(),p.font=`300 ${Math.round(13*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let l=p.measureText(n).width;p.font=`300 ${Math.round(11*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let u=r?p.measureText(r).width:0,d=o&&o.length?Math.round(148*e):0,m=Math.round(Math.max(l,u,d+(d?52*e:0))+28*e),h=Math.round((o&&o.length?58:r?44:30)*e),g=t,_=f.height-h-t;if(p.fillStyle=`rgba(10, 17, 27, 0.80)`,p.strokeStyle=`rgba(255, 255, 255, 0.12)`,p.lineWidth=Math.max(1,e),p.beginPath(),p.roundRect(g,_,m,h,Math.round(11*e)),p.fill(),p.stroke(),p.fillStyle=`#eef5fc`,p.font=`300 ${Math.round(13*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,p.textBaseline=`top`,p.fillText(n,g+Math.round(14*e),_+Math.round(9*e)),r&&(p.fillStyle=`rgba(203, 219, 236, 0.88)`,p.font=`300 ${Math.round(10.5*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,p.fillText(r,g+Math.round(14*e),_+Math.round(26*e))),o&&o.length){let t=g+Math.round(14*e),n=_+Math.round(43*e),r=Math.round(5*e),i=p.createLinearGradient(t,0,t+d,0);for(let[e,t]of o)i.addColorStop(Math.min(1,Math.max(0,e/c)),t);p.fillStyle=i,p.beginPath(),p.roundRect(t,n,d,r,r*.5),p.fill(),p.fillStyle=`rgba(203, 219, 236, 0.82)`,p.font=`300 ${Math.round(9.5*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,p.textBaseline=`middle`,p.fillText(`0 → ${c} m`,t+d+Math.round(7*e),n+r*.5)}let v=`© IGN · OpenStreetMap · i-Boating`;p.font=`300 ${Math.round(10*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let y=Math.round(p.measureText(v).width+20*e),b=Math.round(24*e),x=f.width-y-t,S=f.height-b-t;x>g+m+Math.round(12*e)&&(p.fillStyle=`rgba(10, 17, 27, 0.72)`,p.beginPath(),p.roundRect(x,S,y,b,Math.round(9*e)),p.fill(),p.stroke(),p.fillStyle=`rgba(203, 219, 236, 0.85)`,p.textBaseline=`middle`,p.fillText(v,x+Math.round(10*e),S+b*.5)),p.restore()}f.toBlob(e=>{if(!e)return;let t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=o(),n.click(),setTimeout(()=>URL.revokeObjectURL(t),1500),J(r.shiftKey?`Capture PNG brute enregistrée`:`Capture PNG avec cartouche enregistrée`)},`image/png`)}),d.append(f,p),u.appendChild(d),{hasSharedCam:l}}function Y(e){if(!e||e._inertBound)return;e._inertBound=!0;let t=()=>{e.inert=!(e.classList.contains(`open`)||e.classList.contains(`on`))};t(),new MutationObserver(t).observe(e,{attributes:!0,attributeFilter:[`class`]})}function me(){for(let e of[`profile-box`,`archeo-card`])Y(document.getElementById(e));for(let e of document.querySelectorAll(`.row input[type="range"]`)){let t=e.closest(`.row`)?.querySelector(`.row-val`);if(!t)continue;let n=()=>e.setAttribute(`aria-valuetext`,t.textContent.trim());n(),new MutationObserver(n).observe(t,{childList:!0,characterData:!0,subtree:!0})}}function he(e,t){e.onBeforeCompile=e=>{Object.assign(e.uniforms,t),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute float aTop;
attribute float aSd;
varying vec3 vW;
varying float vTop;
varying float vSd;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTop = aTop;
vSd = aSd;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vW;
varying float vTop;
varying float vSd;
uniform float uBaseY;
vec3 srgbS(vec3 c) { return pow(c, vec3(2.2)); }
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`).replace(`#include <map_fragment>`,`
float wallH = max(abs(uBaseY) * 1.06, 38.0);
float wallScale = clamp(wallH / 46.0, 0.85, 8.8);
float t = (vW.x + vW.z) / pow(wallScale, 0.65);
float bRaw = max(vTop - vW.y, 0.0);
float b = bRaw / wallScale;
float lake = smoothstep(-2.0, 2.0, vSd);
float w1 = (n1(t * 0.035) - 0.5) * 2.4 + (n1(t * 0.21) - 0.5) * 0.6;
float w2 = (n1(t * 0.05 + 40.0) - 0.5) * 3.0;
vec3 cl = srgbS(vec3(0.21, 0.16, 0.11));
cl = mix(cl, srgbS(vec3(0.82, 0.80, 0.74)), smoothstep(0.45, 0.95, b));
float aT = 3.2 + w1;
float aB = aT + 1.55 + w2 * 0.35;
cl = mix(cl, srgbS(vec3(0.34, 0.19, 0.09)), smoothstep(aT - 0.3, aT + 0.3, b));
cl = mix(cl, srgbS(vec3(0.83, 0.65, 0.41)), smoothstep(aB - 0.4, aB + 0.7, b));
vec3 cw = srgbS(vec3(0.24, 0.24, 0.19));
cw = mix(cw, srgbS(vec3(0.62, 0.60, 0.54)), smoothstep(0.7, 1.4, b));
cw = mix(cw, srgbS(vec3(0.83, 0.65, 0.41)), smoothstep(5.0 + w1, 7.5 + w1, b));
vec3 c = mix(cl, cw, lake);
float dz = 14.5 + w2 * 1.6;
c = mix(c, srgbS(vec3(0.70, 0.52, 0.33)), smoothstep(dz - 1.5, dz + 1.5, b));
c = mix(c, srgbS(vec3(0.43, 0.40, 0.37)), smoothstep(27.0 + w1 * 2.0, 36.0 + w1 * 2.0, b));
float fw = fwidth(b);
float lam = sin(b * 5.0 + n1(t * 0.1) * 6.0) * (1.0 - smoothstep(0.08, 0.32, fw));
c *= 0.95 + 0.05 * lam;
float grain = h2(floor(vec2(t, b) * 6.0)) - 0.5;
c *= 1.0 + 0.14 * grain * (1.0 - smoothstep(0.05, 0.22, fw));
c *= mix(1.0, 0.52, smoothstep(0.0, 1.0, bRaw / max(vTop - uBaseY, 1.0)));
float edge = 1.0 - smoothstep(0.0, max(fw * 2.0, 0.15), b);
c = mix(c, mix(srgbS(vec3(0.96, 0.92, 0.80)), srgbS(vec3(0.80, 0.95, 1.0)), lake), edge * 0.9);
diffuseColor.rgb = c;
`)}}var X=e=>{let t=+e.min||0,n=+e.max||100,r=n>t?(+e.value-t)/(n-t)*100:0,i=`${Math.max(0,Math.min(100,r)).toFixed(2)}%`;e.style.getPropertyValue(`--fill`)!==i&&e.style.setProperty(`--fill`,i)},Z=()=>document.querySelectorAll(`input[type="range"]`).forEach(X),Q=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,`value`);Q&&Q.set&&Q.get&&Object.defineProperty(HTMLInputElement.prototype,"value",{configurable:!0,enumerable:Q.enumerable,get(){return Q.get.call(this)},set(e){Q.set.call(this,e),this.type===`range`&&X(this)}});var $=()=>{Z(),document.addEventListener(`input`,e=>{e.target.type===`range`&&X(e.target)},!0),document.addEventListener(`change`,e=>{e.target.type===`range`&&X(e.target)},!0),document.addEventListener(`click`,()=>requestAnimationFrame(Z),{passive:!0})};document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,$):$();export{D as C,b as E,C as S,te as T,ae as _,fe as a,ce as b,H as c,pe as d,Y as f,R as g,z as h,me as i,V as l,de as m,G as n,le as o,U as p,he as r,W as s,K as t,ue as u,L as v,E as w,ie as x,P as y};