@echo off
setlocal
set "ENGINE=C:\IA\3D\YCHOUX_Digital_Twin\work\instant-ngp-nvidia\Instant-NGP-for-RTX-3000-and-4000"
set "DATA=%~dp0nerf_eglise"
set "MODEL_NAMED=%DATA%\Eglise-Saint-Sauveur-NeRF-Ultra.ingp"
set "MODEL_DEFAULT=%DATA%\transforms_base.ingp"
set "SCENE=%DATA%\transforms.json"
set "CFG=%DATA%\ngp_eglise_ultra.json"

if not exist "%ENGINE%\instant-ngp.exe" (
    echo Instant-NGP introuvable : "%ENGINE%\instant-ngp.exe"
    pause
    exit /b 1
)

pushd "%ENGINE%"

if exist "%MODEL_NAMED%" goto open_named
if exist "%MODEL_DEFAULT%" goto open_default
goto train_first

:open_named
echo Ouverture du snapshot NeRF Ultra : "%MODEL_NAMED%"
start "" "%ENGINE%\instant-ngp.exe" --snapshot "%MODEL_NAMED%" --no-train --width 1600 --height 960
goto done

:open_default
echo Ouverture du snapshot NeRF Ultra : "%MODEL_DEFAULT%"
start "" "%ENGINE%\instant-ngp.exe" --snapshot "%MODEL_DEFAULT%" --no-train --width 1600 --height 960
goto done

:train_first
echo Premier lancement Ultra HD : 144 vues 1440x1080 PBR + HashGrid 16 niveaux T=2^21.
echo Laissez converger ~2 a 3 min sur la RTX 3080 Ti - 4000 a 8000 steps.
echo Ensuite : touche T pour arreter, decochez Dynamic resolution, mettez DLSS Sharpening a 0.7, puis Snapshot / Save.
start "" "%ENGINE%\instant-ngp.exe" --scene "%SCENE%" --config "%CFG%" --width 1600 --height 960
goto done

:done
popd
