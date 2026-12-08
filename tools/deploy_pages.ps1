# Mise en ligne de la V2 sur GitHub Pages : https://lowrenzu.github.io/
# Copie site_release dans un dossier de travail hors de C:\IA (git ne peut pas y gérer ses verrous),
# puis pousse sur le dépôt lowrenzu/lowrenzu.github.io (branche main). Lancé par « npm run deploy ».
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot '..\site_release'
$work = Join-Path $env:TEMP 'lac_sanguinet_pages'
if (-not ((Test-Path "$work\.git\HEAD") -and (Test-Path "$work\.git\config"))) {
  if (Test-Path $work) { Remove-Item -Recurse -Force $work }
  git -c http.sslBackend=openssl clone https://github.com/lowrenzu/lowrenzu.github.io.git $work
  if ($LASTEXITCODE -ne 0) { throw "git clone a échoué (code $LASTEXITCODE)" }
}
Set-Location $work
git -c http.sslBackend=openssl pull --quiet
if ($LASTEXITCODE -ne 0) { throw "git pull a échoué (code $LASTEXITCODE)" }
# miroir exact de site_release (les fichiers disparus sont retirés), en gardant .git
robocopy $src $work /MIR /XD .git /NFL /NDL /NJH /NJS | Out-Null
New-Item -ItemType File -Force (Join-Path $work '.nojekyll') | Out-Null
git add -A
$changes = git status --porcelain
if ($changes) {
  git -c user.name=lowrenzu -c user.email=lowrenzu@users.noreply.github.com commit -q -m ("Mise en ligne " + (Get-Date -Format 'yyyy-MM-dd HH:mm'))
  if ($LASTEXITCODE -ne 0) { throw "git commit a échoué (code $LASTEXITCODE)" }
  git -c http.sslBackend=openssl push --quiet
  if ($LASTEXITCODE -ne 0) { throw "git push a échoué (code $LASTEXITCODE)" }
  Write-Host 'En ligne : https://lowrenzu.github.io/ (1 à 2 minutes de publication)'
} else {
  Write-Host 'Aucun changement à publier : https://lowrenzu.github.io/ est déjà à jour.'
}
