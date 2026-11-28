import{Dt as e,F as t,Gt as n,Jt as r,Ot as i,P as a,Rt as o,S as s,Vt as c,Wt as l,X as ee,Y as te,dt as u,f as ne,h as d,j as f,mn as p,mt as m,pn as h,pt as g,qt as _,r as v,tt as y,u as b}from"./three-DgBhqksv.js";import{a as re,i as ie,n as ae,r as oe,s as se,t as ce}from"./loadingWireframe-njY_euOe.js";import{l as x}from"./animate-KshayJdS.js";var le=!1;function ue(){if(le)return;le=!0;let e=document.createElement(`style`);e.id=`zone-map-nav-css`,e.textContent=`
    html body #zone-map-card {
      position: fixed;
      top: 56px;
      right: 14px;
      z-index: 22;
      width: 312px;
      border-radius: 16px;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      box-shadow: var(--ring, 0 0 0 1px rgba(255,255,255,0.085)), 0 24px 60px rgba(0, 0, 0, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      overflow: hidden;
      transition:
        width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        border-radius 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.2s ease,
        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 0.22s ease;
    }
    html body.intro #zone-map-card,
    html body.tour-on #zone-map-card {
      opacity: 0;
      pointer-events: none;
      visibility: hidden;
    }
    html body #zone-map-card.collapsed {
      width: auto;
      border-radius: 999px;
      background: var(--glass-bg);
    }
    html body #zone-map-card.collapsed .zm-body {
      display: none;
    }
    html body #zone-map-card.expanded {
      top: 50%;
      right: auto;
      left: 50%;
      transform: translate(-50%, -50%);
      width: min(820px, calc(100vw - 28px));
      z-index: 44;
      box-shadow: 0 0 0 1px var(--accent-border), 0 32px 90px rgba(0, 0, 0, 0.72);
    }
    html body #zone-map-backdrop {
      position: fixed;
      inset: 0;
      z-index: 43;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }
    html body #zone-map-backdrop.open {
      opacity: 1;
      pointer-events: auto;
    }
    html body .zm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px 7px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }
    html body #zone-map-card.collapsed .zm-head {
      padding: 5px 8px 5px 12px;
      border-bottom: none;
    }
    html body .zm-title-wrap {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      cursor: pointer;
    }
    html body .zm-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      flex-shrink: 0;
    }
    html body .zm-title {
      font-size: 12px;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    html body .zm-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    html body .zm-icon-btn {
      width: 25px;
      height: 25px;
      border-radius: 999px;
      border: none;
      background: rgba(255, 255, 255, 0.07);
      color: var(--muted);
      font: inherit;
      font-size: 12px;
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body .zm-icon-btn:hover {
      background: rgba(255, 255, 255, 0.15);
      color: var(--text);
    }
    html body .zm-icon-btn:active {
      transform: scale(0.92);
    }
    html body .zm-icon-btn:focus-visible,
    html body .zm-chip:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    html body #zone-map-card.collapsed #zm-expand {
      display: none;
    }
    html body .zm-stage {
      position: relative;
      width: 100%;
      height: 172px;
      background: #060f1a;
      overflow: hidden;
    }
    html body #zone-map-card.expanded .zm-stage {
      height: min(58vh, 460px);
    }
    html body .zm-canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: pointer;
      touch-action: none;
    }
    html body .zm-badge {
      position: absolute;
      left: 9px;
      bottom: 8px;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--glass-bg-strong);
      box-shadow: var(--ring, 0 0 0 1px rgba(255,255,255,0.08));
      font-size: 10.5px;
      color: #e0f2fe;
      pointer-events: none;
      max-width: calc(100% - 18px);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    html body .zm-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 7px 8px 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    html body .zm-chip {
      padding: 3px 7px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.05);
      color: var(--muted);
      font-size: 10.5px;
      text-decoration: none;
      white-space: nowrap;
      transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease, transform 0.12s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body .zm-chip:active {
      transform: scale(0.95);
    }
    html body #zone-map-card.expanded .zm-chip {
      padding: 5px 10px;
      font-size: 12px;
    }
    html body .zm-chip:hover,
    html body .zm-chip.hovered {
      background: rgba(255, 255, 255, 0.13);
      color: #fff;
      box-shadow: 0 0 0 1px rgba(255, 209, 102, 0.55);
    }
    html body .zm-chip.active {
      background: var(--accent-soft);
      color: #e0f2fe;
      box-shadow: 0 0 0 1px var(--accent-border);
    }
    @media (min-width: 641px) {
      html body:has(#zone-map-card.collapsed) #archeo-card {
        top: 98px;
        max-height: calc(100vh - 156px);
        overflow-y: auto;
      }
      html body:has(#zone-map-card:not(.collapsed):not(.expanded)) #archeo-card {
        top: 362px;
        max-height: calc(100vh - 416px);
        overflow-y: auto;
      }
      html body:has(#spec-drawer.open) #zone-map-card:not(.expanded) {
        right: 372px;
      }
    }
    @media (max-width: 640px) {
      html body #zone-map-card {
        top: 56px;
        right: 14px;
        width: min(312px, calc(100vw - 28px));
      }
      html body:has(#ui.collapsed) #zone-map-card {
        top: 104px;
      }
    }
  `,document.head.appendChild(e)}var de=x.filter(e=>e.box).toSorted((e,t)=>e.box.len*e.box.wid-t.box.len*t.box.wid);function fe(e,t,n,r=0){let i=e-n.cx,a=t-n.cz,o=Math.cos(n.theta||0),s=Math.sin(n.theta||0),c=i*o+a*s,l=-i*s+a*o;return Math.abs(c)<=n.len*.5+r&&Math.abs(l)<=n.wid*.5+r}function pe({activeZone:le=`lac`,initialCollapsed:pe=window.innerWidth<640,onSelectZone:S=null,onClickLakePoint:me=null}={}){ue();let C=le,w=null,T=document.createElement(`div`);T.id=`zone-map-backdrop`,document.body.appendChild(T);let E=document.createElement(`aside`);E.id=`zone-map-card`,E.setAttribute(`aria-label`,`Carte 3D des zones du lac`),pe&&E.classList.add(`collapsed`),E.innerHTML=`
    <div class="zm-head">
      <div class="zm-title-wrap" id="zm-head-toggle" title="Afficher ou replier la carte des zones">
        <span class="zm-dot"></span>
        <span class="zm-title" id="zm-title">Zones du lac</span>
      </div>
      <div class="zm-actions">
        <button type="button" class="zm-icon-btn" id="zm-expand" title="Agrandir la carte 3D des zones" aria-label="Agrandir la carte 3D des zones">⤢</button>
        <button type="button" class="zm-icon-btn" id="zm-collapse" title="Replier / ouvrir la carte" aria-label="Replier ou ouvrir la carte">${pe?`+`:`−`}</button>
      </div>
    </div>
    <div class="zm-body">
      <div class="zm-stage">
        <canvas class="zm-canvas"></canvas>
        <div class="zm-badge" id="zm-badge"></div>
      </div>
      <nav class="zm-chips" aria-label="Choisir une zone ou le lac entier"></nav>
    </div>
  `,document.body.appendChild(E);let he=E.querySelector(`#zm-title`),ge=E.querySelector(`#zm-badge`),_e=E.querySelector(`.zm-chips`),D=E.querySelector(`.zm-canvas`),O=E.querySelector(`.zm-stage`),ve=E.querySelector(`#zm-expand`),k=E.querySelector(`#zm-collapse`),ye=E.querySelector(`#zm-head-toggle`),A=new Map,be=e=>{if(E.classList.contains(`expanded`)&&$(!1),S&&S(e)===!0){ot(e.id);return}let t=A.get(e.id);t?t.click():window.location.href=e.href};for(let e of x){let t=document.createElement(`a`);t.className=`zm-chip`,t.href=e.href,t.textContent=e.short,t.title=`${e.name} (${e.sub})`,t.addEventListener(`pointerenter`,()=>Q(e.id)),t.addEventListener(`pointerleave`,()=>Q(null)),t.addEventListener(`click`,t=>{S&&S(e)===!0&&(t.preventDefault(),E.classList.contains(`expanded`)&&$(!1),ot(e.id))}),_e.appendChild(t),A.set(e.id,t)}let j=null;try{j=new v({canvas:D,antialias:!0,alpha:!1,powerPreference:`low-power`})}catch{return O.style.display=`none`,{setActive(){}}}j.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),j.setClearColor(`#060f1a`,1),j.outputColorSpace=n,j.toneMapping=4,j.toneMappingExposure=1.12;let M=new _,N=new e(38,1.8,40,6e4),{raw:xe,half:Se}=se(),P=new s(Se,142,153,o,t);P.minFilter=P.magFilter=y,P.needsUpdate=!0;let F=document.createElement(`canvas`);F.width=256,F.height=1;let I=F.getContext(`2d`),Ce=I.createLinearGradient(0,0,256,0);for(let[e,t]of ce)Ce.addColorStop(e/22,t);I.fillStyle=Ce,I.fillRect(0,0,256,1);let we=new ne(F);we.colorSpace=n;let Te=re(2),L={uData:{value:P},uRamp:{value:we},uOrigin:{value:new h(ae,oe)},uSize:{value:new h(10575,11400)},uN:{value:new h(142,153)},uExag:{value:36},uTime:{value:1.35},uProgress:{value:1},uExit:{value:0},uDMax:{value:22},uFocusCenter:{value:new h(0,0)},uFocusHalf:{value:new h(0,0)},uFocusRot:{value:new h(1,0)},uFocusMode:{value:0}},Ee=new r({uniforms:L,transparent:!0,depthWrite:!0,side:2,vertexShader:`
      attribute float aSink;
      uniform float uExag;
      varying vec3 vW;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,fragmentShader:ie});M.add(new g(Te,Ee));let De=new Map,Oe=new l(85,135,24);Oe.rotateX(-Math.PI/2);let ke=new d(58,16);ke.rotateX(-Math.PI/2);for(let e of x){if(!e.box)continue;let{cx:t,cz:n,len:r,wid:i,theta:o=0}=e.box,s=Math.cos(o),c=Math.sin(o),l=r*.5,u=i*.5,ne=[[-l,-u],[l,-u],[l,u],[-l,u],[-l,-u]].map(([e,r])=>[t+e*s-r*c,n+e*c+r*s]),d=[];for(let[e,t]of ne)d.push(e,26,t);let p=new b().setAttribute(`position`,new f(d,3)),h=new ee({color:`#7dd3fc`,transparent:!0,opacity:.55}),_=new te(p,h);M.add(_);let v=null,y=null;r<1200&&(y=new m({color:`#7dd3fc`,transparent:!0,opacity:.75,side:2,depthWrite:!1}),v=new a,v.add(new g(Oe,y),new g(ke,y)),v.position.set(t,32,n),M.add(v)),De.set(e.id,{zone:e,line:_,lMat:h,marker:v,markerMat:y})}let R=new a;R.visible=!1,R.renderOrder=8,M.add(R);let z=1450,B=.4,Ae=[0,0,0];for(let e=0;e<=12;e++){let t=-.4+2*B*e/12;Ae.push(Math.sin(t)*z,0,Math.cos(t)*z)}let je=[];for(let e=1;e<=12;e++)je.push(0,e,e+1);let V=new b;V.setAttribute(`position`,new f(Ae,3)),V.setIndex(je);let Me=new m({color:`#ffd166`,transparent:!0,opacity:.2,side:2,depthWrite:!1,depthTest:!1});R.add(new g(V,Me));let Ne=[Math.sin(-.4)*z,2,Math.cos(-.4)*z,0,2,0,Math.sin(B)*z,2,Math.cos(B)*z],Pe=new b().setAttribute(`position`,new f(Ne,3)),Fe=new ee({color:`#ffd166`,transparent:!0,opacity:.88,depthTest:!1});R.add(new te(Pe,Fe));let Ie=new d(105,20);Ie.rotateX(-Math.PI/2);let Le=new m({color:`#fffbeb`,transparent:!0,opacity:.96,side:2,depthWrite:!1,depthTest:!1});R.add(new g(Ie,Le));let H=new g(new l(70,118,24).rotateX(-Math.PI/2),new m({color:`#ffd166`,transparent:!0,opacity:.82,side:2,depthWrite:!1,depthTest:!1}));H.visible=!1,H.renderOrder=8,M.add(H);let U=new g(new l(95,148,24).rotateX(-Math.PI/2),new m({color:`#38bdf8`,transparent:!0,opacity:.9,side:2,depthWrite:!1,depthTest:!1}));U.visible=!1,U.renderOrder=9,M.add(U);let Re=1e9,ze=1e9,Be=1e9,Ve=1e9,He=0,Ue=(e,t)=>{let n=performance.now();if(n-He<60||Math.hypot(e.x-Re,e.z-ze)<18&&Math.hypot(t.x-Be,t.z-Ve)<18)return;He=n,Re=e.x,ze=e.z,Be=t.x,Ve=t.z;let r=u.clamp(e.x,-5600,5600),i=u.clamp(e.z,-5900,5900),a=u.clamp(t.x,-5400,5400),o=u.clamp(t.z,-5750,5750),s=t.x-e.x,c=t.z-e.z,l=Math.hypot(s,c);R.position.set(r,54,i),R.rotation.y=Math.atan2(s,c);let ee=u.clamp(l/2400,.55,1.55);R.scale.setScalar(ee),R.visible=!0,H.position.set(a,46,o),H.visible=!0,!E.classList.contains(`collapsed`)&&!K&&requestAnimationFrame(e=>Ye(e))},W=.08,G=.5,We=.08,Ge=.5,K=0,q=!1,Ke=performance.now(),J=new p(-120,-240,-150),qe=new p(-120,-240,-150),Je=()=>{let e=w||C,t=x.find(t=>t.id===e)||x[0];he.textContent=t.short===`Lac entier`?`Carte des zones · Lac entier`:`Zone : ${t.short}`,ge.textContent=`${t.name} · ${t.sub}`;for(let[e,t]of A)t.classList.toggle(`active`,e===C),t.classList.toggle(`hovered`,e===w&&e!==C);if(t.box){let e=t.box;L.uFocusCenter.value.set(e.cx,e.cz),L.uFocusHalf.value.set(e.len*.5,e.wid*.5),L.uFocusRot.value.set(Math.cos(e.theta||0),Math.sin(e.theta||0)),L.uFocusMode.value=w?2:1,qe.set(e.cx*.18-100,-240,e.cz*.18-120)}else L.uFocusMode.value=0,qe.set(-120,-240,-150);for(let[e,t]of De){let n=e===w,r=e===C;t.lMat.color.set(n?`#ffd166`:r?`#38bdf8`:`#7dd3fc`),t.lMat.opacity=n?1:r?.95:.46,t.line.position.y=n?36:r?16:0,t.markerMat&&(t.markerMat.color.set(n?`#ffd166`:r?`#38bdf8`:`#7dd3fc`),t.markerMat.opacity=n?1:r?.95:.68,t.marker.scale.setScalar(n?1.45:r?1.2:1))}X()},Y=()=>{if(E.classList.contains(`collapsed`))return;let e=Math.max(O.clientWidth,160),t=Math.max(O.clientHeight,100);j.setSize(e,t,!1),N.aspect=e/t,N.updateProjectionMatrix()},Ye=e=>{if(E.classList.contains(`collapsed`))return;Y(),L.uTime.value=e/1e3,W+=(We-W)*.12,G+=(Ge-G)*.12,J.lerp(qe,.12);let t=Math.max(1,1.72/Math.max(N.aspect,.5)),n=(E.classList.contains(`expanded`)?13200:14200)*t;N.position.set(J.x+Math.sin(W)*Math.cos(G)*n,J.y+Math.sin(G)*n,J.z+Math.cos(W)*Math.cos(G)*n),N.lookAt(J),j.render(M,N)},Xe=e=>{K=0,Ye(e);let t=E.classList.contains(`expanded`);(q||t||e-Ke<650)&&(K=requestAnimationFrame(Xe))};function X(){Ke=performance.now(),!K&&!E.classList.contains(`collapsed`)&&(K=requestAnimationFrame(Xe))}let Ze=new c,Qe=new h,$e=new i(new p(0,1,0),0),Z=new p,et=(e,t)=>{let n=D.getBoundingClientRect();if(!n.width||!n.height||(Qe.set((e-n.left)/n.width*2-1,-((t-n.top)/n.height)*2+1),Ze.setFromCamera(Qe,N),!Ze.ray.intersectPlane($e,Z)))return null;let r=E.classList.contains(`expanded`)?160:280;for(let e of de){let t=e.box.len<1200?r:0;if(fe(Z.x,Z.z,e.box,t))return e}let i=Math.round((Z.x-ae)/75),a=Math.round((Z.z-oe)/75);return i>=0&&a>=0&&i<142&&a<153&&xe[a*142+i]>0?x[0]:null},tt=!1,nt=0,rt=0,it=0,at=0;D.addEventListener(`pointerdown`,e=>{tt=!0,nt=it=e.clientX,rt=at=e.clientY,X()}),window.addEventListener(`pointerup`,()=>{tt=!1},{passive:!0}),D.addEventListener(`pointermove`,e=>{if(q=!0,X(),tt&&Math.hypot(e.clientX-nt,e.clientY-rt)>5){We=u.clamp(We-(e.clientX-it)*.005,-.65,.85),Ge=u.clamp(Ge+(e.clientY-at)*.004,.26,1.15),it=e.clientX,at=e.clientY;return}let t=et(e.clientX,e.clientY);t&&t.id===`lac`&&me?(U.position.set(Z.x,48,Z.z),U.visible=!0,Q(null),ge.textContent=`Cliquer pour voler vers ce secteur du lac`):(U.visible=!1,Q(t?t.id:null))}),D.addEventListener(`pointerup`,e=>{if(Math.hypot(e.clientX-nt,e.clientY-rt)>6)return;let t=et(e.clientX,e.clientY);t&&(t.id===`lac`&&me?(E.classList.contains(`expanded`)&&$(!1),me({x:Z.x,z:Z.z})):be(t))}),E.addEventListener(`pointerenter`,()=>{q=!0,X()}),E.addEventListener(`pointerleave`,()=>{q=!1,U.visible=!1,Q(null)});function Q(e){w!==e&&(w=e,Je())}function ot(e){C=e,Je()}function $(e){E.classList.remove(`collapsed`),E.classList.toggle(`expanded`,e),T.classList.toggle(`open`,e),ve.textContent=e?`⤡`:`⤢`,k.textContent=`−`,setTimeout(()=>{Y(),X()},20)}let st=()=>{if(E.classList.contains(`expanded`)){$(!1);return}let e=E.classList.toggle(`collapsed`);k.textContent=e?`+`:`−`,e||setTimeout(()=>{Y(),X()},20)};return ve.addEventListener(`click`,e=>{e.stopPropagation(),$(!E.classList.contains(`expanded`))}),k.addEventListener(`click`,e=>{e.stopPropagation(),st()}),ye.addEventListener(`click`,st),T.addEventListener(`click`,()=>$(!1)),window.addEventListener(`keydown`,e=>{e.key===`Escape`&&E.classList.contains(`expanded`)&&$(!1)}),window.addEventListener(`resize`,()=>{Y(),X()}),Je(),requestAnimationFrame(e=>Ye(e)),{setActive:ot,setExpanded:$,setCameraPose:Ue,element:E}}export{pe as mountZoneMapNav};