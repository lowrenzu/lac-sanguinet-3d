"""Detailed Sanguinet street furniture. Run with Blender 5.x in background mode."""
import bpy, math, random, json, pathlib, tempfile, shutil
from mathutils import Vector

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'models' / 'voirie_sanguinet'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
random.seed(652)

def material(name, hexcolor, metal=0, rough=.7, emission=0):
    color = tuple(int(hexcolor[i:i+2],16)/255 for i in (1,3,5)) + (1,)
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if emission:
        bsdf.inputs['Emission Color'].default_value = color
        bsdf.inputs['Emission Strength'].default_value = emission
    return m

concrete = material('béton beige patiné','#a7a49b',rough=.95)
concrete_edge = material('béton clair arêtes','#cbc8be',rough=.9)
galv = material('acier galvanisé','#778481',.7,.48)
galv_light = material('acier brossé clair','#abb5b0',.72,.42)
anth = material('anthracite satiné','#303938',.45,.48)
anth_edge = material('arêtes peintes','#5e6965',.35,.52)
white = material('blanc thermolaqué','#e2e4dc',.38,.43)
light = material('verre LED opale','#ecf0de',0,.32,.18)
signwhite = material('blanc signalisation','#e7e7dd',0,.5)
ink = material('lettres noir bleu','#1d2829',0,.7)
yellow = material('jaune départemental','#e8a72f',0,.55)
red = material('rouge rétroréfléchissant','#bf3330',0,.48)
blue = material('bleu stationnement','#28547a',0,.5)
green = material('plastique vert','#3a6651',0,.78)
green_dark = material('plastique vert sombre','#2e4c3e',0,.8)
cream = material('béton jardinière ivoire','#c8c2ac',0,.85)
gray = material('béton jardinière gris bleu','#667d7c',0,.87)
soil = material('terre humide','#403b30',0,1)
leaf1 = material('feuillage olive','#4c6640',0,.92)
leaf2 = material('feuillage sombre','#314f35',0,.94)
leaf3 = material('feuillage neuf','#668150',0,.92)
flower = material('petites fleurs ocre','#bfa345',0,.85)
asphalt = material('asphalte de démonstration','#343b3a',0,1)

def cube(name,pos,dim,mat,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    o=bpy.context.object;o.name=name;o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod=o.modifiers.new('arêtes usinées','BEVEL');mod.width=bevel;mod.segments=2
        o.modifiers.new('normales pondérées','WEIGHTED_NORMAL')
    return o

def cylinder(name,pos,r,h,mat,verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=h,location=pos)
    o=bpy.context.object;o.name=name;o.data.materials.append(mat)
    return o

def cone(name,pos,bottom,top,h,mat,verts=32):
    bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=bottom,radius2=top,depth=h,location=pos)
    o=bpy.context.object;o.name=name;o.data.materials.append(mat)
    return o

def beam(name,a,b,r,mat,verts=12):
    a=Vector(a);b=Vector(b)
    o=cylinder(name,(a+b)/2,r,(a-b).length,mat,verts)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return o

def torus(name,pos,major,minor,mat,rotation=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,
        major_segments=32,minor_segments=8,location=pos,rotation=rotation or (0,0,0))
    o=bpy.context.object;o.name=name;o.data.materials.append(mat)
    return o

def writing(name,body,pos,size,mat,scale_x=1):
    curve=bpy.data.curves.new(name,'FONT');curve.body=body;curve.size=size
    curve.align_x='CENTER';curve.align_y='CENTER';curve.extrude=.0008
    o=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(o)
    o.location=pos;o.rotation_euler=(math.pi/2,0,0);o.scale.x=scale_x
    curve.materials.append(mat)
    return o

def plate(name,outline,front,thickness,mat):
    n=len(outline)
    v=[(x,front,z) for x,z in outline]+[(x,front+thickness,z) for x,z in outline]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(v,[],faces);mesh.materials.append(mat)
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    return o

def shrub(name,center,rx,ry,rz,amount=22):
    cx,cy,cz=center
    for j in range(amount):
        t=random.uniform(0,2*math.pi);radius=random.random()**.55
        x=cx+math.cos(t)*rx*radius;y=cy+math.sin(t)*ry*radius
        z=cz+random.uniform(0,rz*.43)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=(x,y,z))
        o=bpy.context.object;o.name=name+' feuille'
        o.scale=(random.uniform(.12,.22),random.uniform(.11,.21),random.uniform(.15,.29))
        o.data.materials.append(random.choice([leaf1,leaf2,leaf3]))
        for polygon in o.data.polygons:polygon.use_smooth=True
    for j in range(4):
        t=random.uniform(0,2*math.pi)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.045,
            location=(cx+math.cos(t)*rx*.6,cy+math.sin(t)*ry*.6,cz+rz*.25))
        bpy.context.object.name='fleur discrète';bpy.context.object.data.materials.append(flower)

assets={}
def start(name):
    global previous,current
    previous=set(bpy.context.scene.objects);current=name

def end():
    objects=[o for o in bpy.context.scene.objects if o not in previous]
    for o in list(objects):
        if o.type=='FONT':
            bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
            bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
    objects=[o for o in bpy.context.scene.objects if o not in previous]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/(current+'.glb')),use_selection=True,
        export_format='GLB',export_yup=True)
    assets[current]=objects
    print('ASSET',current,len(objects))

start('panneau_direction_d652')
cylinder('poteau Ø76',(0,0,1.96),.038,3.92,galv,24)
for z in (1.35,2.60,3.19):torus('collier fixation',(0,0,z),.043,.009,galv_light)
cube('platine ancrage',(0,0,.035),(.26,.24,.07),galv,.012)
for x in (-.09,.09):cylinder('boulon platine',(x,-.08,.075),.013,.012,anth,8)
plate('cartouche jaune D652',[(-.43,3.79),(.43,3.79),(.43,4.14),(-.43,4.14)],-.075,.055,yellow)
writing('numéro départementale','D652',(0,-.083,3.967),.23,ink,.85)
plate('flèche directionnelle Bordeaux Arcachon',
    [(-.61,2.98),(.43,2.98),(.43,2.88),(.82,3.37),(.43,3.86),(.43,3.76),(-.61,3.76)],-.092,.075,signwhite)
writing('destination Bordeaux','BORDEAUX',(-.14,-.104,3.53),.17,ink,.86)
writing('destination Arcachon','ARCACHON',(-.14,-.104,3.23),.17,ink,.86)
plate('petit panneau local',[(-.53,2.45),(.36,2.45),(.36,2.39),(.62,2.65),(.36,2.91),(.36,2.85),(-.53,2.85)],-.087,.06,signwhite)
writing('zone artisanale','ZA de la FAGNÈRE',(-.09,-.097,2.73),.108,ink,.81)
writing('centre médical','Centre médical',(-.10,-.097,2.57),.104,ink,.88)
for z in (2.49,3.04,3.72):cube('support arrière',(0,.045,z),(.39,.07,.045),galv)
end()

start('lampadaire_conique_blanc')
cone('mât aluminium fuselé',(0,0,2.87),.116,.047,5.74,white,32)
for z,r in ((.12,.11),(2.10,.078),(5.47,.052)):torus('joint de mât',(0,0,z),r,.007,galv_light)
cube('trappe de maintenance',(0,-.111,.62),(.105,.012,.26),galv_light,.012)
cone('vasque supérieure évasée',(0,0,5.91),.105,.265,.31,white,32)
torus('cerclage du réflecteur',(0,0,6.057),.25,.018,galv_light)
cylinder('anneau diffuseur',(0,0,6.085),.235,.028,light,32)
cone('capot haut',(0,0,6.12),.265,.045,.07,white,32)
cube('socle et boulons',(0,0,.04),(.31,.31,.08),galv,.016)
for x in (-.11,.11):
    for y in (-.11,.11):cylinder('écrou inox',(x,y,.09),.012,.014,galv_light,8)
end()

start('lampadaire_double_rue')
cone('mât fuselé',(0,0,2.59),.105,.043,5.18,white,32)
cube('trappe',(0,-.101,.55),(.10,.012,.24),galv_light,.008)
for side in (-1,1):
    beam('potence cintrée',(0,0,4.91),(.84*side,0,5.18),.034,white)
    cube('luminaire LED',(.95*side,0,5.18),(.48,.29,.11),white,.04)
    cube('lentille LED',(.95*side,0,5.113),(.40,.23,.012),light,.005)
    for dx in (-.12,.12):cube('module optique',(.95*side+dx,0,5.104),(.09,.16,.006),galv_light,.002)
cube('platine',(0,0,.035),(.28,.28,.07),galv,.01)
end()

start('barriere_pietonne_module_2m')
for x in (-1,1):
    cube('pied carré ancré',(x,0,.46),(.065,.065,.92),anth,.008)
    cube('capuchon',(x,0,.923),(.073,.073,.018),anth_edge,.006)
    cube('platine',(x,0,.017),(.16,.14,.034),galv,.01)
for z in (.26,.79):cube('lisse acier',(0,0,z),(2.04,.05,.05),anth,.007)
for i in range(9):cube('barreau vertical',(-.80+i*.20,0,.52),(.026,.026,.50),anth,.004)
for x in (-.95,.95):
    for z in (.25,.80):cylinder('vis inox',(x,-.032,z),.014,.008,galv_light,10)
end()

start('barriere_urbaine_basse')
for x in (-.72,.72):
    cube('pied scellé',(x,0,.38),(.055,.055,.76),anth,.008)
    cube('capot',(x,0,.767),(.065,.065,.018),anth_edge,.004)
cube('main courante',(0,0,.74),(1.49,.056,.052),anth,.012)
cube('traverse basse',(0,0,.30),(1.43,.032,.032),anth,.006)
end()

start('poubelle_urbaine')
cone('corps anthracite',(0,0,.45),.228,.266,.83,anth,32)
for z,r in ((.13,.24),(.75,.267)):torus('ceinture galvanisée',(0,0,z),r,.013,galv_light)
torus('lèvre de propreté',(0,0,.895),.287,.027,galv_light)
cylinder('couvercle annulaire',(0,0,.879),.297,.055,galv,32)
cylinder('ouverture sombre',(0,0,.910),.18,.005,ink,32)
for i in range(16):
    t=2*math.pi*i/16
    x,y=.248*math.sin(t),.248*math.cos(t)
    beam('lame verticale',(x,y,.24),(x*1.055,y*1.055,.74),.009,galv)
cylinder('base',(0,0,.025),.23,.05,anth)
end()

start('conteneur_tri_vert')
cube('corps injecté',(0,0,.58),(.89,.72,.95),green,.065)
cube('renfort vertical gauche',(-.34,-.369,.56),(.055,.026,.78),green_dark,.015)
cube('renfort vertical droit',(.34,-.369,.56),(.055,.026,.78),green_dark,.015)
cube('couvercle bombé',(0,-.045,1.095),(.99,.81,.12),green_dark,.055)
cube('poignée couvercle',(0,.387,1.095),(.36,.047,.035),galv,.012)
for x in (-.34,.34):
    bpy.ops.mesh.primitive_torus_add(major_radius=.12,minor_radius=.035,
        major_segments=20,minor_segments=8,location=(x,.39,.17),rotation=(math.pi/2,0,0))
    bpy.context.object.name='roue caoutchouc';bpy.context.object.data.materials.append(anth)
    cylinder('axe roue',(x,.41,.17),.035,.06,galv,12)
cube('étiquette tri',(0,-.375,.72),(.41,.012,.29),signwhite,.008)
writing('TRI','TRI',(0,-.388,.72),.18,green_dark)
end()

start('bordure_beton_module_2m')
cube('corps bordure',(0,0,.083),(2,.24,.166),concrete,.009)
cube('arête chanfreinée',(0,-.072,.159),(2,.095,.019),concrete_edge,.008)
for x in (-.988,.988):cube('joint de pose',(x,0,.09),(.011,.25,.176),anth,.002)
end()

start('ilot_trottoir_module_2m')
cube('pavage îlot',(0,0,.091),(2,1.72,.182),concrete,.02)
for y in (-.91,.91):cube('bordure périmètre',(0,y,.101),(2,.17,.202),concrete_edge,.017)
for x in (-.94,.94):cube('joint transversal',(x,0,.185),(.012,1.69,.003),galv,.001)
for row in range(3):
    for col in range(6):
        x=-.66+col*.27;y=-.38+row*.35
        cylinder('plot tactile',(x,y,.192),.035,.017,concrete_edge,12)
end()

start('passage_pieton_module')
for x in (-2.18,-1.09,0,1.09,2.18):
    cube('bande thermoplastique',(x,0,.008),(.58,2.76,.016),signwhite,.006)
    for y in (-1.24,1.24):cube('bord usé',(x,y,.019),(.53,.045,.003),concrete_edge,.004)
end()

start('panneau_stationnement')
cylinder('poteau',(0,0,1.14),.037,2.28,galv,24)
cube('dos panneau',(0,0,2.26),(.60,.043,.60),galv,.018)
cube('face panneau',(0,-.029,2.26),(.56,.008,.56),blue,.015)
writing('P stationnement','P',(0,-.038,2.245),.41,signwhite)
for z in (2.03,2.48):cube('collier arrière',(0,.05,z),(.14,.038,.026),galv_light,.004)
end()

start('panneau_cedez_passage')
cylinder('poteau',(0,0,1.06),.037,2.12,galv,24)
# The upside-down French priority triangle, with a broad red reflective band.
plate('triangle bord rouge',[(-.47,2.63),(.47,2.63),(0,1.83)],-.064,.044,red)
plate('triangle centre blanc',[(-.346,2.555),(.346,2.555),(0,1.97)],-.071,.008,signwhite)
cube('collier poteau',(0,.043,2.14),(.17,.035,.025),galv_light,.003)
end()

def planter(name,bodymat,r1,r2,h,foliage):
    start(name)
    cone('corps évasé',(0,0,h/2),r1,r2,h,bodymat,48)
    torus('rebord épais',(0,0,h-.026),r2-.019,.038,bodymat)
    cylinder('terre sous le feuillage',(0,0,h-.025),r2-.078,.012,soil,40)
    for i in range(8):
        t=2*math.pi*i/8
        shrub('arbuste feuillu',(math.cos(t)*r2*.37,math.sin(t)*r2*.37,h+.12),.21,.22,.45,foliage//8)
    shrub('coeur arbustif',(0,0,h+.24),.28,.28,.45,foliage//3)
    end()

planter('jardiniere_conique_creme',cream,.38,.71,1.16,50)
planter('jardiniere_conique_grise',gray,.35,.62,1.13,62)

start('banc_metal_place')
for x in (-.91,.91):
    cube('pied latéral',(x,.05,.37),(.064,.53,.74),anth,.012)
    cube('semelle',(x,.05,.018),(.18,.55,.036),anth_edge,.01)
    beam('support dossier',(x,.22,.58),(x,.31,1.0),.031,anth)
for i in range(7):
    y=-.27+i*.082
    cube('lame assise',(0,y,.52),(2.05,.054,.029),galv,.009)
for i in range(5):
    z=.72+i*.069
    cube('lame dossier',(0,.32,z),(2.05,.029,.045),galv,.009)
for x in (-.91,.91):beam('accoudoir',(x,-.18,.73),(x,.24,.75),.026,anth)
end()

# Individual assets are exported at their own origin. The scene below is only a preview.
for idx,(name,objects) in enumerate(assets.items()):
    col=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(col)
    offset=Vector(((idx%5)*4.6,(idx//5)*5.6,0))
    for o in objects:
        for existing in list(o.users_collection):existing.objects.unlink(o)
        col.objects.link(o);o.location+=offset

scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=1800;scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.view_settings.view_transform='Standard'
scene.view_settings.look='Medium High Contrast'
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.50,.57,.63,1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.62
cube('plateau de présentation',(9.2,5.6,-.11),(24,19,.18),asphalt,.025)
for ix in range(1,5):cube('séparation',(ix*4.6-2.3,5.6,-.014),(.012,16.2,.002),concrete,.001)
for iy in range(1,3):cube('séparation',(9.2,iy*5.6-2.8,-.014),(22,.012,.002),concrete,.001)
bpy.ops.object.light_add(type='SUN',location=(0,-4,15))
bpy.context.object.data.energy=1.5;bpy.context.object.rotation_euler=(.34,-.45,.4)
bpy.ops.object.light_add(type='AREA',location=(8,-5,17))
bpy.context.object.data.energy=1200;bpy.context.object.data.shape='RECTANGLE'
bpy.context.object.data.size=20;bpy.context.object.data.size_y=14
bpy.ops.object.camera_add(location=(10,-22,22))
camera=bpy.context.object;scene.camera=camera
camera.rotation_euler=(Vector((9.2,5.4,1.7))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=26
scene.render.filepath=str(OUT/'apercu_kit.png')
bpy.ops.render.render(write_still=True)
scene.render.filepath=''

tmp=pathlib.Path(tempfile.mkdtemp(prefix='voirie_v2_'))/'voirie_sanguinet.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(tmp))
shutil.copyfile(tmp,OUT/'voirie_sanguinet.blend')
manifest={'source':'Captures fournies du carrefour de la pharmacie et du centre de Sanguinet',
    'version':2,'scale':'1 unité = 1 mètre','coordinate_system':'GLB Y vertical',
    'files':list(assets),'status':'Modèles détaillés inspirés des photos, dimensions non relevées',
    'preview':'apercu_kit.png'}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')

# A second render places the individual assets at street scale. This is a visual
# composition only; the exported GLBs and editable catalogue above stay isolated.
placements={
    'panneau_direction_d652':(1.6,2.7,0),
    'lampadaire_conique_blanc':(5.1,3.3,0),
    'lampadaire_double_rue':(15.2,3.1,0),
    'barriere_pietonne_module_2m':(3.5,.9,0),
    'barriere_urbaine_basse':(11.7,1.1,0),
    'poubelle_urbaine':(9.7,3.5,0),
    'conteneur_tri_vert':(18,5,0),
    'bordure_beton_module_2m':(7.4,.65,-.08),
    'ilot_trottoir_module_2m':(8.2,2.1,-.15),
    'passage_pieton_module':(8,-2.1,-.105),
    'jardiniere_conique_creme':(12.8,3.2,0),
    'jardiniere_conique_grise':(7.0,3.4,0),
    'banc_metal_place':(10.9,4.4,0),
}
for idx,(name,objects) in enumerate(assets.items()):
    if name not in placements:
        for o in objects:o.hide_render=True
        continue
    shift=Vector(placements[name])-Vector(((idx%5)*4.6,(idx//5)*5.6,0))
    for o in objects:o.location+=shift
for obj in list(scene.objects):
    if obj.name.startswith('plateau de présentation') or obj.name.startswith('séparation'):
        obj.hide_render=True
cube('route de démonstration',(9,-3,-.18),(23,9,.14),asphalt,.02)
cube('trottoir de démonstration',(9,4.6,-.11),(23,7,.22),concrete,.02)
cube('ligne de rive',(9,-.1,-.098),(22,.065,.008),signwhite,.001)
for x in range(0,20,4):
    cube('bordure visible',(x+1.5,.79,-.045),(3.98,.25,.16),concrete_edge,.01)
    cube('joint bordure',(x+3.5,.79,-.04),(.014,.25,.16),galv,.001)
scene.camera.location=(9,-19,8.2)
scene.camera.rotation_euler=(Vector((9,1.9,1.4))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.ortho_scale=23
scene.render.resolution_x=1800;scene.render.resolution_y=980
scene.render.filepath=str(OUT/'apercu_carrefour.png')
bpy.ops.render.render(write_still=True)
print('VOIRIE_V2_COMPLETE',len(assets))
