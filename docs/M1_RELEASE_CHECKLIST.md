# M1 공개 체크리스트

공개 준비 판정은 **RELEASE_BLOCKED**다. DEV-17C 기술 판정은 **READY_WITH_LIMITATIONS**다. 공개에는 운영 검증과 별도 사용자 승인이 필요하다.

| 게이트 | 증거 및 남은 조건 |
| --- | --- |
| 요구사항 및 회귀 | 129개 요구사항과 49개 DEV 식별자 추적. 보완 기준 `8f1c6b7` 기본 504개 및 선택 계측 3개 통과. 초기 503개는 `1250ac6`의 독립 기록. [요구사항 감사](M1_REQUIREMENT_AUDIT.md) · [검증 보고서](M1_VALIDATION_REPORT.md) |
| 과학 V1–V6 | CPU 교육 범위의 재현성 증거 확보. 배포 환경과 독립 승인 항목 대기. [검증 기록](SCIENTIFIC_VALIDATION.md) |
| CPU-only·오프라인·로컬 데이터 | 로컬 루트·하위 경로와 Cloudflare 검증 출처의 Windows Chromium에서 저장, 재시작, 갱신과 원복 확인. 정식 운영 출처와 기기별 검증 대기. [실환경 브라우저](DEV-17D_COMPLETION.md#브라우저와-오프라인) |
| 성능과 저사양 | 보완 후보 개발 PC 합산 RSS 470.61 MiB, CPU 4× 입력 p95 115.32 ms로 기존 목표 초과. 실제 8 GiB/iGPU, 4 GiB에서 기동·RSS·입력·Low FPS 확인 대기. [계측](DEV-17C_COMPLETION.md#성능과-빌드) |
| 브라우저·접근성 | Windows Edge·Chrome·Firefox 검증 범위 확보. 실제 Android·iPhone/iPad·Safari, 화면 낭독기, 수동 접근성·운영 설치 확인 대기. [호환성 표](BROWSER_COMPATIBILITY.md) · [실기기·실제 발화 체크리스트](DEV-17D_PREPARATION.md#실기기-체크리스트와-결과-양식) |
| 보안·라이선스 | 제어 전 이전 북마크의 쿼리 노출 경계와 정적 호스트 보안 헤더 검토. 공개 번들의 고지 및 재배포 범위 확정 대기. [보안](SECURITY_PRIVACY.md) · [라이선스](LICENSES.md) |
| 반복 안정성 | 최종 DEV-17B 기반 후보 120분 0.490초·149회 Windows 반복을 확인했다. 보완 최종 후보 120분 0.892초·150회와 단일 탭 30분·58회를 추가로 완료했다. 실기기별 장시간 범위는 대기다. [초기 시험](DEV-17C_COMPLETION.md#최종-후보-반복-안정성) · [보완 후보 시험](DEV-17C_COMPLETION.md#단일-탭과-2시간-안정성) |
| 검증 환경 승인 | 최초 정적 구성의 조기 종료와 전송 검사 재활성화 별도 승인을 기록했다. Free 검증은 최대 2026-12-28 00:21:01.237 JST까지 수동 종료한다. DEV-17C는 미병합이다. [확정 승인 및 종료](DEV-17D_ACTIVATION_APPROVAL.md#2026-12-14-jst-재활성화-승인-확인) |
| 실제 배포 | 정적 전용 평문 200 실패 증거를 보존했다. Secure-A/B의 HTTP 308, HTTPS 자산·프레이밍 및 Chromium Worker·SW·오프라인 A→B→A를 확인해 Secure-A를 유지한다. 제품 운영 호스트, 실제 장비·보조 기술과 공개 승인은 대기다. GitHub Pages는 비활성이다. [실제 배포 판정](DEV-17D_COMPLETION.md) |
| M1 v1 디자인 승인 | APPROVED. [공식 승인 기록](../design/approved/m1-v1/DESIGN_APPROVAL.md) |
| 최종 구현 확인 | DEV-17B 조건부 구현 승인. 잔여 시각 차이는 2D 교육 UI 리마스터로 이관했다. [구현 승인 기록](M1_DESIGN_REVIEW.md#dev-17b-구현-승인-기록) [90개 비교](../design/implementation-review/m1-v1/index.html) · [화면별 검토](DEV-17B_COMPLETION.md) |
| 공개 승인 | 별도 사용자 승인 대기. 태그·GitHub Release·공개 배포는 M1 게이트를 따른다. DEV-18에는 M2 교육 완료 및 별도 사용자 착수 승인이 필요하다. [v5.0 교육 계획](ROADMAP_V5_EDUCATION_FIRST.md) |

[남은 검증 및 제한](M1_KNOWN_LIMITATIONS.md)
