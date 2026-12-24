from osgeo import ogr,gdal
import json, os, math, sys
from pathlib import Path
if len(sys.argv)!=3: raise SystemExit("Usage: python3 scripts/extract_osm.py london.osm.pbf output-directory")
pbf=Path(sys.argv[1]).resolve(); outpath=Path(sys.argv[2]).resolve();outpath.mkdir(parents=True,exist_ok=True)
gdal.SetConfigOption('OSM_CONFIG_FILE',str(Path(__file__).with_name('osmconf.ini')))
gdal.SetConfigOption('OGR_INTERLEAVED_READING','YES')
ds=ogr.Open(str(pbf))
for n in ['points','lines','multipolygons','multilinestrings','other_relations']:
 layer=ds.GetLayerByName(n)
 print(n,[layer.GetLayerDefn().GetFieldDefn(i).GetName() for i in range(layer.GetLayerDefn().GetFieldCount())],flush=True)
filters={
 'points':"amenity='pharmacy' OR place IN ('city','town','suburb','neighbourhood')",
 'lines':"highway IN ('motorway','trunk','primary','secondary','tertiary','residential','unclassified','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link') OR waterway='river'",
 'multipolygons':"amenity='pharmacy' OR leisure IN ('park','garden','nature_reserve','recreation_ground') OR natural IN ('water','wood') OR landuse IN ('forest','grass','recreation_ground','meadow') OR waterway='riverbank'",
 'multilinestrings':"type='__none__'", 'other_relations':"type='__none__'"
}
for n,q in filters.items():ds.GetLayerByName(n).SetAttributeFilter(q)
out={k:[] for k in ['pharmacies','roads','parks','places']}
def record(kind, geom, props):
 if not geom or geom.IsEmpty():return
 geom=geom.SimplifyPreserveTopology(0.000025) if kind in ('roads','parks') else geom
 if not geom or geom.IsEmpty():return
 out[kind].append({'type':'Feature','properties':props,'geometry':json.loads(geom.ExportToJson(['COORDINATE_PRECISION=5']))})
count=0
while True:
 item=ds.GetNextFeature()
 f, layer=item[0],item[1]
 if f is None:break
 count+=1
 n=layer.GetName();p=f.items();g=f.GetGeometryRef()
 if not g:continue
 if p.get('amenity')=='pharmacy' and p.get('name'):
  pt=g if n=='points' else g.PointOnSurface()
  if pt and not pt.IsEmpty():
   pp={k:v for k,v in p.items() if v and k not in ['other_tags','amenity','type']}
   pp['osm_type']='node' if n=='points' else ('way' if p.get('osm_way_id') else 'relation')
   pp['osm_id']=p.get('osm_way_id') or p.get('osm_id')
   record('pharmacies',pt,pp)
 elif n=='points' and p.get('name') and p.get('place') in ('city','town','suburb','neighbourhood'):
  record('places',g,{'name':p['name'],'place':p['place']})
 elif n=='lines':
  cls=p.get('highway') or 'river'
  # Preserve all arterial streets; only central London gets local streets, limiting client memory.
  if cls in ('residential','unclassified'):
   x1,x2,y1,y2=g.GetEnvelope()
   if not (x2>-0.25 and x1<0.035 and y2>51.44 and y1<51.575):continue
  record('roads',g,{'kind':cls,**({'name':p['name']} if p.get('name') and cls not in ('residential','unclassified') else {})})
 elif n=='multipolygons':
  # Keep meaningful water and park areas; avoid tiny lawns.
  if g.GetArea()<0.0000018:continue
  c='water' if p.get('natural')=='water' or p.get('waterway')=='riverbank' else 'park'
  record('parks',g,{'kind':c,**({'name':p['name']} if p.get('name') else {})})
 if count%10000==0: print('processed',count,{k:len(v) for k,v in out.items()},flush=True)
for k,v in out.items():
 print(k,len(v),flush=True)
 with open(outpath/(k+'.geojson'),'w') as f:json.dump({'type':'FeatureCollection','features':v},f,separators=(',',':'),ensure_ascii=False)
