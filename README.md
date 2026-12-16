# 모일날 (woori-when)

여러 사람이 **모일 수 있는 날짜**를 찾고, 참석자의 출발지·귀가 위치를 기준으로 **만나기 편한 장소**를 추천하는 웹앱입니다.

## 주요 기능
- **참여자·날짜 설정**: 이름, 출발지, 귀가 위치 등록과 날짜별 참석 여부 체크
- **공통 날짜 분석**: 가능 인원순 TOP 3 (동률이면 이른 날짜 먼저)
- **날짜별 장소 추천**: 카카오 로컬의 서울·경기 음식점·카페·공원 중 최대 3곳
  (1순위 참석자 전체 직선거리 합, 0.1km 단위로 같으면 2순위 예상 이동 시간)
- **초대 링크**: `/apply/<토큰>`에서 참여자가 직접 날짜와 위치 제출

## 구성
- 프런트엔드: React 18 · TypeScript · Vite · Leaflet (`src/`)
- 백엔드: FastAPI · SQLite (`backend/`)
- 위치 자료: [행정구역](backend/area_data/README.md) · [역](backend/station_data/README.md)

## 실행 방법
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm ci

# 터미널 1: 백엔드 (장소 추천을 쓰려면 키 필요, 없으면 나머지 기능만 동작)
KAKAO_REST_API_KEY=... .venv/bin/python -m uvicorn backend.main:app --port 8000
# 터미널 2: 화면
npm run dev
```

- DB는 기본으로 `data/app.db`에 저장됩니다. `MOILNAL_DB_PATH`로 바꿀 수 있습니다. 실제 참여자 정보가 들어가므로 커밋하지 않습니다.
- 카카오 키 설정: [backend/PLACES.md](backend/PLACES.md)

## 테스트
```bash
MOILNAL_DB_PATH=/tmp/moilnal-test.db .venv/bin/python -m unittest discover -t . -s backend
npm test && npx tsc --noEmit && npm run build
```

## 알려진 한계
- 서버 하나에 모임이 하나뿐입니다. 공개 주소로 배포하려면 모임별 분리가 먼저 필요합니다.
- 위치 검색에 인천 동네가 없고(역은 있음), 중랑구 양원역은 원본 좌표 오류로 제외돼 있습니다.
- 이동 시간은 간략화한 서울 지하철 노선 기반 추정치입니다.
