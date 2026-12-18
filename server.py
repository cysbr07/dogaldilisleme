import json
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock
from time import perf_counter
from data import ROOT
from retrieval import METHODS, search

lock = Lock()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply(self, value, status=200):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/health':
            return self.reply({'service': 'scifact-live'})
        allowed = {'/', '/index.html', '/app.js', '/style.css', '/icon.svg', '/search-worker.js',
                   '/bm25.js', '/benchmark.json', '/corpus.json', '/sonuc-raporu.pdf'}
        if self.path.split('?')[0] not in allowed:
            return self.send_error(404)
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def do_POST(self):
        if self.path != '/api/search':
            return self.reply({'error': 'Bilinmeyen adres'}, 404)
        try:
            size = int(self.headers.get('Content-Length', 0))
            if not 0 < size <= 32000 or self.headers.get_content_type() != 'application/json':
                raise ValueError()
            req = json.loads(self.rfile.read(size))
            query = req['query'].strip()
            method = req['method']
            if not 0 < len(query) <= 2000 or method not in METHODS:
                raise ValueError()
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply({'error': 'Geçersiz sorgu veya yöntem'}, 400)
        try:
            with lock:
                start = perf_counter()
                ranking = search(query, method)
            self.reply({'ranking': ranking, 'ms': (perf_counter()-start)*1000})
        except Exception:
            import traceback
            traceback.print_exc()
            self.reply({'error': 'Arama başarısız. Sunucu penceresindeki hatayı kontrol edin.'}, 500)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 8765), Handler) as server:
        url = 'http://127.0.0.1:8765/'
        print(url, flush=True)
        if '--open' in sys.argv:
            webbrowser.open(url)
        server.serve_forever()

