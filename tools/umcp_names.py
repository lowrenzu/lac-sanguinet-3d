import json, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
for ts in sys.argv[1:]:
    raw = umcp.tool('describe_toolset', {'toolset_name': ts})
    try:
        d = json.loads(raw)
    except Exception:
        print(raw[:2000]); continue
    print('==', ts)
    for t in d.get('tools', []):
        props = list((t.get('inputSchema') or t.get('input_schema') or {}).get('properties', {}).keys())
        print(' ', t.get('name'), props, '-', (t.get('description') or '').split('\n')[0][:110])
