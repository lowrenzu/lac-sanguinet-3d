import{$ as e,C as t,Dt as n,F as r,Gt as i,Jt as a,Rt as o,S as s,X as c,Y as l,dt as u,et as d,f,j as p,l as m,mn as h,pn as g,pt as _,qt as ee,r as te,tt as ne,u as v}from"./three-DgBhqksv.js";import{a as y,i as b,n as x,o as S,r as re,t as ie}from"./animate-KshayJdS.js";function C(...e){let t=!Array.isArray(e[0]),n=t?0:-1,r=e[0+n],i=e[1+n],a=e[2+n],o=e[3+n],s=b(i,a,o);return t?s(r):s}function w(e,t,n){let r=()=>t.set(n()),i=()=>S.preRender(r,!1,!0),a=e.map(e=>e.on(`change`,i));t.on(`destroy`,()=>{a.forEach(e=>e()),y(r)})}function ae(e){let t=[];x.current=t;let n=e();x.current=void 0;let r=re(n);return w(t,r,e),r}function oe(e,t,n,r){let i=C(t,n,r);return ae(()=>i(e.get()))}var T=-5300,E=-5700,se=[[0,`#ede0b2`],[.7,`#b5e3cc`],[1.6,`#58c7cb`],[3,`#229ac2`],[5.5,`#126da8`],[9,`#0a4886`],[14,`#062b5f`],[22,`#03122c`]],D=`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`,O=!1;function ce(){if(O)return;O=!0;let e=document.createElement(`style`);e.id=`wire-load-css`,e.textContent=`
    html body #load {
      background: #060f1a !important;
      overflow: hidden;
      justify-content: space-between;
      align-items: center;
      padding: clamp(20px, 4vh, 44px) 16px max(22px, env(safe-area-inset-bottom));
    }
    html body #load::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background:
        radial-gradient(ellipse 68% 54% at 50% 48%, rgba(56, 189, 248, 0.045) 0%, transparent 72%),
        radial-gradient(circle at 50% 50%, transparent 52%, rgba(3, 8, 15, 0.62) 100%);
    }
    html body #load .load-wire-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 0;
      cursor: grab;
      touch-action: none;
    }
    html body #load .load-wire-canvas:active {
      cursor: grabbing;
    }
    html body #load .load-stage-head {
      position: fixed;
      left: 50%;
      top: 12.5%;
      transform: translate(-50%, -50%);
      z-index: 2;
      width: min(92vw, 680px);
      text-align: center;
      pointer-events: none;
    }
    html body #load .lsh-kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(10, 17, 27, 0.56);
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-size: 11px;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: rgba(186, 230, 253, 0.86);
      margin-bottom: 10px;
    }
    html body #load .lsh-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 10px rgba(56, 189, 248, 0.85);
    }
    html body #load .lsh-title {
      font-size: clamp(23px, 3.3vw, 38px);
      letter-spacing: -0.015em;
      color: #f0f6fc;
      text-shadow: 0 4px 28px rgba(0, 0, 0, 0.65);
    }
    html body #load .lsh-sub {
      margin-top: 6px;
      font-size: 12.5px;
      letter-spacing: 0.04em;
      color: rgba(203, 219, 236, 0.78);
    }
    html body #load #load-box,
    html body #load .load-hud {
      position: relative;
      z-index: 2;
      margin-top: auto;
      width: min(468px, calc(100vw - 28px));
      padding: 15px 18px 15px;
      border-radius: 16px;
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.82));
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid transparent;
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.09),
        0 24px 64px rgba(0, 0, 0, 0.52),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body #load.exiting #load-box,
    html body #load.exiting .load-hud {
      opacity: 0;
      transform: translateY(14px) scale(0.985);
    }
    html body #load .load-hud {
      width: min(360px, calc(100vw - 28px));
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      text-align: center;
    }
    html body #load .load-hud #load-bar {
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.10);
      overflow: hidden;
    }
    html body #load .load-hud #load-bar > span {
      background: linear-gradient(90deg, #38bdf8 0%, #58c7cb 60%, #fde68a 100%);
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.55);
    }
    html body #load .load-hud .spinner {
      display: none;
    }
  `,document.head.appendChild(e)}function le(e,t,n,r=2){let i=new Float32Array(e),a=new Float32Array(t*n);for(let e=0;e<r;e++){for(let e=0;e<n;e++){let n=e*t;for(let e=0;e<t;e++){let r=i[n+Math.max(0,e-1)],o=i[n+e],s=i[n+Math.min(t-1,e+1)];a[n+e]=(r+2*o+s)*.25}}for(let e=0;e<n;e++){let r=Math.max(0,e-1)*t,o=e*t,s=Math.min(n-1,e+1)*t;for(let e=0;e<t;e++)i[o+e]=(a[r+e]+2*a[o+e]+a[s+e])*.25}}return i}var k=null;function ue(){if(k)return k;let e=atob(D),n=new Uint8Array(21726),r=0;for(let t=0;t<e.length&&r<n.length;t++){let i=e.charCodeAt(t);if(i===0){let n=e.charCodeAt(++t);r+=n}else n[r++]=i}let i=new Float32Array(21726),a=new Float32Array(21726),o=0,s=-1900,c=-300,l=1e6,u=new Float32Array(21726).fill(l),d=new Float32Array(21726).fill(l);for(let e=0;e<n.length;e++){let t=n[e];if(t>=40){let n=(t-40)*.1;i[e]=n,d[e]=0,n>o&&(o=n,s=T+e%142*75,c=E+(e/142|0)*75)}else u[e]=0}let f=e=>{let t=106.065;for(let n=0;n<153;n++)for(let r=0;r<142;r++){let i=n*142+r,a=e[i];r>0&&(a=Math.min(a,e[i-1]+75)),n>0&&(a=Math.min(a,e[i-142]+75),r>0&&(a=Math.min(a,e[i-142-1]+t)),r<141&&(a=Math.min(a,e[i-142+1]+t))),e[i]=a}for(let n=152;n>=0;n--)for(let r=141;r>=0;r--){let i=n*142+r,a=e[i];r<141&&(a=Math.min(a,e[i+1]+75)),n<152&&(a=Math.min(a,e[i+142]+75),r<141&&(a=Math.min(a,e[i+142+1]+t)),r>0&&(a=Math.min(a,e[i+142-1]+t))),e[i]=a}};f(u),f(d);for(let e=0;e<n.length;e++){let t=n[e];a[e]=t>=40?u[e]-31.5:t>0?(t/39-1)*58:-(d[e]-31.5)}let p=le(a,142,153,3),m=new Float32Array(i),h=le(i,142,153,1);for(let e=0;e<m.length;e++)i[e]>0&&(m[e]=i[e]*.72+h[e]*.28);let g=new Uint16Array(43452);for(let e=0;e<n.length;e++)g[2*e]=t.toHalfFloat(m[e]),g[2*e+1]=t.toHalfFloat(p[e]);return k={raw:n,dep:m,sdf:p,half:g,maxX:s,maxZ:c,maxDep:o},k}function A(e,t,n,r,i){let a=Math.min(Math.max(r|0,0),t-1),o=Math.min(Math.max(i|0,0),n-1),s=u.clamp(r-a,0,1),c=u.clamp(i-o,0,1),l=(e,t,n,r,i)=>{let a=i*i,o=a*i;return .5*(2*t+(-e+n)*i+(2*e-5*t+4*n-r)*a+(-e+3*t-3*n+r)*o)},d=[0,0,0,0];for(let r=-1;r<=2;r++){let i=Math.min(Math.max(o+r,0),n-1)*t,c=e[i+Math.max(a-1,0)],u=e[i+a],f=e[i+Math.min(a+1,t-1)],p=e[i+Math.min(a+2,t-1)];d[r+1]=l(c,u,f,p,s)}return l(d[0],d[1],d[2],d[3],c)}var j=[4991,-709,4923,-774,4996,-736,5043,-803,4976,-841,4990,-920,4992,-996,4927,-1035,4875,-1114,4861,-1207,4897,-1275,4865,-1354,4839,-1457,4793,-1523,4714,-1505,4655,-1561,4578,-1550,4500,-1558,4414,-1551,4315,-1556,4236,-1533,4155,-1542,4089,-1599,4012,-1623,3933,-1675,3852,-1697,3763,-1744,3693,-1771,3625,-1807,3569,-1756,3495,-1771,3523,-1841,3450,-1868,3365,-1938,3232,-1978,3153,-1984,3071,-2e3,2987,-2024,2907,-2063,2839,-2136,2780,-2192,2713,-2234,2659,-2165,2613,-2236,2541,-2201,2610,-2388,2451,-2434,2305,-2519,2247,-2577,2153,-2644,2083,-2715,2020,-2653,1987,-2577,1972,-2480,1967,-2579,1994,-2671,2028,-2743,1921,-2743,1745,-2842,1612,-2816,1543,-2899,1441,-3118,1250,-3389,1013,-3547,833,-3659,671,-3735,567,-3816,400,-3943,318,-3967,181,-3935,114,-3874,36,-3801,-12,-3899,-50,-3985,-133,-4018,-218,-4087,-317,-4099,-395,-4120,-470,-4195,-483,-4271,-485,-4376,-559,-4435,-599,-4499,-659,-4573,-741,-4619,-844,-4669,-916,-4734,-974,-4784,-1045,-4837,-1100,-4899,-1185,-4947,-1251,-5003,-1349,-5070,-1429,-5137,-1481,-5199,-1576,-5255,-1487,-5232,-1544,-5303,-1622,-5278,-1694,-5312,-1755,-5266,-1715,-5334,-1675,-5404,-1749,-5482,-1799,-5320,-1874,-5313,-1959,-5278,-1917,-5212,-1985,-5248,-2052,-5197,-2124,-5129,-2199,-5122,-2269,-5079,-2347,-5066,-2430,-5072,-2559,-5064,-2658,-5039,-2734,-4990,-2773,-4920,-2847,-4942,-2941,-4916,-3e3,-4804,-2881,-4762,-2854,-4919,-2798,-4865,-2702,-4804,-2797,-4775,-2846,-4712,-2890,-4645,-2890,-4567,-2944,-4509,-3008,-4441,-3087,-4401,-3159,-4359,-3264,-4278,-3288,-4196,-3369,-4132,-3486,-4078,-3608,-4047,-3742,-4033,-3859,-3966,-3913,-3896,-3973,-3825,-4022,-3730,-4059,-3650,-4098,-3582,-4175,-3519,-4247,-3492,-4317,-3445,-4401,-3386,-4480,-3307,-4527,-3219,-4602,-3135,-4529,-3077,-4415,-3142,-4349,-3181,-4299,-3253,-4297,-3167,-4300,-3068,-4357,-3015,-4373,-2940,-4460,-2904,-4534,-2841,-4626,-2751,-4675,-2684,-4724,-2529,-4743,-2427,-4771,-2320,-4866,-2207,-4944,-2071,-4954,-1846,-4935,-1644,-4950,-1476,-5015,-1282,-5030,-1162,-5003,-969,-4969,-761,-4956,-579,-4940,-463,-4861,-258,-4778,-73,-4734,47,-4628,305,-4619,436,-4645,533,-4638,644,-4624,737,-4664,810,-4656,886,-4649,982,-4644,1097,-4619,1222,-4683,1288,-4710,1389,-4706,1464,-4690,1554,-4676,1631,-4659,1723,-4593,1781,-4645,1839,-4680,1908,-4623,1967,-4690,1933,-4735,1859,-4714,1937,-4742,2021,-4744,2121,-4786,2188,-4794,2276,-4848,2333,-4859,2424,-4935,2433,-4858,2486,-4831,2583,-4778,2640,-4977,2529,-4900,2473,-4993,2419,-5034,2483,-4993,2560,-4982,2647,-4919,2688,-4896,2772,-4948,2827,-4918,2923,-4846,3040,-4814,3111,-4771,3193,-4741,3263,-4697,3348,-4673,3424,-4651,3496,-4642,3606,-4585,3696,-4539,3781,-4466,3868,-4397,3916,-4351,4e3,-4284,4067,-4226,4164,-4057,4349,-3979,4392,-3938,4474,-3859,4537,-3795,4587,-3687,4634,-3749,4692,-3772,4617,-3846,4572,-3923,4548,-3891,4643,-3967,4592,-4060,4536,-4144,4498,-4238,4472,-4332,4500,-4375,4576,-4300,4639,-4215,4709,-4142,4733,-4078,4812,-4015,4858,-3957,4945,-3891,4996,-3846,5057,-3771,5085,-3740,5154,-3699,5233,-3619,5288,-3516,5329,-3419,5353,-3301,5373,-3199,5372,-3108,5362,-3048,5315,-3029,5237,-3037,5158,-2987,5273,-2954,5368,-2788,5425,-2674,5399,-2578,5338,-2524,5172,-2531,5333,-2627,5364,-2722,5429,-2622,5408,-2551,5358,-2429,5393,-2352,5406,-2386,5333,-2464,5352,-2392,5318,-2316,5364,-2269,5441,-2339,5291,-2232,5416,-2310,5268,-2204,5385,-2280,5245,-2174,5363,-2258,5216,-2352,5266,-2444,5285,-2317,5195,-2222,5125,-2173,5041,-2119,4947,-2122,4850,-1964,4820,-1886,4814,-1805,4786,-1935,4787,-1908,4709,-1813,4612,-1665,4619,-1779,4556,-1839,4409,-1657,4279,-1615,4175,-1563,4089,-1400,4017,-1369,3895,-1301,3814,-1241,3724,-1134,3759,-1213,3727,-1115,3535,-1078,3295,-952,3289,-876,3222,-849,3110,-732,3065,-515,2905,-452,2989,-114,2564,-47,2420,32,2398,43,2315,73,2246,122,2176,118,2096,194,2159,297,2194,226,2161,309,2100,344,2014,415,1982,349,1939,279,1896,363,1881,340,1797,397,1745,465,1701,542,1665,623,1598,730,1486,735,1360,813,1323,878,1260,924,1199,1006,1205,1133,1199,1096,1120,1155,1070,1231,1052,1240,977,1256,900,1333,954,1344,845,1420,872,1397,786,1453,734,1459,657,1533,609,1512,536,1575,493,1641,444,1718,424,1790,382,1859,334,1907,266,1976,233,2009,164,2091,97,2193,-4,2200,-89,2273,-110,2269,-192,2350,-182,2455,-181,2534,-209,2615,-219,2697,-217,2772,-233,2713,-175,2737,-45,2823,-49,2907,-3,2985,-19,3017,-87,3005,-171,3054,-232,3093,-304,3154,-351,3255,-358,3327,-329,3394,-394,3402,-473,3478,-451,3533,-385,3629,-402,3707,-461,3764,-405,3852,-450,3886,-523,3969,-465,4048,-514,4022,-674,4089,-579,4194,-608,4282,-678,4383,-715,4456,-736,4411,-799,4482,-759,4558,-736,4628,-765,4697,-727,4791,-688,4866,-735,4936,-696];function M(t=3){let n=[];for(let e=0;e<j.length;e+=2)n.push(new h(j[e],t,j[e+1]));let r=new v().setFromPoints(n),i=new c({color:`#7dd3fc`,transparent:!0,opacity:.88,depthWrite:!1});return{line:new e(r,i),geo:r,mat:i}}function N(e=2){let{dep:t,sdf:n}=ue(),r=141*e+1,i=152*e+1,a=75/e,o=new Float32Array(r*i*3),s=new Float32Array(r*i),c=new Uint8Array(r*i);for(let l=0;l<i;l++){let i=l/e,u=E+l*a;for(let d=0;d<r;d++){let f=d/e,p=T+d*a,m=l*r+d,h=A(n,142,153,f,i),g=Math.max(A(t,142,153,f,i),0);o[m*3]=p,o[m*3+1]=0,o[m*3+2]=u;let _=Math.min(Math.max((h+6)/48,0),1),ee=_*_*(3-2*_);s[m]=Math.max(g,.22)*ee,h>-65&&(c[m]=1)}}let l=[];for(let e=0;e<i-1;e++)for(let t=0;t<r-1;t++){let n=e*r+t,i=n+1,a=n+r,o=a+1;c[n]|c[i]|c[a]|c[o]&&l.push(n,a,i,i,a,o)}let u=new v;return u.setAttribute(`position`,new m(o,3)),u.setAttribute(`aSink`,new m(s,1)),u.setIndex(l),u}var de=`
  varying vec3 vW;
  uniform sampler2D uData, uRamp;
  uniform vec2 uOrigin, uSize, uN;
  uniform float uExag, uTime, uProgress, uExit, uDMax;
  uniform vec2 uFocusCenter, uFocusHalf, uFocusRot;
  uniform float uFocusMode;

  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  vec2 sampleCubicRG(vec2 wxz) {
    vec2 g = clamp((wxz - uOrigin) / uSize, 0.0, 1.0);
    vec2 tc = g * (uN - 1.0);
    vec2 p = floor(tc);
    vec2 f = tc - p;
    vec2 f2 = f * f, f3 = f2 * f, omf = 1.0 - f;
    vec2 w0 = (omf * omf * omf) / 6.0;
    vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
    vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
    vec2 w3 = f3 / 6.0;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 t0 = (p - 0.5 + w1 / g0) / uN;
    vec2 t1 = (p + 1.5 + w3 / g1) / uN;
    vec2 r00 = texture2D(uData, vec2(t0.x, t0.y)).rg;
    vec2 r10 = texture2D(uData, vec2(t1.x, t0.y)).rg;
    vec2 r01 = texture2D(uData, vec2(t0.x, t1.y)).rg;
    vec2 r11 = texture2D(uData, vec2(t1.x, t1.y)).rg;
    return (r00 * g0.x + r10 * g1.x) * g0.y + (r01 * g0.x + r11 * g1.x) * g1.y;
  }

  float wireGrid(vec2 p, float stepM, float halfPx) {
    vec2 coord = p / stepM;
    vec2 fw = max(fwidth(coord), vec2(1e-5));
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
    float d = min(grid.x, grid.y);
    float lodFade = 1.0 - smoothstep(0.28, 0.72, max(fw.x, fw.y));
    return (1.0 - smoothstep(max(halfPx - 0.50, 0.0), halfPx + 0.55, d)) * lodFade;
  }

  float isoline(float v, float period, float halfWidthPx) {
    float w = max(fwidth(v) / period, 1e-6);
    float distPx = abs(fract(v / period + 0.5) - 0.5) / w;
    return 1.0 - smoothstep(max(halfWidthPx - 0.52, 0.0), halfWidthPx + 0.55, distPx);
  }

  void main() {
    vec2 ds = sampleCubicRG(vW.xz);
    float dep = max(ds.r, 0.0);
    float sd = ds.g;

    float edgeAlpha = smoothstep(-4.0, 38.0, sd) * smoothstep(0.02, 0.70, dep);
    if (edgeAlpha < 0.01) discard;

    // Normales multi-échelles (fines 55 m pour le chenal de la Gourgue + larges 220 m pour le grand tombant ouest)
    float stF = 55.0, stB = 220.0;
    float dRf = max(sampleCubicRG(vW.xz + vec2(stF, 0.0)).r, 0.0);
    float dLf = max(sampleCubicRG(vW.xz - vec2(stF, 0.0)).r, 0.0);
    float dDf = max(sampleCubicRG(vW.xz + vec2(0.0, stF)).r, 0.0);
    float dUf = max(sampleCubicRG(vW.xz - vec2(0.0, stF)).r, 0.0);
    float dRb = max(sampleCubicRG(vW.xz + vec2(stB, 0.0)).r, 0.0);
    float dLb = max(sampleCubicRG(vW.xz - vec2(stB, 0.0)).r, 0.0);
    float dDb = max(sampleCubicRG(vW.xz + vec2(0.0, stB)).r, 0.0);
    float dUb = max(sampleCubicRG(vW.xz - vec2(0.0, stB)).r, 0.0);

    float shEx = max(uExag * 2.15, 30.0);
    float ddx = ((dRf - dLf) * shEx / (2.0 * stF)) * 0.65 + ((dRb - dLb) * shEx * 1.65 / (2.0 * stB)) * 0.65;
    float ddz = ((dDf - dUf) * shEx / (2.0 * stF)) * 0.65 + ((dDb - dUb) * shEx * 1.65 / (2.0 * stB)) * 0.65;
    vec3 bedN = normalize(vec3(ddx, 1.0, ddz));

    float lapFine = (dRf + dLf + dDf + dUf - 4.0 * dep) * 1.45;
    float lapBroad = (dRb + dLb + dDb + dUb - 4.0 * dep) * 0.55;
    float lapCurv = clamp(lapFine + lapBroad, -1.0, 1.0);

    float sunAz = -2.25 + sin(uTime * 0.30) * 0.16;
    vec3 sunDir = normalize(vec3(cos(sunAz) * 0.80, 0.58, sin(sunAz) * 0.80));
    vec3 cartoDir = normalize(vec3(-0.62, 0.56, -0.55));
    float hill = mix(clamp(dot(bedN, sunDir), 0.15, 1.08), clamp(dot(bedN, cartoDir), 0.12, 1.08), 0.48);
    float slope = clamp(1.0 - bedN.y, 0.0, 1.0);
    float slopeShade = 1.0 - 0.40 * pow(slope, 0.65);
    float ridgeLift = 1.0 + max(lapCurv, 0.0) * 0.22 - max(-lapCurv, 0.0) * 0.28;
    float basinAO = mix(1.0, 0.72, smoothstep(1.5, 19.0, dep));

    // Teinte bathymétrique bleu/cyan dérivée de DEPTH_STOPS (même palette que le filaire 3D de test)
    vec3 wireRamp = texture2D(uRamp, vec2(clamp(dep / uDMax, 0.0, 1.0), 0.5)).rgb;
    vec3 cyanTint = srgb(vec3(0.22, 0.74, 0.97));
    vec3 wc = mix(wireRamp, cyanTint, 0.24) * (0.28 + 0.56 * hill) * slopeShade * ridgeLift * basinAO;

    // Isobathes fines gravées (0,5 m / 1 m / 5 m)
    float fwDep = fwidth(dep);
    float iso1 = 0.0, iso5 = 0.0;
    if (dep > 0.20) {
      float fadeMin = smoothstep(0.25, 0.65, dep) * (1.0 - smoothstep(0.45, 1.50, fwDep));
      float fadeMaj = smoothstep(0.25, 0.65, dep) * (1.0 - smoothstep(1.40, 3.20, fwDep));
      float fadeSub = smoothstep(0.20, 0.45, dep) * (1.0 - smoothstep(2.8, 4.2, dep)) * (1.0 - smoothstep(0.25, 0.90, fwDep));
      iso1 = fadeMin * isoline(dep, 1.0, 0.46);
      iso5 = fadeMaj * isoline(dep, 5.0, 0.64);
      wc = mix(wc, cyanTint * 0.75, fadeSub * isoline(dep, 0.5, 0.36) * 0.16);
      wc = mix(wc, mix(wireRamp, cyanTint, 0.45), iso1 * 0.34);
      wc = mix(wc, mix(cyanTint, vec3(0.82, 0.95, 1.0), 0.35), iso5 * 0.52);
    }

    // Grille métrique logarithmique teintée par DEPTH_STOPS
    float mpp = max(length(fwidth(vW.xz)), 1e-3);
    float wLog = log(mpp * 9.0) / log(10.0);
    float wLvl = floor(wLog), wFade = wLog - wLvl;
    float wStep = pow(10.0, wLvl);
    float wFine = wireGrid(vW.xz, wStep, 0.14) * (1.0 - smoothstep(0.10, 1.0, wFade));
    float wMajor = wireGrid(vW.xz, wStep * 10.0, 0.30);
    float wireAmt = clamp(max(wFine * 0.32, wMajor * 0.58), 0.0, 1.0);

    vec3 wireCol = mix(mix(wireRamp, cyanTint, 0.35), vec3(0.86, 0.96, 1.0), mix(0.10, 0.28, wMajor));

    // Onde d'éveil hydrologique pendant le chargement : part de la vallée de la Gourgue et de la fosse de 21 m
    float n1 = vnoise(vW.xz / 1400.0);
    float hDist = length(vW.xz - vec2(3950.0, -880.0)) * 0.72 + (22.0 - dep) * 95.0 + (n1 - 0.5) * 420.0;
    float progFront = mix(600.0, 11800.0, clamp(uProgress, 0.0, 1.0));
    float filled = clamp(max(1.0 - smoothstep(progFront - 1100.0, progFront + 950.0, hDist), smoothstep(0.96, 1.0, uProgress)), 0.0, 1.0);
    float scanCrest = exp(-abs(hDist - progFront) / 520.0) * (1.0 - smoothstep(0.97, 1.0, uProgress));

    vec3 col = mix(wc * 0.72, wireCol, wireAmt * (0.64 + 0.30 * filled));
    col *= 0.48 + 0.52 * filled;
    col += mix(cyanTint, vec3(0.85, 0.96, 1.0), 0.40) * scanCrest * (0.10 + 0.58 * max(wireAmt, max(iso1 * 0.5, iso5 * 0.85)));

    // Amorçage lumineux de la source de remplissage (Gourgue / fosse) juste avant la dissolution vers le vrai lac
    if (uExit > 0.001) {
      float preSeed = exp(-max(hDist - 1650.0, 0.0) / 1350.0) * uExit;
      col += vec3(1.0, 0.85, 0.48) * preSeed * (0.06 + 0.62 * max(wireAmt, iso5));
    }

    // Mise en lumière d'une zone sélectionnée / survolée (carte 3D des zones en haut à droite)
    if (uFocusMode > 0.5) {
      vec2 d = vW.xz - uFocusCenter;
      vec2 uvLoc = vec2(d.x * uFocusRot.x + d.y * uFocusRot.y, -d.x * uFocusRot.y + d.y * uFocusRot.x);
      vec2 edge = uFocusHalf - abs(uvLoc);
      float inBox = smoothstep(-90.0, 80.0, min(edge.x, edge.y));
      vec3 zCol = uFocusMode > 1.5 ? vec3(1.0, 0.82, 0.36) : vec3(0.32, 0.78, 0.98);
      col = mix(col * 0.74, col * 1.24 + zCol * (0.14 + 0.38 * wireAmt), inBox);
    }

    float rimGlow = (1.0 - smoothstep(0.04, 0.46, edgeAlpha)) * 0.16;
    col += wireRamp * rimGlow;
    if (!gl_FrontFacing) col = col * 1.30 + vec3(0.015, 0.04, 0.08);

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    float alpha = clamp(edgeAlpha * (0.44 + 0.48 * filled + 0.42 * wireAmt), 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;function P({focusBox:e=null}={}){let t=document.getElementById(`load`),m={setProgress(){},accelerateExit(){},freeze(){},dispose(){}};if(!t)return m;if(ce(),!t.querySelector(`.load-stage-head`)){let n=document.createElement(`div`);n.className=`load-stage-head`,n.setAttribute(`aria-hidden`,`true`),n.innerHTML=`
      <div class="lsh-kicker"><span class="lsh-dot"></span>Modèle bathymétrique 3D</div>
      <div class="lsh-title">Lac de Cazaux-Sanguinet</div>
      <div class="lsh-sub">${e?`Relevés bathymétriques & LiDAR HD en 3D`:`Vallée engloutie de la Gourgue · Bathymétrie & archéologie en 3D`}</div>
    `,t.insertBefore(n,t.firstChild)}if(!t.querySelector(`#load-box`)&&!t.querySelector(`.load-hud`)){let e=document.createElement(`div`);e.className=`load-hud`;let n=[...t.childNodes].filter(e=>!(e.nodeType===1&&e.classList.contains(`load-stage-head`)));for(let t of n)e.appendChild(t);t.appendChild(e)}let y=document.createElement(`canvas`);y.className=`load-wire-canvas`,y.setAttribute(`aria-hidden`,`true`),t.insertBefore(y,t.firstChild);let b=new URLSearchParams(location.search).get(`reduced`)===`1`||matchMedia(`(prefers-reduced-motion: reduce)`).matches,x=[];if(!b){let e=[],n=t.querySelector(`.lsh-kicker`),r=t.querySelector(`.lsh-title`),i=t.querySelector(`.lsh-sub`),a=t.querySelector(`#load-box, .load-hud`);n&&e.push([n,{opacity:[0,1],y:[-12,0]},{duration:.42,ease:[.22,1,.36,1]}]),r&&e.push([r,{opacity:[0,1],y:[-16,0]},{duration:.52,at:`-0.24`,ease:[.22,1,.36,1]}]),i&&e.push([i,{opacity:[0,1],y:[-10,0]},{duration:.42,at:`-0.28`,ease:[.22,1,.36,1]}]),a&&e.push([a,{opacity:[0,1],y:[24,0],scale:[.96,1]},{duration:.48,at:`-0.22`,ease:[.22,1,.36,1]}]),e.length&&x.push(ie(e))}let S;try{S=new te({canvas:y,antialias:!0,alpha:!1,powerPreference:`high-performance`})}catch{return y.remove(),m}S.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),S.setClearColor(`#060f1a`,1),S.outputColorSpace=i,S.toneMapping=4,S.toneMappingExposure=1.05;let C=new ee,w=new n(40,1,20,6e4),{half:ae,maxX:D,maxZ:O,maxDep:le}=ue(),k=new s(ae,142,153,o,r);k.minFilter=k.magFilter=ne,k.needsUpdate=!0;let A=document.createElement(`canvas`);A.width=256,A.height=1;let j=A.getContext(`2d`),M=j.createLinearGradient(0,0,256,0);for(let[e,t]of se)M.addColorStop(e/22,t);j.fillStyle=M,j.fillRect(0,0,256,1);let P=new f(A);P.colorSpace=i;let fe=N(3),pe=document.getElementById(`exag`),F=pe?+pe.value||14:22,I={uData:{value:k},uRamp:{value:P},uOrigin:{value:new g(T,E)},uSize:{value:new g(10575,11400)},uN:{value:new g(142,153)},uExag:{value:b?F:2},uTime:{value:0},uProgress:{value:b?1:.08},uExit:{value:0},uDMax:{value:22},uFocusCenter:{value:new g(e?e.cx:0,e?e.cz:0)},uFocusHalf:{value:new g(e?e.len*.5:0,e?e.wid*.5:0)},uFocusRot:{value:new g(Math.cos(e?.theta||0),Math.sin(e?.theta||0))},uFocusMode:{value:+!!e}},me=new a({uniforms:I,transparent:!0,depthWrite:!0,side:2,vertexShader:`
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
    `,fragmentShader:de}),he=new _(fe,me);C.add(he);let ge=N(2),_e=new a({uniforms:{uExag:I.uExag,uRamp:I.uRamp,uDMax:I.uDMax,uExit:I.uExit},wireframe:!0,transparent:!0,depthWrite:!1,vertexShader:`
      attribute float aSink;
      uniform float uExag;
      varying float vDep;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag + 1.5;
        vDep = aSink;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
      }
    `,fragmentShader:`
      uniform sampler2D uRamp;
      uniform float uDMax, uExit;
      varying float vDep;
      void main() {
        if (vDep < 0.04) discard;
        vec3 c = texture2D(uRamp, vec2(clamp(vDep / uDMax, 0.0, 1.0), 0.5)).rgb;
        c = mix(c, vec3(0.22, 0.74, 0.97), 0.34);
        gl_FragColor = vec4(c, 0.42 * (1.0 - uExit * 0.55));
      }
    `}),ve=new _(ge,_e);C.add(ve);let L=[ge,_e],ye=[],R=6350;for(let e=0;e<144;e++){let t=e/144*Math.PI*2,n=(e+.62)/144*Math.PI*2;ye.push(Math.cos(t)*R-120,4,Math.sin(t)*R-180,Math.cos(n)*R-120,4,Math.sin(n)*R-180)}let be=new v().setAttribute(`position`,new p(ye,3)),z=new c({color:`#38bdf8`,transparent:!0,opacity:.13,depthWrite:!1});C.add(new d(be,z)),L.push(be,z);let xe=new v().setAttribute(`position`,new p([D,16,O,D,-le*F,O],3)),B=new c({color:`#7dd3fc`,transparent:!0,opacity:.34,depthWrite:!1}),V=new l(xe,B);C.add(V),L.push(xe,B);let H=null;if(e){let{cx:t,cz:n,len:r,wid:i,theta:a=0}=e,o=Math.cos(a),s=Math.sin(a),u=r*.5,d=i*.5,f=[[-u,-d],[u,-d],[u,d],[-u,d],[-u,-d]].map(([e,r])=>[t+e*o-r*s,n+e*s+r*o]),m=[];for(let[e,t]of f)m.push(e,18,t);let h=new v().setAttribute(`position`,new p(m,3));H=new c({color:`#ffd166`,transparent:!0,opacity:.85}),C.add(new l(h,H)),L.push(h,H)}let U=0,W=0,Se=0,G=0,Ce=!1,we=0,Te=0,Ee=e=>{e.target===y&&(Ce=!0,we=e.clientX,Te=e.clientY)},De=e=>{if(Ce)Se-=(e.clientX-we)*.0042,G=u.clamp(G+(e.clientY-Te)*.0028,-.2,.26),we=e.clientX,Te=e.clientY;else if(!b){let t=e.clientX/Math.max(window.innerWidth,1)*2-1,n=e.clientY/Math.max(window.innerHeight,1)*2-1;Se=t*.1,G=n*.055}},Oe=()=>{Ce=!1};y.addEventListener(`pointerdown`,Ee),window.addEventListener(`pointermove`,De,{passive:!0}),window.addEventListener(`pointerup`,Oe,{passive:!0});let ke=1.6,Ae=0,je=0,Me=()=>{let e=Math.max(window.innerWidth,1),t=Math.max(window.innerHeight,1);S.setSize(e,t,!1),w.aspect=e/t,w.updateProjectionMatrix(),ke=e/t,Ae=0,je=t<720?34:22,w.setViewOffset(e,t,Ae,je,e,t)};Me(),window.addEventListener(`resize`,Me);let K=b?1:.08,q=K,J=0,Y=!1,X=!1,Z=0,Ne=0,Pe=.08,Fe=0,Ie=performance.now(),Q=new h(-80,-120,-120),$=re(0),Le=oe($,[0,1],[.13,0]),Re=oe($,[0,1],[.34,0]),ze=oe($,[0,1],[.85,.34]),Be=e=>{if(X||Y)return;Z=requestAnimationFrame(Be);let t=(e-Ie)/1e3,n=Math.max(t-Ne,1/120);Ne=t,q+=(K-q)*.085,I.uTime.value=b?1.4:t,I.uProgress.value=q;let r=J?Math.min((e-J)/240,1):0,i=r*r*(3-2*r);I.uExit.value=i,$.set(i);let a=1-(1-(b?1:Math.min(t/1.15,1)))**3,o=b?0:Math.sin(t*.78)*.7*(1-i),s=F*1.35,c=2+(s+(F-s)*Math.min(1,q*.65+i)-2)*a+o,l=c+(F-c)*i;I.uExag.value=l,V.scale.y=l/F,z.opacity=Le.get()*a,B.opacity=Re.get()*a,H&&(H.opacity=ze.get()),U+=(Se-U)*.065,W+=(G-W)*.065;let d=14200*Math.max(1,1.42/Math.max(ke,.48))*(1.07-.07*a)*(1-.06*i),f=b?.1:.08+Math.sin(t*.3)*.18+i*.14+U,p=u.clamp(.47+(b?0:Math.sin(t*.42)*.032)+W,.24,1.15);Fe=u.clamp((f-Pe)/n,-.45,.45),Pe=f,w.position.set(Q.x+Math.sin(f)*Math.cos(p)*d,Q.y+Math.sin(p)*d,Q.z+Math.cos(f)*Math.cos(p)*d),w.lookAt(Q),S.render(C,w)};Z=requestAnimationFrame(Be);let Ve=()=>{Y||X||(I.uExag.value=F,V.scale.y=1,z.opacity=0,B.opacity=0,S.render(C,w),Y=!0,cancelAnimationFrame(Z))},He=()=>{if(!X){X=!0;for(let e of x)try{e.stop()}catch{}cancelAnimationFrame(Z),Ue.disconnect(),y.removeEventListener(`pointerdown`,Ee),window.removeEventListener(`pointermove`,De),window.removeEventListener(`pointerup`,Oe),window.removeEventListener(`resize`,Me),fe.dispose(),me.dispose(),k.dispose(),P.dispose();for(let e of L)e.dispose();S.dispose(),y.width=y.height=1,y.remove()}},Ue=new MutationObserver(()=>{document.body.contains(t)||He()});return Ue.observe(document.body,{childList:!0}),{setProgress(e){K=Math.max(K,u.clamp(e,0,1))},accelerateExit(){if(!J&&(J=performance.now(),!b)){let e=[],n=t.querySelector(`#load-box, .load-hud`),r=t.querySelector(`.lsh-sub`),i=t.querySelector(`.lsh-title`),a=t.querySelector(`.lsh-kicker`);n&&e.push([n,{opacity:0,y:18,scale:.97},{duration:.24,ease:[.4,0,1,1]}]),r&&e.push([r,{opacity:0,y:-8},{duration:.18,at:`<`}]),i&&e.push([i,{opacity:0,y:-14},{duration:.22,at:`-0.12`,ease:[.4,0,1,1]}]),a&&e.push([a,{opacity:0,y:-10},{duration:.18,at:`-0.14`}]),e.length&&x.push(ie(e))}t.classList.add(`exiting`),K=1},freeze:Ve,getCameraState(){return{pos:w.position.clone(),target:Q.clone(),fov:w.fov,exag:I.uExag.value,offsetX:Ae,offsetY:je,velAz:Fe}},dispose:He}}export{N as a,P as c,de as i,T as n,M as o,E as r,ue as s,se as t};