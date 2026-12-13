#!/usr/bin/env python3
"""Local dev server for thevoiceswontstop.dev, with Experimental multiplayer. No installs needed.

    python tools/devserver.py                 # http://<your-LAN-IP>:8080
    python tools/devserver.py --port 9000
    python tools/devserver.py --https         # self-signed HTTPS (needs the `openssl` command once)

What it does:
  * Serves the site folder and applies the same response headers as Cloudflare Pages (`_headers`),
    so the Content-Security-Policy matches production (HSTS is skipped so it can't break local http).
  * Runs the Experimental multiplayer room relay at /api/room, with exactly the same protocol as the
    Cloudflare Durable Object in production (worker/src/index.js), so local play, LAN play (other
    devices on your Wi-Fi) and the live site behave the same. Works without internet.
  * Sends no-cache headers so edits show up on refresh.

The relay only forwards game messages between the host and up to 3 guests in the same room.
Stop it with Ctrl+C.
"""
import argparse, base64, hashlib, json, os, re, socket, ssl, struct, subprocess, sys, threading, time
import http.server
from urllib.parse import parse_qs
from socketserver import ThreadingMixIn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RELAY_PATH = '/api/room'
MAX_GUESTS = 3
WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
MAX_MSG = 4 * 1024 * 1024
CODE_RE = re.compile(r'^[A-Z0-9]{5}$')
ID_RE = re.compile(r'^[A-Za-z0-9_-]{1,40}$')


# ---------------------------------------------------------------- _headers (Cloudflare Pages format)
def load_header_rules():
    rules, cur = [], None
    path = os.path.join(ROOT, '_headers')
    if not os.path.exists(path):
        return rules
    for line in open(path, encoding='utf-8'):
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        if not line[0].isspace():
            cur = (line.strip(), []); rules.append(cur)
        elif cur and ':' in line:
            k, v = line.strip().split(':', 1); cur[1].append((k.strip(), v.strip()))
    return rules


def header_matches(pattern, path):
    if pattern.endswith('*'):
        return path.startswith(pattern[:-1])
    return path == pattern


# ---------------------------------------------------------------- WebSocket (RFC 6455, text frames)
class WS:
    def __init__(self, sock, reader):
        self.sock, self.reader, self.lock, self.closed = sock, reader, threading.Lock(), False

    def _read(self, n):                                   # via the request's buffered reader: it may already hold frames
        buf = self.reader.read(n) if n else b''
        if len(buf) < n:
            raise ConnectionError('closed')
        return buf

    def recv(self):
        """Next text message (str), or None when the socket closes."""
        parts, total = [], 0
        while True:
            b1, b2 = self._read(2)
            fin, op, masked, n = b1 & 0x80, b1 & 0x0F, b2 & 0x80, b2 & 0x7F
            if n == 126:
                n = struct.unpack('!H', self._read(2))[0]
            elif n == 127:
                n = struct.unpack('!Q', self._read(8))[0]
            if n > MAX_MSG:
                raise ConnectionError('message too big')
            mask = self._read(4) if masked else b'\0\0\0\0'
            data = bytearray(self._read(n))
            for i in range(n):
                data[i] ^= mask[i & 3]
            if op == 8:                                   # close
                return None
            if op == 9:                                   # ping -> pong
                self._frame(0xA, bytes(data)); continue
            if op == 0xA:
                continue
            if op in (1, 2, 0):
                parts.append(bytes(data)); total += n
                if total > MAX_MSG:
                    raise ConnectionError('message too big')
                if fin:
                    return b''.join(parts).decode('utf-8', 'replace')

    def _frame(self, op, payload):
        n = len(payload)
        head = bytes([0x80 | op])
        if n < 126:
            head += bytes([n])
        elif n < 65536:
            head += bytes([126]) + struct.pack('!H', n)
        else:
            head += bytes([127]) + struct.pack('!Q', n)
        with self.lock:
            if self.closed:
                return
            try:
                self.sock.sendall(head + payload)
            except OSError:
                self.closed = True

    def send(self, obj):
        self._frame(1, json.dumps(obj, separators=(',', ':')).encode('utf-8'))

    def close(self):
        if not self.closed:
            self._frame(8, b'')
            self.closed = True
        try:
            self.sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass


# ---------------------------------------------------------------- relay rooms (same protocol as worker/src/index.js)
#   connect  /api/room?code=ABCDE&role=host          or  ...&role=guest&id=<guest id>
#   server -> host   {t:'hosting'} | {t:'taken'}, then {t:'join',id} {t:'d',from,d} {t:'leave',id}
#   server -> guest  {t:'joined'} | {t:'no-room'} | {t:'full'}, then {t:'d',d} {t:'closed'}
#   host -> server   {t:'d',to,d}  {t:'b',d,x}  {t:'kick',id}        guest -> server  {t:'d',d}
#   either           {t:'ping'} -> {t:'pong'}
rooms = {}            # code -> {'host': WS, 'guests': {id: WS}}
rooms_lock = threading.Lock()


def relay_session(ws, query, peer_addr):
    code = (query.get('code', [''])[0] or '').upper()
    role = query.get('role', [''])[0]
    my_id = query.get('id', [''])[0]
    if not CODE_RE.match(code) or role not in ('host', 'guest') or (role == 'guest' and not ID_RE.match(my_id)):
        ws.send({'t': 'error', 'reason': 'bad request'}); ws.close(); return
    with rooms_lock:
        rm = rooms.get(code)
        if role == 'host':
            refuse = 'taken' if rm else None
            if not refuse:
                rooms[code] = {'host': ws, 'guests': {}}
        else:
            refuse = 'no-room' if not rm else ('full' if len(rm['guests']) >= MAX_GUESTS or my_id in rm['guests'] else None)
            if not refuse:
                rm['guests'][my_id] = ws
                host = rm['host']
    if refuse:
        ws.send({'t': refuse}); ws.close(); return
    if role == 'host':
        ws.send({'t': 'hosting'}); log('room %s opened by %s' % (code, peer_addr))
    else:
        ws.send({'t': 'joined'}); host.send({'t': 'join', 'id': my_id}); log('%s joined room %s from %s' % (my_id, code, peer_addr))
    try:
        while True:
            raw = ws.recv()
            if raw is None:
                break
            try:
                m = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(m, dict):
                continue
            t = m.get('t')
            if t == 'ping':
                ws.send({'t': 'pong'})
            elif role == 'host' and t in ('d', 'b', 'kick'):
                with rooms_lock:
                    guests = dict(rooms.get(code, {}).get('guests', {}))
                if t == 'd':
                    g = guests.get(str(m.get('to', '')))
                    if g:
                        g.send({'t': 'd', 'd': m.get('d')})
                elif t == 'b':
                    for gid, g in guests.items():
                        if gid != m.get('x'):
                            g.send({'t': 'd', 'd': m.get('d')})
                else:
                    with rooms_lock:
                        g = rooms.get(code, {}).get('guests', {}).pop(str(m.get('id', '')), None)
                    if g:
                        g.send({'t': 'closed'}); g.close()
            elif role == 'guest' and t == 'd':
                with rooms_lock:
                    rm = rooms.get(code)
                    host = rm and rm['host']
                if host:
                    host.send({'t': 'd', 'from': my_id, 'd': m.get('d')})
    except (ConnectionError, OSError):
        pass
    finally:
        if role == 'host':
            with rooms_lock:
                rm = rooms.pop(code, None) if rooms.get(code, {}).get('host') is ws else None
            for g in (rm or {}).get('guests', {}).values():
                g.send({'t': 'closed'}); g.close()
            log('room %s closed' % code)
        else:
            with rooms_lock:
                rm = rooms.get(code)
                if rm and rm['guests'].get(my_id) is ws:
                    del rm['guests'][my_id]
                    host = rm['host']
                else:
                    host = None
            if host:
                host.send({'t': 'leave', 'id': my_id})
        ws.close()


# ---------------------------------------------------------------- HTTP
QUIET = False


def log(msg):
    if not QUIET:
        print(time.strftime('%H:%M:%S'), msg, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    rules = []
    protocol_version = 'HTTP/1.1'

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if not QUIET and (len(args) < 2 or str(args[1])[:1] in '45'):
            sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))

    def do_GET(self):
        path, _, qs = self.path.partition('?')
        if path == RELAY_PATH:
            query = parse_qs(qs)
            if 'probe' in query:                             # same answer as the Pages Function
                body = b'{"ok":true}'
                self.send_response(200); self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
                return
            return self.upgrade(query)
        return super().do_GET()

    def upgrade(self, query):
        key = self.headers.get('Sec-WebSocket-Key')
        if 'websocket' not in (self.headers.get('Upgrade') or '').lower() or not key:
            self.send_error(400, 'WebSocket only'); return
        accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
        self.wfile.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                          'Sec-WebSocket-Accept: %s\r\n\r\n' % accept).encode())
        self.wfile.flush()
        self.connection.settimeout(None)
        relay_session(WS(self.connection, self.rfile), query, self.client_address[0])
        self.close_connection = True

    def end_headers(self):
        path = self.path.split('?')[0]
        merged = {}
        for pat, hdrs in self.rules:
            if header_matches(pat, path) or (path.endswith('/') and header_matches(pat, path + 'index.html')):
                for k, v in hdrs:
                    merged[k] = v
        merged.pop('Strict-Transport-Security', None)          # never pin HSTS on a dev host
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0].strip('[]')
        if not isinstance(self.connection, ssl.SSLSocket) and host not in ('localhost', '127.0.0.1', '::1'):
            merged.pop('Cross-Origin-Opener-Policy', None)     # browsers ignore it on plain-http LAN addresses and log an error
        merged['Cache-Control'] = 'no-cache'
        for k, v in merged.items():
            self.send_header(k, v)
        super().end_headers()


class Server(ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def lan_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1)); ips.add(s.getsockname()[0]); s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith('127.'))


def make_cert(folder):
    cert, key = os.path.join(folder, 'cert.pem'), os.path.join(folder, 'key.pem')
    if os.path.exists(cert) and os.path.exists(key):
        return cert, key
    os.makedirs(folder, exist_ok=True)
    san = ','.join(['DNS:localhost', 'IP:127.0.0.1'] + ['IP:' + ip for ip in lan_ips()])
    cmd = ['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=tvws-dev',
           '-keyout', key, '-out', cert, '-addext', 'subjectAltName=' + san]
    try:
        subprocess.run(cmd, check=True, capture_output=True)
    except (OSError, subprocess.CalledProcessError) as e:
        sys.exit('Could not make a self-signed certificate (%s).\n'
                 'Install OpenSSL (Git for Windows includes it), or pass --cert and --key.' % e)
    return cert, key


def main():
    global QUIET
    ap = argparse.ArgumentParser(description='Local dev server with the Experimental multiplayer room relay.')
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--bind', default='0.0.0.0', help='address to listen on (default: all, so phones/other PCs can connect)')
    ap.add_argument('--https', action='store_true', help='serve HTTPS with a self-signed certificate')
    ap.add_argument('--cert'); ap.add_argument('--key')
    ap.add_argument('--quiet', action='store_true')
    a = ap.parse_args()
    QUIET = a.quiet
    Handler.rules = load_header_rules()
    srv = Server((a.bind, a.port), Handler)
    scheme = 'http'
    if a.https:
        cert, key = (a.cert, a.key) if a.cert and a.key else make_cert(os.path.join(os.path.expanduser('~'), '.tvws-devcert'))  # outside the site, so it's never deployed
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(cert, key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)  # handshake in the worker thread
        scheme = 'https'
    print('Serving %s with the Experimental multiplayer room relay at %s' % (ROOT, RELAY_PATH))
    for host in ['localhost'] + lan_ips():
        print('  %s://%s:%d/games/sandbox/' % (scheme, host, a.port))
    if a.https:
        print('Self-signed certificate: each device shows a warning the first time; choose "Advanced" -> continue.')
    print('Press Ctrl+C to stop.', flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')


if __name__ == '__main__':
    main()
