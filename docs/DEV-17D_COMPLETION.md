# DEV-17D 실제 검증 환경 판정

**DEV-17D READY_WITH_LIMITATIONS · M1 RELEASE_BLOCKED**. 2026-12-14 JST 실제 Cloudflare 주소에서 Secure-A와 Secure-B의 HTTP→HTTPS 전환, 정적 자산과 브라우저 검증, 오프라인 갱신 및 Secure-A 원복을 확인했다. 기기별 시험용 주소에는 Secure-A를 제공하며 버전 미리보기는 꺼져 있다. 승인된 최대 종료 시각은 **2026-12-28 00:21:01.237 JST**다. 개발 PC의 Windows Chromium 표본이며 실제 저사양 PC·모바일·Safari·화면 낭독기와 정식 공개 조건은 미완료다. [검증 주소](https://rocket-laboratory-validation.rocket-laboratory.workers.dev) · [시험 절차](DEV-17D_PREPARATION.md#실기기-체크리스트와-결과-양식) · [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)

## 2026-12-14 실환경 재검증

사용자가 기존 검증 Worker 1개에 HTTPS 전환 코드와 Static Assets를 적용하는 Free 공개 시험을 승인했다. 승인 기준 `2bbb40ed0aef5efb256a896b54020d16a29f3914`의 후보와 제품 `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720`을 사용했다. 지정 프로필 `rocket-laboratory`에서 계정 일치, `Workers Scripts Write`, 구독 0건, 기존 Worker 1개와 공개·미리보기 비활성을 확인했다. Cloudflare 공식 `cf` 1.1.0의 prebuilt dry run으로 두 버전을 검증하고 유일한 바인딩 `ASSETS`, `runWorkerFirst: true`, 로그·호출 로그·트레이스 비활성 및 쿼리 기록 제외를 대조했다. Secure-A와 B의 모듈 SHA-256은 모두 `501f157e4aa91f78c97ab00d4d5525fd56d72718d985918382d560199438f86e`다. [사용자 재활성화 승인](https://github.com/Raccoon26/Rocket-Laboratory/pull/56#issuecomment-7674789731) · [Cloudflare CLI](https://developers.cloudflare.com/cf/projects/)

| 환경 | 버전 ID | 배포 ID |
| --- | --- | --- |
| Original-A, 비공개 보존 | `8b08db44-f2c7-459e-a920-9a952ed04e9e` | `caf40646-1e7b-4478-8ced-aeab0b410a8e` |
| Secure-A 최초 비공개 배포 | `cd10cecd-90f9-4b92-9fda-0d78fedac862` | `4ad02f9f-137c-4150-b10c-84a748de8d9b` |
| Secure-B 최초 전환 | `7f8a15a2-d242-42bf-b0c3-32c8ace9d35a` | `ed9fadbc-7be4-4e91-84e4-d03d753f11bc` |
| Secure-A 비공개 복구 | `cd10cecd-90f9-4b92-9fda-0d78fedac862` | `ca5821b5-1de8-4119-99d8-101454699bcb` |
| Secure-B 실검증 | `7f8a15a2-d242-42bf-b0c3-32c8ace9d35a` | `ebc6319f-008d-45c1-bdd2-b98dcb0de697` |
| Secure-A 최종 원복 **현재 제공 버전** | `cd10cecd-90f9-4b92-9fda-0d78fedac862` | `119c3ac9-8d18-4ed2-a057-50f42c1fe352` |

첫 Secure-B 배포 직후 HTTPS 루트의 바이트가 B와 달라 공개 경로와 미리보기를 비활성화했다. **00:24:51 JST**에 공개 플래그 두 개와 외부 HTTP·HTTPS 및 manifest의 404를 확인한 뒤 Secure-A를 비공개 복구했다. 첫 재활성화에서는 자산 HEAD 1건이 308 대신 404를 반환해 **00:27:05 JST**에 다시 닫았다. 두 구간 모두 제품 파일의 평문 전송을 관찰하지 않았다. 최종 재활성화는 **00:27:48 JST**에 확인했다. 공개 전환이나 버전 변경 이후 루트·manifest가 모두 기대 버전이고 HTTP GET·HEAD가 308인 표본 세 번이 연속 확인된 뒤 다음 시험을 진행했다. 두 번째 B 전환에서 약 2초 뒤에도 A가 응답했고 최종 원복 중에는 한 표본에서 루트 A와 manifest B가 섞였다. 동일 관측 지점의 응답이 수렴한 뒤 세 번의 전체 시험을 완료했다. 이 결과는 실제 전파 과도기를 보여준다. [Cloudflare 배포 전파](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/)

### 전송 및 자산

- 직접 평문 HTTP를 보낸 `curl.exe -q --noproxy '*' --proto '=http'`와 프록시를 쓰지 않는 Node HTTP 클라이언트를 사용했다. A·B·최종 A에서 각각 **92개 경로 GET·HEAD 184건과 추가 3건**이 동일 호스트로 본문 없는 `308`을 반환했다. 경로를 보존했고 `//` 경로도 외부 호스트로 전환되지 않았다. HTTP·HTTPS에 위조 `X-Forwarded-Proto`, `X-Forwarded-Host`, `CF-Visitor`를 넣어도 정상 308과 HTTPS 자산 응답을 유지했다. 실제 Cloudflare에서 `request.url` 스킴에 따라 구분되는 동작을 검증했다.
- 신뢰 체인 및 호스트명이 일치하는 인증서로 TLS 1.3에 접속했다. 발급자는 YE2, 당시 인증서 유효기간 종료는 2027-03-13 21:16:24 JST다. 세 번 모두 `/`는 `index.html`로 내부 매핑됐다. 78개 HTTPS 자산의 상태·MIME·크기·SHA-256·캐시 계약을 확인했다. 필수 68개를 포함한 78개 자산 리다이렉트는 0건, 미등록·비공개 경로 13개는 제품 HTML 없는 404였다.
- CSP의 `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, Permissions-Policy, Cache-Control, `X-Robots-Tag: noindex, nofollow`를 확인했다. 실제 브라우저 교차 출처 프레임 삽입이 차단됐다. [자산 집합과 파일별 증거](DEV-17D_VALIDATION_ENVIRONMENT.md#실환경-secure-a와-secure-b-응답)

### 브라우저와 오프라인

Windows의 실제 주소에서 Headless Chromium 160으로 홈, 5개 언어, 다크·라이트, 조립·실행 취소, 시설 편집과 가상 관제, 독립 CPU Worker·WASM 실험, 그래프·표, 합성 프로젝트 저장·복원과 기록 재생을 확인했다. PNG 44,751 B, CSV 17,624 B, VP8 WebM 38,131 B와 인쇄 호출을 확인했다. 프린터·PDF와 다른 브라우저의 코덱은 별도다. 앱에서 관찰한 CSP 위반 및 외부 앱 요청은 0건이었다.

실제 HTTPS에서 Service Worker scope `/`로 필수 68개를 준비했다. 열린 A 탭을 보존하면서 B를 감지하고 검증 및 적용했다. 브라우저 프로세스를 종료한 뒤 같은 프로필에서 오프라인으로 홈·자료실·기록을 열었다. Secure-A 호스트 원복 뒤 앱의 검증된 이전 버전으로 복원했다. B와 복원된 A에서 같은 합성 프로젝트의 저장 상태를 확인했고, 내보낸 `.rlflight`에서 과학 실험 기록을 읽어 원래 기록(마지막 순번 75)과 모든 필드가 일치함을 확인했다. 공개 실패 주입은 하지 않았고 격리 시험의 기존 증거를 사용했다. [로컬 검증 및 실패 경계](DEV-17D_VALIDATION_ENVIRONMENT.md#https-전환-후보의-로컬-검증)

신규 주소는 프래그먼트이며 브라우저가 식별자를 네트워크에 보내지 않았다. 합성 구형 HTTP 주소를 시험했을 때 Worker의 308 `Location`이 `project` 쿼리를 프래그먼트로 옮겼다. 최초 HTTP 요청에 이미 든 쿼리는 평문 노출 가능성이 남는다. HTTPS 구형 주소는 서버 요청 1건 이후 브라우저가 프래그먼트로 교체했다. 시험에서 Referer 전송은 없었다. `Report-To`와 `NEL`은 실제 두 응답에 있었고, 별도 Chromium CDP 표본에서 보고 등록·갱신, 엔드포인트 변경, 리포트 네트워크 전송이 관찰되지 않았다. 이 표본 밖 브라우저의 네트워크 오류 보고 동작은 미검증이다. [개인정보 및 호스트 보고 경계](SECURITY_PRIVACY.md)

### 사용량, 성능 및 잔여 조건

- Workers Free, 월 고정비 ¥0 목표, 유료 구독 0건과 청구서 0건을 대조했다. 과금 사용량 화면은 `No data`여서 사용량 0 또는 최종 청구 확정으로 해석하지 않는다. 대시보드 최근 24시간 표본은 Worker 호출 약 1,350건, CPU 중앙값 370 µs, 요청 처리 중앙값 1 ms, 오류와 CPU 한도 초과 0건이었다. 모든 엣지 네트워크 요청을 Free 계정의 100,000회/일(UTC 00:00 초기화) 및 호출당 CPU 10 ms 한도가 적용되는 코드 경로로 보낸다. 실제 한도 소진을 유도하지 않았다. 코드 우선 요청의 한도 소진 동작은 공식 문서의 429이며 정적 파일이 대신 노출되지 않는다. [Cloudflare Free 한도](https://developers.cloudflare.com/workers/platform/limits/) · [정적 자산 요금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Worker 계측](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
- 개발 PC는 Windows 10 Pro, Ryzen 7 4800H 16논리 CPU, RAM 39.87 GiB이며 Chromium에서 GPU 사용을 껐다. 단일 동선의 경과 시간은 홈 357.01 ms, 단 추가→실행 취소 활성 343.16 ms, 실험 완료 232.02 ms, A 오프라인 준비 2,936.80 ms, B 준비 3,388.09 ms, 오프라인 재시작 탐색 394.06 ms였다. 브라우저에서 첫 홈 요청 17건, 오프라인 준비 요청 70건을 관찰했다. 이 수치의 표본은 1회이며 기존 DEV-17C CPU 제한 p95 115.32 ms와 합산 RSS 470.61 MiB의 미충족 상태를 유지한다.
- 4 GiB급 및 8 GiB/iGPU PC, Android Chrome, iPhone·iPad·macOS Safari와 Narrator·NVDA·VoiceOver·TalkBack의 실제 발화는 미검증이다. 설치형 이용료 무료 및 계정·서버 계산·서버 저장·온라인 라이선스·원격 종료·구독이 필수가 아닌 오프라인 원칙을 유지한다. GitHub Pages, 정식 운영 Worker 및 릴리스는 그대로 미사용이다. 사용자 공개 승인과 운영·실기기·접근성·성능 게이트를 남겨 두며 DEV-26·DEV-18은 착수 전이다. [공개 조건](M1_RELEASE_CHECKLIST.md) · [사용자 직접 시험 절차](DEV-17D_PREPARATION.md#실기기-체크리스트와-결과-양식) · [수동 종료 절차](DEV-17D_ACTIVATION_APPROVAL.md#수동-종료와-원복)

### 문서 검증과 정리

제품·전송 후보 코드는 변경하지 않았다. 기존 제품의 504개 기본 회귀와 개발 PC 2시간 시험은 원래 제품 커밋의 증거를 사용했다. 실제 배포 게이트와 변경 경계, 변경 문서의 로컬 링크 34개, 129개 요구사항, DEV 식별자 49개, 승인 디자인 90개와 체크섬 기록 120개, Git 공백을 확인했다. Foundation CI 결과는 Draft PR에서 추적한다. [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)

| 동일 측정 범위 | 정리 전 파일 / 바이트 | 정리 후 파일 / 바이트 |
| --- | ---: | ---: |
| 현재 실환경 Build Output·합성 시험 자료와 브라우저 테스트 프로필 | 1,209 / 44,001,106 B | 1,209 / 44,001,106 B |
| 이번 작업의 임시 CLI 스크립트 | 1 / 12,676 B | 1 / 12,676 B |
| Rust target·증분 캐시, 병합 후 정리 범위 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

이번 작업의 임시 경로 삭제는 실행 정책에서 거부돼 확보 용량은 0 B다. 이전 차단 경로, 사용자 파일·브라우저 프로필, 인증, 도구 및 의존성은 보존했다. Rust는 main 병합 및 동기화 이후 정리한다.

## 2026-12-13 정적 전용 배포 실패 기록

당시 판정은 **BLOCKED**였다. 승인된 정적 A를 Cloudflare에 배포해 HTTPS 자산과 헤더 일치를 확인했으나 평문 HTTP가 제품 HTML을 `200 OK`로 반환했다. 사용자 시험 시작 전에 `workers.dev`와 버전 미리보기를 비활성화했다. 이 정적 전용 시험 기록은 Secure-A 재활성화 기간과 별개다. [최초 사용자 승인](https://github.com/Raccoon26/Rocket-Laboratory/pull/56#issuecomment-7673998161)

## 계정과 배포

| 확인 항목 | 결과 |
| --- | --- |
| 승인 | 2026-12-13 JST 사용자 원문 “해줘”. 지정 계정의 Free, 공개 정적 검증 Worker 1개, 최대 14일, 합성 자료, 수동 배포 및 종료 |
| 계정 | `Rocket-Laboratory`, 로컬 고정 ID와 실제 응답 일치. `rocket-laboratory` 프로필에 지정 계정 1개만 노출 |
| 권한 | `cf` 1.1.0. 처음 일반 Workers 쓰기 권한의 배포는 접근 거부. `Workers Scripts Write`로 다시 승인받아 계정·Workers·청구 읽기와 스크립트 쓰기를 확인한 뒤 배포. 다른 계정이나 권한은 변경 범위 밖 |
| 호스트 | `https://rocket-laboratory-validation.rocket-laboratory.workers.dev`는 **비활성**. 인증서와 정적 파일을 시험할 때만 열었다. |
| 제품 / 사전 준비 | `8f1c6b76eb9b2bcda10de480ab2b0cfb7d234720` / `2cbcc2090fd70568109040f393ea8c5394fa3c5f` |
| 제품 A | 전체 파일 78개, 1,708,485 B. 필수 68개, gzip 551,527 B. 집합 SHA-256 `c5ec1cd565126874a1a20399a2652faa1742b8ea1570e3058f3a99253a8e787e` |
| Cloudflare 배포 / 버전 | 배포 `caf40646-1e7b-4478-8ced-aeab0b410a8e`, A `8b08db44-f2c7-459e-a920-9a952ed04e9e`. B는 로컬 준비만 완료. |
| 기간 | 배포 직전 2026-12-13 23:32:58 JST 기준으로 최대 종료 2026-12-27 23:32:58 JST를 확정했다. 실제 배포 기록은 2026-12-13 23:33:03 JST다. 2026-12-13 23:35:49 JST까지 외부 차단을 확인해 조기 종료했다. |
| 종료 | 전용 프로필과 Worker 이름·계정 검증 후 `workersDev: false`, `previewUrls: false`인 사전 검증 설정으로 `cf workers triggers deploy --prebuilt`를 실행했다. API의 `subdomain.enabled`와 `subdomain.previews_enabled`가 모두 `false`이고 외부 HTTP·HTTPS·manifest 요청은 404였다. Worker 1개와 A 버전은 계정에 보존했다. |
| 비용 | 전후 대시보드에서 Workers Free $0, CLI 구독 0건, 대시보드 청구서 0건. 과금 사용량은 `No data`였다. 코드 실행 요청 집계와 청구 반영 지연은 미확인이다. |

계정·저장소·제품 코드를 재구성하지 않았다. 배포용 파일 디렉터리는 manifest가 열거한 제품 자산과 두 개의 호스트 메타파일만 포함했다. 기존 추적 설정은 `workersDev: false`를 유지하며, 활성화 승인 범위에서만 로컬 사본의 해당 설정을 바꿨다. 조기 종료 이후 새 승인과 조건 확인 없이 공개 경로를 다시 설정하지 않는다. 내려받은 사본이 있는 경우 사용자의 오프라인 캐시에는 남을 수 있다. [확정 승인서](DEV-17D_ACTIVATION_APPROVAL.md)

## 실제 HTTPS 검증과 차단 근거

- 인증서는 대상 호스트와 일치했고 TLS 1.3으로 접속했다. `/`는 `index.html`과 같은 바이트로 내부 200 응답이었다. 기존 `.html`과 모든 파일 78개는 직접 HTTPS 200이며 리다이렉트 0건, 실제 응답 MIME·크기·SHA-256·캐시 정책이 일치했다. 누락 경로 13개와 설정 메타파일 경로는 대체 HTML 없이 404였다. [실제 파일별 증거](DEV-17D_VALIDATION_ENVIRONMENT.md#실제-https-응답)
- HTTPS 응답이 CSP와 `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `no-referrer`, `nosniff`, Permissions-Policy 및 `noindex, nofollow`를 보냈다. 실제 브라우저 프레임 삽입 차단과 CSP 콘솔은 이번 단계에서 미시험이다.
- `curl`과 Node에서 평문 HTTP 루트가 `Location` 헤더 없이 `200 OK`로 제품 HTML을 반환했다. 브라우저의 HTTPS 우선 기능과 HTTPS 주소 안내만으로 첫 평문 요청을 막을 수 없다. 정적 `_redirects` 소스는 경로를 다루며 스킴 조건을 지원하는 설정을 확인하지 못했다. `Always Use HTTPS`는 사용자 관리 영역의 설정이고 이 기본 주소는 Cloudflare 관리 영역이다. [정적 리다이렉트](https://developers.cloudflare.com/workers/static-assets/redirects/) · [workers.dev 정책](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)
- Miniflare와 달리 실제 Cloudflare 응답은 `CF-Cache-Status`, `Report-To` 및 `NEL`을 추가했다. 이는 호스트의 응답 헤더 관찰이며 브라우저에서 수집되는 리포트나 외부 요청을 실측한 결과는 아니다. 새 주소 프래그먼트와 기존 쿼리의 최초 요청 차이는 기존 합성 로컬 증거를 유지한다. [개인정보 경계](SECURITY_PRIVACY.md#dev-17d-실제-출처의-검증-계획)

## 미실행 항목과 재개 조건

HTTP 전환 실패로 실사용 브라우저 시험, 실제 오프라인 재시작, 실환경 B 갱신 및 A 원복, 실사용 동선의 성능, 모바일·저사양 PC 및 화면 낭독기 시험을 진행하지 않았다. 로컬 A/B와 합성 실험 기록 보존 증거는 유지한다. Cloudflare 루트 환경의 자산 검증과 기존 Windows Chromium Pages 하위 경로 재시작 시간 초과를 별도 추적한다. [로컬 증거](DEV-17D_VALIDATION_ENVIRONMENT.md) · [실기기 양식](DEV-17D_PREPARATION.md#실기기-체크리스트와-결과-양식) · [화면 낭독기 양식](DEV-17D_PREPARATION.md#화면-낭독기-발화-확인)

다시 열기 전 승인 범위에서 호스트가 평문 HTTP를 HTTPS로 전환할 수 있는지 확인하고 같은 자산 경로·헤더·SHA-256 및 종료 절차를 다시 검증한다. 호스트나 서버 코드 범위가 달라지면 변경된 구성을 사용자 승인에 올린다. 기기를 확보하면 승인된 주소에서 합성 예제로 언어·테마, 조립·가상 관제, 독립 실험, 그래프·표, 저장·복원, 오프라인 재실행 및 출력을 확인한다. 현재 검증 주소는 사용자 시험용으로 제공하지 않는다.

DEV-17C의 CPU 제한 입력 p95 115.32 ms와 합산 RSS 증가 470.61 MiB는 기존 목표를 초과한다. 실제 DOM 반영 p95 19.20 ms, Event Timing p95 48 ms, 전용 작업 집합 증가 257.31 MiB와 구분한다. 요구사항 129개, DEV 식별자 49개, 기본 회귀 504개 증거, 다섯 언어별 1,242개 키, 승인 PNG 90장과 CPU f64·저장 계약을 보존했다. 기존 유효성 분류 `UNVERIFIED` 26개, `LIMITED` 7개, 제품 GPU 승인 0개를 유지했다. [DEV-17C 검증](DEV-17C_COMPLETION.md) · [공개 체크리스트](M1_RELEASE_CHECKLIST.md)

## 검증과 작업 공간

파일·배포 증거, 문서 링크, 변경 경계 및 Git 공백을 점검했다. 이 작업의 제품 코드, 디자인, 의존성, 자동 배포 워크플로 및 과학 엔진 변경은 0건이다. 제품 기준의 504개 로컬 회귀와 2시간 시험을 다시 실행할 필요가 없었다. GitHub Foundation은 원래 검증 경로를 사용하며, PR의 현재 HEAD에서 결과를 확인한다. [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)

| 같은 경로의 정리 | 전 파일 / 바이트 | 후 파일 / 바이트 |
| --- | ---: | ---: |
| 배포 명령용 작업 전용 임시 스크립트 | 1 / 10,360 B | 0 / 0 B |
| `.tmp/rl-dev17d-live` 배포 준비 및 HTTP 시험 디렉터리 | 494 / 10,290,715 B | 494 / 10,290,715 B |
| 이전 CLI 임시 경로와 도구 다운로드 캐시 | 228 / 142,990,921 B | 228 / 142,990,921 B |
| 이전 브라우저 테스트 프로필 3개 | 907 / 55,900,201 B | 907 / 55,900,201 B |
| Rust target 및 증분 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

작업 전용 파일 1개·10,360 B를 정리했다. 새 배포 검증 디렉터리의 표준 재귀 삭제는 실행 정책에 의해 차단됐다. 이전 차단 경로, 설치된 도구·의존성, 사용자 프로필·프로젝트와 전용 인증을 보존했다. Rust 캐시는 main 병합·동기화 뒤 정리 대상이다.

## HTTPS 강제 전환 보완

**로컬 후보 검증 완료 · DEV-17D BLOCKED · M1 RELEASE_BLOCKED.** 지정 계정에 읽기 전용으로 조회한 결과 공개 주소·버전 미리보기는 모두 비활성이며 기존 A `8b08db44-f2c7-459e-a920-9a952ed04e9e`가 보존돼 있다. 브라우저를 거치지 않고 `curl` 기본 설정과 프록시를 제외한 요청에서도 비활성 주소의 HTTP·HTTPS가 404였다.

기존 `workers.dev` 정적 구성이 HTTP를 별도로 분기하지 않아 평문 요청도 HTTPS와 동일한 제품 파일로 내부 매핑됐다. `_redirects`는 스킴 조건을 지원하는 설정이 확인되지 않았고 `Always Use HTTPS`는 사용자가 관리하는 영역의 설정이다. 현재 주소에서는 경량 Worker + Static Assets를 한시적 검증 후보로 삼았다. 운영에 사용할 수 있는 기존 관리 도메인이 확보되면 영역에서 HTTPS를 강제하는 정적 전용 방식에 우선순위를 둔다. [네 가지 방식과 비용 비교](DEPLOYMENT.md#dev-17d-https-전환-방식-비교)

`cf` dry run, Miniflare의 HTTP·HTTPS, Chromium 루프백 TLS에서 검증했다. 92개 경로의 GET·HEAD를 합한 184개 HTTP 응답은 본문 없는 308이었고, 추가 4개에서 호스트·헤더 위조, 경로, 이전 쿼리 및 HTTPS 직접 진입을 확인했다. HTTPS는 기존 헤더와 78개 파일의 SHA-256을 유지했다. 오프라인 필수 자산 68개, CPU Worker와 WASM, 브라우저 재시작·합성 프로젝트→A/B 갱신·원복, 파일 출력을 확인했다. 기존 정적 모드 회귀, ESLint, TypeScript, 문서·설계 체크섬과 Git 공백도 확인했다. 제품 테스트·과학·디자인·현지화·로드맵은 기존 기준과 같다. [세부 시험 및 요청량](DEV-17D_VALIDATION_ENVIRONMENT.md#https-전환-후보의-로컬-검증)

후보의 모든 네트워크 요청은 Worker를 호출한다. Free에서는 계정 하루 100,000회와 호출당 CPU 10 ms가 적용된다. 초기 방문 18건, 오프라인 준비 70건, 일반 리로드 표본 2건을 로컬에서 관찰했다. 운영 Cloudflare 한도·CPU·청구는 후보 활성화 뒤 검증할 항목이다. 요금제, 트래픽, 라우팅과 로그 범위가 바뀌므로 [수정된 활성화 승인안](DEV-17D_ACTIVATION_APPROVAL.md#https-전환-후보-재활성화-승인안)에 따라 새 사용자 승인과 실제 주소 검증이 필요하다.

| 같은 경로의 정리 | 전 파일 / 바이트 | 후 파일 / 바이트 |
| --- | ---: | ---: |
| 최종 HTTPS 후보 시험용 Build Output·인증서·브라우저 프로필 및 JSON | 617 / 19,813,724 B | 0 / 0 B |
| 기존 정적 모드 회귀 디렉터리 및 JSON | 612 / 19,790,359 B | 0 / 0 B |
| 이전 배포 디렉터리 `.tmp/rl-dev17d-live` | 494 / 10,290,715 B | 494 / 10,290,715 B |
| 이전 CLI 임시 경로와 도구 다운로드 캐시 | 228 / 142,990,921 B | 228 / 142,990,921 B |
| 이전 브라우저 시험 프로필 3개 | 907 / 55,900,201 B | 907 / 55,900,201 B |
| Rust target 및 증분 | 2,652 / 644,626,825 B | 2,652 / 644,626,825 B |

최종 두 시험 범위에서 1,229개·39,604,083 B를 정리했다. 기존 삭제 차단 경로에는 다시 삭제를 시도하지 않았다. 설치 도구, 사용자 자료, 전용 인증 및 Rust 캐시를 보존했다. GitHub Foundation과 Artifact 수는 PR의 보완 커밋에서 추적한다. [Draft PR #56](https://github.com/Raccoon26/Rocket-Laboratory/pull/56)
