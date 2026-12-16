"""End-to-end HTTP checks against a temporary database; no changes to the real meeting."""
import http.cookiejar
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from uuid import uuid4


class InvitationFlow(unittest.TestCase):
    def test_invitation_lifecycle(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
            sock.close()
            server = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'backend.main:app', '--port', str(port)],
                                      env={**os.environ, 'MOILNAL_DB_PATH': tmp + '/test.db'},
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                self.exercise(port)
            finally:
                server.terminate()
                server.wait(timeout=10)

    def exercise(self, port):
        base = f'http://127.0.0.1:{port}/api/'
        def browser():
            return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        host, guest = browser(), browser()
        def call(client, path, method='GET', body=None, expected=200):
            request = urllib.request.Request(base + path, method=method,
                data=json.dumps(body).encode() if body is not None else None,
                headers={'Content-Type': 'application/json'})
            try:
                reply = client.open(request, timeout=5)
            except urllib.error.HTTPError as error:
                reply = error
            with reply:
                self.assertEqual(reply.status, expected)
                return json.load(reply)
        for _ in range(100):
            try:
                call(host, 'health')
                break
            except urllib.error.URLError:
                time.sleep(.05)
        call(host, 'host/session', 'POST')
        call(host, 'meeting', 'PUT', {'title': '겨울 모임', 'description': '날짜를 선택해 주세요.'})
        token = call(host, 'meeting/invite', 'POST')['token']
        path = 'apply/' + token
        call(guest, 'host/session', 'POST', expected=403)
        call(guest, 'state', expected=403)
        self.assertEqual(set(call(guest, path)), {'title', 'description', 'selected'})
        call(guest, 'apply/invalid', expected=404)
        call(guest, 'location-directory')
        old = call(host, 'state')
        submission = {'name': '신청자', 'origin': '강남역', 'home': '서울역', 'dates': ['2027-01-01'],
                      'requestId': str(uuid4())}
        call(guest, path, 'POST', {**submission, 'dates': []}, expected=422)
        call(guest, path, 'POST', submission)
        call(guest, path, 'POST', submission)
        merged = call(host, 'state', 'PATCH', {'upserts': old['people'][:1], 'removed': [], 'selected': '2027-01-01'})
        self.assertEqual(len(merged['people']), len(old['people']) + 1)
        self.assertEqual(merged['people'][-1]['dates'], submission['dates'])
        call(host, 'meeting/invite', 'DELETE')
        call(guest, path, expected=404)
        call(guest, path, 'POST', submission, expected=404)
        self.assertNotEqual(token, call(host, 'meeting/invite', 'POST')['token'])
