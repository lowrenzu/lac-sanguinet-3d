"""Génère un jeu d'images HD 1600x1200 (144 train + 4 test, Blender 5.3 Cycles OptiX) + transforms.json
avec vraies textures PBR (pierre, enduit, tuiles 2K, zinc, bois, gravier/pelouse) et éclairage doré sud-ouest
pour entraîner un NeRF Instant-NGP Ultra haute définition de l'église Saint-Sauveur de Sanguinet.

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/render_eglise_nerf_dataset.py -- [--test]
"""
import json
import math
import os
import sys
import time
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
GLB_PATH = os.path.join(ROOT, "public_v2", "models", "eglise_saint_sauveur.glb")
PBR_DIR = os.path.join(ROOT, "public_v2", "textures", "pbr")
REF_DIR = os.path.join(ROOT, "rendus", "relief_2026-12-04", "ref")
OUT_DIR = os.path.join(ROOT, "nerf_eglise")
IMG_DIR = os.path.join(OUT_DIR, "images")

TEST_ONLY = "--test" in sys.argv
RES_X = 1440
RES_Y = 1080
SENSOR_W = 36.0
LENS_MM = 28.0
SAMPLES = 28

# Centre géométrique appliqué à l'église : tout (socle 21.5 m inclus) tient dans [-21.5, +21.5]
# -> avec scale=0.0215 et offset=[0.5, 0.5, 0.5], 100 % tient dans le cube unitaire [0, 1]^3 (aabb_scale=1)
CENTER_SHIFT = Vector((-1.4, 0.0, 13.5))
NGP_SCALE = 0.0215
NGP_OFFSET = [0.5, 0.5, 0.5]
AABB_SCALE = 1

_IMG_CACHE = {}


def load_tex(path, colorspace="sRGB"):
    if not os.path.exists(path):
        return None
    key = (path, colorspace)
    if key in _IMG_CACHE:
        return _IMG_CACHE[key]
    img = bpy.data.images.load(path, check_existing=True)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    _IMG_CACHE[key] = img
    return img


def setup_cycles_gpu(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    device_ok = False
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpu_found = False
            for d in prefs.devices:
                if d.type == backend:
                    d.use = True
                    gpu_found = True
                else:
                    d.use = False
            if gpu_found:
                scene.cycles.device = "GPU"
                device_ok = True
                print(f"[Cycles] GPU activé ({backend})")
                break
        except Exception as e:
            print(f"[Cycles] {backend} indisponible : {e}")
    if not device_ok:
        scene.cycles.device = "CPU"
        print("[Cycles] Repli CPU")

    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPTIX" if device_ok else "OPENIMAGEDENOISE"
    except Exception:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 3

    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 15

    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = -0.15


def setup_world(scene):
    world = bpy.data.worlds.new("SanguinetGoldenSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.115

    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = True
    if hasattr(sky, "sun_size"):
        sky.sun_size = math.radians(1.1)
    if hasattr(sky, "sun_intensity"):
        sky.sun_intensity = 0.95
    # Soleil fin d'après-midi ouest-sud-ouest : sculpte directement la façade principale (portail,
    # rosace, horloge, clocher) ET le flanc sud avec un beau relief doré + remplissage ciel bleu
    sky.sun_elevation = math.radians(30.0)
    sky.sun_rotation = math.radians(232.0)
    if hasattr(sky, "air_density"):
        sky.air_density = 1.05
    if hasattr(sky, "dust_density"):
        sky.dust_density = 1.25
    if hasattr(sky, "ozone_density"):
        sky.ozone_density = 1.1

    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_pbr_detail(nt, tc_out, scale_uv, albedo_path, normal_path, rough_path,
                   vcol_out, bsdf, albedo_mix=0.30, normal_str=0.45,
                   rough_min=0.72, rough_max=0.94, use_box=False):
    """Mélange la couleur bakée par sommet (AO + patine) avec une vraie carte PBR (albedo/normal/rough)."""
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale_uv, scale_uv, scale_uv)
    nt.links.new(tc_out, mapping.inputs["Vector"])

    # Albedo
    img_a = load_tex(albedo_path, "sRGB") if albedo_path else None
    if img_a is not None and albedo_mix > 0.0:
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = img_a
        if use_box:
            ta.projection = "BOX"
            ta.projection_blend = 0.2
        nt.links.new(mapping.outputs["Vector"], ta.inputs["Vector"])

        mix_a = nt.nodes.new("ShaderNodeMix")
        mix_a.data_type = "RGBA"
        mix_a.blend_type = "OVERLAY"
        mix_a.inputs["Factor"].default_value = albedo_mix
        nt.links.new(vcol_out, mix_a.inputs["A"])
        nt.links.new(ta.outputs["Color"], mix_a.inputs["B"])
        nt.links.new(mix_a.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(vcol_out, bsdf.inputs["Base Color"])

    # Roughness
    img_r = load_tex(rough_path, "Non-Color") if rough_path else None
    if img_r is not None:
        tr = nt.nodes.new("ShaderNodeTexImage")
        tr.image = img_r
        if use_box:
            tr.projection = "BOX"
            tr.projection_blend = 0.2
        nt.links.new(mapping.outputs["Vector"], tr.inputs["Vector"])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = rough_min
        mr.inputs["To Max"].default_value = rough_max
        nt.links.new(tr.outputs["Color"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = (rough_min + rough_max) * 0.5

    # Normal
    img_n = load_tex(normal_path, "Non-Color") if normal_path else None
    if img_n is not None and normal_str > 0.0:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img_n
        if use_box:
            tn.projection = "BOX"
            tn.projection_blend = 0.2
        nt.links.new(mapping.outputs["Vector"], tn.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_str
        nt.links.new(tn.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])


def make_material(cls_name):
    mat = bpy.data.materials.new(f"EgliseHD_{cls_name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    tc = nt.nodes.new("ShaderNodeTexCoord")

    if cls_name == "stone":
        # Pierre de taille calcaire : assises nettes + vraie carte PBR pierre (normal + rough + micro-albedo)
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.offset = 0.5
        brick.inputs["Scale"].default_value = 0.85
        brick.inputs["Mortar Size"].default_value = 0.014
        brick.inputs["Mortar Smooth"].default_value = 0.20
        brick.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
        brick.inputs["Color2"].default_value = (0.93, 0.91, 0.88, 1.0)
        brick.inputs["Mortar"].default_value = (0.72, 0.69, 0.64, 1.0)
        nt.links.new(tc.outputs["UV"], brick.inputs["Vector"])

        mix_b = nt.nodes.new("ShaderNodeMix")
        mix_b.data_type = "RGBA"
        mix_b.blend_type = "MULTIPLY"
        mix_b.inputs["Factor"].default_value = 0.55
        nt.links.new(vcol.outputs["Color"], mix_b.inputs["A"])
        nt.links.new(brick.outputs["Color"], mix_b.inputs["B"])

        add_pbr_detail(
            nt, tc.outputs["UV"], 0.45,
            os.path.join(PBR_DIR, "stone_albedo.webp"),
            os.path.join(PBR_DIR, "stone_normal.webp"),
            os.path.join(PBR_DIR, "stone_rough.webp"),
            mix_b.outputs["Result"], bsdf,
            albedo_mix=0.22, normal_str=0.45, rough_min=0.72, rough_max=0.93,
        )

    elif cls_name == "plaster":
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.40,
            os.path.join(PBR_DIR, "stucco_albedo.webp"),
            os.path.join(PBR_DIR, "stucco_normal.webp"),
            os.path.join(PBR_DIR, "stucco_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.18, normal_str=0.32, rough_min=0.80, rough_max=0.95,
        )

    elif cls_name == "roof":
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.35,
            os.path.join(REF_DIR, "clay_roof_tiles_03_diff_2k.jpg"),
            os.path.join(PBR_DIR, "brick_normal.webp"),
            os.path.join(PBR_DIR, "brick_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.35, normal_str=0.35, rough_min=0.58, rough_max=0.84,
        )

    elif cls_name == "woodh":
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.65,
            os.path.join(PBR_DIR, "wood_shingle_albedo.webp"),
            os.path.join(PBR_DIR, "wood_shingle_normal.webp"),
            os.path.join(PBR_DIR, "wood_shingle_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.25, normal_str=0.45, rough_min=0.62, rough_max=0.85,
        )

    elif cls_name == "metal":
        bsdf.inputs["Metallic"].default_value = 0.78
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.80,
            os.path.join(PBR_DIR, "zinc_albedo.webp"),
            os.path.join(PBR_DIR, "zinc_normal.webp"),
            os.path.join(PBR_DIR, "zinc_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.25, normal_str=0.25, rough_min=0.28, rough_max=0.48,
        )

    elif cls_name == "glass":
        # Vitraux néo-romans : réseau de plombs + reflets profonds bleu/ambre
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.feature = "DISTANCE_TO_EDGE"
        vor.inputs["Scale"].default_value = 7.5
        nt.links.new(tc.outputs["UV"], vor.inputs["Vector"])

        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.04
        ramp.color_ramp.elements[0].color = (0.04, 0.04, 0.05, 1.0)
        ramp.color_ramp.elements[1].position = 0.09
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
        nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])

        mix_g = nt.nodes.new("ShaderNodeMix")
        mix_g.data_type = "RGBA"
        mix_g.blend_type = "MULTIPLY"
        mix_g.inputs["Factor"].default_value = 0.65
        nt.links.new(vcol.outputs["Color"], mix_g.inputs["A"])
        nt.links.new(ramp.outputs["Color"], mix_g.inputs["B"])
        nt.links.new(mix_g.outputs["Result"], bsdf.inputs["Base Color"])

        bsdf.inputs["Metallic"].default_value = 0.25
        bsdf.inputs["Roughness"].default_value = 0.06
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 1.0
            bsdf.inputs["Coat Roughness"].default_value = 0.03

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.22
        bump.inputs["Distance"].default_value = 0.015
        nt.links.new(ramp.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    elif cls_name == "lantern":
        nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.16
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.72, 0.28, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 2.8

    elif cls_name == "ground":
        # Dallage du parvis et buissons du modèle GLB
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.45,
            os.path.join(PBR_DIR, "sidewalk_albedo.webp"),
            os.path.join(PBR_DIR, "sidewalk_normal.webp"),
            os.path.join(PBR_DIR, "sidewalk_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.22, normal_str=0.35, rough_min=0.78, rough_max=0.95,
        )

    else:
        add_pbr_detail(
            nt, tc.outputs["UV"], 0.45,
            os.path.join(PBR_DIR, "stucco_albedo.webp"),
            os.path.join(PBR_DIR, "stucco_normal.webp"),
            os.path.join(PBR_DIR, "stucco_rough.webp"),
            vcol.outputs["Color"], bsdf,
            albedo_mix=0.16, normal_str=0.25, rough_min=0.78, rough_max=0.94,
        )

    return mat


def create_parvis_plinth(scene):
    """Socle diorama réaliste : gravier calcaire landais devant le parvis + pelouse naturelle autour
    du chevet/flancs + bordure chanfreinée en pierre de taille."""
    radius = 21.5
    z_top = -0.02 - CENTER_SHIFT.z
    thickness = 1.05

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=128,
        radius1=radius,
        radius2=radius - 0.14,
        depth=thickness,
        matrix=Matrix.Translation((0.0, 0.0, z_top - thickness * 0.5)),
    )
    # UV planaires en mètres sur le socle pour des textures PBR bien nettes
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            co = loop.vert.co
            if abs(n.z) > 0.5:
                loop[uv_layer].uv = (co.x * 0.35, co.y * 0.35)
            else:
                ang = math.atan2(co.y, co.x)
                loop[uv_layer].uv = (ang * radius * 0.35, co.z * 0.35)

    mesh = bpy.data.meshes.new("ParvisPlinth")
    bm.to_mesh(mesh)
    bm.free()
    plinth = bpy.data.objects.new("ParvisPlinth", mesh)
    scene.collection.objects.link(plinth)

    mat = bpy.data.materials.new("ParvisDioramaMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")

    # Masque parvis gravier (côté ouest / entrée x < -6 et pourtour immédiat) vs pelouse (autour du chevet)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    noise_mask = nt.nodes.new("ShaderNodeTexNoise")
    noise_mask.inputs["Scale"].default_value = 0.14
    noise_mask.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], noise_mask.inputs["Vector"])

    # Zone gravier près de la façade ouest (x < -8) + anneau proche autour des murs
    vec_len = nt.nodes.new("ShaderNodeVectorMath")
    vec_len.operation = "LENGTH"
    nt.links.new(tc.outputs["Object"], vec_len.inputs[0])

    # Gravier PBR
    g_a = nt.nodes.new("ShaderNodeTexImage"); g_a.image = load_tex(os.path.join(PBR_DIR, "gravel_albedo.webp"), "sRGB")
    g_n = nt.nodes.new("ShaderNodeTexImage"); g_n.image = load_tex(os.path.join(PBR_DIR, "gravel_normal.webp"), "Non-Color")
    g_r = nt.nodes.new("ShaderNodeTexImage"); g_r.image = load_tex(os.path.join(PBR_DIR, "gravel_rough.webp"), "Non-Color")
    for n in (g_a, g_n, g_r):
        nt.links.new(tc.outputs["UV"], n.inputs["Vector"])

    # Pelouse PBR (teinte douce landaise légèrement désaturée)
    h_a = nt.nodes.new("ShaderNodeTexImage"); h_a.image = load_tex(os.path.join(PBR_DIR, "grass_albedo.webp"), "sRGB")
    h_n = nt.nodes.new("ShaderNodeTexImage"); h_n.image = load_tex(os.path.join(PBR_DIR, "grass_normal.webp"), "Non-Color")
    h_r = nt.nodes.new("ShaderNodeTexImage"); h_r.image = load_tex(os.path.join(PBR_DIR, "grass_rough.webp"), "Non-Color")
    for n in (h_a, h_n, h_r):
        nt.links.new(tc.outputs["UV"], n.inputs["Vector"])

    # Adoucir légèrement la saturation de l'herbe pour qu'elle reste naturelle
    hsv_h = nt.nodes.new("ShaderNodeHueSaturation")
    hsv_h.inputs["Saturation"].default_value = 0.72
    hsv_h.inputs["Value"].default_value = 0.78
    nt.links.new(h_a.outputs["Color"], hsv_h.inputs["Color"])

    # Teinte gravier sable calcaire chaud
    hsv_g = nt.nodes.new("ShaderNodeHueSaturation")
    hsv_g.inputs["Saturation"].default_value = 0.85
    hsv_g.inputs["Value"].default_value = 1.08
    nt.links.new(g_a.outputs["Color"], hsv_g.inputs["Color"])

    # Calculer facteur pelouse (0 = gravier devant l'entrée ouest, 1 = pelouse autour du chevet et flancs)
    map_x = nt.nodes.new("ShaderNodeMapRange")
    map_x.inputs["From Min"].default_value = -10.5
    map_x.inputs["From Max"].default_value = -3.0
    map_x.inputs["To Min"].default_value = 0.0
    map_x.inputs["To Max"].default_value = 0.82
    nt.links.new(sep.outputs["X"], map_x.inputs["Value"])

    # Garder la tranche extérieure verticale en pierre/gravier propre (normale Z < 0.5 -> gravier/pierre)
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])
    top_mask = nt.nodes.new("ShaderNodeMapRange")
    top_mask.inputs["From Min"].default_value = 0.75
    top_mask.inputs["From Max"].default_value = 0.90
    nt.links.new(sep_n.outputs["Z"], top_mask.inputs["Value"])

    fac_mul = nt.nodes.new("ShaderNodeMath")
    fac_mul.operation = "MULTIPLY"
    nt.links.new(map_x.outputs["Result"], fac_mul.inputs[0])
    nt.links.new(top_mask.outputs["Result"], fac_mul.inputs[1])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    nt.links.new(fac_mul.outputs["Value"], mix_col.inputs["Factor"])
    nt.links.new(hsv_g.outputs["Color"], mix_col.inputs["A"])
    nt.links.new(hsv_h.outputs["Color"], mix_col.inputs["B"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    mix_n = nt.nodes.new("ShaderNodeMix")
    mix_n.data_type = "RGBA"
    nt.links.new(fac_mul.outputs["Value"], mix_n.inputs["Factor"])
    nt.links.new(g_n.outputs["Color"], mix_n.inputs["A"])
    nt.links.new(h_n.outputs["Color"], mix_n.inputs["B"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.55
    nt.links.new(mix_n.outputs["Result"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    mix_r = nt.nodes.new("ShaderNodeMix")
    mix_r.data_type = "RGBA"
    nt.links.new(fac_mul.outputs["Value"], mix_r.inputs["Factor"])
    nt.links.new(g_r.outputs["Color"], mix_r.inputs["A"])
    nt.links.new(h_r.outputs["Color"], mix_r.inputs["B"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 0.84
    mr.inputs["To Max"].default_value = 0.97
    nt.links.new(mix_r.outputs["Result"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

    plinth.data.materials.append(mat)
    return plinth


def build_camera_list():
    """144 vues d'entraînement HD (dont 40 gros plans architecturaux) + 4 vues de validation."""
    train = []
    # 1) Anneau piéton / bas (32 vues, 360°)
    for i in range(32):
        ang = 2.0 * math.pi * i / 32.0
        r = 46.5
        z = -10.5 + 0.8 * math.sin(i * 0.7)
        pos = Vector((math.cos(ang) * r, math.sin(ang) * r, z))
        tgt = Vector((-1.5, 0.0, 0.5))
        train.append((pos, tgt))

    # 2) Anneau intermédiaire drone (32 vues, 360°, décalé d'un demi-pas)
    for i in range(32):
        ang = 2.0 * math.pi * (i + 0.5) / 32.0
        r = 47.5
        z = 4.5 + 1.5 * math.sin(i * 0.5)
        pos = Vector((math.cos(ang) * r, math.sin(ang) * r, z))
        tgt = Vector((-1.0, 0.0, 0.0))
        train.append((pos, tgt))

    # 3) Anneau aérien haut (24 vues, 360°)
    for i in range(24):
        ang = 2.0 * math.pi * (i + 0.25) / 24.0
        r = 40.0
        z = 26.0 + 1.2 * math.cos(i * 0.8)
        pos = Vector((math.cos(ang) * r, math.sin(ang) * r, z))
        tgt = Vector((-0.5, 0.0, -3.5))
        train.append((pos, tgt))

    # 4) Gros plans façade ouest, portail, rosace, horloge & clocher (20 vues)
    tower_c = Vector((-13.0, 0.0, 0.0))
    for i in range(20):
        ang = math.radians(115.0 + 130.0 * i / 19.0)
        tier = i % 4  # 0=portail/rosace, 1=horloge/beffroi, 2=flèche/lucarnes, 3=vue façade complète
        if tier == 0:
            r, z, tz = 17.5, -8.5, -7.5
        elif tier == 1:
            r, z, tz = 19.5, 1.5, 2.5
        elif tier == 2:
            r, z, tz = 21.0, 12.0, 11.0
        else:
            r, z, tz = 26.0, -3.5, -1.0
        pos = Vector((tower_c.x + math.cos(ang) * r, tower_c.y + math.sin(ang) * r, z))
        tgt = Vector((-13.0, 0.0, tz))
        train.append((pos, tgt))

    # 5) Gros plans flancs nef, transepts (rosace + statue) & chevet octogonal (20 vues)
    for i in range(20):
        ang = math.radians(-110.0 + 220.0 * i / 19.0)
        r = 22.0 if i % 2 == 0 else 26.0
        z = -8.0 + 11.0 * (i % 3) / 2.0
        cx = 7.0 if abs(ang) < math.radians(75.0) else 2.0
        pos = Vector((cx + math.cos(ang) * r, math.sin(ang) * r, z))
        tgt = Vector((cx, 0.0, -5.5 + 3.0 * (i % 3) / 2.0))
        train.append((pos, tgt))

    # 6) Anneau rasant sous le rebord du socle (16 vues) pour éliminer tout nuage résiduel dessous
    for i in range(16):
        ang = 2.0 * math.pi * (i + 0.3) / 16.0
        r = 44.0
        z = -23.5
        pos = Vector((math.cos(ang) * r, math.sin(ang) * r, z))
        tgt = Vector((0.0, 0.0, -14.0))
        train.append((pos, tgt))

    # 4 vues de test (validation)
    test = [
        (Vector((-36.0, -28.0, -4.5)), Vector((-2.0, 0.0, 0.5))),    # 3/4 façade sud-ouest
        (Vector((34.0, -30.0, 6.5)), Vector((-1.0, 0.0, 0.0))),      # 3/4 chevet sud-est
        (Vector((32.0, 30.0, 8.5)), Vector((-1.0, 0.0, 0.0))),       # 3/4 chevet nord-est
        (Vector((-32.0, 30.0, 14.0)), Vector((-3.0, 0.0, 1.0))),     # 3/4 clocher nord-ouest
    ]
    return train, test


def orient_camera(cam_obj, pos, target):
    cam_obj.location = pos
    direction = target - pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()


def main():
    os.makedirs(IMG_DIR, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    setup_cycles_gpu(scene)
    setup_world(scene)

    bpy.ops.import_scene.gltf(filepath=GLB_PATH)
    mesh_objs = [o for o in scene.objects if o.type == "MESH"]

    mats_cache = {}
    for o in mesh_objs:
        o.location -= CENTER_SHIFT
        cls_name = o.name.split(".")[0].lower()
        if cls_name not in mats_cache:
            mats_cache[cls_name] = make_material(cls_name)
        o.data.materials.clear()
        o.data.materials.append(mats_cache[cls_name])

    create_parvis_plinth(scene)

    cam_data = bpy.data.cameras.new("NeRFCam")
    cam_data.lens = LENS_MM
    cam_data.sensor_fit = "HORIZONTAL"
    cam_data.sensor_width = SENSOR_W
    cam_data.clip_start = 0.2
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("NeRFCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    train_views, test_views = build_camera_list()

    camera_angle_x = 2.0 * math.atan(SENSOR_W / (2.0 * LENS_MM))
    fl = RES_X * LENS_MM / SENSOR_W
    header = {
        "camera_angle_x": camera_angle_x,
        "fl_x": fl,
        "fl_y": fl,
        "cx": RES_X / 2.0,
        "cy": RES_Y / 2.0,
        "w": RES_X,
        "h": RES_Y,
        "aabb_scale": AABB_SCALE,
        "scale": NGP_SCALE,
        "offset": NGP_OFFSET,
        "synthetic": True,
    }

    if TEST_ONLY:
        print("[TEST] Rendu de 2 vues HD de contrôle...")
        for idx, (pos, tgt) in enumerate([test_views[0], train_views[88]]):
            orient_camera(cam_obj, pos, tgt)
            out_png = os.path.join(OUT_DIR, f"preview_hd_{idx+1}.png")
            scene.render.filepath = out_png
            t0 = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[TEST] {out_png} rendu en {time.time()-t0:.2f}s")
        return

    t_start = time.time()
    train_frames = []
    skip_existing = "--skip-existing" in sys.argv
    for i, (pos, tgt) in enumerate(train_views):
        orient_camera(cam_obj, pos, tgt)
        fname = f"view_{i:03d}.png"
        fpath = os.path.join(IMG_DIR, fname)
        if not (skip_existing and os.path.exists(fpath)):
            scene.render.filepath = fpath
            bpy.ops.render.render(write_still=True)
        m = cam_obj.matrix_world
        train_frames.append({
            "file_path": f"./images/{fname}",
            "transform_matrix": [[float(m[r][c]) for c in range(4)] for r in range(4)],
        })
        if (i + 1) % 12 == 0 or i == 0 or i == len(train_views) - 1:
            dt = time.time() - t_start
            eta = dt / (i + 1) * (len(train_views) + len(test_views) - (i + 1))
            print(f"[TRAIN HD] {i+1:3d}/{len(train_views)} ({dt:.1f}s écoulées, ~{eta:.0f}s restantes)", flush=True)

    test_frames = []
    for i, (pos, tgt) in enumerate(test_views):
        orient_camera(cam_obj, pos, tgt)
        fname = f"test_{i+1:02d}.png"
        fpath = os.path.join(IMG_DIR, fname)
        if not (skip_existing and os.path.exists(fpath)):
            scene.render.filepath = fpath
            bpy.ops.render.render(write_still=True)
        m = cam_obj.matrix_world
        test_frames.append({
            "file_path": f"./images/{fname}",
            "transform_matrix": [[float(m[r][c]) for c in range(4)] for r in range(4)],
        })

    with open(os.path.join(OUT_DIR, "transforms.json"), "w", encoding="utf-8") as f:
        json.dump({**header, "frames": train_frames}, f, indent=2)
    with open(os.path.join(OUT_DIR, "transforms_test.json"), "w", encoding="utf-8") as f:
        json.dump({**header, "frames": test_frames}, f, indent=2)

    print(f"[OK] Dataset HD 1600x1200 terminé : {len(train_frames)} train + {len(test_frames)} test en {time.time()-t_start:.1f}s")


if __name__ == "__main__":
    main()
