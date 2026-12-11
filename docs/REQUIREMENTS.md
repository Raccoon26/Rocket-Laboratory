# v3.1 요구사항

v3.1 DEV-00 요청의 23개 절을 원래 순서대로 추적한다. 묶인 요구사항 안의 모든 하위 항목은 해당 설계·검증 범위에 포함한다. ID는 내용이나 순서를 편집해도 유지한다. 변경은 요구사항·설계·로드맵·검증 조건에 같이 반영한다. 구현 상태는 [개발 상태](DEV_STATUS.md)에 기록한다.

[검증·완료 기준](REQUIREMENTS_TRACEABILITY.md)

## 1. 작업 디렉터리

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-01-REPO | 저장소 경로·구조·초기화·브랜치·원격·미커밋 확인 | [AGENTS.md](../AGENTS.md) |
| RL-01-PRESERVE | 기존 파일·사용자 변경·프로젝트 위치·원격 보존 | [AGENTS.md](../AGENTS.md) |

## 2. 프로젝트 정의

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-02-PURPOSE | v3.1 민간 교육 플랫폼과 가상의 발사·우주비행 분석 | [PROJECT_SPEC.md](PROJECT_SPEC.md) |
| RL-02-SCOPE | 제작·운용 인증·무기·표적 도달·유도 최적화 배제 | [PROJECT_SPEC.md](PROJECT_SPEC.md) |

## 3. 절대 준수 사항

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-03-WEB | 브라우저에서 물리·영상 100% 기기 처리 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| RL-03-ZERO | 핵심 계정 없음·필수 외부 API 없음·월 ¥0 인프라 목표 | [DEPLOYMENT.md](DEPLOYMENT.md) |
| RL-03-OFFLINE | 초기 필수 다운로드 이후 오프라인 사용 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) |
| RL-03-2D-FIRST | 2D·3D 지원, 독립 2D 공개가 3D보다 선행 | [ROADMAP.md](ROADMAP.md) |
| RL-03-HARDWARE | CPU-only와 적격 GPU 경로·저사양 개발 및 이용 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-03-ACCURACY | 성능 확보를 위한 임의 정확도 저하 금지 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-03-PRIVACY | 외부에 사용자 데이터·결과 전송 금지 | [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md) |
| RL-03-CLAIMS | 과학적 근거·모델 영역·근사·검증 상태 및 정직한 완료 표시 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |

## 4. 물리 엔진

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-04-MODULES | 독립 물리 모듈·공통 인터페이스·단계적 확장 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-04-MECHANICS | 고전·강체·중력·궤도·천체역학 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-FLOW | 유체·공기·열역학·열전달·기체역학 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-MATTER | 구조·재료·화학의 일반 에너지/물질 보존 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-FIELDS | 전자기·플라즈마·대기·지구물리 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-ADVANCED | 광학·천체물리·통계·양자 기반 거시 물성 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-RELATIVITY | 특수·일반 상대론과 수치해석 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-COUPLING | 불확실성 및 다중 물리 연성 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-CATEGORIES | 정확 수학·근사·경험·교육·실험·연구·브라우저 한계 구분 | [PHYSICS_MODEL_REGISTRY.md](PHYSICS_MODEL_REGISTRY.md) |
| RL-04-BASIS | 해석해·공개 과학 자료·표준 문제·NASA V&V 참고 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |

## 5. CPU·GPU 하이브리드

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-05-SPLIT | CPU 고정밀·시간·상태, GPU 과학·시각 가속 독립 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-PRECISION | GPU FP64 의존 배제, GPU 오차 초과 시 비활성 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-MODES | Auto 기본·CPU·GPU Priority·Hybrid와 그래픽 분리 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-GPU-FALLBACK | GPU/WebGPU 없음·장치 손실·드라이버·제한 복구, 점유율 강제 금지 | [CPU_GPU_ARCHITECTURE.md](CPU_GPU_ARCHITECTURE.md) |
| RL-05-WASM | Rust·WASM·Worker·SIMD·멀티스레드·WebGPU/WGSL·WebGL 2 검토 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |

## 6. 공통 엔진과 렌더링

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-06-STATE | 하나의 물리 엔진과 공통 3D 좌표·시간 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| RL-06-VIEW2D | Canvas 2D 단독, 도면·평면·지상/화염/연기/상승·대기/우주·세 투영·확대·천체/궤도 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-VIEW3D | Three.js·WebGL 2·선택 WebGPU, 기체/시설·지형/대기/구름/빛/그림자·천체/우주·자유 카메라·품질 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-SWITCH | 모드 전환 때 상태·시간·설정·기록 보존 | [RENDERING_ARCHITECTURE.md](RENDERING_ARCHITECTURE.md) |
| RL-06-ASSETS | 2D 이용자에게 3D 코드·리소스 강제 다운로드 금지 | [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md) |

## 7. 가상 기체 커스터마이징

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-07-VEHICLE | 이름·ID·외형/규격·부위/표면/색·로고·탑재체·프리셋/저장/복제 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) |
| RL-07-VEHICLE-BOUNDARY | 시각과 물리 데이터 분리·공통 스키마·제조/추진기관 도구 배제 | [VEHICLE_CUSTOMIZATION.md](VEHICLE_CUSTOMIZATION.md) |

## 8. 사용자 물리값

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-08-NUMERIC | 직접 수치·소수·과학적 표기와 보조 슬라이더 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-FIELD | 이름·단위·의미·기본값·범위·모델·등급·오류와 경고 제공 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-UNITS | 지구/가상 환경 식별, 내부 SI와 표시 단위 전환 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |
| RL-08-REJECT | 불성립·NaN/Infinity·잘못된 단위·계산 불가 처리 | [PHYSICS_ENGINE.md](PHYSICS_ENGINE.md) |

## 9. 지상 발사와 비행

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-09-LAUNCH | 버튼부터 준비·카운트다운·점화·화염/연기·이탈·상승·대기/우주·궤도·종료 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) |
| RL-09-FIDELITY | 사전 영상 대체 금지·과학과 효과 구분·실패를 강제 성공 처리하지 않음 | [FLIGHT_VISUALIZATION.md](FLIGHT_VISUALIZATION.md) |

## 10. 카메라

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-10-PRESETS | 지상·발사대·추적·측면·정면·상공·탑재·전체 천체·궤도·자유·자동 시점 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) |
| RL-10-ISOLATION | 카메라 독립과 종료 후 다른 시점으로 재생 | [CAMERA_SYSTEM.md](CAMERA_SYSTEM.md) |

## 11. 녹화와 영상

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-11-MEDIA | 실시간 녹화·로컬 사후 영상·카메라·해상도·FPS·오버레이·PNG | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-REPLAY | 일시정지·배속·슬로모션·기록 되감기·구간 재생 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-RECORD-RECOVERY | 내보내기·자동 저장·비정상 종료 복구·예상량·취소 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |
| RL-11-CODECS | MediaRecorder·WebCodecs·저사양 오프라인 렌더, 480p~2160p 지원 검증 | [RECORDING_EXPORT.md](RECORDING_EXPORT.md) |

## 12. 분석과 저장

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-12-TELEMETRY | 고도·속도·가속도·에너지·물리량·실시간 값·차트/시간 조회 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-COMPARE | 단위·좌표계·비교·이벤트·오차·불확실성·모델·버전·재현성 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-FORMATS | CSV/JSON/PNG/WebM/MP4/PDF/.rlproject/.rlflight 후보와 별도 스키마 버전 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |
| RL-12-STORAGE | 프로젝트 관리·백업/복원, 대용량 스트리밍·청크·제한·복구 | [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) |

## 13. UI/UX

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-13-UX | 가독성·간결함·텍스트/단위·직관·뷰 우선·기본/고급·접기 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |
| RL-13-RESPONSIVE | 라이트/다크·흑연/회색/남색·PC/태블릿/폰·키보드·색각 | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |
| RL-13-VISUAL-RESTRAINT | 캐릭터·게임/보상·혼잡·과도 그래프·무의미 애니메이션·과장/가짜 데이터 억제 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |
| RL-13-WIREFRAMES | Home/Vehicle/Physics/Environment/Launch/Analysis/Library/Settings 및 디자인 시스템, 구현 전 검토 | [UI_UX_DESIGN.md](UI_UX_DESIGN.md) |

## 14. 저사양

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-14-TOOLING | Docker·Unity·Unreal·CUDA·외장 GPU·로컬 AI 비필수, 증분·테스트 병렬 제한 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |
| RL-14-RESOURCES | 메모리·Worker 상한·취소·단계 로딩·3D 일괄 로딩 금지·저장 관리 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |
| RL-14-TARGETS | 4GB 기본 2D 목표·8GB/iGPU 검증·실측 전 목표 표시 | [PERFORMANCE_BUDGET.md](PERFORMANCE_BUDGET.md) |
| RL-14-POWER | CPU/GPU 감지·저사양·해상도/FPS/전력/발열·장시간 및 크래시 복구 | [LOW_SPEC_SUPPORT.md](LOW_SPEC_SUPPORT.md) |

## 15. 기술 스택

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-15-STACK | 지정 기술 전체의 호환성·라이선스·유지보수·번들 및 성능 검토 | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |
| RL-15-DEPENDENCIES | 불필요 라이브러리 제한, GPU/영상/고급 저장 없이 핵심 2D | [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md) |

## 16. 현지화

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-16-LANGUAGES | ja/en/ko/zh-Hans/zh-Hant, 공학·물리 용어 일관성 | [LOCALIZATION.md](LOCALIZATION.md) |
| RL-16-I18N | 문자열 키 기반·지역 숫자/소수/단위/날짜 | [LOCALIZATION.md](LOCALIZATION.md) |

## 17. 개발 로드맵

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-17-PHASES | DEV-00~31 및 04A~04D, 필요시 세부 단계, 3개 공개 순서 | [ROADMAP.md](ROADMAP.md) |
| RL-17-CONTINUOUS | 요구 축소 금지·검증/성능/보안/접근성/UI를 해당 단계에서 수행 | [ROADMAP.md](ROADMAP.md) |

## 18. 과학 검증과 품질

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-18-SCIENCE-GATES | 해석해·보존·차원·수렴·허용 오차·결정론 또는 오차 내 재현 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-18-PARITY | CPU/GPU·브라우저·2D/3D 일관성 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |
| RL-18-ROBUSTNESS | 장시간·비정상 입력·메모리/저장·Worker 취소·오프라인·성능 회귀 | [TEST_STRATEGY.md](TEST_STRATEGY.md) |
| RL-18-PERSISTENCE | 저장·복구·기존 프로젝트 포맷·다국어 품질 | [TEST_STRATEGY.md](TEST_STRATEGY.md) |
| RL-18-VALIDATION-STATE | VALIDATED/LIMITED/EXPERIMENTAL/UNVERIFIED, 테스트 삭제·임의 허용 오차 확대 금지 | [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md) |

## 19. 설계 산출물

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-19-DELIVER | 필수 31개 문서, 기존 README 보존·통합, ADR 필요 시 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-19-TRACE | 고유 ID와 DEV·검증·완료 조건 추적 | [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) |

## 20. Git과 완료 절차

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-20-BRANCH | 전용 브랜치 dev/dev-00-project-design에서 안전하게 시작 | [AGENTS.md](../AGENTS.md) |
| RL-20-COMMIT | 요구사항 감사·문서 검증 통과 이후 커밋 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-20-PR | 기존 원격·권한·정책 조건 충족 시 push·PR | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |
| RL-20-MERGE | 필수 CI·보호·리뷰와 자동 병합 권한 조건, 강제 작업 금지 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 21. 완료 조건

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-21-COMPLETE | DEV-00 완료 항목 전체 검토 및 모순/누락·사용자 작업 보호 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 22. 완료 보고

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-22-REPORT | 16개 최종 보고 항목과 판정 세부, 검증 미실행 공개·DEV-00 범위 | [DEV-00_COMPLETION.md](DEV-00_COMPLETION.md) |

## 23. 테스트 산출물과 저장 공간

| 요구사항 ID | 준수 사항 | 설계 근거 |
| --- | --- | --- |
| RL-23-NO-REPEAT | 테스트 불필요 반복 금지·증거 단일 보고·진단용 임시 정리 | [AGENTS.md](../AGENTS.md) |
| RL-23-RETAIN | 소스·테스트·과학 데이터·재현 기록·문서·최종 결과·lockfile·설치 의존성·도구체인·사용자 데이터 보존 | [AGENTS.md](../AGENTS.md) |
| RL-23-ARTIFACTS | 불필요한 CI Artifact·CI 캐시 금지, 최소 보존 및 gitignore 유지 | [AGENTS.md](../AGENTS.md) |
| RL-23-DISK | 필수 검증·main 병합 후 프로젝트 빌드 캐시와 재생성 산출물 정리, 전후 파일 수·바이트 기록 | [AGENTS.md](../AGENTS.md) |
