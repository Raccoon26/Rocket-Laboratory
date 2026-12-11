# 저사양 개발 및 실행

8GB RAM·내장 그래픽 PC를 주요 개발·테스트 대상으로 둔다. 4GB RAM PC에서 기본 2D와 로컬 짧은 실행을 목표로 한다. 동시 앱의 메모리·발열·배터리는 고정할 수 없으므로 실측 전 수치는 목표다.

개발은 네이티브 Node/Rust 도구와 좁은 워크스페이스, 증분 Rust/TS 빌드, 필요한 브라우저만 설치, CI에서 확대하는 테스트 매트릭스로 구성한다. 테스트 병렬도를 기본 1–2로 조절한다. Docker, Unity, Unreal, CUDA, 외장 GPU, 로컬 생성형 AI 및 모든 3D 자산 일괄 다운로드를 요구하지 않는다.

사용 시 기본 2D의 모드 감지로 CPU/GPU를 선택하고 저사양 모드는 FPS·DPR·효과·차트 표시 샘플과 로딩 동시성을 제한한다. 백그라운드에서는 표시 작업 빈도를 낮추고 CPU/GPU 큐를 제한한다. 실행 유지 또는 안전한 일시정지 정책을 선택하고 마지막 확정 체크포인트를 기록한다. 실제 발열 센서의 노출을 가정하지 않으며 프레임 지연과 사용자 전력 모드를 사용한다. 물리 허용 오차·단위·기록 규약은 장비 품질 프리셋으로 변경하지 않는다.

작업에는 취소 신호와 정리 확인, 큐·버퍼·동시 작업 상한이 있다. 상한 초과 시 먼저 요청을 늦추고 정량 기준을 초과하면 명시적으로 안전 종료/부분 저장한다. 수 일 기록은 청크·저장 예산으로 제한하며 비정상 종료 후 손상 여부와 복구 지점을 표시한다. [성능 예산](PERFORMANCE_BUDGET.md) · [저장](DATA_ARCHITECTURE.md)

## DEV-01 기본값 및 조절

Cargo는 jobs=2와 증분 컴파일을 사용한다. Rust 테스트와 Vitest는 기본 1, Playwright는 1개 Worker에서 실행한다. 로컬 브라우저는 기존 Edge/Chrome을 우선 사용한다. 필요 시 브라우저 작업별로 90초, WASM 빌드 180초 제한을 적용한다. 일반 PC에서는 개발 환경 문서의 병렬도 설정으로 CPU 자원을 활용한다. DEV-01에서 재사용한 도구와 실제 실행 메모리는 [완료 보고서](DEV-01_COMPLETION.md)에 기록한다. [명령](DEVELOPMENT_SETUP.md)

## DEV-04 실행 제한

로컬 개발은 Cargo 작업 2개, Vitest와 Playwright 각각 1개를 유지한다. 기본 제품 경로는 단일 CPU Worker이며, 한 번에 최대 32개 적분 시도를 처리한다. 선택 Pool은 적어도 3개의 논리 프로세서가 보이는 격리 환경에서만 최대 두 Worker를 운영한다. 기존 GNU/LLD로 WASM을 빌드하려면 아래 Windows 설정을 현재 PowerShell에 지정한다. [DEV-04 절차와 기록](DEV-04_COMPLETION.md)

```powershell
rustup target add wasm32-unknown-unknown --toolchain 1.94.0-x86_64-pc-windows-gnu
$env:RUSTUP_TOOLCHAIN = '1.94.0-x86_64-pc-windows-gnu'
$env:RUSTC_WRAPPER = (Resolve-Path scripts/windows-gnu-rustc.cmd).Path
npm run build
```

래퍼는 GNU 호스트에서 proc macro와 build script를 링크할 때 기존 툴체인의 LLD를 사용한다. WASM 타깃에는 Rust의 표준 타깃 링커를 사용한다.

## DEV-04A GPU 및 디스크 자원

검증을 요청할 때만 GPU를 초기화한다. 실행 점검은 한 장치, 한 워크그룹과 32바이트의 요청 버퍼만 사용한다. 모의 시험과 설치된 브라우저를 활용하며 내장 GPU의 메모리·온도 센서에 의존하지 않는다. DEV 완료 후 프로젝트 전용 Rust·Vite 빌드 캐시를 정리하는 절차는 [개발 규칙](../AGENTS.md)을 따른다.

## DEV-04B 합성 계산 예산

등록 커널은 작업당 65,536행과 합계 1 MiB의 GPU 버퍼, Worker당 실행 중 요청 1건을 상한으로 둔다. 장치가 더 작은 한도를 보고하면 할당 전 대체 경로를 적용한다. CPU WASM 자원 상한과 개발 동시성은 그대로 사용한다. [실행 예산](GPU_COMPUTE.md)

## DEV-04C 자원 예약

관리자는 대기·실행 건수 및 입력 보유 바이트와 실행 임시 자원에 독립 상한을 둔다. 저사양 설정은 슬롯을 직렬화하고 단일 Scalar WASM 중심의 더 작은 상한을 적용한다. CPU Worker의 기본 모듈 메모리 16 MiB와 GPU 요청 1 MiB 한도를 유지한다. [예약 용량](COMPUTE_MANAGER.md)

## DEV-04D 저사양 회귀

Intel Core 3 N350과 7.68 GiB RAM에서 CPU 단일 Worker와 합성 GPU·독립 Pool을 검증했다. 저사양 설정의 관리자 직렬화와 4건·입력 2 MiB·예약 6 MiB 상한은 모의 동시 작업으로 확인했다. 4 GiB 실기기 성능은 후속 검증 대상이다. [시험 범위](DEV-04D_COMPLETION.md)

## DEV-06 환경 조회

한 건의 환경 조회에는 CPU Scalar와 로컬 자료만 필요하다. 조회용 별도 Worker·GPU·네트워크 요청을 추가하지 않았다. 기존 빌드 2개 작업, 테스트 동시성 1, Playwright Worker 1을 유지한다. 4 GiB 실기기의 확인은 후속 검증이다. [표본과 자원 사용](DEV-06_COMPLETION.md)

## DEV-08 Low

Low는 30 FPS 목표, DPR 1, 921,600 픽셀 상한, 적은 그리드 및 라벨과 변경 요청 중심 갱신을 적용한다. 숨겨진 탭의 Canvas 프레임은 중단하며 DOM 대체가 있다. [설정과 실제 검증 범위](RENDER_2D.md)
