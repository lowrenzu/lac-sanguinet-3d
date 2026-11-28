"""Place la caméra du hublot d'Unreal (vue d'ensemble de l'app web) et enregistre une capture.
Usage : python tools/ue_capture.py [sortie.png]"""
import base64, json, math, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
EA = 'EditorToolset.EditorAppToolset'
# vue HOME de src/main.js (mètres, repère three.js) -> Unreal (cm, X est, Y sud, Z haut)
pos3, tgt3 = (7600, 3900, 1700), (-300, 0, -1500)
ue = lambda p: (p[0] * 100.0, p[2] * 100.0, p[1] * 100.0)
P, T = ue(pos3), ue(tgt3)
dx, dy, dz = T[0] - P[0], T[1] - P[1], T[2] - P[2]
yaw = math.degrees(math.atan2(dy, dx)); pitch = math.degrees(math.atan2(dz, math.hypot(dx, dy)))
xf = {'location': {'x': P[0], 'y': P[1], 'z': P[2]}, 'rotation': {'pitch': pitch, 'yaw': yaw, 'roll': 0.0}}
print('SetCameraTransform', umcp.call(EA, 'SetCameraTransform', {'transform': xf})[:200])
r = umcp.rpc('tools/call', {'name': 'call_tool', 'arguments': {'toolset_name': EA, 'tool_name': 'CaptureViewport', 'arguments': {'captureTransform': xf, 'annotations': [], 'bShowUI': False}}})
out = sys.argv[1] if len(sys.argv) > 1 else 'unreal_export/capture_unreal.png'
saved = False
for c in r.get('content', []):
    if c.get('type') == 'image':
        open(out, 'wb').write(base64.b64decode(c['data'])); saved = True
    elif c.get('type') == 'text':
        try:
            img = json.loads(c['text'])['returnValue']['image']
            open(out, 'wb').write(base64.b64decode(img['data'])); saved = True
        except Exception:
            print(c['text'][:300])
print('capture', out if saved else 'non reçue')
