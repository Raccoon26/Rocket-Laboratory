# M1 공개 체크리스트

공개 준비 판정은 **RELEASE_BLOCKED**다. DEV-17 기술 검증의 완료와 M1 공개 승인은 별개의 게이트다.

| 게이트 | 증거 및 남은 조건 |
| --- | --- |
| 요구사항 및 회귀 | [119개 감사](M1_REQUIREMENT_AUDIT.md) · [검증 보고서](M1_VALIDATION_REPORT.md) |
| 과학 V1–V6 | CPU 교육 범위의 재현성 증거 확보. 배포 환경과 독립 승인 항목 대기. [검증 기록](SCIENTIFIC_VALIDATION.md) |
| CPU-only·오프라인·로컬 데이터 | 로컬 루트와 하위 경로의 저장, 새 탭, 재시작, 갱신과 원복 확인. 운영 출처의 같은 동선 대기 |
| 성능과 저사양 | 개발 PC 계측 확보. 실제 8 GB/iGPU, 4 GiB, 실기기 RSS·입력·Low FPS 대기 |
| 브라우저·접근성 | [호환성 표](BROWSER_COMPATIBILITY.md) 참조. 실제 모바일/보조 기술과 운영 설치 범위 확인 대기 |
| 보안·라이선스 | 제어 전 이전 북마크의 쿼리 노출 경계와 정적 호스트 보안 헤더 검토. 공개 번들의 고지 및 재배포 범위 확정 대기. [보안](SECURITY_PRIVACY.md) · [라이선스](LICENSES.md) |
| 실제 배포 | 공개 저장소에서 Pages 비활성. 승인된 URL에서 HTTPS, CSP 및 프레이밍, Referrer, MIME, Worker·SW scope, 직접 진입·리로드, 원복을 확인한다. [배포](DEPLOYMENT.md) |
| M1 v1 디자인 승인 | APPROVED. [공식 승인 기록](../design/approved/m1-v1/DESIGN_APPROVAL.md) |
| 최종 구현 확인 | DEV-17B 조건부 구현 승인. 잔여 시각 차이는 2D 교육 UI 리마스터로 이관했다. [구현 승인 기록](M1_DESIGN_REVIEW.md#dev-17b-구현-승인-기록) [90개 비교](../design/implementation-review/m1-v1/index.html) · [화면별 검토](DEV-17B_COMPLETION.md) |
| 공개 승인 | 별도 사용자 승인 대기. 태그·GitHub Release·공개 배포는 M1 게이트를 따른다. DEV-18에는 M2 교육 완료 및 별도 사용자 착수 승인이 필요하다. [v5.0 교육 계획](ROADMAP_V5_EDUCATION_FIRST.md) |

[남은 검증 및 제한](M1_KNOWN_LIMITATIONS.md)
