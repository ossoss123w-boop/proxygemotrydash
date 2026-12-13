systemctl --user stop gd-proxy 2>/dev/null || true
fuser -k 8765/tcp 2>/dev/null || true

cat << 'EOF' > ~/gd_proxy.py
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import subprocess

class ReusableHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True

class GDProxy(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _forward(self):
        qs = parse_qs(urlparse(self.path).query)
        target = qs.get("url", [None])[0]
        if not target:
            self.send_response(400)
            self._cors()
            self.end_headers()
            self.wfile.write(b"Missing url")
            return

        parsed = urlparse(target)
        inner_qs = parse_qs(parsed.query)
        if "url" in inner_qs:
            target = inner_qs["url"][0]

        if target.startswith("http://"):
            target = "https://" + target[7:]

        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length > 0 else b""

        cmd = [
            "curl", "-s", "-L", "--post301", "--post302",
            "--max-time", "8",
            "-H", "User-Agent:",
            "-H", "Accept: */*",
            "-w", "\n__HTTP_CODE__:%{http_code}",
            target
        ]
        if self.command == "POST":
            cmd.extend(["-X", "POST", "-H", "Content-Type: application/x-www-form-urlencoded", "--data-binary", "@-"])

        res = subprocess.run(cmd, input=body, capture_output=True)
        out = res.stdout
        marker = b"\n__HTTP_CODE__:"
        idx = out.rfind(marker)
        if idx != -1:
            payload = out[:idx]
            try:
                code = int(out[idx + len(marker):].strip())
            except ValueError:
                code = 502
        else:
            payload = out
            code = 502

        print(f"[{code}] {target} -> {payload[:60]!r}", flush=True)
        self.send_response(code if code > 0 else 502)
        self._cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        self._forward()

    def do_POST(self):
        self._forward()

    def log_message(self, format, *args):
        pass

if __name__ == "__main__":
    print("Proxy GD activo en http://localhost:8765", flush=True)
    ReusableHTTPServer(("0.0.0.0", 8765), GDProxy).serve_forever()
EOF

systemctl --user is-enabled gd-proxy >/dev/null 2>&1 && systemctl --user restart gd-proxy || (nohup python3 ~/gd_proxy.py > ~/gd_proxy.log 2>&1 &)
sleep 1
curl -s -X POST "http://localhost:8765/?url=https%3A%2F%2Fwww.boomlings.com%2Fdatabase%2FgetGJLevels21.php" -d "secret=Wmfd2893gb7&type=4&page=0" | head -c 100; echo ""
