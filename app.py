from http.server import HTTPServer, BaseHTTPRequestHandler
import json, sys, os, mimetypes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chatbot import Chatbot

bot = Chatbot()
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args): pass

    def do_GET(self):
        if self.path == '/' or self.path == '/index.html':
            self._serve_file(os.path.join(STATIC_DIR, 'index.html'), 'text/html')
        elif self.path.startswith('/static/'):
            filename = self.path[len('/static/'):]
            filepath = os.path.join(STATIC_DIR, filename)
            mime, _ = mimetypes.guess_type(filepath)
            self._serve_file(filepath, mime or 'text/plain')
        elif self.path == '/stats':
            data = bot.get_stats()
            self._json(data)
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(length)

        if self.path == '/chat':
            data = json.loads(body)
            result = bot.answer(data.get('message', ''))
            self._json(result)

        elif self.path == '/clear':
            bot.clear_history()
            self._json({'ok': True})

        else:
            self.send_response(404)
            self.end_headers()

    def _serve_file(self, path, content_type):
        try:
            with open(path, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', content_type + '; charset=utf-8')
            self.end_headers()
            self.wfile.write(content)
        except FileNotFoundError:
            self.send_response(404)
            self.end_headers()

    def _json(self, data):
        response = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.end_headers()
        self.wfile.write(response)


if __name__ == '__main__':
    port = 5000
    print(f"🌐 Web UI: http://localhost:{port}")
    print("   Ctrl+C để dừng\n")
    HTTPServer(('', port), Handler).serve_forever()
