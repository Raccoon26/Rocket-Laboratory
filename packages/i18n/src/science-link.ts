import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const scienceLinkMessages = {
  open: ["Physics experiments","物理実験","물리 실험","物理实验","物理實驗"],
  openRelated: ["Open {name}","「{name}」を開く","{name} 열기","打开“{name}”","開啟「{name}」"],
  close: ["Close physics experiments","物理実験を閉じる","물리 실험 닫기","关闭物理实验","關閉物理實驗"],
  choose: ["Choose experiment","実験を選ぶ","실험 선택","选择实验","選擇實驗"],
  conditions: ["Experiment conditions","実験の条件","실험 조건","实验条件","實驗條件"],
  explain: ["Link an independent experiment to this rocket to organize your work. Set the experiment’s inputs here.","独立した物理実験をこのロケットに関連付けて整理できます。実験に使う値はここで指定します。","독립 실험을 이 로켓에 연결해 정리할 수 있습니다. 실험에 쓸 값은 여기서 직접 정합니다.","可以将独立物理实验关联到这枚火箭，便于整理。请在此设置实验输入。","可將獨立物理實驗連結至這個火箭，方便整理。請在這裡設定實驗輸入。"],
  environment: ["Open environmental checks","環境の確認を開く","환경 조회 열기","打开环境查询","開啟環境查詢"],
  confirm: ["Check input values","入力値を確認","입력값 확인","检查输入值","檢查輸入值"],
  pending: ["Check the edited values before linking or starting the experiment.","編集した値は、実験を関連付けたり開始したりする前に確認してください。","실험을 연결하거나 시작하기 전에 편집한 값을 확인하세요.","请先检查编辑后的值，再关联或开始实验。","請先檢查編輯後的數值，再連結或開始實驗。"],
  ready: ["Input values checked by the CPU.","CPU が入力値を確認しました。","CPU에서 입력값을 확인했습니다.","CPU 已检查输入值。","CPU 已檢查輸入值。"],
  checking: ["Checking the experiment inputs…","実験の入力値を確認中…","실험 입력을 확인하는 중…","正在检查实验输入…","正在檢查實驗輸入…"],
  last: ["Last checked values","最後に確認した値","마지막으로 확인한 값","上次检查的输入值","上次確認的數值"],
  inputData: ["Checked input data","確認済みの入力データ","확인한 입력 데이터","已检查的输入数据","已確認的輸入資料"],
  linkData: ["Experiment link data","実験の関連付けデータ","실험 연결 데이터","实验关联数据","實驗連結資料"],
  loadLinked: ["Use linked values","関連付けた値を使う","연결한 값 불러오기","使用已关联的值","使用已連結的數值"],
  restore: ["Restore checked values","確認済みの値に戻す","확인한 값으로 되돌리기","恢复已检查的值","還原已確認的數值"],
  reset: ["Restore default values","初期値に戻す","기본값으로 돌아가기","恢复默认值","還原預設值"],
  link: ["Link experiment","実験を関連付ける","실험 연결","关联实验","連結實驗"],
  unlink: ["Unlink experiment","実験の関連付けを解除","실험 연결 해제","取消关联实验","解除實驗連結"],
  linked: ["Linked experiment · {name}","関連付けた実験 · {name}","연결한 실험 · {name}","已关联的实验 · {name}","已連結的實驗 · {name}"],
  noLink: ["No experiment linked","実験の関連付けは未設定です","연결한 실험이 없습니다","尚未关联实验","尚未連結實驗"],
  source: ["Linked from an engine lesson","エンジンの学習項目からの関連付け","엔진 학습 자료에서 열었습니다","从发动机学习条目打开","從引擎學習項目開啟"],
  showResult: ["View experiment results","実験結果を見る","실험 결과 보기","查看实验结果","查看實驗結果"],
  results: ["Independent experiment results","独立実験の結果","독립 실험 결과","独立实验结果","獨立實驗結果"],
  limited: ["Limited means there is evidence for the stated conditions and assumptions.","限定的な検証は、記載された条件と仮定の範囲に検証根拠があることを示します。","제한적 검증은 여기에 적힌 조건과 가정에서 검증 근거가 있다는 뜻입니다.","有限验证表示已有证据支持这里列出的条件和假设。","有限驗證表示已有證據支持這裡列出的條件與假設。"],
  details: ["What can this experiment calculate?","この実験で計算できる範囲","이 실험에서 계산할 수 있는 범위","这个实验能计算什么？","這個實驗能計算什麼？"],
  sourceDocs: ["Model evidence and assumptions","モデルの根拠と仮定","모델의 근거와 가정","模型依据和假设","模型的依據與假設"],
  interpret: ["Read the position, speed and direction for the objects in the experiment. Check the exact values and model version under calculation details.","実験に登場する物体の位置、速さ、進む向きを確認できます。正確な値とモデルの版は計算の詳細で確認できます。","실험 물체의 위치, 속력과 이동 방향을 살펴보세요. 정확한 값과 모델 버전은 계산 세부 정보에서 확인할 수 있습니다.","查看实验物体的位置、速率和运动方向。精确数值与模型版本可在计算详情中找到。","查看實驗物體的位置、速率和移動方向。精確數值與模型版本可在計算詳細資料中找到。"],
  stored: ["Experiment history","実験の記録","실험 기록","实验记录","實驗記錄"],
  record: ["{name} · assembly revision {number}","{name} · 組み立て版 {number}","{name} · 조립 리비전 {number}","{name} · 组装修订版 {number}","{name} · 組裝修訂版 {number}"],
  pause: ["Pause","一時停止","일시정지","暂停","暫停"],
  resume: ["Resume","再開","계속 실행","继续运行","繼續執行"],
  stop: ["Cancel experiment","実験を中止","실험 취소","取消实验","取消實驗"],
  paused: ["Experiment paused.","実験を一時停止しました。","실험을 일시정지했습니다.","实验已暂停。","實驗已暫停。"],
  cancelled: ["Experiment cancelled.","実験を中止しました。","실험을 취소했습니다.","实验已取消。","實驗已取消。"],
  direction: ["Direction of motion","進む向き","이동 방향","运动方向","移動方向"],
  atRest: ["Stationary","静止中","정지 상태","静止","靜止"],
  referenceError: ["This experiment or its link is unavailable. Choose a supported experiment and check its inputs again.","実験または関連付けを確認できませんでした。対応する実験を選び、入力値を確認してください。","실험이나 연결을 확인할 수 없습니다. 지원하는 실험을 고른 뒤 입력값을 다시 확인하세요.","无法使用这个实验或关联。请选择受支持的实验并重新检查输入。","無法使用這個實驗或連結。請選擇支援的實驗，再檢查輸入值。"],
  limitError: ["This experiment link or record is too large. Check the values and try again.","実験の関連付けまたは記録が上限を超えています。入力値を確認してやり直してください。","실험 연결이나 기록이 크기 상한을 넘었습니다. 값을 확인한 뒤 다시 시도하세요.","实验关联或记录超出大小限制。请检查数值后重试。","實驗連結或記錄超出大小上限。請檢查數值後再試。"],
} as const satisfies Record<string, Translation>;

export function scienceLinkText(locale: Locale) {
  return (key: keyof typeof scienceLinkMessages, args: Readonly<Record<string, string>> = {}) =>
    translate(locale, scienceLinkMessages[key]).replace(/\{(\w+)\}/g, (token, name: string) => args[name] ?? token);
}
