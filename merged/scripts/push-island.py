#!/usr/bin/env python3
"""Push quota/message/progress to Lume Merged island local API (127.0.0.1:17321).

Examples (run on the Windows PC, or anywhere that can reach its localhost):
  python push-island.py quota 21 "12-22 20:08"
  python push-island.py message "Miku" "任务完成了"
  python push-island.py progress "下载复习资料" 68
  python push-island.py health
"""
import json, sys, urllib.request

BASE = "http://127.0.0.1:17321"

def call(method, path, body=None):
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json", "x-lume-island": "1"})
    with urllib.request.urlopen(req, timeout=5) as r:
        print(r.read().decode())

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "health"
    if cmd == "health":
        call("GET", "/health")
    elif cmd == "quota":
        call("POST", "/quota", {"remainingPercent": float(sys.argv[2]),
                                "resetDate": sys.argv[3] if len(sys.argv) > 3 else ""})
    elif cmd == "message":
        call("POST", "/message", {"title": sys.argv[2],
                                  "text": sys.argv[3] if len(sys.argv) > 3 else ""})
    elif cmd == "progress":
        pct = float(sys.argv[3])
        call("POST", "/progress", {"title": sys.argv[2], "percent": pct, "done": pct >= 100})
    else:
        sys.exit(__doc__)
