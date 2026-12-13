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

## HTTPS 전환 후보 재활성화 승인안

위의 2026-12-13 JST 승인과 종료 기록은 정적 전용 버전에 관한 것이다. 아래 표는 전송 검사 코드에 대해 제안한 범위다. 2026-12-14 JST 승인과 확정 일시는 아래에 기록한다.

| 승인 항목 | 제안 범위 |
| --- | --- |
| 해결 방식과 코드 범위 | `Rocket-Laboratory` 전용 계정의 `rocket-laboratory-validation` 1개. 최소 전송 검사 Worker와 기존 Static Assets만 사용한다. HTTP에는 고정 HTTPS 주소로 308을 보내고 HTTPS에는 `ASSETS`를 사용한다. 로그·호출 기록·트레이스 비활성, 요청 쿼리 로그 제외, 다른 바인딩 없음. 계산·저장·영상은 기존 사용자 기기에서 실행한다. |
| 출처와 노출 | `https://rocket-laboratory-validation.rocket-laboratory.workers.dev`. 재활성화하면 인터넷 접근 가능. `noindex, nofollow` 유지, 버전 미리보기 비활성. 사용 기기는 플랫폼 HTTPS 검증을 통과한 후에만 안내한다. |
| 비용과 한도 | Workers Free 월 고정비 ¥0 목표. 모든 엣지 요청에서 코드를 실행하므로 계정 하루 100,000회, 호출당 CPU 10 ms 한도를 사용한다. 소진 시 Worker 우선 요청은 429가 될 수 있다. 자동 유료 전환은 범위 밖이다. |
| 후보 자산 | 기존 제품 `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720`의 A 제품 78개·1,708,485 B, 필수 68개·gzip 551,527 B와 집합 SHA-256 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e`. 전송 코드는 정적 자산과 오프라인 캐시 파일 목록 밖이다. |
| 일정 | 새 승인 및 실제 재활성화 전 JST 시작 시각과 정확한 종료 일시를 명시한다. 종료 일시는 시작 시각에 14일을 더한 시각을 상한으로 한다. 현재 승인 전이므로 달력상의 시작·종료일은 미확정이다. 기존 조기 종료 기간을 연장하지 않는다. |
| 원복 | 기존 A Cloudflare 버전 `8b08db44-f2c7-459e-a920-9a952ed04e9e`를 보존한다. 새 호스팅 후보 실패 시 먼저 공개 경로와 버전 미리보기를 끄고 외부 차단을 확인한 뒤 A로 비공개 원복한다. 원래 A만 다시 공개하면 HTTP 결함도 돌아온다. 승인 후보의 실환경 A/B 클래식 갱신 시험은 공개 보안 게이트 통과 후 시행한다. |
| 실패·종료 | 지정 전용 프로필·계정·Worker를 다시 확인하고 `workersDev: false`와 `previewUrls: false`를 적용한다. API 플래그 및 외부 HTTP·HTTPS·manifest 요청의 제품 비노출을 대조하고 실제 종료 시각과 비용 상태를 기록한다. 이전 브라우저 캐시의 로컬 사본은 남을 수 있다. |
| 승인 후 첫 게이트 | 브라우저 HTTPS 우선이나 프록시의 영향을 배제한 클라이언트에서 HTTP 308·고정 Location·본문 없음과 HTTPS의 루프 부재를 확인한다. 전체 78개·없는 경로·CSP 및 프레이밍을 대조한다. 전환을 확인하지 못했거나 요금·권한·대상이 다르면 사용자 시험을 열지 않는다. |

이 승인안은 DEV-17D의 한시적 검증 범위에만 적용한다. 정식 M1 공개, 운영 Worker, 유료 서비스, 운영 도메인 및 장기 운영 방식은 별도 승인 대상이다. [방식과 한도 비교](DEPLOYMENT.md#dev-17d-https-전환-방식-비교) · [로컬 검증 결과](DEV-17D_VALIDATION_ENVIRONMENT.md#https-전환-후보의-로컬-검증)

### 2026-12-14 JST 재활성화 승인 확인

사용자 원문 “어 승인할게 근데 설치형도 완성하면 어차피 영구 무료 아니야?” 중 승인 범위는 지정 Free 계정의 기존 검증 Worker 1개에 HTTPS 전환 코드와 Static Assets를 적용하는 14일 이내 시험이다. 호스팅 비용과 설치형의 무료·오프라인 이용 원칙은 별개이며 이 승인으로 설치형 개발이나 정식 공개를 시작하지 않는다. 전용 계정, `Workers Scripts Write`, 구독 0건, Worker 1개, 원래 A 보존과 공개 주소·버전 미리보기 비활성 상태를 확인했다. [사용자 재활성화 승인](https://github.com/Raccoon26/Rocket-Laboratory/pull/56#issuecomment-7674789731)

| 확정 항목 | 승인 적용 결과 |
| --- | --- |
| 별도 기간 | 개방 직전 기준 **2026-12-14 00:21:01.237 JST**부터 **2026-12-28 00:21:01.237 JST**까지 최대 14일. 최초 활성 확인 **00:21:16.975 JST**, 최종 재활성 확인 **00:27:48.503 JST**. 중간 차단과 재개로 기한을 연장하지 않았다. |
| 공개 범위 | [지정 검증 주소](https://rocket-laboratory-validation.rocket-laboratory.workers.dev), 인터넷에서 접속 가능. 색인 제외 헤더와 버전 미리보기 비활성 유지. 합성 예제와 사용자의 로컬 시험만 허용한다. |
| 제공 버전 | Secure-A `cd10cecd-90f9-4b92-9fda-0d78fedac862`, 배포 `119c3ac9-8d18-4ed2-a057-50f42c1fe352`. 원래 정적 A는 공개 원복 대상으로 사용하지 않는다. |
| 종료 책임 | Rocket-Laboratory 전용 Cloudflare 계정 운영자가 수동으로 종료한다. 보안·자산·비용 게이트에 실패하거나 한도 소진이 우려되는 경우 즉시 닫는다. 종료 시각은 외부 비노출 확인 후 기록한다. |

### 수동 종료와 원복

1. 기한 전 전용 계정 `Rocket-Laboratory`의 `rocket-laboratory-validation`만 선택하고 Settings의 Domains & Routes에서 `workers.dev`와 Preview URLs를 모두 끈다. CLI를 사용할 때는 지정 프로필·계정·Worker의 검증된 Build Output에서 `workersDev: false`와 `previewUrls: false`를 확인한 후 `cf workers triggers deploy --prebuilt`를 실행한다. Workflow나 Cron은 두지 않는다.
2. API의 `subdomain.enabled`와 `subdomain.previews_enabled`가 모두 `false`인지 확인한다. 프록시와 브라우저 자동 전환을 거치지 않고 외부에서 HTTP와 HTTPS의 `/` 및 `/offline-release.json`이 제품을 제공하지 않는지 확인한다. 전파 중 응답이 섞이면 차단을 재확인한다.
3. 실제 종료 시각을 JST로 기록하고 Free·유료 구독·청구 상태와 Worker 수를 다시 확인한다. 원복이 필요한 경우 차단을 확인한 다음에만 보존된 Original-A로 비공개 원복한다. 이전에 내려받은 오프라인 사본은 기기에 남을 수 있다. [Cloudflare 공개 경로 설정](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [버전 미리보기 설정](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/) · [실환경 배포 기록](DEV-17D_COMPLETION.md#2026-12-14-실환경-재검증)
