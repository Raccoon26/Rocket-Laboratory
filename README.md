# Rocket-Laboratory
Rocket Laboratory

Rocket Laboratory v3.1은 가상의 우주비행 실험을 브라우저에서 설계·실행·분석하는 민간 항공우주공학 교육 플랫폼입니다. 2D 공개 버전을 먼저 개발하며, 2D와 3D는 하나의 3차원 물리 상태를 공유합니다. 연산·저장·영상 처리는 기기에서 이루어지도록 설계합니다.

현재 단계는 DEV-01 개발 환경 구축입니다. 검증된 물리 모델과 제품 UI는 후속 단계에서 제공됩니다.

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
