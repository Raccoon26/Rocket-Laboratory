# 브라우저·기술 호환성

기본 검증 대상은 최신 안정 Chromium(Chrome·Edge), Firefox, Safari macOS, Android Chrome, iOS Safari다. 버전 번호·OS·실제 기기는 DEV-01에서 스냅샷을 고정하고 릴리스에서 다시 기록한다. Playwright WebKit은 실제 Safari 실기기 시험을 보완한다. API 노출 여부만으로 기능 성공을 판단하지 않는다.

| 후보 | 판단 및 런타임 검사 | 대체 경로·번들 비용 |
| --- | --- | --- |
| React / TypeScript / Vite | 초기 UI/계약/빌드 후보. 만든 정적 산출물에서 모듈·Worker·WASM 로딩 검증 | React는 앱 셸에 포함, TS·Vite는 개발용, 새 플러그인 측정 |
| Rust Test / Rust / WebAssembly / Web Workers | f64 CPU 및 브라우저 전용 Worker가 기본. WASM instantiate/Worker 왕복 smoke | 비-WASM·Worker 차단은 지원 바깥으로 명확히 표시. SIMD와 격리 기반 threads는 단일 일반 WASM으로 대체 |
| Canvas 2D | 기본 2D 렌더러. context 생성·리사이즈 시험 | OffscreenCanvas 비필수. 메인 2D와 DOM 상태/접근 가능한 표 |
| WebGPU / WGSL | 선택 계산·3D. GPUAdapter·Device·limits·컴파일·손실·결과 시험 | CPU 물리, 3D WebGL 2 또는 Canvas 2D. GPU 셰이더는 선택 청크 |
| Three.js / WebGL 2 | 선택 3D. 내장 그래픽·모바일 컨텍스트와 복구 검증 | 2D로 복귀. 3D 코드·자산 별도 측정 |
| ECharts | 분석 화면 lazy 후보. 필요 모듈만 가져오고 리사이즈·렌더 비용과 접근성 확인 | 표와 경량 차트. 기본 화면에서 차트 번들 제외 |
| IndexedDB / OPFS | 쓰기·읽기·quota probe. OPFS는 선택, 동기 핸들은 지원 Worker에서만 | OPFS 미지원은 청크 IndexedDB. 제한된 저장은 세션+백업. 저장·오프라인 제약 표시 |
| Service Worker / PWA | HTTPS 또는 개발용 localhost에서 cache 설치→재시작 오프라인 확인. 설치 UI는 선택 | 브라우저 탭 캐시 동작. SW가 차단되면 온라인 핵심 및 오프라인 상태 안내 |
| i18next / Intl | 화면별 언어 리소스·지역 숫자·날짜 서식 확인 | 기본 팩과 용어 키 폴백. 필요한 언어만 요청 |
| MediaRecorder / WebCodecs | 컨테이너·코덱·프로필별 기능 감지 후 짧은 실제 출력 | 미지원 조합 제외, 다른 영상 포맷 또는 PNG/기록. mux 라이브러리 선택 로딩 |
| Vitest / Playwright / GitHub Actions | 단위·다중 엔진 E2E·정적 배포 후보, 지원 Node와 runner 비용 확인 | 런타임 번들 0. 로컬 제한된 병렬도 및 실제 기기 수동 검증 |

의존성 입점 기준은 최근 보안·유지보수 상태, 고정 버전과 라이선스, 선택 청크의 gzip/Brotli 크기, 초기 실행 지연·회복성이다. 숫자 번들 크기는 lockfile과 산출물이 생긴 뒤 기여량으로 평가한다. 후보 라이선스는 [라이선스 표](LICENSES.md) 참고.

[MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) · [장치 손실](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost) · [교차 출처 격리](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated) · [Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) · [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) · [WebCodecs](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API) · [MediaRecorder 감지](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static)

## DEV-17B 제품 UI

로컬 정적 후보에서 Chromium 계열의 키보드 조작·모바일 뷰포트·상세 시트·포커스 복원 및 기존 Canvas 대체를 검증한다. 1920×1080 및 390×844 비교는 에뮬레이션한 브라우저 화면이다. 실제 모바일 기기·보조 기술·운영 출처 적용 범위는 [DEV-17B 구현 기록](DEV-17B_COMPLETION.md)에 남긴다.

## DEV-17C 설치 브라우저와 기기

| 환경 | 로컬 검증 범위 | 추가 증거 |
| --- | --- | --- |
| Windows 10 Pro · Edge 159.0.4402.55 | 기본 141개, 키보드·모의 터치·텍스트 확대, 설치 후보 오프라인, 영상 출력·복원과 장시간 반복 | 실제 4 GiB·8 GiB/iGPU, 수동 보조 기술, 운영 출처 |
| Windows 10 Pro · Chrome 158.0.8127.108 | 양쪽 정적 경로의 오프라인, 모바일 뷰포트에서 재생·내보내기, 쌍 비교, 임무 이력 및 저장 복원 6개 | 실제 전화기에서 터치·파일·코덱·설치 |
| Windows 10 Pro · Firefox 162.0 | 설치된 Firefox에서 하위 경로 오프라인 준비·WASM 실험·Canvas 재생, 로컬 서버 종료 뒤 루트 자료실 | 실제 장치·운영 설치, 세부 코덱·저장 예외·화면 낭독기 |
| Android Chrome, iPhone/iPad Safari, macOS Safari | 실제 장비 미검증 | 기기별 동일 후보 동선 및 보조 기술, 실제 오프라인·저장·코덱 |

Windows 4× CPU 제한은 성능 모의 표본이다. 디바이스 메모리, 브라우저 저장·영상 지원, 터치·IME·보조 기술은 [실기기 절차](M1_KNOWN_LIMITATIONS.md#실기기-재현-절차)를 따른다. 세부 버전과 결과는 [DEV-17C 보고서](DEV-17C_COMPLETION.md)에 있다. 보완에서는 같은 Edge 버전으로 단일 탭과 장시간 반복을 검증하고, 실제 기기·보조 기술용 [검증 양식](M1_KNOWN_LIMITATIONS.md#실기기-및-화면-낭독기-확인-양식)을 제공한다.

## DEV-01 지원 범위

Windows Edge에서 루트 및 저장소 하위 경로의 정적 HTML/JS, 단일 CPU Worker, WASM 스트리밍 로딩과 오류 재시도를 검증했다. 테스트는 GPU를 끄고 교차 출처 격리 헤더 없이 진행한다. CI는 같은 케이스를 headless Chromium 하나에 적용한다. 설치된 Chrome도 채널로 선택할 수 있다. Firefox·Safari·모바일·GPU와 실제 공개 브라우저 범위는 후속 시험 대상으로 남긴다. [결과](DEV-01_COMPLETION.md)

## DEV-04 실제 WASM 기준 문제

필수 경로는 일반 컨텍스트에서 GPU 없는 단일 Scalar Worker다. 로컬 루트와 저장소 하위 경로를 검증하며, 로컬 격리 컨텍스트에서는 두 사유 메모리 Worker와 SAB/공유 메모리 프로브를 추가 시험한다. SIMD가 로드되지 않거나 정확성·성능 검사에 실패하면 Scalar를 사용한다. 브라우저별 실측 범위는 [DEV-04 완료 보고서](DEV-04_COMPLETION.md)를 참고한다.

## DEV-04A WebGPU

Secure Context에서 `navigator.gpu`와 실제 어댑터·장치·고정 점검을 구분한다. Window와 Dedicated Worker를 별도로 시험하고, 격리 헤더가 없는 로컬 정적 경로에서도 CPU 전용 실행과 선택 로딩을 검증한다. 브라우저, 백엔드, 미검증 환경은 [DEV-04A 결과](DEV-04A_COMPLETION.md)에 기록한다.

## DEV-04B 계산 검증

Edge 루트 및 Chrome 저장소 하위 경로에서 Secure Context·비격리 전용 Worker의 Intel WebGPU를 시험했다. 로컬 격리 헤더는 기존 CPU 독립 Worker 비교에만 추가로 사용한다. GPU가 없는 루트·하위 경로에서는 GPU 코드 지연 로딩과 CPU 대체를 검증한다. [브라우저 실측](DEV-04B_COMPLETION.md)

## DEV-04C 작업 관리자

GPU 없는 루트·저장소 하위 경로에서 CPU 전용 실행과 GPU 모듈 무요청을 시험한다. 비격리 Edge 및 Chrome의 승인된 합성 Hybrid 표본은 하드웨어와 권위 CPU 경로의 독립성을 확인하는 범위로 기록한다. [검증 표본](DEV-04C_COMPLETION.md)

## DEV-04D 실제 브라우저와 회귀

Windows Edge 루트·Chrome 저장소 하위 경로에서 Intel gen-12lp 비대체 WebGPU와 합성 Hybrid를 검증했다. 비격리 단일 Worker와 로컬 격리 Pool을 확인했다. 기본 브라우저 스모크의 GPU 부재와 손실은 비활성 또는 모의 조건이다. Firefox·Safari·모바일·운영 Pages·소프트웨어 GPU는 이번 실측 범위 밖이다. [실측 표](DEV-04D_COMPLETION.md)

## DEV-08 검토 경로

정적 루트 및 저장소 하위 경로의 Canvas 2D와 GPU API 비사용 경로, 비지원 DOM 대체를 Chromium 계열에서 시험한다. 모바일 뷰포트와 모바일 실기기, 실제 화면 낭독기·Firefox·Safari·운영 Pages 결과는 별도로 기록한다. [검증 기록](DEV-08_COMPLETION.md)

## DEV-14 로컬 프로젝트 저장

IndexedDB 트랜잭션 실패는 백업 경로를 안내한다. OPFS는 API 이름과 함께 현재 사이트의 실제 쓰기와 다시 읽기를 검증한 뒤 사용한다. Web Locks 또는 OPFS 쓰기를 사용할 수 없는 환경에서는 IndexedDB의 세대 검사와 청크 저장으로 처리한다. [로컬 저장 지원과 검증](PROJECT_STORAGE.md)

## DEV-15 재생 및 2D 영상

새 영상 설정을 사용하기 전에 실제 인코딩과 브라우저 재생을 확인한다. WebM/VP8 및 실시간 MP4/H.264 후보를 480p·24 fps와 720p·30 fps에서 각각 평가하며 실측 및 미지원 사례는 완료 기록에 있다. API·프로필 또는 Canvas가 없는 환경에서는 PNG 또는 원본 기록·CSV·JSON·인쇄 경로를 이용한다. WebCodecs의 비디오 인코더와 브라우저 파일 재생은 각각 검사한다. [조합과 파일 확인](DEV-15_COMPLETION.md)

## DEV-16 오프라인 저장 및 PWA

Service Worker와 Cache Storage를 사용할 수 있는 보안 컨텍스트에 오프라인 저장을 제공한다. 새 탭과 브라우저 재시작, 두 정적 경로, 캐시 검사 및 갱신과 원복은 로컬 검증 범위다. 설치 제안 UI는 브라우저가 이벤트를 제공할 때만 사용한다. 실제 기기와 설치 여부는 [DEV-16 검증](DEV-16_COMPLETION.md)에 구분한다.

## DEV-17 공개 후보 환경 범위

| 환경 | 확인한 기능 | 제한 및 미검증 |
| --- | --- | --- |
| Windows Edge 158.0.4370.61 | 기본 브라우저 전수, CPU WASM/Worker, Canvas 2D와 DOM 대체, IndexedDB·OPFS와 대체, SW·새 탭·프로필 재시작, 저장·파일, 실시간·사후 출력, PDF | 헤드리스 및 GPU 차단. 4 GiB·8 GB급 실기기와 운영 설치 미검증 |
| Windows Chrome 158.0.8127.108 | CPU, 오프라인·갱신·원복, 저장·가져오기와 내보내기, 실시간 VP8/H.264·사후 VP8, PNG·PDF. 격리 프로필에 DevTools로 설치·오프라인 열기·제거 | CDP로 독립 창 설정 후 standalone 및 오프라인 프로젝트 복원, 모의 새 버전의 활성화와 원복을 확인. 운영 출처·OS 실행기·브라우저 버튼 직접 설치는 미검증 |
| Playwright Firefox 162.0 (Windows) | 선정 7개 통과. 두 경로의 CPU WASM/Worker, Canvas, SW·오프라인 계산과 새 탭, IndexedDB 저장·복원과 파일, 사후 VP8·PNG | 프로필 재시작, 실제 OPFS 쓰기, 실시간 코덱, PDF, PWA 설치 미검증 |
| Playwright WebKit 27.2 (Windows) | 선정 5개 통과. 두 경로의 CPU WASM/Worker, Canvas와 SW·오프라인 새 탭, IndexedDB·일부 파일 | VideoEncoder 미노출로 사후 WebM 두 건에서 출력 불가. 동일 흐름에서 안내 표시와 PNG 파일 저장 확인. 별도 코덱과 실제 Safari·프로필 재시작·PWA 설치 미검증 |
| macOS Safari, Android Chrome, iOS Safari | 실제 장치 미검증 | 터치·뷰포트 에뮬레이션만 별도 확인. 정식 지원 범위는 실기기 확인 후 확정 |

[통합 검증](M1_VALIDATION_REPORT.md) · [공개 제한](M1_KNOWN_LIMITATIONS.md)
