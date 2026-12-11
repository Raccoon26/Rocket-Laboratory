# WebAssembly와 CPU Worker

DEV-04는 기존 Rust 고정·적응 RK4 엔진을 브라우저의 전용 Worker에서 실행한다. 공개 검증 입력은 지수 증가, 조화진동, 상승 램프 사건의 등록된 합성 문제 세 가지다. 서버로 보내는 데이터는 없고 문제 식별자와 수치 설정만 Worker에 전달한다.

```mermaid
flowchart LR
    App["호스트와 검증 페이지"] --> Client["CpuWorker / CpuPool"]
    Client --> Protocol["CPU v2 메시지"]
    Protocol --> Worker["전용 Worker"]
    Worker --> Scalar["비공유 Scalar WASM"]
    Scalar --> Numerical["rocket_numerics · rocket_contracts · rocket_math"]
    Worker -. "검증된 배치에 선택 사용" .-> SIMD["비공유 f64x2 WASM"]
```

## 빌드 및 ABI

| 자산 | 용도 |
| --- | --- |
| `foundation.wasm` | DEV-01 호환 연결 점검 |
| `engine.wasm` | CPU f64 RK4, 사건·한도·오류·스냅샷, Scalar 합성 배치 |
| `kernel-simd.wasm` | 선택 f64x2 합성 배치, SIMD 검사를 요청할 때만 다운로드 |

`npm run build`는 세 파일을 동일 Cargo 타깃으로 빌드하고 Vite가 해시가 붙은 정적 자산으로 배치한다. `cpu-check.html`은 제품 UI와 분리된 검증 페이지다. WASM ABI 1은 숫자와 선형 메모리를 사용한다. Worker가 버전, 17개 f64 결과 슬롯, 제한된 UTF-8 오류를 복원한다. ABI 호출 후 새 메모리 뷰를 만들고 메모리 버퍼를 Worker 외부로 보내지 않는다. 구조화된 시간·상태는 기존 science-v1 계약으로 유지한다. 합성 상태에서 첫 성분과 도함수를 각각 m, m/s 표시축으로 투영하고 원래 두 계산 성분을 진단 값으로 보존한다. [Rust WASM 타깃](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html)

## 실행 및 메시지

| 상태 | 허용 전이 및 동작 |
| --- | --- |
| UNINITIALIZED | `init` → INITIALIZING, 첫 명령은 순번 1 |
| INITIALIZING | 초기화 성공 → READY, 실패 → FAILED, `close` |
| READY | `run` → RUNNING, `batch`는 READY에서 결과 반환, `close` |
| RUNNING | `pause` → PAUSED, `cancel` → CANCELLED, 계산·사건·오류 → COMPLETED 또는 FAILED, `close` |
| PAUSED | `resume` → RUNNING, `cancel` → CANCELLED, `close` |
| COMPLETED / CANCELLED / FAILED | 최종 상태 조회와 `close`, 종료 후 새 Worker 초기화 |
| DISPOSED | 새 Worker와 runId로 초기화 |

초기화 이후 Worker가 살아 있으면 `poll`과 `checkpoint`는 최근 승인 상태를 한 번 조회한다. 체크포인트에는 시간·순번·사건 정보·작업량과 오차 추정이 들어간다. 재개에 필요한 적응 제어 상태는 Worker 내부에 보존된다. 브라우저 재시작 후 복원하는 영속 체크포인트 형식은 DEV-14에 남긴다.

한 차례 실행은 최대 32개 시도를 수행하고 macrotask로 제어권을 반환한다. 사건 탐색도 엔진의 한도 안에서 실행한다. 설정·누적 한도·다음 제안 간격·승인 상태·이전 사건 값은 분할 경계에서 유지된다. 표준 취소는 경계에서 마지막 승인 상태를 반환한다. 강제 종료는 호스트가 검증해 받은 최신 스냅샷만 반환하며 `forced=true`를 표시한다. 일반 명령은 5초, RUNNING 상태는 30초 응답 감시를 둔다. 일시정지 중 실행 감시는 해제되고 재개 시작부터 다시 계산한다. 백그라운드 탭의 타이머 제한이나 OS 절전도 감시 만료를 일으킬 수 있다.

`protocolVersion=2`, 실행별 `runId`, 명령별 `commandId=c<seq>`를 사용한다. 요청과 응답은 독립적으로 단조 증가하는 순번을 가진다. 잘못된 전이나 중복·건너뛴 순번은 신뢰할 수 있는 현재 실행 봉투에 구조화 오류를 반환한다. 지원하지 않는 버전과 잘못된 봉투 또는 다른 실행의 메시지는 폐기한다. 호스트는 Worker 객체와 runId를 모두 확인하고 이전 또는 중복 응답을 무시한다. 기존 연결 점검 프로토콜과 science-v1 생성물은 유지된다. 최신 스냅샷은 관찰용이며 전체 이력은 DEV-14가 담당한다.

## CPU 경로 및 활성화 조건

| 경로 | 조건과 사용처 |
| --- | --- |
| Scalar Single Worker | 기본. 순차 RK4와 모든 합성 배치의 대체 경로. GPU, 교차 출처 격리, 공유 메모리 불필요 |
| SIMD Single Worker | opt-in 탐지, 짝수·홀수 참조와 Scalar 대조, 32,768행 이상에서 15% 이상의 커널 이점이 확인된 작업 |
| Scalar Multi-worker | 격리된 컨텍스트, SAB 노출, 논리 프로세서 3개 이상. 독립적인 32,768행 이상 배치에 최대 두 Worker |
| SIMD Multi-worker | 각 분할이 자체 SIMD 자격을 통과할 때 선택 가능한 경로. 전체 65,536행에서 두 분할의 SIMD 최소 크기 충족 |
| 공유 메모리 WASM 스레드 | SAB 및 공유 `WebAssembly.Memory` 프로브는 각각 기록한다. 실행 모듈은 모두 사유 메모리를 쓴다. |

합성 커널은 SoA 배열에 담긴 독립 좌표 쌍의 제곱합을 f64로 산출한다. SIMD는 두 행씩 계산하고 홀수 끝 행은 Scalar로 계산한다. 사전 검증에 실패하거나 빠르지 않으면 Scalar가 처리한다. Pool의 자동 선택은 별도의 정확성 비교와 전체 요청·복사·복원 시간에서 15% 이상의 단축이 관찰될 때 켜진다. 명시적 병렬 실행은 검증 페이지와 시험에서 비교용으로 사용할 수 있다. 병렬 작업 하나의 조각은 각 Worker 메시지에 연결되며 결과는 원래 순서로 병합된다. Pool을 종료하면 대기 작업을 실패로 정리하며 새 인스턴스 또는 재초기화로 복구한다. [Rust SIMD 문서](https://doc.rust-lang.org/core/arch/wasm32/index.html)

## 자원 및 격리

- 엔진 시도 최대 1,000,000, 우변 평가 최대 16,000,000, 사건 평가 최대 200,000. 호스트의 요청 슬롯 최대 4개와 배치 동시 실행 1개를 별도로 제한한다.
- 배치 크기는 1~65,536행이며 입력은 최대 1 MiB, 반환 버퍼는 최대 512 KiB다. Scalar 단일 요청은 독점 ArrayBuffer의 소유권을 넘기며 원래 뷰는 detach된다. Pool 분할 시 두 독립 버퍼를 복사해 전달하고 두 결과 버퍼를 한 번 이어붙인다.
- 각 WASM 모듈의 선형 메모리 상한은 16 MiB다. 배치 버퍼를 해제해도 high-water 선형 메모리는 축소되지 않으며 Worker 종료 후 모듈과 함께 반환된다. 계산 스냅샷은 마지막 승인 상태만 유지한다.
- 격리된 정적 호스트는 문서에 `Cross-Origin-Opener-Policy: same-origin`과 `Cross-Origin-Embedder-Policy: require-corp`를 제공한다. 검증 서버는 `cpu-check.html?isolated=1` 문서에 헤더를 적용하고 스크립트와 Worker 응답에 COEP를 제공한다. GitHub Pages형 기본 경로는 격리 없이 Scalar를 검증한다. [MDN 교차 출처 격리](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated) · [MDN 버퍼 이전](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)

정확성·시간·저장 공간 측정은 [DEV-04 완료 보고서](DEV-04_COMPLETION.md)에 기록한다. 순방향·매끄러운 비강성 IVP의 적용 범위는 [수치해석 엔진](NUMERICAL_ENGINE.md)을 따른다.

## DEV-04C CPU 실행기

합성 작업 관리자의 CPU 실행기는 기존 Worker·SIMD·Pool을 호출한다. 승인 근거가 없으면 단일 Scalar Worker를 쓴다. 작업 취소로 종료할 수 있는 관리자의 합성 CPU Worker는 기존 시뮬레이션 Worker와 독립적이다. [Compute Manager](COMPUTE_MANAGER.md)

## DEV-04D CPU 경로 검증

Scalar, 비교용 SIMD, 격리된 독립 Worker Pool을 f64 참조와 대조했다. Edge의 SIMD 옵션 Pool에서 한쪽만 SIMD를 쓰는 혼합 실행을 관측했고 Chrome에서는 Scalar Pool을 관측했다. 공유 메모리 WASM 스레드는 미구현이다. 기본 제품 경로는 단일 Scalar Worker다. [측정 및 자원](DEV-04D_COMPLETION.md)

## DEV-05 교육 실행

기존 ABI 1의 등록 문제 번호에 3~8을 추가했다. 기존 17개 f64 진행 요약과 기존 v2 Worker 명령을 보존한다. 교육 상태는 별도 ABI 읽기에서 최대 4 KiB의 검증된 JSON으로 전달한다. 같은 WASM에서 합성 또는 교육 중 하나의 실행 슬롯만 활성화된다. 일시정지·취소·작업량 제한은 기존 분할 실행을 사용한다. 모듈의 최대 선형 메모리는 16 MiB다. [실제 Worker 검증](DEV-05_COMPLETION.md)

## DEV-06 유휴 Worker 환경 조회

`CpuWorker.queryEnvironment`는 초기화된 READY 상태에서 한 건을 요청하며 실행 중에는 거부한다. 입력 JSON 8 KiB, 출력 4 KiB를 제한한다. 독립 WASM 조회는 입력을 사용 후 지우며 Worker 종료 시 ABI 버퍼를 해제한다. 출력 바이트·선형 메모리·ABI 실행 시간을 제공하며 적분·결과 스냅샷 발행을 호출하지 않는다. 전체 Worker 요청 시간은 호출 측 계측이다. [검증과 측정](DEV-06_COMPLETION.md)

## DEV-08 소비와 수명 주기

Canvas 검토는 CPU Worker의 검증된 스냅샷을 폴링 요청 한 개씩 읽고 끝난 뒤 종료한다. 화면 프레임 예약과 폴링을 독립적으로 관리하며 화면 해제 시 Consumer와 Worker를 정리한다. [2D 경계](RENDER_2D.md)
