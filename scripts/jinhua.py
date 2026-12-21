"""Rebuild the Jinhua seed. Requires Shapely 2 and the public OSM map extract.
Building names and paths are approximate interpretations of XPU's campus plan.
Never ship source node account metadata. No database is changed by this script.
"""
from pathlib import Path
import json,math,random,sys
import shapely as g
from shapely.ops import nearest_points
origin=(108.9951,34.25889)
def gps(x,y):
    return [round(origin[0]+x/92000,9),round(origin[1]+y/111000,9)]
f=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else 'build/jinhua.osm.json').read_text(encoding='utf8'))
pts={o['id']:((o['lon']-origin[0])*92000,(o['lat']-origin[1])*111000) for o in f['elements'] if o['type']=='node'}
ways={o['id']:o for o in f['elements'] if o['type']=='way'}
def poly(o):
    return g.Polygon([pts[i] for i in o['nodes']])
boundary=poly(ways[158138961])
features=[]
def emit(kind,name,typ,coords,**params):
    features.append(dict(type='Feature',properties=dict(kind=kind,name=name,**params),geometry=dict(type=typ,coordinates=coords)))
def ring(a):
    return [gps(x,y) for x,y in a.exterior.coords]
emit('boundary','西安工程大学金花校区','Polygon',[ring(boundary)],osm='way/158138961')
structures={i:poly(o) for i,o in ways.items() if ('building' in o.get('tags',{}) or 'leisure' in o.get('tags',{})) and len(o['nodes'])>3 and boundary.contains(poly(o).centroid)}
lookup={i%100000:i for i in structures}
# OSM ids, grouped where the campus plan labels multiple connected wings.
groups=[
 ('北门','校门',5,[]),('西门','校门',5,[]),
 ('1号教学楼','教学',21,[22814,22882,22367]),('2号教学楼','教学',18,[22173]),
 ('3号教学楼','教学',18,[23852]),('4号教学楼','教学',18,[22935]),
 ('5号教学楼','教学',18,[]),('6号教学楼','教学',18,[23545,24396]),
 ('7号教学楼','教学',22,[23206]),('8号教学楼','教学',22,[23510,23026]),
 ('图书馆','教学',23,[23990]),('田径场','运动',.3,[85859]),
 ('游泳池','运动',.25,[]),('北篮球场','运动',.18,[49784,49785,49786,49787]),
 ('南篮球场','运动',.18,[49781,49782,49783,49788,49789,49790]),
 ('1号学生公寓','住宿',19,[23618]),('2号学生公寓','住宿',19,[22651]),
 ('3号学生公寓','住宿',19,[22921,24446,23009]),('4号学生公寓','住宿',19,[23866,22510,24498]),
 ('金花公寓','住宿',22,[23565]),('6号学生公寓','住宿',20,[23384]),
 ('7号学生公寓','住宿',20,[24290,23563,24039,23115]),('8号学生公寓','住宿',20,[24479,22525]),
 ('9号学生公寓','住宿',20,[23080]),('学生食堂','餐饮',12,[22562]),
 ('大学生活动中心','服务',12,[24115]),('配电室','服务',5,[24462]),
 ('泵房','服务',5,[23989]),('金工实习基地','教学',9,[22508]),
 ('校印刷厂','服务',7,[23134]),('校医院','服务',12,[22954]),('学生公寓西区','住宿',18,[23224,22523])]
sketch={'北门':g.box(20,164,38,167),'西门':g.box(-261,-2,-258,11),'5号教学楼':g.box(232,-175,251,-156),'游泳池':g.box(224,-150,246,-139)}
unmatched=sorted(set(structures)-{lookup[k] for *_,ids in groups for k in ids})
for i in unmatched:
    groups.append((f'附属建筑 {i%100000}','待核对',6 if structures[i].area<200 else 12,[i%100000]))
buildings=[([structures[lookup[k]] for k in ids] if ids else [sketch[name]]) for name,_,_,ids in groups]
blocks=g.union_all([polygon for group,(_,cat,_,_) in zip(buildings,groups) if cat!='校门' for polygon in group])
roads=[]
def road(name,width,*p):
    l=g.LineString(p)
    if l.intersects(blocks):print(name,p,'intersects',l.intersection(blocks))
    if not boundary.covers(l): print('off campus',p)
    roads.append(l)
    emit('road',name,'LineString',[gps(*q) for q in p],width=width,estimated=True)
road('文汇道',5,(-157,125),(-64,125),(29,125),(121,125),(163,125))
road('文昌道',5,(-158,34),(-92,34),(-64,34),(-25,34),(29,34),(84,34),(121,34),(165,34),(165,43),(187,43))
road('文源道',4,(-158,-20),(-92,-20),(-25,-20),(29,-20),(84,-20),(126,-20),(165,-20))
road('科苑路',5,(-158,157),(-158,125),(-158,34),(-158,-20),(-162,-20),(-165,-20),(-165,-77))
road('书苑路',4,(-92,34),(-92,-20),(-92,-77))
road('北门通道',6,(29,165),(29,125),(29,107))
road('西门通道',5,(-259,5),(-232,5),(-158,5))
road('西区支路',3,(-232,101),(-232,5),(-232,-77))
road('南区支路',3,(-232,-77),(-165,-77),(-92,-77),(-25,-77),(29,-77),(84,-77),(126,-77))
road('教学区西路',4,(-64,157),(-64,125),(-64,34))
road('教学区东路',5,(121,125),(121,34))
road('教学楼南路',4,(-64,76),(29,76),(121,76))
road('教学楼北路',3,(-64,107),(29,107),(121,107))
road('图书馆北路',5,(29,76),(29,34),(29,23))
road('图书馆西路',4,(-25,34),(-25,-20),(-25,-77))
road('图书馆东路',4,(84,34),(84,-20),(84,-77))
road('图书馆南路',3,(29,-15),(29,-20),(29,-77))
road('东区支路',4,(121,34),(126,28),(126,-20),(126,-77))
road('运动区通道',4,(165,34),(165,-20),(165,-88),(166,-156),(222,-156))
road('田径场北路',4,(165,-20),(224,-20))
road('东北区支路',3,(163,125),(163,69),(121,69))
road('北区支路',3,(-209,160),(-158,158),(-158,157),(-64,157))
road('北区步道',3,(-158,125),(-158,120),(-105,120))
road('西区步道',3,(-232,101),(-158,101))
road('公寓支路',3,(-232,-20),(-165,-20))
network=g.union_all(roads)
assert not network.intersects(blocks) and boundary.covers(network)
for group,(name,cat,height,ids) in zip(buildings,groups):
    merged=g.union_all(group)
    access=nearest_points(merged,network)[1]
    if name=='图书馆':access=g.Point(29,23)
    emit('building',name,'MultiPolygon',[[ring(a)] for a in group],height=height,category=cat,
        entrance=gps(access.x,access.y),osm=['way/'+str(lookup[k]) for k in ids],
        estimated='height, entrance, name'+('' if ids else ', footprint'))
rng=random.Random(842)
trees=[]
for line in roads:
    for j in range(5,int(line.length),10):
        p=line.interpolate(j)
        for sign in [-1,1]:
            angle=rng.random()*math.pi
            a=g.Point(p.x+6*sign*math.sin(angle),p.y+6*sign*math.cos(angle))
            if boundary.contains(a) and blocks.distance(a)>3 and network.distance(a)>4.4 and all(a.distance(b)>5 for b in trees):
                trees.append(a)
                emit('tree','行道树','Point',gps(a.x,a.y),size=round(rng.uniform(4,8),1),estimated=True)
out=dict(type='FeatureCollection',name='西安工程大学金花校区',origin=origin,
    attribution='© OpenStreetMap contributors · ODbL 1.0',license='https://www.openstreetmap.org/copyright',
    sources=['https://www.openstreetmap.org/way/158138961','https://www.xpu.edu.cn/xue_xiao_gai_kuang/xydt.htm'],
    note='校图与 OSM 近似配准，校内通道、入口、楼高及绿化仅作演示。',features=features)
Path('data/jinhua.geojson').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('sites',len(groups),'polygons',len(structures),'trees',len(trees))
