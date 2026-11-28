const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/townSidewalks-ClRkpi6z.js","assets/townSidewalks-CZZSkXl_.js","assets/three-DgBhqksv.js","assets/pbrTextures-CyUV6vyh.js","assets/lakeRocksHD-DHDBzdvm.js","assets/three-addons-CkT9BcGo.js","assets/dataLoader-DHQFfJii.js","assets/maquettePerf-nvP8yJDq.js","assets/landmarks-6nCEgM_W.js","assets/stadiumStand-B6UXBhvv.js","assets/buildingFilters-BtxUY4Sd.js","assets/stadiumStand-kUxGxP5m.js","assets/staticMerge-C_UVZsJ2.js","assets/cafeDuLac-CGhviMHm.js","assets/cafeDuLac-wlUc189k.js","assets/museeDuLacBuilding-541-NRty.js","assets/museeDuLacBuilding-DP0ku0B2.js","assets/nauticalClubs-DYcwUDBx.js","assets/nauticalClubs-CENrxfAV.js","assets/sanguinetCenter-Ps-UNhE0.js","assets/sanguinetCenter-CSYlXKfZ.js","assets/ezTreeTextures-CUmCK2lM.js","assets/sanguinetDecors-BAG9KVJx.js","assets/rueGrandsLacs-QJoqhiH0.js","assets/rueGrandsLacs-CrUe_WSO.js","assets/surfaces-DnXKKeMQ.js","assets/leSherlockBuilding-D6wEhYP8.js","assets/leSherlockBuilding-DMCNzd5I.js","assets/sanguinetAssetsHD-Di0MkM2A.js","assets/sanguinetAssetsHD-ZvmvS8Jl.js","assets/campingOreades-DaKNRI0Z.js","assets/rueEgliseSanguinet-BB1Rp3oX.js","assets/rueEgliseSanguinet-3t6Ggqxk.js","assets/sanguinetVilleHD-BtutQ_ky.js","assets/sanguinetVilleHD-BZMAUjXA.js","assets/sanguinetLakesideHD-BhE4hqpN.js","assets/sanguinetLivingWorld-Di4vI1CZ.js","assets/sanguinetLivingWorld-Bhgi-FyI.js","assets/zoneMapNav-RGFXl3hH.js","assets/loadingWireframe-njY_euOe.js","assets/animate-KshayJdS.js","assets/specialistModes-DWYL9hUo.js","assets/webxrMode-BLuD-E-l.js","assets/webxrMode-DvDckm95.js","assets/preload-helper-DStbiGu_.js","assets/decorAssets-9o6zcKrv.js","assets/decorAssets-BDTpYtA5.js","assets/landmarks-Cf38IDCT.js","assets/lakeDecor-C9hei71c.js","assets/lakeDecor-CpsKHR7-.js","assets/boatModels-2sovRY3O.js"])))=>i.map(i=>d[i]);
import"./uiTest-C3v90Bzv.js";import{B as e,C as t,Dt as n,F as r,Ft as i,Gt as a,Ht as o,Lt as s,M as c,N as l,Ot as u,P as d,Pt as f,Q as p,Rt as m,S as h,Ut as g,Vt as _,X as v,Y as y,_ as b,a as x,ct as S,dt as C,en as w,f as T,ft as E,g as D,i as O,j as ee,kt as k,l as te,m as ne,mn as A,nt as re,pn as ie,pt as ae,qt as oe,r as se,s as ce,sn as le,tt as ue,u as de,vt as fe,w as j,wt as pe,x as me,y as he}from"./three-DgBhqksv.js";import{d as ge}from"./three-addons-CkT9BcGo.js";import{C as _e,E as ve,S as ye,_ as be,a as xe,b as Se,g as Ce,h as M,m as we,n as Te,t as Ee,v as N,w as De}from"./rangeFill-Cci7liJx.js";import{r as Oe,t as ke}from"./environment-COuXhT9T.js";import{n as Ae,r as je,t as Me}from"./sceneObjects-OhrmJU6P.js";import{n as Ne}from"./archaeology-CMhKFAbq.js";import{t as Pe}from"./catonProps-DctU2HCP.js";import{n as Fe,t as Ie}from"./sanguinetPortsProps-DCQg_Nck.js";import{t as Le}from"./roadsLayer-BJN84-iL.js";import{t as Re}from"./sanguinetForestLayer-Cz5glPWD.js";import{t as ze}from"./sanguinetGrass-B6VY6X6q.js";import{a as P,c as Be,d as Ve,f as He,i as Ue,l as We,n as Ge,o as Ke,r as qe,s as Je,t as Ye,u as Xe}from"./dataLoader-DHQFfJii.js";import{c as Ze,l as Qe,s as $e,t as et}from"./animate-KshayJdS.js";import{_ as tt,a as nt,c as rt,d as it,f as at,g as ot,h as st,i as ct,l as lt,m as ut,n as dt,o as ft,r as pt,s as mt,t as ht,u as gt,v as _t,y as vt}from"./buildingFilters-BtxUY4Sd.js";import{t as yt}from"./surfaces-DnXKKeMQ.js";import{i as bt,n as xt,r as St,t as Ct}from"./lakeTerrainShaders-DaTPmYFq.js";/* empty css                     */import{t as F}from"./preload-helper-DStbiGu_.js";function wt(e,t=28){let n=[e[0]];for(let r=0;r<e.length-1;r++){let i=e[r],a=e[r+1],o=Math.hypot(a[0]-i[0],a[1]-i[1]);if(o<.5)continue;let s=Math.max(1,Math.ceil(o/t));for(let e=1;e<=s;e++){let t=e/s;n.push([i[0]+(a[0]-i[0])*t,i[1]+(a[1]-i[1])*t])}}return n}function Tt(e,{data:t,sampleGroundYAt:n,getWaterY:r}){let i=new d;i.name=`AdminBorders3D`,e.add(i);let a=new p({color:`#fbbf24`,dashSize:55,gapSize:28,transparent:!0,opacity:.92}),o=new p({color:`#e2e8f0`,dashSize:32,gapSize:22,transparent:!0,opacity:.55}),s=[],c=(e,t,n)=>{for(let r of e||[]){if(!r||r.length<2)continue;let e=wt(r,28),a=new Float32Array(e.length*3);for(let t=0;t<e.length;t++)a[t*3]=e[t][0],a[t*3+2]=e[t][1];let o=new de;o.setAttribute(`position`,new te(a,3));let c=new y(o,t);c.renderOrder=6,c.matrixAutoUpdate=!1,c.updateMatrix(),i.add(c),s.push({line:c,geo:o,pts:e,yBoost:n})}};return c(t?.dept,a,1.8),c(t?.commune,o,1.2),i.visible=!1,{group:i,updateLayout:()=>{let e=r();for(let t of s){let r=t.geo.attributes.position;for(let i=0;i<t.pts.length;i++){let[a,o]=t.pts[i],s=n(a,o);r.setY(i,Math.max(s,e)+t.yBoost)}r.needsUpdate=!0,t.line.computeLineDistances(),t.geo.computeBoundingSphere()}},setVisible:e=>{i.visible=!!e},dispose:()=>{for(let e of s)e.geo.dispose();a.dispose(),o.dispose()}}}var Et=`0 0 1000 1080`,Dt={xmin:-5242.551563109955,zmin:-5682.223320765146,scale:.08748806112702961,ox:41.99999999999994,oz:43.50525310410694,width:1e3,height:1080},Ot=`M937.3,478.6L941.8,470.4L936.5,463.8L937.4,453.5L935.1,445.3L927.6,439L929.1,429.6L926.2,420L921.9,409.8L913.1,408.9L906.3,403.3L897.3,403.7L886.9,404.9L878.2,404.5L870.8,409L861.7,405.4L854.5,399.3L844.7,394.1L836.1,389.8L826.9,385.4L818.2,382.4L810.5,386.4L803.4,381.6L802.8,372.8L793.4,371.9L783.4,367.6L773.9,365.4L762,363.6L754.8,358.8L748,352.4L739.9,346.2L733,350.9L725.9,346.5L729,331.7L715.1,327.6L702.3,320.2L689,309.3L682.9,303.1L676,311.2L672.1,320.3L674.1,311.3L678.1,300.6L668.7,300.6L653.3,292L641.7,294.3L635.7,287L626.7,267.8L610,244.1L589.3,230.3L573.5,220.5L559.3,213.9L550.2,206.8L535.6,195.7L525.4,192.7L516.5,196.3L503.8,208.1L499.6,199.5L493.1,188.6L481.6,183L473,182L462.6,178.5L458.2,168.1L458.2,157.7L448.5,149.9L443.7,142.5L435.9,136.6L426.8,132.1L420.6,126.5L412.1,120.6L404.4,112L397,107.8L389.2,102.1L382.8,95.5L375.2,88.4L366.7,83.3L364.3,74.8L355.6,76.8L347.4,80.1L354.1,67.8L347.7,61L343.2,75.2L334.4,76.3L332.9,84.6L321.2,85.9L314.9,91.9L304.9,92.2L297.3,95.7L288,96.9L276.8,97.6L268.1,99.8L259.8,105.4L251.6,108.2L243.4,110.6L238.2,120.3L248.6,124L251,110.3L256.1,117.3L264.3,120.4L256,122.9L250.4,129.3L246.1,136.7L243.6,145.3L237.5,152.1L228.5,156.5L220,162.8L214.8,171.1L205.9,179.1L195.6,183.9L185,186.6L173.3,187.8L163,193.6L156.1,203L150.5,209.4L145.6,221.3L138.4,231.7L129.1,235.1L118.9,240.5L111.9,247.8L105.1,254.7L101.4,264L107.6,271.7L114.4,265.8L122.3,261L124.2,269.7L119.4,276.9L115.1,284.7L109.2,290.5L95.9,299.9L89.7,309.9L87.4,319.4L85.7,328.3L83.3,337.6L74.9,347.5L68.1,359.4L67.3,379.1L68.9,396.8L67.6,411.5L61.9,428.5L60.6,439L62.9,455.8L65.9,474.1L67.1,490L68.5,500.2L75.4,518.1L82.6,534.3L86.5,544.7L95.8,567.3L96.6,578.7L94.3,587.2L94.9,597L92.6,611.5L93.9,626.6L94.3,636.6L96.6,647.5L90.1,655.1L89,668.7L90.9,677.6L91.7,689L98.9,696.5L92.8,705.8L83.8,706.7L86.4,714.9L85.6,726.2L81.4,733.9L82.6,743.3L74.6,746.5L76.2,754.8L76.3,764L82.7,771.6L65.3,761.9L63.8,752.3L59.6,760.2L64.6,767.1L69.9,774.2L72.3,783.2L68,791L72.3,799.4L76.7,806.6L80.8,814.3L85,822L88.3,830.7L91.8,840.1L94,848.2L97.1,860.5L102.3,867.6L106.6,875.8L115.9,883.2L120,890.6L125.9,896.4L130.9,904.9L145.8,921.1L155.2,927.4L159.5,935L166.7,939.2L173.4,945L164.2,940.6L156.1,937.9L160.3,946.8L151.2,941.2L141.6,935.7L132.6,932.4L121.7,934.4L118.3,943L128.9,950L138.2,954.7L143.9,961.7L151.5,967.3L156,974.3L163.7,980.9L170.7,985.5L173,995L184,1003.3L193,1006.8L201.5,1008.9L211.9,1010.7L220.7,1010.6L232.6,1008.7L235.7,998.8L237.4,989.5L239.3,1002L242.2,1010.3L256.8,1015.3L266.7,1013L275.1,1007.6L279.8,993.1L279.2,1007.2L270.8,1009.9L262.6,1015.6L271.3,1013.8L280.9,1010.7L289.3,1014.5L285,1007L294,1004.9L302.2,1016.6L296.1,1003.5L305.4,1014.4L298.6,1001.5L307.9,1011.8L301.2,999.5L310.4,1009.8L303.1,997L294.9,1001.3L283,1003.9L297.9,995.1L306.3,989L310.6,981.7L315.3,973.5L315,964.9L328.8,962.3L338,961.5L329.6,960.7L333.7,952.6L342,944.2L354.9,944.7L345,939.2L339.8,926.4L355.7,915L359.4,905.9L363.9,898.4L378.2,892.1L380.9,881.4L386.8,874.3L392.1,866.5L401.5,869.5L393.5,866.6L403.1,849.9L406.3,828.9L417.4,828.4L424,822.6L426.4,812.7L436.6,808.8L455.6,794.8L461.1,802.1L490.7,765L496.6,752.4L504.6,749.6L504.3,741L512.4,735.7L512.6,727L522.9,732.4L527.7,724.4L531.1,713.7L525,706.5L532.6,702.8L533.6,694.3L541.3,689.4L550.3,686.3L555.2,679.2L564.5,670.6L565,659.7L572.6,653L580.3,648.1L588.7,646.1L599.8,645.5L599.1,635.6L607.8,633.6L609.7,624.6L620.2,621.3L625.4,613.3L623.9,604.7L628,597.4L635.2,592.1L636.1,583.6L643.6,579.7L652.6,577.7L661.9,574.1L669.1,566.8L674,559.3L679.6,552.3L692.5,540.2L694.8,532L699.2,523.8L707.5,523.9L715.9,521.5L724.3,522.7L732.9,523.1L742.6,520.5L737.9,527.9L740.1,536.7L750,536.9L757.9,540.7L763.1,533.9L765.4,524L773,520.2L774.5,511.5L782.4,507.9L789.7,512.9L797.6,506.1L804.9,501.2L811.6,507.2L819.4,503.7L824.2,496.3L828.1,504.8L837.7,501.3L844.4,496.2L854.8,495.7L852.5,481.7L858.4,490L867.6,487.4L875.3,481.3L884.1,478L886.5,469.6L894.7,474.4L903.1,476.6L911.6,477.1L919.8,480.5L926.3,474.2L932.5,479.7Z`,kt=[{depth:2,color:`#7dd3fc`,opacity:.34,d:`M280.8,122.6L274.7,125.2L268.6,129.4L262,135.4L256.3,144.4L250.2,153.7L244.1,158.7L238,162.3L230.8,166L220.9,172.1L213.5,177.1L207.4,180.7L200.2,184.4L189,188.9L182.9,191.2L170.6,196.4L164.5,200.5L158.4,206.1L152.2,214.1L148.1,221.1L145.1,227.2L140,238.1L135.1,245.6L132.4,251.7L130.1,264L127.7,273.5L123.1,282.3L117.7,288.5L109.8,294.6L103.2,299.1L97.1,304L91,311.2L87.2,319.1L85.4,331.3L83,337.5L78.7,344.3L72.6,351.9L67.3,362L66.3,368.1L66.3,380.3L66.8,386.5L67,398.7L66.5,405.5L63.5,417.1L61,429.3L60.6,441.6L61.7,453.8L63.8,466.1L65.9,478.3L66.5,490L67.1,496.7L71.7,508.9L75.2,515.1L78.7,521.5L81.8,533.4L84.9,540.7L90,551.8L93.2,557.9L97.1,565.7L99,576.3L98.7,588.6L97.4,600.8L96.7,606.9L97.1,615.8L98.2,625.3L98.4,637.5L97.1,644.8L92.3,655.9L91.4,668.2L94.7,680.4L97.1,686.7L98.3,698.8L96.3,704.9L91.8,717.2L90.3,723.3L85.8,735.5L82.3,741.7L79,753.9L80.9,766.2L80.9,778.4L83.1,790.7L84.9,797L89.2,809L92.5,815.1L97.1,823.4L101.3,833.5L103.7,839.6L108.2,851.9L111.2,858L115.9,864.1L122.1,870.3L128.7,876.4L135,882.5L140.7,888.6L146.5,894.8L152.5,900.9L158.4,907.3L164.5,914.3L170.6,922.4L176.5,931.5L181.7,937.6L186.9,943.8L189.8,949.9L192.5,962.1L196.5,968.3L204.6,974.4L213.5,977.2L223.4,974.4L231.8,971.4L244.1,971.8L256.2,968.3L259.6,962.1L263.9,956L268.9,949.9L274.7,939.4L277,931.5L277.8,919.3L278,907L280.8,897.2L285.8,888.6L290.3,882.5L294.7,876.4L299.2,869.7L305.3,862.2L311.5,857L319.5,851.9L329.8,847.2L336,844.6L344,839.6L349.9,833.5L354.9,827.4L363.2,821.3L369.3,815.1L372.9,809L375.1,796.8L377.8,784.5L385,779.8L391.1,776.4L403.3,766.4L407.6,760L410.4,753.9L415.6,744.6L421.7,739.1L427.8,735.4L435.8,729.4L442.5,723.3L448.9,717.2L454.5,711L459.6,704.9L465.7,698.8L474.8,692.7L482.9,688.4L489.1,684.5L495.2,678.1L501.3,670.6L507.4,664.2L513.6,657.9L519.7,649.9L524,643.7L528.6,637.5L532.9,631.4L538.1,622.1L542.8,613.1L546.4,606.9L550.3,600.2L556.4,591.2L562.6,585.2L568.7,581.3L580.9,579.6L587.1,585.1L593.2,589L599.3,586.3L602,576.3L602.4,564.1L607.2,557.9L614.8,551.8L622.2,545.7L626.2,539.6L629.9,531.3L636,521.7L640.9,515.1L645.7,508.9L652.3,502.8L660.5,498.9L672.8,497.3L678.9,495.4L685,489.7L691.2,482.7L697.3,478.2L706.7,472.2L713.7,466.1L721.8,461.5L727.9,459.9L734,461.5L741.6,466.1L742.6,478.3L745,490.6L752.4,496.1L758.5,497.6L764.9,496.7L776.9,491.7L783,489.3L795.3,484.9L801.4,482L807.7,478.3L819.8,477L832,476.9L844.3,473.3L850.4,472L858.8,472.2L865.4,472.2L874.9,469.4L881,465L888.7,459.9L899.4,458.9L905.5,461L917.8,466L923.9,467.2L929.5,459.9L926.3,447.7L923.8,441.6L919.5,429.3L916.4,423.2L911.3,417.1L899.4,411.9L887.1,411.8L874.9,416.5L868.8,420.9L862.6,424.5L850.4,426.1L838.1,427.7L832,429.5L824.7,429.3L813.6,424.7L807.5,422.7L795.3,423.1L783,420.3L775.5,417.1L764.7,414L752.4,413.1L745.3,411L740.7,398.7L739,392.6L734,383.9L728,374.2L722.9,368.1L718.1,362L715.1,355.8L709.5,348.1L697.3,346.1L685.5,343.6L678.9,341.5L667.8,337.5L660.5,332.8L654.4,326.6L648.3,320L642.2,315.1L636,311.3L629.3,306.8L621.7,300.7L615.3,294.6L609.2,288.5L603,282.3L596.1,276.2L588,270.1L580.9,265.4L574.8,261.5L568.7,257.7L557.8,251.7L550.3,248L544.2,245.2L531.9,240L525.8,238.1L513.6,235L502.5,233.4L499.2,233.4L489.1,233.6L482.9,233.1L470.7,228.2L464.6,222.4L458.6,215L453.3,208.9L447.2,202.7L440.3,196.6L433.9,191.9L427.8,188.1L420.8,184.4L410.3,178.2L403.3,173.9L397.2,170.3L389.5,166L379.6,159.9L372.7,155.3L366.6,151.7L358.6,147.6L348.2,141.9L342.1,137.4L336,132.7L329.8,128.5L318.2,123.1L311.5,121.6L299.2,120.7L287,121.2Z`},{depth:5,color:`#7dd3fc`,opacity:.42,d:`M256.3,170.7L250.2,173.6L240.6,178.2L231.8,182.1L225.7,184.6L213.8,190.5L207.4,193.6L200,196.6L189,201.9L182.9,204.7L174.2,208.9L165.1,215L159.6,221.1L156.1,227.2L152.5,239.5L150.5,245.6L146.1,252.5L140,262.7L137.1,270.1L133.9,278.6L128.2,288.5L122.1,294.6L115.5,299.1L109.4,303.3L103.2,308L97.1,314.2L92.6,325.2L91,333.3L86.4,343.6L81.8,349.7L77.1,355.8L72.6,365.4L71.3,374.2L72.2,386.5L72.7,392.6L72.5,398.7L70.6,411L67.9,423.2L66.5,431.7L66.2,441.6L66.8,447.7L68.8,459.9L70.9,472.2L72,484.4L72.6,494.3L75.1,502.8L78.7,509L84.9,520.4L86.9,527.3L91,539.5L94,545.7L97.6,551.8L103.2,561.8L106,570.2L106.3,582.4L105.1,594.7L103.2,605.4L102.7,613.1L103.3,619.2L104.5,631.4L103.2,643.5L100.8,649.8L97.1,660.8L97.1,668.1L98.9,674.3L103.2,685.7L105.3,692.7L103.4,704.9L100.3,711L97.1,720.7L94.6,729.4L91,739.8L87.6,747.8L87.7,760L90,772.3L91,778.5L93.3,790.7L97.1,802.9L99.8,809L103.2,816.1L109.2,827.4L112.8,833.5L116.7,839.6L121.6,847L127.7,856.9L132.3,864.1L137.5,870.3L144,876.4L151.2,882.5L158.4,887.4L164.5,891.5L170.6,896.5L176.7,901.3L189,902.1L193.8,894.8L196.8,888.6L201.4,882.5L208.5,876.4L214.5,870.3L219.6,861.5L222.6,851.9L225.1,839.6L226.6,833.5L231.1,821.3L234,815.1L238,807.2L242.3,796.8L244.9,790.7L250.2,782.3L256.3,775.9L262.5,769.7L268.6,762.9L274.7,755.9L280.8,749.4L287,743.3L293.1,737.6L299.2,732.6L305.3,728.2L313.8,723.3L323.7,717.5L329.8,712.7L336,706.1L342.1,699.1L348.2,695.6L360.5,693.6L366.6,691.9L372.7,686L378.8,680.1L385,674.1L391.1,668.1L397.6,662L406.6,655.9L415.6,652.1L421.7,649.2L429.9,643.7L437.4,637.5L442.1,631.4L446.2,623.7L458.4,620.4L464.6,618.8L471.8,613.1L476.8,604.3L482.9,599.3L490.3,594.7L495.2,588.3L501.3,577.9L507.4,570.5L513.6,564.6L519.7,560.7L525.8,557.8L538.1,552.7L544.2,551.6L554.1,545.7L558.1,539.6L562.6,529L565.8,521.2L570.3,515.1L576.4,508.9L576,496.7L579.5,484.4L587.1,478.5L593.2,475.2L599.3,471.5L606.8,466.1L616.2,459.9L623.8,457.4L632.3,453.8L642.2,448.5L648.3,445.4L660.5,438.1L666.7,434.2L678.9,432.2L687.3,435.5L696.1,441.6L703.4,445.2L715.7,446.9L727.9,447.3L734,449L745.8,453.8L752.4,455.7L764.7,455.9L773.4,459.9L783,465.1L789.1,466.8L801.4,466.4L807.5,465.7L819.8,465.6L832,463.6L843.1,459.9L850.4,458.8L862.6,458.8L874.9,454.9L881,449.6L887.1,442.9L893.3,439.6L903.1,435.5L893.3,430.6L881,432.2L868.8,433.8L859.5,435.5L850.4,436.7L838.1,438.9L825.9,439.8L813.6,435.9L807.5,433L795.3,432.3L783,431.3L775.9,429.3L764.7,425.9L752.4,423.4L746.3,421.8L734,419L727.9,416.9L717.8,411L710.2,404.8L703.8,398.7L697.3,393L691.2,388.1L685,382.7L678.9,377.3L672.8,372.9L665.8,368.1L655.4,362L648.3,359.3L638.5,355.8L629.9,351L623.8,346.5L617.7,342L611.5,337.1L604.9,331.3L597.5,325.2L591.1,319.1L581.6,313L574.8,310.5L565.1,306.8L556.4,300.9L551.9,294.6L548.2,288.5L538.2,282.3L537.9,282.3L525.8,286.7L513.6,286.7L503,282.3L495.2,280.9L482.9,281.6L470.7,279.9L462.3,276.2L454,270.1L446.2,265.8L440.1,262.9L433.4,257.9L427.8,251.7L421.7,245L411.6,239.5L403.3,236.7L396.2,233.4L385,227.3L378.8,224L372.7,221.1L360.5,216.2L354.3,213.5L346.2,208.9L336.6,202.7L329.8,197.8L323.7,193.5L317.6,189.3L311,184.4L304,178.2L293.1,172.3L287,171L274.7,167.3L262.5,168.1Z`},{depth:10,color:`#7dd3fc`,opacity:.52,d:`M170.6,261.1L164.5,264.5L156.3,270.1L150.8,276.2L146.1,283.4L140,291.7L133.9,297.6L127.7,302.3L120.6,306.8L112.3,313L106,319.1L102.4,325.2L99.1,337.5L96.3,343.6L91,352.3L84.9,360.7L81.3,368.1L79.9,380.3L81.3,392.6L79.5,404.8L78.2,411L76.1,423.2L74.8,435.5L75.4,447.7L77.4,459.9L78.7,468.5L80.5,478.3L80.7,490.6L84.5,502.8L88.9,508.9L92.6,515.1L96.4,527.3L98.8,533.4L103.2,540.9L109.4,547.2L115.5,554L119.1,564.1L119.3,576.3L118.5,588.6L115.5,599.8L113,606.9L111.1,619.2L112.4,631.4L111.7,643.7L109.1,649.8L104.8,662L107.7,674.3L111.4,680.4L115.5,689L117.4,698.8L115.5,705.7L109.4,715.3L106.2,723.3L103.2,732.5L101.5,741.7L101,753.9L103.2,764.6L109.1,772.3L110.3,772.3L118.3,766.2L122.4,760L127.7,749L131.3,741.7L133.9,735.5L140,724.5L145.5,717.2L150.4,711L155.5,704.9L162.7,698.8L170.6,693.2L176.7,688.8L182.9,685.4L194.2,680.4L201.2,677L207.4,673.3L214.3,668.2L223.6,662L231.8,657.2L238,653.3L244.1,648.8L250.3,643.7L258.3,637.5L267,631.4L274.7,626.1L280.8,622.9L293.1,614.9L299.2,609.4L305.3,605.4L314.1,600.8L322.9,594.7L329.8,589.4L336,584.5L342.1,579.6L348.2,575L355.8,570.2L366.1,564.1L372.7,560.5L385,559.2L392.4,557.9L400.9,551.8L406.4,545.7L412.3,539.6L419.1,533.4L425.1,527.3L429.5,521.2L433.9,511.3L438,502.8L441.5,496.7L446.3,490.6L452.3,484L458.4,477.1L464.6,471.4L472.7,466.1L480,459.9L484.4,453.8L489.1,443.4L492.7,435.5L499.3,429.3L507.4,426.1L513.7,423.2L525.8,421.8L538.1,422.1L548,423.2L556.4,425.4L568.7,428.4L580.9,428L593.2,425L600.9,423.2L611.5,420.5L623.7,417.1L629.9,416.6L636,417.5L648.3,420.2L660.5,418.6L670.4,417.1L675.3,417.1L685,418.2L696.1,423.2L703.4,428.6L709.5,431.5L721.1,429.3L713.5,423.2L706,417.1L699,411L691.2,405.4L685,402.3L672.8,399.2L666.7,398.6L654.4,396.4L642.2,395.9L629.9,393.7L623.8,391.8L611.5,389.3L601.9,386.5L593.2,383L587.1,380.3L576,374.2L568.7,369.7L556.4,371.7L550.3,375.3L539.9,380.3L531.9,383.1L519.7,385.3L507.4,381.8L501.3,378.7L492.8,374.2L482.9,368.4L476.8,365L470.6,362L458.4,356.4L452.3,354.2L441.2,349.7L433.9,345.9L427.8,343.2L415.6,339.8L405.5,337.5L397.2,335.3L386.9,331.3L378.8,327.1L372.7,324.5L360.5,321.3L348.2,319.1L342.1,316.8L334,313L323.7,307.7L317.6,305.2L305.3,301L299.2,299.1L287,295.4L280.8,293L270.9,288.5L262.5,284.4L256.3,281.6L244.9,276.2L238,273.3L225.9,270.1L219.6,268.8L207.4,265.5L201.2,262.6L189,258.5L176.7,258.8Z`},{depth:15,color:`#7dd3fc`,opacity:.66,d:`M256.3,379.9L250.2,382.1L239.1,386.5L231.8,388.3L219.6,389.6L208,386.5L201.2,384.1L189,384.8L182.9,386.5L175.1,386.5L164.5,383.9L152.2,382.3L140,385.5L133.9,387.9L121.6,392.4L115.5,396.2L110.2,404.8L106.4,411L98.6,417.1L92.9,423.2L91.5,435.5L92,447.7L92.9,459.9L95.6,472.2L97.1,483.2L98.1,490.6L103.2,500.6L108.8,508.9L110.8,515.1L115.5,523.9L127.7,526.5L140,524.4L146.1,528.4L154.3,533.4L164.5,534.7L170.6,532.8L178.6,527.3L184.8,521.2L190.5,515.1L201.2,508.9L207.4,507.8L219.6,507.8L231.8,506.7L238.7,502.8L246.7,496.7L256.3,492.7L268.6,491.7L274.7,489.1L280.8,484.4L289.1,478.3L299.2,475.5L311.5,475.3L323.7,477.2L336,473.5L342.1,471.4L344.1,459.9L341.1,453.8L336,443.1L330.7,435.5L336,425L348.2,428.6L360.5,429.2L366.6,430.6L378.8,432.8L382.3,423.2L381.2,411L380.7,398.7L378.8,390.7L372.7,383.7L360.5,385L354.3,387.9L345.1,386.5L336,382.3L323.7,383.2L317.6,387.6L305.3,387.3L299.2,382.9L289.5,380.3L280.8,379.3L268.6,378.1L256.3,379.9Z`},{depth:19,color:`#7dd3fc`,opacity:.84,d:`M250.2,409.5L244.1,411.8L232.6,417.1L225.7,420.2L213.5,421.7L201.2,419.6L189,418.3L176.7,417.4L170.6,416.7L158.4,416.2L152.2,417.1L140,422.6L133.9,427.4L128.3,435.5L127.6,441.6L129.2,447.7L133.9,457.3L139.4,466.1L146.1,470.8L152.2,473.3L164.5,476.9L176.7,478.2L182.9,478.4L189,478.2L201.2,472.9L207.4,466.1L213.1,459.9L219.6,454.9L225.7,451.4L232.7,447.7L243,441.6L250.2,437.2L256.3,433.5L264,429.3L274.7,427.9L280.8,431L287.6,435.5L295.1,435.5L293.6,423.2L289.8,417.1L286.1,411L274.7,406.2L262.5,406.6L250.2,409.5Z`}],At=[{id:`fosse`,label:`Fosse centrale`,stat:`21,7\xA0m`,pos:[195.1,447.7],anchor:`start`,dx:18,dy:-4},{id:`gourgue`,label:`Vallée de la Gourgue`,stat:`14\xA0m`,pos:[688.8,446.1],anchor:`middle`,dx:0,dy:48},{id:`sanguinet`,label:`Baie de Sanguinet`,stat:`Est`,pos:[881.2,448.8],anchor:`end`,dx:14,dy:-56}],jt=40;function Mt(){if(document.getElementById(`intro-md-css`))return;let e=document.createElement(`style`);e.id=`intro-md-css`,e.textContent=`
    .imd-stage {
      position: absolute; inset: 0; z-index: 0;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; pointer-events: none;
      background:
        radial-gradient(ellipse 62% 52% at 50% 47%, rgba(56, 189, 248, 0.11) 0%, rgba(10, 40, 74, 0.22) 48%, transparent 78%),
        radial-gradient(circle at 50% 50%, #081525 0%, #050c16 100%);
    }
    .imd-grid {
      position: absolute; inset: 0; opacity: 1; transition: opacity 0.28s ease-out;
      background-image:
        linear-gradient(rgba(125, 211, 252, 0.045) 1px, transparent 1px),
        linear-gradient(90deg, rgba(125, 211, 252, 0.045) 1px, transparent 1px);
      background-size: 56px 56px;
      mask-image: radial-gradient(circle at 50% 48%, black 22%, transparent 76%);
      -webkit-mask-image: radial-gradient(circle at 50% 48%, black 22%, transparent 76%);
    }
    .imd-coords {
      position: absolute; top: 20px; left: 24px; z-index: 2; transition: opacity 0.26s ease-out;
      font-size: 11px; letter-spacing: 0.08em;
      color: rgba(186, 230, 253, 0.52); font-variant-numeric: tabular-nums;
    }
    .imd-coords-r {
      position: absolute; top: 20px; right: 24px; z-index: 2; transition: opacity 0.26s ease-out;
      font-size: 11px; letter-spacing: 0.08em;
      color: rgba(186, 230, 253, 0.52); font-variant-numeric: tabular-nums;
    }
    .imd-marker { transition: opacity 0.26s ease-out; }
    .imd-tilt {
      position: absolute; left: 4vw; right: 4vw; top: 18%; bottom: 30%;
      max-width: 660px; max-height: 720px; margin: auto;
    }
    .imd-svg {
      width: 100%; height: 100%; overflow: visible;
    }
    .imd-shore-stroke {
      fill: none; stroke: #7dd3fc; stroke-width: 2.6;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .imd-iso {
      fill: none; stroke-width: 1.5;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .imd-marker-lbl {
      font-family: "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      font-size: 21px; font-weight: 300; fill: #e0f2fe;
      letter-spacing: 0.01em;
    }
    .imd-marker-stat {
      font-family: "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      font-size: 18px; font-weight: 300; fill: #38bdf8;
    }
    @media (max-width: 640px) {
      .imd-coords, .imd-coords-r { display: none; }
      .imd-marker-lbl { font-size: 34px; }
      .imd-marker-stat { font-size: 30px; }
    }
    @media (max-height: 480px) {
      .imd-marker { display: none; }
    }
  `,document.head.appendChild(e)}function Nt({container:e}){Mt();let t=document.createElement(`div`);t.className=`imd-stage`,t.setAttribute(`aria-hidden`,`true`),t.innerHTML=`
    <div class="imd-grid"></div>
    <div class="imd-coords">44°29'N · 01°09'O — Landes &amp; Gironde</div>
    <div class="imd-coords-r">5 800 ha · profondeur max. 21,7 m</div>
    <div class="imd-tilt">
      <svg class="imd-svg" viewBox="${Et}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="imd-lake-grad" cx="46%" cy="46%" r="54%">
            <stop offset="0%" stop-color="#0a4886" stop-opacity="0.58" />
            <stop offset="55%" stop-color="#126da8" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#58c7cb" stop-opacity="0.16" />
          </radialGradient>
          <clipPath id="imd-shore-clip">
            <path d="${Ot}" />
          </clipPath>
        </defs>
        <path class="imd-shore-fill" d="${Ot}" fill="url(#imd-lake-grad)" />
        <g clip-path="url(#imd-shore-clip)">
          ${kt.map((e,t)=>`<path class="imd-iso" data-iso="${t}" d="${e.d}" stroke="${e.color}" stroke-opacity="${e.opacity}" />`).join(``)}
        </g>
        <path class="imd-shore-stroke" d="${Ot}" />
        ${At.map((e,t)=>{let[n,r]=e.pos,i=n+e.dx;return`
      <g class="imd-marker" data-m="${t}">
        <circle cx="${n}" cy="${r}" r="14" fill="rgba(56,189,248,0.18)" />
        <circle cx="${n}" cy="${r}" r="5.5" fill="#7dd3fc" stroke="#060f1a" stroke-width="2" />
        <text class="imd-marker-lbl" x="${i}" y="${r+e.dy}" text-anchor="${e.anchor}">${e.label}</text>
        <text class="imd-marker-stat" x="${i}" y="${r+e.dy}" dy="1.15em" text-anchor="${e.anchor}">${e.stat}</text>
      </g>
    `}).join(``)}
      </svg>
    </div>
  `,e.insertBefore(t,e.firstChild);let n=t.querySelector(`.imd-tilt`),r=[...t.querySelectorAll(`.imd-marker`)],i=t.querySelector(`.imd-grid`),a=[...t.querySelectorAll(`.imd-coords, .imd-coords-r`)],o=t.querySelector(`.imd-svg`),s=e.querySelector(`.load-stage-head`),c=e.querySelector(`#load-box`),l=()=>{if(!s||!c||!c.offsetHeight)return;let t=s.offsetTop+s.offsetHeight/2,r=parseFloat(getComputedStyle(e).paddingBottom)||0;c.style.maxHeight=`${Math.max(120,Math.floor(e.clientHeight-t-8-r))}px`,n.style.top=`${Math.round(t+8)}px`,n.style.bottom=`${Math.max(0,Math.round(e.clientHeight-c.offsetTop+8))}px`},u=new ResizeObserver(l);for(let t of[e,s,c])t&&u.observe(t);l();let d=!1,f=!1;return{setHovered(){},setSelected(){},setProgress(){},accelerateExit(){if(!d){d=!0,u.disconnect(),i.style.opacity=`0`;for(let e of a)e.style.opacity=`0`;for(let e of r)e.style.opacity=`0`}},getCameraState(){let e=o.getBoundingClientRect();if(!e.width||!e.height)return null;let t=Math.min(e.width/Dt.width,e.height/Dt.height)*Dt.scale,n=(Dt.width/2-Dt.ox)/Dt.scale+Dt.xmin,r=(Dt.height/2-Dt.oz)/Dt.scale+Dt.zmin,i=innerHeight/2/(t*Math.tan(jt*Math.PI/360));return{pos:new A(n,i,r+i*.001),target:new A(n,0,r),fov:jt,exag:1,offsetX:innerWidth/2-(e.left+e.width/2),offsetY:innerHeight/2-(e.top+e.height/2),velAz:1e-6}},freeze(){},dispose(){f||(f=!0,u.disconnect(),t.remove())}}}var Pt=[{id:`touriste`,icon:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,short:`Découverte`,title:`Découvrir Sanguinet · Tourisme`,desc:`Plages, ports, visite guidée, sites archéologiques engloutis et panoramas sur le lac.`,tags:[`Visite guidée`,`Plages & Ports`,`Archéo 3D`],accent:`#38bdf8`},{id:`habitants`,icon:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 7.5V21"/><path d="M5 13H2a10 10 0 0 0 20 0h-3"/></svg>`,short:`Habitants`,title:`Habitants, Commerces & Administratif`,desc:`Niveau NGF en direct, accès ports et cales, pistes cyclables et limites 40/33.`,tags:[`Niveau NGF`,`Ports & Accès`,`Limites 40/33`],accent:`#34d399`},{id:`specialistes`,icon:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,short:`Spécialistes`,title:`Spécialistes · Pêcheurs / AAPPMA & CRESS`,desc:`2 espaces experts : Pêcheurs (AAPPMA, La Boutique, herbiers, roselières, vent 3D & météo live) et CRESS / Musée du Lac.`,tags:[`Pêche & AAPPMA`,`CRESS & Musée`,`Météo & Bathy 5 m`],accent:`#fbbf24`},{id:`projet`,icon:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>`,short:`Jeux & Tests`,title:`Jeux / Animations / Tests`,desc:`Conduite libre à Sanguinet, balade parallaxe, histoire 3D engloutie, visite guidée et labos de test.`,tags:[`Jeux 3D`,`Animations`,`Tests & Labos`],accent:`#c084fc`}],Ft=e=>{let t=e===`jeux`?`projet`:e;return Pt.find(e=>e.id===t)||Pt[0]};function It(){if(document.getElementById(`lake-profiles-css`))return;let e=document.createElement(`style`);e.id=`lake-profiles-css`,e.textContent=`
    /* ===== 4 cartes de choix sur l'écran d'accueil (#load) ===== */
    html body #load #load-box {
      width: min(760px, calc(100vw - 24px)) !important;
      max-height: min(78vh, 660px);
      padding: 18px 20px !important;
    }
    .lp-welcome-kicker {
      font-size: 11px; font-weight: 300; letter-spacing: 0.14em; text-transform: uppercase;
      color: #7dd3fc; margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .lp-welcome-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      margin-bottom: 14px;
    }
    .lp-choice {
      position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 6px;
      padding: 12px 14px; border-radius: 13px; text-align: left; cursor: pointer;
      background:
        radial-gradient(125% 95% at 0% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 18%, transparent) 0%, transparent 64%),
        linear-gradient(160deg, rgba(20, 35, 56, 0.86) 0%, rgba(9, 17, 29, 0.94) 100%);
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 26%, rgba(255, 255, 255, 0.11));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 8px 22px rgba(0, 0, 0, 0.34);
      color: #eef5fc; font: inherit;
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease, background 0.22s ease, box-shadow 0.22s ease;
    }
    .lp-choice::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(112deg, transparent 24%, color-mix(in srgb, var(--p-accent, #38bdf8) 22%, rgba(255, 255, 255, 0.20)) 48%, transparent 72%);
      transform: translateX(-125%);
      transition: transform 0.58s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .lp-choice:hover::after {
      transform: translateX(125%);
    }
    .lp-choice:hover {
      transform: translateY(-2px);
      background:
        radial-gradient(135% 110% at 10% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 32%, transparent) 0%, transparent 68%),
        linear-gradient(155deg, rgba(26, 47, 74, 0.94) 0%, rgba(10, 20, 35, 0.96) 100%);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 78%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.26),
        0 14px 32px -6px rgba(0, 0, 0, 0.55),
        0 0 24px -4px color-mix(in srgb, var(--p-accent, #38bdf8) 42%, transparent);
    }
    .lp-choice:active {
      transform: translateY(0) scale(0.99);
    }
    .lp-choice.selected {
      background:
        radial-gradient(135% 105% at 8% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 28%, transparent) 0%, transparent 68%),
        linear-gradient(158deg, rgba(24, 44, 70, 0.94) 0%, rgba(10, 19, 34, 0.96) 100%);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 84%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.22),
        inset 0 -2px 0 var(--p-accent, #38bdf8),
        0 0 0 1px color-mix(in srgb, var(--p-accent, #38bdf8) 55%, transparent),
        0 12px 28px rgba(0, 0, 0, 0.45);
    }
    .lp-choice-head {
      display: flex; align-items: center; gap: 8px;
    }
    .lp-choice-ico {
      width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0;
      display: grid; place-items: center; font-size: 15px;
      color: color-mix(in srgb, var(--p-accent, #38bdf8) 74%, #ffffff);
      background: linear-gradient(145deg, color-mix(in srgb, var(--p-accent, #38bdf8) 30%, rgba(255, 255, 255, 0.12)), color-mix(in srgb, var(--p-accent, #38bdf8) 10%, rgba(8, 15, 26, 0.88)));
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 44%, rgba(255, 255, 255, 0.14));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, border-color 0.22s ease;
    }
    .lp-choice:hover .lp-choice-ico,
    .lp-choice.selected .lp-choice-ico {
      transform: scale(1.06);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 78%, #ffffff);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 0 14px color-mix(in srgb, var(--p-accent, #38bdf8) 44%, transparent);
    }
    .lp-choice-title {
      font-size: 13px; font-weight: 300; line-height: 1.22; color: #f8fafc;
    }
    .lp-choice-desc {
      font-size: 11.3px; line-height: 1.4; color: rgba(203, 219, 236, 0.84);
    }
    .lp-choice-tags {
      display: flex; flex-wrap: wrap; gap: 4px; margin-top: auto; padding-top: 3px;
    }
    .lp-choice-tags span {
      font-size: 10px; font-weight: 300; padding: 2px 8px; border-radius: 999px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.03));
      color: rgba(224, 242, 254, 0.90);
      border: 1px solid rgba(255, 255, 255, 0.10);
      transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
    }
    .lp-choice:hover .lp-choice-tags span,
    .lp-choice.selected .lp-choice-tags span {
      background: linear-gradient(180deg, color-mix(in srgb, var(--p-accent, #38bdf8) 22%, rgba(255, 255, 255, 0.08)), color-mix(in srgb, var(--p-accent, #38bdf8) 8%, rgba(10, 17, 27, 0.55)));
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 52%, transparent);
      color: #ffffff;
    }
    @media (max-width: 620px) {
      .lp-welcome-grid { grid-template-columns: 1fr; gap: 8px; }
      .lp-choice { padding: 10px 12px; }
      html body #load .load-stage-head { top: 8.5%; }
      html body #load .load-stages { display: none; }
    }

    /* ===== Sélecteur de profil dans #top-tools ===== */
    .profile-wrap { position: relative; display: inline-flex; }
    #btn-profile {
      border-color: rgba(125, 211, 252, 0.42);
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(12, 24, 40, 0.86));
    }
    #profile-menu {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 45;
      width: 288px; padding: 8px; border-radius: 14px;
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.92));
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
      display: flex; flex-direction: column; gap: 4px;
    }
    #profile-menu[hidden] { display: none; }
    .pm-item {
      display: flex; align-items: flex-start; gap: 9px; width: 100%;
      padding: 8px 10px; border-radius: 10px; border: 1px solid transparent;
      background: transparent; color: #eef5fc; text-align: left; cursor: pointer; font: inherit;
      transition: background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .pm-item:hover {
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(255, 255, 255, 0.05));
      border-color: rgba(125, 211, 252, 0.35);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }
    .pm-item.active {
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.24), rgba(14, 165, 233, 0.08));
      border-color: rgba(125, 211, 252, 0.55);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -2px 0 #38bdf8;
    }
    .pm-item b { display: block; font-size: 12px; font-weight: 300; color: #f8fafc; }
    .pm-item small { display: block; font-size: 10.6px; line-height: 1.32; color: rgba(203, 219, 236, 0.78); margin-top: 1px; }

    /* ===== Adaptation de l'interface par profil ===== */
    body[data-profile="touriste"] #sonar-box,
    body[data-profile="touriste"] #btn-cut,
    body[data-profile="touriste"] details[data-sec="donnees"] {
      display: none !important;
    }
    body[data-profile="habitants"] #sonar-box {
      display: none !important;
    }
    body[data-profile="specialistes"] #btn-cut {
      border-color: rgba(251, 191, 36, 0.65);
      background: linear-gradient(135deg, rgba(251, 191, 36, 0.28), rgba(180, 83, 9, 0.18));
      color: #fef3c7;
    }

    /* ===== Hub « Jeux / Animations / Tests » (#project-card) ===== */
    #hub-backdrop {
      position: fixed; inset: 0; z-index: 118;
      background: rgba(4, 9, 17, 0.62);
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    }
    #hub-backdrop[hidden] { display: none; }
    #project-card {
      position: fixed; top: 68px; right: 20px; z-index: 38;
      width: min(404px, calc(100vw - 28px)); max-height: calc(100vh - 130px); overflow-y: auto;
      padding: 16px 18px; border-radius: 8px;
      background:
        radial-gradient(110% 70% at 10% 0%, rgba(192, 132, 252, 0.16), transparent 60%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.92));
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid rgba(192, 132, 252, 0.42);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 24px 56px rgba(0, 0, 0, 0.62);
      color: #eef5fc;
    }
    body.intro #project-card {
      top: 50%; left: 50%; right: auto; transform: translate(-50%, -50%);
      width: min(580px, calc(100vw - 24px)); max-height: min(86vh, 660px); z-index: 120;
    }
    body:not(.intro) #project-card .hub-intro-only { display: none; }
    #project-card[hidden] { display: none; }
    .proj-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
    .proj-head-l { display: flex; align-items: center; gap: 9px; }
    .proj-head-ico {
      width: 28px; height: 28px; border-radius: 6px; display: grid; place-items: center;
      color: #e9d5ff;
      background: linear-gradient(145deg, rgba(192, 132, 252, 0.34), rgba(109, 40, 217, 0.22));
      border: 1px solid rgba(192, 132, 252, 0.55);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24);
    }
    .proj-head h2 { font-size: 15px; font-weight: 300; color: #f8fafc; margin: 0; }
    .proj-close {
      width: 28px; height: 28px; border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.03));
      color: #e2e8f0; cursor: pointer; font-size: 12px; display: grid; place-items: center;
      transition: background 0.18s ease, border-color 0.18s ease;
    }
    .proj-close:hover {
      background: linear-gradient(180deg, rgba(251, 113, 133, 0.26), rgba(251, 113, 133, 0.10));
      border-color: rgba(251, 113, 133, 0.6); color: #ffffff;
    }
    .proj-lead { font-size: 11.8px; line-height: 1.45; color: rgba(203, 219, 236, 0.86); margin: 0 0 12px; }
    .proj-sec { margin-bottom: 12px; }
    .proj-sec h3 {
      font-size: 10.5px; font-weight: 300; letter-spacing: 0.10em; text-transform: uppercase;
      color: rgba(203, 219, 236, 0.78); margin: 0 0 6px;
    }
    .hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 7px; }
    .hub-card-link {
      position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 3px;
      padding: 9px 11px; border-radius: 5px; text-decoration: none; text-align: left; cursor: pointer;
      color: #f8fafc; font: inherit;
      background:
        radial-gradient(120% 100% at 0% 0%, color-mix(in srgb, var(--hc, #38bdf8) 18%, transparent) 0%, transparent 65%),
        linear-gradient(160deg, rgba(255, 255, 255, 0.08) 0%, rgba(8, 15, 26, 0.78) 100%);
      border: 1px solid color-mix(in srgb, var(--hc, #38bdf8) 32%, rgba(255, 255, 255, 0.10));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 14px rgba(0, 0, 0, 0.28);
      transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
    }
    .hub-card-link::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(112deg, transparent 26%, color-mix(in srgb, var(--hc, #38bdf8) 24%, rgba(255, 255, 255, 0.22)) 48%, transparent 70%);
      transform: translateX(-125%); transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .hub-card-link:hover::after { transform: translateX(125%); }
    .hub-card-link:hover {
      transform: translateY(-1px);
      background:
        radial-gradient(130% 120% at 15% 0%, color-mix(in srgb, var(--hc, #38bdf8) 34%, transparent) 0%, transparent 70%),
        linear-gradient(155deg, rgba(28, 46, 70, 0.94) 0%, rgba(10, 19, 34, 0.96) 100%);
      border-color: color-mix(in srgb, var(--hc, #38bdf8) 80%, #ffffff);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), 0 10px 24px -6px color-mix(in srgb, var(--hc, #38bdf8) 42%, transparent);
    }
    .hub-card-link b { font-size: 12.2px; font-weight: 300; color: #ffffff; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .hub-card-link small { font-size: 10.6px; line-height: 1.32; color: rgba(203, 219, 236, 0.80); }
    .hub-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .hub-chip-link {
      padding: 6px 10px; border-radius: 4px; text-decoration: none; cursor: pointer; font: inherit; font-size: 11.2px;
      color: #e2e8f0;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(8, 15, 26, 0.65));
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
      transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .hub-chip-link:hover {
      border-color: rgba(192, 132, 252, 0.72);
      background: radial-gradient(120% 140% at 50% 0%, rgba(192, 132, 252, 0.28), transparent 72%), linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(14, 24, 42, 0.86));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 6px 18px -4px rgba(192, 132, 252, 0.35);
      color: #ffffff;
    }
    .proj-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.09); }
    .hub-enter-btn {
      flex: 1; padding: 9px 14px; border-radius: 4px; font: inherit; font-size: 12.2px; cursor: pointer; color: #ffffff;
      background-image:
        linear-gradient(112deg, transparent 30%, rgba(255, 255, 255, 0.28) 48%, transparent 66%),
        linear-gradient(135deg, #c084fc 0%, #6366f1 50%, #3b0764 100%);
      background-size: 240% 100%, 180% 180%;
      background-position: 130% 0, 0% 50%;
      border: 1px solid rgba(233, 213, 255, 0.65);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.36), 0 8px 22px -4px rgba(192, 132, 252, 0.45);
      transition: background-position 0.4s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;
    }
    .hub-enter-btn:hover {
      background-position: -30% 0, 100% 50%;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.46), 0 12px 28px -4px rgba(192, 132, 252, 0.62);
    }
    @media (max-width: 640px) {
      #project-card,
      body.intro #project-card {
        top: auto; left: 10px; right: 10px; bottom: 10px; transform: none;
        width: auto; max-height: 76vh; border-radius: 8px;
      }
      .hub-grid { grid-template-columns: 1fr; }
    }
  `,document.head.appendChild(e)}var Lt={onEnterLake:null,onStartTour:null};function Rt(){It();let e=document.getElementById(`hub-backdrop`);e||(e=document.createElement(`div`),e.id=`hub-backdrop`,e.hidden=!0,document.body.appendChild(e));let t=document.getElementById(`project-card`);if(!t){let n=Ft(`projet`);t=document.createElement(`aside`),t.id=`project-card`,t.hidden=!0,t.setAttribute(`aria-label`,`Jeux / Animations / Tests`),t.innerHTML=`
      <div class="proj-head">
        <div class="proj-head-l">
          <span class="proj-head-ico" aria-hidden="true">${n.icon}</span>
          <h2>Jeux / Animations / Tests</h2>
        </div>
        <button type="button" class="proj-close" id="proj-close" aria-label="Fermer">✕</button>
      </div>
      <p class="proj-lead">
        Accès direct aux expériences 3D interactives, récits animés, scènes spécialisées et variantes d'interface.
      </p>
      <div class="proj-sec">
        <h3>Jeux &amp; Conduite 3D</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#fbbf24" href="./jeu.html">
            <b>Sanguinet · Exploration &amp; Course <span>→</span></b>
            <small>Circuits Mairie &amp; Grand Tour, trafic et audio</small>
          </a>
          <a class="hub-card-link" style="--hc:#fbbf24" href="./conduire.html">
            <b>Mod Conduite · Carte du Lac <span>→</span></b>
            <small>Conduite libre sur le relief bathymétrique complet</small>
          </a>
          <a class="hub-card-link" style="--hc:#f59e0b" href="./balade.html">
            <b>Route des Lacs · Parallaxe <span>→</span></b>
            <small>Balade sans fin entre pins maritimes et rives</small>
          </a>
        </div>
      </div>
      <div class="proj-sec">
        <h3>Animations &amp; Récits 3D</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#38bdf8" href="./musee.html">
            <b>Histoire 3D · Villages engloutis <span>→</span></b>
            <small>4 000 ans de montée des eaux jusqu’à Sanguinet 2026</small>
          </a>
          <button type="button" class="hub-card-link" id="hub-start-tour" style="--hc:#38bdf8">
            <b>Visite guidée · 7 chapitres <span>→</span></b>
            <small>Survol animé de la fosse centrale au Musée du Lac</small>
          </button>
          <a class="hub-card-link" style="--hc:#34d399" href="./guide.html">
            <b>Station de Terrain · La Gourgue <span>→</span></b>
            <small>Narration 3D au fil du méandre et de la forêt</small>
          </a>
        </div>
      </div>
      <div class="proj-sec">
        <h3>Tests, Scènes &amp; Interfaces</h3>
        <div class="hub-chips">
          <a class="hub-chip-link" href="./intro_lab.html">Labo Intro GPU</a>
          <a class="hub-chip-link" href="./sanguinet.html">Bourg Sanguinet HD</a>
          <a class="hub-chip-link" href="./ports.html">Ports 3D</a>
          <a class="hub-chip-link" href="./caton.html">Plage de Caton</a>
          <a class="hub-chip-link" href="./gourgue.html">Vallée Gourgue</a>
          <button type="button" class="hub-chip-link" data-hub-ui="a">Test UI · A</button>
          <button type="button" class="hub-chip-link" data-hub-ui="b">Test UI · B</button>
          <button type="button" class="hub-chip-link" data-hub-ui="c">Test UI · C</button>
          <button type="button" class="hub-chip-link" data-hub-ui="off">UI Classique</button>
        </div>
      </div>
      <div class="proj-actions hub-intro-only">
        <button type="button" class="hub-enter-btn" id="hub-enter-lake">Explorer la carte 3D du lac →</button>
      </div>
    `,document.body.appendChild(t);let r=()=>{t.hidden=!0,e.hidden=!0};t.querySelector(`#proj-close`)?.addEventListener(`click`,r),e.addEventListener(`click`,r),window.addEventListener(`keydown`,e=>{e.key===`Escape`&&!t.hidden&&document.body.classList.contains(`intro`)&&r()}),t.querySelector(`#hub-enter-lake`)?.addEventListener(`click`,()=>{r(),Lt.onEnterLake?.()}),t.querySelector(`#hub-start-tour`)?.addEventListener(`click`,()=>{r(),document.body.classList.contains(`intro`)?Lt.onStartTour?.():document.getElementById(`btn-tour`)?.click()}),t.querySelectorAll(`[data-hub-ui]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=e.dataset.hubUi;try{t===`off`?localStorage.removeItem(`lac-ui-test`):localStorage.setItem(`lac-ui-test`,t)}catch{}let n=new URL(window.location.href);n.searchParams.set(`ui`,t),window.location.href=n.toString()})})}return{projCard:t,backdrop:e}}function zt(e={}){e.onEnterLake&&(Lt.onEnterLake=e.onEnterLake),e.onStartTour&&(Lt.onStartTour=e.onStartTour);let{projCard:t,backdrop:n}=Rt();return n.hidden=!document.body.classList.contains(`intro`),t.hidden=!1,t}function Bt({$:e,setWaterStyle:t,syncBldg:n,syncSceneryVisibility:r,syncArcheoVisibility:i,updateViewShiftWant:a,requestDataPart:o,onProfileChange:s,showToast:c}){It();let l=`touriste`,{projCard:u,backdrop:d}=Rt(),f=e(`btn-profile`),p=e(`btn-profile-label`),m=e(`profile-menu`),h=[];if(m){m.textContent=``;for(let e of Pt){let t=document.createElement(`button`);t.type=`button`,t.className=`pm-item`,t.dataset.profile=e.id,t.innerHTML=`<span style="font-size:15px;line-height:1.2">${e.icon}</span><span><b>${e.title}</b><small>${e.desc}</small></span>`,t.addEventListener(`click`,()=>{m.hidden=!0,v(e.id,{notify:!0,openProjectCard:e.id===`projet`})}),m.appendChild(t),h.push(t)}}f&&m&&(f.addEventListener(`click`,e=>{e.stopPropagation(),m.hidden=!m.hidden}),window.addEventListener(`click`,()=>{m.hidden||=!0}));let g=(t,n)=>{let r=e(t);r&&(r.checked=!!n)},_=(e,t)=>{let n=document.querySelector(`details.sec[data-sec="${e}"]`);n&&(n.open=!!t)},v=(f,{notify:m=!1,openProjectCard:v=!1}={})=>{let y=Ft(f);l=y.id,document.body.dataset.profile=y.id,p&&(p.textContent=y.short);for(let e of h)e.classList.toggle(`active`,e.dataset.profile===y.id);let b=e(`ui`),x=e(`toggle-ui`);return g(`bldg`,!1),(e=>{b&&(b.classList.toggle(`collapsed`,e),x&&(x.setAttribute(`aria-expanded`,`false`),x.textContent=`⚙ Réglages`),a?.())})(!0),y.id===`touriste`?(t?.(`hybrid`,!0),g(`iso`,!1),g(`archeo`,!0),g(`decor`,!0),g(`roads`,!1),g(`adminborders`,!1),g(`showpoi`,!0),u&&(u.hidden=!0),d&&(d.hidden=!0)):y.id===`habitants`?(t?.(`hybrid`,!0),g(`iso`,!0),g(`archeo`,!1),g(`decor`,!0),g(`roads`,!0),g(`adminborders`,!0),g(`showpoi`,!0),_(`couches`,!0),_(`donnees`,!1),u&&(u.hidden=!0),d&&(d.hidden=!0)):y.id===`specialistes`?(t?.(`bathy`,!0),g(`iso`,!0),g(`archeo`,!0),g(`decor`,!0),g(`roads`,!1),g(`adminborders`,!0),g(`showpoi`,!0),_(`affichage`,!1),_(`couches`,!0),_(`donnees`,!1),o?.(`detail`,!0),u&&(u.hidden=!0),d&&(d.hidden=!0)):y.id===`projet`&&(t?.(`hybrid`,!0),g(`iso`,!0),g(`archeo`,!0),g(`decor`,!0),g(`roads`,!1),g(`adminborders`,!0),g(`showpoi`,!0),_(`couches`,!0),_(`donnees`,!0),o?.(`detail`,!0),u&&(u.hidden=!v),d&&(d.hidden=!v||!document.body.classList.contains(`intro`))),n?.(),i?.(),r?.(!1),s?.(y.id,{notify:m,openProjectCard:v}),m&&c?.(`Mode ${y.title} activé`),y};return{apply:v,getCurrent:()=>l,openProjectCard:()=>{u&&(u.hidden=!1)}}}var Vt={lac:{express:`1,9 Mo`,hd:`+15 Mo HD après la crue`}},Ht=e=>e.toLocaleString(`fr-FR`,{maximumFractionDigits:+(e<10)}),Ut=e=>{e.textContent=``;let t=Ye.map(t=>{let n=document.createElement(`li`);n.className=`lp`;let r=document.createElement(`label`);r.className=`lp-head`;let i=document.createElement(`input`);i.type=`checkbox`,i.addEventListener(`change`,()=>Xe(t.id,i.checked));let a=document.createElement(`span`);a.className=`lp-name`,a.textContent=t.label;let o=document.createElement(`span`);o.className=`lp-size`,o.textContent=`${Ht(t.mo)} Mo`,r.append(i,a,o);let s=document.createElement(`span`);s.className=`lp-desc`,s.textContent=t.detail;let c=document.createElement(`div`);c.className=`lp-track`,c.setAttribute(`role`,`progressbar`),c.setAttribute(`aria-label`,t.label),c.setAttribute(`aria-valuemin`,`0`),c.setAttribute(`aria-valuemax`,`100`);let l=document.createElement(`span`);l.className=`lp-bar`,c.append(l);let u=document.createElement(`span`);u.className=`lp-pct`;let d=document.createElement(`button`);return d.type=`button`,d.textContent=`Réessayer`,d.setAttribute(`aria-label`,`Réessayer : `+t.label),d.onclick=()=>Xe(t.id),n.append(r,s,c,u,d),e.append(n),{p:t,li:n,box:i,bar:l,track:c,pct:u,retry:d}}),n=()=>{for(let{p:e,li:n,box:r,bar:i,track:a,pct:o,retry:s}of t){let t=Je(e.id);s.hidden=t.status!==`error`;let c=Ke(e.id);r.checked=t.wanted||t.status===`done`,r.disabled=!!e.required||t.status!==`idle`,i.style.transform=`scaleX(${t.status===`idle`&&!t.wanted?0:c})`,a.setAttribute(`aria-valuenow`,String(Math.round(c*100))),n.dataset.status=t.status,o.textContent=t.status===`done`?`Chargé`:t.status===`loading`?`${Math.round(c*100)} %`:t.status===`error`?`Échec`:t.wanted?`En attente`:`Non chargé`}};return n(),Be(n),n},Wt=e=>{let t=()=>{let t=0,n=0,r=!1,i=0;for(let e of Ye){let a=Je(e.id);!e.required&&a.wanted&&a.status!==`done`&&(a.status===`error`?i++:(r=!0,t+=a.got,n+=a.total))}e.textContent=[r&&n?`${Math.round(Math.min(.99,t/n)*100)} %`:``,i?`${i} en échec`:``].filter(Boolean).join(` · `)};t(),Be(t)};function Gt(){if(document.getElementById(`hub-load-css`))return;let e=document.createElement(`style`);e.id=`hub-load-css`,e.textContent=`
    html body #load {
      background: #060f1a !important;
      overflow: hidden;
      justify-content: flex-end;
      align-items: center;
      padding: clamp(20px, 4vh, 44px) 16px max(22px, env(safe-area-inset-bottom));
    }
    /* même place et mêmes styles que #intro-title : le titre ne bouge pas quand la vue 3D prend le relais */
    html body #load .load-stage-head {
      position: absolute; left: 50%; top: 12.5%; width: min(92vw, 680px); z-index: 2;
      transform: translate(-50%, -50%);
      text-align: center; pointer-events: none;
      color: #f0f6fc; text-shadow: 0 4px 28px rgba(0, 0, 0, 0.65);
    }
    html body #load #load-box {
      position: relative; z-index: 2; margin-top: auto;
      width: min(560px, calc(100vw - 24px)); padding: 15px 18px; border-radius: 16px;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(22px) saturate(155%); -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid rgba(255, 255, 255, 0.10);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body #load #load-box { overflow-y: auto; overscroll-behavior: contain; }
    html body #load :is(#load-box, #load-box *) { scrollbar-width: thin; scrollbar-color: rgba(186, 230, 253, 0.28) transparent; }
    html body #load #load-box > * { flex-shrink: 0; }
    html body #load.exiting #load-box {
      opacity: 0; transform: translateY(12px) scale(0.985);
    }
    html body #load #load-spin { display: none !important; }
    html body #load .load-stages {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 12px;
      margin: 10px 0 4px; padding: 8px 10px; border-radius: 11px;
      background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06);
      list-style: none; font-size: 11px; line-height: 1.3;
    }
    html body #load .load-st {
      display: flex; align-items: center; gap: 6px; color: rgba(186, 214, 240, 0.48);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    html body #load .load-st-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: rgba(148, 163, 184, 0.35);
    }
    html body #load .load-st[data-s="active"] { color: #e0f2fe; font-weight: 500; }
    html body #load .load-st[data-s="active"] .load-st-dot { background: #38bdf8; }
    html body #load .load-st[data-s="done"] { color: rgba(134, 239, 172, 0.88); }
    html body #load .load-st[data-s="done"] .load-st-dot { background: #4ade80; }
    @media (max-width: 520px) {
      html body #load .load-stages { grid-template-columns: 1fr; }
    }
  `,document.head.appendChild(e)}var Kt=({initialProfile:e=null,autoEnter:t=!1}={})=>{qe(),Gt(),It();let n=document.getElementById(`load`),r=document.getElementById(`load-box`),i=document.getElementById(`load-msg`),a=document.getElementById(`load-pct`),o=document.getElementById(`load-meta`),s=document.getElementById(`load-zones`),c=document.getElementById(`load-master-fill`),l=document.getElementById(`load-pack-summary`),u=document.getElementById(`load-details`),d=document.getElementById(`load-spin`),f=document.getElementById(`load-enter`),p=document.getElementById(`load-note`);Ut(document.getElementById(`load-parts`));let m=document.createElement(`div`);m.className=`load-stage-head`,m.setAttribute(`aria-hidden`,`true`),m.innerHTML=document.getElementById(`intro-title`).innerHTML,n.insertBefore(m,n.firstChild);let h=e&&Pt.some(t=>t.id===e)?e:`touriste`,g=!!t,_=document.createElement(`div`);_.className=`lp-welcome-kicker`,_.innerHTML=`<span>Choisissez votre utilisation du lac</span><span style="opacity:0.72;font-weight:300;letter-spacing:0.04em;text-transform:none">Lac 3D · sans surcharge urbaine</span>`;let v=document.createElement(`div`);v.className=`lp-welcome-grid`,v.setAttribute(`role`,`radiogroup`),v.setAttribute(`aria-label`,`Profil d’utilisation de la carte 3D du lac`);let y=()=>{h=`touriste`;let e=()=>{document.getElementById(`lac-tour`)?.classList.contains(`open`)||document.getElementById(`btn-tour`)?.click()},t=new MutationObserver(()=>{document.body.classList.contains(`intro`)||(t.disconnect(),setTimeout(e,260))});t.observe(document.body,{attributes:!0,attributeFilter:[`class`]}),E?le():(g=!0,i&&(i.textContent=`Ouverture de la visite guidée dès que le lac est prêt…`))},b=[];for(let e of Pt){let t=document.createElement(`button`);t.type=`button`,t.className=`lp-choice${e.id===h?` selected`:``}`,t.style.setProperty(`--p-accent`,e.accent),t.dataset.profile=e.id,t.setAttribute(`role`,`radio`),t.setAttribute(`aria-checked`,String(e.id===h)),t.innerHTML=`
      <div class="lp-choice-head">
        <span class="lp-choice-ico" aria-hidden="true">${e.icon}</span>
        <span class="lp-choice-title">${e.title}</span>
      </div>
      <div class="lp-choice-desc">${e.desc}</div>
      <div class="lp-choice-tags">${e.tags.map(e=>`<span>${e}</span>`).join(``)}</div>
    `,t.addEventListener(`mouseenter`,()=>f?.style.setProperty(`--cta-accent`,e.accent)),t.addEventListener(`mouseleave`,()=>f?.style.setProperty(`--cta-accent`,Ft(h).accent)),t.addEventListener(`click`,()=>{h=e.id;for(let e of b){let t=e.dataset.profile===h;e.classList.toggle(`selected`,t),e.setAttribute(`aria-checked`,String(t))}ae(T),e.id===`projet`?zt({onEnterLake:()=>{E?le():(g=!0,i&&(i.textContent=`${e.title} sélectionné — ouverture dès que le lac est prêt…`))},onStartTour:y}):(g=!0,E?le():i&&(i.textContent=`${e.title} sélectionné — ouverture dès que le lac est prêt…`))}),v.appendChild(t),b.push(t)}r&&(r.insertBefore(v,r.firstChild),r.insertBefore(_,v));let x=[{id:`download`,label:`Bathymétrie & relief IGN`},{id:`terrain`,label:`Maillage 3D & textures GPU`},{id:`buildings`,label:`Bâtiments & archéologie`},{id:`ports`,label:`Ports & plages 3D`},{id:`land`,label:`Routes & forêt des Landes`},{id:`shaders`,label:`Compilation shaders WebGL`}],S=document.createElement(`ul`);S.className=`load-stages`;let C=new Map;for(let e of x){let t=document.createElement(`li`);t.className=`load-st`,t.dataset.s=e.id===`download`?`active`:`pending`,t.innerHTML=`<span class="load-st-dot"></span><span>${e.label}</span>`,S.appendChild(t),C.set(e.id,t)}let w=c?.parentElement;w&&w.parentElement&&w.parentElement.insertBefore(S,w.nextSibling);let T=Qe[0],E=!1,D=null,O=!1,ee=0,k=.03,te=0,ne=`Téléchargement bathymétrie & relief IGN…`,A=!1,re=e=>{k=Math.max(k,Math.min(1,e)),c&&(c.style.transform=`scaleX(${k.toFixed(4)})`),a&&(a.textContent=`${Math.round(k*100)} %`)};re(.03);let ie=(e,t=null,n=null)=>{if(O)return;let r=x.findIndex(t=>t.id===e);r>=0&&(te=Math.max(te,r),x.forEach((e,t)=>{let n=C.get(e.id);n&&(n.dataset.s=t<te?`done`:t===te?`active`:`pending`)})),t&&(ne=t,i&&T.id===`lac`&&!E&&(i.textContent=t)),typeof n==`number`&&re(n)},ae=(e=T)=>{let t=e||T,n=Vt[t.id]||Vt.lac;if(t.id===`lac`){let e=Ft(h);f.style.setProperty(`--cta-accent`,e.accent),f.textContent=E?`Ouvrir · ${e.short}`:`Chargement du lac…`,f.disabled=!E,E&&(i.textContent=`Lac prêt — choisissez un profil ci-dessus`)}else f.style.setProperty(`--cta-accent`,`#38bdf8`),f.textContent=`Ouvrir ${t.short} (${n.express})`,f.disabled=!1,i.textContent=`${t.name} · ${t.sub}`},oe=e=>{O||(O=!0,clearTimeout(ee),window.removeEventListener(`keydown`,ce),n.classList.add(`exiting`),se.accelerateExit(e),setTimeout(()=>{window.location.href=e.href},220))},se=null;try{se=Nt({container:n})}catch{se={setHovered(){},setSelected(){},setProgress(){},accelerateExit(){},getCameraState:()=>null,freeze(){},dispose(){}}}s&&(s.hidden=!0),u&&u.addEventListener(`toggle`,()=>{A=u.open,A?(clearTimeout(ee),ee=0):E&&!O&&(ee=setTimeout(le,450))});let ce=e=>{O||e.target.closest?.(`button,input,summary,a,select,textarea`)||(e.key===`Enter`||e.key===` `)&&(T.id===`lac`?E&&(e.preventDefault(),le()):(e.preventDefault(),oe(T)))};window.addEventListener(`keydown`,ce);let le=()=>{O||(T.id===`lac`?E&&(O=!0,clearTimeout(ee),window.removeEventListener(`keydown`,ce),n.classList.add(`exiting`),se.accelerateExit(null),setTimeout(()=>{let e=se.getCameraState?se.getCameraState():null;se.freeze&&se.freeze(),D(e,h),setTimeout(()=>{se.dispose&&se.dispose()},820)},16)):oe(T))};f.addEventListener(`click`,le);let ue=()=>{if(O)return;let e=Je(`base`),t=Ke(`base`);if(l){let e=Ye.filter(e=>Je(e.id).wanted||e.required),t=e.filter(e=>Je(e.id).status===`done`).length;l.textContent=`${t}/${e.length} couches`}if(o&&(o.textContent=`${Ht(e.got/1e6)} / ${Ht(Math.max(e.total,22e5)/1e6)} Mo`),!E)te===0?(re(.03+t*.32),T.id===`lac`&&(i.textContent=`Téléchargement données (${Ht(e.got/1e6)} Mo) — bathymétrie, relief & bâtiments…`)):T.id===`lac`&&i&&(i.textContent=ne);else{for(let e of x){let t=C.get(e.id);t&&(t.dataset.s=`done`)}re(1),ae(T),g&&!A&&!ee&&(ee=setTimeout(le,180))}},de=Be(ue);return ue(),{setStage:ie,showDownloadError(){de(),window.removeEventListener(`keydown`,ce),f.removeEventListener(`click`,le),i.textContent=`Les données du lac n’ont pas pu être chargées.`,d&&(d.hidden=!0),f.disabled=!1,f.textContent=`Réessayer`,f.onclick=()=>window.location.reload()},sceneReady(e){E=!0,D=e,d&&(d.hidden=!0),f.classList.add(`ready`),p&&(p.hidden=Ge()),ae(T),ue()}}},qt={base:`base-10m.bin`,detail:`bathy-5m.bin`,sang:`ortho-sanguinet`,decor:`decor-3d-hd.glb`,photo:`ortho-lac-hd`,nord:`ortho-cazaux`,sud:`ortho-navarrosse`},Jt=(e,t)=>e.length>=t?e.slice(0,t):e+` `.repeat(t-e.length),Yt=(e,t)=>e.length>=t?e:` `.repeat(t-e.length)+e,Xt=e=>`${(e/1e6).toFixed(1)} Mo`,Zt=()=>{let e=new Date;return`${String(e.getHours()).padStart(2,`0`)}:${String(e.getMinutes()).padStart(2,`0`)}:${String(e.getSeconds()).padStart(2,`0`)}`};function Qt(e,t=10){let n=Math.max(0,Math.min(t,Math.round(e*t)));return`█`.repeat(n)+`░`.repeat(t-n)}function $t(){if(document.getElementById(`ps-console-css`))return;let e=document.createElement(`style`);e.id=`ps-console-css`,e.textContent=`
    #ps-console {
      position: fixed;
      left: 14px;
      bottom: 64px;
      z-index: 23;
      width: min(236px, calc(100vw - 24px));
      border-radius: 9px;
      overflow: hidden;
      background: rgba(8, 15, 25, 0.62);
      backdrop-filter: blur(14px) saturate(135%);
      -webkit-backdrop-filter: blur(14px) saturate(135%);
      border: 1px solid rgba(148, 197, 255, 0.14);
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
      font-family: "Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, monospace;
      color: rgba(226, 241, 255, 0.88);
      opacity: 0.78;
      transition: left 0.22s ease, opacity 0.18s ease, width 0.2s ease, background 0.18s ease;
      user-select: text;
    }
    #ps-console:hover,
    #ps-console:focus-within {
      opacity: 1;
      background: rgba(8, 15, 25, 0.78);
      border-color: rgba(148, 197, 255, 0.24);
    }
    #ps-console.minimized {
      width: auto;
      max-width: min(224px, calc(100vw - 24px));
      border-radius: 999px;
    }
    body.intro #ps-console,
    body.tour-on #ps-console {
      opacity: 0;
      pointer-events: none;
    }
    #ps-console.hidden {
      display: none !important;
    }
    /* Décale proprement la console quand le panneau #ui de gauche est ouvert : zéro superposition */
    body:has(#ui:not(.collapsed)) #ps-console {
      left: 294px;
    }
    .ps-titlebar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 7px 4px 8px;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(148, 197, 255, 0.10);
      user-select: none;
      cursor: pointer;
    }
    #ps-console.minimized .ps-titlebar {
      border-bottom: none;
      padding: 3px 6px 3px 9px;
    }
    .ps-title-left {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .ps-badge-ico {
      color: rgba(125, 211, 252, 0.85);
      font-size: 9px;
      letter-spacing: -0.02em;
      flex-shrink: 0;
    }
    .ps-title-txt {
      font-size: 9px;
      color: rgba(203, 219, 236, 0.74);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #ps-console.minimized .ps-title-txt {
      display: none;
    }
    .ps-status-pill {
      padding: 1px 5px;
      border-radius: 999px;
      font-size: 8.5px;
      background: rgba(52, 211, 153, 0.10);
      border: 1px solid rgba(52, 211, 153, 0.24);
      color: rgba(110, 231, 183, 0.90);
      white-space: nowrap;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    .ps-status-pill.dl {
      background: rgba(56, 189, 248, 0.14);
      border-color: rgba(56, 189, 248, 0.36);
      color: #bae6fd;
    }
    .ps-win-btns {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .ps-wbtn {
      width: 17px;
      height: 16px;
      border-radius: 4px;
      border: none;
      background: transparent;
      color: rgba(203, 219, 236, 0.62);
      font: inherit;
      font-size: 9.5px;
      line-height: 1;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .ps-wbtn:hover { background: rgba(255, 255, 255, 0.10); color: #fff; }
    .ps-wbtn:focus-visible { outline: 2px solid #38bdf8; outline-offset: 1px; }

    .ps-body {
      padding: 5px 7px 6px;
      font-size: 8.8px;
      line-height: 1.32;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #ps-console.minimized .ps-body { display: none; }

    .ps-sec-head {
      display: flex;
      justify-content: space-between;
      font-size: 8.2px;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: rgba(148, 197, 238, 0.56);
      border-bottom: 1px solid rgba(148, 197, 255, 0.09);
      padding-bottom: 2px;
    }
    .ps-dl-list {
      display: flex;
      flex-direction: column;
      gap: 1px;
      white-space: pre;
      font-variant-numeric: tabular-nums;
      max-height: 76px;
      overflow-y: auto;
      --scrollbar-thumb: rgba(148, 184, 224, 0.45);
      --scrollbar-track: transparent;
      scrollbar-width: thin;
      scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
    }
    .ps-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
    .ps-tag-ok { color: rgba(52, 211, 153, 0.85); }
    .ps-tag-dl { color: #38bdf8; }
    .ps-tag-wait { color: #fbbf24; }
    .ps-tag-err { color: #f87171; }
    .ps-tag-idle { color: rgba(148, 163, 184, 0.50); }
    .ps-bar-txt { color: rgba(56, 189, 248, 0.82); }
    .ps-bar-done { color: rgba(52, 211, 153, 0.72); }
    .ps-dim { color: rgba(186, 214, 240, 0.54); }

    .ps-tech {
      padding: 4px 6px;
      border-radius: 5px;
      background: rgba(0, 10, 22, 0.34);
      border: 1px solid rgba(148, 197, 255, 0.09);
      white-space: pre-wrap;
      font-variant-numeric: tabular-nums;
      color: rgba(219, 234, 254, 0.84);
      font-size: 8.6px;
      line-height: 1.38;
    }
    .ps-tech b { color: rgba(125, 211, 252, 0.88); font-weight: 400 !important; }
    .ps-tech em { font-style: normal; color: rgba(110, 231, 183, 0.88); }

    .ps-log {
      font-size: 8.2px;
      color: rgba(186, 230, 253, 0.58);
      border-top: 1px solid rgba(148, 197, 255, 0.08);
      padding-top: 3px;
      max-height: 15px;
      overflow: hidden;
    }
    .ps-log-line {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    @media (max-width: 720px) {
      #ps-console {
        left: 10px !important;
        bottom: 58px;
      }
    }
  `,document.head.appendChild(e)}function en({toggleBtn:e,getProfileLabel:t,getWaterNgf:n}={}){$t();let r=document.createElement(`section`);r.id=`ps-console`,r.className=`minimized`,r.setAttribute(`aria-label`,`Console technique PowerShell`),r.innerHTML=`
    <div class="ps-titlebar" title="Cliquer pour déplier ou réduire la télémétrie">
      <div class="ps-title-left">
        <span class="ps-badge-ico" aria-hidden="true">&gt;_</span>
        <span class="ps-title-txt">Télémétrie</span>
      </div>
      <span class="ps-status-pill" id="ps-pill">PRÊT</span>
      <div class="ps-win-btns">
        <button type="button" class="ps-wbtn" id="ps-min" title="Déplier / réduire" aria-label="Déplier la console">+</button>
        <button type="button" class="ps-wbtn" id="ps-close" title="Masquer (rouvrir avec >_ PS)" aria-label="Masquer la console">✕</button>
      </div>
    </div>
    <div class="ps-body">
      <div class="ps-sec-head"><span>Couches</span><span id="ps-dl-sum">0.0 Mo</span></div>
      <div class="ps-dl-list" id="ps-dl-list"></div>
      <div class="ps-sec-head"><span>WebGL</span><span id="ps-fps-tag">-- FPS</span></div>
      <div class="ps-tech" id="ps-tech">Initialisation…</div>
      <div class="ps-log" id="ps-log"></div>
    </div>
  `,document.body.appendChild(r);let i=r.querySelector(`.ps-titlebar`),a=r.querySelector(`#ps-pill`),o=r.querySelector(`#ps-dl-sum`),s=r.querySelector(`#ps-dl-list`),c=r.querySelector(`#ps-fps-tag`),l=r.querySelector(`#ps-tech`),u=r.querySelector(`#ps-log`),d=r.querySelector(`#ps-min`),f=r.querySelector(`#ps-close`),p=[],m=new Map,h=e=>{p.push(`${Zt()} ${e}`),p.length>1&&p.shift(),u.replaceChildren();for(let e of p){let t=document.createElement(`div`);t.className=`ps-log-line`,t.textContent=e,u.appendChild(t)}};h(`WebGL2 prêt · IGN LiDAR HD`);let g=()=>{if(!e)return;let t=!r.classList.contains(`hidden`);e.classList.toggle(`active`,t),e.setAttribute(`aria-pressed`,String(t))},_=()=>{let e=r.classList.toggle(`minimized`);d.textContent=e?`+`:`−`,d.setAttribute(`aria-label`,e?`Déplier la console`:`Réduire la console`)};d.addEventListener(`click`,e=>{e.stopPropagation(),_()}),i.addEventListener(`click`,e=>{e.target.closest(`button`)||_()}),f.addEventListener(`click`,e=>{e.stopPropagation(),r.classList.add(`hidden`),g()}),e&&(e.addEventListener(`click`,()=>{r.classList.contains(`hidden`)?(r.classList.remove(`hidden`,`minimized`),d.textContent=`−`):r.classList.contains(`minimized`)?(r.classList.remove(`minimized`),d.textContent=`−`):r.classList.add(`hidden`),g()}),g());let v=0,y=()=>{let e=0,t=0,n=0;v=0;let r=[];for(let i of Ye){let a=Je(i.id);if(m.get(i.id)!==a.status&&(m.set(i.id,a.status),a.status===`loading`?h(`GET /data/${qt[i.id]||i.id}…`):a.status===`done`?h(`OK  ${qt[i.id]||i.id} (${Xt(Math.max(a.got,i.mo*1e6))})`):a.status===`error`&&h(`ERR ${qt[i.id]||i.id} (échec réseau)`)),!i.required&&!a.wanted&&a.status===`idle`)continue;n++,a.status===`done`&&t++,a.status===`loading`&&v++;let o=a.status===`done`?Math.max(a.got,i.mo*1e6):a.got;e+=o;let s=Ke(i.id),c=Jt((qt[i.id]||i.id).replace(/\.(bin|glb)$/,``),12),l=`ps-tag-idle`,u=`·`;a.status===`done`?(l=`ps-tag-ok`,u=`✓`):a.status===`loading`?(l=`ps-tag-dl`,u=`↓`):a.status===`error`?(l=`ps-tag-err`,u=`!`):a.wanted&&(l=`ps-tag-wait`,u=`…`);let d=a.status===`done`?`ps-bar-done`:`ps-bar-txt`;r.push(`<div class="ps-row"><span><span class="${l}">${u}</span> ${c}</span><span><span class="${d}">${Qt(s,5)}</span> <span class="ps-dim">${Yt(Xt(o),6)}</span></span></div>`)}s.innerHTML=r.join(``),o.textContent=`${t}/${n} · ${Xt(e)}`,v>0?(a.textContent=`DL ${t}/${n}`,a.classList.add(`dl`)):(a.textContent=`HD ${t}/${n}`,a.classList.remove(`dl`))};Be(y),y();let b=0,x=0,S=performance.now();return{el:r,tick:(e,i,o,s,u)=>{b++,x+=e;let d=performance.now(),f=d-S;if(f<500)return;let p=Math.round(b*1e3/f),m=(x/Math.max(b,1)).toFixed(1);if(b=0,x=0,S=d,r.classList.contains(`hidden`)||(c.textContent=`${p} FPS · ${m} ms${s?``:` veille`}`,v===0&&(a.textContent=`${p} FPS`),r.classList.contains(`minimized`)))return;let h=i.info.render,g=i.info.memory;o?.pixelRatio?o.pixelRatio.toFixed(2):window.devicePixelRatio.toFixed(2);let _=i.domElement.width,y=i.domElement.height,C=u?Math.round(u.y):0;t?t():document.body.dataset.profile;let w=(n?n():`20,70 m`).replace(/\s*NGF$/i,``).trim();document.getElementById(`read`)?.textContent?.trim(),l.innerHTML=`<b>GPU</b> ${h.calls} draws · ${(h.triangles/1e3).toFixed(0)}k tri · ${g.textures} tex\n<b>VUE</b> ${_}×${y} · Alt ${C} m · <em>${w}</em>`},log:h,show(){r.classList.remove(`hidden`),g()},hide(){r.classList.add(`hidden`),g()}}}var tn=50,nn=[{id:`lac`,start:0,end:7,shortLabel:`Le grand lac`,accent:`#38bdf8`,kicker:`Vue d’ensemble · Landes & Gironde`,title:`Le deuxième plus grand lac d’eau douce de France`,desc:`Retenu derrière le cordon dunaire atlantique, le lac de Cazaux-Sanguinet couvre 5 800 hectares entre forêt landaise et océan. Cette carte 3D réunit le relief LiDAR HD de l’IGN et la bathymétrie complète du bassin.`,metrics:[{to:5800,suffix:` ha`,label:`Surface en eau`},{value:`20,70 m NGF`,label:`Niveau réel`},{value:`5 m`,label:`Maille du fond`}],links:[],chips:[]},{id:`fosse`,start:7,end:14,shortLabel:`La fosse · 21,6 m`,accent:`#38bdf8`,kicker:`Bathymétrie & Clarté`,title:`Des plages en pente douce jusqu’à la fosse de 21,6 m`,desc:`À l’est, les plages descendent en pente très douce ; vers l’ouest, le fond plonge jusqu’à 21,6 m au pied des dunes littorales. L’éclairage sous-marin révèle cette dissymétrie naturelle.`,liveGauge:{label:`Clarté de l’eau`,tone:`#38bdf8`},metrics:[],links:[],chips:[]},{id:`gourgue`,start:14,end:21.5,shortLabel:`Vallée noyée`,accent:`#fb923c`,kicker:`Simulation du niveau NGF`,title:`Sous le lac : l’ancienne vallée de la Gourgue`,desc:`En abaissant virtuellement le plan d’eau sous sa cote réelle de 20,70 m NGF, le lit sinueux de l’ancienne rivière Gourgue réapparaît. Le barrage éolien des dunes a lentement ennoyé toute la vallée.`,liveGauge:{label:`Niveau d’eau simulé`,tone:`#fb923c`},metrics:[],links:[],chips:[]},{id:`archeo`,start:21.5,end:30,shortLabel:`5 villages CRESS`,accent:`#fbbf24`,kicker:`Archéologie subaquatique · CRESS`,title:`Cinq villages engloutis sur 3 800 ans`,desc:`Plus un site est profond, plus il est ancien : Matocq (13 m, âge du Bronze), Put Blanc et ses 23 pirogues (12 m), La Forêt (10 m), l’enceinte de L’Estey du Large (7 m) et le temple gallo-romain de Losa (4 m).`,metrics:[],links:[{label:`Ouvrir l’animation Histoire 3D (3 800 ans) →`,href:`./musee.html`,primary:!0}],chips:[]},{id:`baie`,start:30,end:37,shortLabel:`Baie & ports`,accent:`#2dd4bf`,kicker:`Littoral & Maquettes LiDAR 3 m`,title:`La baie de Sanguinet, ses plages et ses trois ports`,desc:`Les hauts-fonds de sable clair relient la plage de Caton aux ports de Beau-Rivage, du Pavillon et de l’Estey. Chaque secteur dispose d’une maquette 3D en coupe dédiée.`,metrics:[],links:[{label:`Baie de Sanguinet →`,href:`./sanguinet.html`},{label:`Plage de Caton →`,href:`./caton.html`},{label:`Les 6 ports →`,href:`./ports.html`}],chips:[]},{id:`bourg`,start:37,end:43.5,shortLabel:`Bourg & Musée`,accent:`#34d399`,kicker:`Bourg 3D & Patrimoine`,title:`Le centre-bourg de Sanguinet et le Musée du Lac`,desc:`Sur le plateau oriental s’étend le bourg actuel : Place de la Mairie, Musée du Lac abritant les collections du CRESS, Église Saint-Sauveur, Café du Lac, voirie et plus de 7 700 bâtiments.`,metrics:[{to:7739,suffix:``,label:`Bâtiments IGN`},{to:23788,suffix:``,label:`Arbres LiDAR`},{to:39,suffix:``,label:`Pirogues recensées`}],links:[{label:`Musée · Histoire 3D →`,href:`./musee.html`,primary:!0},{label:`Parcourir Sanguinet →`,href:`./jeu.html`}],chips:[]},{id:`outils`,start:43.5,end:50,shortLabel:`Explorer`,accent:`#38bdf8`,kicker:`Outils d’analyse & Navigation libre`,title:`Explorer et mesurer le lac librement`,desc:`Survolez l’eau pour sonder la profondeur exacte, tracez une coupe entre deux rives, modifiez la cote NGF ou cliquez sur un lieu pour ouvrir sa fiche.`,metrics:[],links:[],chips:[`Sondeur temps réel`,`Outil Coupe 2D`,`Curseur NGF & Ères`,`Fiches Archéo CRESS`]}],rn={lac:[{label:`Baie de Sanguinet`,sub:`Est`,x:4200,y:12,z:-820},{label:`Fosse centrale`,sub:`21,6 m`,x:-3498,y:12,z:-1097},{label:`Plage de Cazaux`,sub:`Nord`,x:-808,y:12,z:-4911},{label:`Port de Navarrosse`,sub:`Sud`,x:-3308,y:12,z:4897}],fosse:[{label:`Fosse centrale`,sub:`21,6 m`,x:-3498,y:6,z:-1097},{label:`Embouchure de la Gourgue`,sub:`15 m`,x:950,y:6,z:-1480}],gourgue:[{label:`Vallée noyée de la Gourgue`,sub:`Talweg`,x:2150,y:-4,z:-1310}],archeo:[{label:`Matocq`,sub:`13 m · Bronze`,x:1200,y:-13,z:-1500},{label:`Put Blanc`,sub:`12 m · 23 pirogues`,x:1850,y:-12,z:-1440},{label:`La Forêt`,sub:`10 m · Âges du Fer`,x:2500,y:-10,z:-1180},{label:`L’Estey du Large`,sub:`7 m · Enceinte`,x:3150,y:-7,z:-985},{label:`Losa`,sub:`4 m · Fanum & Ponts`,x:4225,y:-4,z:-990}],baie:[{label:`Plage de Caton`,sub:`Hauts-fonds`,x:4640,y:12,z:-1410},{label:`Port de Beau-Rivage`,sub:`Sud-est`,x:4985,y:12,z:-765},{label:`Halte du Pavillon`,sub:`Voile`,x:4195,y:12,z:-670},{label:`Port de l’Estey`,sub:`Nord`,x:2875,y:12,z:-105}],bourg:[{label:`Musée du Lac`,sub:`112 Pl. Mairie`,x:4973.3,y:14,z:-212.8},{label:`Mairie de Sanguinet`,sub:`Bourg`,x:4905.4,y:14,z:-328.2},{label:`Café du Lac`,sub:`Place Mairie`,x:4963,y:12,z:-306},{label:`Église Saint-Sauveur`,sub:`Centre`,x:5129.5,y:16,z:-486.7}],outils:[]},an=[{t:0,pos:new A(6480,1220,-960),tgt:new A(3600,0,-1050)},{t:7,pos:new A(4650,1220,420),tgt:new A(1850,0,-980)},{t:14,pos:new A(1850,1180,1450),tgt:new A(-1650,-14,-1050)},{t:21.5,pos:new A(2480,680,-180),tgt:new A(2250,-10,-1260)},{t:25.8,pos:new A(2520,235,-660),tgt:new A(2850,-8,-1060)},{t:30,pos:new A(3960,195,-650),tgt:new A(4225,-4,-990)},{t:33.5,pos:new A(3780,430,-1520),tgt:new A(4520,0,-920)},{t:37,pos:new A(4520,280,-1040),tgt:new A(4760,4,-640)},{t:43.5,pos:new A(4785,108,-430),tgt:new A(4960,14,-255)},{t:50,pos:new A(6480,1220,-960),tgt:new A(3600,0,-1050)}];function on(e,t,n,r){if(t<=e[0].t)return r.copy(e[0][n]);let i=e.length-1;if(t>=e[i].t)return r.copy(e[i][n]);let a=0;for(;a<i-1&&t>e[a+1].t;)a++;let o=e[a][n],s=e[a+1][n],c=(t-e[a].t)/Math.max(.001,e[a+1].t-e[a].t),l=c*c*c*(c*(c*6-15)+10);return r.lerpVectors(o,s,l)}var sn=(e,t=0)=>e.toLocaleString(`fr-FR`,{minimumFractionDigits:t,maximumFractionDigits:t}),cn=({camera:e,controls:t,sampleGroundYAt:n,setWaterStyle:r,getWaterStyle:i,applyHour:a,getHour:o,setClarity:s,getClarity:c,setWire:l,getWire:u,setPhotoLandFast:d,getPhotoLand:f,setExagBoost:p,setExagDiscrete:m,getExag:h,setLakeOnly:g,getLakeOnly:_,setDryLakeFast:v,setSceneDecorVisible:y,setWaterLevelFast:b,restoreWaterLevel:x,getNgf:S,refNgf:w=20.7,setFillGlow:T,onTourToggle:E})=>{let D=e=>document.getElementById(e),O=D(`btn-tour`);if(!O)return{isActive:()=>!1,start:()=>{},step:()=>!1};let ee=document.createElement(`style`);ee.textContent=`
    #lac-tour {
      --lt-accent: #38bdf8;
      --lt-glass: var(--glass-bg, rgba(10, 17, 27, 0.72));
      --lt-glass-strong: var(--glass-bg-strong, rgba(10, 17, 27, 0.84));
      --lt-ring: 0 0 0 1px rgba(255, 255, 255, 0.10);
      --lt-text: var(--text, #eef5fc);
      --lt-muted: var(--muted, rgba(203, 219, 236, 0.85));
      --lt-font-ui: var(--font-ui, "IBM Plex Sans Variable", "IBM Plex Sans", -apple-system, "Segoe UI", system-ui, sans-serif);
      --lt-font-num: var(--font-num, "Geist Mono Variable", "Geist Mono", ui-monospace, monospace);
      position: fixed; inset: 0; z-index: 45; pointer-events: none;
      display: none; overflow: hidden;
      font-family: var(--lt-font-ui);
      font-weight: 300;
      font-synthesis-weight: none;
      color: var(--lt-text);
    }
    #lac-tour *, #lac-tour *::before, #lac-tour *::after {
      box-sizing: border-box;
      font-weight: 300 !important;
      font-synthesis-weight: none;
    }
    #lac-tour.open { display: block; }

    /* Masquage propre des interfaces de fond (version normale + ?ui=a|b|c), #src reste TOUJOURS visible */
    body.tour-on :is(
      #ui, #top-tools, #pois, #probe-tip, #hud-left, #quick-dock,
      #sonar-box, #zone-map-card, #archeo-card, #profile-box, #app-toast,
      #ui-a-headbar, #ui-a-toggle,
      #ui-b-title, #ui-b-rail, #ui-b-ruler,
      #ui-c-title, #ui-c-sub, #ui-c-dock
    ),
    body.tour-on #bottom-bar > :not(#src) {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    html:not(#_a) body.tour-on:not(#_b) #bottom-bar {
      display: flex !important;
      visibility: visible !important;
      opacity: 1 !important;
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      pointer-events: none !important;
    }
    html:not(#_a) body.tour-on:not(#_b) #src {
      display: inline-block !important;
      visibility: visible !important;
      opacity: 1 !important;
      position: fixed !important;
      left: auto !important;
      top: auto !important;
      transform: none !important;
      right: 20px !important;
      bottom: 108px !important;
      z-index: 48 !important;
      pointer-events: auto !important;
    }

    .lt-vignette {
      position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(ellipse at 50% 48%, transparent 58%, rgba(4, 10, 20, 0.36) 100%);
    }

    /* 1. En-tête compact en haut */
    #lt-topbar {
      position: fixed; top: 16px; left: 20px; right: 20px; z-index: 47;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      pointer-events: none;
    }
    .lt-top-grp { display: flex; align-items: center; gap: 8px; pointer-events: auto; }
    .lt-brand {
      display: flex; flex-direction: column; gap: 1px;
      padding: 6px 12px; border-radius: 6px;
      background: var(--lt-glass); box-shadow: var(--lt-ring), 0 10px 26px rgba(0, 0, 0, 0.26);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    }
    .lt-brand-kicker { font-size: 10.5px; color: var(--lt-muted); letter-spacing: 0.02em; }
    .lt-brand-name { font-size: 14px; color: var(--lt-text); }

    .lt-top-btn {
      display: inline-flex; align-items: center; gap: 6px;
      height: 34px; padding: 0 12px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.11), rgba(4, 10, 20, 0.42)), var(--lt-glass);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), var(--lt-ring), 0 8px 20px rgba(0, 0, 0, 0.26);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      color: var(--lt-text); font-family: inherit; font-size: 12px;
      cursor: pointer; white-space: nowrap;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-top-btn:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 28%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.65)), var(--lt-glass-strong);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 0 0 1px var(--lt-accent), 0 10px 24px -4px color-mix(in srgb, var(--lt-accent) 38%, transparent);
      color: #ffffff;
    }
    .lt-top-btn.close { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -2px 0 var(--lt-accent), var(--lt-ring); }

    /* Repères 3D sobres style Maquette A (profondeur positive, aucun chevauchement) */
    #lt-pins { position: absolute; inset: 0; z-index: 44; pointer-events: none; overflow: hidden; }
    .lt-pin {
      position: absolute; left: 0; top: 0; display: none; align-items: center; gap: 6px;
      height: 24px; padding: 0 10px 0 8px; border-radius: 3px;
      background: var(--lt-glass-strong);
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--lt-accent) 48%, rgba(255, 255, 255, 0.14)), 0 6px 18px rgba(0, 0, 0, 0.34);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
      color: var(--lt-text); font-size: 11.5px; white-space: nowrap; will-change: translate;
    }
    .lt-pin-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: var(--lt-accent);
    }
    .lt-pin::after {
      content: ''; position: absolute; left: 50%; bottom: -8px; transform: translateX(-50%);
      width: 1px; height: 8px; background: rgba(255, 255, 255, 0.45);
    }
    .lt-pin-sub {
      font-family: var(--lt-font-num); font-size: 10.5px; color: var(--lt-muted);
      font-variant-numeric: tabular-nums;
    }

    /* 2. Carte narrative unifiée en bas à gauche */
    #lt-card {
      position: fixed; left: 20px; bottom: 108px; z-index: 47;
      width: min(404px, calc(100vw - 40px));
      padding: 14px 16px; border-radius: 6px;
      background: var(--lt-glass-strong);
      backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
      box-shadow: var(--lt-ring), 0 18px 46px rgba(0, 0, 0, 0.38);
      display: flex; flex-direction: column; gap: 10px;
      pointer-events: auto;
    }
    .lt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .lt-head-l { display: flex; align-items: center; gap: 8px; min-width: 0; }
    #lt-badge {
      padding: 2px 7px; border-radius: 2px;
      font-family: var(--lt-font-num); font-size: 10.5px; font-variant-numeric: tabular-nums;
      background: color-mix(in srgb, var(--lt-accent) 18%, transparent);
      color: color-mix(in srgb, var(--lt-accent) 65%, #ffffff);
      white-space: nowrap;
    }
    #lt-kicker {
      font-size: 11.5px; color: var(--lt-muted);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    #lt-clock {
      font-family: var(--lt-font-num); font-size: 11.5px; color: var(--lt-muted);
      font-variant-numeric: tabular-nums; white-space: nowrap;
    }

    #lt-title { font-size: 17px; line-height: 1.26; color: #ffffff; margin: 0; }
    #lt-desc { font-size: 12.5px; line-height: 1.48; color: rgba(226, 232, 240, 0.92); margin: 0; }

    /* Jauge en direct (chapitres Clarté & Simulation NGF) */
    #lt-gauge {
      display: none; flex-direction: column; gap: 6px;
      padding: 9px 11px; border-radius: 4px;
      background: rgba(255, 255, 255, 0.04); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
    }
    #lt-gauge.show { display: flex; }
    .lt-gauge-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 11.5px; }
    #lt-gauge-lbl { color: var(--lt-muted); }
    #lt-gauge-val { font-family: var(--lt-font-num); font-size: 12.5px; color: var(--lt-accent); font-variant-numeric: tabular-nums; }
    .lt-gauge-track { width: 100%; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
    #lt-gauge-fill {
      width: 100%; height: 100%; transform-origin: left center; transform: scaleX(0);
      background: var(--lt-accent); will-change: transform;
    }

    /* Indicateurs chiffrés sobres */
    #lt-metrics { display: none; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    #lt-metrics.show { display: grid; }
    .lt-metric {
      padding: 7px 9px; border-radius: 4px;
      background: rgba(255, 255, 255, 0.04); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
      display: flex; flex-direction: column; gap: 2px;
    }
    .lt-metric-val { font-family: var(--lt-font-num); font-size: 13px; color: #ffffff; font-variant-numeric: tabular-nums; }
    .lt-metric-lbl { font-size: 10.5px; color: var(--lt-muted); }

    /* Puces & liens d'action contextuels */
    #lt-chips { display: none; flex-wrap: wrap; gap: 6px; }
    #lt-chips.show { display: flex; }
    .lt-chip {
      padding: 4px 9px; border-radius: 3px; font-size: 11px;
      background: rgba(255, 255, 255, 0.05); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
      color: var(--lt-text);
    }

    #lt-links { display: none; flex-wrap: wrap; gap: 6px; }
    #lt-links.show { display: flex; }
    .lt-link {
      display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.10), rgba(4, 10, 20, 0.38));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.11);
      color: var(--lt-text); text-decoration: none; font-size: 11.5px;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-link:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 30%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.55));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px var(--lt-accent), 0 6px 16px -4px color-mix(in srgb, var(--lt-accent) 38%, transparent);
      color: #ffffff;
    }
    .lt-link.primary {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 34%, transparent), color-mix(in srgb, var(--lt-accent) 14%, rgba(6, 15, 28, 0.65)));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 55%, transparent);
      color: #ffffff;
    }

    /* Contrôles de chapitre en bas de carte */
    .lt-nav {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .lt-nav-grp { display: flex; gap: 5px; }
    .lt-btn {
      height: 30px; padding: 0 11px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.10), rgba(4, 10, 20, 0.36));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.09);
      color: var(--lt-text);
      font-family: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-btn:hover:not(:disabled) {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 28%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.55));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 0 0 1px var(--lt-accent), 0 6px 16px -4px color-mix(in srgb, var(--lt-accent) 36%, transparent);
      color: #ffffff;
    }
    .lt-btn:disabled { opacity: 0.36; cursor: default; }
    .lt-btn.primary {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 44%, #0284c7), color-mix(in srgb, var(--lt-accent) 22%, #082f49));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 65%, #ffffff);
      color: #ffffff;
    }
    .lt-btn.primary:hover {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 62%, #38bdf8), color-mix(in srgb, var(--lt-accent) 32%, #0369a1));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 0 0 1px #ffffff, 0 8px 20px -4px color-mix(in srgb, var(--lt-accent) 50%, transparent);
    }

    /* 3. Frise basse des 7 chapitres */
    #lt-dock {
      position: fixed; left: 20px; right: 20px; bottom: 16px; z-index: 47;
      padding: 8px 10px; border-radius: 6px;
      background: var(--lt-glass-strong);
      backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
      box-shadow: var(--lt-ring), 0 16px 40px rgba(0, 0, 0, 0.36);
      pointer-events: auto;
    }
    .lt-ep-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
    .lt-ep {
      position: relative; padding: 7px 9px 10px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(4, 10, 20, 0.25));
      color: var(--lt-muted);
      font-family: inherit; text-align: left; cursor: pointer; overflow: hidden;
      display: flex; flex-direction: column; gap: 2px;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-ep:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 22%, transparent), transparent 70%), rgba(255, 255, 255, 0.10);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 45%, transparent);
      color: #ffffff;
    }
    .lt-ep.active {
      background: linear-gradient(180deg, color-mix(in srgb, var(--lt-accent) 22%, rgba(255, 255, 255, 0.08)), rgba(6, 15, 28, 0.48));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -2px 0 var(--lt-accent);
      color: #ffffff;
    }
    .lt-ep-n { font-family: var(--lt-font-num); font-size: 10.5px; color: var(--lt-accent); font-variant-numeric: tabular-nums; }
    .lt-ep-t { font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: inherit; }
    .lt-ep-bar {
      position: absolute; left: 0; right: 0; bottom: 0; height: 2px;
      background: var(--lt-accent); transform-origin: left center; transform: scaleX(0);
      opacity: 0.72; will-change: transform;
    }
    .lt-ep.active .lt-ep-bar { opacity: 1; }

    #lac-tour button:focus-visible, #lac-tour a:focus-visible {
      outline: 2px solid var(--lt-accent); outline-offset: 2px;
    }

    @media (max-width: 860px) {
      .lt-ep-row { display: flex; overflow-x: auto; gap: 6px; scrollbar-width: none; }
      .lt-ep-row::-webkit-scrollbar { display: none; }
      .lt-ep { flex: 0 0 auto; min-width: 118px; }
    }
    @media (max-width: 640px) {
      #lt-topbar { top: 10px; left: 10px; right: 10px; }
      .lt-brand-kicker { display: none; }
      .lt-brand { padding: 6px 10px; }
      .lt-brand-name { font-size: 12.5px; }
      .lt-top-btn { height: 30px; padding: 0 9px; font-size: 11px; }
      #lt-card { left: 10px; right: 10px; width: auto; bottom: 128px; padding: 11px 12px; gap: 8px; }
      #lt-title { font-size: 15px; }
      #lt-desc { font-size: 12px; }
      #lt-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
      .lt-btn { min-height: 36px; padding: 0 10px; }
      #lt-dock { left: 10px; right: 10px; bottom: 10px; padding: 6px 8px; }
      .lt-ep { padding: 6px 8px 8px; min-width: 108px; }
      html:not(#_a) body.tour-on:not(#_b) #src {
        right: 10px !important; bottom: 98px !important;
        font-size: 9.5px !important; padding: 3px 7px !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .lt-top-btn, .lt-btn, .lt-ep, .lt-link { transition: none; }
    }
  `,document.head.appendChild(ee);let k=document.createElement(`div`);k.id=`lac-tour`,k.setAttribute(`role`,`region`),k.setAttribute(`aria-label`,`Visite guidée du lac`),k.innerHTML=`
    <div class="lt-vignette" aria-hidden="true"></div>
    <div id="lt-pins"></div>

    <header id="lt-topbar">
      <div class="lt-top-grp">
        <div class="lt-brand">
          <span class="lt-brand-kicker">Présentation interactive · 7 chapitres</span>
          <span class="lt-brand-name">Lac de Cazaux-Sanguinet</span>
        </div>
      </div>
      <div class="lt-top-grp">
        <button class="lt-top-btn" id="lt-replay" type="button">Rejouer</button>
        <button class="lt-top-btn close" id="lt-close" type="button" title="Quitter la visite (Échap)">Quitter · Échap</button>
      </div>
    </header>

    <section id="lt-card" aria-live="polite">
      <div class="lt-head">
        <div class="lt-head-l">
          <span id="lt-badge">Chapitre 1 / 7</span>
          <span id="lt-kicker"></span>
        </div>
        <span id="lt-clock">0,0 s / 50,0 s</span>
      </div>

      <h2 id="lt-title"></h2>
      <p id="lt-desc"></p>

      <div id="lt-gauge">
        <div class="lt-gauge-top">
          <span id="lt-gauge-lbl"></span>
          <span id="lt-gauge-val"></span>
        </div>
        <div class="lt-gauge-track"><div id="lt-gauge-fill"></div></div>
      </div>

      <div id="lt-metrics"></div>
      <div id="lt-chips"></div>
      <div id="lt-links"></div>

      <div class="lt-nav">
        <div class="lt-nav-grp">
          <button class="lt-btn" id="lt-prev" type="button">← Précédent</button>
          <button class="lt-btn" id="lt-play" type="button">Pause</button>
        </div>
        <button class="lt-btn primary" id="lt-next" type="button">Suivant →</button>
      </div>
    </section>

    <footer id="lt-dock">
      <div class="lt-ep-row" id="lt-ep-row">
        ${nn.map((e,t)=>`
          <button class="lt-ep" type="button" data-ep="${t}">
            <span class="lt-ep-n">${String(t+1).padStart(2,`0`)}</span>
            <span class="lt-ep-t">${e.shortLabel}</span>
            <span class="lt-ep-bar"></span>
          </button>
        `).join(``)}
      </div>
    </footer>
  `,document.body.appendChild(k);let te=k.querySelector(`#lt-topbar`),ne=k.querySelector(`#lt-card`),re=k.querySelector(`#lt-dock`),ie=k.querySelector(`#lt-pins`),ae=k.querySelector(`#lt-badge`),oe=k.querySelector(`#lt-kicker`),se=k.querySelector(`#lt-clock`),ce=k.querySelector(`#lt-title`),le=k.querySelector(`#lt-desc`),ue=k.querySelector(`#lt-gauge`),de=k.querySelector(`#lt-gauge-lbl`),fe=k.querySelector(`#lt-gauge-val`),j=k.querySelector(`#lt-gauge-fill`),pe=k.querySelector(`#lt-metrics`),me=k.querySelector(`#lt-chips`),he=k.querySelector(`#lt-links`),ge=k.querySelector(`#lt-prev`),_e=k.querySelector(`#lt-play`),ve=k.querySelector(`#lt-next`),ye=k.querySelector(`#lt-replay`),be=k.querySelector(`#lt-close`),xe=[...k.querySelectorAll(`.lt-ep`)],Se=xe.map(e=>e.querySelector(`.lt-ep-bar`)),Ce=e=>{let t=D(`archeo`);t&&t.checked!==e&&(t.checked=e,t.dispatchEvent(new Event(`change`,{bubbles:!0})))},M=!1,we=!1,Te=0,Ee=-1,N=null,De=[],Oe=[],ke=-1,Ae=null,je=new A,Me=new A,Ne=new A;function Pe(e){if(ie.replaceChildren(),Oe=[],e&&e.length)for(let t of e){let e=document.createElement(`div`);e.className=`lt-pin`;let n=document.createElement(`span`);n.className=`lt-pin-dot`,n.setAttribute(`aria-hidden`,`true`);let r=document.createElement(`span`);if(r.textContent=t.label,e.append(n,r),t.sub){let n=document.createElement(`span`);n.className=`lt-pin-sub`,n.textContent=t.sub,e.append(n)}ie.append(e),Oe.push({el:e,pos:new A(t.x,t.y,t.z)})}}function Fe(){if(!Oe.length)return;let t=window.innerWidth,n=window.innerHeight,r=[te.getBoundingClientRect(),ne.getBoundingClientRect(),re.getBoundingClientRect()],i=[];e.updateMatrixWorld();for(let a of Oe){if(Ne.copy(a.pos).project(e),!(Ne.z>=-1&&Ne.z<=1&&Math.abs(Ne.x)<=.92&&Ne.y>=-.82&&Ne.y<=.86)){a.el.style.display=`none`;continue}let o=(Ne.x*.5+.5)*t,s=(-Ne.y*.5+.5)*n,c=!1;for(let e of r)if(o>=e.left-58&&o<=e.right+58&&s>=e.top-10&&s<=e.bottom+30){c=!0;break}if(!c){for(let e of i)if(Math.abs(o-e.sx)<142&&Math.abs(s-e.sy)<30){c=!0;break}}c?a.el.style.display=`none`:(i.push({sx:o,sy:s}),a.el.style.display=`inline-flex`,a.el.style.translate=`${o.toFixed(1)}px ${s.toFixed(1)}px`,a.el.style.transform=`translate(-50%, -100%)`)}}function Ie(e){p?.(0),g?.(!1),v?.(!1),y?.(!0,e.id===`bourg`),e.id===`lac`?(Ce(!1),N&&m?.(N.exag),r?.(`hybrid`,!0),s?.(.72),l?.(0),T?.(0),b?.(w),d?.(.35),a?.(16.6)):e.id===`fosse`?(Ce(!1),N&&m?.(N.exag),d?.(1),r?.(`bathy`,!0),s?.(.22),l?.(0),T?.(0),b?.(w),a?.(15.6)):e.id===`gourgue`?(Ce(!1),N&&m?.(Math.max(4,N.exag)),d?.(1),r?.(`bathy`,!0),s?.(.86),l?.(.12),b?.(w),a?.(15)):e.id===`archeo`?(m?.(3),d?.(1),T?.(0),b?.(w),r?.(`bathy`,!0),s?.(.98),l?.(0),Ce(!0),a?.(15.4)):e.id===`baie`?(N&&m?.(N.exag),Ce(!1),d?.(1),T?.(0),b?.(w),r?.(`hybrid`,!0),s?.(.72),l?.(0),a?.(17)):e.id===`bourg`?(N&&m?.(N.exag),Ce(!1),d?.(1),T?.(0),b?.(w),r?.(`natural`,!0),s?.(.66),l?.(0),a?.(18.1)):(N&&m?.(N.exag),Ce(!1),d?.(1),T?.(0),b?.(w),r?.(N?.style||`natural`,!0),s?.(N?.clarity??.62),l?.(0),a?.(N?.hour??16.5))}function Le(e){Ee=e;let t=nn[e];k.style.setProperty(`--lt-accent`,t.accent),ae.textContent=`Chapitre ${e+1} / ${nn.length}`,oe.textContent=t.kicker,ce.textContent=t.title,le.textContent=t.desc,ge.disabled=e===0,ve.textContent=e===nn.length-1?`Explorer le lac`:`Suivant →`,xe.forEach((t,n)=>{t.classList.toggle(`active`,n===e),n===e&&t.scrollIntoView({behavior:`smooth`,inline:`nearest`,block:`nearest`})}),ue.classList.toggle(`show`,!!t.liveGauge),t.liveGauge&&(de.textContent=t.liveGauge.label,j.style.background=t.liveGauge.tone||t.accent),pe.replaceChildren(),De=[],pe.classList.toggle(`show`,t.metrics.length>0);for(let e of t.metrics){let t=document.createElement(`div`);t.className=`lt-metric`;let n=document.createElement(`span`);n.className=`lt-metric-val`,n.textContent=e.value||`${e.prefix||``}0${e.suffix||``}`;let r=document.createElement(`span`);r.className=`lt-metric-lbl`,r.textContent=e.label,t.append(n,r),pe.append(t),typeof e.to==`number`&&De.push({el:n,spec:e})}me.replaceChildren(),me.classList.toggle(`show`,t.chips.length>0);for(let e of t.chips){let t=document.createElement(`span`);t.className=`lt-chip`,t.textContent=e,me.append(t)}he.replaceChildren(),he.classList.toggle(`show`,t.links.length>0);for(let e of t.links){let t=document.createElement(`a`);t.className=e.primary?`lt-link primary`:`lt-link`,t.href=e.href,t.textContent=e.label,he.append(t)}Pe(rn[t.id]||null),Ie(t)}function Re(n){let r=nn[C.clamp(n,0,nn.length-1)];Ae={fromPos:e.position.clone(),fromTgt:t.target.clone(),t0:performance.now(),dur:650},Te=r.start+.01,Ee=-1,ke=-1}function ze(r){if(!M)return!1;let i=Math.min(r/1e3,.05);if(!we&&(Te+=i,Te>=tn))return Te=tn,Be(),!1;let a=nn.length-1;for(let e=0;e<nn.length;e++)if(Te<nn[e].end){a=e;break}a!==Ee&&Le(a);let o=nn[a],c=Math.min(1,Math.max(0,(Te-o.start)/Math.max(.01,o.end-o.start)));if(on(an,Te,`pos`,je),on(an,Te,`tgt`,Me),typeof n==`function`){let e=Math.max(n(je.x,je.z),0)+38;je.y<e&&(je.y=e)}if(Ae){let n=Math.min(1,(performance.now()-Ae.t0)/Ae.dur),r=1-(1-n)**3;e.position.lerpVectors(Ae.fromPos,je,r),t.target.lerpVectors(Ae.fromTgt,Me,r),n>=1&&(Ae=null)}else e.position.copy(je),t.target.copy(Me);e.lookAt(t.target),Fe();let l=0,u=``;if(o.id===`lac`){let e=Math.min(1,.35+c*.85);d?.(e)}else if(o.id===`fosse`){let e=.22+.74*(c*c*(3-2*c));s?.(e),p?.(Math.sin(c*Math.PI)*10),l=e,u=`${Math.round(e*100)} %`}else if(o.id===`gourgue`){let e=0;if(c<.5){let t=c/.5;e=t*t*(3-2*t)}else if(c<.66)e=1;else{let t=(c-.66)/.34;e=1-t*t*(3-2*t)}let t=w-(w-9.4)*e;b?.(t),T?.(Math.sin(e*Math.PI*.5)*.55),l=(t-9.4)/(w-9.4),u=`${sn(t,2)} m NGF`}o.liveGauge&&(j.style.transform=`scaleX(${Math.max(0,Math.min(1,l)).toFixed(4)})`);for(let e=0;e<nn.length;e++){let t=Se[e];if(!t)continue;let n=e<a?1:e>a?0:c;t.style.transform=`scaleX(${n.toFixed(4)})`}if(Te-ke>.05||ke<0){ke=Te,o.liveGauge&&(fe.textContent=u);let e=we?1:1-2**(-9*Math.min(1,c*2.2));for(let t of De){let n=t.spec.to*e;t.el.textContent=`${t.spec.prefix||``}${sn(n,t.spec.dec||0)}${t.spec.suffix||``}`}se.textContent=`${sn(Te,1)} s / ${sn(tn,1)} s`}return!0}function P(){if(M)return;document.body.classList.add(`tour-on`),E?.(!0);let n=D(`ui`);N={archeo:!!(D(`archeo`)&&D(`archeo`).checked),uiOpen:!(!n||n.classList.contains(`collapsed`)),style:i?i():`natural`,hour:o?o():18.75,clarity:c?c():.62,wire:u?u():0,ngf:S?S():w,photoLand:f?f():1,exag:h?h():10,lakeOnly:_?_():!1,dryLake:!!(D(`drylake`)&&D(`drylake`).checked)},N.uiOpen&&D(`toggle-ui`)?.click(),D(`archeo-card`)?.classList.remove(`open`),e.clearViewOffset(),e.updateProjectionMatrix(),an[0].pos.copy(e.position),an[0].tgt.copy(t.target),M=!0,we=!1,Te=0,Ee=-1,ke=-1,Ae=null,_e.textContent=`Pause`,O.classList.add(`active`),D(`ui-a-tour`)?.classList.add(`active`),k.classList.add(`open`),Le(0)}function Be(){M&&(M=!1,Ae=null,Pe(null),k.classList.remove(`open`),document.body.classList.remove(`tour-on`),O.classList.remove(`active`),D(`ui-a-tour`)?.classList.remove(`active`),E?.(!1),N&&=(T?.(0),p?.(0),g?.(N.lakeOnly),v?.(N.dryLake),y?.(!0),d?.(N.photoLand),m?.(N.exag),x?.(N.ngf),Ce(N.archeo),r?.(N.style,!0),s?.(N.clarity),l?.(N.wire),a?.(N.hour),N.uiOpen&&D(`ui`)?.classList.contains(`collapsed`)&&D(`toggle-ui`)?.click(),null),requestAnimationFrame(()=>O.focus({preventScroll:!0})))}return O.addEventListener(`click`,P),be.addEventListener(`click`,Be),_e.addEventListener(`click`,()=>{we=!we,_e.textContent=we?`Reprendre`:`Pause`}),ye.addEventListener(`click`,()=>{we=!1,_e.textContent=`Pause`,Re(0)}),ge.addEventListener(`click`,()=>{Ee>0&&Re(Ee-1)}),ve.addEventListener(`click`,()=>{Ee>=nn.length-1?Be():Re(Ee+1)}),xe.forEach((e,t)=>{e.addEventListener(`click`,()=>Re(t))}),addEventListener(`keydown`,e=>{M&&(e.key===`Escape`?(e.preventDefault(),Be()):e.code===`Space`?(e.preventDefault(),_e.click()):e.key===`ArrowRight`?(e.preventDefault(),Ee<nn.length-1&&Re(Ee+1)):e.key===`ArrowLeft`&&(e.preventDefault(),Ee>0&&Re(Ee-1)))}),{isActive:()=>M,start:P,step:ze}},ln={Wsvg:540,Hsvg:120,padL:36,padR:12,padT:14,padB:22};function un({$:e,nf:t,cam:n,transect:r,cursor3D:i,clickPing:a,camFlight:o,archeo:s,poiItems:c,getExag:l,getWaterY:u,sampleDepthAt:d,flyTo:f,flySite:p,syncArcheo:m,showToast:h,homeTarget:g}){let _=!1,v=null,y=e(`profile-svg`),b=e(`profile-csv`),x=e(`profile-frame`),S=e(`sonar-svg`),w=e(`sonar-depth`),T=new A,E=new Float32Array(53),D=NaN,O=NaN,ee=0,k=null;S&&(S.innerHTML=`<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/><stop offset="100%" stop-color="#0a3366" stop-opacity="0.72"/></linearGradient></defs><g id="sn-grid">`+[0,1,2,3].map(e=>`<line data-i="${e}" x1="24" x2="252" stroke="rgba(186,230,253,${e===0?.35:.12})" stroke-dasharray="${e===0?``:`2 3`}"/><text data-i="${e}" x="21" text-anchor="end" fill="rgba(186,230,253,0.58)" font-size="8"></text>`).join(``)+`</g><polygon id="sn-poly" fill="url(#sg)"/><polyline id="sn-line" fill="none" stroke="#7dd3fc" stroke-width="1.7" stroke-linejoin="round"/><line id="sn-beam" x1="${138 .toFixed(1)}" y1="12" x2="${138 .toFixed(1)}" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="2 2" opacity="0.85"/><circle id="sn-dot" cx="${138 .toFixed(1)}" r="3.2" fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.5"/><path d="M${131 .toFixed(1)},11 L${146 .toFixed(1)},11 L${143 .toFixed(1)},14 L${133 .toFixed(1)},14 Z" fill="#e0f2fe" opacity="0.9"/>`,k={lines:[...S.querySelectorAll(`#sn-grid line`)],texts:[...S.querySelectorAll(`#sn-grid text`)],poly:S.querySelector(`#sn-poly`),line:S.querySelector(`#sn-line`),beam:S.querySelector(`#sn-beam`),dot:S.querySelector(`#sn-dot`)});let te=(e,r,i=!1)=>{if(!k||!i&&Math.hypot(e-D,r-O)<1.5)return;D=e,O=r,T.set(1,0,0).applyQuaternion(n.quaternion),T.y=0;let a=Math.hypot(T.x,T.z),o=a>1e-4?T.x/a:1,s=a>1e-4?T.z/a:0,c=0;for(let t=0;t<=52;t++){let n=(t/52-.5)*2*150,i=d(e+o*n,r+s*n);E[t]=i,i>c&&(c=i)}let l=E[26],u=c>15.2?22:c>7.5?16:8,f=e=>12+Math.min(Math.max(e,0),u)/u*70;if(u!==ee){ee=u;let e=u===22?[0,7,14,22]:u===16?[0,5,10,15]:[0,2,4,8];for(let t=0;t<4;t++){let n=e[t],r=f(n).toFixed(1);k.lines[t].setAttribute(`y1`,r),k.lines[t].setAttribute(`y2`,r),k.texts[t].setAttribute(`y`,(+r+3).toFixed(1)),k.texts[t].textContent=n===0?`0 m`:String(n)}}let p=``;for(let e=0;e<=52;e++)p+=`${(24+e/52*228).toFixed(1)},${f(E[e]).toFixed(1)} `;let m=f(l).toFixed(1);w.textContent=l>.05?`${t(l)} m`:`Berge`,k.poly.setAttribute(`points`,`24,12 ${p}${252 .toFixed(1)},12`),k.line.setAttribute(`points`,p);let h=l>.05;k.beam.style.display=h?``:`none`,k.dot.style.display=h?``:`none`,h&&(k.beam.setAttribute(`y2`,m),k.dot.setAttribute(`cy`,m))},ne=()=>te(D,O,!0);g&&te(g.x,g.z,!0);let re=e=>{let{dist:t,samples:n}=e;if(!n||n.length<2||t<5)return[];let r=n[0],i=n[n.length-1],a=(i.x-r.x)/t,o=(i.z-r.z)/t,c=Math.max(180,Math.min(t*.14,340)),l=[];for(let e of s.sites){let i=e.x-r.x,s=e.z-r.z,u=i*a+s*o,d=Math.abs(-i*o+s*a);if(u>=-30&&u<=t+30&&d<=c){let r=Math.min(Math.max(u,0),t),i=Math.round(r/t*(n.length-1));l.push({site:e,along:r,perp:d,depth:n[i].depth})}}return l.sort((e,t)=>e.along-t.along)},ie=e=>{if(!e||e.samples.length<2)return;let t=e.samples[0],n=e.samples[e.samples.length-1],r=Math.max(e.dist,40),i=(n.x-t.x)/r,o=-((n.z-t.z)/r),s=i,c=(t.x+n.x)*.5,d=(t.z+n.z)*.5,p=Math.min(0,-e.avgD*l()*.35),m=C.clamp(r*.88,220,9200),h=C.clamp(r*.44,140,4200);a.trigger(c,u(),d,`#ffd166`),f(new A(c,p,d),new A(c+o*m,h,d+s*m),1050)},ae=n=>{v=n,b&&(b.hidden=!1),x&&(x.hidden=!1);let{dist:r,maxD:i,avgD:a=0,maxSlope:o=0,samples:l}=n,u=Math.max(Math.ceil(i/2)*2,4),{Wsvg:d,Hsvg:f,padL:h,padR:g,padT:_,padB:S}=ln,C=d-h-g,w=f-_-S,T=l.map(e=>{let t=h+e.dist/Math.max(r,1)*C,n=_+Math.min(e.depth,u)/u*w;return`${t.toFixed(1)},${n.toFixed(1)}`}),E=`M ${h},${_} L ${T.join(` L `)} L ${h+C},${_} Z`,D=`M ${T.join(` L `)}`,O=t(u/2,u%2?1:0),ee=o>.5?` · Pente max <b>${t(Math.min(o,99),0)} %</b>`:``,k=re(n),te=k.length?` · <span style="color:#fbbf24">${k.length} site${k.length>1?`s`:``} archéo</span>`:``;e(`profile-info`).innerHTML=`<b>Coupe</b> · Dist. <b>${t(r,0)} m</b> · Max <b>${t(i)} m</b> · Moy. <b>${t(a)} m</b>${ee}${te}`;let ne=-1e9,A=k.map((e,t)=>{let n=h+e.along/Math.max(r,1)*C,i=_+Math.min(e.depth,u)/u*w,a=e.site.short.replace(/\s*\([^)]*\)/,``),o=n-ne<52&&t%2==1?_+20:_+9;(n-ne>=52||t%2==0)&&(ne=n);let s=n<h+32?`start`:n>h+C-32?`end`:`middle`;return`<g class="prof-site" data-site="${e.site.id}" style="cursor:pointer;"><line x1="${n.toFixed(1)}" y1="${_}" x2="${n.toFixed(1)}" y2="${i.toFixed(1)}" stroke="#fbbf24" stroke-width="1.1" stroke-dasharray="2 2" opacity="0.85"/><circle cx="${n.toFixed(1)}" cy="${i.toFixed(1)}" r="3.6" fill="#fbbf24" stroke="#0b1523" stroke-width="1.2"/><text x="${n.toFixed(1)}" y="${o}" text-anchor="${s}" fill="#fde68a" font-size="9.2">${a}</text></g>`}).join(``);y.setAttribute(`viewBox`,`0 0 ${d} ${f}`),y.innerHTML=`
      <defs>
        <linearGradient id="pgrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#63c5c8" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#0b3b6e" stop-opacity="0.88"/>
        </linearGradient>
      </defs>
      <line x1="${h}" y1="${_}" x2="${h+C}" y2="${_}" stroke="rgba(165,210,235,0.45)" stroke-dasharray="3 3"/>
      <line x1="${h}" y1="${_+w/2}" x2="${h+C}" y2="${_+w/2}" stroke="rgba(165,210,235,0.18)"/>
      <line x1="${h}" y1="${_+w}" x2="${h+C}" y2="${_+w}" stroke="rgba(165,210,235,0.22)"/>
      <path d="${E}" fill="url(#pgrad)"/>
      <path d="${D}" fill="none" stroke="#ffd166" stroke-width="2" stroke-linejoin="round"/>
      ${A}
      <text x="${h-5}" y="${_+4}" text-anchor="end" fill="#9ad8f5" font-size="9.5">0 m</text>
      <text x="${h-5}" y="${_+w/2+3}" text-anchor="end" fill="#9ad8f5" font-size="9.5">${O} m</text>
      <text x="${h-5}" y="${_+w+3}" text-anchor="end" fill="#9ad8f5" font-size="9.5">${u} m</text>
      <text x="${h}" y="${f-5}" fill="#cfe6f5" font-size="9.5">0 m</text>
      <text x="${h+C/2}" y="${f-5}" text-anchor="middle" fill="#cfe6f5" font-size="9.5">${t(r/2,0)} m</text>
      <text x="${h+C}" y="${f-5}" text-anchor="end" fill="#cfe6f5" font-size="9.5">${t(r,0)} m</text>
      <g id="prof-hover" style="display:none;pointer-events:none;">
        <line id="prof-hline" y1="${_}" y2="${_+w}" stroke="#ffd166" stroke-width="1" stroke-dasharray="2 2" opacity="0.8"/>
        <circle id="prof-hdot" r="3.6" fill="#ffd166" stroke="#0b1523" stroke-width="1.2"/>
        <rect id="prof-hbg" rx="5" ry="5" height="17" fill="rgba(10,17,27,0.9)" stroke="rgba(255,209,102,0.4)" stroke-width="0.8"/>
        <text id="prof-htxt" fill="#fef3c7" font-size="10" text-anchor="middle"></text>
      </g>
    `,y.querySelectorAll(`.prof-site`).forEach(t=>{t.addEventListener(`click`,n=>{n.stopPropagation();let r=s.sites.find(e=>e.id===t.dataset.site);if(!r)return;e(`archeo`)&&!e(`archeo`).checked&&(e(`archeo`).checked=!0,m());let i=c.find(e=>e.isArcheo&&e.pos.x===r.x&&e.pos.z===r.z);i?i.el.click():p(r)})}),y.dataset.maxScale=String(u),e(`profile-box`).classList.add(`open`)};y&&(y.style.cursor=`crosshair`,y.addEventListener(`pointermove`,n=>{if(!v||!v.samples.length)return;let r=y.getBoundingClientRect(),{Wsvg:a,padL:o,padR:s,padT:c,padB:d,Hsvg:f}=ln,p=a-o-s,m=f-c-d,h=(n.clientX-r.left)/Math.max(1,r.width)*a,g=Math.min(Math.max((h-o)/p,0),1),_=Math.round(g*(v.samples.length-1)),b=v.samples[_],x=+(y.dataset.maxScale||4),S=o+g*p,C=c+Math.min(b.depth,x)/x*m,w=e(`prof-hover`);if(w){w.style.display=``,e(`prof-hline`).setAttribute(`x1`,S.toFixed(1)),e(`prof-hline`).setAttribute(`x2`,S.toFixed(1)),e(`prof-hdot`).setAttribute(`cx`,S.toFixed(1)),e(`prof-hdot`).setAttribute(`cy`,C.toFixed(1));let n=`${t(b.dist,0)} m · ${t(b.depth)} m`,r=Math.max(66,n.length*5.8+12),i=Math.min(Math.max(S-r*.5,o+2),o+p-r-2),a=Math.max(c+1,C-22);e(`prof-hbg`).setAttribute(`x`,i.toFixed(1)),e(`prof-hbg`).setAttribute(`y`,a.toFixed(1)),e(`prof-hbg`).setAttribute(`width`,r.toFixed(1));let s=e(`prof-htxt`);s.setAttribute(`x`,(i+r*.5).toFixed(1)),s.setAttribute(`y`,(a+11.8).toFixed(1)),s.textContent=n}i.setPoint(b.x,b.z,Math.max(b.depth,.08),l(),u()),b.depth>.05&&te(b.x,b.z)}),y.addEventListener(`pointerleave`,()=>{let t=e(`prof-hover`);t&&(t.style.display=`none`),i.hide()}),y.addEventListener(`click`,e=>{if(!v||!v.samples.length)return;let t=y.getBoundingClientRect(),{Wsvg:n,padL:r,padR:i}=ln,s=n-r-i,c=(e.clientX-t.left)/Math.max(1,t.width)*n,l=Math.min(Math.max((c-r)/s,0),1),d=v.samples[Math.round(l*(v.samples.length-1))];a.trigger(d.x,u(),d.z,`#ffd166`),o.focusPoint(new A(d.x,0,d.z),{zoomFactor:.78,minDist:200,maxDist:3600,maxArc:420})})),x&&(x.onclick=()=>{v&&ie(v)}),b&&(b.onclick=()=>{if(!v)return;let e=[`distance_m;profondeur_m;x_local_m;z_local_m`];for(let t of v.samples)e.push(`${t.dist.toFixed(2)};${t.depth.toFixed(2)};${t.x.toFixed(2)};${t.z.toFixed(2)}`);let t=new Blob([`﻿`+e.join(`
`)],{type:`text/csv;charset=utf-8`}),n=URL.createObjectURL(t),r=document.createElement(`a`);r.href=n,r.download=`coupe_lac_sanguinet_${Math.round(v.dist)}m.csv`,r.click(),setTimeout(()=>URL.revokeObjectURL(n),1500),h(`Coupe CSV téléchargée`)});let oe=()=>{_=!1,v=null,b&&(b.hidden=!0),x&&(x.hidden=!0),document.body.classList.remove(`measure-mode`),e(`btn-cut`).classList.remove(`active`),r.clear(),e(`profile-box`).classList.remove(`open`)},se=t=>{_=t,document.body.classList.toggle(`measure-mode`,t),e(`btn-cut`).classList.toggle(`active`,t),t&&(v=null,b&&(b.hidden=!0),x&&(x.hidden=!0),e(`profile-info`).innerHTML=`<b>Coupe bathymétrique</b> — cliquez un 1ᵉʳ point sur le lac`,y.replaceChildren(),e(`profile-box`).classList.add(`open`))};return e(`btn-cut`).onclick=()=>{_||e(`profile-box`).classList.contains(`open`)?oe():se(!0)},e(`profile-close`).onclick=oe,{isMeasureMode:()=>_,getLastProfile:()=>v,closeMeasurePanel:oe,setMeasureMode:se,renderProfileSVG:ae,updateSonar:te,refreshSonar:ne}}var dn=6400,fn=7.2,pn=28,mn=-21.8,hn=[[`ui`,20,10],[`top-tools`,90,10],[`zone-map-card`,140,10],[`pois`,190,0],[`bottom-bar`,240,10],[`sonar-box`,290,10]],gn=(e,t,n)=>Math.min(Math.max((n-e)/(t-e),0),1),_n=(e,t,n)=>$e(gn(e,t,n)),vn=Ze(.22,.04,.16,1),yn=Ze(.16,1,.3,1),bn=Ze(.28,.08,.22,1),xn=Ze(.16,1,.3,1);function Sn({$:e,cam:t,ctl:n,renderer:r,scene:i,env:a,studioBg:o,HOME:s,INTRO_FROM:c,uniforms:l,waterU:u,water:d,morphShared:f,geo:p,ignBuildings:m,roadsLayer:h,riseRoots:g,archeo:_,getLakeDecor:v,getExag:y,setExag:b,getCurNgf:x,setCurNgf:S,getWaterDelta:w,setWaterDelta:T,getWaterY:E,isLakeOnly:D,applyExag:O,setTerrainDetail:ee,syncArcheoExag:k,syncSceneryVisibility:te,syncLakeOnly:re,setLoaderPaused:ie,updateViewShiftWant:ae,getViewShiftWant:oe,setViewShift:se,getLoadEl:ce,willAutoStartTour:le,onIntroDone:ue}){let de=t.fov,fe=e(`intro-title`),j=null,pe=null,me=null,he=null,ge=null,_e=-1,ve=1e9,ye=1e9,be=new A,xe=new A,Se={r:0,g:0,b:0},Ce={r:0,g:0,b:0},M=document.getElementById(`intro-skip-pill`);M||(M=document.createElement(`button`),M.id=`intro-skip-pill`,M.type=`button`,M.textContent=`Passer l’intro · Échap`,M.style.cssText=`position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:25;padding:7px 14px;border-radius:999px;border:1px solid rgba(186,230,253,0.28);background:rgba(6,15,26,0.68);backdrop-filter:blur(10px);color:rgba(224,242,254,0.88);font:500 11.5px/1 Inter,system-ui,sans-serif;letter-spacing:0.04em;cursor:pointer;opacity:0;pointer-events:none;transition:opacity 0.28s ease;`,document.body.appendChild(M));let we=e=>{M&&(M.style.opacity=e?`1`:`0`,M.style.pointerEvents=e?`auto`:`none`)},Te=(t,n,r=1)=>{let i=t&&!D()&&e(`bldg`).checked;m.mesh.visible!==i&&(m.mesh.visible=i);let a=!(!n||D()||e(`roads`)&&!e(`roads`).checked);he!==a&&(he=a,h.setVisible(a));let o=v(),s=!(!n||D()||e(`decor`)&&!e(`decor`).checked);o&&ge!==s&&(ge=s,o.setVisible(s));let c=C.clamp(r,.015,1);for(let e of g)e.scale.y=c},Ee=(e,t)=>{l.uExag.value=e,l.uExagBoost.value=e-t},N=(p=null)=>{let m=e=>e&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&Number.isFinite(e.z);p&&(!m(p.pos)||!m(p.target)||p.pos.distanceTo(p.target)<800)&&(p=null);let h=p?.pos?p.pos.clone():c.pos.clone(),g=p?.target?p.target.clone():c.target.clone(),_=+e(`exag`).value,v=p?.exag?C.clamp(p.exag,1,36):1;Math.abs(y()-_)>.02&&(b(_),O(!0));let S=innerWidth>=640&&!e(`ui`).classList.contains(`collapsed`)?(e(`ui`).offsetWidth+14)*.5:0,E=innerHeight>innerWidth*1.05,D=new ne(E?[h.clone(),new A(1200,10200,5800),new A(3600,7600,3200),new A(5800,8600,1200),s.pos.clone()]:[h.clone(),new A(1400,7400,6200),new A(3400,2600,2600),new A(5200,1450,450),s.pos.clone()],!1,`centripetal`),k=new ne(E?[g.clone(),new A(-400,-80,-500),new A(-700,-100,-850),s.target.clone()]:[g.clone(),new A(700,-120,-450),new A(2100,-180,-880),new A(3200,-60,-1020),s.target.clone()],!1,`centripetal`);j={elapsed:0,camPath:(e,t)=>D.getPoint(e,t),tgtPath:(e,t)=>k.getPoint(e,t),fov0:p?.fov||40,fov1:de,offX0:p?.offsetX||0,offY0:p?.offsetY||0,offX1:-S,exag0:v,exag1:_,exagPeak:Math.max(_,pn),goalNgf:x(),goalDelta:w(),bootSceneryExag:y(),bootSceneryDelta:w()},n.target.copy(g),t.position.copy(h),t.lookAt(n.target),t.fov=j.fov0,Math.abs(j.offX0)>.5||Math.abs(j.offY0)>.5?t.setViewOffset(innerWidth,innerHeight,j.offX0,j.offY0,innerWidth,innerHeight):t.clearViewOffset(),t.updateProjectionMatrix(),Ee(j.exag0,_),T(mn),l.uWaterDelta.value=mn,u.uWaterDelta.value=mn,d.position.y=mn*j.exag0,d.visible=!1,l.uIntroDry.value=1,ie(!0),he=null,ge=null,r.shadowMap.needsUpdate=!1,ee(!0,!0),f.uMorph.value=0,f.uMorphRadius.value=-950,f.uFillGlow.value=0,a.skyObj.visible=!1,a.setSkyAlpha(0),i.background=o,i.fog.color.copy(o),i.fog.density=0,Te(!1,!1,.02),pe={elapsed:0,from:fn,to:+e(`hour`).value},a.applyHour(fn,!0,!0),a.setSkyAlpha(0),i.fog.color.copy(o),i.fog.density=0,fe&&(me&&me.cancel(),fe.style.transition=``,fe.style.opacity=``,me=fe.animate([{opacity:1,transform:`translate(-50%, -50%)`,offset:0},{opacity:1,transform:`translate(-50%, -50%)`,offset:.48,easing:`cubic-bezier(0.4, 0, 0.2, 1)`},{opacity:0,transform:`translate(-50%, calc(-50% - 12px))`,offset:1}],{duration:2100,delay:0,fill:`both`})),_e=-1,ve=1e9,ye=1e9,we(!0)},De=()=>{if(!j)return;let{exag1:c,goalNgf:m,goalDelta:h,elapsed:g,bootSceneryExag:x,bootSceneryDelta:C}=j,w=g<dn*.96;j=null,t.fov=de,t.clearViewOffset(),t.updateProjectionMatrix(),w?(n.target.copy(s.target),t.position.copy(s.pos)):n.target.y<0&&(n.target.y=0),n.update(),l.uExagBoost.value=0,l.uIntroDry.value=0,Math.abs(y()-c)>.02&&(b(c),O(!0)),l.uExag.value=c,e(`exv`).textContent=`×`+Math.round(c),Math.abs(c-x)>.02&&setTimeout(()=>{p.computeVertexNormals(),p.computeBoundingSphere()},260),S(m),T(h),l.uWaterDelta.value=h,u.uWaterDelta.value=h,d.position.y=E();let ne=!!(e(`drylake`)&&e(`drylake`).checked);u.uFade.value=+!ne,d.visible=!ne,f.uMorph.value=1,f.uMorphRadius.value=2e5,f.uFillGlow.value=0,(w||pe)&&(pe=null,a.applyHour(+e(`hour`).value,!1,!0)),a.setSkyAlpha(+!D()),a.skyObj.visible=!D(),i.background=D()?o:null;let A=!w&&!!le?.();he=null,ge=null,A?Te(!1,!1,.02):(Te(!0,!0,1),Math.abs(c-x)>.02||Math.abs(h-C)>.01?k():(_.updateExag(y(),E(),ne),te(!(!v()&&w))),re()),ee(!1,!1,!1),requestAnimationFrame(()=>a.updateShadowFocus(t.position,n.target,!0)),setTimeout(()=>ie(!1),260),setTimeout(()=>{let e=ce();e&&e.isConnected&&e.remove()},400),we(!1),document.body.classList.remove(`intro`),ae();let _e=oe();if(se(_e),_e>.25?t.setViewOffset(innerWidth,innerHeight,-_e,0,innerWidth,innerHeight):t.clearViewOffset(),r.render(i,t),!A){let t=[];for(let[n,r,i]of hn){let a=e(n);a&&t.push([a,{opacity:[0,1],y:[i,0]},{duration:.42,at:r/1e3,ease:[.16,1,.3,1]}])}t.length&&et(t)}fe&&(me&&=(me.cancel(),null),fe.style.opacity=`0`),ue?.({skippedEarly:w,deferToTour:A})},Oe=()=>{pe=null};M?.addEventListener(`click`,De),r.domElement.addEventListener(`wheel`,De,{passive:!0}),addEventListener(`keydown`,e=>{j&&!e.repeat&&De()});let ke=s=>{j.elapsed+=Math.min(s,50),typeof window.__introFreeze==`number`&&(j.elapsed=window.__introFreeze*dn);let c=Math.min(Math.max(j.elapsed/dn,0),1),p=vn(gn(.02,.46,c));j.camPath(p,be),j.tgtPath(p,xe),n.target.copy(xe),t.position.copy(be),t.lookAt(n.target);let m=_n(.04,.46,c),h=j.fov0+(j.fov1-j.fov0)*m+5.5*Math.sin(Math.PI*_n(.08,.45,c)),g=1-_n(0,.24,c),_=_n(.32,.48,c),v=j.offX0*g+j.offX1*_,y=j.offY0*g;(Math.abs(h-_e)>.015||Math.abs(v-ve)>.2||Math.abs(y-ye)>.2)&&(_e=h,ve=v,ye=y,t.fov=h,Math.abs(v)>.25||Math.abs(y)>.25?t.setViewOffset(innerWidth,innerHeight,v,y,innerWidth,innerHeight):t.clearViewOffset(),t.updateProjectionMatrix());let b=xn(gn(.02,.19,c)),x=_n(.58,.84,c),S=j.exag0+(j.exagPeak-j.exag0)*b+(j.exag1-j.exagPeak)*x*b;Ee(S,j.exag1);let C=gn(.22,.42,c);f.uMorph.value=gn(.2,.45,c),f.uMorphRadius.value=C<=.001?-950:-950+C*(1.55-.55*C)*19500+_n(.37,.45,c)*195e3;let w=gn(.46,.76,c),E=bn(w),O=mn*(1-E)+j.goalDelta*E;if(T(O),l.uWaterDelta.value=O,u.uWaterDelta.value=O,d.position.y=O>=0?O*(1+(S-1)*.04):O*S,u.uFade.value=1,d.visible=!(e(`drylake`)&&e(`drylake`).checked)&&O>-21.68,f.uFillGlow.value=Math.sin(Math.PI*w)*1.75*(1-_n(.71,.81,c)),l.uIntroDry.value=1-_n(.68,.8,c),c>.74&&!le?.()){let e=gn(.74,.96,c);Te(!0,e>.18,xn(e))}if(!D()){let e=_n(.48,.72,c),t=e>.002;a.skyObj.visible!==t&&(a.skyObj.visible=t,i.background=t?null:o),t&&a.setSkyAlpha(e);let n=r.outputColorSpace||`srgb`;o.getRGB(Se,n),a.fogColor.getRGB(Ce,n),i.fog.color.setRGB(Se.r+(Ce.r-Se.r)*e,Se.g+(Ce.g-Se.g)*e,Se.b+(Ce.b-Se.b)*e,n),i.fog.density=a.getFogDensity()*e}c>=1&&De()},Ae=0;return{startIntro:N,endIntro:De,stepIntro:ke,stepSun:e=>{pe.elapsed+=Math.min(e,50),Ae+=e;let t=Math.min(Math.max(pe.elapsed/dn,0),1);t<1&&Ae<45||(Ae=0,a.applyHour(pe.from+(pe.to-pe.from)*yn(t),t<1,!!j),t>=1&&(pe=null))},cancelSun:Oe,isActive:()=>!!j,hasSunAnim:()=>!!pe}}function Cn(){let e=document.createElement(`canvas`);e.width=e.height=512;let t=e.getContext(`2d`);t.clearRect(0,0,512,512);let n=48271,r=()=>(n=n*16807%2147483647,(n-1)/2147483646);for(let e=0;e<42;e++){let n=e/41,i=512*(.3+.4*n+(r()-.5)*.08),a=(n-.5)*1.5+(r()-.5)*.45,o=512*(.44+r()*.48),s=i+a*o*.58,c=512-o,l=i+a*o*.22,u=512-o*.58,d=7+r()*5.2,f=t.createLinearGradient(i,512,s,c),p=r()>.42;f.addColorStop(0,`#243116`),f.addColorStop(.32,`#435826`),f.addColorStop(.7,p?`#8d8a46`:`#637a36`),f.addColorStop(1,p?`#d5c280`:`#9aa656`),t.fillStyle=f,t.beginPath(),t.moveTo(i-d*.5,512),t.quadraticCurveTo(l-d*.22,u,s,c),t.quadraticCurveTo(l+d*.22,u,i+d*.5,512),t.closePath(),t.fill(),p&&o>368.64&&r()<.32&&(t.save(),t.translate(s,c+18),t.rotate(a*.5),t.fillStyle=`rgba(222, 202, 144, 0.90)`,t.beginPath(),t.ellipse(0,0,5.5,22,0,0,Math.PI*2),t.fill(),t.restore())}let i=new T(e);return i.colorSpace=a,i.generateMipmaps=!0,i.minFilter=re,i.magFilter=ue,i.anisotropy=8,i}function wn(){let e=document.createElement(`canvas`);e.width=e.height=128;let t=e.getContext(`2d`);t.fillStyle=`#b4aa9a`,t.fillRect(0,0,128,128);let n=9187,r=()=>(n=n*16807%2147483647,(n-1)/2147483646);for(let e=0;e<95;e++){let e=r()*128,n=1+r()*2.5,i=140+Math.round(r()*65);t.fillStyle=`rgba(${i}, ${i-8}, ${i-20}, 0.42)`,t.fillRect(e,0,n,128)}let i=new T(e);return i.colorSpace=a,i.wrapS=i.wrapT=g,i}function Tn(){let e=.78,t=.62,n=[],r=[],i=[],a=[];for(let o=0;o<3;o++){let s=o*Math.PI/3,c=Math.cos(s)*e*.5,l=Math.sin(s)*e*.5,u=o*4;n.push(-c,0,-l,c,0,l,c,t,l,-c,t,-l),r.push(0,.92,.39,0,.92,.39,0,.98,.2,0,.98,.2),i.push(0,0,1,0,1,1,0,1),a.push(u,u+1,u+2,u,u+2,u+3)}let o=new de;return o.setAttribute(`position`,new ee(n,3)),o.setAttribute(`normal`,new ee(r,3)),o.setAttribute(`uv`,new ee(i,2)),o.setIndex(a),o}function En(){let e=new me(.085,.145,2.8,7,4);e.rotateZ(Math.PI*.5);let t=e.attributes.position;for(let e=0;e<t.count;e++){let n=t.getX(e),r=Math.sin(n*1.05)*.11;t.setZ(e,t.getZ(e)+r),t.setY(e,t.getY(e)+Math.abs(r)*.25)}return e.computeVertexNormals(),e}function Dn(t,{sampleSdfAt:n,sampleGroundYAt:r}){let i=new d;i.name=`ShoreFoliage`,t.add(i);let a={value:0},o=[{name:`Caton`,x0:4540,x1:4940,z0:-1580,z1:-1200,target:1350,logs:20},{name:`Beaurivage`,x0:4880,x1:5055,z0:-1120,z1:-790,target:750,logs:12},{name:`Pavillon`,x0:4030,x1:4470,z0:-810,z1:-530,target:750,logs:12},{name:`Estey`,x0:2790,x1:3260,z0:-310,z1:20,target:550,logs:10}],s=13379,c=()=>(s=s*16807%2147483647,(s-1)/2147483646),l=[],u=[],f=new b;for(let e of o){let t=0,i=e.target*14;for(let a=0;a<i&&t<e.target;a++){let i=e.x0+c()*(e.x1-e.x0),a=e.z0+c()*(e.z1-e.z0),o=n(i,a);if(o>-6||o<-38)continue;let s=-o,d=s<15?(s-6)/9*.34:.35+(s-15)/23*.65,p=Math.sin(i*.17+a*.13)*Math.cos(i*.09-a*.21)*.5+.5;if(c()>d*(.45+.85*p))continue;let m=r(i,a);if(m<.25||m>16)continue;let h=(.68+c()*.88)*(s<14?.78:1);l.push({x:i,y:m-.03,z:a,ry:c()*Math.PI*2,sx:h,sy:h*(.85+c()*.45)}),f.setHSL(.19+c()*.06,.28+c()*.16,.44+c()*.16),u.push(f.r,f.g,f.b),t++}}let p=Tn(),m=Cn(),h=new fe({map:m,alphaTest:.34,roughness:.88,metalness:0,emissive:new b(`#202b14`),emissiveIntensity:.1,side:2});h.onBeforeCompile=e=>{e.uniforms.uWindTime=a,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
uniform float uWindTime;
varying float vBladeH;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        vBladeH = clamp(uv.y, 0.0, 1.0);
        vec4 instW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = position.y * position.y * 0.32;
        float gust = sin(uWindTime * 1.85 + instW.x * 0.24 + instW.z * 0.19)
                   + 0.45 * sin(uWindTime * 3.1 + instW.x * 0.55 - instW.z * 0.42);
        transformed.x += gust * sway;
        transformed.z += gust * sway * 0.55;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vBladeH;`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
#if ( NUM_DIR_LIGHTS > 0 )
{
  vec3 gSunDir = directionalLights[ 0 ].direction;
  vec3 gSunCol = directionalLights[ 0 ].color;
  vec3 gBackDir = normalize( -gSunDir + geometryNormal * 0.35 );
  float gTrans = pow( clamp( dot( geometryViewDir, gBackDir ), 0.0, 1.0 ), 2.4 );
  float gWrap = clamp( ( dot( geometryNormal, gSunDir ) + 0.40 ) / 1.40, 0.0, 1.0 );
  reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * gSunCol * vec3( 1.24, 1.10, 0.62 ) * ( gWrap * 0.16 + gTrans * vBladeH * 0.54 );
}
#endif`)},h.customProgramCacheKey=()=>`shore-oyats-sss`;let g=new e(p,h,l.length);g.receiveShadow=!0,g.castShadow=!1,g.matrixAutoUpdate=!1,g.updateMatrix();let _=new pe;for(let e=0;e<l.length;e++){let t=l[e];_.position.set(t.x,t.y,t.z),_.rotation.set(0,t.ry,0),_.scale.set(t.sx,t.sy,t.sx),_.updateMatrix(),g.setMatrixAt(e,_.matrix),f.setRGB(u[e*3],u[e*3+1],u[e*3+2]),g.setColorAt(e,f)}g.instanceMatrix.needsUpdate=!0,g.instanceColor&&(g.instanceColor.needsUpdate=!0),g.computeBoundingSphere(),i.add(g);let v=[];for(let e of o){let t=0;for(let i=0;i<e.logs*40&&t<e.logs;i++){let i=e.x0+c()*(e.x1-e.x0),a=e.z0+c()*(e.z1-e.z0),o=n(i,a);if(o>-3.8||o<-14.5)continue;let s=r(i,a);s<.15||s>4.5||(v.push({x:i,y:s+.04,z:a,ry:c()*Math.PI*2,sx:.65+c()*.95,sy:.65+c()*.65}),t++)}}let y=En(),x=wn(),S=new fe({map:x,roughness:.94,metalness:.02}),C=new e(y,S,v.length);C.castShadow=!0,C.receiveShadow=!0,C.matrixAutoUpdate=!1,C.updateMatrix();for(let e=0;e<v.length;e++){let t=v[e];_.position.set(t.x,t.y,t.z),_.rotation.set((c()-.5)*.14,t.ry,(c()-.5)*.12),_.scale.set(t.sx,t.sy,t.sy),_.updateMatrix(),C.setMatrixAt(e,_.matrix)}C.instanceMatrix.needsUpdate=!0,C.computeBoundingSphere(),i.add(C);let w=!0;return{group:i,setVisible(e){w=!!e,i.visible=w},update(e,t){if(!w)return;let n=t.y<360;i.visible!==n&&(i.visible=n),n&&(a.value=e)},dispose(){p.dispose(),m.dispose(),h.dispose(),y.dispose(),x.dispose(),S.dispose()}}}function On(e){let t=new d;t.name=`BayWildlifeSeagulls`,e.add(t);let n=new he(.18,1.05,5);n.rotateX(Math.PI*.5);let r=new de;r.setAttribute(`position`,new ee([0,0,.18,.46,.04,.14,0,0,-.14,.46,.04,.14,.46,.04,-.1,0,0,-.14,.46,.04,.14,.96,-.03,-.06,.46,.04,-.1],3)),r.computeVertexNormals();let a=new fe({color:`#f4f7fa`,roughness:.72,metalness:.02}),o=new fe({color:`#dde5ee`,roughness:.76,side:2}),s=new f().setFromAxisAngle(new A(0,0,1),.42),c=new f().setFromAxisAngle(new A(0,0,1),-.34),l=new f().setFromAxisAngle(new A(0,0,1),.1),u=new f().setFromAxisAngle(new A(0,0,1),-.42),p=new f().setFromAxisAngle(new A(0,0,1),.34),m=new f().setFromAxisAngle(new A(0,0,1),-.1),h=[0,.24,.48,.72,.96,1.75,2.4],g=e=>e.flatMap(e=>[e.x,e.y,e.z,e.w]),_=new O(`seagull-soar`,2.4,[new i(`wingL.quaternion`,h,g([l,s,c,s,l,l,l])),new i(`wingR.quaternion`,h,g([m,u,p,u,m,m,m]))]),v=[{cx:4620,cz:-1380,r:95,y:26,spd:.19,ph:0,sc:1.15},{cx:4620,cz:-1380,r:120,y:34,spd:.16,ph:2.1,sc:1.05},{cx:4620,cz:-1380,r:80,y:21,spd:.22,ph:4.3,sc:1},{cx:4860,cz:-760,r:110,y:28,spd:.17,ph:.8,sc:1.12},{cx:4860,cz:-760,r:145,y:39,spd:.14,ph:2.9,sc:1.08},{cx:4860,cz:-760,r:88,y:23,spd:.21,ph:5.1,sc:.96},{cx:4240,cz:-740,r:130,y:31,spd:.16,ph:1.4,sc:1.1},{cx:4240,cz:-740,r:95,y:24,spd:.2,ph:3.7,sc:1.02},{cx:4480,cz:-1060,r:165,y:44,spd:.13,ph:.5,sc:1.2},{cx:4480,cz:-1060,r:140,y:36,spd:.15,ph:3.3,sc:1.08},{cx:4920,cz:-340,r:105,y:38,spd:.17,ph:2,sc:1.05},{cx:3100,cz:-260,r:115,y:29,spd:.18,ph:4.6,sc:1.04}],y=[],b=[];for(let e=0;e<v.length;e++){let i=v[e],s=new d;s.scale.setScalar(i.sc);let c=new ae(n,a),l=new ae(r,o);l.name=`wingL`,l.scale.x=-1;let u=new ae(r,o);u.name=`wingR`,s.add(c,l,u),t.add(s);let f=new x(s),p=f.clipAction(_);p.setLoop(S,1/0),p.timeScale=.85+e%4*.12,p.time=e*.43%2.4,p.play(),b.push(f),y.push({g:s,sp:i})}let C=!0;return{root:t,update:(e,n,r,i=!1)=>{let a=!i&&r.y<950&&Math.hypot(r.x-4550,r.z+900)<2800;if(a!==C&&(C=a,t.visible=a),a)for(let t=0;t<y.length;t++){let{g:r,sp:i}=y[t],a=n*i.spd+i.ph;r.position.set(i.cx+Math.cos(a)*i.r,i.y+Math.sin(a*2+i.ph)*2.4,i.cz+Math.sin(a)*i.r),r.rotation.set(0,-a,.22),b[t].update(e)}},dispose:()=>{for(let e of b)e.stopAllAction();n.dispose(),r.dispose(),a.dispose(),o.dispose(),t.removeFromParent()}}}var kn=new URLSearchParams(location.search),An=Kt({initialProfile:kn.get(`mode`),autoEnter:!!(kn.get(`mode`)||kn.has(`cam`))}),jn=(e,t=`base`)=>P(`/data/${e}.webp`,t).then(e=>e.blob()).then(e=>createImageBitmap(new Blob([e],{type:`image/webp`}))),[Mn,Nn,Pn,Fn,In,Ln,Rn,zn,Bn,Vn,Hn,Un,Wn,Gn,Kn,qn,Jn,Yn,Xn,Zn,Qn]=await Promise.all([P(`/data/lake.json`).then(e=>e.json()),P(`/data/depth_u16.bin`).then(e=>e.arrayBuffer()),P(`/data/sdf_i16.bin`).then(e=>e.arrayBuffer()),P(`/data/relief_u16.bin`).then(e=>e.arrayBuffer()),P(`/data/buildings.json`).then(e=>e.json()),P(`/data/ortho_wide.json`).then(e=>e.json()),P(`/data/ortho_sanguinet.json`).then(e=>e.json()),P(`/data/ortho_ports.json`).then(e=>e.json()),P(`/data/ortho_south.json`).then(e=>e.json()),P(`/data/ortho_north.json`).then(e=>e.json()),P(`/data/zone.json`).then(e=>e.json()),P(`/data/zone_depth_u16.bin`).then(e=>e.arrayBuffer()),P(`/data/water_level.json`).then(e=>e.json()).catch(()=>({ngf:20.7,refNgf:20.7})),P(`/data/caton_trees.json`).then(e=>e.json()).catch(()=>[]),P(`/data/beaurivage_trees.json`).then(e=>e.json()).catch(()=>[]),P(`/data/sanguinet_ports_trees.json`).then(e=>e.json()).catch(()=>[]),P(`/data/roads_cycleways.json`).then(e=>e.json()).catch(()=>({main:[],local:[],cycle:[]})),P(`/data/sanguinet_forest_trees.json`).then(e=>e.json()).catch(()=>[]),P(`/data/sanguinet_parks.json`).then(e=>e.json()).catch(()=>[]),P(`/data/admin_borders.json`).then(e=>e.json()).catch(()=>({dept:[],commune:[]})),Promise.resolve(null)]).catch(e=>{throw An.showDownloadError(),e}),$n=(e,t=1)=>e.toLocaleString(`fr-FR`,{minimumFractionDigits:t,maximumFractionDigits:t}),er=matchMedia(`(hover: hover)`).matches?`Survolez le lac`:`Touchez le lac`,tr=new URLSearchParams(location.search).get(`reduced`)===`1`,nr=new Uint16Array(Nn),rr=new Int16Array(Pn),ir=new Uint16Array(Fn),ar=new Uint16Array(Un),{nx:I,nz:or,cell:L,xmin:sr,zmin:cr}=Mn,R={raw:nr,sdf:rr,nx:I,nz:or,cell:L,scale:Mn.scale},lr=e=>rr[e]/10,ur=(I-1)*L,dr=(or-1)*L,fr=Number.isFinite(Wn.refNgf)?Wn.refNgf:20.7,z=Number.isFinite(Wn.ngf)?Wn.ngf:fr,B=z-fr,pr=(e,t)=>{let n=(e-Hn.xmin)/Hn.cell,r=(t-Hn.zmin)/Hn.cell;if(n>=2&&r>=2&&n<Hn.nx-3&&r<Hn.nz-3){let e=n|0,t=r|0,i=n-e,a=r-t,o=t*Hn.nx+e,s=o+1,c=o+Hn.nx,l=c+1;return((ar[o]*(1-i)+ar[s]*i)*(1-a)+(ar[c]*(1-i)+ar[l]*i)*a)/Hn.scale}let i=(e-sr)/R.cell,a=(t-cr)/R.cell;if(i<0||a<0||i>=R.nx-1||a>=R.nz-1)return 0;let o=i|0,s=a|0,c=i-o,l=a-s,u=s*R.nx+o,d=u+1,f=u+R.nx,p=f+1,m=R.raw;return((m[u]*(1-c)+m[d]*c)*(1-l)+(m[f]*(1-c)+m[p]*c)*l)/R.scale},mr=(e,t)=>{let n=pr(e,t);if(n>.02)return Math.max(0,n+B);if(B>.02){let n=Math.round((e-sr)/L),r=Math.round((t-cr)/L);if(n>=0&&r>=0&&n<I&&r<or){let e=ir[r*I+n]/100;if(e<B)return B-e}}return 0},hr=(()=>{try{let e=document.createElement(`canvas`);e.width=e.height=1;let t=e.getContext(`webgl2`)||e.getContext(`webgl`);if(!t)return!1;let n=t.getExtension(`WEBGL_debug_renderer_info`),r=String(n?t.getParameter(n.UNMASKED_RENDERER_WEBGL):t.getParameter(t.RENDERER)).toLowerCase();return t.getExtension(`WEBGL_lose_context`)?.loseContext(),/intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(r)&&!/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(r)}catch{return!1}})(),V=new se({antialias:!hr,powerPreference:`high-performance`});V.setPixelRatio(Math.min(devicePixelRatio,hr?1:2)),V.setSize(innerWidth,innerHeight),V.outputColorSpace=a,V.toneMapping=4,V.toneMappingExposure=1.05,V.shadowMap.enabled=!0,V.shadowMap.type=+!hr,V.shadowMap.autoUpdate=!1,document.body.appendChild(V.domElement);var gr=Math.min(V.capabilities.getMaxAnisotropy(),hr?2:4),H=new oe;H.fog=new c(`#c6dae9`,1e-5);var _r=6378137,vr=(e,t)=>[(t-Mn.lon0)*Math.PI/180*_r*Math.cos(C.degToRad(Mn.lat0)),-(e-Mn.lat0)*Math.PI/180*_r],U=new n(48,innerWidth/innerHeight,4,26e4),yr={pos:new A(6480,1180,-960),target:new A(3820,0,-1060)};innerWidth/Math.max(innerHeight,1)<.9&&(yr.pos.set(7400,9800,-200),yr.target.set(-900,0,-1100));var br={pos:new A(980,4950,9650),target:new A(-250,0,-200)},xr={pos:new A(4292,1328,375),target:new A(4163,0,-757)},Sr={pos:new A(2050,1450,720),target:new A(1850,0,-1080)},Cr={pos:new A(2950,2150,1450),target:new A(3050,0,-900)},[wr,Tr]=vr(44.4907,-1.1819),Er={pos:new A(wr+1100,1450,Tr+2550),target:new A(wr,0,Tr)};U.position.copy(yr.pos),window.__cam=U,window.__scene=H;var W=new ge(U,V.domElement);window.__ctl=W,Object.assign(W,{enableDamping:!0,dampingFactor:.072,screenSpacePanning:!1,zoomToCursor:!0,zoomSpeed:1.25,rotateSpeed:.62,panSpeed:1,keyPanSpeed:25,minDistance:12,maxDistance:32e3,maxPolarAngle:C.degToRad(86)}),V.domElement.tabIndex=0,V.domElement.setAttribute(`aria-label`,`Vue 3D du lac — flèches pour déplacer la carte`),W.listenToKeyEvents(V.domElement),W.target.copy(yr.target),W.update(),window.__ctl=W;var Dr=()=>new Promise(e=>requestAnimationFrame(e));An.setStage(`terrain`,`Construction du maillage 3D du lac (16 tuiles LOD)…`,.38),await Dr();var Or=new k(ur,dr,I-1,or-1);Or.rotateX(-Math.PI/2),Or.translate(sr+ur/2,0,cr+dr/2);var kr=Or.attributes.position,Ar=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},jr=new Float32Array(kr.count),Mr=new Float32Array(kr.count),Nr=new Float32Array(kr.count);for(let e=0;e<kr.count;e++)jr[e]=lr(e),Mr[e]=nr[e]/Mn.scale,Nr[e]=ir[e]/100;var G=+document.getElementById(`exag`).value,Pr=4.6,Fr=e=>1+(e-1)*.04,K=()=>B>=0?B*Fr(G):B*G,Ir=(e,t)=>{let n=(e-sr)/L,r=(t-cr)/L;if(n<0||r<0||n>=I-1||r>=or-1)return{relM:Pr,edgeBlend:0};let i=n|0,a=r|0,o=n-i,s=r-a,c=a*I+i,l=c+1,u=c+I,d=u+1,f=(Nr[c]*(1-o)+Nr[l]*o)*(1-s)+(Nr[u]*(1-o)+Nr[d]*o)*s,p=(jr[c]*(1-o)+jr[l]*o)*(1-s)+(jr[u]*(1-o)+jr[d]*o)*s,m=Ar(0,18,-p),h=Math.min(n,I-1-n,r,or-1-r),g=p<-12?Ar(0,12,h):1;return{relM:f*m,edgeBlend:g}},Lr=new Float32Array(kr.count),Rr=new Float32Array(kr.count);for(let e=0;e<kr.count;e++){let t=jr[e],n=e%I,r=e/I|0,i=Math.min(n,I-1-n,r,or-1-r),a=i<26?Ar(0,26,i):1,o=Pr*(1-a);if(t>0)Lr[e]=o,Rr[e]=-Math.max(Mr[e],.22)*Ar(0,32,t)*a;else{let n=Nr[e]*Ar(0,18,-t)*a;Lr[e]=n*.96+o,Rr[e]=n*.04}}Or.setAttribute(`aYSlope`,new te(Rr,1));var zr=(e=!1)=>{let t=kr.array,n=G;for(let e=0,r=kr.count;e<r;e++)t[e*3+1]=Lr[e]+Rr[e]*n;kr.needsUpdate=!0,e||(Or.computeVertexNormals(),Or.computeBoundingSphere())};zr(!1),await new Promise(e=>requestAnimationFrame(e));var Br=matchMedia(`(max-width: 640px), (pointer: coarse)`).matches,Vr=300,Hr=(e,t,n,r,i)=>{let a=[],o=[];for(let n=e;n<t;n+=i)a.push(n);a.push(t);for(let e=n;e<r;e+=i)o.push(e);o.push(r);let s=new Uint32Array((o.length-1)*(a.length-1)*6),c=0;for(let e=0;e<o.length-1;e++){let t=o[e]*I,n=o[e+1]*I;for(let e=0;e<a.length-1;e++){let r=t+a[e],i=t+a[e+1],o=n+a[e],l=n+a[e+1];s[c++]=r,s[c++]=o,s[c++]=i,s[c++]=o,s[c++]=l,s[c++]=i}}return new te(s,1)},Ur=[];for(let e=0;e<or-1;e+=Vr){let t=Math.min(or-1,e+Vr);for(let n=0;n<I-1;n+=Vr){let r=Math.min(I-1,n+Vr),i=new de;i.attributes=Or.attributes;let a=Hr(n,r,e,t,4),o=Hr(n,r,e,t,2);i.setIndex(a);let s=sr+n*L,c=sr+r*L,l=cr+e*L,u=cr+t*L,d=new ce(new A(s,-2400,l),new A(c,200,u));i.boundingBox=d,i.boundingSphere=d.getBoundingSphere(new w),Ur.push({i0:n,i1:r,j0:e,j1:t,tGeo:i,box3:d,indices:{4:a,2:o},stride:4,mesh:null})}}var Wr=(e,t)=>(e.indices[t]||(e.indices[t]=Hr(e.i0,e.i1,e.j0,e.j1,t)),e.indices[t]),Gr=!1,Kr=new l,qr=new E,Jr=new A,Yr=(e=Gr,t=!1,n=!1)=>{U.updateMatrixWorld(),qr.multiplyMatrices(U.projectionMatrix,U.matrixWorldInverse),Kr.setFromProjectionMatrix(qr);let r=!t&&!e&&!Br&&!n&&U.position.y<750;for(let e=0;e<Ur.length;e++){let n=Ur[e];if(!n.mesh)continue;let i=Kr.intersectsBox(n.box3);if(n.mesh.visible=i,!i)continue;let a=n.stride;if(t)a=4;else{n.box3.clampPoint(U.position,Jr);let e=U.position.distanceTo(Jr),t=hr?3400:5600,i=hr?4200:6600;a=r&&(n.stride===1?e<2400:e<1800)?1:(n.stride===4?e<t:e<i)?2:4}a!==n.stride&&(n.stride=a,n.tGeo.setIndex(Wr(n,a)))}},Xr=(e,t=!1,n=!1)=>{Gr=!!e,Yr(Gr,t,n)},Zr=(()=>{let e=new Uint16Array(65536);for(let n=-32768;n<=32767;n++)e[n+32768]=t.toHalfFloat(n/10);return e})(),Qr=new Map,$r=e=>{let n=Qr.get(e);if(!n){n=new Uint16Array(65536);for(let r=0;r<65536;r++)n[r]=t.toHalfFloat(r/e);Qr.set(e,n)}return n},ei=e=>{let t=e.nx*e.nz,n=new Uint16Array(t*2),r=$r(e.scale),i=e.raw,a=e.sdf;for(let e=0;e<t;e++)n[2*e]=r[i[e]],n[2*e+1]=Zr[a[e]+32768];return{data:n,width:e.nx,height:e.nz}},ti=async e=>{let t=e.nx*e.nz,n=new Uint16Array(t*2),r=$r(e.scale),i=e.raw,a=e.sdf,o=9e5;for(let e=0;e<t;e+=o){let s=Math.min(t,e+o);for(let t=e;t<s;t++)n[2*t]=r[i[t]],n[2*t+1]=Zr[a[t]+32768];s<t&&await new Promise(e=>setTimeout(e,0))}return{data:n,width:e.nx,height:e.nz}},ni=new h(ei(R).data,R.nx,R.nz,m,r);ni.minFilter=ni.magFilter=ue,ni.needsUpdate=!0;var ri=new ie(R.nx,R.nz),ii={value:R.cell},ai=new Uint16Array(Hn.nx*Hn.nz);{let e=$r(Hn.scale);for(let t=0;t<ai.length;t++)ai[t]=e[ar[t]]}var oi=new h(ai,Hn.nx,Hn.nz,o,r);oi.minFilter=oi.magFilter=ue,oi.needsUpdate=!0;var si=hr?2:V.capabilities.maxTextureSize>=8192?4:3,ci=document.createElement(`canvas`);ci.width=(I-1)*si,ci.height=(or-1)*si;var li=ci.getContext(`2d`);li.fillStyle=`#000`,li.fillRect(0,0,ci.width,ci.height);var ui=new Path2D;for(let e of[Mn.outer,Mn.inner])e.forEach(([e,t],n)=>{let r=(e-sr)/L*si,i=(t-cr)/L*si;n?ui.lineTo(r,i):ui.moveTo(r,i)}),ui.closePath();li.fillStyle=`#fff`,li.fill(ui,`evenodd`);var di=new T(ci);di.flipY=!1,di.minFilter=re,di.generateMipmaps=!0,di.anisotropy=gr,await new Promise(e=>requestAnimationFrame(e));var fi=document.createElement(`canvas`);fi.width=512,fi.height=1;var pi=fi.getContext(`2d`,{willReadFrequently:!0}),mi=pi.createLinearGradient(0,0,512,0),hi=22,gi=[[0,`#ede0b2`],[.7,`#b5e3cc`],[1.6,`#58c7cb`],[3,`#229ac2`],[5.5,`#126da8`],[9,`#0a4886`],[14,`#062b5f`],[22,`#03122c`]];gi.forEach(([e,t])=>mi.addColorStop(e/hi,t)),pi.fillStyle=mi,pi.fillRect(0,0,512,1);var _i=pi.getImageData(0,0,512,1).data,vi=new T(fi);vi.colorSpace=a,vi.generateMipmaps=!1,vi.minFilter=ue,vi.magFilter=ue,vi.wrapS=vi.wrapT=D;var yi=((e,t,n)=>{let r=n,i=()=>(r=r*16807%2147483647)/2147483647,a=new Float32Array(e*e);for(let n=0;n<t;n++){let t=4<<n,r=Array.from({length:t*t},i),o=1/(1<<n);for(let n=0;n<e;n++)for(let i=0;i<e;i++){let s=i/e*t,c=n/e*t,l=s|0,u=c|0,d=s-l,f=c-u,p=e=>e*e*(3-2*e),m=r[u%t*t+l%t],h=r[u%t*t+(l+1)%t],g=r[(u+1)%t*t+l%t],_=r[(u+1)%t*t+(l+1)%t];a[n*e+i]+=o*((m+(h-m)*p(d))*(1-p(f))+(g+(_-g)*p(d))*p(f))}}let o=1/0,s=-1/0;for(let e of a)o=Math.min(o,e),s=Math.max(s,e);return{N:e,h:a.map(e=>(e-o)/(s-o))}})(256,5,12345),bi=document.createElement(`canvas`);bi.width=bi.height=256;var xi=bi.getContext(`2d`).createImageData(256,256);for(let e=0,t=xi.data;e<yi.h.length;e++){let n=yi.h[e]*255,r=e*4;t[r]=n,t[r+1]=n,t[r+2]=n,t[r+3]=255}bi.getContext(`2d`).putImageData(xi,0,0);var Si=new T(bi);Si.wrapS=Si.wrapT=g,Si.anisotropy=gr;var Ci=document.createElement(`canvas`);Ci.width=Ci.height=1;var wi=e=>{let t=new le(e||Ci);return t.flipY=!1,t.colorSpace=a,t.minFilter=re,t.anisotropy=gr,t.needsUpdate=!0,t},Ti=wi(Qn),[Ei,Di,Oi,ki,Ai]=Array.from({length:5},()=>wi()),ji={uHasOrtho:{value:0},uHasSang:{value:0},uHasPorts:{value:0},uHasSouth:{value:0},uHasNorth:{value:0}},Mi={uMorph:{value:1},uMorphRadius:{value:4e4},uFillGlow:{value:0}},Ni=(()=>{let e=new Float32Array(262144),t=new Float32Array(262144),n=new Float32Array(262144),r=511/ur,i=511/dr;for(let n=0;n<In.length;n++){let a=In[n][0]*.1,o=In[n][1]*.1,s=Math.round((a-sr)*r),c=Math.round((o-cr)*i);if(s<2||s>=510||c<2||c>=510)continue;let l=c*512+s;e[l]=Math.min(1,e[l]+.95),t[l]=Math.min(1,t[l]+.85),e[l-1]=Math.max(e[l-1],.45),e[l+1]=Math.max(e[l+1],.45),e[l-512]=Math.max(e[l-512],.45),e[l+512]=Math.max(e[l+512],.45)}let a=Array.isArray(Yn)?Yn:[];for(let e=0;e<a.length;e++){let t=Math.round((a[e][0]-sr)*r),o=Math.round((a[e][1]-cr)*i);t<1||t>=511||o<1||o>=511||(n[o*512+t]=Math.min(1,n[o*512+t]+.42))}let o=e=>{let t=new Float32Array(262144),n=new Float32Array(262144);for(let n=0;n<512;n++){let r=n*512;for(let n=1;n<511;n++)t[r+n]=(e[r+n-1]+e[r+n]*2+e[r+n+1])*.25}for(let e=1;e<511;e++){let r=e*512;for(let e=0;e<512;e++)n[r+e]=(t[r-512+e]+t[r+e]*2+t[r+512+e])*.25}return n},c=o(o(t)),l=o(o(n)),u=new Uint8Array(1048576);for(let t=0;t<262144;t++){let n=t*4;u[n]=Math.min(255,Math.round(e[t]*255)),u[n+1]=Math.min(255,Math.round(Math.min(1,c[t]*2.4)*255)),u[n+2]=Math.min(255,Math.round(Math.min(1,l[t]*1.9)*255)),u[n+3]=255}let d=new h(u,512,512,s);return d.minFilter=d.magFilter=ue,d.wrapS=d.wrapT=D,d.needsUpdate=!0,d})(),{groundU:Pi,groundMat:Fi}=xt({photoFlags:ji,morphShared:Mi,landNoise:Si,orthoWideTex:Ti,wideMeta:Ln,orthoSangTex:Di,sangMeta:Rn,orthoSouthTex:ki,southMeta:Bn,orthoNorthTex:Ai,northMeta:Vn}),Ii=new ae(Ct({xmin:sr,zmin:cr,W:ur,D:dr}),Fi);Ii.position.y=Pr,Ii.matrixAutoUpdate=!1,Ii.updateMatrix(),H.add(Ii);var{uniforms:q,bedMat:Li}=bt({photoFlags:ji,morphShared:Mi,dataTex:ni,gourgueTex:oi,biomeTex:Ni,maskTex:di,rampTex:vi,landNoise:Si,xmin:sr,zmin:cr,W:ur,D:dr,uNVec:ri,gourgueMeta:Hn,DMAX:hi,orthoTex:Ei,orthoWideTex:Ti,orthoSangTex:Di,orthoPortsTex:Oi,orthoSouthTex:ki,orthoNorthTex:Ai,wideMeta:Ln,sangMeta:Rn,portsMeta:zn,southMeta:Bn,northMeta:Vn,exag:G,uCellU:ii,waterDelta:B});window.__u=q;var Ri=new d;Ri.matrixAutoUpdate=!1,Ri.updateMatrix();for(let e of Ur){let t=new ae(e.tGeo,Li);t.receiveShadow=!0,t.matrixAutoUpdate=!1,t.updateMatrix(),t.frustumCulled=!1,e.mesh=t,Ri.add(t)}H.add(Ri),Xr(Br);var{waterU:J,wmat:zi}=St({morphShared:Mi,landNoise:Si,dataTex:ni,gourgueTex:oi,maskTex:di,xmin:sr,zmin:cr,W:ur,D:dr,uNVec:ri,gourgueMeta:Hn,waterDelta:B}),Bi=new ae(new k(ur,dr).rotateX(-Math.PI/2).translate(sr+ur/2,0,cr+dr/2),zi);Bi.renderOrder=1,H.add(Bi);var Y=Oe(H,V,J,q,{integrated:hr});Y.applyHour(+document.getElementById(`hour`).value);var Vi=ve({renderer:V,camera:U});W.addEventListener(`start`,()=>Vi.setInteracting(!0)),W.addEventListener(`end`,()=>Vi.setInteracting(!1)),window.__quality=Vi,window.__renderer=V,An.setStage(`buildings`,`Construction des bâtiments IGN BD TOPO & sites archéologiques…`,.54),await Dr();var Hi=await P(`/data/building_tints.json`).then(e=>e.json()).catch(()=>null),Ui=Me(H,{tints:Hi,buildingsData:In.filter(e=>!ut(e)&&!rt(e)&&!mt(e)&&!gt(e)&&!it(e)&&!tt(e)&&!at(e)&&!ot(e)&&!lt(e)&&!st(e)&&!vt(e)&&!_t(e)),getLandInfoAt:Ir,uniforms:q,groundU:Pi,groundY:Pr});hr&&(Ui.mesh.receiveShadow=!1),await Dr();var Wi=Ae(H),Gi=je(H,mr),Ki=Ne(H,pr);Ki.updateExag(G,K(),!!(document.getElementById(`drylake`)&&document.getElementById(`drylake`).checked)),await Dr();var qi=(e,t)=>{let n=(e-sr)/R.cell,r=(t-cr)/R.cell;if(n<0||r<0||n>=R.nx-1||r>=R.nz-1)return-50;let i=n|0,a=r|0,o=n-i,s=r-a,c=a*R.nx+i,l=c+1,u=c+R.nx,d=u+1,f=R.sdf;return((f[c]*(1-o)+f[l]*o)*(1-s)+(f[u]*(1-o)+f[d]*o)*s)/10},Ji=(e,t)=>{let n=(e-sr)/L,r=(t-cr)/L;if(n<0||r<0||n>=I-1||r>=or-1)return Pr;let i=n|0,a=r|0,o=n-i,s=r-a,c=a*I+i,l=c+1,u=c+I,d=u+1;return(Nr[c]*(1-o)+Nr[l]*o)*(1-s)+(Nr[u]*(1-o)+Nr[d]*o)*s},Yi=(e,t,n)=>e>0?-G*Math.max(t,.22)*Ar(0,32,e):n*Fr(G)*Ar(0,18,-e),Xi=(e,t)=>{let n=(e-sr)/L,r=(t-cr)/L;if(n<0||r<0||n>=I-1||r>=or-1)return Pr;let i=Yi(qi(e,t),pr(e,t),Ji(e,t)),a=Math.min(n,I-1-n,r,or-1-r);return a<26&&(i+=(Pr-i)*(1-Ar(0,26,a))),i};An.setStage(`ports`,`Construction des ports & plages 3D (Caton, Beau-Rivage, Estey)…`,.68),await Dr();var Zi=Pe(H,{bounds:{cx:4640,cz:-1410,len:960,wid:480},treesData:Array.isArray(Gn)?Gn:[],sampleDepthAt:mr,sampleRawDepthAt:pr,sampleReliefAt:Ji,sampleSdfAt:qi,evalTerrainY:Yi,getWaterY:K});Zi.updateLayout(!!(document.getElementById(`drylake`)&&document.getElementById(`drylake`).checked)),await Dr();var Qi=Fe(H,{treesData:Array.isArray(Kn)?Kn:[],sampleDepthAt:mr,sampleRawDepthAt:pr,sampleReliefAt:Ji,sampleSdfAt:qi,evalTerrainY:Yi,sampleGroundYAt:Xi,getWaterY:K});Qi.updateLayout(!!(document.getElementById(`drylake`)&&document.getElementById(`drylake`).checked)),await Dr();var $i=Ie(H,{treesData:Array.isArray(qn)?qn:[],sampleDepthAt:mr,sampleRawDepthAt:pr,sampleReliefAt:Ji,sampleSdfAt:qi,evalTerrainY:Yi,getWaterY:K});$i.updateLayout(!!(document.getElementById(`drylake`)&&document.getElementById(`drylake`).checked)),await Dr();var ea=(e,t)=>{let n=t*I+e;return Lr[n]+Rr[n]*G},ta=(e,t,n)=>{let r=Math.min(I-1-n,Math.max(0,Math.floor(e/n)*n)),i=Math.min(or-1-n,Math.max(0,Math.floor(t/n)*n)),a=Math.min(I-1,r+n),o=Math.min(or-1,i+n),s=Math.max(0,Math.min(1,(e-r)/Math.max(1,a-r))),c=Math.max(0,Math.min(1,(t-i)/Math.max(1,o-i))),l=ea(r,i),u=ea(a,i),d=ea(r,o),f=ea(a,o);return s+c<=1?l+s*(u-l)+c*(d-l):f+(1-s)*(d-f)+(1-c)*(u-f)},X=(e,t)=>{let n=(e-sr)/L,r=(t-cr)/L;return n<0||r<0||n>=I-1||r>=or-1?Pr:Math.max(ta(n,r,1),ta(n,r,2))};An.setStage(`land`,`Construction des routes, pistes cyclables & forêt des Landes…`,.8),await Dr();var na=hr?null:yt({maxAniso:gr}),ra=Le(H,{data:Jn,sampleGroundYAt:X,maxAniso:gr,asphalt:na});ra.updateLayout(),await Dr();var ia=Re(H,{treesData:Array.isArray(Yn)?Br?Yn.filter((e,t)=>t%2==0):Yn:[],parksData:(Array.isArray(Xn)?Xn:[]).filter(e=>!(e.kind===`pitch`&&e.pts.some(([e,t])=>qi(e,t)>-15))),sampleGroundYAt:X});ia.updateLayout();var aa=Dn(H,{sampleSdfAt:qi,sampleGroundYAt:X}),oa=ze(H,{sampleGroundYAt:X,sampleSdfAt:qi,roadPaths:[...Jn?.main||[],...Jn?.local||[]],buildingsData:In,grassCount:Br?1400:3600,flowerCount:Br?250:700}),sa=On(H),ca=null,la=null,ua=null,da=null,fa=null,pa=null,ma=null,ha=null,ga=null,_a=null,va=null,ya=null,ba=null,xa=null,Sa=null,Ca=null,wa=!1,Ta=!1,Ea=()=>{let e=!!Je(`decor`)?.wanted;wa&&(Ta||!e)&&(In=null,Jn=null)},Da=()=>Ca||(Ca=(async()=>{let[{createTownSidewalks:e},{createLakeRocksHD:t},{createStadiumStand:n},{createCafeDuLac:r},{createMuseeDuLac:i},{createNauticalClubs:a},{createSanguinetCenter:o},{createRueGrandsLacs:s},{createLeSherlock:c},{createSanguinetAssetsHD:l},{createCampingOreades:u},{createRueEgliseSanguinet:d},{createSanguinetVilleHD:f},{createSanguinetLakesideHD:p},{createSanguinetLivingWorld:m}]=await Promise.all([F(()=>import(`./townSidewalks-ClRkpi6z.js`),__vite__mapDeps([0,1,2,3])),F(()=>import(`./lakeRocksHD-DHDBzdvm.js`),__vite__mapDeps([4,2,5,6,7,8])),F(()=>import(`./stadiumStand-B6UXBhvv.js`),__vite__mapDeps([9,10,11,2,12,5])),F(()=>import(`./cafeDuLac-CGhviMHm.js`),__vite__mapDeps([13,10,14,2,3,12,5])),F(()=>import(`./museeDuLacBuilding-541-NRty.js`),__vite__mapDeps([15,10,16,2,3,12,5])),F(()=>import(`./nauticalClubs-DYcwUDBx.js`),__vite__mapDeps([17,18,2,12,5])),F(()=>import(`./sanguinetCenter-Ps-UNhE0.js`),__vite__mapDeps([19,10,20,2,12,5,21,22,8,6,7])),F(()=>import(`./rueGrandsLacs-QJoqhiH0.js`),__vite__mapDeps([23,24,2,5,6,7,8,25])),F(()=>import(`./leSherlockBuilding-D6wEhYP8.js`),__vite__mapDeps([26,10,27,2,5,6,7,8])),F(()=>import(`./sanguinetAssetsHD-Di0MkM2A.js`),__vite__mapDeps([28,10,29,2,5,6,7,8,22,21,3])),F(()=>import(`./campingOreades-DaKNRI0Z.js`),__vite__mapDeps([30,2,12,5,3,21,10])),F(()=>import(`./rueEgliseSanguinet-BB1Rp3oX.js`),__vite__mapDeps([31,10,32,2,21,3,12,5])),F(()=>import(`./sanguinetVilleHD-BtutQ_ky.js`),__vite__mapDeps([33,10,34,2,3,21,12,5])),F(()=>import(`./sanguinetLakesideHD-BhE4hqpN.js`),__vite__mapDeps([35,2,3,12,5,10])),F(()=>import(`./sanguinetLivingWorld-Di4vI1CZ.js`),__vite__mapDeps([36,37,2]))]);await cc(),ca=e(H,{roadsData:Jn,buildingsData:In,sampleGroundYAt:X,maxAniso:gr}),ka(ca.root,pt.x,pt.z,1850),la=t(H,{sampleSdfAt:qi,sampleGroundYAt:X,maxAniso:gr}),ka(la.root,4350,-820,2900),await cc(),ua=n(H,{buildingsData:In,sampleGroundYAt:X}),ka(ua.root,4244,-282,2100),da=r(H,{buildingsData:In,sampleGroundYAt:X}),ka(da.root,4963,-306,1800),fa=i(H,{sampleGroundYAt:X,maxAniso:gr}),ka(fa.root,dt.x,dt.z,1950),pa=a(H,{buildingsData:In,sampleGroundYAt:X}),ka(pa.root,3950,-700,2450),await cc(),ma=o(H,{buildingsData:In,sampleGroundYAt:X}),ka(ma.root,5015,-395,1850),ha=s(H,{sampleGroundYAt:X,surfaces:!hr,maxAniso:gr}),ka(ha.root,4800,-135,1850),ga=c(H,{sampleGroundYAt:X,maxAniso:gr}),ka(ga.root,ht.x,ht.z,1850),_a=l(H,{sampleGroundYAt:X,maxAniso:gr,onPharmacieReady:()=>{let e=ma?.root?.getObjectByName(`pharmacie-sanguinet`);e&&(e.visible=!1)}}),ka(_a.root,pt.x,pt.z,1850),Sa=u(H,{buildingsData:In,sampleGroundYAt:X}),ka(Sa.root,4860,-1710,2050),await cc(),va=d(H,{sampleGroundYAt:X,maxAniso:gr}),ka(va.root,ct.x,ct.z,1850),await cc(),ya=f(H,{sampleGroundYAt:X,roadsData:Jn,buildingsData:In,maxAniso:gr}),ka(ya.root,ft.x,ft.z,2200),await cc(),ba=p(H,{sampleGroundYAt:X,maxAniso:gr}),ka(ba.root,nt.x,nt.z,2700),await cc(),xa=m(H,{roadsData:Jn,sampleGroundYAt:X,pedCount:48,cyclistCount:18,enableCastShadow:!1}),ka(xa.root,ft.x,ft.z,1350);let h=ko[0]?.scale?.y??1;for(let e of[ua.root,da.root,fa.root,pa.root,ma.root,ha.root,ga.root,_a.root,Sa.root])e&&(e.scale.y=h,ko.push(e));lo(!0),wa=!0,Ea()})().catch(e=>{console.warn(`[SanguinetHD] chargement différé :`,e),wa=!0,Ea()}),Ca),Oa=[],ka=(e,t,n,r)=>{if(!e)return;let i=new d;i.name=`distance:${e.name||`décor`}`,i.matrixAutoUpdate=!1,i.updateMatrix(),H.add(i),i.add(e),Oa.push({g:i,x:t,z:n,dist:r})};ka($i.root,3500,-400,2400),ka(Qi.root,4980,-760,1750),ka(Zi.root,4640,-1410,2050),ka(ia.root,2200,-400,3400);var Aa=Tt(H,{data:Zn,sampleGroundYAt:Xi,getWaterY:K});Aa.updateLayout(),Gn=Kn=qn=Yn=Xn=Zn=null;var ja=null,Ma=()=>{F(async()=>{let{mountZoneMapNav:e}=await import(`./zoneMapNav-RGFXl3hH.js`);return{mountZoneMapNav:e}},__vite__mapDeps([38,2,39,40])).then(({mountZoneMapNav:e})=>{ja=e({activeZone:`lac`,initialCollapsed:!0,onSelectZone:e=>e.id===`lac`&&(Z(`z-all`)&&!Z(`z-all`).checked&&(Z(`z-all`).checked=!0,Z(`z-bay`)&&(Z(`z-bay`).checked=!1),Z(`z-val`)&&(Z(`z-val`).checked=!1),Go(!1)),Se(null),js(yr.target,yr.pos,1200),!0),onClickLakePoint:({x:e,z:t})=>{Z(`z-all`)&&!Z(`z-all`).checked&&(Z(`z-all`).checked=!0,Z(`z-bay`)&&(Z(`z-bay`).checked=!1),Z(`z-val`)&&(Z(`z-val`).checked=!1),Go(!1)),Se(null);let n=mr(e,t);Fa.trigger(e,K(),t,n>.05?`#38bdf8`:`#f5b971`),es(e,t,!0);let r=new A(e,0,t),i=U.position.clone().sub(W.target);i.y=0,i.lengthSq()<1&&i.set(.35,0,.94),i.normalize(),js(r,new A(e+i.x*1650,980,t+i.z*1650),1150)}})}).catch(()=>{})};`requestIdleCallback`in window?requestIdleCallback(Ma,{timeout:1800}):setTimeout(Ma,1200);var Na=[{name:`Plage de Caton`,lat:44.4937,lon:-1.0772,dist:520,kind:`plage`},{name:`Port de Beaurivage`,lat:44.4876,lon:-1.0748,dist:340,kind:`port`},{name:`Port de l'Estey`,lat:44.4808,lon:-1.0998,dist:850,kind:`port`},{name:`Halte du Pavillon`,lat:44.4859,lon:-1.0842,dist:700,kind:`port`},{name:`Baie de Sanguinet`,lat:44.4912,lon:-1.0792,dist:1400,kind:`ville`},{name:`Vallée engloutie de la Gourgue (14 m)`,lat:44.4945,lon:-1.114,dist:1650,kind:`fond`},{name:`Plage de Cazaux`,lat:44.525,lon:-1.148,dist:2200,kind:`plage`},{name:`Port de Navarrosse`,lat:44.4368,lon:-1.1795,dist:1350,kind:`port`},{name:`Port d'Ispe`,lat:44.4465,lon:-1.1475,dist:1350,kind:`port`},{name:`Fosse centrale (21 m)`,lat:44.4907,lon:-1.1819,dist:3200,kind:`fond`}],Pa=document.getElementById(`pois`),Fa=M(H),Ia=Na.map(e=>{let[t,n]=vr(e.lat,e.lon),r=document.createElement(`button`);return N(r,e.name,e.kind),r.onclick=()=>{if(e.name===`Plage de Caton`&&new URLSearchParams(location.search).has(`perf`)){let e=[],t=performance.now(),n=t,r=i=>{if(i>n&&e.push(i-n),n=i,i-t<3e3)return requestAnimationFrame(r);e.sort((e,t)=>e-t),console.table({"Carte prête (s)":performance.getEntriesByName(`lac-interactif`)[0]?.startTime/1e3,"Caton (images/s)":Math.round(e.length*1e3/(i-t)),"Intervalle p95 (ms)":Math.round(e[Math.floor(e.length*.95)])})};requestAnimationFrame(r)}Se(r);let i=new A(t,0,n),a=U.position.clone().sub(W.target).normalize().multiplyScalar(e.dist);a.y=Math.max(a.y,e.dist*.48),Fa.trigger(t,K(),n,be[e.kind]||`#38bdf8`),js(i,i.clone().add(a))},Pa.appendChild(r),{el:r,pos:new A(t,14,n),isArcheo:!1,kind:e.kind}}),La=document.getElementById(`archeo-card`),Ra=document.getElementById(`archeo-close`);Ra&&(Ra.onclick=()=>La.classList.remove(`open`));for(let e of[La,document.getElementById(`profile-box`)]){if(!e)continue;let t=()=>{e.inert=!e.classList.contains(`open`)};t(),new MutationObserver(t).observe(e,{attributes:!0,attributeFilter:[`class`]})}for(let e of document.querySelectorAll(`.srow input[type="range"]`)){let t=e.closest(`.srow`).querySelector(`.sval`);if(!t)continue;let n=()=>e.setAttribute(`aria-valuetext`,t.textContent.trim());n(),new MutationObserver(n).observe(t,{childList:!0,characterData:!0,subtree:!0})}var za=e=>{let t=-pr(e.x,e.z)*G,n=new A(e.x,t,e.z),r=new A(e.camDist*.45,Math.max(e.camDist*.52,26),e.camDist*.72);Fa.trigger(e.x,t,e.z,`#fbbf24`),js(n,n.clone().add(r),1050)};for(let e of Ki.sites){let t=document.createElement(`button`);t.className=`poi archeo`,N(t,e.short,`archeo`),t.onclick=()=>{if(Se(t),za(e),La){document.getElementById(`archeo-title`).textContent=e.name,document.getElementById(`archeo-meta`).textContent=`${e.period} · Prof. ${e.depthLabel}`,document.getElementById(`archeo-desc`).textContent=e.desc;let t=document.getElementById(`archeo-evidence`);if(t){let n={A:`Attesté`,R:`Restitution`,H:`Hypothèse`};t.replaceChildren();for(let[r,i]of e.evidence||[]){let e=document.createElement(`li`);e.className=`ev ev-${r}`;let a=document.createElement(`span`);a.className=`ev-tag`,a.textContent=n[r]||r,e.append(a,document.createTextNode(i)),t.appendChild(e)}}La.classList.add(`open`)}},Pa.appendChild(t),Ia.push({el:t,pos:new A(e.x,8,e.z),isArcheo:!0})}var Ba=new Set,Va=e=>{if(Ba.has(e))return;Ba.add(e);let t=document.createElement(`link`);t.rel=`prefetch`,t.href=e,document.head.appendChild(t)};{let e=document.createElement(`button`);e.type=`button`,e.className=`poi cafe-game`,e.title=`Lancer le jeu de voiture (Café du Lac)`,N(e,`Café du Lac`,`cafe`,`Jouer`),e.classList.add(`cafe-game`),e.addEventListener(`pointerenter`,()=>Va(`./jeu.html`),{once:!0,passive:!0}),e.addEventListener(`focus`,()=>Va(`./jeu.html`),{once:!0}),e.onclick=e=>{e.stopPropagation(),qa(`🎮 Lancement du jeu de voiture · Sanguinet Drive !`),window.open(`./jeu.html`,`_blank`,`noopener`)},Pa.appendChild(e);let t=X(4963,-306)+10;Ia.unshift({el:e,pos:new A(4963,t,-306),isCafeGame:!0})}{let e=document.createElement(`button`);e.type=`button`,e.className=`poi musee-hist`,e.title=`Ouvrir l’expérience historique 3D du Musée du Lac (3 800 ans)`,N(e,`Musée du Lac`,`musee`,`Histoire 3D`),e.classList.add(`musee-hist`),e.addEventListener(`pointerenter`,()=>Va(`./musee.html`),{once:!0,passive:!0}),e.addEventListener(`focus`,()=>Va(`./musee.html`),{once:!0}),e.onclick=e=>{e.stopPropagation(),qa(`🏛️ Ouverture du voyage historique 3D · Musée du Lac !`),window.open(`./musee.html`,`_blank`,`noopener`)},Pa.appendChild(e);let t=X(dt.x,dt.z)+14;Ia.unshift({el:e,pos:new A(dt.x,t,dt.z),isMuseeHist:!0})}var Ha=new A,Ua=(e,t)=>{let n=[];return e.forEach(([e,t])=>n.push(e,6,t)),new y(new de().setAttribute(`position`,new ee(n,3)),new v({color:t}))},Wa=new d;Wa.visible=!1,H.add(Wa);for(let[e,t,n,r]of Mn.measured)Wa.add(Ua([[e,n],[t,n],[t,r],[e,r],[e,n]],`#ffd23f`));var Z=e=>document.getElementById(e),Q=ye(tr);_e(),De({reducedMotion:tr,onBeforeLeave:e=>{if(e?.box&&Number.isFinite(e.box.cx)&&Number.isFinite(e.box.cz)){let{cx:t,cz:n}=e.box;Fa.trigger(t,K(),n,`#38bdf8`),js(new A(t,0,n),U.position.clone().lerp(new A(t,320,n+420),.28),320)}}});var Ga=e=>{let t=Math.floor(e),n=Math.round((e-t)*60),r=n===60?t+1:t,i=n===60?0:n;return`${String(r).padStart(2,`0`)} h ${String(i).padStart(2,`0`)}`},Ka=0,qa=(e,{persist:t=!1,hydro:n=!1,progress:r=null}={})=>{let i=Z(`app-toast`);i&&(i.textContent=e,i.classList.toggle(`hydro`,!!n),r===null?i.style.removeProperty(`--toast-prog`):i.style.setProperty(`--toast-prog`,C.clamp(r,0,1).toFixed(4)),i.classList.add(`show`),clearTimeout(Ka),t||(Ka=setTimeout(()=>{i.classList.remove(`show`),n&&setTimeout(()=>{i.classList.contains(`show`)||i.classList.remove(`hydro`)},260)},n?1850:2400)))};Z(`toggle-ui`).onclick=()=>{let e=Z(`ui`).classList.toggle(`collapsed`);Z(`toggle-ui`).textContent=e?`⚙ Réglages`:`✕`,Z(`toggle-ui`).setAttribute(`aria-expanded`,String(!e))};var Ja=`lac-sanguinet:panel-sections`,Ya={};try{Ya=JSON.parse(localStorage.getItem(Ja)||`{}`)}catch{Ya={}}for(let e of document.querySelectorAll(`#ui-body details.sec`))Ya[e.dataset.sec]&&(e.open=!0),e.addEventListener(`toggle`,()=>{Ya[e.dataset.sec]=e.open;try{localStorage.setItem(Ja,JSON.stringify(Ya))}catch{}});Z(`ui`).classList.add(`collapsed`),Z(`toggle-ui`).textContent=`⚙ Réglages`,Z(`toggle-ui`).setAttribute(`aria-expanded`,`false`),Z(`read`).textContent=er;var Xa=[...document.querySelectorAll(`#light-presets .pill`)],Za=[...document.querySelectorAll(`#water-styles .pill`)];Xa.forEach(e=>{e.onclick=()=>{for(let e of Xa)e.classList.remove(`active`);e.classList.add(`active`),As();let t=ke[e.dataset.light]?.hour??13.5,n=+Z(`hour`).value,r=0;Q.to(`hour`,n,t,680,(t,n)=>{Z(`hour`).value=t,Z(`hourv`).textContent=Ga(t);let i=performance.now();n>=1?Y.applyPreset(e.dataset.light):i-r>=32&&(r=i,Y.applyHour(t,!0,!0)),jo()&&(H.fog.density=0)},`inout`)}});var Qa=!1,$a=()=>{Qa||(Qa=!0,jn(`ortho_wide_preview`).catch(()=>jn(`ortho_wide`)).then(e=>{e&&Ti.image===Ci&&(Ti.image=e,Ti.dispose(),Ti.needsUpdate=!0)}).catch(()=>{}),Xe(`sang`,!0),Br||(Xe(`photo`,!0),Xe(`nord`,!0),Xe(`sud`,!0)))},eo=e=>{e>0&&$a(),q.uPhotoWater.value=e/100,Z(`pwater`).value=e,Z(`pwv`).textContent=`${Math.round(e)} %`},to=`hybrid`,no=()=>{let e=Z(`drylake`)&&Z(`drylake`).checked?`dry`:to;we({mode:e,depthStops:gi,dMax:hi})},ro=(e,t=!1)=>{if(e===`natural`&&$a(),![`bathy`,`natural`,`hybrid`].includes(e))return;for(let t of Za)t.classList.toggle(`active`,t.dataset.style===e);to=e,q.uMode.value=e===`natural`?1:e===`hybrid`?2:0;let n=+(e===`natural`),r=+(e===`hybrid`),i=e===`natural`?`#061524`:`#074458`;Z(`pwater`).value=0,Z(`pwv`).textContent=`0 %`,t?(Q.cancel(`natMix`),Q.cancel(`hybMix`),Q.cancel(`pwater`),Q.cancel(`wtint`),q.uNatMix.value=n,q.uHybMix.value=r,q.uPhotoWater.value=0,J.uTint.value.set(i)):(Q.to(`natMix`,q.uNatMix.value,n,420,e=>{q.uNatMix.value=e},`inout`),Q.to(`hybMix`,q.uHybMix.value,r,420,e=>{q.uHybMix.value=e},`inout`),Q.to(`pwater`,q.uPhotoWater.value,0,420,e=>{q.uPhotoWater.value=e},`inout`),Q.color(`wtint`,J.uTint.value,i,420,J.uTint.value,`inout`)),no()};for(let e of Za)e.onclick=()=>ro(e.dataset.style,!1);var io=0;Z(`hour`).oninput=e=>{Q.cancel(`hour`),As();let t=+e.target.value;Z(`hourv`).textContent=Ga(t);for(let e of Xa)e.classList.remove(`active`);Y.applyHour(t,!0),jo()&&(H.fog.density=0),clearTimeout(io),io=setTimeout(()=>{Y.applyHour(t,!1),jo()&&(H.fog.density=0)},110)};var ao=z,oo=()=>{let e=Z(`ngf`),t=Z(`ngf-ref-mark`);if(e&&t){let n=+e.min,r=+e.max,i=Math.min(Math.max((ao-n)/(r-n),0),1);t.style.left=`calc(6px + (100% - 12px) * ${i.toFixed(4)})`,t.title=`Niveau réel : ${$n(ao,2)} m NGF (${Wn.source||`SMBVLB / SIRIL`})`}Z(`ngf-ref-txt`)&&(Z(`ngf-ref-txt`).textContent=`Réel · ${$n(ao,2)} m`)},so=null,co=null,lo=(e=!0)=>{let t=!!(Z(`lakeonly`)&&Z(`lakeonly`).checked),n=!Z(`roads`)||Z(`roads`).checked,r=!Z(`decor`)||Z(`decor`).checked,i=!!(Z(`adminborders`)&&Z(`adminborders`).checked);Zi.setVisible(!t),Qi.setVisible(!t),$i.setVisible(!t),ra.setVisible(!t&&n),ua?.setVisible?.(!t),da?.setVisible?.(!t),fa?.setVisible?.(!t),pa?.setVisible?.(!t),ma?.setVisible?.(!t),ha?.setVisible?.(!t),ga?.setVisible?.(!t),_a?.setVisible?.(!t),va?.setVisible?.(!t),ya?.setVisible?.(!t),ba&&(ba.root.visible=!t),ca&&(ca.root.visible=!t),la&&(la.root.visible=!t),Sa?.setVisible?.(!t),ia.setVisible(!t&&q.uPhotoLand.value<.55),Aa.setVisible(i),xs?.updateLayout(),co&&co.setVisible(!t&&r),e&&(V.shadowMap.needsUpdate=!0)},uo=()=>{let e=!!(Z(`drylake`)&&Z(`drylake`).checked);Ki.updateExag(G,K(),e),Zi.updateLayout(e),Qi.updateLayout(e),$i.updateLayout(e),lo()},fo=()=>{let e=!!(Z(`drylake`)&&Z(`drylake`).checked);Ki.updateExag(G,K(),e),Zi.updateLayout(e),Qi.updateLayout(e),$i.updateLayout(e),ra.updateLayout(),ca?.updateLayout?.(),ia.updateLayout(),ua?.updateLayout?.(),da?.updateLayout?.(),fa?.updateLayout?.(),pa?.updateLayout?.(),ma?.updateLayout?.(),ha?.updateLayout?.(),ga?.updateLayout?.(),_a?.updateLayout?.(),va?.updateLayout?.(),ya?.updateLayout?.(),la?.updateLayout?.(),Aa.updateLayout(),co&&co.updateLayout(),lo()},po=0,mo=null,$=null,ho=[...document.querySelectorAll(`#ngf-eras .era-btn`)],go=e=>{for(let t of ho){let n=t.dataset.ngf===`real`?ao:+t.dataset.ngf;t.classList.toggle(`active`,Math.abs(e-n)<.18)}},_o=(e,t=!1)=>{if(z=e,Z(`ngf`)&&(Z(`ngf`).value=z.toFixed(2)),Z(`ngfv`)&&(Z(`ngfv`).textContent=`${$n(z,2)} m NGF`),Z(`ngf-delta`)){let e=z-ao;Math.abs(e)<.005?(Z(`ngf-delta`).textContent=`réel`,Z(`ngf-delta`).style.color=`rgba(110, 231, 183, 0.85)`):(Z(`ngf-delta`).textContent=`${e>0?`+`:`−`}${$n(Math.abs(e),2)} m`,Z(`ngf-delta`).style.color=e>0?`#7dd3fc`:`#fb923c`)}if(go(z),$)return;B=z-fr;let n=K();Bi.position.y=n,q.uWaterDelta.value=B,J.uWaterDelta.value=B,Ki.updateExag(G,n,!!(Z(`drylake`)&&Z(`drylake`).checked)),Gi.refreshExag(G,n),so&&so(),t?(clearTimeout(po),po=setTimeout(fo,85)):fo()},vo=(e,t=1100)=>{tr?(mo=null,_o(e,!1)):mo={from:z,to:e,elapsed:0,ms:t}},yo=0,bo=0;Z(`exag`).oninput=e=>{G=+e.target.value,q.uExag.value=G,Z(`exv`).textContent=`×`+G,Bi.position.y=K(),yo||=requestAnimationFrame(()=>{yo=0,zr(!0),Ki.updateExag(G,K(),!!(Z(`drylake`)&&Z(`drylake`).checked)),Gi.refreshExag(G,K()),so&&so()}),clearTimeout(bo),bo=setTimeout(()=>{Or.computeVertexNormals(),Or.computeBoundingSphere(),fo()},90)},oo(),_o(z,!1),Z(`ngf`)&&(Z(`ngf`).oninput=e=>{mo=null,$&&Lo(!0),_o(+e.target.value,!0)}),Z(`ngf-ref-btn`)&&(Z(`ngf-ref-btn`).onclick=()=>vo(ao,850));var xo={losa:{pos:new A(4920,620,-260),target:new A(4225,-20,-990)},estey:{pos:new A(3980,760,-80),target:new A(3150,-35,-985)},matocq:{pos:new A(3650,1450,680),target:new A(1950,-60,-1280)}};for(let e of ho)e.onclick=()=>{vo(e.dataset.ngf===`real`?ao:+e.dataset.ngf,1150);let t=e.dataset.era;if(t){Z(`drylake`)&&Z(`drylake`).checked&&(Z(`drylake`).checked=!1,Lo()),Z(`archeo`)&&!Z(`archeo`).checked&&(Z(`archeo`).checked=!0,Vo());let e=xo[t];e&&js(e.target,e.pos,1200)}};var So=e=>{let t=e/100;q.uAbsorb.value=1/(1.8+t*t*65),J.uClear.value=t,Z(`opv`).textContent=`${Math.round(e)} %`};So(+Z(`op`).value),Z(`op`).oninput=e=>So(+e.target.value),eo(+Z(`pwater`).value),Z(`pwater`).oninput=e=>{Q.cancel(`pwater`),eo(+e.target.value)};var Co=()=>{Wa.visible=Z(`zone`)?Z(`zone`).checked:!1};Co(),Z(`zone`)&&(Z(`zone`).onchange=Co);var wo=e=>{e>0&&$a();let t=C.clamp(e/100,0,1);q.uPhotoLand.value=t,Pi.uPhotoLand.value=t,ra.setPhotoLand(t),ia!==void 0&&ia.setVisible(!(Z(`lakeonly`)&&Z(`lakeonly`).checked)&&t<.55),Z(`pland`)&&(Z(`pland`).value=Math.round(e)),Z(`plv`)&&(Z(`plv`).textContent=`${Math.round(e)} %`)};wo(Z(`pland`)?+Z(`pland`).value:0),Z(`pland`)&&(Z(`pland`).oninput=e=>wo(+e.target.value));var To=2.2,Eo=1.35,Do=new j(`#7dd3fc`,0);Do.position.set(-4e3,-5200,3500),H.add(Do);var Oo=new j(`#e0f2fe`,0);Oo.position.set(4500,-2800,-4e3),H.add(Oo);var ko=[Ui.mesh,ia.root,Zi.root,Qi.root,$i.root].filter(Boolean),Ao=new b(`#060f1a`),jo=()=>!!(Z(`lakeonly`)&&Z(`lakeonly`).checked),Mo=(e=!0)=>{let t=jo(),n=()=>{document.body.classList.toggle(`lake-only`,t),q.uLakeOnly.value=+!!t,J.uLakeOnly.value=+!!t;let e=t?2:0,n=!t||!(Z(`wire`)&&Z(`wire`).checked),r=Li.transparent!==t||Li.side!==e||Li.depthWrite!==n;Li.transparent=t,Li.side=e,Li.depthWrite=n,r&&(Li.needsUpdate=!0),Ii.visible=!t,Ui.mesh.visible=!t&&Z(`bldg`).checked,Y.skyObj.visible=!t,Y.setSkyAlpha(+!t),Do.intensity=t?To:0,Oo.intensity=t?Eo:0,H.background=t?Ao:null,t?H.fog.density=0:Y.applyHour(+Z(`hour`).value,!0,!0);for(let e of ko)e.scale.y=1;W.maxPolarAngle=C.degToRad(t?152:86)};if(e||tr){Q.cancel(`lakeOnly`),n();return}Li.transparent=!0,Li.needsUpdate=!0,Ii.visible=!0,Ui.mesh.visible=Z(`bldg`).checked,Y.skyObj.visible=!0,H.background=null,t||Y.applyHour(+Z(`hour`).value,!0,!0);let r=t?0:H.fog.density,i=t?H.fog.density:0;W.maxPolarAngle=C.degToRad(t?152:86),Q.to(`lakeOnly`,q.uLakeOnly.value,+!!t,520,(e,t)=>{q.uLakeOnly.value=e,J.uLakeOnly.value=e,Do.intensity=To*e,Oo.intensity=Eo*e,Y.setSkyAlpha(1-e),H.fog.density=i+(r-i)*t;let a=Math.max(.02,1-e);for(let e of ko)e.scale.y=a;t>=1&&(n(),lo())},`inout`)},No=(e=!1)=>{let t=!!(Z(`wire`)&&Z(`wire`).checked);e?(q.uWire.value=+!!t,jo()&&(Li.depthWrite=!t,Li.needsUpdate=!0)):Q.to(`wire`,q.uWire.value,+!!t,320,(e,n)=>{q.uWire.value=e,jo()&&(n>=1||!t)&&(Li.depthWrite=!t,Li.needsUpdate=!0)})},Po=2e3,Fo=-21.2,Io=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},Lo=(e=!1)=>{let t=!!(Z(`drylake`)&&Z(`drylake`).checked),n=Z(`dry-chip`),r=z-fr;if(e||tr){$=null,Q.cancel(`dry`),Mi.uFillGlow.value=0,n?.classList.remove(`animating`),B=r,q.uWaterDelta.value=B,J.uWaterDelta.value=B,Bi.position.y=K(),q.uDry.value=+!!t,J.uFade.value=+!t,Bi.visible=!t,no(),uo();return}let i=$?B:t?r:Fo,a=t?Fo:r,o=Math.max(1,Math.abs(r-Fo)),s=C.clamp(Math.abs(a-i)/o,.28,1);$={dry:t,elapsed:0,ms:Math.round(Po*s),from:i,to:a,dry0:q.uDry.value,lastToastT:-1e9},B=i,q.uWaterDelta.value=B,J.uWaterDelta.value=B,Bi.position.y=K(),Bi.visible=B>-21.05,J.uFade.value=t?1:.15,n?.classList.add(`animating`),no();let c=C.clamp((i-Fo)/o,0,1);qa(t?`Vidange du lac…`:`Remplissage du lac…`,{persist:!0,hydro:!0,progress:c})},Ro=e=>{if(!$)return;let t=z-fr;$.dry||($.to=t),$.elapsed+=e;let n=Math.min($.elapsed/$.ms,1),r=Io(0,1,n),i=$.dry?r**1.38:r**.72;B=$.from+($.to-$.from)*i,q.uWaterDelta.value=B,J.uWaterDelta.value=B;let a=K();Bi.position.y=a,Bi.visible=B>-21.05,q.uDry.value=$.dry?$.dry0+(1-$.dry0)*Io(.5,1,n):$.dry0*(1-Io(0,.36,n)),J.uFade.value=$.dry?1-Io(.86,1,n):Io(0,.12,n),Mi.uFillGlow.value=Math.sin(Math.PI*n)*(1-Io(.88,1,n));let o=performance.now();if(o-$.lastToastT>65||n>=1){$.lastToastT=o;let e=Math.max(.5,t-Fo),r=C.clamp((B-Fo)/e,0,1),i=fr+B;qa($.dry?`Vidange · ${i>.2?`${$n(i,1)} m NGF`:`fosse centrale`}`:`Remplissage · ${$n(Math.max(0,i),1)} m NGF`,{persist:n<1,hydro:!0,progress:r}),so&&so()}if(n>=1){let e=$.dry;$=null,Mi.uFillGlow.value=0,Z(`dry-chip`)?.classList.remove(`animating`),B=z-fr,q.uWaterDelta.value=B,J.uWaterDelta.value=B,Bi.position.y=K(),q.uDry.value=+!!e,J.uFade.value=+!e,Bi.visible=!e,uo(),so&&so(),qa(e?`Vallée asséchée · fond visible`:`Lac rempli · ${$n(z,2)} m NGF`,{hydro:!0,progress:+!e})}};Lo(!0),Z(`drylake`)&&(Z(`drylake`).onchange=()=>Lo(!1));var zo=()=>{let e=Z(`bldg`).checked&&!jo();Ui.mesh.visible=e,e&&Da(),V.shadowMap.needsUpdate=!0};zo(),Z(`bldg`).onchange=zo,Mo(!0),Z(`lakeonly`)&&(Z(`lakeonly`).onchange=()=>{Mo(!1),jo()||lo()}),No(!0),Z(`wire`)&&(Z(`wire`).onchange=()=>No(!1));var Bo=()=>!!(Z(`archeo`)&&Z(`archeo`).checked),Vo=()=>{let e=Bo();Ki.setVisible(e),!e&&La&&La.classList.remove(`open`),V.shadowMap.needsUpdate=!0};Vo(),Z(`archeo`)&&(Z(`archeo`).onchange=Vo),Z(`roads`)&&(Z(`roads`).onchange=()=>lo(!0)),Z(`decor`)&&(Z(`decor`).onchange=()=>lo(!0)),Z(`adminborders`)&&(Z(`adminborders`).onchange=()=>lo(!1));var Ho=`vestiges`,Uo=(e,t=!1)=>{let n=Ho;if(Ho=e,e!==`vestiges`&&Z(`archeo`)&&!Z(`archeo`).checked&&(Z(`archeo`).checked=!0,Vo()),Ki.setRestitutionMode(e),Ki.updateExag(G,K(),!!(Z(`drylake`)&&Z(`drylake`).checked)),!t&&!tr&&e!==`vestiges`&&n!==e){Ki.setElevationProgress(0),Q.to(`archeoRise`,0,1,520,e=>Ki.setElevationProgress(e),`out`);let e=Ki.sites[0],t=1/0;for(let n of Ki.sites){let r=Math.hypot(n.x-W.target.x,n.z-W.target.z);r<t&&(t=r,e=n)}e&&Fa.trigger(e.x,-pr(e.x,e.z)*G+1.2,e.z,`#fbbf24`)}else Q.cancel(`archeoRise`),Ki.setElevationProgress(1);V.shadowMap.needsUpdate=!0;for(let t of Wo)t.classList.toggle(`active`,t.dataset.restit===e)},Wo=[...document.querySelectorAll(`#archeo-modes .pill`)];Uo(`vestiges`,!0);for(let e of Wo)e.onclick=()=>Uo(e.dataset.restit,!1);var Go=(e=!0)=>{let t=!Z(`z-all`)||Z(`z-all`).checked,n=Z(`z-bay`)?Z(`z-bay`).checked:!1,r=Z(`z-val`)?Z(`z-val`).checked:!1,i=+!!t,a=+!!n,o=+!!r;e?(Q.to(`zx`,q.uZoneMask.value.x,i,460,e=>{q.uZoneMask.value.x=e,J.uZoneMask.value.x=e},`inout`),Q.to(`zy`,q.uZoneMask.value.y,a,460,e=>{q.uZoneMask.value.y=e,J.uZoneMask.value.y=e},`inout`),Q.to(`zz`,q.uZoneMask.value.z,o,460,e=>{q.uZoneMask.value.z=e,J.uZoneMask.value.z=e},`inout`),t?js(yr.target,yr.pos,1200):n&&r?js(Cr.target,Cr.pos,1200):n?js(xr.target,xr.pos,1100):r&&js(Sr.target,Sr.pos,1100)):(q.uZoneMask.value.set(i,a,o),J.uZoneMask.value.set(i,a,o))};Z(`z-all`)&&(Z(`z-all`).onchange=()=>{Z(`z-all`).checked?(Z(`z-bay`)&&(Z(`z-bay`).checked=!1),Z(`z-val`)&&(Z(`z-val`).checked=!1)):!Z(`z-bay`).checked&&!Z(`z-val`).checked&&(Z(`z-all`).checked=!0),Go(!0)});for(let e of[`z-bay`,`z-val`])Z(e)&&(Z(e).onchange=()=>{let e=Z(`z-bay`)&&Z(`z-bay`).checked||Z(`z-val`)&&Z(`z-val`).checked;Z(`z-all`)&&(Z(`z-all`).checked=!e),Go(!0)});Go(!1);var Ko=(e=!1)=>{let t=+!!Z(`iso`).checked;e?q.uLines.value=t:Q.to(`iso`,q.uLines.value,t,300,e=>{q.uLines.value=e})};Ko(!0),Z(`iso`).onchange=()=>Ko(!1);var qo=(e=!1)=>{let t=Z(`caust`)?+!!Z(`caust`).checked:0;e?q.uCaustics.value=t:Q.to(`caust`,q.uCaustics.value,t,320,e=>{q.uCaustics.value=e})};qo(!0),Z(`caust`)&&(Z(`caust`).onchange=()=>qo(!1));var Jo=()=>{Pa.style.display=Z(`showpoi`).checked?``:`none`};Jo(),Z(`showpoi`).onchange=Jo,Z(`compass`).onclick=()=>{let e=U.position.clone().sub(W.target),t=Math.hypot(e.x,e.z);js(W.target,new A(W.target.x,U.position.y,W.target.z+t),700)};var Yo=Ce({camera:U,controls:W,reducedMotion:tr,minY:()=>jo()?null:12}),{isMeasureMode:Xo,getLastProfile:Zo,closeMeasurePanel:Qo,renderProfileSVG:$o,updateSonar:es,refreshSonar:ts}=un({$:Z,nf:$n,cam:U,transect:Gi,cursor3D:Wi,clickPing:Fa,camFlight:Yo,archeo:Ki,poiItems:Ia,getExag:()=>G,getWaterY:K,sampleDepthAt:mr,flyTo:(e,t,n)=>js(e,t,n),flySite:za,syncArcheo:Vo,showToast:qa,homeTarget:yr.target});so=ts,addEventListener(`keydown`,e=>{e.key===`Escape`&&((Xo()||Z(`profile-box`).classList.contains(`open`))&&Qo(),La&&La.classList.contains(`open`)&&La.classList.remove(`open`))});var ns=new _,rs=new ie,is=new u(new A(0,1,0),0),as=new A,os={point:as},ss=new A,cs=e=>(is.constant=-K(),rs.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1),ns.setFromCamera(rs,U),ns.ray.intersectPlane(is,as)?os:null),ls=Z(`probe-tip`),us=Z(`probe-dot`),ds=Z(`probe-val`),fs=Z(`probe-tag`),ps=()=>{Wi.hide(),Gi.clearPreview(),ls.classList.remove(`show`)},ms=e=>{let t=Math.min(511,Math.max(0,Math.round(e/hi*511)))*4;return`rgb(${_i[t]}, ${_i[t+1]}, ${_i[t+2]})`};Z(`legend-bar`)&&(Z(`legend-bar`).style.background=`linear-gradient(90deg, ${gi.map(([e,t])=>`${t} ${(e/hi*100).toFixed(2)}%`).join(`, `)})`),Z(`legend-ticks`)&&(Z(`legend-ticks`).innerHTML=[0,5,10,15,hi].map(e=>`<span style="left:${(e/hi*100).toFixed(2)}%">${e} m</span>`).join(``));var hs=null,gs=null,_s=0,vs=!1;V.domElement.addEventListener(`pointerdown`,e=>{Ts.isActive()?(gs=null,vs=!0,ps(),Ds()):(gs={x:e.clientX,y:e.clientY},_s=performance.now(),vs=!0,ps())}),window.addEventListener(`pointerup`,()=>{vs=!1}),V.domElement.addEventListener(`pointerup`,e=>{if(!gs)return;let t=Math.hypot(e.clientX-gs.x,e.clientY-gs.y),n=performance.now()-_s;if(t>4.5)return;let r=cs(e);if(!Xo()){if(hs=e,r&&e.button===0&&n<260){Se(null);let e=mr(r.point.x,r.point.z);Fa.trigger(r.point.x,K(),r.point.z,e>.05?`#38bdf8`:`#f5b971`),ss.set(r.point.x,0,r.point.z),Yo.focusPoint(ss,{zoomFactor:.84,minDist:220,maxDist:5200,maxArc:520})}return}if(!r)return;let i=Gi.addPoint(r.point,G,K());i.state===`first`?Z(`profile-info`).innerHTML=`<b>Coupe bathymétrique</b> — cliquez le 2ᵉ point sur le lac`:i.state===`complete`&&$o(i.profile)}),V.domElement.addEventListener(`pointermove`,e=>{vs||(hs=e)}),V.domElement.addEventListener(`pointerleave`,ps),addEventListener(`pointermove`,e=>{e.target!==V.domElement&&ps()},{passive:!0});var ys=()=>{if(!hs)return;let e=hs;hs=null;let t=cs(e);if(!t){ps();return}let n=Math.round((t.point.x-sr)/L),r=Math.round((t.point.z-cr)/L);if(n<0||r<0||n>=I||r>=or){ps();return}let i=mr(t.point.x,t.point.z),a=Nr[r*I+n],o=Mn.measured.some(([e,n,r,i])=>t.point.x>e&&t.point.x<n&&t.point.z>r&&t.point.z<i);if(Xo()){let e=Gi.previewPoint(t.point,G,K());e&&!Zo()&&(Z(`profile-info`).innerHTML=`<b>Aperçu</b> · Distance <b>${$n(e.dist,0)} m</b> · Profondeur <b>${$n(e.dEnd)} m</b> (cliquez pour valider)`)}if(Z(`read`).textContent=i>0?`Profondeur ≈ ${$n(i)} m — ${o?`relevée`:`estimée`}`:jo()?er:`Terre (+${$n(a)} m IGN)`,Wi.setPoint(t.point.x,t.point.z,i,G,K()),i>.05&&es(t.point.x,t.point.z),i>.05){let t=ms(i);us.style.background=t,us.style.boxShadow=`0 0 0 1px rgba(224, 242, 254, 0.55), 0 0 8px ${t}`,ds.textContent=`${$n(i)} m`,fs.textContent=o?`relevée`:`estimée`;let n=e.clientX>innerWidth-160,r=n?e.clientX-18:e.clientX+20,a=Math.max(58,Math.min(innerHeight-62,e.clientY-14));ls.style.transform=n?`translate3d(${r}px, ${a}px, 0) translateX(-100%)`:`translate3d(${r}px, ${a}px, 0)`,ls.classList.add(`show`)}else ls.classList.remove(`show`)};addEventListener(`resize`,()=>{U.aspect=innerWidth/innerHeight,U.updateProjectionMatrix(),Vi.resize()});var bs=0,xs=null,Ss=null,Cs=()=>xs?Promise.resolve(xs):(Ss||=F(async()=>{let{createSpecialistController:e}=await import(`./specialistModes-DWYL9hUo.js`);return{createSpecialistController:e}},__vite__mapDeps([41,2])).then(({createSpecialistController:e})=>(xs=e({$:Z,scene:H,toXZ:vr,sampleGroundYAt:Xi,sampleRawDepthAt:pr,getWaterY:K,getExag:()=>G,poiRoot:Pa,poiItems:Ia,flyTo:(...e)=>js(...e),flySite:za,archeo:Ki,clickPing:Fa,requestDataPart:Xe,setWaterStyle:ro,photoLand:wo,syncBldg:zo,syncSceneryVisibility:lo,syncArcheoVisibility:Vo,forceRender:()=>V.render(H,U),showToast:qa}),xs)),Ss),ws=Bt({$:Z,setWaterStyle:ro,syncBldg:zo,syncSceneryVisibility:lo,syncArcheoVisibility:Vo,updateViewShiftWant:()=>zs(),requestDataPart:Xe,showToast:qa,onProfileChange:(e,t)=>{if(e===`specialistes`){let e=kn.get(`sub`);Cs().then(n=>{n.setActive(!0,{initialSub:e||null,openDrawer:t?.openDrawer!==!1}),V.render(H,U)})}else xs&&xs.setActive(!1)}}),Ts=Sn({$:Z,cam:U,ctl:W,renderer:V,scene:H,env:Y,studioBg:Ao,HOME:yr,INTRO_FROM:br,uniforms:q,waterU:J,water:Bi,morphShared:Mi,geo:Or,ignBuildings:Ui,roadsLayer:ra,riseRoots:ko,archeo:Ki,getLakeDecor:()=>co,getExag:()=>G,setExag:e=>{G=e},getCurNgf:()=>z,setCurNgf:e=>{z=e},getWaterDelta:()=>B,setWaterDelta:e=>{B=e},getWaterY:K,isLakeOnly:jo,applyExag:zr,setTerrainDetail:Xr,syncArcheoExag:fo,syncSceneryVisibility:lo,syncLakeOnly:Mo,setLoaderPaused:Ve,updateViewShiftWant:()=>zs(),getViewShiftWant:()=>Rs,setViewShift:e=>{Ls=e},getLoadEl:()=>pc,willAutoStartTour:()=>{if(oc||ws.getCurrent()!==`touriste`)return!1;try{return localStorage.getItem(fc)!==`1`}catch{return!1}},onIntroDone:({skippedEarly:e,deferToTour:t})=>{if(ws.getCurrent()===`projet`&&ws.openProjectCard(),!(e||oc||!t||ws.getCurrent()!==`touriste`)&&typeof Fs?.start==`function`){try{localStorage.setItem(fc,`1`)}catch{}Fs.start()}}}),{startIntro:Es,endIntro:Ds,stepIntro:Os,stepSun:ks,cancelSun:As}=Ts,js=(e,t,n=null)=>{Ds(),Yo.flyTo(e,t,n)};V.domElement.addEventListener(`dblclick`,e=>{if(Xo())return;let t=cs(e);t&&(Se(null),Fa.trigger(t.point.x,K(),t.point.z,`#38bdf8`),ss.set(t.point.x,0,t.point.z),Yo.focusPoint(ss,{zoomFactor:.46,minDist:160,maxDist:2200,maxArc:620}))}),Z(`home`).onclick=()=>{Se(null),js(yr.target,yr.pos,1250)},Z(`bay`).onclick=()=>{Se(null),js(xr.target,xr.pos,1100)},Z(`deep`).onclick=()=>{Se(null),js(Er.target,Er.pos,1200)};var Ms=!1,Ns={style:`natural`,hour:15,clear:.45},Ps=(e,t=!1)=>{if(Ms=!!e,Z(`btn-cinema`)&&Z(`btn-cinema`).classList.toggle(`active`,Ms),document.body.classList.toggle(`cinema-mode`,Ms),Ms){t||(Ns={style:to,hour:+Z(`hour`).value,clear:J.uClear.value}),ro(`natural`,!0),J.uClear.value=.62,J.uCinema.value=1;let e=Y.applyPreset(`cinema`);Z(`hour`)&&(Z(`hour`).value=e),Z(`hourv`)&&(Z(`hourv`).textContent=Ga(e)),t||qa(`Mode Cinéma · Golden Hour activé`)}else{J.uCinema.value=0;let e=Ns||{style:`natural`,hour:15,clear:.45};ro(e.style,!0),J.uClear.value=e.clear,Z(`hour`)&&(Z(`hour`).value=e.hour),Z(`hourv`)&&(Z(`hourv`).textContent=Ga(e.hour)),Y.applyHour(e.hour),t||qa(`Mode Cinéma désactivé`)}};Z(`btn-cinema`)&&(Z(`btn-cinema`).onclick=()=>Ps(!Ms,!1)),Ps(!0,!0);var Fs=cn({camera:U,controls:W,sampleGroundYAt:Xi,setWaterStyle:ro,getWaterStyle:()=>to,applyHour:e=>Y.applyHour(e,!0,!0),getHour:()=>+Z(`hour`).value,setClarity:e=>{let t=Math.max(0,Math.min(1,e));q.uAbsorb.value=1/(1.8+t*t*65),J.uClear.value=t},getClarity:()=>J.uClear.value,setWire:e=>{q.uWire.value=e},getWire:()=>q.uWire.value,setPhotoLandFast:e=>{let t=Math.max(0,Math.min(1,e));q.uPhotoLand.value=t,Pi.uPhotoLand.value=t,ra.setPhotoLand(t)},getPhotoLand:()=>q.uPhotoLand.value,setExagBoost:e=>{q.uExagBoost.value=e},setExagDiscrete:e=>{G=e,q.uExag.value=e,q.uExagBoost.value=0,zr(!0),fo()},getExag:()=>G,setLakeOnly:e=>{let t=Z(`lakeonly`);t&&t.checked!==!!e&&(t.checked=!!e,Mo(!0))},getLakeOnly:()=>jo(),setDryLakeFast:e=>{Bi.visible=!e,J.uFade.value=+!e},setSceneDecorVisible:(e,t=!1)=>{let n=!!e&&!jo(),r=n&&(t||!!Z(`bldg`)?.checked);ra.setVisible(n&&(t||!Z(`roads`)||Z(`roads`).checked)),co&&co.setVisible(n&&(!Z(`decor`)||Z(`decor`).checked));for(let e of ko){if(!e)continue;let t=e===Ui.mesh?r:n;e.scale.y=t?1:.02,e.visible=t}Ui.mesh.visible=r,n&&lo(!0)},setWaterLevelFast:e=>{z=e,B=z-fr,Bi.position.y=K(),q.uWaterDelta.value=B,J.uWaterDelta.value=B},restoreWaterLevel:e=>_o(e,!1),getNgf:()=>z,refNgf:ao,setFillGlow:e=>{Mi.uFillGlow.value=e},onTourToggle:e=>{Ve(e),e?(Ds(),ps(),Ls=0,Rs=0,U.clearViewOffset(),U.updateProjectionMatrix(),Xr(!0,!1,!0)):(zs(),Xr(Br,!1,!1),Y.updateShadowFocus(U.position,W.target,!0))}}),Is=Z(`compass-needle`),Ls=0,Rs=0,zs=()=>{if(document.body.classList.contains(`intro`)||document.body.classList.contains(`tour-on`)){Rs=0;return}let e=Z(`ui`);Rs=innerWidth>=640&&!e.classList.contains(`collapsed`)?e.getBoundingClientRect().right/2:0};zs(),addEventListener(`resize`,()=>{zs(),!Ts.isActive()&&!document.body.classList.contains(`tour-on`)&&Ls>.25&&U.setViewOffset(innerWidth,innerHeight,-Ls,0,innerWidth,innerHeight)}),Z(`toggle-ui`).addEventListener(`click`,zs),document.getElementById(`qd-home`)?.addEventListener(`click`,()=>Z(`home`)?.click()),document.getElementById(`qd-bay`)?.addEventListener(`click`,()=>Z(`bay`)?.click()),document.getElementById(`qd-gourgue`)?.addEventListener(`click`,()=>{let[e,t]=vr(44.4945,-1.114),n=new A(e,0,t);js(n,n.clone().add(new A(580,620,920)),1150)}),document.getElementById(`qd-deep`)?.addEventListener(`click`,()=>Z(`deep`)?.click()),document.getElementById(`qd-ngf`)?.addEventListener(`click`,()=>{Z(`ui`)?.classList.contains(`collapsed`)&&Z(`toggle-ui`)?.click()});var Bs=document.getElementById(`qd-ngf`),Vs=Z(`ngfv`);if(Bs&&Vs){let e=()=>{Bs.textContent=Vs.textContent.trim()};e(),new MutationObserver(e).observe(Vs,{childList:!0,characterData:!0,subtree:!0})}var Hs=e=>{if(Ts.isActive())return;if(document.body.classList.contains(`tour-on`)){Ls!==0&&(Ls=0,U.clearViewOffset());return}if(Math.abs(Rs-Ls)<.25&&Ls===Rs)return;let t=tr?1:1-Math.exp(-Math.min(e,50)*.011);Ls+=(Rs-Ls)*t,Math.abs(Rs-Ls)<.25&&(Ls=Rs),Ls>.25?U.setViewOffset(innerWidth,innerHeight,-Ls,0,innerWidth,innerHeight):U.clearViewOffset()},Us=[],Ws=-1e9,Gs=[`ui`,`top-tools`,`zone-map-card`,`hud-left`,`src`,`sonar-box`,`archeo-card`,`profile-box`,`spec-drawer`,`project-card`,`ps-console`],Ks=e=>{Ws=e,Us=[];for(let e of Gs){let t=document.getElementById(e);if(!t)continue;let n=getComputedStyle(t);if(n.display===`none`||n.visibility===`hidden`||+n.opacity<.05)continue;let r=t.getBoundingClientRect();r.width>0&&r.height>0&&Us.push(r)}},qs=(e,t,n,r)=>{for(let i of Us)if(n>i.left-6&&e<i.right+6&&r>i.top-6&&t<i.bottom+6)return!0;return!1},Js=en({toggleBtn:Z(`btn-ps`),getProfileLabel:()=>{let e=document.body.dataset.profile||`touriste`,t=document.body.dataset.specSub;return t?`${e}/${t}`:e},getWaterNgf:()=>Z(`ngfv`)?.textContent?.trim()||`20,70 m NGF`}),Ys=new URLSearchParams(location.search).get(`perf`)===`1`,Xs=null,Zs=0,Qs=performance.now(),$s=0;Ys&&(Xs=document.createElement(`div`),Xs.style.cssText=`position:fixed;bottom:44px;right:14px;z-index:60;padding:6px 10px;border-radius:11px;font:500 11px/1.35 ui-monospace,Consolas,monospace;color:#e2f1ff;background:var(--glass-bg-strong,rgba(8,16,28,0.82));border:1px solid rgba(125,211,252,0.22);pointer-events:none;white-space:pre;`,document.body.appendChild(Xs));var ec=xe({idleAfterMs:1650,sleepIntervalMs:240}),tc=new A,nc=new f,rc={presenting:!1,step(){}};typeof navigator<`u`&&`xr`in navigator&&F(async()=>{let{setupLakeVR:e}=await import(`./webxrMode-BLuD-E-l.js`);return{setupLakeVR:e}},__vite__mapDeps([42,43,2,44])).then(({setupLakeVR:e})=>{rc=e({renderer:V,scene:H,camera:U,controls:W,homePos:yr.pos,homeTarget:yr.target,onEnter:()=>{Ds(),ps()}})}).catch(()=>{});var ic=!1,ac=-1e9;V.setAnimationLoop(e=>{if(!ic){bs=e;return}let t=Math.min(Math.max(e-bs,0),50);bs=e;let n=rc.presenting;n&&rc.step(t/1e3),Ts.hasSunAnim()&&ks(t),Ts.isActive()&&Os(t);let r=Ts.isActive(),i=Ts.hasSunAnim(),a=Q.step(t);if(mo){mo.elapsed+=t;let e=Math.min(mo.elapsed/mo.ms,1),n=e<.5?4*e*e*e:1-(-2*e+2)**3/2,r=mo.from+(mo.to-mo.from)*n;if(e>=1){let e=mo.to;mo=null,_o(e,!1)}else _o(r,!0)}$&&Ro(t);let o=!r&&!!xs?.step(t*.001);Hs(t),r||ys();let s=Fs.step(t),c=!s&&Yo.step(t);s||c||r||n||W.update(),!s&&!r&&!n&&W.target.y>0&&(W.target.y=0),!s&&!jo()&&!n&&U.position.y<12&&(U.position.y=12);let l=U.position.distanceToSquared(tc)>1e-4||1-Math.abs(U.quaternion.dot(nc))>1e-10;(l||vs)&&(ac=performance.now()),tc.copy(U.position),nc.copy(U.quaternion);for(let e of Oa){let t=!r&&Math.hypot(U.position.x-e.x,U.position.y,U.position.z-e.z)<e.dist;e.g.visible!==t&&(e.g.visible=t)}let u=!!xa&&U.position.y<420&&!!xa.root.parent?.visible;xa&&xa.root.visible!==u&&(xa.root.visible=u);let d=U.position.y<750&&(Oa[0].g.visible||Oa[1].g.visible||Oa[2].g.visible||u||q.uCaustics.value>.5&&!(Z(`drylake`)&&Z(`drylake`).checked)),f=!!(s||n||l||r||c||i||mo||$||a||d||o||Wi.group.visible||Fa.group.visible||Math.abs(Rs-Ls)>.25);if(!n&&!ec.shouldRender(e,f))return;let p=e/1e3;if(J.uTime.value=p,q.uTime.value=p,Oa[3]?.g.visible&&(ia.updateWind(p),oa.update(p)),r||sa.update(Math.min(t,50)/1e3,p,U.position,jo()),!r&&u){let e=Z(`hour`)?+Z(`hour`).value:14,n=e<7.5||e>18.8;xa.update(Math.min(t,50)/1e3,U.position,n),ba?.setNightGlow?.(n?.85:.15),ya?.setNightGlow?.(n?.85:.12)}Y.skyObj.visible&&!r&&Y.updateClouds(p),r||ra.updateLod(U.position),Wi.update(p,U),Fa.update(U);let m=vs||l||c;(s||r||m||performance.now()-ac<350)&&Xr(s||Br||r||(Gr?U.position.y>480:U.position.y>580),r,s||m||Vi.state.integrated),Oa[2].g.visible&&Zi.update(p,U.position),Oa[1].g.visible&&Qi.update(p,U.position),Oa[0].g.visible&&$i.update(p,U.position),aa.update(p,U.position),co&&co.update(U.position,p);let h=C.radToDeg(W.getAzimuthalAngle()).toFixed(1);if(h!==Is._az&&(Is.style.transform=`rotate(${h}deg)`,Is._az=h),!r&&!s&&(ja?.setCameraPose(U.position,W.target),!vs&&performance.now()-ac>220&&Y.updateShadowFocus(U.position,W.target)),!r&&Pa.style.display!==`none`){U.updateMatrixWorld(),!vs&&(!Us.length||e-Ws>1200)&&Ks(e);let t=Bo(),n=[];Pa._archeoFirst||=[...Ia.filter(e=>e.isArcheo),...Ia.filter(e=>!e.isArcheo)];let r=t?Pa._archeoFirst:Ia;for(let e of r){let r=(!xs||xs.shouldShowPoi(e))&&!(e.isArcheo&&!t)&&!(e.isCafeGame&&(jo()||U.position.distanceTo(e.pos)>2600))&&!(e.isMuseeHist&&(jo()||U.position.distanceTo(e.pos)>3200)),i=0,a=0,o=0,s=0;if(r&&(Ha.copy(e.pos).project(U),r=Ha.z<1&&Ha.x>=-1.02&&Ha.x<=1.02&&Ha.y>=-1.02&&Ha.y<=1.02,i=(Ha.x*.5+.5)*innerWidth,a=(-Ha.y*.5+.5)*innerHeight),r){e.shown&&!e.w&&(e.w=e.el.offsetWidth,e.h=e.el.offsetHeight);let t=e.w||42+e.el.textContent.length*7.2,c=e.h||26,l=t*.5,u=Math.max(0,l-10);i-l<8?o=Math.min(u,8-(i-l)):i+l>innerWidth-8&&(o=-Math.min(u,i+l-(innerWidth-8)));let d=i+o-l,f=i+o+l,p=a-15-c,m=a+3;if(d<4||f>innerWidth-4||p<6||m>innerHeight-6)r=!1;else if(qs(d-2,p-2,f+2,m+2))r=!1;else{let t=[d-3,p-3,f+3,m],i=n.find(e=>t[0]<e[2]&&t[2]>e[0]&&t[1]<e[3]&&t[3]>e[1]);i?e.isCafeGame||e.isMuseeHist?(s=Math.min(0,i[1]-4-m),t=[d-3,p+s-3,f+3,m+s],n.push(t)):r=!1:n.push(t)}}if(r!==e.shown&&(e.el.style.display=r?``:`none`,e.shown=r,r&&!e.w&&(e.w=e.el.offsetWidth,e.h=e.el.offsetHeight)),r){let t=`${o.toFixed(1)}px`;t!==e.dxStr&&(e.el.style.setProperty(`--poi-dx`,t),e.dxStr=t);let n=`${s.toFixed(1)}px`;n!==e.dyStr&&(e.el.style.setProperty(`--poi-dy`,n),e.dyStr=n);let r=`${i.toFixed(1)}px ${a.toFixed(1)}px`;r!==e.tr&&(e.el.style.translate=r,e.tr=r)}}}n||Vi.frame(t,e,!!(r||c||i||mo||$||a));let g=performance.now();V.render(H,U);let _=performance.now()-g;if(Js.tick(_,V,Vi.state,f,U.position),Xs){let e=performance.now();Zs++,$s+=e-g;let t=e-Qs;if(t>=500){let n=Math.round(Zs*1e3/t),r=($s/Zs).toFixed(1),i=V.info.render,a=V.info.memory,o=Vi.state;Xs.textContent=`${n} FPS${f?``:` (veille)`} · ${r} ms · PR ${o.pixelRatio.toFixed(2)} (${V.domElement.width}×${V.domElement.height})\n${i.calls} draws · ${(i.triangles/1e3).toFixed(0)}k tri · ${a.geometries} geo · ${a.textures} tex · ${V.info.programs?.length||0} prog`,Zs=0,$s=0,Qs=e}}}),addEventListener(`beforeunload`,()=>{V.setAnimationLoop(null),Y.dispose(),Ui.dispose(),Wi.dispose(),Fa.dispose(),Gi.dispose(),Ki.dispose(),ra.dispose?.(),na?.dispose(),Aa.dispose?.(),xs?.dispose?.(),ua?.dispose?.(),da?.dispose?.(),fa?.dispose?.(),pa?.dispose?.(),ma?.dispose?.(),ha?.dispose?.(),ga?.dispose?.(),_a?.dispose?.(),va?.dispose?.(),ya?.dispose?.(),ba?.dispose?.(),xa?.dispose?.(),ca?.dispose?.(),la?.dispose?.(),Sa?.dispose?.(),Zi.dispose?.(),Qi.dispose?.(),$i.dispose?.(),ia.dispose?.(),co?.dispose?.();for(let e of Ur)e.tGeo.dispose();Or.dispose(),Ii.geometry.dispose(),Bi.geometry.dispose(),Li.dispose(),zi.dispose(),Fi.dispose(),ni.dispose(),oi.dispose(),Ni.dispose(),di.dispose(),vi.dispose(),Si.dispose(),Ei.dispose(),Ti.dispose(),Di.dispose(),Oi.dispose(),ki.dispose(),Ai.dispose(),V.dispose()});var oc=!1;{let e=location.hash.startsWith(`#`)?location.hash.slice(1):``;if(e.includes(`=`)){let t=new URLSearchParams(e),n=t.get(`m`);if(n&&[`bathy`,`natural`,`hybrid`].includes(n)&&ro(n,!0),t.has(`ngf`)){let e=parseFloat(t.get(`ngf`));Number.isFinite(e)&&_o(C.clamp(e,7,21.6))}if(t.has(`h`)){let e=parseFloat(t.get(`h`));if(Number.isFinite(e)){let t=C.clamp(e,6.5,20.5);Z(`hour`).value=t,Z(`hourv`).textContent=Ga(t),Y.applyHour(t)}}if(t.has(`ex`)){let e=parseInt(t.get(`ex`),10);Number.isFinite(e)&&e>=1&&e<=30&&(Z(`exag`).value=e,Z(`exag`).dispatchEvent(new Event(`input`)))}t.get(`dry`)===`1`&&Z(`drylake`)&&(Z(`drylake`).checked=!0,Lo(!0));let r=t.get(`ar`);r&&[`vestiges`,`strict`,`domaine`].includes(r)&&(Z(`archeo`)&&(Z(`archeo`).checked=!0,Vo()),Uo(r));let i=t.get(`v`)?.split(`,`).map(Number);i&&i.length===5&&i.every(Number.isFinite)&&(W.target.set(i[0],0,i[1]),U.position.set(i[2],Math.max(12,i[3]),i[4]),W.update(),es(i[0],i[1]),oc=!0)}}Z(`btn-share`)&&(Z(`btn-share`).onclick=async()=>{let e=new URLSearchParams;e.set(`v`,[Math.round(W.target.x),Math.round(W.target.z),Math.round(U.position.x),Math.round(U.position.y),Math.round(U.position.z)].join(`,`)),to!==`hybrid`&&e.set(`m`,to),Math.abs(z-ao)>=.01&&e.set(`ngf`,z.toFixed(2));let t=+Z(`hour`).value;Math.abs(t-17)>=.05&&e.set(`h`,t.toFixed(1)),G!==1&&e.set(`ex`,String(G)),Z(`drylake`)?.checked&&e.set(`dry`,`1`),Bo()&&e.set(`ar`,Ho);let n=`#${e.toString()}`;try{history.replaceState(null,``,n)}catch{}let r=`${location.origin}${location.pathname}${location.search}${n}`;try{await navigator.clipboard.writeText(r),qa(`Lien de la vue copié dans le presse-papiers`)}catch{qa(`Lien mis à jour dans la barre d’adresse`)}}),Z(`btn-shot`)&&(Z(`btn-shot`).title=`Télécharger une capture PNG haute définition avec cartouche (Maj+Clic : image brute sans cartouche)`,Z(`btn-shot`).onclick=e=>{let t=V.getPixelRatio(),n=Math.min(window.devicePixelRatio||1,2);n>t&&V.setPixelRatio(n),V.render(H,U);let r=V.domElement,i=document.createElement(`canvas`);i.width=r.width,i.height=r.height;let a=i.getContext(`2d`);if(a.drawImage(r,0,0),n!==t&&V.setPixelRatio(t),!e.shiftKey){let e=i.width/Math.max(innerWidth,1),t=Math.round(18*e),n=!!(Z(`drylake`)&&Z(`drylake`).checked),r=n?`Lac asséché`:to===`bathy`?`Bathymétrie`:to===`natural`?`Naturel`:`Hybride IGN`,o=z-ao,s=`${r} · ${Math.abs(o)<.02?`${$n(z,2)} m NGF (réel)`:`${$n(z,2)} m NGF (${o>0?`+`:`−`}${$n(Math.abs(o),2)} m)`} · Relief ×${G} · ${Ga(+Z(`hour`).value)}`;a.save(),a.font=`300 ${Math.round(13*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let c=a.measureText(`Lac de Cazaux-Sanguinet 3D`).width;a.font=`300 ${Math.round(11*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let l=a.measureText(s).width,u=Math.round(148*e),d=Math.round(Math.max(c,l,u)+28*e),f=Math.round(58*e),p=t,m=i.height-f-t;a.fillStyle=`rgba(10, 17, 27, 0.80)`,a.strokeStyle=`rgba(255, 255, 255, 0.12)`,a.lineWidth=Math.max(1,e),a.beginPath(),a.roundRect(p,m,d,f,Math.round(11*e)),a.fill(),a.stroke(),a.fillStyle=`#eef5fc`,a.font=`300 ${Math.round(13*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,a.textBaseline=`top`,a.fillText(`Lac de Cazaux-Sanguinet 3D`,p+Math.round(14*e),m+Math.round(9*e)),a.fillStyle=`rgba(203, 219, 236, 0.88)`,a.font=`300 ${Math.round(10.5*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,a.fillText(s,p+Math.round(14*e),m+Math.round(26*e));let h=n?Ee:to===`natural`?Te:gi,g=p+Math.round(14*e),_=m+Math.round(43*e),v=Math.round(5*e),y=a.createLinearGradient(g,0,g+u,0);for(let[e,t]of h)y.addColorStop(Math.min(1,Math.max(0,e/hi)),t);a.fillStyle=y,a.beginPath(),a.roundRect(g,_,u,v,v*.5),a.fill(),a.fillStyle=`rgba(203, 219, 236, 0.82)`,a.font=`300 ${Math.round(9.5*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`,a.textBaseline=`middle`,a.fillText(`0 → 22 m`,g+u+Math.round(7*e),_+v*.5);let b=`© IGN (LiDAR HD · BD ORTHO) · OpenStreetMap · i-Boating · CRESS`;a.font=`300 ${Math.round(10*e)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;let x=Math.round(a.measureText(b).width+20*e),S=Math.round(24*e),C=i.width-x-t,w=i.height-S-t;C>p+d+Math.round(12*e)&&(a.fillStyle=`rgba(10, 17, 27, 0.72)`,a.beginPath(),a.roundRect(C,w,x,S,Math.round(9*e)),a.fill(),a.stroke(),a.fillStyle=`rgba(203, 219, 236, 0.85)`,a.fillText(b,C+Math.round(10*e),w+S*.5)),a.restore()}i.toBlob(t=>{if(!t)return;let n=URL.createObjectURL(t),r=document.createElement(`a`);r.href=n,r.download=`lac_cazaux_sanguinet_3d.png`,r.click(),setTimeout(()=>URL.revokeObjectURL(n),1500),qa(e.shiftKey?`Capture PNG brute enregistrée`:`Capture PNG avec cartouche enregistrée`)},`image/png`)});var sc=(e,t,n)=>{let r=e.image;e.image=t,e.dispose(),r&&r!==Ci&&typeof r.close==`function`&&r.close(),e.needsUpdate=!0,n&&(ji[n].value=1)},cc=()=>new Promise(e=>requestAnimationFrame(e)),lc=async()=>{for(await He();Q.active||Yo.active||mo||$||vs||performance.now()-ac<850;)await cc(),await He()},uc=Promise.resolve(),dc=(e,t,n)=>(uc=uc.then(async()=>{await lc(),await cc(),await lc(),sc(e,t,n),await cc()}),uc);We({decor:async()=>{let[{loadDecorModels:e},{loadLandmarks:t},{createLakeDecor:n}]=await Promise.all([F(()=>import(`./decorAssets-9o6zcKrv.js`),__vite__mapDeps([45,46,5,2,6,7,8])),F(()=>import(`./landmarks-Cf38IDCT.js`),__vite__mapDeps([47,8,2,5,6,7])),F(()=>import(`./lakeDecor-C9hei71c.js`),__vite__mapDeps([48,10,49,2,8,5,6,7,50]))]),[r,i,a]=await Promise.all([e(),P(`/data/marine.json`,`decor`).then(e=>e.json()).catch(()=>null),t().catch(()=>({}))]);await lc(),await cc();let o=n(H,{models:r,landmarks:a,toXZ:vr,sampleSdfAt:qi,sampleGroundYAt:Xi,sampleSurfaceYAt:X,sampleRawDepthAt:pr,getWaterY:K,roads:Jn,buildings:In,marine:i});Ta=!0,Ea(),o.setVisible(!1),await lc(),await cc(),o.upgradePirogues(),o.upgradeReeds(),await V.compileAsync(o.root,U,H).catch(()=>{}),await lc(),await cc(),co=o,co.setVisible(!jo()&&(!Z(`decor`)||Z(`decor`).checked)),await cc(),await lc(),V.shadowMap.needsUpdate=!0},sang:async()=>{let[e,t]=await Promise.all([jn(`ortho_sanguinet`,`sang`),jn(`ortho_ports`,`sang`)]);await dc(Di,e,`uHasSang`),await dc(Oi,t,`uHasPorts`)},photo:async()=>{let[e,t]=await Promise.all([jn(`ortho_wide`,`photo`),jn(`ortho`,`photo`)]);await dc(Ti,e,null),await dc(Ei,t,`uHasOrtho`)},nord:async()=>dc(Ai,await jn(`ortho_north`,`nord`),`uHasNorth`),sud:async()=>dc(ki,await jn(`ortho_south`,`sud`),`uHasSouth`),detail:async()=>{let[e,t,n]=await Promise.all([P(`/data/lake_5m.json`,`detail`).then(e=>e.json()),P(`/data/depth_5m_u16.bin`,`detail`).then(e=>e.arrayBuffer()),P(`/data/sdf_5m_i16.bin`,`detail`).then(e=>e.arrayBuffer())]),r={raw:new Uint16Array(t),sdf:new Int16Array(n),nx:e.nx,nz:e.nz,cell:e.cell,scale:e.scale};await lc();let i=await ti(r);await lc(),await cc(),ni.image=i,ni.dispose(),ni.needsUpdate=!0,ri.set(r.nx,r.nz),ii.value=r.cell,R=r}});var fc=`lac-sanguinet:first-tour-v10`,pc=Z(`load`),mc=(e=null,t=`touriste`)=>{if(performance.mark(`lac-interactif`),ic=!0,bs=performance.now(),pc.classList.add(`done`),ws.apply(t,{openProjectCard:!1}),wo(92),oc||tr){V.shadowMap.needsUpdate=!0,document.body.classList.remove(`intro`),zs(),t===`projet`&&ws.openProjectCard(),pc.animate([{opacity:1},{opacity:0}],{duration:600,easing:`ease`,fill:`forwards`}).onfinish=()=>pc.remove();for(let[e,t,n]of hn){let r=Z(e);r&&r.animate([{opacity:0,transform:`translateY(${n}px)`},{opacity:1,transform:`none`}],{duration:700,delay:t,easing:`cubic-bezier(0.22, 1, 0.36, 1)`,fill:`backwards`})}}else Es(e),V.render(H,U),pc.animate([{opacity:1},{opacity:0}],{duration:320,easing:`ease`,fill:`forwards`}).onfinish=()=>pc.remove()};Ut(Z(`data-parts`)),Wt(Z(`data-state`)),An.setStage(`shaders`,`Compilation des shaders WebGL & initialisation GPU…`,.92),await Dr(),await V.compileAsync(H,U).catch(()=>{}),V.shadowMap.needsUpdate=!1,V.render(H,U),An.sceneReady(mc),Ue();