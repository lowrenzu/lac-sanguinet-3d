import json, math, numpy as np
from PIL import Image, ImageDraw
IMG=r'C:/Users/funky/AppData/Local/Temp/claude/0e2e94df87c01343/fccd82eb-5b1e-4498-b985-17bbf2653958/images/1.webp'
a=np.array(Image.open(IMG).convert('RGB')).astype(int)
X0,X1,Y0,Y1=49,1878,237,1024
sub=a[Y0:Y1,X0:X1]
water=(sub[...,2]>sub[...,0]+25)
j=json.load(open('water.json'))
rel=[e for e in j['elements'] if e['type']=='relation'][0]
outer=[(p['lat'],p['lon']) for p in rel['members'][0]['geometry']]
inner=[(p['lat'],p['lon']) for p in rel['members'][1]['geometry']]
clat,clon=44.4910,-1.0813
def merc(lat,lon):
    return (lon+180)/360, 0.5-math.log(math.tan(math.pi/4+math.radians(lat)/2))/(2*math.pi)
cx,cy=merc(clat,clon)
W,H=X1-X0,Y1-Y0
def mask(S,dx=0,dy=0):
    m=Image.new('L',(W,H),0);d=ImageDraw.Draw(m)
    f=lambda ll:((merc(*ll)[0]-cx)*S+W/2+dx,(merc(*ll)[1]-cy)*S+H/2+dy)
    d.polygon([f(p) for p in outer],fill=1)
    d.polygon([f(p) for p in inner],fill=0)
    return np.array(m).astype(bool)
def iou(S,dx=0,dy=0):
    m=mask(S,dx,dy);return (m&water).sum()/(m|water).sum()
best=None
for k in [0.75,1.0,1.25,1.5,2.0]:
    S=512*2**15.38*k
    print(k,round(iou(S),3))
