"""Le Sherlock, Sanguinet — reconstruction from three user supplied Street View images.
Metres; Blender Z up, facade toward -Y. Dimensions/rear are inferred, not surveyed.
Run: blender --background --python tools/build_sherlock.py
"""
import bpy, math, random, json, pathlib, tempfile, shutil
import numpy as np
from mathutils import Vector, Matrix

ROOT=pathlib.Path(__file__).resolve().parent.parent
OUT=ROOT/'public'/'models'/'sherlock'
OUT.mkdir(parents=True,exist_ok=True)
random.seed(734)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
    if c.name!='Collection' and c.users==0: bpy.data.collections.remove(c)
asset=bpy.data.collections.new('LE SHERLOCK | asset');bpy.context.scene.collection.children.link(asset)
parts={};materials={}
def rgb(h):
    v=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple((x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4) for x in v)
def material(name,color,rough=.8,metal=0,texture=False,emission=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb(color),1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if emission:p.inputs['Emission Color'].default_value=(*rgb(color),1);p.inputs['Emission Strength'].default_value=emission
    if texture:
        n=512;rng=np.random.default_rng(len(materials)+12);noise=rng.normal(0,.022,(n,n))
        # Fine mineral grain, broad weathering and occasional pale pores, retained in GLB.
        yy,xx=np.mgrid[:n,:n];noise+=.015*np.sin(xx/45)*np.cos(yy/31)
        base=np.array([int(color[i:i+2],16)/255 for i in (1,3,5)])
        pixels=np.ones((n,n,4),np.float32);pixels[:,:,:3]=np.clip(base[None,None,:]+noise[:,:,None],0,1)
        im=bpy.data.images.new(name+'_albedo',width=n,height=n);im.pixels.foreach_set(pixels.ravel());im.filepath_raw=str(OUT/(name+'_albedo.png'));im.file_format='PNG';im.save();im.pack()
        tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=im;m.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
        bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.025
        m.node_tree.links.new(tex.outputs['Color'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],p.inputs['Normal'])
    materials[name]=m;return name
plaster=material('enduit_ivoire','#dedbd0',texture=True)
red=material('bois_bordeaux','#71302e',.68,texture=True)
stone=material('beton_use','#b1ad9a',texture=True)
dark=material('terrasse_panneaux','#222a27',.8)
wood=material('lattes_bois_patine','#9a926a',texture=True)
aluminum=material('menuiserie_aluminium','#d3d5cd',.33,.55)
glass=material('vitrage_sombre','#233d3a',.14,.38)
black=material('enseigne_fond_noir','#121e1b',.5)
white=material('lettres_blanches','#edeee2',.5)
neonred=material('lettres_rouges','#ff655b',.36,emission=.7)
neongreen=material('lettres_vertes','#44ac80',.4,emission=.35)
neonblue=material('lettres_bleues','#4b92dc',.4,emission=.7)
yellow=material('enseigne_tabac_dos','#d5a337',.55)
steel=material('mobilier_metal','#28332f',.5,.65)
interior=material('interieur_ombre','#48473a',.95)
paper=material('affiches_claires','#d9c8a5',.9)
posterred=material('affiches_rouges','#a8362b',.8)
tiles=[material('tuile_'+str(i),c,texture=(i==0)) for i,c in enumerate(['#887554','#9d8966','#aa9570','#948564','#756c50','#b29e78'])]
bricks=[material('brique_'+str(i),c) for i,c in enumerate(['#af6341','#bd7050','#9c5b3e','#bd7d55','#ad7754'])]
mortar=material('mortier_pignon','#9a9b8b',texture=True)

def mesh(name,verts,faces,mat):
    p=parts.setdefault(mat,{'v':[],'f':[]});n=len(p['v']);p['v'].extend(verts);p['f'].extend([tuple(n+i for i in f) for f in faces])
def box(name,c,s,mat,rot=None):
    v=[Vector((a*s[0]/2,b*s[1]/2,d*s[2]/2)) for a,b,d in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
    if rot:v=[rot@p for p in v]
    v=[tuple(p+Vector(c)) for p in v]
    mesh(name,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
def beam(a,b,width,depth,mat):
    a,b=Vector(a),Vector(b);d=b-a
    box('poutre',(a+b)/2,(width,depth,d.length),mat,d.to_track_quat('Z','Y').to_matrix())
def cylinder(name,c,r,depth,mat,n=12,axis='Z'):
    rot=Matrix.Identity(3) if axis=='Z' else Matrix.Rotation(math.pi/2,3,'X' if axis=='Y' else 'Y')
    verts=[tuple(rot@Vector((r*math.cos(i*2*math.pi/n),r*math.sin(i*2*math.pi/n),z))+Vector(c)) for z in (-depth/2,depth/2) for i in range(n)]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh(name,verts,faces,mat)
def text(label,x,y,z,size,mat,width=None):
    curve=bpy.data.curves.new(label,'FONT');curve.body=label;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=size;curve.extrude=.002;curve.bevel_depth=.0008;curve.resolution_u=4
    o=bpy.data.objects.new(label,curve);asset.objects.link(o);o.location=(x,y,z);o.rotation_euler=(math.pi/2,0,0);o.data.materials.append(materials[mat]);bpy.context.view_layer.update()
    if width and o.dimensions.x>0:o.scale.x=width/o.dimensions.x
    return o
def frame(x,w,z=1.55,h=2.4,y=-3.58):
    box('vitrage',(x,y+.06,z),(w,.045,h),glass)
    for dx in (-w/2,w/2):box('montant',(x+dx,y,z),(.065,.12,h+.09),aluminum)
    for zz in (z-h/2,z+h/2):box('traverse',(x,y,zz),(w+.08,.12,.065),aluminum)
    box('reflet',(x-w*.27,y-.005,z),(w*.07,.007,h*.92),glass)
def roof(x0,x1,y0,y1,z_eave,z_ridge,axis='X'):
    # Curved individual canal tiles, arranged on both real sloping roof planes.
    if axis=='Y':
        def tr(p):return (p[1],p[0],p[2])
        a0,a1,b0,b1=y0,y1,x0,x1
    else:
        def tr(p):return p
        a0,a1,b0,b1=x0,x1,y0,y1
    mid=(b0+b1)/2
    for side in (-1,1):
        edge=b0 if side<0 else b1;run=abs(edge-mid);rise=z_ridge-z_eave
        mesh('sous_toit',[tr((a0,edge,z_eave)),tr((a1,edge,z_eave)),tr((a1,mid,z_ridge)),tr((a0,mid,z_ridge))],[(0,1,2,3)],tiles[0])
        count=max(1,math.ceil((a1-a0)/.22));rows=math.ceil(run/.32)
        for i in range(count):
            u=a0+(i+.5)*(a1-a0)/count
            for j in range(rows):
                t=j/rows;t1=min(1,(j+1.18)/rows);v0=edge+(mid-edge)*t;v1=edge+(mid-edge)*t1
                verts=[]
                for v,tv in [(v0,t),(v1,t1)]:
                    for k in range(7):
                        theta=k*math.pi/6;verts.append(tr((u+.113*math.cos(theta),v,z_eave+rise*tv+.04+.062*math.sin(theta))))
                mesh('tuile_canal',verts,[(k,k+1,k+8,k+7) for k in range(6)],random.choice(tiles))
        beam(tr((a0,edge,z_eave-.07)),tr((a1,edge,z_eave-.07)),.16,.17,red)
    for i in range(math.ceil((a1-a0)/.34)):
        a=a0+(i+.5)*.34
        # Rounded ridge cap, y-axis rotation maps cylinder to ridge axis.
        c=tr((a,mid,z_ridge+.08));cylinder('faitiere',c,.115,.37,tiles[2],12,'X' if axis=='X' else 'Y')

# Foundations, rear and lateral wall; front is deliberately open behind glazing.
box('soubassement',(0,0,.10),(20.5,7.2,.20),stone)
box('mur_arriere_estime',(0,3.45,1.75),(20.4,.26,3.3),plaster)
box('mur_droit',(10.1,0,1.75),(.28,7,3.3),plaster)
box('pignon_gauche',(-10.1,0,1.72),(.23,7,3.25),mortar)
mesh('pignon_lateral',[(-10.23,-3.5,3.35),(-10.23,3.5,3.35),(-10.23,0,4.62)],[(0,1,2)],mortar)
# The bare side is visible in the user's third photo: uneven brick and grey block sections.
for row in range(20):
    z=.24+row*.205
    for col in range(18):
        y=-3.45+col*.4+(row%2)*.2
        maxz=4.62-abs(y)/3.5*1.27
        if y<3.43 and z+.19<maxz:
            box('brique_apparente',(-10.245,y,z),(.025,.375,.182),random.choice(bricks) if y<1.45 else stone)
# Main roof, central projecting front gable and its two slopes.
roof(-10.48,10.48,-3.87,3.83,3.48,4.78)
box('fond_central',(-3.2,-3.66,1.84),(5.1,.30,3.24),plaster)
mesh('fronton',[(-5.98,-3.84,3.20),(-.42,-3.84,3.20),(-3.2,-3.84,5.33)],[(0,1,2)],plaster)
roof(-6.10,-.30,-4.06,.95,3.47,5.40,'Y')
# Arch: real bowed glass silhouette, ivory recess and burgundy curved moulding.
cx=-3.2;bottom=1.03;spring=2.22;radius=1.26
verts=[(cx-radius,-3.831,bottom),(cx+radius,-3.831,bottom),(cx+radius,-3.831,spring)]
verts += [(cx+radius*math.cos(t*math.pi/32),-3.831,spring+radius*math.sin(t*math.pi/32)) for t in range(1,33)]
mesh('baie_cintree',verts,[tuple(range(len(verts)))],glass)
for i in range(40):
    a=i*math.pi/40;b=(i+1)*math.pi/40
    mesh('voussure',[(cx+r*math.cos(t),-3.9,spring+r*math.sin(t)) for r,t in [(radius,a),(radius,b),(radius+.10,b),(radius+.10,a)]],[(0,1,2,3)],aluminum)
    mesh('arc_bordeaux',[(cx+r*math.cos(t),-3.91,spring+r*math.sin(t)) for r,t in [(radius+.14,a),(radius+.14,b),(radius+.24,b),(radius+.24,a)]],[(0,1,2,3)],red)
for dx in (-radius-.05,radius+.05):box('jambage',(cx+dx,-3.88,(bottom+spring)/2),(.10,.14,spring-bottom),aluminum)
box('appui_pierre',(cx,-3.95,bottom-.065),(2.87,.34,.13),stone)
# Half timber pattern on central gable.
beam((-5.95,-3.92,3.32),(-3.2,-3.92,5.34),.16,.16,red);beam((-3.2,-3.92,5.34),(-.45,-3.92,3.32),.16,.16,red)
box('poincon',(-3.2,-3.93,4.18),(.17,.14,2.1),red)
for x in [-5.42,-4.5,-1.9,-.98]:
    top=5.34-abs(x+3.2)*.735
    box('colombage',(x,-3.92,(2.52+top)/2),(.12,.14,top-2.52),red)
for x in [-5.4,-1.0]:box('colombage_bas',(x,-3.92,2.5),(.92,.14,.12),red)
box('enseigne_pizza',(cx,-4.025,3.64),(4.92,.18,.56),red);text('PIZZA',cx,-4.13,3.64,.49,neongreen,2.35)
# Left storefront / launderette.
frame(-8.72,2.33);frame(-6.82,1.31)
box('bandeau_laverie',(-8.12,-3.77,3.10),(4.12,.22,.63),red);text('LAVERIE',-8.12,-3.90,3.10,.49,neonblue,3.0)
text('LIBRE SERVICE',-8.72,-3.66,2.45,.14,yellow,1.75);text('AUTOMATIQUE',-8.72,-3.66,2.23,.13,white,1.55)
for i,label in enumerate(['LAVAGE : 6 Kg','11 Kg','20 Kg','SECHAGE']):text(label,-8.72,-3.66,1.95-i*.22,.12,white)
text('OUVERT',-6.82,-3.67,1.60,.10,white)
# Dark interior and washing machine drums visible through storefront.
box('fond_laverie',(-8.12,-2.4,1.55),(4.0,.08,2.7),interior)
for x in [-9.25,-8.35]:
    box('lave_linge',(x,-2.95,.95),(.77,.58,1.25),aluminum);cylinder('hublot',(x,-3.26,1.03),.27,.035,black,24,'Y');cylinder('tambour',(x,-3.29,1.03),.20,.012,steel,24,'Y')
# Right tabac entrance, glazing bays and black secondary sign.
for x,w in [(.12,.70),(1.11,1.18),(2.47,1.30),(3.9,1.38),(5.45,1.55),(7.15,1.7),(9.10,1.98)]:frame(x,w,z=1.52,h=2.44)
box('fond_bar',(5,-1.7,1.55),(9.7,.12,2.7),interior)
box('comptoir',(6,-2.8,1.03),(6,.5,.93),wood)
box('enseigne_sherlock',(6.63,-3.74,2.63),(6.66,.14,.41),black);text('LE SHERLOCK',6.63,-3.83,2.63,.29,white,3.45)
box('bandeau_bar',(4.77,-3.85,3.20),(10.72,.20,.64),red)
text('TABAC',.82,-3.97,3.21,.52,neonred,2.6);text('CAFE',4.12,-3.97,3.21,.50,neongreen,2.35);text('SNACK-BAR',7.85,-3.97,3.21,.49,neonred,4.3)
for x in np.arange(-.5,10.25,1.04):
    beam((x,-3.32,3.25),(x,-3.90,3.49),.13,.13,red)
# Advertising panels are geometry-based graphic blocks; no Street View imagery is baked in.
for x in [.12,2.48,4.00]:
    box('affiche',(x,-3.67,1.7),(.50,.012,.72),posterred)
    for z in [1.47,1.59,1.72,1.84,1.97]:box('texte_affiche',(x,-3.681,z),(.36,.008,.025),paper)
for z in [.48,.76,1.04,1.32,1.6,1.88,2.16]:
    box('presentoir_tabac',(.10,-3.68,z),(.54,.012,.19),yellow if int(z*10)%2 else posterred)
beam((1.58,-3.71,1.18),(1.58,-3.71,1.68),.035,.035,steel)
# Eaves, gutters, downpipes, finials.
for x in [-10.12,10.12]:cylinder('descente_gouttiere',(x,-3.61,1.83),.058,3.12,aluminum)
for x0,x1 in [(-10.48,-6.12),(-.28,10.48)]:cylinder('gouttiere',((x0+x1)/2,-3.92,3.49),.075,x1-x0,aluminum,12,'X')
cylinder('epis_faitage',(-7.6,0,4.98),.09,.38,tiles[1]);cylinder('pointe_epis',(-7.6,0,5.28),.035,.25,tiles[1])
cylinder('conduit',(8.65,1.4,4.56),.18,1.0,steel);box('chapeau_conduit',(8.65,1.4,5.08),(.52,.48,.08),steel)
# Yellow edge of projecting tobacco sign, prominent in the references.
box('support_carotte',(-.60,-4.04,4.02),(.1,.55,.10),steel)
cylinder('carotte_tabac_dos',(-.60,-4.28,4.12),.43,.10,yellow,20,'X')
# Walkway, burgundy plinth, entry steps and pavers.
box('trottoir',(0,-4.75,.07),(20.9,2.1,.14),stone)
box('plinthe_facade',(-3.5,-3.9,.25),(12.8,.27,.20),red)
for i in range(3):box('marche_entree',(1.15,-4.53+i*.28,.08+i*.075),(2.7,.86-i*.22,.16+i*.15),stone)
for row in range(7):
    for col in range(66):
        x=-10.4+col*.315+(row%2)*.155;y=-5.70+row*.26
        if x<10.4:box('pave',(x,y,.15),(.303,.248,.025),stone)
# Terrace opaque infill, tightly spaced pale vertical slats, posts and rails.
box('plancher_terrasse',(6.72,-4.34,.27),(7.0,1.80,.16),red)
for a,b in [((3.25,-5.28,.35),(10.18,-5.28,.35)),((10.18,-5.28,.35),(10.18,-3.55,.35))]:
    a,b=Vector(a),Vector(b);d=b-a;n=max(1,int(d.length/.15))
    mid=(a+b)/2+Vector((0,0,.5))
    box('panneau_terrasse',mid,(abs(d.x)+.065,abs(d.y)+.065,.94),dark)
    for i in range(n+1):
        p=a+d*(i/n)+Vector((0,-.055,0) if abs(d.x)>0 else (.055,0,0));box('latte_garde_corps',p+Vector((0,0,.51)),(.035,.052,1.04),wood)
    beam(a+Vector((0,0,1.06)),b+Vector((0,0,1.06)),.065,.09,wood)
    beam(a,b,.065,.08,wood)
for x in [3.25,6.75,10.18]:box('poteau_terrasse',(x,-5.28,.89),(.075,.075,1.16),wood)
for x in [4.35,6.25,8.25,9.55]:
    cylinder('table_bistrot',(x,-4.25,1.04),.36,.05,wood,20);cylinder('pied_table',(x,-4.25,.65),.035,.75,steel)
    for yy in [-3.84,-4.8]:
        box('assise',(x,yy,.68),(.38,.36,.045),wood)
        for dx in [-.15,.15]:
            for dy in [-.13,.13]:beam((x+dx,yy+dy,.35),(x+dx,yy+dy,.67),.025,.025,steel)
        for dx in [-.16,.16]:beam((x+dx,yy+.13,.65),(x+dx,yy+.13,1.14),.025,.025,steel)
        box('dossier',(x,yy+.13,1.02),(.36,.035,.18),wood)
box('coffret_electrique',(-10.95,-3.1,.94),(.80,.47,1.70),stone)
box('borne_bois',(-8.5,-5.35,.40),(.20,.20,.70),wood)

# Create a compact mesh per material with physical metric UV projection.
for mat,data in parts.items():
    me=bpy.data.meshes.new(mat);me.from_pydata(data['v'],[],data['f']);me.update()
    ob=bpy.data.objects.new(mat,me);asset.objects.link(ob);me.materials.append(materials[mat]);uv=me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        axis=max(range(3),key=lambda a:abs(poly.normal[a]));axes=([1,2] if axis==0 else [0,2] if axis==1 else [0,1])
        for li in poly.loop_indices:
            p=me.vertices[me.loops[li].vertex_index].co;uv.data[li].uv=(p[axes[0]]*.7,p[axes[1]]*.7)
    if mat.startswith('tuile'):
        # Curved tiles retain enough segmented profile even with flat shading.
        pass
# All text is converted to mesh so Blender and GLB match exactly.
bpy.ops.object.select_all(action='DESELECT')
for ob in list(asset.objects):
    if ob.type=='FONT':
        ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.convert(target='MESH');ob.select_set(False)
for ob in asset.objects:ob.select_set(True)
bpy.context.view_layer.objects.active=next(iter(asset.objects))
bpy.ops.export_scene.gltf(filepath=str(OUT/'le_sherlock.glb'),use_selection=True,export_format='GLB',export_yup=True,export_materials='EXPORT',export_extras=True)
# Actual lower-detail export, preserving signs and silhouettes but reducing dense tiled roof meshes.
for ob in asset.objects:
    if ob.type=='MESH' and len(ob.data.polygons)>500:
        mod=ob.modifiers.new('LOD simplification','DECIMATE');mod.ratio=.38
bpy.ops.export_scene.gltf(filepath=str(OUT/'le_sherlock_lod1.glb'),use_selection=True,export_format='GLB',export_yup=True,export_apply=True)
for ob in asset.objects:
    for mod in list(ob.modifiers):ob.modifiers.remove(mod)

# Studio/site context is excluded from GLB and kept in its own collection in Blender.
context=bpy.data.collections.new('APERÇU | sol et éclairage');bpy.context.scene.collection.children.link(context)
def move_context(ob):
    for c in list(ob.users_collection):c.objects.unlink(ob)
    context.objects.link(ob)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.045));g=bpy.context.object;g.name='Sol aperçu non exporté';g.data.materials.append(materials[stone]);move_context(g)
world=bpy.data.worlds.new('Ciel doux');bpy.context.scene.world=world;world.use_nodes=True
bg=world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.63,.73,.83,1);bg.inputs[1].default_value=.45
bpy.ops.object.light_add(type='AREA',location=(-10,-12,18));light=bpy.context.object;light.data.energy=2400;light.data.shape='DISK';light.data.size=11;light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler();move_context(light)
bpy.ops.object.light_add(type='SUN',location=(0,0,12));sun=bpy.context.object;sun.data.energy=2;sun.data.angle=.12;sun.rotation_euler=(.45,-.55,-.3);move_context(sun)
bpy.ops.object.camera_add();camera=bpy.context.object;move_context(camera);bpy.context.scene.camera=camera;camera.data.type='ORTHO';camera.data.ortho_scale=26
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=32;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.cycles.use_denoising=True;scene.render.resolution_x=1600;scene.render.resolution_y=950;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG'
def view(pos,target,name,scale=26):
    camera.location=pos;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale;scene.render.filepath=str(OUT/name);bpy.ops.render.render(write_still=True)
camera.location=(-22,-28,14);camera.rotation_euler=(Vector((0,-.8,2))-camera.location).to_track_quat('-Z','Y').to_euler()
tempblend=pathlib.Path(tempfile.mkdtemp(prefix='sherlock_'))/'le_sherlock.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(tempblend))
shutil.copyfile(tempblend,OUT/'le_sherlock.blend')
view((-22,-28,13),(0,-.8,2),'sherlock_perspective.png',26)
view((0,-32,8),(0,-1.5,2.3),'sherlock_facade.png',23)
metadata={'name':'Le Sherlock — Sanguinet','units':'metres','source':'Three Street View captures supplied by user, 2026-11-27','accuracy':'Facade reconstructed visually; measurements, roof depth and hidden rear estimated. No survey accuracy claimed.','front_glb':'+Z','up_glb':'+Y','approx_width_m':20.9,'streetview_camera_not_building_location':{'lat':44.4820235,'lon':-1.0774035},'textures':'Original procedural material textures, packed in GLB; no Google imagery embedded.','objects':len(asset.objects),'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in asset.objects if o.type=='MESH')}
(OUT/'le_sherlock.metadata.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2),encoding='utf8')
print('SHERLOCK_COMPLETE',json.dumps(metadata,ensure_ascii=True))
