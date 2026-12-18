"""Private seed and local indexer for the release acceptance test."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import os
import socket
import sys
import zipfile
import libtorrent as lt

if '--client' in sys.argv:
    config = Path.home() / '.config/qBittorrent/qBittorrent.conf'
    config.parent.mkdir(parents=True, exist_ok=True)
    config.write_text('[LegalNotice]\nAccepted=true\n[Preferences]\nDownloads\\SavePath=/downloads/\n'
                      'WebUI\\HostHeaderValidation=false\nConnection\\UPnP=false\nBittorrent\\DHT=false\nBittorrent\\PeX=false\n')
    os.execvp('qbittorrent-nox', ['qbittorrent-nox', '--webui-port=8080', '--save-path=/downloads'])

root = Path('/tmp/seed')
root.mkdir()
rom = root / 'Synthetic.zip'
with zipfile.ZipFile(rom, 'w') as archive:
    archive.writestr('disc/disc.cue', 'FILE "track 01.bin" BINARY\n TRACK 01 MODE1/2352\nFILE "track 02.bin" BINARY\n TRACK 02 AUDIO\n')
    archive.writestr('disc/track 01.bin', b'A' * 65536)
    archive.writestr('disc/track 02.bin', b'B' * 65536)
fs = lt.file_storage()
lt.add_files(fs, str(rom))
torrent = lt.create_torrent(fs, 16384, lt.create_torrent.v1_only)
torrent.set_priv(True)
torrent.add_tracker('http://fixture:8090/announce')
torrent.add_url_seed('http://fixture:8090/seed/Synthetic.zip')
lt.set_piece_hashes(torrent, str(root))
metadata = torrent.generate()
torrent_bytes = lt.bencode(metadata)
session = lt.session({'listen_interfaces': '0.0.0.0:48123', 'enable_dht': False,
                      'enable_lsd': False, 'enable_upnp': False, 'enable_natpmp': False})
seed = session.add_torrent({'ti': lt.torrent_info(metadata), 'save_path': str(root)})
peer = socket.gethostbyname(socket.gethostname())
magnet = lt.make_magnet_uri(seed).replace('&', '&amp;') + '&amp;x.pe=' + peer + ':48123'
feed = ('<rss><channel><item><guid>synthetic</guid><title>Synthetic Disc</title><link>' +
        magnet + '</link></item></channel></rss>').encode()

class Indexer(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/seed/Synthetic.zip'):
            payload = rom.read_bytes()
            if self.headers.get('Range'):
                low, high = self.headers['Range'].removeprefix('bytes=').split('-')
                low = int(low)
                high = int(high) if high else len(payload) - 1
                self.send_response(206)
                self.send_header('Content-Range', f'bytes {low}-{high}/{len(payload)}')
                payload = payload[low:high + 1]
            else:
                self.send_response(200)
            self.send_header('Content-Length', str(len(payload)))
        elif self.path == '/synthetic.torrent':
            self.send_response(200)
            self.send_header('Content-Type', 'application/x-bittorrent')
            payload = torrent_bytes
        elif self.path.startswith('/announce'):
            self.send_response(200)
            endpoint = socket.inet_aton(peer) + (48123).to_bytes(2, 'big')
            payload = lt.bencode({b'interval': 5, b'peers': endpoint})
        elif self.path.startswith('/api?'):
            self.send_response(200)
            payload = (b'<rss><channel><item><guid>synthetic</guid><title>Synthetic Disc</title>'
                       b'<link>http://fixture:8090/synthetic.torrent</link></item></channel></rss>')
        else:
            self.send_response(200)
            payload = feed
        self.end_headers()
        self.wfile.write(payload)

HTTPServer(('0.0.0.0', 8090), Indexer).serve_forever()
