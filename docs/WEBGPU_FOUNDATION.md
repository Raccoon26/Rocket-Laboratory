# WebGPU 실행 기반

DEV-04A는 선택형 GPU 장치를 확인하고 고정된 합성 점검을 수행한다. CPU f64 엔진과 단일 Worker는 권위 상태 및 과학 계산을 계속 담당한다. 검증 페이지 `gpu-check.html`에서 명시적으로 호출할 때만 `packages/compute-gpu`를 지연 로딩한다. 앱 및 CPU Worker의 진입점은 GPU 모듈을 가져오지 않는다.

## 기능 판정

| 판정 | 확인 방법 |
| --- | --- |
| Secure Context 및 API 노출 | 현재 Window 또는 Dedicated Worker에서 컨텍스트와 `navigator.gpu.requestAdapter` 확인 |
| 어댑터 | `requestAdapter`가 실제 객체를 반환. `default`는 옵션 없이 호출하고 다른 모드는 브라우저에 전력 선호 값을 전달 |
| 장치 | `requestDevice()`로 기본 장치를 요청. 선택 기능과 상향 제한은 요청하지 않음 |
| 합성 점검 | 실제 WGSL 컴파일·파이프라인·명령·읽기·기준값 일치 |
| 하드웨어 확인 | 시스템 장치와 브라우저가 보고하는 vendor, architecture, description, fallback을 함께 기록. 비공개/빈 정보는 `null` |
| 과학 및 성능 적격성 | `READY`는 고정 정수 점검 통과다. 커널·범위의 정확성과 전체 시간은 [DEV-04D 기준](COMPUTE_ELIGIBILITY.md)에서 별도로 판정한다. |

어댑터와 장치 각각의 기능 목록, 버퍼·스토리지·유니폼·워크그룹·바인딩·텍스처 한도를 구조화한다. 어댑터가 지원하는 `timestamp-query`, `shader-f16`, `subgroups`는 현재 장치에서 활성화된 기능과 별도로 표시한다. 전력 선호는 선택 힌트이며 브라우저가 실제 장치를 결정한다. 장치의 명시적 한도와 프로젝트 자체 작업·메모리 예산을 각각 적용한다. 표준 WGSL은 일반 계산에서 f32 및 선택적 f16을 제공한다. CPU f64 권위 결과는 선택 GPU 점검과 독립적이다. [W3C WebGPU](https://www.w3.org/TR/webgpu/) · [W3C WGSL](https://www.w3.org/TR/WGSL/) · [MDN 어댑터 정보](https://developer.mozilla.org/en-US/docs/Web/API/GPUAdapter/info)

## 수명 주기와 오류

| 상태 | 처리 |
| --- | --- |
| UNINITIALIZED → DETECTING | 처음 Initialize 시 컨텍스트·API·어댑터 확인. 동시 요청은 현재 약속을 공유하고 첫 전력 선호가 적용됨 |
| UNSUPPORTED / ADAPTER_UNAVAILABLE | API 노출 없음·비보안 컨텍스트 또는 어댑터의 null 반환을 별도 상태로 기록 |
| INITIALIZING → READY | 어댑터·장치의 제한 검사, 손실·오류 감시 등록, 고정 점검 성공 |
| PROBE_FAILED / FAILED | 제한, WGSL, 파이프라인, 검증 오류, 초기화 거부·시간 초과를 단계 및 코드로 보고 |
| DEVICE_LOST | `GPUDevice.lost`에서 해당 세대를 무효화. 새 GPU 검사와 CPU 계산은 별개 |
| DISPOSED | 요청 중에도 현재 세대를 폐기하고 장치와 리스너 정리. 새 세대는 명시적인 Recover가 필요 |

최초 1회와 최대 2회 명시적 재시도를 허용한다. 같은 런타임의 한 세대에서 어댑터·장치 요청 중 하나만 진행한다. 네이티브 요청은 강제로 취소할 수 없어 해당 약속이 끝날 때까지 추가 요청을 보류한다. 뒤늦게 생성된 장치는 즉시 해제하고, 오래된 손실 이벤트는 현재 장치의 상태에 반영하지 않는다. 어댑터 요청부터 합성 점검까지 최대 8초의 호스트 감시를 둔다. Dedicated Worker 검증기는 한 검사에서만 인스턴스를 보유하고 응답·실패·18초 감시에서 종료한다. 표시용 오류에 브라우저의 원문 메시지를 포함하지 않는다. [MDN device.lost](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost) · [MDN 어댑터 요청](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter)

## 고정 합성 점검

WGSL에 내장된 고정 함수 `i² + 3i + 7`을 네 인덱스에 대해 한 워크그룹으로 실행한다. 손으로 계산한 `[7, 11, 17, 25]`와 u32 결과를 정확히 비교한다. 스토리지 16바이트와 읽기 16바이트, 합계 32바이트가 애플리케이션이 요청하는 버퍼 예산이다. 타임스탬프 쿼리, 텍스처, 입력 WGSL 및 임의 작업 인터페이스는 필요하지 않다. 오류·시간 초과·장치 손실 시 진행 중인 맵을 정리하고, 매핑된 버퍼는 unmap 뒤 닫는다. 장치가 사라져도 CPU Worker에는 신호를 전달하지 않는다.

실측과 모의 검증 범위는 [DEV-04A 완료 보고서](DEV-04A_COMPLETION.md)에 기재한다. 공개 호스팅에는 기존 정적 자산 구조와 검증 범위를 적용한다.

## DEV-04B 장치 세대 사용

연산 Worker는 준비된 세대에서만 GPUDevice와 손실 신호를 얻는다. 장치 손실·취소·시간 초과는 해당 세대에 속한 합성 결과를 무효화한다. 재활성화는 기존 복구 한도를 적용한다. [합성 연산 및 메모리 경계](GPU_COMPUTE.md)

## DEV-04C 장치 준비 응답

합성 GPU Worker가 작업 제출 전에 같은 Worker의 준비 상태와 장치 세대를 반환한다. 관리자는 지원 상태와 적격성을 별도로 유지하고 승인 binding을 검사한다. 계산 명령에도 예정된 generation을 전달해 세대가 바뀐 경우 제출을 차단한다. [장치 적격성과 손실](COMPUTE_MANAGER.md)
