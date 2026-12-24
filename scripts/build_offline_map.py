import json, math, pathlib, collections, re, sys
if len(sys.argv)!=2: raise SystemExit("Usage: python3 scripts/build_offline_map.py output-directory-from-extract")
from PIL import Image, ImageDraw, ImageFont
p=pathlib.Path(__file__).resolve().parents[1]
data=pathlib.Path(sys.argv[1]).resolve()
def load(n): return json.load(open(data/(n+'.geojson')))['features']
places=load('places')
pharms=[]; keys=set()
for f in load('pharmacies'):
 a=f['properties']; x,y=f['geometry']['coordinates']; name=a['name'].strip()
 k=(name.lower(),round(x,4),round(y,4))
 if k in keys: continue
 keys.add(k)
 near=min(places,key=lambda q:(q['geometry']['coordinates'][0]-x)**2*.39+(q['geometry']['coordinates'][1]-y)**2)
 district=a.get('addr_city') or near['properties']['name']
 address=' '.join(filter(None,[a.get('addr_housenumber'),a.get('addr_street')]))
 address=', '.join(filter(None,[address,a.get('addr_postcode'),'London, United Kingdom'])) if address or a.get('addr_postcode') else 'Street address not recorded · London, United Kingdom'
 pharms.append(dict(name=name,district=district,address=address,lat=y,lng=x,osm_type=a['osm_type'],osm_id=str(a['osm_id']),opening_hours=a.get('opening_hours',''),phone=a.get('phone',''),website=a.get('website','')))
pharms.sort(key=lambda q:(q['lat']-51.5074)**2+.39*(q['lng']+.1278)**2)
(p/'database/pharmacies.json').write_text(json.dumps(pharms,ensure_ascii=False,separators=(',',':')))
print('pharmacies',len(pharms),flush=True)
out=p/'client/public/map'; out.mkdir(parents=True,exist_ok=True)
roads=load('roads'); parks=load('parks'); print('loaded',flush=True)
def xy(lon,lat,z):
 n=(2**z)*256; return (n*(lon+180)/360,n*(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2)
def bounds(coords):
 return min(c[0] for c in coords), min(c[1] for c in coords),max(c[0] for c in coords),max(c[1] for c in coords)
def polys(g):
 return [g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []
def lines(g):
 return [g['coordinates']] if g['type']=='LineString' else g['coordinates'] if g['type']=='MultiLineString' else []
fontpath=str(p/'client/public/fonts/DMSans_400Regular.ttf')
fontbold=str(p/'client/public/fonts/DMSans_700Bold.ttf')
for z in range(10,16):
 x0,y0=xy(-.54,51.70,z); x1,y1=xy(.35,51.25,z)
 bx0,by0,bx1,by1=int(x0//256),int(y0//256),int(x1//256),int(y1//256)
 buckets=collections.defaultdict(list)
 def add(kind, points, label='', holes=[]):
  if not points:return
  pts=[xy(c[0],c[1],z) for c in points]
  b=bounds(pts)
  for tx in range(max(bx0,int((b[0]-7)//256)),min(bx1,int((b[2]+7)//256))+1):
   for ty in range(max(by0,int((b[1]-7)//256)),min(by1,int((b[3]+7)//256))+1):
    buckets[tx,ty].append((kind,pts,label,holes))
 for f in parks:
  for poly in polys(f['geometry']):
   add(f['properties']['kind'],poly[0],holes=[[xy(*c,z) for c in ring] for ring in poly[1:]])
 for f in roads:
  kind=f['properties']['kind'].split('_')[0]
  if z<=11 and kind not in ('motorway','trunk','river','primary'):continue
  if z<=12 and kind in ('residential','unclassified','tertiary'):continue
  if z==13 and kind in ('residential','unclassified'):continue
  for line in lines(f['geometry']): add(kind,line,f['properties'].get('name',''))
 for f in places:
  kind=f['properties']['place']
  if z<=11 and kind not in ('city','town'):continue
  if z<=13 and kind=='neighbourhood':continue
  add('label',[f['geometry']['coordinates']],f['properties']['name'])
 fonts={k:ImageFont.truetype(fontpath,k) for k in (9,10,11,12)}
 order={'park':0,'water':1,'river':2,'residential':3,'unclassified':3,'tertiary':4,'secondary':5,'primary':6,'trunk':7,'motorway':8,'label':9}
 for tx in range(bx0,bx1+1):
  dpath=out/str(z)/str(tx); dpath.mkdir(parents=True,exist_ok=True)
  for ty in range(by0,by1+1):
   im=Image.new('RGB',(256,256),'#f1f3ee'); d=ImageDraw.Draw(im)
   entries=sorted(buckets[tx,ty],key=lambda q:order.get(q[0],3)); occupied=[]
   def local(pts):return [(x-tx*256,y-ty*256) for x,y in pts]
   for kind,pts,label,holes in entries:
    if kind in ('label',): continue
    coords=local(pts)
    if kind in ('park','water'):
     d.polygon(coords,fill='#cae6cd' if kind=='park' else '#a9d9ec')
     for ring in holes:d.polygon(local(ring),fill='#f1f3ee')
    elif kind=='river':
     d.line(coords,fill='#93cde1',width=max(1,z-11))
    else:
     width= max(1, (z-12)*2) if kind in ('motorway','trunk','primary') else max(1,z-12) if kind in ('secondary','tertiary') else max(1,z-13)
     d.line(coords,fill='#c4c8c0',width=width+2)
     d.line(coords,fill='#f8dca1' if kind in ('motorway','trunk') else '#fff0c7' if kind=='primary' else '#fff',width=width)
   for kind,pts,label,holes in entries:
    if kind!='label':continue
    x,y=local(pts)[0]
    if not 5<x<251 or not 8<y<248:continue
    f=fonts[11 if z>=13 else 10]; b=d.textbbox((x,y),label,font=f,anchor='mm',stroke_width=2)
    if any(not(b[2]<q[0] or b[0]>q[2] or b[3]<q[1] or b[1]>q[3]) for q in occupied):continue
    if b[0]<0 or b[2]>256:continue
    occupied.append(b); d.text((x,y),label,anchor='mm',font=f,fill='#435964',stroke_width=2,stroke_fill='#f6f7f4')
   im.save(dpath/(str(ty)+'.png'),optimize=True)
 print('tiles',z,(bx1-bx0+1)*(by1-by0+1),flush=True)
