"""
Optimise les packs PBR 2K de C:\\IA\\3D\\Textures en textures WebP 1024x1024 légères
dans public/textures/pbr/ pour Sanguinet 3D (60 FPS, < 2 Mo au total).
"""
import os
from PIL import Image, ImageChops, ImageOps, ImageStat

SRC = r'C:\IA\3D\Textures'
DST = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'textures', 'pbr')
os.makedirs(DST, exist_ok=True)

SIZE = 1024

def load_resized(rel_path, size=SIZE, mode='RGB'):
    p = os.path.join(SRC, rel_path)
    img = Image.open(p).convert(mode)
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    return img

def bake_ao(albedo, ao_rel, strength=0.35):
    if not ao_rel:
        return albedo
    ao = load_resized(ao_rel, albedo.size[0], 'L')
    # Mix white*(1-strength) + ao*strength
    ao_soft = ao.point(lambda v: int(255 * (1.0 - strength) + v * strength))
    ao_rgb = Image.merge('RGB', (ao_soft, ao_soft, ao_soft))
    return ImageChops.multiply(albedo, ao_rgb)

def save_webp(img, name, quality=82):
    out = os.path.join(DST, name)
    img.save(out, 'WEBP', quality=quality, method=5)
    kb = os.path.getsize(out) / 1024.0
    print(f'  {name:26s}  {img.size[0]}x{img.size[1]}  {kb:6.1f} KB')
    return kb

def neutralize_albedo(img, target_mean=238.0, contrast=0.30, warm=(1.0, 0.99, 0.97)):
    """Convertit un albedo sombre/coloré en base neutre lumineuse tintable proprement par mat.color."""
    gray = img.convert('L')
    mean = ImageStat.Stat(gray).mean[0] or 128.0
    def map_ch(scale):
        return gray.point(lambda v: max(120, min(255, int((target_mean + (v - mean) * contrast) * scale))))
    return Image.merge('RGB', (map_ch(warm[0]), map_ch(warm[1]), map_ch(warm[2])))

def convert_pbr_set(prefix, col, nrm, rough=None, gloss=None, ao=None, size=SIZE, neutralize=None):
    total = 0.0
    alb = load_resized(col, size, 'RGB')
    if ao:
        alb = bake_ao(alb, ao, 0.35)
    if neutralize:
        alb = neutralize_albedo(alb, **neutralize)
    total += save_webp(alb, f'{prefix}_albedo.webp', 82)

    normal = load_resized(nrm, size, 'RGB')
    total += save_webp(normal, f'{prefix}_normal.webp', 86)

    if rough:
        r_img = load_resized(rough, size, 'L')
    elif gloss:
        r_img = ImageOps.invert(load_resized(gloss, size, 'L'))
    else:
        r_img = Image.new('L', (size, size), 210)
    total += save_webp(r_img, f'{prefix}_rough.webp', 78)
    return total

def convert_asphalt_detail(col, nrm, gloss, ao, size=SIZE):
    """Pour src/surfaces.js & carrefours : vrai albedo foncé CityStreetAsphalt + detail + normal + rough."""
    total = 0.0
    col_rgb = load_resized(col, size, 'RGB')
    if ao:
        col_rgb = bake_ao(col_rgb, ao, 0.42)
    # Vrai albedo charbon profond Poliigon pour les tabliers de carrefour (et texture directe)
    col_dark = col_rgb.point(lambda v: int(v * 0.72))
    total += save_webp(col_dark, 'asphalt_albedo.webp', 84)

    alb = col_rgb.convert('L')
    mean = ImageStat.Stat(alb).mean[0] or 128.0
    # Detail centré légèrement plus riche autour de 122 pour accentuer le grain Poliigon sur les rubans
    detail = alb.point(lambda v: max(68, min(176, int(122.0 + (v - mean) * 0.92))))
    total += save_webp(detail, 'asphalt_detail.webp', 82)

    normal = load_resized(nrm, size, 'RGB')
    total += save_webp(normal, 'asphalt_normal.webp', 86)

    rough = ImageOps.invert(load_resized(gloss, size, 'L'))
    # Plage réaliste [0.54..0.92] pour de beaux micro-reflets solaires sur bitume sombre
    rough = rough.point(lambda v: int(138 + (v / 255.0) * 98))
    total += save_webp(rough, 'asphalt_rough.webp', 78)
    return total

def main():
    grand_total = 0.0
    print('=== Import PBR Poliigon -> public/textures/pbr/ ===')
    grand_total += convert_asphalt_detail(
        r'CityStreetAsphaltGenericClean001\CityStreetAsphaltGenericClean001_COL_2K.jpg',
        r'CityStreetAsphaltGenericClean001\CityStreetAsphaltGenericClean001_NRM_2K.jpg',
        r'CityStreetAsphaltGenericClean001\CityStreetAsphaltGenericClean001_GLOSS_2K.jpg',
        r'CityStreetAsphaltGenericClean001\CityStreetAsphaltGenericClean001_AO_2K.jpg',
    )
    grand_total += convert_pbr_set(
        'sidewalk',
        r'Poliigon_ConcretePaversSquare_7100\2K\Poliigon_ConcretePaversSquare_7100_BaseColor.jpg',
        r'Poliigon_ConcretePaversSquare_7100\2K\Poliigon_ConcretePaversSquare_7100_Normal.png',
        rough=r'Poliigon_ConcretePaversSquare_7100\2K\Poliigon_ConcretePaversSquare_7100_Roughness.jpg',
        ao=r'Poliigon_ConcretePaversSquare_7100\2K\Poliigon_ConcretePaversSquare_7100_AmbientOcclusion.jpg',
    )
    grand_total += convert_pbr_set(
        'curb',
        r'Poliigon_ConcreteWorn_8690\2K\Poliigon_ConcreteWorn_8690_BaseColor.jpg',
        r'Poliigon_ConcreteWorn_8690\2K\Poliigon_ConcreteWorn_8690_Normal.png',
        rough=r'Poliigon_ConcreteWorn_8690\2K\Poliigon_ConcreteWorn_8690_Roughness.jpg',
        ao=r'Poliigon_ConcreteWorn_8690\2K\Poliigon_ConcreteWorn_8690_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'grass',
        r'Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_BaseColor.jpg',
        r'Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_Normal.png',
        rough=r'Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_Roughness.jpg',
        ao=r'Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'stone',
        r'StoneBricksSplitface001\StoneBricksSplitface001_COL_2K.jpg',
        r'StoneBricksSplitface001\StoneBricksSplitface001_NRM_2K.jpg',
        gloss=r'StoneBricksSplitface001\StoneBricksSplitface001_GLOSS_2K.jpg',
        ao=r'StoneBricksSplitface001\StoneBricksSplitface001_AO_2K.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'sand',
        r'GroundSand005\GroundSand005_COL_2K.jpg',
        r'GroundSand005\GroundSand005_NRM_2K.jpg',
        gloss=r'GroundSand005\GroundSand005_GLOSS_2K.jpg',
        ao=r'GroundSand005\GroundSand005_AO_2K.jpg',
        size=512,
    )
    # 10 packs Poliigon 2K supplémentaires -> 512px WebP ultra-légers pour tous les éléments 3D
    grand_total += convert_pbr_set(
        'stucco',
        r'Poliigon_PlasterPainted_7664\2K\Poliigon_PlasterPainted_7664_BaseColor.jpg',
        r'Poliigon_PlasterPainted_7664\2K\Poliigon_PlasterPainted_7664_Normal.png',
        rough=r'Poliigon_PlasterPainted_7664\2K\Poliigon_PlasterPainted_7664_Roughness.jpg',
        ao=r'Poliigon_PlasterPainted_7664\2K\Poliigon_PlasterPainted_7664_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'rammed_earth',
        r'RammedEarth006\RammedEarth006_COL_2K_METALNESS.png',
        r'RammedEarth006\RammedEarth006_NRM_2K_METALNESS.png',
        rough=r'RammedEarth006\RammedEarth006_ROUGHNESS_2K_METALNESS.png',
        ao=r'RammedEarth006\RammedEarth006_AO_2K_METALNESS.png',
        size=512,
    )
    grand_total += convert_pbr_set(
        'brick',
        r'Poliigon_BrickReclaimedRunning_7787\2K\Poliigon_BrickReclaimedRunning_7787_BaseColor.jpg',
        r'Poliigon_BrickReclaimedRunning_7787\2K\Poliigon_BrickReclaimedRunning_7787_Normal.png',
        rough=r'Poliigon_BrickReclaimedRunning_7787\2K\Poliigon_BrickReclaimedRunning_7787_Roughness.jpg',
        ao=r'Poliigon_BrickReclaimedRunning_7787\2K\Poliigon_BrickReclaimedRunning_7787_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'wood_shingle',
        r'Poliigon_WoodRoofShingle_7834\2K\Poliigon_WoodRoofShingle_7834_BaseColor.jpg',
        r'Poliigon_WoodRoofShingle_7834\2K\Poliigon_WoodRoofShingle_7834_Normal.png',
        rough=r'Poliigon_WoodRoofShingle_7834\2K\Poliigon_WoodRoofShingle_7834_Roughness.jpg',
        ao=r'Poliigon_WoodRoofShingle_7834\2K\Poliigon_WoodRoofShingle_7834_AmbientOcclusion.jpg',
        size=512,
        # Base bois clair/neutre pour que les bardages et terrasses bois restent chaleureux
        neutralize={'target_mean': 210.0, 'contrast': 0.58, 'warm': (1.0, 0.94, 0.86)},
    )
    grand_total += convert_pbr_set(
        'concrete_wall',
        r'Poliigon_ConcreteWallCladding_7856\2K\Poliigon_ConcreteWallCladding_7856_BaseColor.jpg',
        r'Poliigon_ConcreteWallCladding_7856\2K\Poliigon_ConcreteWallCladding_7856_Normal.png',
        rough=r'Poliigon_ConcreteWallCladding_7856\2K\Poliigon_ConcreteWallCladding_7856_Roughness.jpg',
        ao=r'Poliigon_ConcreteWallCladding_7856\2K\Poliigon_ConcreteWallCladding_7856_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'concrete_floor',
        r'Poliigon_ConcreteFloorPoured_7656\2K\Poliigon_ConcreteFloorPoured_7656_BaseColor.jpg',
        r'Poliigon_ConcreteFloorPoured_7656\2K\Poliigon_ConcreteFloorPoured_7656_Normal.png',
        rough=r'Poliigon_ConcreteFloorPoured_7656\2K\Poliigon_ConcreteFloorPoured_7656_Roughness.jpg',
        ao=r'Poliigon_ConcreteFloorPoured_7656\2K\Poliigon_ConcreteFloorPoured_7656_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'slate',
        r'Poliigon_SlateFloorTile_7657\2K\Poliigon_SlateFloorTile_7657_BaseColor.jpg',
        r'Poliigon_SlateFloorTile_7657\2K\Poliigon_SlateFloorTile_7657_Normal.png',
        rough=r'Poliigon_SlateFloorTile_7657\2K\Poliigon_SlateFloorTile_7657_Roughness.jpg',
        ao=r'Poliigon_SlateFloorTile_7657\2K\Poliigon_SlateFloorTile_7657_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'pool_tile',
        r'TilesSquarePoolMixed001\TilesSquarePoolMixed001_COL_2K.jpg',
        r'TilesSquarePoolMixed001\TilesSquarePoolMixed001_NRM_2K.jpg',
        gloss=r'TilesSquarePoolMixed001\TilesSquarePoolMixed001_GLOSS_2K.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'zinc',
        r'Poliigon_MetalGalvanizedZinc_7184\2K\Poliigon_MetalGalvanizedZinc_7184_BaseColor.jpg',
        r'Poliigon_MetalGalvanizedZinc_7184\2K\Poliigon_MetalGalvanizedZinc_7184_Normal.png',
        rough=r'Poliigon_MetalGalvanizedZinc_7184\2K\Poliigon_MetalGalvanizedZinc_7184_Roughness.jpg',
        ao=r'Poliigon_MetalGalvanizedZinc_7184\2K\Poliigon_MetalGalvanizedZinc_7184_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'metal_painted',
        r'Poliigon_MetalPaintedMatte_7037\2K\Poliigon_MetalPaintedMatte_7037_BaseColor.jpg',
        r'Poliigon_MetalPaintedMatte_7037\2K\Poliigon_MetalPaintedMatte_7037_Normal.png',
        rough=r'Poliigon_MetalPaintedMatte_7037\2K\Poliigon_MetalPaintedMatte_7037_Roughness.jpg',
        ao=r'Poliigon_MetalPaintedMatte_7037\2K\Poliigon_MetalPaintedMatte_7037_AmbientOcclusion.jpg',
        size=512,
        # Base peinture neutre lumineuse pour conserver la vraie couleur des volets bleu/bordeaux/vert
        neutralize={'target_mean': 242.0, 'contrast': 0.25, 'warm': (1.0, 1.0, 1.0)},
    )
    grand_total += convert_pbr_set(
        'gravel',
        r'GroundDirtRocky020\GroundDirtRocky020_COL_2K.jpg',
        r'GroundDirtRocky020\GroundDirtRocky020_NRM_2K.jpg',
        gloss=r'GroundDirtRocky020\GroundDirtRocky020_GLOSS_2K.jpg',
        ao=r'GroundDirtRocky020\GroundDirtRocky020_AO_2K.jpg',
        size=512,
        # Neutralisé en gravier calcaire landais clair pour les allées & parkings gravillonnés
        neutralize={'target_mean': 205.0, 'contrast': 0.65, 'warm': (1.0, 0.97, 0.92)},
    )
    # 8 packs Poliigon complémentaires issus de l'audit exhaustif (512px WebP ultra-légers)
    grand_total += convert_pbr_set(
        'brick_light',
        r'BricksDragfacedRunning008\BricksDragfacedRunning008_COL_2K.png',
        r'BricksDragfacedRunning008\BricksDragfacedRunning008_NRM_2K.png',
        gloss=r'BricksDragfacedRunning008\BricksDragfacedRunning008_GLOSS_2K.png',
        ao=r'BricksDragfacedRunning008\BricksDragfacedRunning008_AO_2K.png',
        size=512,
    )
    grand_total += convert_pbr_set(
        'dirt_weeds',
        r'GroundDirtWeedsPatchy004\GroundDirtWeedsPatchy004_COL_2K.jpg',
        r'GroundDirtWeedsPatchy004\GroundDirtWeedsPatchy004_NRM_2K.jpg',
        gloss=r'GroundDirtWeedsPatchy004\GroundDirtWeedsPatchy004_GLOSS_2K.jpg',
        ao=r'GroundDirtWeedsPatchy004\GroundDirtWeedsPatchy004_AO_2K.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'rattan',
        r'Poliigon_RattanWeave_6945\2K\Poliigon_RattanWeave_6945_BaseColor.jpg',
        r'Poliigon_RattanWeave_6945\2K\Poliigon_RattanWeave_6945_Normal.png',
        rough=r'Poliigon_RattanWeave_6945\2K\Poliigon_RattanWeave_6945_Roughness.jpg',
        ao=r'Poliigon_RattanWeave_6945\2K\Poliigon_RattanWeave_6945_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'gold',
        r'Poliigon_MetalGoldPaint_7253\2K\Poliigon_MetalGoldPaint_7253_BaseColor.jpg',
        r'Poliigon_MetalGoldPaint_7253\2K\Poliigon_MetalGoldPaint_7253_Normal.png',
        rough=r'Poliigon_MetalGoldPaint_7253\2K\Poliigon_MetalGoldPaint_7253_Roughness.jpg',
        ao=r'Poliigon_MetalGoldPaint_7253\2K\Poliigon_MetalGoldPaint_7253_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'rust',
        r'Poliigon_MetalRust_7642\2K\Poliigon_MetalRust_7642_BaseColor.jpg',
        r'Poliigon_MetalRust_7642\2K\Poliigon_MetalRust_7642_Normal.png',
        rough=r'Poliigon_MetalRust_7642\2K\Poliigon_MetalRust_7642_Roughness.jpg',
        ao=r'Poliigon_MetalRust_7642\2K\Poliigon_MetalRust_7642_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'steel_galva',
        r'MetalGalvanizedSteelWorn001\MetalGalvanizedSteelWorn001_COL_2K_METALNESS.jpg',
        r'MetalGalvanizedSteelWorn001\MetalGalvanizedSteelWorn001_NRM_2K_METALNESS.jpg',
        rough=r'MetalGalvanizedSteelWorn001\MetalGalvanizedSteelWorn001_ROUGHNESS_2K_METALNESS.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'plastic_light',
        r'Poliigon_PlasticMoldWorn_7486\2K\Poliigon_PlasticMoldWorn_7486_BaseColor.jpg',
        r'Poliigon_PlasticMoldWorn_7486\2K\Poliigon_PlasticMoldWorn_7486_Normal.png',
        rough=r'Poliigon_PlasticMoldWorn_7486\2K\Poliigon_PlasticMoldWorn_7486_Roughness.jpg',
        ao=r'Poliigon_PlasticMoldWorn_7486\2K\Poliigon_PlasticMoldWorn_7486_AmbientOcclusion.jpg',
        size=512,
    )
    grand_total += convert_pbr_set(
        'zellige',
        r'TilesZelligeSquaresWeathered001\TilesZelligeSquaresWeathered001_COL_VAR1_2K.jpg',
        r'TilesZelligeSquaresWeathered001\TilesZelligeSquaresWeathered001_NRM_2K.png',
        gloss=r'TilesZelligeSquaresWeathered001\TilesZelligeSquaresWeathered001_GLOSS_2K.jpg',
        ao=r'TilesZelligeSquaresWeathered001\TilesZelligeSquaresWeathered001_AO_2K.jpg',
        size=512,
    )
    print(f'TOTAL: {grand_total/1024.0:.2f} MB ({grand_total:.0f} KB)')

if __name__ == '__main__':
    main()
