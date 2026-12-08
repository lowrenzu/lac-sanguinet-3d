param(
    [int]$TrainSeconds = 110
)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class NgpAuto {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
    [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);

    public const uint WM_MOUSEMOVE   = 0x0200;
    public const uint WM_LBUTTONDOWN = 0x0201;
    public const uint WM_LBUTTONUP   = 0x0202;
    public const uint WM_KEYDOWN     = 0x0100;
    public const uint WM_KEYUP       = 0x0101;

    public static IntPtr MakeLParam(int x, int y) {
        return (IntPtr)((y << 16) | (x & 0xFFFF));
    }

    public static void ClickClient(IntPtr hwnd, int x, int y) {
        IntPtr lp = MakeLParam(x, y);
        PostMessage(hwnd, WM_MOUSEMOVE, IntPtr.Zero, lp);
        System.Threading.Thread.Sleep(150);
        PostMessage(hwnd, WM_LBUTTONDOWN, (IntPtr)1, lp);
        System.Threading.Thread.Sleep(150);
        PostMessage(hwnd, WM_LBUTTONUP, IntPtr.Zero, lp);
        System.Threading.Thread.Sleep(200);
    }

    public static List<IntPtr> FindForPid(uint targetPid) {
        var list = new List<IntPtr>();
        EnumWindows((h, l) => {
            uint pid; GetWindowThreadProcessId(h, out pid);
            if (pid == targetPid && IsWindowVisible(h)) list.Add(h);
            return true;
        }, IntPtr.Zero);
        return list;
    }
}
"@

[NgpAuto]::SetProcessDPIAware() | Out-Null

$eng      = "C:\IA\3D\YCHOUX_Digital_Twin\work\instant-ngp-nvidia\Instant-NGP-for-RTX-3000-and-4000"
$outDir   = "C:\IA\3D\LAC_Sanguinet_V2\nerf_eglise"
$scene    = Join-Path $outDir "transforms.json"
$cfg      = Join-Path $outDir "ngp_eglise_config.json"
$logOut   = Join-Path $outDir "ngp_final_stdout.log"
$logErr   = Join-Path $outDir "ngp_final_stderr.log"
$rawIngp  = Join-Path $outDir "transforms_ngp_eglise_config.ingp"
$finalIngp = Join-Path $outDir "Eglise-Saint-Sauveur-NeRF.ingp"

if (Test-Path $rawIngp) { Remove-Item $rawIngp -Force }

$p = Start-Process -FilePath "$eng\instant-ngp.exe" `
    -ArgumentList @("--scene", $scene, "--config", $cfg, "--width", "1400", "--height", "860") `
    -WorkingDirectory $eng `
    -RedirectStandardOutput $logOut `
    -RedirectStandardError $logErr `
    -PassThru

Write-Output "STARTED PID=$($p.Id)"

# 1. Attendre la fin de la compilation JIT CUDA
$jitDone = $false
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 1
    if ($p.HasExited) { Write-Error "instant-ngp s'est arrêté pendant le JIT"; exit 1 }
    $txt = Get-Content $logOut -Raw -ErrorAction SilentlyContinue
    if ($txt -and $txt.Contains("render_nerf")) {
        $jitDone = $true
        Write-Output "JIT_DONE_AT=${i}s"
        break
    }
}
if (-not $jitDone) { Write-Warning "JIT timeout (poursuite quand même)" }

# 2. Laisser entraîner sur RTX 3080 Ti
Write-Output "TRAINING FOR ${TrainSeconds}s..."
Start-Sleep -Seconds $TrainSeconds

# 3. Trouver la fenêtre OpenGL
$glHwnd = [IntPtr]::Zero
foreach ($h in [NgpAuto]::FindForPid([uint32]$p.Id)) {
    $sb = New-Object System.Text.StringBuilder 256
    [NgpAuto]::GetWindowText($h, $sb, 256) | Out-Null
    $r = New-Object NgpAuto+RECT
    [NgpAuto]::GetWindowRect($h, [ref]$r) | Out-Null
    $w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
    if ($w -gt 1000 -and $hh -gt 600) {
        $glHwnd = $h
        Write-Output "GL_HWND=$h TITLE='$($sb.ToString())' WIN=${w}x${hh}"
        break
    }
}
if ($glHwnd -eq [IntPtr]::Zero) {
    Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    Write-Error "Fenêtre OpenGL introuvable"
    exit 1
}

# Calculer l'offset client exact
$wr = New-Object NgpAuto+RECT
[NgpAuto]::GetWindowRect($glHwnd, [ref]$wr) | Out-Null
$pt = New-Object NgpAuto+POINT
$pt.X = 0; $pt.Y = 0
[NgpAuto]::ClientToScreen($glHwnd, [ref]$pt) | Out-Null
$dx = $pt.X - $wr.Left
$dy = $pt.Y - $wr.Top
Write-Output "CLIENT_OFFSET dx=$dx dy=$dy"

# 4. Capturer l'état final entraîné
$w = $wr.Right - $wr.Left; $hh = $wr.Bottom - $wr.Top
$bmp = New-Object System.Drawing.Bitmap($w, $hh)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
[NgpAuto]::PrintWindow($glHwnd, $hdc, 2) | Out-Null
$g.ReleaseHdc($hdc)
$shotPath = Join-Path $outDir "ngp_final_render.png"
$bmp.Save($shotPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "CAPTURED=$shotPath"

# 5. Cliquer sur 'Save' dans Snapshot (position fenêtre 156, 840 -> client 156-dx, 840-dy)
$saveX = 156 - $dx
$saveY = 840 - $dy
Write-Output "CLICKING SAVE AT CLIENT ($saveX, $saveY)"
[NgpAuto]::SetForegroundWindow($glHwnd) | Out-Null
Start-Sleep -Milliseconds 200
# Arrêter l'entraînement proprement avec 'T' pour stabiliser avant sauvegarde
[NgpAuto]::PostMessage($glHwnd, [NgpAuto]::WM_KEYDOWN, [IntPtr]0x54, [IntPtr]::Zero) | Out-Null
Start-Sleep -Milliseconds 100
[NgpAuto]::PostMessage($glHwnd, [NgpAuto]::WM_KEYUP, [IntPtr]0x54, [IntPtr]::Zero) | Out-Null
Start-Sleep -Milliseconds 500

# Cliquer Save (2 tentatives espacées si le premier clic ne fait qu'activer le focus)
[NgpAuto]::ClickClient($glHwnd, $saveX, $saveY)
Start-Sleep -Seconds 2
if (-not (Test-Path $rawIngp)) {
    [NgpAuto]::ClickClient($glHwnd, $saveX, $saveY)
}

# Attendre l'écriture complète du snapshot
$saved = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    $txt = Get-Content $logOut -Raw -ErrorAction SilentlyContinue
    if ($txt -and $txt.Contains("Saved snapshot")) {
        $saved = $true
        Write-Output "SNAPSHOT_SAVED_IN_LOG"
        break
    }
    $found = Get-ChildItem $outDir -Filter "*.ingp" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found -and $found.Length -gt 1000000) {
        Start-Sleep -Seconds 2
        $saved = $true
        Write-Output "SNAPSHOT_FILE_FOUND=$($found.FullName) SIZE=$($found.Length)"
        break
    }
}

# 6. Fermer Instant-NGP proprement
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# 7. Renommer / copier en Eglise-Saint-Sauveur-NeRF.ingp
$ingpFile = Get-ChildItem $outDir -Filter "*.ingp" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($ingpFile) {
    if ($ingpFile.FullName -ne $finalIngp) {
        Copy-Item -Path $ingpFile.FullName -Destination $finalIngp -Force
    }
    $fi = Get-Item $finalIngp
    Write-Output "FINAL_INGP=$($fi.FullName) SIZE_MB=$([math]::Round($fi.Length / 1MB, 2))"
} else {
    Write-Error "Aucun fichier .ingp généré !"
    Get-Content $logOut -ErrorAction SilentlyContinue | Select-Object -Last 20
    exit 1
}
Get-Content $logOut -ErrorAction SilentlyContinue | Select-Object -Last 10
