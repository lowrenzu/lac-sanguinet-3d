"""Mini client MCP (HTTP « streamable ») pour le serveur MCP intégré d'Unreal 5.8.
Usage :
  python tools/umcp.py tools                       -> outils exposés par le serveur
  python tools/umcp.py raw <outil> '<json args>'   -> appel d'un outil de premier niveau
  python tools/umcp.py call <toolset> <outil> '<json args>'  -> via call_tool
"""
import json, sys, urllib.request

URL = 'http://127.0.0.1:8000/mcp'
_sid = None
_id = 0


def _post(payload, notify=False):
    global _sid
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(URL, data=data, method='POST')
    req.add_header('Content-Type', 'application/json')
    req.add_header('Accept', 'application/json, text/event-stream')
    if _sid:
        req.add_header('Mcp-Session-Id', _sid)
    with urllib.request.urlopen(req, timeout=600) as r:
        sid = r.headers.get('Mcp-Session-Id')
        if sid:
            _sid = sid
        body = r.read().decode('utf-8', 'replace')
        ctype = r.headers.get('Content-Type', '')
    if notify or not body.strip():
        return None
    if 'text/event-stream' in ctype:
        msgs = [json.loads(l[5:].strip()) for l in body.splitlines() if l.startswith('data:') and l[5:].strip()]
        for m in msgs:
            if 'id' in m:
                return m
        return msgs[-1] if msgs else None
    return json.loads(body)


def rpc(method, params=None, _retry=2):
    global _id, _sid
    _id += 1
    msg = {'jsonrpc': '2.0', 'id': _id, 'method': method}
    if params is not None:
        msg['params'] = params
    try:
        res = _post(msg)
    except (ConnectionResetError, ConnectionAbortedError) as e:
        # le serveur d'Unreal coupe parfois la connexion : nouvelle session puis nouvel essai
        if _retry <= 0 or method == 'initialize':
            raise
        import time; time.sleep(1.0)
        _sid = None
        connect()
        return rpc(method, params, _retry - 1)
    if res and 'error' in res:
        raise RuntimeError(json.dumps(res['error'], ensure_ascii=False))
    return res['result'] if res else None


def connect():
    rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {},
                       'clientInfo': {'name': 'lac-sanguinet', 'version': '1.0'}})
    _post({'jsonrpc': '2.0', 'method': 'notifications/initialized'}, notify=True)


def tool(name, args=None):
    r = rpc('tools/call', {'name': name, 'arguments': args or {}})
    out = []
    for c in r.get('content', []):
        out.append(c.get('text', json.dumps(c)))
    if r.get('structuredContent') is not None and not out:
        out.append(json.dumps(r['structuredContent'], ensure_ascii=False))
    return ('ERREUR: ' if r.get('isError') else '') + '\n'.join(out)


def call(toolset, name, args=None):
    return tool('call_tool', {'toolset_name': toolset, 'tool_name': name, 'arguments': args or {}})


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    connect()
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'tools'
    if cmd == 'tools':
        for t in rpc('tools/list').get('tools', []):
            print(t['name'], '-', (t.get('description') or '')[:100].replace('\n', ' '))
    elif cmd == 'raw':
        print(tool(sys.argv[2], json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}))
    elif cmd == 'call':
        print(call(sys.argv[2], sys.argv[3], json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}))
