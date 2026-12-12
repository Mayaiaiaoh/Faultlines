#!/bin/zsh
# Run the local working tree on a free loopback port.
cd -- "${0:A:h}" || exit 1
python3 - <<'PY'
import http.server, webbrowser, urllib.parse
class GameFiles(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        name = urllib.parse.urlparse(self.path).path
        if name == '/':
            self.path = '/index.html'
        elif name not in ('/index.html', '/favicon.svg', '/css/faultlines.css') and not (name.startswith('/js/') and name.endswith('.js') and '/' not in name[4:] and '%' not in name):
            self.send_error(404)
            return
        return super().send_head()
try:
    server = http.server.ThreadingHTTPServer(('127.0.0.1',8765), GameFiles)
except OSError as exc:
    import errno
    if exc.errno != errno.EADDRINUSE:
        raise
    server = http.server.ThreadingHTTPServer(('127.0.0.1',0), GameFiles)
with server:
    url = 'http://127.0.0.1:' + str(server.server_port) + '/'
    print('Faultlines is running at',url,'\nPress Ctrl+C to stop.')
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
