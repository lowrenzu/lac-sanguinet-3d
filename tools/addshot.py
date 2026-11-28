import json,sys
# usage: python tools/addshot.py lat lon zoom unit "x,y,v;x,y,v;..."
lat,lon,z,unit,txt=float(sys.argv[1]),float(sys.argv[2]),float(sys.argv[3]),sys.argv[4],sys.argv[5]
L=[[float(a) for a in t.split(',')] for t in txt.strip().strip(';').split(';') if t.strip()]
sh=json.load(open('tools/shots.json'))
sh=[s for s in sh if not (abs(s['lat']-lat)<1e-6 and abs(s['lon']-lon)<1e-6 and abs(s['zoom']-z)<1e-6)]
sh.append({"img":None,"unit":unit,"k":0.8,"lat":lat,"lon":lon,"zoom":z,"rect":[0,800,0,int(sys.argv[6]) if len(sys.argv)>6 else 704],"labels":L})
json.dump(sh,open('tools/shots.json','w'));print('shots',len(sh),'labels',len(L))
