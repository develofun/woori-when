# 모일날 (woori-when)

여러 사람이 **모일 수 있는 날짜**를 찾고, 참석자의 출발지·귀가 위치를 기준으로 **만나기 편한 장소**를 추천하는 웹앱(PWA)입니다.

**웹에서 열기**: https://develofun.github.io/woori-when/

## 주요 기능
- **참여자·날짜 설정**: 이름, 출발지, 귀가 위치 등록과 날짜별 참석 여부 체크
- **공통 날짜 분석**: 가능 인원순 TOP 3 (동률이면 이른 날짜 먼저)
- **날짜별 장소 추천**: 서울·경기 음식점·카페·공원 중 최대 3곳
  (1순위 참석자 전체 직선거리 합, 0.1km 단위로 같으면 2순위 예상 이동 시간)
- **초대 링크**: 참여자가 제출한 응답이 주최자 화면에 바로 나타남
- **기간 제한**: 모임마다 일정을 받을 시작일·종료일 지정 (기간 밖 응답은 서버 규칙에서도 거부)
- 모임 여러 개, 관리용 링크로 기기 옮기기, 오프라인에서 보기

## 구성
서버 코드는 없습니다.
- **GitHub Pages**: 화면, 추천 계산, 위치·장소 자료, 서비스 워커 (React · TypeScript · Vite)
- **Firebase (Spark 무료 요금제)**: Firestore와 익명 로그인. 접근 규칙은 [firestore.rules](firestore.rules)
- `tools/data/`: 자료를 만드는 Python 도구

| Firestore 문서 | 내용 | 읽을 수 있는 사람 |
|---|---|---|
| `meetings/{id}` | 주제, 설명, 주최자 기기 목록 | 주최자 |
| `meetings/{id}/people/{id}` | 이름, 출발지, 귀가 위치, 날짜 | 주최자 (참여자는 자기 응답만) |
| `invites/{토큰}` | 모임 주제와 설명 | 링크를 아는 사람 |
| `manageKeys/{키}` | 관리용 링크가 가리키는 모임 | 링크를 아는 사람 |

## 실행 방법
```bash
npm ci
npm run dev                    # 실제 Firebase에 연결됨
VITE_EMULATOR=1 npm run dev    # 에뮬레이터에 연결 (다른 터미널에서 firebase emulators:start --only auth,firestore)
```

## 테스트
```bash
npm test                                      # 위치 자동완성, 추천 계산, 장소 검색
python3 -m unittest discover -t . -s tools    # 자료 변환 도구
npm run test:rules                            # 접근 규칙 (Firebase CLI, Java 21 이상)
```
전체 흐름(`tests/e2e/flow.mjs`)은 에뮬레이터를 켜고 `VITE_EMULATOR=1 npm run build && npm run preview`로 띄운 뒤
Playwright가 설치된 곳에서 실행합니다. 에뮬레이터 프로젝트는 `woori-when`을 씁니다.

## 배포
- **웹**: `main`에 푸시하면 GitHub Actions가 테스트 → 빌드 → Pages 배포
- **접근 규칙**: 바꿨을 때만 `firebase deploy --only firestore:rules`
- **검색 노출**: 기능이나 소개 문구를 크게 바꾸면 [develofun.github.io](https://github.com/develofun/develofun.github.io) 저장소의
  `sitemap.xml` 날짜(`lastmod`)와 `llms.txt`도 고치고, `index.html`의 소개 글(`#intro`)·설명 메타·구조화 데이터를 맞춥니다.
  자세한 목록은 그 저장소 README의 "페이지를 바꿀 때 같이 고칠 것"

## 장소 자료 갱신 (분기마다)
1. [소상공인시장진흥공단 상가(상권)정보](https://www.data.go.kr/data/15083033/fileData.do) ZIP과
   [OpenStreetMap 한국 추출본](https://download.geofabrik.de/asia/south-korea.html)을 받습니다.
2. `pip install osmium` 후 `python3 -m tools.data.build_places <ZIP> <PBF> --as-of YYYY-MM-DD`
3. `src/components/Places.tsx`의 기준일 안내를 고치고 `npm test`

## 자료 출처
- 음식점·카페: 소상공인시장진흥공단 상가(상권)정보 2026-09-30 (이용허락범위 제한 없음)
- 공원·지도: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- 위치: [행정구역](tools/data/area_data/README.md) · [역](tools/data/station_data/README.md)

## 알려진 한계
- 장소는 실시간 정보가 아니어서 새로 생기거나 폐업한 곳이 다를 수 있습니다.
- 위치 검색에 인천 동네가 없고(역은 있음), 중랑구 양원역은 원본 좌표 오류로 제외돼 있습니다.
- 이동 시간은 간략화한 서울 지하철 노선 기반 추정치라 경기도 구간은 대부분 '시간 확인 불가'로 나옵니다.

## 라이선스
Copyright (c) 2026 develofun. All rights reserved. 열람용 공개이며, 허락 없이 복제·배포·게시할 수 없습니다.
장소·위치 자료는 각 출처의 라이선스(OpenStreetMap은 ODbL)를 따릅니다. 자세한 내용은 [LICENSE](LICENSE).
