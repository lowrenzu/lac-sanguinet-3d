import{It as e,P as t,Q as n,Wt as r,X as i,Y as a,Zt as o,h as s,ht as c,j as l,kt as u,l as d,mt as f,pn as p,pt as m,tn as h,u as g,vt as _}from"./three-DgBhqksv.js";function v(e){let n=new t;n.visible=!1,e.add(n);let o=new t;o.position.y=.55;let c=new s(1.05,24);c.rotateX(-Math.PI/2);let d=new f({color:`#ffffff`,transparent:!0,opacity:.96,depthWrite:!1,side:2,forceSinglePass:!0}),p=new m(c,d),h=new r(2.15,2.85,36);h.rotateX(-Math.PI/2);let _=new f({color:`#38bdf8`,transparent:!0,opacity:.9,depthWrite:!1,side:2,forceSinglePass:!0}),v=new m(h,_),y=new t,b=new u(.68,3.1);b.rotateX(-Math.PI/2);let x=new f({color:`#bae6fd`,transparent:!0,opacity:.85,depthWrite:!1,side:2,forceSinglePass:!0}),S=6.8;for(let e=0;e<4;e++){let t=new m(b,x),n=Math.PI/2*e;t.position.set(Math.sin(n)*S,.02,Math.cos(n)*S),t.rotation.y=n,y.add(t)}let C=new r(5.5,6.35,48);C.rotateX(-Math.PI/2);let w=new f({color:`#38bdf8`,transparent:!0,opacity:.65,depthWrite:!1,side:2,forceSinglePass:!0}),T=new f({color:`#7dd3fc`,transparent:!0,opacity:.65,depthWrite:!1,side:2,forceSinglePass:!0}),E=new m(C,w),D=new m(C,T);o.add(p,v,y,E,D);let O=new g().setAttribute(`position`,new l([0,.55,0,0,-10,0],3)),k=new i({color:`#38bdf8`,transparent:!0,opacity:.72}),A=new a(O,k),j=new t,M=new s(1.15,20);M.rotateX(-Math.PI/2);let N=new f({color:`#e0f2fe`,transparent:!0,opacity:.92,depthWrite:!1,side:2,forceSinglePass:!0}),P=new r(3,3.85,32);P.rotateX(-Math.PI/2);let F=new f({color:`#38bdf8`,transparent:!0,opacity:.65,depthWrite:!1,side:2,forceSinglePass:!0});j.add(new m(M,N),new m(P,F)),n.add(o,A,j);let I=0;return{group:n,setPoint:(e,t,r,i,a=0)=>{if(I=r,r<=.05){n.visible=!1;return}n.visible=!0;let o=-r*i;n.position.set(e,a,t);let s=A.geometry.attributes.position;s.setY(1,o),s.needsUpdate=!0,j.position.y=o+.12},update:(e,t)=>{if(!n.visible)return;let r=t.position.distanceTo(n.position),i=Math.min(Math.max(r*.0032,.36),3.4);o.scale.setScalar(i),j.scale.setScalar(i*.92),y.rotation.y=e*.55;let a=1.65,s=e/a%1,c=(e/a+.5)%1,l=1-(1-s)**3,u=1-(1-c)**3;E.scale.setScalar(.52+l*2.15),w.opacity=(1-s)*(1-s)*.72,D.scale.setScalar(.52+u*2.15),T.opacity=(1-c)*(1-c)*.72,F.opacity=.42+.34*(.5+.5*Math.sin(e*3.6)),j.visible=I>.15},hide:()=>{n.visible=!1},dispose:()=>{c.dispose(),d.dispose(),h.dispose(),_.dispose(),b.dispose(),x.dispose(),C.dispose(),w.dispose(),T.dispose(),O.dispose(),k.dispose(),M.dispose(),N.dispose(),P.dispose(),F.dispose()}}}function y(e,r){let o=new t;e.add(o);let s=new i({color:`#ffd166`}),c=new n({color:`#ffd166`,dashSize:8,gapSize:6,transparent:!0,opacity:.75}),u=new i({color:`#5ce1e6`}),d=new h(5.5,16,12),p=new f({color:`#ffd166`}),_=null,v=null,y=null,b=[],x=null,S=null,C=0,w=()=>{y&&=(o.remove(y),y.geometry.dispose(),null)},T=()=>{for(w(),_&&=(o.remove(_),_.geometry.dispose(),null),v&&=(o.remove(v),v.geometry.dispose(),null);b.length;)o.remove(b.pop());x=S=null},E=(e,t,n=0,r=1)=>{let i=new m(d,p);i.position.set(e,n+1.2,t),i.scale.setScalar(r),o.add(i),b.push(i)},D=(e,t,n,i=C)=>{C=i;let c=Math.hypot(t.x-e.x,t.z-e.z),d=[],f=[],p=[],m=0,h=0,y=0;for(let a=0;a<=160;a++){let o=a/160,s=e.x+(t.x-e.x)*o,l=e.z+(t.z-e.z)*o,u=r(s,l);if(u>m&&(m=u),h+=u,a>0&&c>1){let e=c/160,t=Math.abs(u-p[a-1].depth)/e*100;t>y&&(y=t)}p.push({dist:o*c,depth:u,x:s,z:l}),d.push(s,i+.9,l),f.push(s,i-u*n+.45,l)}let x=h/161;_&&(o.remove(_),_.geometry.dispose()),v&&=(o.remove(v),v.geometry.dispose(),null),_=new a(new g().setAttribute(`position`,new l(d,3)),s),v=new a(new g().setAttribute(`position`,new l(f,3)),u),o.add(_,v);let S=Math.min(Math.max(c*.004,.35),1.35);for(let e of b)e.position.y=i+1.2,e.scale.setScalar(S);return{dist:c,maxD:m,avgD:x,maxSlope:y,samples:p}};return{group:o,clear:T,clearPreview:w,previewPoint:(e,t,n=C)=>{if(!x||S||!e)return w(),null;C=n;let i=Math.hypot(e.x-x.x,e.z-x.z);if(i<.5)return w(),null;let s=[x.x,n+.9,x.z,e.x,n+.9,e.z];if(y){let t=y.geometry.attributes.position;t.setXYZ(0,x.x,n+.9,x.z),t.setXYZ(1,e.x,n+.9,e.z),t.needsUpdate=!0,y.geometry.computeBoundingSphere()}else{let e=new g().setAttribute(`position`,new l(s,3));y=new a(e,c),o.add(y)}return y.computeLineDistances(),{dist:i,dEnd:r(e.x,e.z)}},addPoint:(e,t,n=0)=>(C=n,!x||x&&S?(T(),x=e.clone(),E(x.x,x.z,n,.75),{state:`first`,pA:x}):(w(),S=e.clone(),E(S.x,S.z,n,.75),{state:`complete`,profile:D(x,S,t,n)})),refreshExag:(e,t=C)=>{if(C=t,x&&S)return D(x,S,e,t);for(let e of b)e.position.y=t+1.2;return null},dispose:()=>{T(),d.dispose(),p.dispose(),s.dispose(),c.dispose(),u.dispose()}}}function b(e,t,n=2,r=26){let i=e.length,a=Math.cos(t),o=Math.sin(t),s=new Float64Array(i),c=new Float64Array(i),l=new Float64Array(i),u=new Float64Array(i);for(let t=0;t<i;t++){let n=e[t].x*a+e[t].y*o,r=-e[t].x*o+e[t].y*a;s[t]=l[t]=n,c[t]=u[t]=r}s.sort(),c.sort();let d=(e,t)=>{let n=[],r=e[0],i=1,a=e[0];for(let o=1;o<e.length;o++){let s=e[o];s-a>t?(n.push(r/i),r=s,i=1,a=s):(r+=s,i++,a=s)}return n.push(r/i),n},f=d(s,.9),p=d(c,.9),m=f.length-1,h=p.length-1;if(m<1||h<1||m*h>900)return[];let g=new Uint8Array(h*m);for(let e=0;e<h;e++){let t=.5*(p[e]+p[e+1]);for(let n=0;n<m;n++){let r=.5*(f[n]+f[n+1]),a=0;for(let e=0,n=i-1;e<i;n=e++){let i=u[e],o=u[n];i>t!=o>t&&r<(l[n]-l[e])*(t-i)/(o-i)+l[e]&&(a^=1)}g[e*m+n]=a}}let _=[];for(;;){let e=-1,t=-1,i=-1,s=-1,c=-1,l=0,u=0;for(let n=0;n<h;n++)for(let r=0;r<m;r++){if(g[n*m+r]!==1)continue;let a=r;for(;a+1<m&&g[n*m+a+1]===1;)a++;let o=n;outerH:for(;o+1<h;){let e=(o+1)*m;for(let t=r;t<=a;t++)if(g[e+t]!==1)break outerH;o++}let d=f[a+1]-f[r],_=p[o+1]-p[n],v=d<_?d:_,y=d*_,b=y*(v>=3?1:.22);b>c&&(c=b,e=r,t=a,i=n,s=o,l=y,u=v);let x=n;for(;x+1<h&&g[(x+1)*m+r]===1;)x++;let S=r;outerV:for(;S+1<m;){for(let e=n;e<=x;e++)if(g[e*m+S+1]!==1)break outerV;S++}let C=f[S+1]-f[r],w=p[x+1]-p[n],T=C<w?C:w,E=C*w,D=E*(T>=3?1:.22);D>c&&(c=D,e=r,t=S,i=n,s=x,l=E,u=T)}if(e<0)break;for(let n=i;n<=s;n++)for(let r=e;r<=t;r++)g[n*m+r]=2;u>=n&&u<=r&&_.push({c:a,sn:o,u0:f[e],u1:f[t+1],v0:p[i],v1:p[s+1],area:l})}return _}function x(t,{buildingsData:n,getLandInfoAt:r,uniforms:i,groundU:a,groundY:s,tints:u=null}){let f=[],h=[],v=[],y=[],x=[],S=(e,t,n,r,i,a,o,s,c)=>{let l=t[0]-e[0],u=t[1]-e[1],d=t[2]-e[2],p=n[0]-e[0],m=n[1]-e[1],g=n[2]-e[2],_=u*g-d*m,b=d*p-l*g,x=l*m-u*p;if(b<0){let e=t;t=n,n=e,_=-_,b=-b,x=-x}let S=Math.hypot(_,b,x)||1;_/=S,b/=S,x/=S,f.push(e[0],e[1],e[2],t[0],t[1],t[2],n[0],n[1],n[2]);for(let e=0;e<3;e++)h.push(_,b,x),v.push(r,i,a),y.push(o,s,c)},C=(e,t,n,r,i,a,o,s,c,l=-2)=>{let u=e.u1-e.u0,d=e.v1-e.v0,f=e.c,p=e.sn;if(d>u){let t=u;u=d,d=t,f=-e.sn,p=e.c}let m=-p,h=f,g=.5*(e.u0+e.u1),_=.5*(e.v0+e.v1),v=g*e.c-_*e.sn,y=g*e.sn+_*e.c,b=.5*u+i,x=.5*d+i,C=Math.min(n*.5*d,r),w=Math.max(0,.5*u-.5*d),T=(e,t,n)=>[v+f*e+m*t,n,y+p*e+h*t],E=T(-b,-x,t),D=T(b,-x,t),O=T(b,x,t),k=T(-b,x,t),A=T(-w,0,t+C),j=T(w,0,t+C);S(E,D,j,a,o,t,s,c,l),S(E,j,A,a,o,t,s,c,l),S(O,k,A,a,o,t,s,c,l),S(O,A,j,a,o,t,s,c,l),S(D,O,j,a,o,t,s,c,l),S(k,E,A,a,o,t,s,c,l)},w=(e,t,n,r,i,a,o,s,c,l,u,d,p,m,g,_,b=-2)=>{let x=-r,S=n,w=(i,a)=>({x:e+n*i+x*a,y:t+r*i+S*a}),T=[w(-i,-a),w(i,-a),w(i,a),w(-i,a)];(T[1].x-T[0].x)*(T[2].y-T[0].y)-(T[2].x-T[0].x)*(T[1].y-T[0].y)<0&&T.reverse();for(let e=0;e<4;e++){let t=T[e],n=T[(e+1)%4],r=n.x-t.x,i=n.y-t.y,a=Math.hypot(r,i)||1,d=i/a,p=-r/a;f.push(t.x,o,t.y,n.x,s,n.y,n.x,o,n.y,t.x,o,t.y,t.x,s,t.y,n.x,s,n.y);for(let e=0;e<6;e++)h.push(d,0,p),v.push(c,l,s);for(let e of[0,a,a,0,0,a])y.push(e,a,u)}let E=e*n+t*r,D=-e*r+t*n;C({c:n,sn:r,u0:E-i,u1:E+i,v0:D-a,v1:D+a},s,d,p,m,c,l,g,_,b)};for(let e=0;e<n.length;e++){let[t,i,a,s]=n[e],c=t*.1,l=i*.1,d=a*.1,m=s.length>>1;if(m<3)continue;let g=[];for(let e=0;e<m;e++)g.push(new p(c+s[2*e]*.1,l+s[2*e+1]*.1));let _=0;for(let e=0;e<m;e++){let t=g[e],n=g[(e+1)%m];_+=t.x*n.y-n.x*t.y}if(Math.abs(_)<.001)continue;u&&x.push([f.length/3,`${t}_${i}`]),_<0&&g.reverse();let S=Math.abs(_)*.5,{relM:T,edgeBlend:E}=r(c,l),D=t===51295&&i===-4867,O=[],k=0,A=0;{let e=null;for(let t=0;t<m;t++){let n=g[t],r=g[(t+1)%m];if(Math.hypot(r.x-n.x,r.y-n.y)<.4)continue;let i=Math.atan2(r.y-n.y,r.x-n.x),a=Math.cos(i),o=Math.sin(i),s=1/0,c=-1/0,l=1/0,u=-1/0;for(let e=0;e<m;e++){let t=g[e],n=t.x*a+t.y*o,r=-t.x*o+t.y*a;n<s&&(s=n),n>c&&(c=n),r<l&&(l=r),r>u&&(u=r)}let d=(c-s)*(u-l);(!e||d<e.ar)&&(e={ar:d,t:i,c:a,sn:o,u0:s,u1:c,v0:l,v1:u})}if(e){A=e.t;let t=S/e.ar,n=Math.min(e.u1-e.u0,e.v1-e.v0);if(d<=18&&t>=.74&&n<=21&&n>=2.6)O.push({c:e.c,sn:e.sn,u0:e.u0,u1:e.u1,v0:e.v0,v1:e.v1,area:e.ar}),k=1;else if(d<=25){let e=new Float64Array(90),t=[],n=[];for(let r=0;r<m;r++){let i=g[r],a=g[(r+1)%m],o=Math.hypot(a.x-i.x,a.y-i.y);if(o<.8)continue;let s=Math.atan2(a.y-i.y,a.x-i.x)*180/Math.PI%90;s<0&&(s+=90),t.push(o),n.push(s),e[s|0]+=o}if(t.length){let r=0,i=-1;for(let t=0;t<90;t++){let n=0;for(let r=-3;r<=3;r++)n+=e[(t+r+90)%90]*(4-Math.abs(r));n>i&&(i=n,r=t+.5)}let a=0,o=0,s=0,c=0,l=new Float64Array(90);for(let e=0;e<t.length;e++){let i=t[e],u=n[e];c+=i;let d=Math.abs(u-r);if(d>45&&(d=90-d),d<=14){s+=i;let e=u*4*Math.PI/180;o+=i*Math.cos(e),a+=i*Math.sin(e)}else l[u|0]+=i}if(s/c>=.44){A=.25*Math.atan2(a,o);let e=b(g,A,2,26);if(c-s>16&&(c-s)/c>=.15){let r=0,i=-1;for(let e=0;e<90;e++){let t=0;for(let n=-3;n<=3;n++)t+=l[(e+n+90)%90]*(4-Math.abs(n));t>i&&(i=t,r=e+.5)}let a=0,o=0,s=0;for(let e=0;e<t.length;e++){let i=Math.abs(n[e]-r);if(i>45&&(i=90-i),i<=12){s+=t[e];let r=n[e]*4*Math.PI/180;o+=t[e]*Math.cos(r),a+=t[e]*Math.sin(r)}}if(s>=13){let t=b(g,.25*Math.atan2(a,o),3,24);for(let n of t){let t=.5*(n.u0+n.u1),r=.5*(n.v0+n.v1),i=t*n.c-r*n.sn,a=t*n.sn+r*n.c;e.some(e=>{let t=i*e.c+a*e.sn,n=-i*e.sn+a*e.c;return t>=e.u0+.8&&t<=e.u1-.8&&n>=e.v0+.8&&n<=e.v1-.8})||e.push(n)}}}k=e.reduce((e,t)=>e+t.area,0)/S,k>=.7&&(O=e.slice(0,24))}}}}}let j=O.length>0,M=d;j&&!D?M=d<=5.2?Math.max(2.65,d-.55):d<=8.4?Math.max(4.55,d*.86-.3):Math.min(9.1,6.9+(d-8.4)*.44):D&&(M=7.8);let N=e*.6180339887%1*.998+.001,P=D?4:!j&&S>=450?3:M>=6.4||d>=8?2:+(S>=360),F=P+N,I=D?.52:.34,L=D?4.8:3.6,R=P===2?.48:.38;for(let e of O)C(e,M,I,L,R,T,E,c,l,-2);if(!j||m>6&&k<.99){let e=j?M-.04:M,t=o.triangulateShape(g,[]);for(let n=0;n<t.length;n++){let[r,i,a]=t[n],o=g[r],s=g[a],u=g[i];f.push(o.x,e,o.y,s.x,e,s.y,u.x,e,u.y),h.push(0,1,0,0,1,0,0,1,0),v.push(T,E,e,T,E,e,T,E,e),y.push(c,l,-1,c,l,-1,c,l,-1)}}let z=-.6;for(let e=0;e<m;e++){let t=g[e],n=g[(e+1)%m],r=n.x-t.x,i=n.y-t.y,a=Math.hypot(r,i);if(a<.05)continue;let o=i/a,s=-r/a;f.push(t.x,z,t.y,n.x,M,n.y,n.x,z,n.y,t.x,z,t.y,t.x,M,t.y,n.x,M,n.y);for(let e=0;e<6;e++)h.push(o,0,s),v.push(T,E,M);for(let e of[0,a,a,0,0,a])y.push(e,a,F)}if(j&&!D&&d>=10&&S>=650&&O.length>=2){let e=Math.cos(A),n=Math.sin(A),r=Math.min(d-.8,M+2.65);if(t===48666&&i===-1125)w(4840.2,-138.6,e,n,5.6,5.6,M-.2,r,T,E,F,.38,2.4,.58,c,l,-2),w(4868.5,-99.5,e,n,5.8,5.8,M-.2,r-.3,T,E,F,.38,2.4,.55,c,l,-2);else{let e=O[0],t=e.u0+Math.min(5.5,.25*(e.u1-e.u0)),n=.5*(e.v0+e.v1),i=t*e.c-n*e.sn,a=t*e.sn+n*e.c,o=Math.min(5.4,.46*Math.min(e.u1-e.u0,e.v1-e.v0));o>=3.2&&w(i,a,e.c,e.sn,o,o,M-.2,r,T,E,F,.38,2.3,.52,c,l,-2)}}D&&w(5115.6,-486.8,Math.cos(A),Math.sin(A),3.25,3.25,-.4,15.2,T,E,F,2.15,7.2,.32,c,l,-3)}let T=new g;if(T.setAttribute(`position`,new l(f,3)),T.setAttribute(`normal`,new l(h,3)),T.setAttribute(`aGround`,new l(v,3)),T.setAttribute(`aWall`,new l(y,3)),u){let e=f.length/3,t=new Float32Array(e*4),n=new Float32Array(e*4),r=(e,t,n,r)=>{if(!r)return;let i=parseInt(r.slice(1),16),a=(i>>16&255)/255,o=(i>>8&255)/255,s=(i&255)/255;for(let r=t;r<n;r++)e[r*4]=a,e[r*4+1]=o,e[r*4+2]=s,e[r*4+3]=1};for(let i=0;i<x.length;i++){let a=u[x[i][1]];if(!a)continue;let o=x[i][0],s=i+1<x.length?x[i+1][0]:e;r(t,o,s,a[0]),r(n,o,s,a[1])}T.setAttribute(`aFac`,new d(t,4)),T.setAttribute(`aRof`,new d(n,4))}T.computeBoundingSphere();let E=new _({roughness:.84,metalness:.02});E.customProgramCacheKey=()=>u?`ign-tints`:`ign`,E.onBeforeCompile=e=>{e.uniforms.uExag=i.uExag,e.uniforms.uGroundY={value:s},e.uniforms.uOrtho=i.uOrtho,e.uniforms.uOrthoWide=i.uOrthoWide,e.uniforms.uOrthoSanguinet=i.uOrthoSanguinet,e.uniforms.uOrthoSouth=i.uOrthoSouth,e.uniforms.uOrthoNorth=i.uOrthoNorth,e.uniforms.uOrigin=i.uOrigin,e.uniforms.uSize=i.uSize,e.uniforms.uWideOrigin=a.uWideOrigin,e.uniforms.uWideSize=a.uWideSize,e.uniforms.uSangOrigin=i.uSangOrigin,e.uniforms.uSangSize=i.uSangSize,e.uniforms.uSouthOrigin=i.uSouthOrigin,e.uniforms.uSouthSize=i.uSouthSize,e.uniforms.uNorthOrigin=i.uNorthOrigin,e.uniforms.uNorthSize=i.uNorthSize,e.uniforms.uPhotoLand=i.uPhotoLand,e.uniforms.uSunDir=i.uSunDir;for(let t of[`uHasOrtho`,`uHasSang`,`uHasSouth`,`uHasNorth`])e.uniforms[t]=i[t]||{value:1};e.uniforms.uBldgGain=i.uBldgGain||{value:1},u&&(e.vertexShader=`#define USE_TINTS\n${e.vertexShader}`,e.fragmentShader=`#define USE_TINTS\n${e.fragmentShader}`),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aGround;
attribute vec3 aWall;
varying vec3 vWall;
#ifdef USE_TINTS
attribute vec4 aFac;
attribute vec4 aRof;
varying vec4 vFac;
varying vec4 vRof;
#endif
uniform float uExag, uGroundY;
varying vec3 vW;
varying vec3 vObjN;
varying float vLocalY;
varying float vTopDist;
varying float vRoofRelY;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
float landScale = 1.0 + (uExag - 1.0) * 0.04;
float bldgScale = 1.0 + (uExag - 1.0) * 0.012;
float yGround = mix(uGroundY, aGround.x * landScale, aGround.y);
vLocalY = transformed.y;
vTopDist = max(aGround.z - transformed.y, 0.0);
vRoofRelY = max(transformed.y - aGround.z, 0.0);
transformed.y = yGround + transformed.y * bldgScale;
vObjN = objectNormal;
vWall = aWall;
#ifdef USE_TINTS
vFac = aFac; vRof = aRof;
#endif
vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D uOrtho, uOrthoWide, uOrthoSanguinet, uOrthoSouth, uOrthoNorth;
uniform vec2 uOrigin, uSize, uWideOrigin, uWideSize, uSangOrigin, uSangSize, uSouthOrigin, uSouthSize, uNorthOrigin, uNorthSize;
uniform float uPhotoLand;
uniform vec3 uSunDir;
uniform float uHasOrtho, uHasSang, uHasSouth, uHasNorth, uBldgGain;
varying vec3 vW;
varying vec3 vObjN;
varying float vLocalY;
varying float vTopDist;
varying float vRoofRelY;
varying vec3 vWall;
#ifdef USE_TINTS
varying vec4 vFac;
varying vec4 vRof;
#endif
vec3 srgbB(vec3 c) { return pow(c, vec3(2.2)); }
// Photo IGN en un point (même empilement que pour le sol), avec flou réglable — lectures conditionnelles
vec3 photoAtP(vec2 p, float bias) {
  vec2 wg = (p - uWideOrigin) / uWideSize;
  vec3 c = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999), bias).rgb;
  vec2 g = (p - uOrigin) / uSize;
  float inI = step(0.0, g.x) * step(g.x, 1.0) * step(0.0, g.y) * step(g.y, 1.0) * uHasOrtho;
  if (inI > 0.0) c = texture2D(uOrtho, clamp(g, 0.001, 0.999), bias).rgb;
  vec2 sg = (p - uSangOrigin) / uSangSize;
  float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * uHasSang;
  if (inS > 0.0) c = texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999), bias).rgb;
  vec2 sog = (p - uSouthOrigin) / uSouthSize;
  float inSo = step(0.0, sog.x) * step(sog.x, 1.0) * step(0.0, sog.y) * step(sog.y, 1.0) * uHasSouth;
  if (inSo > 0.0) c = texture2D(uOrthoSouth, clamp(sog, 0.001, 0.999), bias).rgb;
  vec2 nog = (p - uNorthOrigin) / uNorthSize;
  float inN = step(0.0, nog.x) * step(nog.x, 1.0) * step(0.0, nog.y) * step(nog.y, 1.0) * uHasNorth;
  if (inN > 0.0) c = texture2D(uOrthoNorth, clamp(nog, 0.001, 0.999), bias).rgb;
  return c;
}
float hashB(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noiseB(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hashB(i), hashB(i + vec2(1.0, 0.0)), u.x),
    mix(hashB(i + vec2(0.0, 1.0)), hashB(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
// Façades régionales de Sanguinet et des Landes :
// - style 0 : maison landaise (crépi clair, volets persiennés rouge basque / vert pin / bleu-gris / bois, porte en chêne)
// - style 1 : école, mairie, équipement public (enduit blanc lumineux ou pierre blonde, volets rouges, consoles sous égout)
// - style 2 : résidence néo-landaise du bourg (Place du Marché, av. des Grands Lacs, Pas du Braou : arcades blanches en
//             rez-de-chaussée, colombages bleu-gris ou bois avec croix de Saint-André, briquolettes orangées et loggias)
// - style 3 : halle commerciale contemporaine (bardage architectural clair, bandeau vitré d'entrée, acrotère)
// - style 4 : église Saint-Sauveur (pierre blonde appareillée, baies romanes en plein cintre, abat-sons du clocher)
vec3 landesFacade(vec3 wall, float u, float L, float y, float h, float bStyle, float seed, vec3 litScale, float goldenGlow, out float outGlass, out vec3 outEmit) {
  outGlass = 0.0;
  outEmit = vec3(0.0);
  if (L < 2.0 || h < 2.1 || y < 0.0) return wall;
  vec3 glassDeep = srgbB(vec3(0.08, 0.13, 0.18));
  vec3 glassSky = srgbB(vec3(0.24, 0.34, 0.44));
  vec3 glass = mix(glassDeep, glassSky, 0.50) * mix(vec3(1.0), litScale, 0.42);
  vec3 darkRecess = srgbB(vec3(0.16, 0.15, 0.14)) * litScale;
  float slatAA = 1.0 - smoothstep(0.18, 0.65, fwidth(y * 12.0));

  // --- Style 4 : Église Saint-Sauveur (pierre blonde, baies en plein cintre, abat-sons en haut de tour) ---
  if (bStyle > 3.5) {
    vec3 stone = srgbB(vec3(0.89, 0.82, 0.68)) * litScale;
    float jointY = step(0.92, fract(y * 2.2));
    float jointX = step(0.94, fract(u * 1.1 + 0.5 * floor(y * 2.2)));
    stone *= 1.0 - 0.06 * max(jointX, jointY);
    if (h > 12.0 && y > 10.6 && y < 14.3 && L < 8.5) {
      // Abat-sons géminés du clocher
      float cuT = u - 0.5 * L;
      float pair = abs(abs(cuT) - 0.85);
      float archY = 13.4 - 0.55 * clamp(1.0 - (pair / 0.52) * (pair / 0.52), 0.0, 1.0);
      float inLouv = step(pair, 0.52) * step(11.1, y) * step(y, archY);
      float slats = 0.72 + 0.28 * step(0.5, fract(y * 7.0));
      stone = mix(stone, srgbB(vec3(0.26, 0.24, 0.22)) * litScale * slats, inLouv);
    } else if (L >= 4.5 && y > 1.6 && y < h - 1.1) {
      float nBay = max(1.0, floor(L / 4.8 + 0.3));
      float pitch = L / nBay;
      float cu = u - (floor(u / pitch) + 0.5) * pitch;
      float hw = 0.48;
      float rTop = min(h - 1.5, 5.4);
      float inRect = step(abs(cu), hw) * step(2.0, y) * step(y, rTop - hw);
      float inArch = step(length(vec2(cu, max(0.0, y - (rTop - hw)))), hw) * step(rTop - hw, y);
      float win = clamp(inRect + inArch, 0.0, 1.0);
      float surround = clamp(step(abs(cu), hw + 0.16) * step(1.88, y) * step(y, rTop + 0.14) - win, 0.0, 1.0);
      stone = mix(stone, srgbB(vec3(0.94, 0.89, 0.78)) * litScale, surround * 0.7);
      stone = mix(stone, srgbB(vec3(0.18, 0.21, 0.26)) * litScale, win);
      outGlass = win * 0.75;
      outEmit = vec3(1.0, 0.64, 0.26) * win * goldenGlow * 0.24;
    }
    return stone;
  }

  // --- Style 3 : Halle commerciale à toit-terrasse (bardage contemporain sobre, sans volets domestiques) ---
  if (bStyle > 2.5) {
    vec3 clad = srgbB(vec3(0.86, 0.85, 0.82)) * litScale;
    float seam = step(0.93, fract(y * 1.1));
    clad *= 1.0 - 0.05 * seam;
    float fascia = step(h - 0.85, y);
    clad = mix(clad, srgbB(vec3(0.36, 0.40, 0.44)) * litScale, fascia * 0.75);
    if (L >= 14.0 && y < 3.4) {
      float band = step(0.25, u / L) * step(u / L, 0.75) * step(0.1, y) * step(y, 3.1);
      float mullion = step(0.92, fract(u * 0.45));
      float paneB = band * (1.0 - mullion);
      vec3 gBand = mix(glassDeep, glassSky, clamp(y / 3.1, 0.0, 1.0)) * mix(vec3(1.0), litScale, 0.42);
      clad = mix(clad, mix(gBand, clad, mullion * 0.65), band * 0.88);
      outGlass = paneB * 0.85;
      outEmit = vec3(1.0, 0.78, 0.48) * paneB * goldenGlow * 0.22;
    }
    return clad;
  }

  // --- Style 2 : Résidence néo-landaise à arcades & colombages (Place du Marché, av. des Grands Lacs, Pas du Braou) ---
  if (bStyle > 1.5) {
    vec3 whiteBase = srgbB(vec3(0.95, 0.94, 0.90)) * litScale;
    float groundH = 3.05;
    if (y < groundH) {
      vec3 c0 = whiteBase;
      // Bandeau mouluré séparant le soubassement à arcades des étages à colombages
      float cornice = step(groundH - 0.18, y);
      float corniceShadow = step(groundH - 0.34, y) * (1.0 - cornice);
      c0 *= 1.0 - 0.14 * corniceShadow;
      c0 = mix(c0, whiteBase * 1.05, cornice);
      if (L >= 6.8) {
        float usable0 = L - 1.2;
        float nArch = max(1.0, floor(usable0 / 3.85 + 0.35));
        float pitch0 = usable0 / nArch;
        float lu0 = u - 0.6;
        if (lu0 > 0.0 && lu0 < usable0) {
          float bi0 = floor(lu0 / pitch0);
          float cu0 = lu0 - (bi0 + 0.5) * pitch0;
          float archW = min(1.32, pitch0 * 0.36);
          float springY = 1.65;
          float inBody = step(abs(cu0), archW) * step(y, springY);
          float dyA = max(0.0, y - springY);
          float inCrown = step(length(vec2(cu0 / archW, dyA / 0.92)), 1.0) * step(springY, y);
          float openA = clamp(inBody + inCrown, 0.0, 1.0);
          float archivolt = clamp(step(length(vec2(cu0 / (archW + 0.16), dyA / 1.08)), 1.0) * step(springY - 0.05, y) - openA, 0.0, 1.0);
          // Galerie ombrée sous arcade + vitrine commerciale au fond
          float vitrine = step(abs(cu0), archW * 0.76) * step(0.15, y) * step(y, 2.22);
          float vLit = step(0.45, hashB(vec2(bi0 * 2.13, seed * 89.7))) * goldenGlow;
          vec3 vitCol = mix(glassDeep, glassSky, clamp((y - 0.15) / 2.07, 0.0, 1.0)) * mix(vec3(1.0), litScale, 0.42);
          vec3 shopWarm = vec3(1.0, 0.68, 0.30);
          vitCol = mix(vitCol, shopWarm * 0.42, vLit * 0.55);
          vec3 galleryCol = mix(darkRecess * 1.08, vitCol, vitrine * 0.80);
          c0 = mix(c0, whiteBase * 1.04, archivolt * 0.6);
          c0 = mix(c0, galleryCol, openA * 0.90);
          outGlass = openA * vitrine * 0.72;
          outEmit = shopWarm * openA * vitrine * vLit * 0.38;
        }
      }
      return c0;
    }

    // Étages courants en colombages landais (bleu-gris ardoise ou chêne) + remplissage crépi crème / briquolettes
    float storey = 2.75;
    float uy = y - groundH;
    float fi = floor(uy / storey);
    float maxFl = max(1.0, floor((h - groundH + 0.45) / storey));
    if (fi >= maxFl) return wall;
    float vy = uy - fi * storey;

    bool blueTimber = fract(seed * 19.31) < 0.68;
    vec3 timber = (blueTimber ? srgbB(vec3(0.36, 0.46, 0.57)) : srgbB(vec3(0.45, 0.31, 0.21))) * litScale;
    vec3 creamFill = srgbB(vec3(0.94, 0.91, 0.85)) * litScale;
    vec3 brickFill = srgbB(vec3(0.80, 0.53, 0.38)) * litScale;

    float usable = max(1.0, L - 0.8);
    float nBay = max(1.0, floor(usable / 3.65 + 0.35));
    float pitch = usable / nBay;
    float lu = clamp(u - 0.4, 0.0, usable);
    float bi = floor(min(lu / pitch, nBay - 0.001));
    float cu = lu - (bi + 0.5) * pitch;

    // Alternance douce entre travées enduit crème et travées briquolettes orangées (typique Place du Marché / Grands Lacs)
    float brickBay = step(0.56, fract(seed * 11.7 + bi * 0.37 + fi * 0.23));
    vec3 panel = mix(creamFill, brickFill, brickBay * 0.78);

    // Loggia en retrait toutes les ~4 travées sur les longues façades
    float isLoggia = (L >= 12.5 && nBay >= 4.0 && mod(bi + floor(seed * 5.0), 4.0) < 0.5) ? 1.0 : 0.0;
    if (isLoggia > 0.5) {
      float inOpen = step(abs(cu), pitch * 0.42) * step(0.12, vy) * step(vy, storey - 0.18);
      float rail = step(vy, 0.98) * step(0.14, vy);
      float bars = step(0.55, fract(cu * 5.5));
      vec3 logCol = mix(darkRecess * 1.05, timber * 0.88, rail * (0.45 + 0.45 * bars));
      float post = step(pitch * 0.42, abs(cu)) + step(vy, 0.12) + step(storey - 0.18, vy);
      return mix(logCol, timber, clamp(post, 0.0, 1.0) * (1.0 - inOpen));
    }

    // Ossature bois : sablières horizontales, poteaux de travée, montants de baie et croix de Saint-André
    float hBeam = step(vy, 0.09) + step(storey - 0.09, vy) + step(abs(vy - 0.86), 0.045);
    float vPost = step(pitch * 0.5 - 0.065, abs(cu)) + step(abs(abs(cu) - 0.62), 0.045);
    // Croix de Saint-André dans les panneaux latéraux ou d'allège
    float sideX = abs(cu) - 0.66;
    float sideW = max(0.35, pitch * 0.5 - 0.72);
    float nxP = sideX / sideW;
    float nyP = (vy - 0.90) / max(0.4, storey - 1.02);
    float stAndrew = step(0.0, nxP) * step(nxP, 1.0) * step(0.0, nyP) * step(nyP, 1.0)
                   * (step(abs(nxP - nyP), 0.085) + step(abs(nxP - (1.0 - nyP)), 0.085));
    float frameMask = clamp(hBeam + vPost + stAndrew * 0.85, 0.0, 1.0);

    vec3 c = mix(panel, timber, frameMask * 0.92);

    // Fenêtre détaillée (croisillons, appui, reflet ciel, lueur chaude crépusculaire) + volets persiennés
    float hw = 0.50;
    float sillY = 0.88, topY = 2.16;
    float inY = step(sillY, vy) * step(vy, topY);
    float inWin = step(abs(cu), hw) * inY;
    float shut = (1.0 - step(abs(cu), hw)) * step(abs(cu), hw + 0.40) * inY;
    float shutShadow = (1.0 - step(abs(cu), hw + 0.40)) * step(abs(cu), hw + 0.47) * inY;
    float louver = mix(1.0, 0.86 + 0.16 * sin(vy * 42.0), slatAA);
    float winV = clamp((vy - sillY) / (topY - sillY), 0.0, 1.0);
    float wFrame = inWin * (1.0 - step(abs(cu), hw - 0.065) * step(sillY + 0.065, vy) * step(vy, topY - 0.065));
    float muntin = inWin * clamp(step(abs(cu), 0.028) + step(abs(winV - 0.56), 0.032), 0.0, 1.0);
    float sillBar = step(abs(cu), hw + 0.08) * step(sillY - 0.08, vy) * step(vy, sillY);
    float sillDrop = step(abs(cu), hw + 0.07) * step(sillY - 0.16, vy) * step(vy, sillY - 0.08);
    float wRnd2 = hashB(vec2(bi * 1.91 + fi * 13.7, seed * 97.3));
    float isLit2 = step(0.54, wRnd2) * goldenGlow;
    vec3 warmCol2 = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.72, 0.34), fract(wRnd2 * 7.13));
    float lampGrad2 = smoothstep(0.0, 0.32, winV) * (1.0 - 0.42 * smoothstep(0.65, 1.0, winV));
    vec3 paneCol2 = mix(glassDeep, glassSky, winV) * mix(vec3(1.0), litScale, 0.42);
    paneCol2 *= mix(0.76, 1.0, smoothstep(0.0, 0.18, 1.0 - winV)); // ombre légère du linteau en haut du vitrage
    paneCol2 = mix(paneCol2, warmCol2 * 0.42, isLit2 * 0.62);
    c *= 1.0 - 0.18 * shutShadow - 0.16 * sillDrop;
    c = mix(c, creamFill * 1.06, sillBar * 0.90);
    c = mix(c, timber * 0.96 * louver, shut * 0.90);
    c = mix(c, paneCol2, inWin);
    c = mix(c, creamFill * 1.04, clamp(wFrame + muntin * 0.88, 0.0, 1.0));
    float glassMask2 = inWin * (1.0 - clamp(wFrame + muntin, 0.0, 1.0));
    outGlass = glassMask2;
    outEmit = warmCol2 * isLit2 * (0.26 + 0.38 * lampGrad2) * glassMask2;
    return c;
  }

  // --- Styles 0 & 1 : Maison landaise individuelle (0) et École / Mairie / Édifice civique (1) ---
  bool isCivic = bStyle > 0.5;
  float storey = isCivic ? 3.05 : 2.85;
  float floors = max(1.0, floor((h + 0.35) / storey));
  float fi = floor(y / storey);
  if (fi >= floors) return wall;
  float vy = y - fi * storey;
  float usable = L - 1.4;
  if (usable < 0.8) return wall;
  float spacing = isCivic ? 3.55 : 4.6;
  float nWin = max(1.0, floor(usable / spacing + 0.25));
  float pitch = usable / nWin;
  float lu = u - 0.7;
  if (lu < 0.0 || lu > usable) return wall;
  float wi = floor(lu / pitch);
  float cu = lu - (wi + 0.5) * pitch;
  bool doorWall = L >= 5.0 && fract(seed * 31.0 + floor(L) * 0.618) < 0.55;
  float isDoor = (doorWall && fi < 0.5 && abs(wi - floor(mod(seed * 7.0, nWin))) < 0.5) ? 1.0 : 0.0;
  float hw = mix(isCivic ? 0.54 : 0.50, 0.50, isDoor);
  float sillY = mix(fi < 0.5 ? 0.92 : 0.84, 0.0, isDoor);
  float topY = mix(sillY + (isCivic ? 1.42 : 1.25), 2.18, isDoor);
  float inY = step(sillY, vy) * step(vy, topY);
  float inWin = step(abs(cu), hw) * inY;
  float shutter = (1.0 - step(abs(cu), hw)) * step(abs(cu), hw + 0.46) * inY * (1.0 - isDoor);
  float shutShadow = (1.0 - step(abs(cu), hw + 0.46)) * step(abs(cu), hw + 0.54) * inY * (1.0 - isDoor);
  float shutBorder = shutter * (1.0 - step(hw + 0.05, abs(cu)) * step(abs(cu), hw + 0.41) * step(sillY + 0.06, vy) * step(vy, topY - 0.06));
  float louver = mix(1.0, 0.84 + 0.18 * sin(vy * 42.0), slatAA * (1.0 - shutBorder));
  float winV = clamp((vy - sillY) / max(topY - sillY, 0.1), 0.0, 1.0);
  float frame = inWin * (1.0 - step(abs(cu), hw - 0.07) * step(sillY + 0.07, vy) * step(vy, topY - 0.07));
  float muntin = inWin * (1.0 - isDoor) * clamp(step(abs(cu), 0.028) + step(abs(winV - 0.55), 0.032) + (isCivic ? step(abs(winV - 0.27), 0.028) : 0.0), 0.0, 1.0);
  float sillBar = (1.0 - isDoor) * step(abs(cu), hw + 0.08) * step(sillY - 0.08, vy) * step(vy, sillY);
  float sillDrop = (1.0 - isDoor) * step(abs(cu), hw + 0.07) * step(sillY - 0.16, vy) * step(vy, sillY - 0.08);
  vec3 door = srgbB(vec3(0.40, 0.27, 0.18)) * litScale * (0.94 + 0.08 * step(0.16, abs(cu)) * step(abs(cu), 0.36) * step(0.20, winV) * step(winV, 0.86));
  float sk = fract(seed * 13.37);
  vec3 shutCol = isCivic
    ? (sk < 0.72 ? srgbB(vec3(0.58, 0.23, 0.19)) : srgbB(vec3(0.36, 0.46, 0.55))) // rouge basque des écoles ou gris-bleu mairie
    : (sk < 0.34 ? srgbB(vec3(0.55, 0.24, 0.20))
     : sk < 0.60 ? srgbB(vec3(0.30, 0.43, 0.32))
     : sk < 0.80 ? srgbB(vec3(0.42, 0.50, 0.58))
     : sk < 0.92 ? srgbB(vec3(0.47, 0.35, 0.24))
                 : srgbB(vec3(0.91, 0.89, 0.85)));
  float wRnd = hashB(vec2(wi * 1.43 + fi * 17.1, seed * 113.7));
  float isLit = step(0.56, wRnd) * goldenGlow * (1.0 - isDoor);
  vec3 warmCol = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.72, 0.34), fract(wRnd * 9.31));
  float lampGrad = smoothstep(0.0, 0.34, winV) * (1.0 - 0.44 * smoothstep(0.66, 1.0, winV)) * (1.0 - 0.30 * abs(cu) / max(hw, 0.1));
  vec3 paneCol = mix(glassDeep, glassSky, winV) * mix(vec3(1.0), litScale, 0.42);
  paneCol *= mix(0.75, 1.0, smoothstep(0.0, 0.18, 1.0 - winV));
  paneCol = mix(paneCol, warmCol * 0.44, isLit * 0.64);
  vec3 c = wall;
  c *= 1.0 - 0.18 * shutShadow - 0.16 * sillDrop;
  c = mix(c, wall * 1.07, sillBar * 0.92);
  c = mix(c, shutCol * litScale * louver * mix(1.0, 0.92, shutBorder), shutter);
  c = mix(c, mix(paneCol, door, isDoor), inWin);
  c = mix(c, wall * 1.06, clamp(frame + muntin * 0.88, 0.0, 1.0));
  float glassMask = inWin * (1.0 - isDoor) * (1.0 - clamp(frame + muntin, 0.0, 1.0));
  outGlass = glassMask;
  outEmit = warmCol * isLit * (0.28 + 0.40 * lampGrad) * glassMask;
  return c;
}`).replace(`#include <map_fragment>`,`
vec3 ignWinEmit = vec3(0.0);
float ignGlassMask = 0.0;
float ignMossMask = 0.0;
vec3 tileRoof = srgbB(vec3(0.60, 0.37, 0.26));
vec3 roofCol = tileRoof;
bool isRoof = vWall.z < -0.5;
if (isRoof) {
  if (vWall.z < -2.5) {
    // Flèche d'ardoise / zinc patiné du clocher de l'église Saint-Sauveur
    vec3 slate = srgbB(vec3(0.30, 0.34, 0.39));
    float courseS = smoothstep(0.0, 0.3, fract(vLocalY * 7.0));
    roofCol = slate * (0.90 + 0.14 * courseS);
  } else if (vWall.z < -1.5) {
    // Pans de tuiles canal landaises réalistes : variation chromatique par bâtiment (terre cuite fraîche, ocre chaud, patinée/moussue)
    vec3 avg = photoAtP(vWall.xy, 4.0);
    float al = dot(avg, vec3(0.3, 0.5, 0.2));
    float bH1 = hashB(vWall.xy * 0.37 + vec2(3.1, 7.7));
    float bH2 = hashB(vWall.xy * 0.61 + vec2(19.4, 5.2));
    float bH3 = hashB(vWall.xy * 0.89 + vec2(11.3, 23.9));
    vec3 freshTerra = srgbB(vec3(0.71, 0.34, 0.20));
    vec3 warmOchre  = srgbB(vec3(0.79, 0.51, 0.31));
    vec3 deepSienna = srgbB(vec3(0.55, 0.30, 0.20));
    vec3 weathered  = srgbB(vec3(0.54, 0.44, 0.34));
    vec3 bPalette = mix(freshTerra, warmOchre, smoothstep(0.18, 0.82, bH1));
    bPalette = mix(bPalette, deepSienna, smoothstep(0.55, 1.0, bH2) * 0.58);
    bPalette = mix(bPalette, weathered, smoothstep(0.62, 1.0, bH3) * 0.45);
    // Moduler avec la luminance et la chaleur de l'orthophoto IGN pour rester fidèle au terrain
    vec3 terraPhoto = mix(srgbB(vec3(0.62, 0.33, 0.20)), srgbB(vec3(0.77, 0.47, 0.30)), clamp((al - 0.08) * 5.2, 0.0, 1.0));
    float warm = clamp((avg.r - avg.b) * 5.5, 0.0, 1.0);
    roofCol = mix(bPalette, mix(weathered, terraPhoto, 0.45 + 0.55 * warm), 0.34);

    // Repère orienté selon la pente réelle du pan (vObjN.xz) : colonnes de tuiles canal (~28 cm) & rangs (~44 cm)
    vec2 sXZ = vObjN.xz;
    float sLen = length(sXZ);
    vec2 slopeDir = sLen > 0.04 ? sXZ / sLen : vec2(1.0, 0.0);
    vec2 ridgeDir = vec2(-slopeDir.y, slopeDir.x);
    float uTile = dot(vW.xz, ridgeDir) * 3.55;
    float vTile = dot(vW.xz, slopeDir) * 2.25;
    float aaCol = 1.0 - smoothstep(0.24, 0.78, fwidth(uTile));
    float aaRow = 1.0 - smoothstep(0.24, 0.78, fwidth(vTile));
    vec2 tileId = floor(vec2(uTile, vTile));
    float tRnd1 = hashB(tileId + vWall.xy * 0.13);
    float tRnd2 = hashB(tileId * 1.73 + vec2(19.3, 7.1));
    // Panachage individuel de tuiles (terre cuite vive, ocre blond, brique sombre, tuiles patinées)
    vec3 tShade = mix(srgbB(vec3(0.53, 0.27, 0.17)), srgbB(vec3(0.81, 0.50, 0.31)), tRnd1);
    tShade = mix(tShade, srgbB(vec3(0.72, 0.54, 0.36)), smoothstep(0.62, 1.0, tRnd2) * 0.48);
    tShade = mix(tShade, srgbB(vec3(0.42, 0.36, 0.27)), smoothstep(0.84, 1.0, fract(tRnd1 + tRnd2)) * (0.25 + 0.35 * bH3));
    roofCol = mix(roofCol, mix(roofCol, tShade, 0.62), max(aaCol, aaRow) * 0.92);

    // Galbe doux de la tuile canal (crête ensoleillée + creux nuancé, sans rayures noires)
    float fu = fract(uTile);
    float fv = fract(vTile);
    float flute = 0.84 + 0.25 * sin(fu * 3.14159265);
    // Ombre fine de recouvrement entre rangs successifs
    float lip = mix(0.74, 1.04, smoothstep(0.0, 0.18, fv)) * mix(1.0, 0.90, smoothstep(0.85, 1.0, fv));
    roofCol *= mix(1.0, flute, aaCol * 0.88) * mix(1.0, lip, aaRow * 0.84);

    // Lichen / mousse organique discrète sur les pans anciens ou exposés au nord et près de l'égout
    float northBias = clamp(-vObjN.z * 0.55 + 0.45, 0.0, 1.0);
    float mossNoise = noiseB(vW.xz * 0.46 + vWall.xy * 0.11) * 0.65 + noiseB(vW.xz * 1.45) * 0.35;
    float eaveBand = 1.0 - smoothstep(0.0, 1.35, vRoofRelY);
    float mossAmt = smoothstep(0.56, 0.84, mossNoise + eaveBand * 0.16) * (0.28 + 0.72 * northBias) * smoothstep(0.32, 0.95, bH3);
    roofCol = mix(roofCol, srgbB(vec3(0.37, 0.39, 0.25)), mossAmt * 0.48);
    ignMossMask = mossAmt;

    // Patine sombre réaliste vers l'égout (vRoofRelY == 0 à l'égout, croît vers le faîtage)
    float eavePatina = eaveBand * 0.20;
    roofCol = mix(roofCol, srgbB(vec3(0.38, 0.30, 0.23)), eavePatina);
  } else {
    // Toit-terrasse architectural propre (gravillon clair / membrane zinc, sans placage flou de voitures ou d'ombres photo)
    vec3 avgT = photoAtP(vWall.xy, 5.0);
    float lumT = clamp(dot(avgT, vec3(0.33, 0.50, 0.17)), 0.18, 0.72);
    vec3 terrace = mix(srgbB(vec3(0.54, 0.53, 0.50)), srgbB(vec3(0.70, 0.68, 0.64)), (lumT - 0.18) / 0.54);
    float grain = 0.95 + 0.10 * hashB(floor(vW.xz * 1.6));
    float seamGrid = 1.0 - 0.05 * step(0.94, max(fract(vW.x * 0.18), fract(vW.z * 0.18))) * (1.0 - smoothstep(0.15, 0.5, fwidth(vW.x * 0.18)));
    roofCol = terrace * grain * seamGrid;
  }
}

#ifdef USE_TINTS
if (isRoof && vRof.w > 0.5 && vWall.z > -2.5) {
  // Toit relevé : nuance subtile (38 %) pour conserver la richesse des tuiles canal terre cuite landaises
  float rl = clamp(dot(roofCol, vec3(0.3, 0.5, 0.2)) / 0.19, 0.78, 1.22);
  roofCol = mix(roofCol, srgbB(vRof.rgb) * rl, 0.38);
}
#endif

vec3 nrm = normalize(vObjN);
float wallSun = clamp(dot(nrm, normalize(uSunDir)), 0.0, 1.0);
// Occlusion ambiante de contact au sol + ombre nette sous avant-toit + angles de façades
float contactAO = mix(0.58, 1.0, smoothstep(-0.05, 0.42, vLocalY));
float plinthAO = mix(0.86, 1.0, smoothstep(0.0, 1.55, vLocalY));
float baseAO = contactAO * plinthAO;
float eaveTight = mix(0.56, 1.0, smoothstep(0.0, 0.22, vTopDist));
float eaveSoft = mix(0.84, 1.0, smoothstep(0.12, 0.68, vTopDist));
float eavesAO = eaveTight * eaveSoft;
float edgeDist = min(vWall.x, max(vWall.y - vWall.x, 0.0));
float cornerAO = vWall.y > 1.8 ? mix(0.91, 1.0, smoothstep(0.0, 0.40, edgeDist)) : 1.0;
float bStyle = vWall.z >= 0.0 ? floor(vWall.z + 0.0001) : 0.0;
float bSeed = vWall.z >= 0.0 ? fract(vWall.z) : 0.5;
float pk = fract(bSeed * 7.31);
vec3 plaster = bStyle > 0.5 && bStyle < 1.5
  ? srgbB(pk < 0.72 ? vec3(0.96, 0.95, 0.92) : vec3(0.92, 0.87, 0.76))
  : srgbB(pk < 0.48 ? vec3(0.96, 0.95, 0.91) : pk < 0.82 ? vec3(0.94, 0.90, 0.83) : vec3(0.91, 0.85, 0.74));
#ifdef USE_TINTS
if (vFac.w > 0.5) plaster = mix(plaster, srgbB(vFac.rgb), 0.88);
#endif
// Micro-grain de crépi à la chaux landais + léger soubassement minéral au contact du sol
vec2 pUv = vec2(vWall.x, vLocalY) + vec2(bSeed * 37.1, bSeed * 19.7);
float pMacro = noiseB(pUv * 0.72) - 0.5;
float pFineAA = 1.0 - smoothstep(0.16, 0.68, max(fwidth(vWall.x * 6.5), fwidth(vLocalY * 6.5)));
float pGrain = (noiseB(pUv * 6.5) - 0.5) * 0.65 + (noiseB(pUv * 15.0) - 0.5) * 0.35;
plaster *= 1.0 + pMacro * 0.075 + pGrain * 0.11 * pFineAA;
float dampPlinth = (1.0 - smoothstep(0.0, 0.65, vLocalY)) * 0.14;
plaster = mix(plaster, plaster * vec3(0.84, 0.82, 0.78), dampPlinth);

vec3 shadeTint = mix(vec3(0.84, 0.88, 0.95), vec3(1.04, 1.02, 0.98), wallSun);
vec3 litScale = shadeTint * baseAO * eavesAO * cornerAO;
vec3 wallCol = plaster * litScale;
if (!isRoof && vWall.z >= 0.0) {
  float aa = 1.0 - smoothstep(0.35, 0.95, max(fwidth(vWall.x), fwidth(vLocalY)));
  if (aa > 0.01) {
    float goldenGlow = 1.0 - smoothstep(0.16, 0.38, uSunDir.y);
    float fGlass = 0.0;
    vec3 fEmit = vec3(0.0);
    vec3 facCol = landesFacade(wallCol, vWall.x, vWall.y, vLocalY, vLocalY + vTopDist, bStyle, bSeed, litScale, goldenGlow, fGlass, fEmit);
    wallCol = mix(wallCol, facCol, aa);
    ignGlassMask = fGlass * aa;
    ignWinEmit = fEmit * aa * uBldgGain;
  }
}

diffuseColor.rgb = (isRoof ? roofCol : wallCol) * uBldgGain;
`).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.14, ignGlassMask);
roughnessFactor = clamp(roughnessFactor + ignMossMask * 0.12, 0.08, 0.98);`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += ignWinEmit;`)};let D=new c({depthPacking:e});D.onBeforeCompile=e=>{e.uniforms.uExag=i.uExag,e.uniforms.uGroundY={value:s},e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aGround;
uniform float uExag, uGroundY;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
float landScale = 1.0 + (uExag - 1.0) * 0.04;
float bldgScale = 1.0 + (uExag - 1.0) * 0.012;
float yGround = mix(uGroundY, aGround.x * landScale, aGround.y);
transformed.y = yGround + transformed.y * bldgScale;`)};let O=new m(T,E);return O.customDepthMaterial=D,O.castShadow=!0,O.receiveShadow=!0,O.frustumCulled=!1,O.matrixAutoUpdate=!1,O.updateMatrix(),t.add(O),{mesh:O,dispose:()=>{T.dispose(),E.dispose(),D.dispose()}}}export{v as n,y as r,x as t};