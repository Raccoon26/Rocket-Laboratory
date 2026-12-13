# Rocket-Laboratory
Rocket Laboratory

Rocket Laboratory는 미취학 아동부터 성인까지 사용할 수 있는 무료 우주과학 교육 프로그램입니다. 가상 임무를 관찰하고 독립 물리 실험의 조건을 입력해 분석할 수 있습니다. 2D 교육판을 완성한 뒤 공통 과학 상태를 사용하는 3D를 개발합니다. 연산·저장·영상 처리는 기기에서 이루어집니다. [교육 우선 로드맵](docs/ROADMAP_V5_EDUCATION_FIRST.md)

독립적인 질점·강체·중력·천체운동과 표준 대기·지구 기하·가상 환경의 교육 기능을 제공합니다. 기본 연산 경로는 CPU Scalar f64입니다.

| 문서 | 내용 |
| --- | --- |
| [프로젝트 명세](docs/PROJECT_SPEC.md) | 제품 범위, 공개 단계, 예상 비용 |
| [요구사항](docs/REQUIREMENTS.md) · [추적표](docs/REQUIREMENTS_TRACEABILITY.md) | 원문 절과 설계·검증·완료 기준 |
| [전체 아키텍처](docs/ARCHITECTURE.md) | 구성 요소와 인터페이스, 주제별 설계 문서 |
| [8개 화면 와이어프레임](docs/UI_UX_DESIGN.md) · [디자인 시스템](docs/DESIGN_SYSTEM.md) | 개발 전 검토용 화면과 시각 규격 |
| [로드맵](docs/ROADMAP.md) · [개발 상태](docs/DEV_STATUS.md) | DEV별 의존 관계, 검증 게이트, 공개 조건 |
| [위험 대장](docs/RISK_REGISTER.md) · [DEV-00 완료 보고서](docs/DEV-00_COMPLETION.md) | 미확정 사항 및 문서 감사 |
| [개발 규칙](AGENTS.md) | 저장소, 과학 검증, 테스트 산출물 처리 |

## 개발 환경

DEV-01 상태 화면은 로컬 Worker와 WASM 연결을 확인합니다. `npm ci` 후 `npm run dev`로 시작합니다. 설치 도구·정적 빌드·테스트 절차는 [개발 환경](docs/DEVELOPMENT_SETUP.md), 결과와 제한은 [DEV-01 완료 보고서](docs/DEV-01_COMPLETION.md)에 있습니다.

## 공통 과학 기반

DEV-02의 f64 계산, SI 단위, 좌표·시간·상태·메시지 계약은 [공통 과학 계약](docs/SCIENCE_CONTRACT.md)에서 확인할 수 있습니다. 실행 결과와 정리 내역은 [DEV-02 완료 보고서](docs/DEV-02_COMPLETION.md)에 기록했습니다.

## 공통 수치해석

DEV-03에서 일반 초기값 문제의 고정·적응 RK4와 종료·오차·재현성 진단을 구현했습니다. 해석 기준, 작은 CPU 벤치마크와 결과는 [수치해석 엔진](docs/NUMERICAL_ENGINE.md) 및 [DEV-03 완료 보고서](docs/DEV-03_COMPLETION.md)에 있습니다.

## 브라우저 CPU 연산

DEV-04에서는 `cpu-check.html` 검증 페이지에서 등록된 합성 문제를 Rust f64 WASM과 전용 Worker로 실행합니다. 고정·적응 RK4와 일시정지·재개·취소는 GPU 및 교차 출처 격리 없이 작동합니다. 선택 SIMD와 독립 Worker Pool의 조건 및 실측치는 [WASM·Worker 설계](docs/WASM_WORKER_ARCHITECTURE.md)와 [DEV-04 완료 보고서](docs/DEV-04_COMPLETION.md)에 있습니다.

## 선택 WebGPU 확인

DEV-04A의 `gpu-check.html`은 요청 시 Window와 전용 Worker에서 WebGPU를 확인하는 검증 페이지입니다. 고정 정수 결과로 장치의 기본 동작을 확인하며 CPU f64 경로와 독립적으로 실행됩니다. [WebGPU 실행 기반](docs/WEBGPU_FOUNDATION.md) · [DEV-04A 완료 보고서](docs/DEV-04A_COMPLETION.md)

## 선택 GPU 배열 계산

DEV-04B의 검증 페이지에서 DEV-04와 같은 배열 제곱합을 전용 WebGPU Worker의 f32 계산으로 실행합니다. 독립 f64 기준과 CPU WASM 결과를 비교합니다. GPU 실패 시 요청한 합성 계산만 CPU로 대체할 수 있습니다. [GPU 계산 모듈](docs/GPU_COMPUTE.md) · [DEV-04B 완료 보고서](docs/DEV-04B_COMPLETION.md)

## 합성 계산 관리자

검증 페이지의 Compute Manager가 Auto·CPU·GPU Priority·Hybrid를 시험합니다. 기본값은 Auto이며 제품 레지스트리의 가속 승인 항목은 0건입니다. [연산 적격성 기준](docs/COMPUTE_ELIGIBILITY.md) · [DEV-04D 완료 보고서](docs/DEV-04D_COMPLETION.md)

## 고전 물리 교육 모델

`cpu-check.html`의 기존 검증 진입점에서 질점의 일·에너지, 무토크 강체, 두 가상 물체의 중력과 원·타원 운동을 CPU f64로 시험합니다. [과학 원리와 적용 범위](docs/CLASSICAL_PHYSICS.md) · [DEV-05 완료 보고서](docs/DEV-05_COMPLETION.md)

DEV-06의 환경 조회는 같은 진입점의 CPU Worker에서 표준 대기, 정적 지리 좌표, 합성 회전 및 가상 프로필 유효성을 검사합니다. [환경 모델과 한계](docs/ENVIRONMENT_PHYSICS.md) · [DEV-06 완료 보고서](docs/DEV-06_COMPLETION.md)

DEV-07의 Physics·Environment 입력 검토는 로컬 개발 서버의 `/input-check.html`에서 열 수 있습니다. [입력 방식과 적용 범위](docs/PHYSICS_INPUT_SYSTEM.md) · [DEV-07 완료 기록](docs/DEV-07_COMPLETION.md)

## DEV-08 2D 검토

`npm run dev`를 실행하고 [2D 검토 페이지](http://127.0.0.1:5173/render-check.html)를 엽니다. 여섯 CPU 교육 예제를 측면·정면·상면에서 확인할 수 있습니다. v4.0은 [모듈형 조립](docs/VEHICLE_CUSTOMIZATION.md), [회수·재사용](docs/RECOVERY_AND_REUSE.md), [고품질 3D](docs/RENDERING_ARCHITECTURE.md), [Desktop Edition](docs/DESKTOP_ARCHITECTURE.md)을 [49단계 로드맵](docs/ROADMAP.md)에 반영합니다. [검토 방법](docs/RENDER_2D.md) · [완료 보고서](docs/DEV-08_COMPLETION.md)

## DEV-09 가상 로켓 조립 검토

`npm run dev`로 시작한 뒤 [로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 가상 로켓 예제의 부품 관계와 외형을 확인할 수 있습니다. 재사용하는 단위 없는 조립 데이터와 실행 방법은 [조립 데이터 v1](docs/VEHICLE_ASSEMBLY.md)에서 확인할 수 있습니다.

## DEV-09A 부품 모양 바꾸기

[로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 **부품 모음 → 부품 선택 → 모양 바꾸기**로 이동합니다. 새 모양과 색이 2D 화면에 바로 표시됩니다. **변경 적용**을 누르면 조립 데이터가 갱신됩니다. [부품·윤곽 편집](docs/COMPONENT_SHAPES.md) · [검증과 성능](docs/DEV-09A_COMPLETION.md)

## DEV-09B 다단 조립과 배치 편집

[로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 **새 로켓 만들기 → 단 추가 → 부품 모음**으로 시작합니다. 부품 위치는 화면에서 끌거나 숫자로 편집할 수 있고, 확정한 조작은 실행 취소와 다시 실행으로 복원할 수 있습니다. [조립 편집 방법](docs/ASSEMBLY_EDITOR.md) · [검증](docs/DEV-09B_COMPLETION.md)

## DEV-09C 엔진 교육 설정

[로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 엔진 외형을 고르고 **엔진 설정**을 엽니다. 추진 방식과 연료 종류를 선택해 개념 설명을 읽고 엔진마다 학습 메모를 남길 수 있습니다. [사용 방법과 출처](docs/PROPULSION_EDUCATION.md) · [검증](docs/DEV-09C_COMPLETION.md)

## DEV-09D 독립 물리 실험

[로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 **물리 실험**을 열고 실험 조건을 직접 입력합니다. **입력값 확인 → 실험 연결 → 실험 시작** 순서로 진행합니다. 독립 실험 결과에는 실험 물체의 위치와 속력, 진행 방향이 표시됩니다. 로켓 외형과 엔진 학습 설정은 별도로 편집할 수 있습니다. [사용 방법과 데이터 계약](docs/SCIENCE_INPUT_LINK.md) · [검증](docs/DEV-09D_COMPLETION.md)

## DEV-09E 통합 2D 조립 편집기

`npm run dev` 실행 후 [로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 **관찰 방식**을 선택합니다. 반투명, 교육용 단면, 분해도, 선, 선택한 부품 보기를 전환해 조립 관계를 살펴볼 수 있습니다. **고급 모드**에서 연결 위치와 변경 번호, 표시 자원을 확인할 수 있습니다. **질량**과 **힘**은 연결한 독립 실험의 확인된 입력값을 표시하며, **온도**에서 독립 환경 조회를 열 수 있습니다. [사용자 검토 절차와 관찰 계약](docs/VEHICLE_VIEW_MODES.md) · [검증 기록](docs/DEV-09E_COMPLETION.md)

## DEV-10 가상 발사 장면

`npm run dev` 후 [가상 발사 장면](http://127.0.0.1:5173/launch-check.html)을 열어 예제 기체를 고르거나, [로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 **발사 장면 보기**를 눌러 확정한 외형을 가져옵니다. **장면 준비 → 발사 장면 시작**으로 카운트다운과 점화·이탈·상승 애니메이션을 볼 수 있습니다. 사건 목록에서 중지·취소와 두 가지 가상 실패를 확인할 수 있습니다. [사용자 검토와 장면 계약](docs/LAUNCH_VISUALIZATION.md) · [검증 기록](docs/DEV-10_COMPLETION.md)

## DEV-10A 우주발사장 만들기와 관제 화면

`npm run dev` 후 [우주발사장 만들기](http://127.0.0.1:5173/launch-check.html#spaceport)를 열거나 [로켓 만들기](http://127.0.0.1:5173/vehicle-check.html)에서 같은 버튼을 선택합니다. 시설을 배치하고 **관제 화면 → 장면 준비 → 발사 장면 시작**으로 확인합니다. 장면의 일시정지·재개·중지·취소와 이전 사건은 관제 화면에서 볼 수 있습니다. [시설 편집](docs/SPACEPORT_DESIGNER.md) · [가상 관제](docs/MISSION_CONTROL.md) · [검증 기록](docs/DEV-10A_COMPLETION.md)

## DEV-12 카메라와 여러 화면

가상 관제의 `/launch-check.html` 또는 독립 실험의 `/render-check.html`에서 **카메라 → 화면 수**를 선택합니다. 카메라마다 옆·앞·위 보기, 확대, 이동을 따로 설정할 수 있습니다. 가상 장면에는 기체·시설 추적과 자동 전환이 있고, 독립 실험의 케플러 예제에는 천체·궤도 보기가 있습니다. [사용 방법과 지원 범위](docs/CAMERA_SYSTEM.md) · [검증 기록](docs/DEV-12_COMPLETION.md)

## DEV-13 독립 교육 실험 분석

`npm run dev` 후 `/render-check.html`에서 실험을 실행하고 **실험 분석**을 엽니다. 표본 그래프와 표에서 단위·시간 구간을 선택할 수 있습니다. 과거 가상 임무와 관련 독립 실험은 **기체 이력**에서 열 수 있습니다. [분석 사용 방법](docs/TELEMETRY_ANALYSIS.md)

## DEV-14 로컬 프로젝트

로켓 만들기·가상 관제·독립 실험 화면 하단에서 **내 프로젝트**를 펼칩니다. 현재 작업을 저장하거나 이전 프로젝트를 열고 프로젝트 백업과 실험 기록 파일을 가져오거나 내려받을 수 있습니다. [저장 및 복구](docs/PROJECT_STORAGE.md)

## DEV-15 기록 재생과 내보내기

`npm run dev` 후 [독립 실험](http://127.0.0.1:5173/render-check.html)의 **실험 분석**이나 [가상 관제](http://127.0.0.1:5173/launch-check.html)의 **기체 이력**에서 기록 재생을 엽니다. 현재 화면의 녹화, 기록 구간 영상 생성, PNG 및 독립 과학 기록의 CSV·JSON과 인쇄용 PDF를 사용할 수 있습니다. [사용 방법과 지원 영상 설정](docs/RECORDING_EXPORT.md)

## DEV-16 오프라인 앱과 과학 자료실

`npm run build` 뒤 `npm run preview`를 실행합니다. **오프라인 설정**에서 앱을 저장하거나 버전을 선택하고, **과학 자료실**에서 실제 실행할 수 있는 독립 교육 실험과 등록된 모델 후보의 근거를 확인할 수 있습니다. [사용 방법](docs/OFFLINE_ARCHITECTURE.md) · [과학 자료실](docs/SCIENCE_LIBRARY.md)
