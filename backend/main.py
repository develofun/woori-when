import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import date as calendar_date
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field, StrictStr, field_validator
if __package__:
    from . import invites
    from .catalog import DEMO_STATE, REGIONS, LOCATION_OPTIONS, recommend
else:
    import invites
    from catalog import DEMO_STATE, REGIONS, LOCATION_OPTIONS, recommend
DB_PATH = os.environ.get('MOILNAL_DB_PATH') or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'app.db')
def valid_date(value):
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
        raise ValueError('날짜를 YYYY-MM-DD 형식으로 입력해 주세요.')
    try:
        calendar_date.fromisoformat(value)
    except ValueError:
        raise ValueError('존재하는 날짜를 입력해 주세요.') from None
    return value
class Person(BaseModel):
    id: StrictStr = Field(min_length=1, max_length=80)
    name: StrictStr = Field(min_length=1, max_length=80)
    origin: StrictStr = Field(max_length=160)
    home: StrictStr = Field(max_length=160)
    dates: list[StrictStr]
    @field_validator('id', 'name', 'origin', 'home', mode="before")
    def trim_fields(cls, value):
        return value.strip() if isinstance(value, str) else value
    @field_validator('dates')
    def normalize_dates(cls, values):
        if len(values) > 3660:
            raise ValueError('참여자당 최대 3,660개 날짜를 저장할 수 있어요.')
        return sorted({valid_date(value) for value in values})
class State(BaseModel):
    people: list[Person]
    selected: StrictStr
    @field_validator('selected')
    def validate_selected(cls, value):
        return valid_date(value)
    @field_validator('people')
    def validate_people(cls, values):
        if len(values) > 100:
            raise ValueError('최대 100명의 참여자를 저장할 수 있어요.')
        if len({person.id for person in values}) != len(values):
            raise ValueError('참여자 ID는 서로 달라야 해요.')
        return values
class Search(BaseModel):
    query: StrictStr = Field(min_length=1, max_length=120)
    @field_validator('query', mode="before")
    def normalize_query(cls, value):
        return ' '.join(value.split()) if isinstance(value, str) else value
@contextmanager
def get_db():
    os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    try:
        with conn:
            yield conn
    finally:
        conn.close()
def init_db():
    with get_db() as conn:
        invites.setup(conn)
        conn.execute('''CREATE TABLE IF NOT EXISTS moilnal_state (
            id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL
        )''')
        conn.execute('''CREATE TABLE IF NOT EXISTS moilnal_search_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT NOT NULL UNIQUE
        )''')
        conn.execute('INSERT OR IGNORE INTO moilnal_state VALUES (1, ?)',
                     (json.dumps(DEMO_STATE, ensure_ascii=False),))
app = FastAPI()
init_db()
def read_state(conn):
    row = conn.execute('SELECT payload FROM moilnal_state WHERE id = 1').fetchone()
    return State(**json.loads(row[0]))
def read_history(conn):
    rows = conn.execute('SELECT query FROM moilnal_search_history ORDER BY id DESC')
    return {'queries': [row[0] for row in rows]}

invites.bind(app, get_db, read_state, State, Person)
@app.get('/api/health')
def health():
    return {'ok': True}
@app.get('/api/state', response_model=State)
def get_state():
    with get_db() as conn:
        return read_state(conn)
@app.put('/api/state', response_model=State)
def put_state(state: State):
    payload = state.model_dump() if hasattr(state, 'model_dump') else state.dict()
    with get_db() as conn:
        conn.execute('''INSERT INTO moilnal_state (id, payload) VALUES (1, ?)
                        ON CONFLICT(id) DO UPDATE SET payload = excluded.payload''',
                     (json.dumps(payload, ensure_ascii=False),))
    return state
@app.get('/api/locations')
def get_locations():
    return {'locations': sorted(REGIONS)}
@app.get('/api/location-directory')
def get_location_directory():
    return {'locations': LOCATION_OPTIONS}
@app.get('/api/recommendations')
def get_recommendations(date: str, q: str = Query(default='', max_length=120)):
    try:
        valid_date(date)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from None
    with get_db() as conn:
        state = read_state(conn)
    return {**recommend(state.people, date, q), 'date': date}
@app.get('/api/history')
def get_history():
    with get_db() as conn:
        return read_history(conn)
@app.post('/api/history')
def post_history(search: Search):
    with get_db() as conn:
        # Repeated searches move to the front without duplicating history.
        conn.execute('INSERT OR REPLACE INTO moilnal_search_history (query) VALUES (?)',
                     (search.query,))
        return read_history(conn)
