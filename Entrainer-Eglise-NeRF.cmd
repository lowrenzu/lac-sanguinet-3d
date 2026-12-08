@echo off
setlocal
set "ENGINE=C:\IA\3D\YCHOUX_Digital_Twin\work\instant-ngp-nvidia\Instant-NGP-for-RTX-3000-and-4000"
set "DATA=%~dp0nerf_eglise"
set "SCENE=%DATA%\transforms.json"
set "CFG=%DATA%\ngp_eglise_ultra.json"

if not exist "%ENGINE%\instant-ngp.exe" (
    echo Instant-NGP introuvable : "%ENGINE%\instant-ngp.exe"
    pause
    exit /b 1
)

pushd "%ENGINE%"
start "" "%ENGINE%\instant-ngp.exe" --scene "%SCENE%" --config "%CFG%" --width 1600 --height 960
popd
