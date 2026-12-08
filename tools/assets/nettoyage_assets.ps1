# Nettoyage des assets du lac (préparé par Claude le 29/11/2026) — à lancer soi-même :
#   clic droit > Exécuter avec PowerShell   (ou : powershell -ExecutionPolicy Bypass -File nettoyage_assets.ps1)
$P = 'C:\IA\3D\LAC_Sanguinet\public'
$S = 'C:\IA\3D\LAC_Sanguinet\tools\sources_assets'
New-Item -ItemType Directory -Force "$S\sherlock", "$S\voirie_sanguinet" | Out-Null

# 1. Sources de travail : déplacées hors de public (conservées, mais plus copiées dans le build)
Move-Item -Force "$P\models\sherlock\le_sherlock.blend", "$P\models\sherlock\*_albedo.png",
  "$P\models\sherlock\sherlock_facade.png", "$P\models\sherlock\sherlock_perspective.png" "$S\sherlock\"
Move-Item -Force "$P\models\voirie_sanguinet\voirie_sanguinet.blend",
  "$P\models\voirie_sanguinet\kit_voirie_sanguinet.zip", "$P\models\voirie_sanguinet\kit_voirie_sanguinet_v2.zip" "$S\voirie_sanguinet\"

# 2. Suppressions définitives : temporaires, sauvegardes Blender, logs, ancien pack voitures (la V2 utilise cars_v2/)
Get-ChildItem "$P\data", "$P\models", "$P\textures" -Recurse -Force -File -Filter '.*.tmp' | Remove-Item -Force
Remove-Item -Force -ErrorAction SilentlyContinue "$P\models\sherlock\le_sherlock.blend@",
  "$P\models\voirie_sanguinet\voirie_sanguinet.blend@", "$P\models\sherlock\build.log",
  "$P\models\voirie_sanguinet\build.log", "$P\models\sanguinet_cars_lod1.glb",
  'C:\IA\3D\LAC_Sanguinet_V2\public_v2\models\sanguinet_cars_lod1.glb',
  'C:\IA\3D\LAC_Sanguinet_V2\src\sedfdsrHq', 'C:\IA\3D\LAC_Sanguinet_V2\tools\assets\dashboard.js'

# 3. Build de vérification du portail (29/11), 72 Mo
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue 'C:\IA\3D\LAC_Sanguinet_V2\tools\_build_check'

Set-Location 'C:\IA\3D\LAC_Sanguinet_V2'; node tools/assets/scan.mjs
Read-Host 'Terminé — Entrée pour fermer'
