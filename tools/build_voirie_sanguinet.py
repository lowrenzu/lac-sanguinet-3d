"""Kit de voirie de Sanguinet, établi d'après les captures transmises par l'utilisateur.
Exécuter avec Blender en arrière-plan. Une unité = un mètre ; sol Z=0 dans Blender.
"""
import bpy, math, json, pathlib, tempfile, shutil
from mathutils import Vector

ROOT=pathlib.Path(__file__).resolve().parent.parent
OUT=ROOT/'public'/'models'/'voirie_sanguinet';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(n,c,metal=0,rough=.72,emit=0):
    m=bpy.data.materials.new(n);m.diffuse_color=(*[int(c[i:i+2],16)/255 for i in (1,3,5)],1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=m.diffuse_color;p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    if emit:p.inputs['Emission Color'].default_value=m.diffuse_color;p.inputs['Emission Strength'].default_value=emit
    return m
concrete=mat('béton clair légèrement usé','#bdbab0');metal=mat('acier galvanisé','#737e80',.7);white=mat('acier thermolaqué blanc','#d8ddda',.28);dark=mat('acier anthracite','#313c3a',.4);black=mat('noir panneau','#252a29');blue=mat('bleu directionnel','#2f5270');ochre=mat('jaune D652','#d59c34');green=mat('conteneur vert','#447154');cream=mat('jardinière crème','#d9d3be');grey=mat('jardinière gris','#758887');leaves=mat('feuillage persistant','#34553c');soil=mat('terre','#514635');red=mat('triangle rouge','#bb3e37');light=mat('diffuseur','#ecf4ed',0,.3,.25)
assets={}
def box(n,loc,scale,m,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=n;o.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('arêtes adoucies','BEVEL');mod.width=bevel;mod.segments=2;o.modifiers.new('normales','WEIGHTED_NORMAL')
    o.data.materials.append(m);return o
def cyl(n,loc,r,depth,m,vertices=16,rotation=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc,rotation=rotation or (0,0,0));o=bpy.context.object;o.name=n;o.data.materials.append(m);return o
def cone(n,loc,r1,r2,depth,m,vertices=16):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=r1,radius2=r2,depth=depth,location=loc);o=bpy.context.object;o.name=n;o.data.materials.append(m);return o
def beam(n,a,b,r,m):
    a,b=Vector(a),Vector(b);o=cyl(n,(a+b)/2,r,(b-a).length,m,12);o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o
def text(n,body,loc,size,m,scale_x=1):
    c=bpy.data.curves.new(n,'FONT');c.body=body;c.size=size;c.align_x='CENTER';c.align_y='CENTER';c.extrude=.001
    o=bpy.data.objects.new(n,c);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(math.pi/2,0,0);o.scale.x=scale_x;c.materials.append(m);return o
def begin(name):
    global current
    current=name;assets[name]=[]
def finish():
    selected=[o for o in bpy.context.scene.objects if o not in old]
    assets[current]=selected
    for o in selected:
        if o.type=='FONT':
            bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
    selected=[o for o in bpy.context.scene.objects if o not in old]
    bpy.ops.object.select_all(action='DESELECT')
    for o in selected:o.select_set(True)
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/(current+'.glb')),use_selection=True,export_format='GLB',export_yup=True)
    assets[current]=selected
    print('ASSET',current,len(selected))
def reset():
    global old
    old=set(bpy.context.scene.objects)

reset();begin('panneau_direction_d652')
for z,r in [(1.85,.045),(2.05,.038)]:cyl('poteau_galvanisé',(0,0,z),r,z*2,metal)
box('D652',(0,-.065,3.86),(.88,.065,.35),ochre,.025);text('n° route','D652',(0,-.105,3.86),.25,black,.78)
box('Bordeaux Arcachon fond',(0,-.07,3.25),(1.18,.075,.81),white,.04)
for s,z in [('BORDEAUX',3.46),('ARCACHON',3.18)]:text('direction '+s,s,( -.1,-.116,z),.18,black,.76)
beam('flèche pointe',(.55,-.115,3.25),(.82,-.115,3.25),.035,black)
box('route secondaire',(0,-.065,2.62),(1.10,.07,.42),white,.025);text('localité','ZA de la FAGNÈRE',(0,-.108,2.66),.125,black,.92);text('suite','Centre médical',(0,-.108,2.49),.118,black,.85)
# Real arrow head on the directional sign, over the narrow support stroke.
mesh=bpy.data.meshes.new('pointe direction')
mesh.from_pydata([(.48,-.128,3.11),(.48,-.128,3.39),(.81,-.128,3.25)],[],[(0,1,2)])
mesh.materials.append(black)
arrow=bpy.data.objects.new('pointe Bordeaux Arcachon',mesh);bpy.context.collection.objects.link(arrow)
box('semelle ancrage',(0,0,.045),(.25,.22,.09),metal);finish()
reset();begin('lampadaire_conique_blanc')
cone('mât blanc',(0,0,2.9),.115,.045,5.8,white);cone('vasque LED',(0,0,5.9),.28,.08,.36,white);cyl('diffuseur',(0,0,5.69),.22,.13,light);cyl('sommet',(0,0,6.13),.075,.08,white);box('platine',(0,0,.04),(.32,.30,.08),metal,.015);finish()
reset();begin('lampadaire_double_rue')
cone('mât blanc',(0,0,2.55),.11,.043,5.1,white)
for sign in (-1,1):
    beam('bras latéral',(0,0,4.85),(.82*sign,0,5.18),.036,white)
    box('tête LED',(.9*sign,0,5.20),(.42,.32,.10),white,.035)
    box('diffuseur',(.9*sign,0,5.135),(.33,.27,.016),light)
box('platine',(0,0,.035),(.30,.30,.07),metal);finish()
reset();begin('barriere_pietonne_module_2m')
for x in (-1,1):box('poteau carré',(x,0,.48),(.055,.055,.96),dark,.009)
for z in (.24,.78):box('lisse',(0,0,z),(2.05,.048,.048),dark,.006)
for x in [-.82+i*.205 for i in range(9)]:box('barreau',(x,0,.50),(.027,.027,.55),dark,.004)
finish()
reset();begin('barriere_urbaine_basse')
for x in (-.7,.7):box('poteau',(x,0,.37),(.05,.05,.74),dark,.008)
box('main courante',(0,0,.73),(1.48,.052,.055),dark,.01);box('traverse',(0,0,.32),(1.44,.033,.033),dark)
finish()
reset();begin('poubelle_urbaine')
cone('corps conique',(0,0,.46),.24,.28,.78,dark,16);cyl('couvercle',(0,0,.87),.31,.08,metal);cyl('ouverture',(0,0,.917),.17,.012,black);cyl('anneau',(0,0,.90),.20,.015,metal)
for a in range(12):
    angle=a*2*math.pi/12;box('fente ventilation',(.246*math.cos(angle),.246*math.sin(angle),.48),(.025,.025,.36),metal)
finish()
reset();begin('conteneur_tri_vert')
box('bac roulant',(0,0,.53),(.94,.77,.95),green,.035);box('couvercle',(0,-.03,1.04),(1.04,.83,.12),green,.045)
for x in (-.35,.35):cyl('roue',(x,.38,.16),.12,.07,dark,12,(math.pi/2,0,0))
box('étiquette tri',(0,-.398,.70),(.54,.015,.33),white,.01);text('tri','TRI',(0,-.413,.68),.17,green);finish()
reset();begin('bordure_beton_module_2m')
box('bordure chanfreinée',(0,0,.085),(2,.25,.17),concrete,.019);box('joint',(1,0,.085),(.015,.26,.17),dark);finish()
reset();begin('ilot_trottoir_module_2m')
box('plateau îlot',(0,0,.10),(2,1.85,.20),concrete,.028)
for y in (-.95,.95):box('bordure rive',(0,y,.10),(2,.16,.20),white,.014)
finish()
reset();begin('passage_pieton_module')
for x in [-2.2,-1.1,0,1.1,2.2]:box('bande blanche',(x,0,.015),(.55,2.85,.026),white,.008)
finish()
reset();begin('panneau_stationnement')
cyl('mât',(0,0,1.10),.037,2.2,metal)
box('panneau bleu',(0,-.055,2.12),(.55,.045,.57),blue,.02);text('P','P',(0,-.082,2.1),.38,white);finish()
reset();begin('panneau_cedez_passage')
cyl('mât',(0,0,1.0),.037,2,metal)
# upright triangle, broad red border and smaller white inset
def triangle(n,y,z,r,m):
    verts=[(-r,-y,z+r*.55),(r,-y,z+r*.55),(0,-y,z-r*.7)]
    me=bpy.data.meshes.new(n);me.from_pydata(verts,[],[(0,1,2)]);me.materials.append(m);o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o)
triangle('triangle rouge',.06,2.10,.46,red);triangle('face blanche',.073,2.10,.32,white);finish()
reset();begin('jardiniere_conique_creme')
cone('vasque évasée',(0,0,.60),.39,.72,1.2,cream,24);cyl('terre',(0,0,1.18),.64,.025,soil,24)
for a in range(12):
    t=a*2*math.pi/12;cone('buisson',(math.cos(t)*.24,math.sin(t)*.24,1.45),.18,.01,.60,leaves,8)
finish()
reset();begin('jardiniere_conique_grise')
cone('vasque évasée',(0,0,.57),.34,.62,1.14,grey,24);cyl('terre',(0,0,1.12),.57,.025,soil,24)
for a in range(14):
    t=a*2*math.pi/14;cone('feuillage',(math.cos(t)*.25,math.sin(t)*.25,1.45),.19,.01,.73,leaves,8)
finish()
reset();begin('banc_metal_place')
for x in (-.92,.92):
    box('pied',(x,0,.36),(.075,.48,.72),dark,.012)
for z in (.48,.91):
    for i in range(8):box('lame',(0,.29-i*.08,z if z==.91 else .52),(2.15,.045,.045 if z==.91 else .055),metal,.009)
finish()

# Save edit-friendly master scene with each asset in a separate collection and spaced out.
for idx,(name,objects) in enumerate(assets.items()):
    collection=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(collection)
    for o in objects:
        for old_collection in list(o.users_collection):old_collection.objects.unlink(o)
        collection.objects.link(o)
        o.location.x+=(idx%5)*4.6;o.location.y+=(idx//5)*5.7
scene=bpy.context.scene
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.65,.72,.78,1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.5
scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=1500;scene.render.resolution_y=950;scene.render.resolution_percentage=100
bpy.ops.object.light_add(type='SUN',location=(0,0,15));sun=bpy.context.object;sun.data.energy=2.0;sun.rotation_euler=(.4,-.5,.6)
scene.view_settings.view_transform='Standard';scene.view_settings.look='Medium High Contrast'
asphalt=mat('asphalte aperçu','#434b4b',0,.95)
box('plateau aperçu',(9.2,5.7,-.09),(24,19,.14),asphalt,.03)
bpy.ops.object.light_add(type='AREA',location=(8,-4,15));area=bpy.context.object;area.data.energy=2700;area.data.shape='RECTANGLE';area.data.size=18;area.data.size_y=14
bpy.ops.object.camera_add(location=(10,-22,23));cam=bpy.context.object;scene.camera=cam;cam.rotation_euler=(Vector((9.5,5.5,1.8))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=26
scene.render.filepath=str(OUT/'apercu_kit.png');bpy.ops.render.render(write_still=True)
scene.render.filepath=''
tmp=pathlib.Path(tempfile.mkdtemp(prefix='voirie_'))/'voirie_sanguinet.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(tmp));shutil.copyfile(tmp,OUT/'voirie_sanguinet.blend')
metadata={'source':'Captures utilisateur du carrefour pharmacie et avenue des Grands Lacs','scale':'1 unit = 1 metre','coordinate_system':'GLB Y up','files':list(assets),'status':'Road-specific geometry visually inferred, not surveyed','preview':'apercu_kit.png'}
(OUT/'manifest.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2),encoding='utf8')
print('VOIRIE_COMPLETE',len(assets))
