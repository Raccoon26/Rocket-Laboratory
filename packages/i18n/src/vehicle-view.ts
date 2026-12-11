import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const vehicleViewMessages = {
  mode: ["Observation mode", "観察モード", "관찰 방식", "观察方式", "觀察方式"],
  exterior: ["Exterior", "外観", "일반 외관", "外观", "外觀"],
  transparent: ["See through parts", "半透明表示", "반투명 보기", "半透明查看", "半透明檢視"],
  cutaway: ["Look inside", "断面で見る", "내부 살펴보기", "剖开查看", "剖面檢視"],
  exploded: ["Separate parts visually", "分解図", "분해해서 보기", "分解视图", "分解圖"],
  wireframe: ["Show outlines and edges", "ワイヤーフレーム", "선으로 보기", "线框视图", "線框檢視"],
  component: ["Selected parts only", "選んだ部品だけ表示", "선택한 부품만 보기", "仅显示所选部件", "只顯示所選零件"],
  mass: ["Mass", "質量", "질량", "质量", "質量"],
  force: ["Force", "力", "힘", "力的大小与方向", "力"],
  thermal: ["Temperature", "温度", "온도", "温度", "溫度"],
  thermalOption: ["Temperature · environment checks", "温度（環境の確認）", "온도 · 환경 조회", "温度（环境查询）", "溫度（環境查詢）"],
  look: ["Inspection settings", "観察の設定", "관찰 설정", "观察设置", "觀察設定"],
  whole: ["Whole rocket", "ロケット全体", "기체 전체", "整枚火箭", "整個火箭"],
  selection: ["Selected parts and groups", "選んだ部品・グループ", "선택한 부품과 그룹", "所选部件和分组", "所選零件與群組"],
  scope: ["Apply to", "表示を変える対象", "표시 대상", "应用范围", "套用範圍"],
  opacity: ["Opacity", "不透明度", "불투명도", "不透明度", "不透明度"],
  section: ["Cut position", "断面の位置", "자르는 위치", "剖切位置", "剖切位置"],
  separation: ["Distance between parts", "部品を離す間隔", "부품을 벌리는 간격", "部件分开距离", "零件分開的間距"],
  percent: ["{name} (%)", "{name}（パーセント）", "{name}(퍼센트)", "{name}（百分比）", "{name}（百分比）"],
  slider: ["Adjust {name}", "{name}を調整", "{name} 조절", "调节{name}", "調整{name}"],
  connections: ["Show assembly connections", "組み立てのつながりを表示", "부품 연결 관계 표시", "显示装配连接", "顯示組裝連接"],
  restore: ["Return to exterior", "外観に戻る", "전체 모습으로 돌아가기", "返回整机外观", "回到火箭外觀"],
  cutHelp: ["The dashed line marks the cut in this teaching view. Outlines show parts already in the assembly.", "破線は学習用の断面位置を示します。輪郭には組み立て済みの部品が表示されます。", "점선은 교육용 단면의 위치입니다. 윤곽선은 이미 배치된 부품을 보여 줍니다.", "虚线标记教学剖面的位置。轮廓显示已经装配的部件。", "虛線標出教學剖面的位置。輪廓顯示已組裝的零件。"],
  explodedHelp: ["Parts move apart on screen. Dashed lines show how they connect in the assembly.", "画面上で部品を離して表示します。破線は組み立て時のつながりを示します。", "화면에서 부품을 벌려 보여 줍니다. 점선으로 조립 상태의 연결 관계를 확인할 수 있습니다.", "部件在画面上分开显示。虚线表示装配时的连接关系。", "零件在畫面上分開顯示。虛線標出組裝時的連接關係。"],
  emptySelection: ["Choose a visible part or group in the parts list.", "部品一覧から表示中の部品かグループを選んでください。", "부품 목록에서 표시 중인 부품이나 그룹을 선택하세요.", "请在部件列表中选择一个可见部件或分组。", "請從零件清單選擇可見的零件或群組。"],
  placementHelp: ["Use the part’s position controls to edit its placement from this view.", "この表示中は、部品の位置設定から配置を編集できます。", "이 보기에서는 부품의 위치 설정을 열어 배치를 편집하세요.", "在此视图中，请使用部件的位置设置调整摆放。", "在這個檢視中，請透過零件的位置設定調整擺放。"],
  detailsMode: ["Editor mode", "編集モード", "편집 화면 모드", "编辑模式", "編輯模式"],
  basic: ["Basic", "基本モード", "기본 모드", "基本模式", "基本模式"],
  advanced: ["Advanced", "詳細モード", "고급 모드", "高级模式", "進階模式"],
  technical: ["Assembly details", "組み立ての詳細", "조립 세부 정보", "装配详情", "組裝詳細資料"],
  revisions: ["Version and revisions", "データの版と改訂", "데이터 버전 및 변경 번호", "版本与修订号", "版本與修訂編號"],
  viewBudget: ["Display resources", "表示リソース", "화면 표시 자원", "显示资源", "顯示資源"],
  vertices: ["Visible display vertices", "表示中の頂点", "표시 중인 외형 정점", "可见外形顶点", "可見外形頂點"],
  approvedSource: ["Approved input from the independent experiment", "独立実験の確認済み入力", "독립 실험에서 확인한 입력값", "独立实验已确认的输入", "獨立實驗已確認的輸入值"],
  openExperiment: ["Go to experiment settings", "実験の設定を開く", "실험 설정 열기", "前往实验设置", "前往實驗設定"],
  unavailable: ["This view has no value from the linked experiment. Connect a supported experiment and check its inputs first.", "関連付けた実験から表示できる値がありません。対応する実験を選び、入力値を確認してください。", "연결한 실험에 이 보기에서 쓸 값이 없습니다. 지원하는 실험을 연결하고 입력값을 확인하세요.", "关联的实验没有可用于此视图的数值。请先关联支持的实验，并检查输入值。", "連結的實驗沒有可供此檢視使用的數值。請先連結支援的實驗並確認輸入值。"],
  massHelp: ["Mass values are available in the constant-force, damping and two-body gravity experiments.", "一定の力、減衰、二体重力の実験で質量を確認できます。", "일정한 힘, 저항으로 느려지는 운동, 두 물체의 중력 실험에서 질량을 확인할 수 있습니다.", "恒力、阻尼运动和双体引力实验提供质量输入。", "定力、阻尼運動和雙體重力實驗提供質量輸入。"],
  forceHelp: ["The constant-force experiment reports its approved force along the X axis.", "一定の力の実験では、確認済みの X 軸方向の力を表示します。", "일정한 힘 실험에서 확인한 X축 방향 힘을 표시합니다.", "恒力实验可显示已确认的 X 轴方向作用力。", "定力實驗可顯示已確認的 X 軸方向作用力。"],
  thermalHelp: ["Temperature is available in the independent environment checks. This assembly has no temperature data to display.", "温度は独立した環境の確認で調べられます。この組み立てには表示できる温度データがありません。", "온도는 독립 환경 조회에서 확인할 수 있습니다. 이 조립 화면에 표시할 온도 데이터는 없습니다.", "可在独立环境查询中查看温度。当前装配没有可显示的温度数据。", "可在獨立環境查詢中查看溫度。這個組裝配置沒有可顯示的溫度資料。"],
} as const satisfies Record<string, Translation>;

export function vehicleViewText(locale: Locale) {
  return (key: keyof typeof vehicleViewMessages, args: Readonly<Record<string, string>> = {}) =>
    translate(locale, vehicleViewMessages[key]).replace(/\{(\w+)\}/g, (token, name: string) => args[name] ?? token);
}
