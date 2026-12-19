"""Local qBittorrent API stand-in for deterministic importer testing."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile

infohash = '1' * 40
torrent = {}
category = {}


class Client(BaseHTTPRequestHandler):
    def respond(self, body, cookie=False):
        self.send_response(200)
        if cookie:
            self.send_header('Set-Cookie', 'SID=fixture; Path=/')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/v2/torrents/categories':
            self.respond(json.dumps(category).encode())
        elif path == '/api/v2/torrents/info':
            self.respond(json.dumps([torrent] if torrent else []).encode())
        else:
            self.respond(f'<rss><channel><item><title>Synthetic Disc</title><link>magnet:?xt=urn:btih:{infohash}</link></item></channel></rss>'.encode())

    def do_POST(self):
        values = parse_qs(self.rfile.read(int(self.headers.get('Content-Length', 0))).decode())
        if self.path == '/api/v2/auth/login':
            self.respond(b'Ok.', cookie=True)
        elif self.path == '/api/v2/torrents/createCategory':
            category[values['category'][0]] = {}
            self.respond(b'')
        elif self.path == '/api/v2/torrents/add':
            target = Path('/downloads/Synthetic.zip')
            with ZipFile(target, 'w') as out:
                out.writestr('disc/disc.cue', 'FILE "track 01.bin" BINARY\n TRACK 01 MODE1/2352\nFILE "track 02.bin" BINARY\n TRACK 02 AUDIO\n')
                out.writestr('disc/track 01.bin', b'A' * 65536)
                out.writestr('disc/track 02.bin', b'B' * 65536)
            torrent.update(hash=infohash, name=target.name, progress=1, state='uploading',
                           content_path=str(target), tags=values['tags'][0])
            self.respond(b'Ok.')
        else:
            self.send_error(404)


Thread(target=ThreadingHTTPServer(('', 8090), Client).serve_forever, daemon=True).start()
ThreadingHTTPServer(('', 8080), Client).serve_forever()
