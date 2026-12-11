# CPU·GPU 연산 아키텍처

| 모드 | 선택 규칙 |
| --- | --- |
| Auto · 기본 | 기준 통과 작업에 한해 기기별 유효 처리량과 전송 비용으로 선택. 근거가 없거나 측정 동률이면 CPU |
| CPU | 모든 물리 작업을 CPU에서 실행. 그래픽 설정은 독립 |
| GPU Priority | 적격한 GPU 병렬 작업을 우선. FP64·권위 상태·장애 복구는 CPU에서 처리 |
| Hybrid | 승인된 작업군을 CPU·GPU 동시 큐로 배치. 동시성 상한과 총 처리량을 측정 |

권위 상태·시간·솔버·FP64 작업은 Rust/WASM CPU/Worker가 보유한다. 정밀도가 허용된 GPU 후보는 독립적인 샘플 집계·불확실성 앙상블 일부·진단 및 시각화 입력이다. 그래픽 장치와 계산 모드 설정은 독립이며, GPU가 없는 기기에서는 CPU + Canvas 2D로 공개 핵심 기능을 수행한다. UI는 선택 모드·실행 경로·바뀐 이유를 각각 표시한다.

첫 검사에서 secure context, adapter, limits/features, device, WGSL 컴파일, 기기 손실 처리 및 작은 합성 작업으로 경로를 검증한다. GPU 작업은 CPU 기준 실행과 단위·이벤트·오차·보존 지표를 비교한 입력 영역/모델 버전 조합만 활성화한다. 지원 여부와 기기 처리량은 별개로 기록한다. SIMD는 별도 WASM 경로를 기능 감지해 선택한다. 멀티스레드는 crossOriginIsolated 및 SharedArrayBuffer를 확인한 경우에만 켜며, 기본은 단일 시뮬레이션 Worker다.

작업에는 runId, batchId, 입력 해시·범위, CPU fallback 및 예산을 지정한다. 큐·스테이징과 readback 상한을 관리하고 충돌 가능한 작업의 커밋 순서를 고정한다. 손실·컴파일/드라이버 오류·오차 초과 시 해당 큐를 닫고 범위에 해당하는 결과를 폐기한다. 미커밋 작업은 마지막 확정 상태에서 CPU로 다시 실행하며 중복 시퀀스의 저장을 막는다. 재감지는 명시적 재시도 또는 세션 경계에서 한다. 시간 제한이 지나면 오류를 표면화한다. 브라우저 정책 때문에 정확한 하드웨어 점유율 강제는 가정하지 않는다.

[호환성 및 근거](BROWSER_COMPATIBILITY.md) · [수치·GPU 승인](SCIENTIFIC_VALIDATION.md)

## DEV-04 CPU 경로

단일 Worker의 비공유 Scalar WASM이 순차 f64 계산을 수행한다. 선택 SIMD와 최대 두 독립 Worker는 합성 배열 커널에 한정한다. SAB 및 공유 WASM 메모리 감지는 해당 능력의 보고에 사용한다. 공유 메모리 스레드, GPU 탐지 및 GPU 계산은 후속 단계에서 따로 검증한다. [선택 기준](WASM_WORKER_ARCHITECTURE.md)

## DEV-04A WebGPU 검증

어댑터 노출, 장치 초기화, 고정 기능 점검 및 하드웨어 관측을 개별 결과로 관리한다. 장치 손실과 오류는 GPU 세대만 종료한다. 브라우저가 내놓는 기능·제한과 프로젝트가 허용하는 자원 예산을 따로 확인한다. 과학과 성능 적격성 및 CPU·GPU 분배는 후속 DEV의 출시 게이트다. [수명 주기와 실패 경계](WEBGPU_FOUNDATION.md)

## DEV-04B 합성 배열 실행

CPU Scalar 및 기존 SIMD WASM과 동일한 배열 제곱합을 GPU f32로 시험한다. 중앙 정책은 CPU f64를 기준으로 유지한다. 시간과 정확도 기준으로 제품 작업을 승인하거나 분배하는 게이트는 후속 단계에 둔다. [구현과 실측](GPU_COMPUTE.md)

## DEV-04C 정책 구현

Auto·CPU·GPU Priority·Hybrid는 합성 작업에 적용된다. f64 요청은 CPU에서 실행된다. 장치가 있어도 승인 범위와 독립 참조 검증을 확인하며, Auto는 콜드 비용을 포함한 전체 시간의 이점을 별도로 요구한다. 출하 GPU 적격성 데이터는 DEV-04D 범위다. [모드와 실제 증거](COMPUTE_MANAGER.md)
