"""Session-scoped host console and invite-only participant endpoints."""
import hashlib
import hmac
import json
import secrets
from uuid import UUID, uuid4
from fastapi import HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StrictStr, field_validator


def setup(conn):
    conn.execute('''CREATE TABLE IF NOT EXISTS meeting_invitation (
        id INTEGER PRIMARY KEY CHECK (id=1), title TEXT NOT NULL, description TEXT NOT NULL,
        token TEXT UNIQUE, signer TEXT NOT NULL, owner TEXT)''')
    conn.execute('INSERT OR IGNORE INTO meeting_invitation VALUES (1, ?, ?, NULL, ?, NULL)',
                 ('우리 모임', '', secrets.token_hex(32)))
    conn.execute('''CREATE TABLE IF NOT EXISTS application_receipt (
        invite TEXT NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
        PRIMARY KEY(invite, request_id))''')


class Intro(BaseModel):
    title: StrictStr = Field(min_length=1, max_length=100)
    description: StrictStr = Field(max_length=1000)

    @field_validator('title', 'description', mode='before')
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


def bind(app, get_db, read_state, State, Person):
    def cookie_name(secret):
        return 'moilnal_host_' + hashlib.sha256(secret.encode()).hexdigest()[:12]

    def sign(secret, value):
        return hmac.new(secret.encode(), value.encode(), hashlib.sha256).hexdigest()

    def identity(request, secret):
        value, _, signature = request.cookies.get(cookie_name(secret), '').partition('.')
        if len(value) == 64 and signature.isascii() and hmac.compare_digest(signature, sign(secret, value)):
            return value
        return None

    def auth(conn, request):
        secret, owner = conn.execute('SELECT signer, owner FROM meeting_invitation').fetchone()
        client = identity(request, secret)
        if not client or (owner and client != owner):
            raise HTTPException(403, '주최자의 브라우저에서 열어 주세요.')
        return client

    def host_info(conn):
        row = conn.execute('SELECT title, description, token FROM meeting_invitation').fetchone()
        return dict(zip(('title', 'description', 'token'), row))

    def valid_invite(conn, token):
        row = conn.execute('SELECT title, description FROM meeting_invitation WHERE token=?', (token,)).fetchone()
        if not row:
            raise HTTPException(404, '사용할 수 없는 초대 링크예요.')
        return {'title': row[0], 'description': row[1]}

    def store(conn, state):
        conn.execute('UPDATE moilnal_state SET payload=? WHERE id=1', (state.model_dump_json(),))

    @app.middleware('http')
    async def guard(request: Request, call_next):
        path = request.url.path.rstrip('/')
        public = {'/api/health', '/api/host/session', '/api/locations', '/api/location-directory'}
        if path.startswith('/api/') and path not in public and not path.startswith('/api/apply/'):
            try:
                with get_db() as conn:
                    auth(conn, request)
            except HTTPException as error:
                return JSONResponse({'detail': error.detail}, status_code=error.status_code)
        response = await call_next(request)
        response.headers['Cache-Control'] = 'no-store'
        return response

    @app.post('/api/host/session')
    def session(request: Request, response: Response):
        with get_db() as conn:
            secret, owner = conn.execute('SELECT signer, owner FROM meeting_invitation').fetchone()
            client = identity(request, secret)
            if owner and owner != client:
                raise HTTPException(403, '초대 링크를 만든 브라우저에서 열어 주세요.')
            if not client:
                client = secrets.token_hex(32)
            response.set_cookie(cookie_name(secret), client + '.' + sign(secret, client), httponly=True,
                                samesite='lax', max_age=31536000,
                                secure=request.url.scheme == 'https' or request.headers.get('x-forwarded-proto') == 'https')
        return {'ok': True}

    @app.get('/api/meeting')
    def meeting():
        with get_db() as conn:
            return host_info(conn)

    @app.put('/api/meeting')
    def edit(intro: Intro):
        with get_db() as conn:
            conn.execute('UPDATE meeting_invitation SET title=?, description=?', (intro.title, intro.description))
            return host_info(conn)

    @app.post('/api/meeting/invite')
    def create(request: Request):
        with get_db() as conn:
            conn.execute('BEGIN IMMEDIATE')
            client = auth(conn, request)
            conn.execute('UPDATE meeting_invitation SET owner=?, token=coalesce(token,?)',
                         (client, secrets.token_urlsafe(32)))
            return host_info(conn)

    @app.delete('/api/meeting/invite')
    def revoke():
        with get_db() as conn:
            conn.execute('UPDATE meeting_invitation SET token=NULL')
            return host_info(conn)

    @app.get('/api/apply/{token}')
    def overview(token: str):
        with get_db() as conn:
            return {**valid_invite(conn, token), 'selected': read_state(conn).selected}

    class Application(BaseModel):
        requestId: UUID
        name: StrictStr = Field(max_length=80)
        origin: StrictStr = Field(max_length=160)
        home: StrictStr = Field(max_length=160)
        dates: list[StrictStr] = Field(min_length=1, max_length=3660)

    @app.post('/api/apply/{token}')
    def submit(token: str, response: Application):
        with get_db() as conn:
            conn.execute('BEGIN IMMEDIATE')
            valid_invite(conn, token)
            try:
                person = Person(id=str(uuid4()), **response.model_dump(exclude={'requestId'}))
            except ValueError:
                raise HTTPException(422, '신청 정보를 확인해 주세요.') from None
            if not person.origin or not person.home:
                raise HTTPException(422, '출발지와 귀가 위치를 입력해 주세요.')
            key = (hashlib.sha256(token.encode()).hexdigest(), str(response.requestId))
            payload = json.dumps(person.model_dump(exclude={'id'}), sort_keys=True)
            fingerprint = hashlib.sha256(payload.encode()).hexdigest()
            found = conn.execute('SELECT fingerprint FROM application_receipt WHERE invite=? AND request_id=?', key).fetchone()
            if found:
                if found[0] != fingerprint:
                    raise HTTPException(409, '이미 처리한 신청이에요.')
                return {'accepted': True}
            state = read_state(conn)
            if len(state.people) >= 100:
                raise HTTPException(409, '모임 정원이 찼어요.')
            state.people.append(person)
            store(conn, state)
            conn.execute('INSERT INTO application_receipt VALUES (?,?,?)', (*key, fingerprint))
        return {'accepted': True}

    class Changes(BaseModel):
        upserts: list[Person] = Field(max_length=100)
        removed: list[StrictStr] = Field(max_length=100)
        selected: StrictStr | None = None

    @app.patch('/api/state')
    def merge(changes: Changes):
        with get_db() as conn:
            conn.execute('BEGIN IMMEDIATE')
            old = read_state(conn)
            people = {p.id: p for p in old.people if p.id not in changes.removed}
            people.update((p.id, p) for p in changes.upserts)
            try:
                state = State(people=list(people.values()), selected=changes.selected or old.selected)
            except ValueError:
                raise HTTPException(422, '참여자 수와 날짜를 확인해 주세요.') from None
            store(conn, state)
            return state
