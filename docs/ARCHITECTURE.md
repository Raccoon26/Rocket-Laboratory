# 전체 아키텍처

## 릴리스 기준 구조

```text
apps/web/                   화면 · 브라우저 부팅 · PWA · 라우팅
packages/contracts/         메시지 · 입력 정의 · 파일 포맷 · 기능 계약
packages/sim-worker/        실행 제어 · 기록 전송 · WASM 연결 · 기능 감지
crates/{math,physics,wasm}/  단위·수학 · 모델/솔버 · 얇은 호스트 바인딩
packages/compute-gpu/       선택 WebGPU 계산 · 모델별 적격성 확인
packages/render-{2d,3d}/    공통 스냅샷 소비 · 각 모드 자산
packages/{analysis,storage,export,i18n}/
tests/{fixtures,browser,science}/
docs/                       설계 · 게이트 · 검증 증거
.github/workflows/          검증 CI · 정적 배포는 후속 DEV
```

DEV-01에서 디렉터리와 기반 도구를 만들었다. 모듈별 제품 기능은 해당 후속 DEV에서 구현한다.

```mermaid
flowchart LR
  UI[React 화면] -->|명령과 설정| W[Simulation Worker]
  W --> CPU[Rust WASM CPU]
  W <-->|검증된 병렬 작업| GPU[선택 WebGPU]
  W -->|불변 스냅샷| R[Canvas 2D 또는 지연 로딩 3D]
  W -->|기록 청크와 이벤트| S[로컬 Writer]
  S --> D[(IndexedDB · 선택 OPFS)]
  D --> A[분석 · 재생 · 로컬 영상 내보내기]
  P[정적 자산 · Service Worker] --> UI
```

## 계약 및 상태 경계

UI와 Worker는 버전, runId, 단조 증가 seq, 명령 ID 및 구조화 오류를 공유한다. 명령은 Init, Start, Pause, Resume, Cancel, Subscribe, Checkpoint로 구분한다. 프리플라이트는 입력·모델·환경·seed·버전을 고정한다. 새 runId에서 시작하며 이전 런 메시지는 폐기한다. 중복 명령은 같은 상태 전이로 합류한다. 권위 상태·시간·이벤트는 Worker만 갱신한다. requestAnimationFrame과 UI 렌더 속도는 물리 시계를 변경하지 않는다.

Renderer는 초기화, 스냅샷 구독, resize, 카메라 적용, draw 및 dispose 계약을 공유한다. UI는 최신 표시 프레임을 합칠 수 있다. Writer에는 순서 있는 기록 스트림과 backpressure를 적용한다. Typed Array를 이동할 때 표시·저장에 소비되는 버퍼의 소유권을 분리하고 최고 대기량을 제한한다. Shutdown과 GPU 오류는 관련 자원을 취소·반환한다.

| 소유권 | 문서 |
| --- | --- |
| 물리 상태·모델·수치해석 | [엔진](PHYSICS_ENGINE.md), [모델 등록부](PHYSICS_MODEL_REGISTRY.md), [과학 검증](SCIENTIFIC_VALIDATION.md) |
| 계산·기기 자원 | [CPU·GPU](CPU_GPU_ARCHITECTURE.md), [저사양](LOW_SPEC_SUPPORT.md), [성능 예산](PERFORMANCE_BUDGET.md) |
| 표시·프리셋·조작 | [렌더링](RENDERING_ARCHITECTURE.md), [기체](VEHICLE_CUSTOMIZATION.md), [비행 연출](FLIGHT_VISUALIZATION.md), [카메라](CAMERA_SYSTEM.md), [화면](UI_UX_DESIGN.md), [토큰](DESIGN_SYSTEM.md) |
| 로컬 분석·저장·내보내기 | [데이터](DATA_ARCHITECTURE.md), [녹화](RECORDING_EXPORT.md) |
| 릴리스·언어·신뢰 | [호환성](BROWSER_COMPATIBILITY.md), [오프라인](OFFLINE_ARCHITECTURE.md), [보안](SECURITY_PRIVACY.md), [배포](DEPLOYMENT.md), [현지화](LOCALIZATION.md), [라이선스](LICENSES.md), [테스트](TEST_STRATEGY.md) |

## DEV-01 구현 경계

`apps/web`은 `i18n`의 상태 문자열을 사용하며 점검 액션에서만 `sim-worker`를 가져온다. `sim-worker`는 `contracts`의 합성 fixture 계약과 `crates/wasm`의 생성 WASM을 사용한다. 이 경로에 GPU·렌더러·외부 네트워크는 필요하지 않다. lint는 CPU 기반 패키지에서 GPU·렌더러·상위 웹 앱의 직접 가져오기를 막는다.

`crates/math`와 `crates/physics`에는 소유권 경계만 설정했다. 후속 의존 방향은 WASM 어댑터 → Physics → Math다. renderer·storage·analysis·export는 공통 계약/기록만 소비하며 역방향 의존을 추가하지 않는다. 구현 전 패키지에는 경계 README만 있다. `tests/{fixtures,browser,science}`, `scripts`, `.github/workflows`를 두었다. [개발 환경](DEVELOPMENT_SETUP.md)

## DEV-02 구현 경계

`crates/math`는 의존성 없는 CPU f64 수학·SI 연산을 제공한다. `crates/contracts`와 `packages/contracts`가 하나의 구조 명세·단위표를 공유한다. Rust 계약은 math의 수치 경계를 사용하며 TypeScript의 wire 경계는 WASM이나 브라우저 렌더러 없이 실행된다. 기존 브라우저 smoke 모듈은 계속 기본 export를 사용한다. Renderer는 공통 3D 스냅샷을 읽는 방향으로 연결한다. [공통 과학 계약](SCIENCE_CONTRACT.md)

## DEV-03 수치해석

`crates/numerics`가 CPU f64 적분과 오차·수렴 진단, 범위·사건·작업량 검사 및 취소 경계를 소유한다. math 및 contracts를 사용하고 모델 콜백은 호출자가 제공한다. `crates/physics`에는 이후 검증할 물리 모델의 책임을 둔다. 공통 시간, 물리 상태의 외부 매핑과 Worker의 스케줄링 경계는 분리한다. [수치해석 엔진](NUMERICAL_ENGINE.md)

## DEV-04 브라우저 실행 경계

`packages/sim-worker/cpu`는 전용 Worker 생성과 CPU v2 명령을 관리한다. Worker에서 `crates/wasm`의 비공유 메모리 ABI를 통해 `crates/numerics`를 호출한다. 호스트는 요청형 최신 스냅샷과 최종 결과를 수신한다. DEV-04에서 동일 실행의 중복 명령은 재실행 없이 구조화 순번 오류를 반환한다. 오류나 종료 후에는 새 Worker 세대를 생성한다. [실행 상태와 모듈 경계](WASM_WORKER_ARCHITECTURE.md)

## DEV-04A 선택 장치 경계

`packages/compute-gpu`는 WebGPU 어댑터·장치·합성 점검·수명 주기를 담당한다. 검증 진입점에서 요청할 때 가져오며 전용 GPU 검증 Worker의 수명은 CPU Worker와 분리한다. GPU 모듈은 과학 상태와 모델별 실행 경로를 변경하지 않는다. [WebGPU 실행 기반](WEBGPU_FOUNDATION.md)

## DEV-04B 합성 GPU 계산

검증 페이지에서만 선택 청크를 로드해 전용 Worker의 `GpuCompute`를 호출한다. 장치와 세대는 기존 `GpuRuntime`에서 얻고, WGSL 등록부·f32 변환·버퍼·파이프라인·f64 비교는 계산 모듈이 담당한다. 합성 진단의 CPU 대체는 명시적으로 주입한 함수에서 한 번만 수행한다. [GPU 계산 경계](GPU_COMPUTE.md)

## DEV-04C 합성 디스패처

`packages/compute-manager`가 승인·적격성·입력 소유권·제한 큐·실행기·검증·단일 결과 확정을 조율한다. CPU와 GPU 실행기는 독립적이며 CPU 권위 시뮬레이션과 워커 계약은 기존 모듈이 관리한다. [Compute Manager](COMPUTE_MANAGER.md)

## DEV-04D 적격성 경계

관리자는 동일 환경의 범위별 정확성 자료와 만료되는 전체 시간 증거를 확인한다. 제품 팩터리의 가속 레지스트리는 비어 있다. CPU 모듈과 수치해석의 GPU 의존성 없이 검증 페이지에서 합성 GPU와 Hybrid를 실행한다. [적격성](COMPUTE_ELIGIBILITY.md)

## DEV-05 교육 모델

`crates/physics`가 수학·과학 계약·수치해석을 사용해 등록된 독립 모델을 실행한다. 브라우저의 CPU WASM 모듈은 같은 Rust 모델의 마지막 승인 상태를 science-v1로 내보낸다. 교육 연산 경로는 WebGPU 또는 표시 계층에 의존하지 않는다. [모델 경계](CLASSICAL_PHYSICS.md)

## DEV-06 독립 환경 조회

`rocket_physics::environment`는 `rocket_math`와 `rocket_contracts`의 SI·좌표·상대시간을 사용한다. CPU Worker가 유휴 상태일 때 별도의 고정 길이 WASM 입력과 제한된 응답으로 조회한다. 수치 적분 상태, `ScienceState`, GPU 관리자 및 렌더러로의 의존성을 추가하지 않았다. [환경 모델 및 입력 범위](ENVIRONMENT_PHYSICS.md)

## DEV-07 사용자 입력 경계

React 편집본, 지역별 파싱, canonical `InputSnapshot`, CPU v2 Worker와 Rust 등록부를 단계별로 분리한다. 환경 조회와 교육용 적분은 각각 기존 진입점에서 동일 스냅샷을 재검증한다. 그래픽 모듈은 입력에 의존하지 않는다. [공통 입력 계약](PHYSICS_INPUT_SYSTEM.md)

## v4.0 모듈 및 실행 경계

공통 조립·기체 revision은 가상 시설·교육 사건·회수 기록과 ID로 연결한다. 검증된 과학 입력 승인과 외형 편집은 별도 경계를 통과한다. DEV-08 Canvas는 CPU Worker의 공통 상태를 읽으며 3D 자산 없이 구성된다. Desktop Edition의 Native Rust, 파일·인코딩·OS 통합은 M3 이후 어댑터로 연결한다. [2D](RENDER_2D.md) · [회수와 재사용](RECOVERY_AND_REUSE.md) · [Desktop](DESKTOP_ARCHITECTURE.md)

## DEV-09 공통 조립 경계

`contracts/vehicle`은 플랫폼 독립 v1 조립 스키마와 구조 검증을 제공한다. `vehicle-scene`에서 계산한 단위 없는 꼭짓점과 계층만 Canvas에서 사용한다. 과학 스냅샷 소비와 외형의 수명 주기는 공통 렌더러 안에서 각각 관리한다. [조립 계약](VEHICLE_ASSEMBLY.md)

## 가상 조립 외형 편집

DEV-09A는 기존 web → contracts → render-2d 경로에서 검증된 임시 외형을 그린다. 확정 시 조립 revision을 만든다. Worker와 과학 계약은 기존 실행 경로를 사용한다. [공통 외형 데이터](COMPONENT_SHAPES.md)

DEV-09B의 공통 조립 작업은 후보를 만들어 VehicleDesign 검증에 보낸다. 웹은 선택·편집 양식·관찰 상태와 확정 디자인을 분리하고, 공통 이력은 UTF-8 페이로드를 제한한다. [구조와 이력](ASSEMBLY_EDITOR.md)

## 조립 화면의 물리 실험

조립 화면은 물리 실험 패널을 필요할 때 로드한다. 입력 검토와 수치 입력 컴포넌트를 공유하고, 관찰 검토와 Canvas 결과 컴포넌트를 공유한다. CPU Worker는 입력 확인 및 실험 시작 시 초기화한다. [실험 연결 계약](SCIENCE_INPUT_LINK.md) · [검증 기록](DEV-09D_COMPLETION.md)

## 통합 조립의 상태 소유권

관찰 설정은 화면에 머물고 형상·교육·승인 입력의 계약은 기존 모듈이 담당한다. 편집 화면 모드 전환은 같은 조립과 과학 실행 경로를 사용한다. [관찰 계약](VEHICLE_VIEW_MODES.md) · [검증 기록](DEV-09E_COMPLETION.md)

## DEV-10 발사 장면 경계

가상 상태 기계는 관계없는 조립 캡처의 표시를 담당한다. 발사 검토 페이지와 편집기의 같은 메모리 경로는 상태 기계 및 Canvas 렌더러를 공유한다. 가상 시나리오는 별도의 CPU Worker 없이 실행한다. [장면 계약](LAUNCH_VISUALIZATION.md) · [검증 기록](DEV-10_COMPLETION.md)

## 공동 시설·관제 화면

시설 편집과 관제는 독립 계약을 사용하고 동일한 시각화 경로를 공유한다. 장면 준비는 확정 외형 두 개를 묶으며 독립 과학 상태와 연결한 모델의 검증 표시는 읽기 전용이다. [시설 계약](SPACEPORT_DESIGNER.md) · [가상 관제](MISSION_CONTROL.md)
