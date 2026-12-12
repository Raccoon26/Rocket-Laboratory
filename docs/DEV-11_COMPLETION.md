# DEV-11 검증 보고서

**판정 PASS.** DEV-11 구현을 `main`에 병합하고 로컬 main 동기화와 산출물 정리를 확인했다. DEV-11A는 별도 범위로 착수할 수 있다.

## 기술 검토 화면

`npm run dev` 후 [가상 관제 화면](http://127.0.0.1:5173/launch-check.html)을 열고 **장면 시나리오 → 우주까지 보기 → 장면 준비 → 발사 장면 시작**을 선택한다. 조립 화면에서 **발사 장면 보기**로 확정한 기체를 가져올 수 있다. 최종 제품 디자인은 사용자 승인 대기다.

대기권·우주 장면, 보조 로켓·단·탑재체 덮개 분리, 탑재체 등장, 태양광 패널 전개 및 가상 전개 실패를 추가했다. 기존 지상 상승 시나리오도 선택할 수 있다. 사건 v1 출처는 `fictional-scene`이며 재생용 밀리초를 기록한다. 확정 기체 및 시설 외형, 사건 최대 16개·4 KiB 및 이전 두 장면 기록을 유지한다. 캡처 밖의 연출 부품은 간단한 도형을 사용한다. 독립 과학 입력, 모델 승인 상태와 CPU f64 계산 결과의 기존 경로를 보존했다. [장면·사건](FLIGHT_VISUALIZATION.md) · [관제](MISSION_CONTROL.md) · [추적표](REQUIREMENTS_TRACEABILITY.md)

CPU Canvas의 세 품질, 효과 끄기와 움직임 감소를 유지한다. 가상 장면은 Worker·WASM·3D 자산이나 외부 서비스를 요청하지 않는다. 재진입·착륙·회수, 영구 저장, 영상 녹화, 고급 카메라와 3D는 각각 후속 단계로 유지한다.

## 성능과 빌드

DEV-10A와 동일한 Windows 10 Pro, AMD Ryzen 7 4800H(논리 16개), RAM 39.87 GiB, NVIDIA RTX 2060에서 GPU를 비활성화한 Edge 158.0.4370.61을 사용했다. 800×460 CSS px 화면에 기체 부품 최대 128개 및 지상 시설 48개를 전달했다. 공중 장면은 지상 시설을 그리지 않는다.

| 측정 대상 | 결과 |
| --- | --- |
| 지상 그리기 p95, Low·Standard·High | 0.30·0.20·0.20 ms. DEV-10A는 각각 0.20 ms |
| 대기권 및 우주 전개 그리기 p95 | 품질별 각 36회에서 모두 0.10 ms |
| 지상·전개 실제 프레임 간격 p95 | Standard 각각 18.00 ms. DEV-10A 지상은 17.80 ms |
| 지상 최초 합성 / 첫 대기권 프레임 | 11.50 / 0.60 ms. 첫 대기권 프레임은 기존 투영 캐시 재사용 |
| Canvas 버퍼 Low·Standard·High | 1,472,000 / 3,312,000 / 5,888,000 B. 해제 16회 모두 0 B |
| JS 힙 표본 | 수집 요청 후 2,260,104 → 2,558,868 B. 해당 세션의 표본 |
| 정적 루트 / Pages | 1,293,382 / 1,294,732 B. 각각 53개 파일, DEV-10A 대비 각각 5,570 B 증가 |
| 공통 Canvas JS | 22,600 B. DEV-10A 대비 1,817 B 증가 |

## 현지화와 접근성

일본어·영어·한국어·중국어 간체·중국어 번체에 언어별 키 12개를 추가했다. 전체 661개이며 키 누락과 보간 변수 불일치는 각각 0건이다. 360px에서 언어를 바꾸면서 같은 사건 ID를 유지하는지, 키보드로 준비·시작할 수 있는지, Canvas 없이 지역·진행·사건을 읽을 수 있는지 확인했다. 실제 모바일, 화면 낭독기, 4 GiB 기기, Firefox·Safari 및 외부 원어민 검수는 미검증이다.

## 검증 기록

시작 시 로컬 `main`과 `origin/main`이 `d480e2cda0ee61feedc762290e60df1ab4bf2c28`에서 일치했다. 선행 DEV-10A의 구현과 보고서 PR 병합 및 GitHub CI 통과를 확인했다. [DEV-10A 구현 PR #32](https://github.com/Raccoon26/Rocket-Laboratory/pull/32) · [DEV-10A 보고서 PR #33](https://github.com/Raccoon26/Rocket-Laboratory/pull/33)

Rust Workspace, Cargo fmt·Clippy, wasm32 검사, WASM 및 루트·Pages 빌드, TypeScript, ESLint, Vitest, 공통 과학 계약 생성물 검사, 현지화 카탈로그 검사와 npm audit를 실행했다. 취약점은 0건이다. 문서 링크 803개, 요구사항 119개와 로드맵 49단계, 과학 계약·엔진·Worker·fixture의 기준 커밋 내역 일치 및 Git 공백을 검사했다.

새 사건의 순서와 큰 시계 전진, 최대 기록 수, 전개 실패, 카운트다운 취소, 우주 장면 중지 및 새 세션 복구를 검증했다. Edge에서 변경된 관제 흐름을 먼저 실행하고, 최종 회귀에서는 90초 제한을 유지하기 위해 브라우저 전체를 두 분할로 실행했다. 비교 성능 시험은 독립적으로 한 번 실행했다.

기본 테스트 404건이 통과했다. 기존 398건에 계약 테스트 3건과 브라우저 테스트 3건을 추가했다. Rust 68건, Vitest 246건, Edge Playwright 90건이며 선택 성능 시험은 기본 집계와 별도로 통과했다.

## GitHub 및 저장 공간

구현 커밋은 `8f54c8bf98b07528d4a943e04b111ea7cd871414`이며 병합 커밋은 `abb76bf924757c1c82f9a6abc6432b45faefb6de`다. 필수 GitHub CI 통과, 요청된 리뷰와 필수 승인 0건, CI Artifact 0개를 확인했다. GitHub가 이 PR에서 자동 병합 활성화를 제공하지 않아 일반 PR 병합을 사용했다. [구현 PR #34](https://github.com/Raccoon26/Rocket-Laboratory/pull/34) · [Foundation checks](https://github.com/Raccoon26/Rocket-Laboratory/actions/runs/48945347331)

`main`을 `origin/main`으로 동기화한 뒤 프로젝트 Cargo 타깃과 생성물 경로를 확인하고 `cargo clean` 및 정리를 실행했다. 같은 경로 범위에서 바이트와 파일 수를 비교했다.

| 경로 | 정리 전 파일 | 정리 전 B | 정리 후 파일 | 정리 후 B |
| --- | ---: | ---: | ---: | ---: |
| `target` | 2,507 | 654,643,318 | 0 | 0 |
| `dist` | 106 | 2,588,114 | 0 | 0 |
| `packages/sim-worker/src/generated` | 3 | 591,746 | 0 | 0 |
| `node_modules/.vite` | 2 | 2,343 | 0 | 0 |
| `node_modules/.vite-temp` | 0 | 0 | 0 | 0 |
| `node_modules/.vitest-cache` | 72 | 1,519,650 | 0 | 0 |
| `.tmp` | 0 | 0 | 0 | 0 |
| 전체 | 2,690 | 659,345,171 | 0 | 0 |

총 2,690개 파일을 제거해 659,345,171 B를 확보했다. Rust 빌드 캐시와 증분 데이터의 잔존량은 **0 B**다. 소스·필수 테스트·검증 데이터·문서·lockfile·설치 의존성과 개발 도구체인, 사용자 파일과 다른 프로젝트는 보존했다. 정리 후 로컬 재빌드·재시험 없이 인벤토리로 확인했다.
