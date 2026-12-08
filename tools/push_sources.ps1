# Pousse le code source complet de LAC_Sanguinet_V2 sur https://github.com/lowrenzu/lac-sanguinet-3d
# Utilise un dossier temporaire hors de C:\IA pour éviter les verrous git.
$ErrorActionPreference = 'Stop'
$src = Resolve-Path (Join-Path $PSScriptRoot '..')
$work = Join-Path $env:TEMP 'lac_sanguinet_sources'

if (-not ((Test-Path "$work\.git\HEAD") -and (Test-Path "$work\.git\config"))) {
  if (Test-Path $work) { Remove-Item -Recurse -Force $work }
  git -c http.sslBackend=openssl clone https://github.com/lowrenzu/lac-sanguinet-3d.git $work
  if ($LASTEXITCODE -ne 0) { throw "git clone a échoué (code $LASTEXITCODE)" }
}

Set-Location $work
git -c http.sslBackend=openssl pull --quiet
if ($LASTEXITCODE -ne 0) { throw "git pull a échoué (code $LASTEXITCODE)" }

$xd = @(
  '.git', 'node_modules', '.venv', '.netlify', '.vercel', '.vite_cache', '.claude',
  'dist', 'dist_prod', 'dist_single', 'site_release', 'site_release_*', 'dist_release_*',
  'backups', 'backups_optim_*', '_quarantaine_*', 'rendus', 'blender', 'nerf_eglise',
  'optim_veg', '_build_check', '_pages', '_sauvegardes', 'audit_pages_out', '__pycache__',
  'ortho_tiles', 'unreal', 'unreal_export', 'unreal_mcp_build', 'Photosdulac', 'captures', 'Claude outputs'
)
$xf = @(
  '.env', '.env.local', '.env.production', '.env.development',
  'dev_err.log', 'dev_out.log', '*.tmp', '*.zip', '*.pyc', 'sed*',
  'LAC_Sanguinet_autonome.html', 'Thumbs.db', '.DS_Store'
)

robocopy $src $work /MIR /XD @xd /XF @xf /NFL /NDL /NJH /NJS | Out-Null
# robocopy codes 0..7 = succès
if ($LASTEXITCODE -gt 7) { throw "robocopy a échoué (code $LASTEXITCODE)" }

# Sécurité : s'assurer qu'aucun fichier .env (autre que .env.example) n'est présent
if (Test-Path (Join-Path $work '.env')) { Remove-Item -Force (Join-Path $work '.env') }

git add -A
$changes = git status --porcelain
if ($changes) {
  git -c user.name=lowrenzu -c user.email=lowrenzu@users.noreply.github.com commit -q -m ("Sources V2 " + (Get-Date -Format 'yyyy-MM-dd HH:mm'))
  if ($LASTEXITCODE -ne 0) { throw "git commit a échoué (code $LASTEXITCODE)" }
  git -c http.sslBackend=openssl push --quiet
  if ($LASTEXITCODE -ne 0) { throw "git push a échoué (code $LASTEXITCODE)" }
  Write-Host 'Sources V2 poussées sur : https://github.com/lowrenzu/lac-sanguinet-3d'
} else {
  Write-Host 'Aucun changement dans les sources : https://github.com/lowrenzu/lac-sanguinet-3d est déjà à jour.'
}
