"""Makes src/data/districts.json from the official boundaries (COD-AB, BBS through OCHA) and the government's INFORM risk index. Stops when anything does not fit.
Needs: Python with shapely and openpyxl, Node with mapshaper, and in this folder cod/bgd_admin1.geojson, cod/bgd_admin2.geojson, cod/tab.xlsx (COD-AB) and risk/ (INFORM admin level 2). Run: python build_districts.py 5%"""
import json,subprocess,collections,openpyxl,sys
from shapely.geometry import shape,Polygon,MultiPolygon,mapping
from shapely.ops import polylabel,transform,unary_union
import math
from shapely.geometry import Point
PCT=sys.argv[1]
BN={'Barguna':'বরগুনা','Barishal':'বরিশাল','Bhola':'ভোলা','Jhalokati':'ঝালকাঠি','Patuakhali':'পটুয়াখালী','Pirojpur':'পিরোজপুর','Bandarban':'বান্দরবান','Brahmanbaria':'ব্রাহ্মণবাড়িয়া','Chandpur':'চাঁদপুর','Chattogram':'চট্টগ্রাম','Cumilla':'কুমিল্লা',"Cox's Bazar":'কক্সবাজার','Feni':'ফেনী','Khagrachhari':'খাগড়াছড়ি','Lakshmipur':'লক্ষ্মীপুর','Noakhali':'নোয়াখালী','Rangamati':'রাঙ্গামাটি','Dhaka':'ঢাকা','Faridpur':'ফরিদপুর','Gazipur':'গাজীপুর','Gopalganj':'গোপালগঞ্জ','Kishoreganj':'কিশোরগঞ্জ','Madaripur':'মাদারীপুর','Manikganj':'মানিকগঞ্জ','Munshiganj':'মুন্সীগঞ্জ','Narayanganj':'নারায়ণগঞ্জ','Narsingdi':'নরসিংদী','Rajbari':'রাজবাড়ী','Shariatpur':'শরীয়তপুর','Tangail':'টাঙ্গাইল','Bagerhat':'বাগেরহাট','Chuadanga':'চুয়াডাঙ্গা','Jashore':'যশোর','Jhenaidah':'ঝিনাইদহ','Khulna':'খুলনা','Kushtia':'কুষ্টিয়া','Magura':'মাগুরা','Meherpur':'মেহেরপুর','Narail':'নড়াইল','Satkhira':'সাতক্ষীরা','Jamalpur':'জামালপুর','Mymensingh':'ময়মনসিংহ','Netrakona':'নেত্রকোনা','Sherpur':'শেরপুর','Bogura':'বগুড়া','Joypurhat':'জয়পুরহাট','Naogaon':'নওগাঁ','Natore':'নাটোর','Chapainababganj':'চাঁপাইনবাবগঞ্জ','Pabna':'পাবনা','Rajshahi':'রাজশাহী','Sirajganj':'সিরাজগঞ্জ','Dinajpur':'দিনাজপুর','Gaibandha':'গাইবান্ধা','Kurigram':'কুড়িগ্রাম','Lalmonirhat':'লালমনিরহাট','Nilphamari':'নীলফামারী','Panchagarh':'পঞ্চগড়','Rangpur':'রংপুর','Thakurgaon':'ঠাকুরগাঁও','Habiganj':'হবিগঞ্জ','Moulvibazar':'মৌলভীবাজার','Sunamganj':'সুনামগঞ্জ','Sylhet':'সিলেট'}
RENAME={'Chapainababganj':'Chapainawabganj'}
F=json.load(open('cod/bgd_admin2.geojson',encoding='utf8'))['features']; D1=json.load(open('cod/bgd_admin1.geojson',encoding='utf8'))['features']
assert len(F)==64 and len({f['properties']['adm2_srcid'] for f in F})==64 and len({f['properties']['adm2_name'] for f in F})==64 and set(BN)=={f['properties']['adm2_name'] for f in F} and len(D1)==8
subprocess.run(f'npx mapshaper cod/bgd_admin2.geojson -filter-fields adm2_srcid -filter-islands min-area=0.8km2 -explode -simplify weighted {PCT} keep-shapes -clean -dissolve2 adm2_srcid -o topo.json format=topojson quantization=60000 id-field=adm2_srcid',shell=True,check=True,capture_output=True)
T=json.load(open('topo.json')); O=next(iter(T['objects'].values()))['geometries']; (sx,sy),(tx,ty)=T['transform']['scale'],T['transform']['translate']
arcs=[]
for a in T['arcs']:
    x=y=0; r=[]
    for dx,dy in a: x+=dx; y+=dy; r.append((x*sx+tx,y*sy+ty))
    arcs.append(r)
def ring(ix):
    out=[]
    for i in ix: p=arcs[i] if i>=0 else arcs[~i][::-1]; out+=p[1:] if out else p
    return out
polys=lambda g: [g['arcs']] if g['type']=='Polygon' else g['arcs']
S={}; own=collections.defaultdict(set)
for g in O:
    S[g['id']]=MultiPolygon([Polygon(ring(p[0]),[ring(h) for h in p[1:]]) for p in polys(g)])
    for p in polys(g):
        for r in p:
            for i in r: own[i if i>=0 else ~i].add(g['id'])
# measured in metres
from shapely.affinity import scale
m=lambda g: scale(g,111320*math.cos(math.radians(23.7)),110900,origin=(0,0))
up=collections.Counter(); cc=collections.Counter(); w=openpyxl.load_workbook('cod/tab.xlsx',read_only=True)['bgd_admin3']; R=list(w.iter_rows(values_only=True)); H=list(R[0]); a,b=H.index('adm3_name'),H.index('adm2_srcid')
for r in R[1:]: (cc if 'city corp' in r[a].lower() or r[a].lower().endswith(' cc') else up)[r[b]]+=1
inf={}; I=openpyxl.load_workbook('risk/inform_sub-national-risk-index-for-bangladesh_-2022_admin-level-2_v1.xlsx',read_only=True,data_only=True)['INFORM District']; Q=list(I.iter_rows(values_only=True)); h=[str(c).strip() if c else '' for c in Q[1]]
cz,cg,cn,cd,cf=(next(i for i,c in enumerate(h) if k in c) for k in ('Climate Zone','Geocode','(District)','(Division)','Flood Risk'))
for r in Q[3:]:
    try: k=f'BD{int(float(r[cg]))}'
    except (TypeError,ValueError): continue
    if isinstance(r[cf],(int,float)) and k not in inf: inf[k]=(round(float(r[cf]),1),(r[cz] or '').strip(),r[cn],r[cd])
P={f['properties']['adm2_srcid']:f for f in F}; bad=[]; worst=(0,'');wa=(0,'')
out=[]
for k,f in sorted(P.items()):
    p=f['properties']; g0=shape(f['geometry']); g=S[k]; assert g0.is_valid
    if not g.is_valid: bad.append(p['adm2_name'])
    gi=MultiPolygon([q for q in g0.geoms if m(q).area>8e5]) if g0.geom_type=='MultiPolygon' else g0; d=m(gi).simplify(20).hausdorff_distance(m(g)); da=abs(g.area/g0.area-1)*100; worst=max(worst,(round(d),p['adm2_name'])); wa=max(wa,(round(da,2),p['adm2_name']))
    big=max(g.geoms,key=lambda q:q.area); c=polylabel(big,0.01); near=sorted({z for i,o in own.items() if k in o for z in o if z!=k})
    name=RENAME.get(p['adm2_name'],p['adm2_name']); div=p['adm1_srcid'][2:]; assert k[2:4]==div,k
    out.append(dict(id=k[2:],en=name,bn=BN[p['adm2_name']],div=div,area=round(p['area_sqkm']),up=up[k],at=[round(c.y,4),round(c.x,4)],near=[z[2:] for z in near],risk=inf[k][0] if k in inf else None,zone=inf[k][1] if k in inf else '',arcs=polys(next(x for x in O if x['id']==k))))
ex=[]
for k in S:
    g=m(S[k]); gi=[q for q in m(shape(P[k]['geometry'])).geoms if q.area>8e5] if P[k]['geometry']['type']=='MultiPolygon' else [m(shape(P[k]['geometry']))]
    v=[(g.boundary.distance(Point(c)),c) for q in gi for c in q.simplify(20).exterior.coords]; v.sort(reverse=True); ex.append((round(v[0][0]),round(sorted(x[0] for x in v)[len(v)//2]),P[k]['properties']['adm2_name'],round(v[0][1][1]/110900,3),round(v[0][1][0]/111320/math.cos(math.radians(23.7)),3)))
print('worst from the official border: metres, middle, name, place',sorted(ex,reverse=True)[:5])
print('districts',len(out),'divisions',dict(collections.Counter(x['div'] for x in out)),'invalid',bad,'farthest border m',worst,'area %',wa,'upazilas',sum(up.values()),'city corp',sum(cc.values()),'INFORM',len(inf),'without risk',[x['en'] for x in out if x['risk'] is None])
from shapely.geometry import Point
assert 'BD2022'==next((k for k in S if S[k].contains(Point(92.3245,20.625))),(print([[round(q,3) for q in p.bounds] for p in S['BD2022'].geoms]))), 'Saint Martin'
print('zones',collections.Counter(x['zone'] for x in out)); print('INFORM name against ours',[(x['en'],inf['BD'+x['id']][2],inf['BD'+x['id']][3]) for x in out if inf.get('BD'+x['id']) and inf['BD'+x['id']][2].strip().lower()!=x['en'].lower()])
print('risk',sorted((x['risk'],x['en']) for x in out if x['risk'] is not None)[-8:],sorted((x['risk'],x['en']) for x in out if x['risk'] is not None)[:5])
# The union of the districts of a division is the official division
for v in D1:
    k=v['properties']['adm1_srcid'][2:]; u=unary_union([shape(P['BD'+x['id']]['geometry']) for x in out if x['div']==k]); g=shape(v['geometry']); print(v['properties']['adm1_name'],k,'not shared %.4f%%'%(100*u.symmetric_difference(g).area/g.area),end=' | ')
print()
json.dump(dict(scale=[round(sx,9),round(sy,9)],move=[round(tx,6),round(ty,6)],arcs=[sum(([dx,dy] for dx,dy in a),[]) for a in T['arcs']],list=out),open('../../src/data/districts.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
