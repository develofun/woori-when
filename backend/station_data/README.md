# 수도권 역 검색 자료

2026-06-30 전국 도시철도 역사정보 스냅숏에서 수도권 주소·좌표를 확인한 653개 검색 항목(서울 313, 경기 247, 인천 93)을 수록한다. [원본 XLSX 사본](https://github.com/jungyouha/Incheon-Commercial-Accessibility/blob/48d9058433c6b5ba6f71d6f0b74861dd589974e2/전체_도시철도역사정보_20260630.xlsx). 실시간 개통 현황이나 모든 운영기관의 전수 목록은 아니다.

`stations.json`은 `[관할을 포함한 역명, 위도, 경도]`, `details.json`은 노선 표기다. 환승 표기와 주소·근접 좌표가 일치하는 경우 묶고, 대표점은 원본 행에서 고른다. 누락된 기준일은 추정하지 않는다. 같은 역이 관할·노선 표기 차이로 여러 검색 항목일 수 있다. 기존 비한정 서울 역명은 저장 당시 좌표를 유지한다.

`stations-report.json`은 변환 CSV의 해시, 역별 주소·노선·원본 기준일, 제외 행을 기록한다. 중랑구 양원역 행에는 서울이 아닌 좌표가 기재돼 제외했다. 새 운영기관 자료에서 좌표를 확인하기 전까지 오기 좌표를 사용하지 않는다.

재생성: 원본의 첫 시트를 CSV로 내보내고 `python -m backend.station_data.import_stations <원본.csv> --source <원본URL> --as-of 2026-06-30 --allow-rejected` 실행. 기본 모드에서는 거부 행이 있으면 기존 목록을 교체하지 않는다. 같은 기준일 운영기관 목록의 `소재지,역명,노선명` CSV가 있으면 `--inventory`와 `--inventory-source`로 독립 대조할 수 있다. 현재 보고서의 `inventory_comparison: null`은 전체 운영역 대조가 아직 없음을 뜻한다.

`npm test`는 앱에서 사용하는 전체 자동완성 목록을 점검하고 회기·판교의 약칭과 정식명을 검사한다. `python -m unittest backend.test_regional_search`는 역 선택값 저장 후 추천 거리와 원본 대표점의 일치 여부를 검사한다.
