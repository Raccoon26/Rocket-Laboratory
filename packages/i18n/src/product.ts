import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const productMessages = {
  home: ["Home", "ホーム", "홈", "首页", "首頁"],
  projects: ["My projects", "プロジェクト", "내 프로젝트", "我的项目", "我的專案"],
  vehicle: ["Build a rocket", "ロケットを組み立てる", "로켓 만들기", "组装火箭", "組裝火箭"],
  parts: ["Parts and shapes", "部品と形状", "부품 및 외형 편집", "部件与外形", "零件與外形"],
  section: ["Section and exploded views", "断面と分解図", "단면 및 분해도", "剖面与分解图", "剖面與分解圖"],
  physics: ["Experiment setup", "実験の設定", "물리 실험 설정", "物理实验设置", "物理實驗設定"],
  environment: ["Environment", "環境", "환경 설정", "环境设置", "環境設定"],
  spaceport: ["Design a spaceport", "発射場を設計する", "우주발사장 만들기", "设计航天发射场", "設計太空發射場"],
  control: ["Mission control", "ミッション管制", "가상 관제", "虚拟任务控制", "虛擬任務控制"],
  cameras: ["Multiple cameras", "マルチカメラ", "다중 카메라", "多视角", "多鏡頭"],
  space: ["Observe space", "宇宙空間を観察", "우주 공간 관찰", "观测太空", "觀察太空"],
  recovery: ["Return and recovery", "帰還と回収", "귀환 및 회수 관제", "返回与回收", "返航與回收"],
  history: ["Vehicle and mission history", "機体とミッションの履歴", "기체 및 임무 이력", "飞行器与任务记录", "載具與任務紀錄"],
  experiment: ["Physics experiment", "独立物理実験", "독립 물리 실험", "独立物理实验", "獨立物理實驗"],
  analysis: ["Analyze data", "科学データを分析", "과학 데이터 분석", "科学数据分析", "科學資料分析"],
  compare: ["Compare experiments", "実験結果を比較", "실험 결과 비교", "比较实验结果", "比較實驗結果"],
  replay: ["Replay records", "記録を再生", "기록 재생", "回放实验记录", "重播紀錄"],
  export: ["Export video and files", "動画とファイルを書き出す", "영상 및 파일 내보내기", "导出视频与文件", "匯出影片與檔案"],
  library: ["Reference materials", "科学資料", "과학 자료실", "科学资料", "科學資料"],
  settings: ["Settings and offline access", "設定とオフライン利用", "환경설정 및 오프라인", "设置与离线使用", "設定與離線使用"],
  quick: ["Workspace", "ワークスペース", "작업 공간", "工作区", "工作區"],
  more: ["More screens", "すべての画面", "더 보기", "更多页面", "更多頁面"],
  mobileNav: ["Quick navigation", "クイックナビゲーション", "빠른 탐색", "快速导航", "快速導覽"],
  themeToggle: ["Switch app theme", "配色テーマを切り替える", "앱 테마 전환", "切换应用主题", "切換應用程式主題"],
  online: ["Connected", "オンライン", "온라인", "已联网", "已連線"],
  offline: ["Offline", "オフライン", "오프라인", "离线", "離線"],
  start: ["Get started", "はじめる", "시작하기", "开始使用", "開始使用"],
  diagnostics: ["Diagnostics", "動作確認", "실행 환경 확인", "运行诊断", "執行環境診斷"],
  inspector: ["Details and controls", "詳細と操作", "상세 정보 및 조작", "详情与操作", "詳細資訊與操作"],
  partsSheet: ["Parts and properties", "部品と設定", "부품 · 속성", "部件与属性", "零件與屬性"],
  close: ["Close", "閉じる", "닫기", "关闭", "關閉"],
  tagline: ["Build a model. Explore the science.", "機体を組み立て、科学を探究しましょう。", "가상 기체를 만들고 과학을 탐구하세요.", "搭建模型，探索科学。", "組裝模型，探索科學。"],
} as const satisfies Record<string, Translation>;

export const productText = (locale: Locale) => (key: keyof typeof productMessages) => translate(locale, productMessages[key]);
