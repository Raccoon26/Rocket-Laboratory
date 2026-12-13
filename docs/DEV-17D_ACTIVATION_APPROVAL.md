# DEV-17D 검증 환경 활성화 승인서

2026-12-13 JST 사용자 승인 원문은 **“해줘”**다. 전용 Free 계정의 정적 검증 Worker 1개, 기본 주소의 공개 접근, 최대 14일, 합성 데이터, 수동 배포·원복·종료를 승인했다. 배포 후 HTTP 전환 결함으로 검증 경로를 조기 비활성화했다. DEV-17C는 미병합 Draft PR #56에 있으며 M1은 `RELEASE_BLOCKED`다. [사용자 승인 기록](https://github.com/Raccoon26/Rocket-Laboratory/pull/56#issuecomment-7673998161) · [실제 배포 판정](DEV-17D_COMPLETION.md)

| 항목 | 승인 내용 및 증거 |
| --- | --- |
| 1. 전용 계정명 | 지정 프로필의 Cloudflare 계정 조회에서 `Rocket-Laboratory` 확인 |
| 2. Account ID 일치 | 로컬 고정값과 계정 응답이 일치했고 지정 계정 하나만 조회됨 |
| 3. 실제 Free 요금제 | 배포 전후 대시보드 Workers Free, CLI 구독 0건. 대시보드 청구서 0건과 사용량 `No data` 확인 |
| 4. Worker | `rocket-laboratory-validation`. 사전 Worker 0개·이름 충돌 없음. 종료 후 지정 Worker 1개 및 A만 보존 |
| 5. 전체 URL | `https://rocket-laboratory-validation.rocket-laboratory.workers.dev` · 공개 경로 비활성 |
| 6. 접근 범위 | 짧은 운영 검증 동안 인터넷 공개 접근이었다. `noindex`는 색인 정책이다. 조기 종료 후 공개 접근을 차단했다. |
| 7. 제품 기준 | `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720`. 사전 준비 커밋은 호스팅 설정·검증 코드·증거만 포함 |
| 8. 빌드 SHA-256 | [전체 자산 인벤토리와 빌드 다이제스트](DEV-17D_VALIDATION_ENVIRONMENT.md#빌드-자산-증거) |
| 9. 자산 수와 용량 | 제품 파일 78개·1,708,485 B. 정적 설정 메타파일 2개는 HTTP 제공 및 오프라인 목록에서 제외 |
| 10. 예상 고정비 | Workers Free, 기본 주소, 정적 자산 직접 제공 및 유료 구독 0건을 전제로 월 ¥0 목표 |
| 11. 서버 코드 | 정적 파일 제공. 실험, 녹화, 복원 및 저장은 사용자 기기에서 실행 |
| 12. 사용할 리소스 | 승인 대상 검증용 정적 Worker 1개, 지정 계정의 기존 기본 하위 도메인과 기본 HTTPS. 정식 운영 리소스 및 배포 자동화는 범위 밖 |
| 13. 제외 서비스 | Workers Paid, 유료 도메인·로그·분석, Workers AI, Browser Rendering, D1, R2, KV, Durable Objects, Queue 및 Cron |
| 14. 시험 시작 | 2026-12-13 23:32:58 JST 기준 시작 예정, 23:33:03 JST 배포 기록 |
| 15. 시험 종료 | 최대 2026-12-27 23:32:58 JST. 결함 발견 후 2026-12-13 23:35:49 JST까지 외부 차단을 확인하고 조기 종료 |
| 16. 합성 데이터 | 승인 후보, 기본 교육 예제, 시험용 합성 프로젝트·기록. 결과는 실기기·접근성 체크리스트로만 공유 |
| 17. 사용자 프로젝트 보호 | 별도 검증 origin과 격리 브라우저 프로필. 프로젝트와 실험 자료는 기기 내 저장. 실사용 자료의 호스트 업로드 금지 |
| 18. 보안 헤더 | HTTPS 정적 자산 헤더는 대조를 통과했다. 평문 HTTP→HTTPS 전환 실패로 차단했다. [실제 HTTPS 응답](DEV-17D_VALIDATION_ENVIRONMENT.md#실제-https-응답) |
| 19. 원복 | A `8b08db44-f2c7-459e-a920-9a952ed04e9e` 보존. 실환경 B 발행과 원복은 미실행. 브라우저의 이전 앱 선택은 기존 로컬 증거를 유지한다. |
| 20. 종료 처리 | `workers.dev`와 버전 미리보기를 비활성화하고 외부 요청의 404와 Cloudflare의 두 설정값을 대조했다. 이전에 내려받은 오프라인 사본은 사용자 기기에 남을 수 있다. |
| 21. 남은 실기기 | 4 GiB·8 GiB/iGPU PC, Android Chrome, iPhone·iPad·macOS Safari, Narrator·NVDA·VoiceOver·TalkBack 실제 발화 |
| 22. M1 공개 승인 | 별도 승인 필요. [M1 공개 게이트](M1_RELEASE_CHECKLIST.md) |

지정 `rocket-laboratory` 프로필에서 계정·Workers·청구 읽기와 `Workers Scripts Write`를 확인했다. CLI의 청구서 조회는 대시보드로 보완했다. 공개 경로 조기 종료가 완료됐으며 실제 호스트의 HTTP 전환 개선 없이는 사용자 시험을 진행할 수 없다. [계정 및 로컬 검증](DEV-17D_VALIDATION_ENVIRONMENT.md)
