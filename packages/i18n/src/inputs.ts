import { translate } from "./locale";
import type { Locale, Translation } from "./locale";
import { experimentNames, fieldDefinitions, modelScopes } from "./experiments";
import { uiText } from "./ui";

export const inputWords = {
  physics: ["Physics", "物理", "물리", "物理", "物理"],
  environment: ["Environment", "環境", "환경", "环境", "環境"],
  "model": ["Choose a model","モデルを選択","모델 선택","选择模型","選擇模型"],
  fields: ["Input values", "入力値", "입력값", "输入值", "輸入值"],
  "scope": ["Where this model applies","モデルの適用範囲","모델을 쓸 수 있는 범위","模型适用范围","模型適用範圍"],
  defaults: ["Restore defaults", "初期値に戻す", "기본값 복원", "恢复默认值", "恢復預設值"],
  cancel: ["Cancel edits", "編集を取り消す", "편집 취소", "取消编辑", "取消編輯"],
  "validate": ["Check inputs","入力値を確認","입력값 확인","检查输入值","檢查輸入值"],
  "query": ["Show result","結果を表示","결과 보기","查看结果","顯示結果"],
  "busy": ["Checking or calculating…","入力値の確認または計算中…","입력값을 확인하거나 계산하는 중…","正在检查输入或计算…","正在檢查輸入值或進行計算…"],
  "approved": ["Inputs are ready","入力値を確認しました","입력값을 확인했습니다","输入值已检查","輸入值已檢查"],
  "formatting": ["Use a decimal point or an exponent, such as −1.2e3. Leave out digit separators.","小数点や指数表記（−1.2e3 など）を使えます。桁区切りは入れないでください。","소수점이나 지수 표기(예: −1.2e3)를 사용하세요. 자릿수 구분 기호는 빼 주세요.","可以使用小数点或指数写法，例如 −1.2e3。请勿使用千位分隔符。","可以使用小數點或指數寫法，例如 −1.2e3。請勿加上千位分隔符號。"],
  default: ["Default", "初期値", "기본값", "默认值", "預設值"],
  range: ["Range", "範囲", "범위", "范围", "範圍"],
  unit: ["Unit", "単位", "단위", "单位", "單位"],
  issues: ["Check these inputs", "次の入力を確認", "다음 입력을 확인하세요", "检查以下输入", "檢查以下輸入"],
  "advanced": ["More environment settings","環境の詳細設定","환경 세부 설정","更多环境设置","更多環境設定"],
  "rows": ["Gas values by height","高さごとの気体の値","높이별 기체 값","各高度的气体数据","各高度的氣體資料"],
  row: ["Row", "行", "행", "行", "列"],
  addRow: ["Add row", "行を追加", "행 추가", "添加行", "新增列"],
  removeRow: ["Remove last row", "最後の行を削除", "마지막 행 삭제", "删除最后一行", "刪除最後一列"],
  "profileId": ["Environment ID","環境ID","환경 ID","环境标识","環境識別碼"],
  profileName: ["Name", "名前", "이름", "名称", "名稱"],
  description: ["Description", "説明", "설명", "描述", "描述"],
  weather: ["Weather illustration", "天候の表示", "기상 표현", "天气示意", "天氣示意"],
  unspecified: ["Unspecified", "未指定", "미지정", "未指定", "未指定"],
  clear: ["Clear", "晴れ", "맑음", "晴朗", "晴朗"],
  cloudy: ["Cloudy", "曇り", "흐림", "阴天", "陰天"],
  "next": ["Inputs used for this result","この結果の入力値","이 결과에 사용한 입력값","得出此结果所用的输入值","得出這項結果所用的輸入值"],
  orientation: ["Rotation angle", "回転角", "회전각", "转角", "轉角"],
  "rowCount": ["Number of heights","設定した高さの数","설정한 높이 수","已设置的高度数量","已設定的高度數量"],
} satisfies Record<string, Translation>;

export const inputIssues = {
  missing: ["Enter a value.", "値を入力してください。", "값을 입력하세요.", "请输入数值。", "請輸入數值。"],
  "incomplete": ["Finish entering the number or exponent.","数値または指数の入力を最後まで続けてください。","숫자나 지수 표기를 끝까지 입력하세요.","请补全数值或指数。","請把數值或指數輸入完整。"],
  syntax: ["Enter a complete number without grouping or unit text.", "区切り文字や単位を含めずに数値を入力してください。", "구분 기호와 단위 문자 없이 숫자 전체를 입력하세요.", "请输入不含分组符和单位的完整数值。", "請輸入不含分組符及單位的完整數值。"],
  length: ["Enter at most 96 characters.", "96 文字以内で入力してください。", "96자 이내로 입력하세요.", "请输入不超过 96 个字符。", "請輸入不超過 96 個字元。"],
  overflow: ["Enter a smaller magnitude.", "絶対値を小さくしてください。", "절댓값을 줄이세요.", "请减小数值的绝对值。", "請減小數值的絕對值。"],
  "underflow": ["This number is too close to zero. Enter a value farther from zero.","0に近すぎる数値です。0からもう少し離れた値を入力してください。","0에 너무 가까워 처리할 수 없습니다. 0에서 더 먼 값을 입력하세요.","这个数值离零太近，无法处理。请输入离零更远的值。","這個數值太接近零，無法處理。請輸入離零更遠的值。"],
  nonfinite: ["Enter a finite number.", "有限な数値を入力してください。", "유한한 숫자를 입력하세요.", "请输入有限数值。", "請輸入有限數值。"],
  "INVALID_UNIT": ["Select a unit from this field’s list.","この項目の一覧から単位を選んでください。","이 항목의 목록에서 단위를 선택하세요.","请从此输入项的列表中选择单位。","請從這個欄位的清單選擇單位。"],
  OUT_OF_RANGE: ["Enter a value inside the stated range.", "表示された範囲内の値を入力してください。", "표시된 범위 안의 값을 입력하세요.", "请输入指定范围内的数值。", "請輸入指定範圍內的數值。"],
  INVALID_RANGE: ["Check the stated bounds and related values.", "範囲と関連する値を確認してください。", "표시된 범위와 관련 값을 확인하세요.", "请检查范围和相关数值。", "請檢查範圍及相關數值。"],
  INVALID_SEQUENCE: ["Heights must increase from one row to the next.", "行の高さを昇順にしてください。", "높이를 행마다 증가하도록 입력하세요.", "各行高度必须递增。", "各列高度必須遞增。"],
  UNSUPPORTED_VERSION: ["Load the current model inputs.", "現在のモデル入力を読み込んでください。", "현재 버전의 모델 입력을 불러오세요.", "请加载当前版本的模型输入。", "請載入目前版本的模型輸入。"],
  INVALID_ID: ["Check identifiers and select the matching model.", "識別子とモデルの組み合わせを確認してください。", "식별자와 적용 모델을 확인하세요.", "请核对标识符及对应模型。", "請核對識別碼及對應模型。"],
  DUPLICATE: ["Each input field may appear once.", "各項目は一度だけ入力できます。", "각 입력 필드는 한 번만 사용할 수 있습니다.", "每个输入字段只能出现一次。", "每個輸入欄位只能出現一次。"],
  LIMIT_EXCEEDED: ["Reduce the size of the input.", "入力サイズを減らしてください。", "입력 크기를 줄이세요.", "请缩小输入大小。", "請縮小輸入大小。"],
  "NUMERIC_ERROR": ["The model cannot calculate with this value. Check the unit and the allowed range.","この値では計算できません。単位と入力範囲を確認してください。","이 값으로는 계산할 수 없습니다. 단위와 허용 범위를 확인하세요.","模型无法使用此值进行计算。请检查单位和允许的范围。","模型無法使用這個值計算。請檢查單位與允許範圍。"],
  "idealGas": ["Check pressure = density × specific gas constant × absolute temperature.","圧力＝密度×比気体定数×絶対温度になるように値を確認してください。","기압 = 밀도 × 비기체상수 × 절대온도에 맞도록 값을 확인하세요.","请核对气压 = 密度 × 比气体常数 × 绝对温度。","請核對氣壓 = 密度 × 比氣體常數 × 絕對溫度。"],
  other: ["Check the field and its related inputs.", "項目と関連入力を確認してください。", "해당 필드와 관련 입력을 확인하세요.", "请检查此字段及相关输入。", "請檢查此欄位及相關輸入。"],
  "connection": ["The calculation could not start on this device. Reload the page and try again.","この端末で計算を開始できませんでした。ページを再読み込みしてからやり直してください。","이 기기에서 계산을 시작하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하세요.","无法在此设备上开始计算。请刷新页面后重试。","無法在這部裝置上開始計算。請重新載入頁面後再試一次。"],
  "profileName": ["Enter a name for this environment.","この環境の名前を入力してください。","이 환경의 이름을 입력하세요.","请输入此环境的名称。","請輸入這個環境的名稱。"],
  "INVALID_PAYLOAD": ["Some inputs could not be read. Check the fields and try again.","一部の入力値を読み取れませんでした。入力項目を確認してからやり直してください。","일부 입력값을 읽지 못했습니다. 입력 항목을 확인하고 다시 시도하세요.","无法读取部分输入值。请检查输入项后重试。","無法讀取部分輸入值。請檢查欄位後再試一次。"],
} satisfies Record<string, Translation>;

export const fieldNames: Record<string, Translation> = {
  mass: ["Mass", "質量", "질량", "质量", "質量"],
  force: ["Force along X", "X 軸方向の力", "X축 방향 힘", "X 轴方向的力", "X 軸方向的力"],
  "damping-time": ["Time to slow down (damping time)","減速の時間尺度（減衰時定数）","느려지는 시간 척도(감쇠 시간)","减速的时间尺度（阻尼时间常数）","減速的時間尺度（阻尼時間常數）"],
  "min-separation": ["Minimum center separation", "中心間の最小距離", "중심 간 최소 거리", "中心最小间距", "中心最小間距"],
  "spin-z": ["Angular velocity about Z", "Z 軸まわりの角速度", "Z축 각속도", "绕 Z 轴的角速度", "繞 Z 軸的角速度"],
  "geometric-altitude": ["Geometric altitude", "幾何高度", "기하 고도", "几何高度", "幾何高度"],
  "geopotential-altitude": ["Geopotential altitude", "ジオポテンシャル高度", "지오포텐셜 고도", "位势高度", "位勢高度"],
  latitude: ["Latitude", "緯度", "위도", "纬度", "緯度"],
  longitude: ["Longitude", "経度", "경도", "经度", "經度"],
  height: ["Height above reference surface", "基準面からの高さ", "기준면 높이", "参考面以上高度", "參考面以上高度"],
  "spin-time": ["Time since the axes aligned","座標軸がそろってからの時間","좌표축이 일치한 뒤 흐른 시간","坐标轴对齐后经过的时间","座標軸對齊後經過的時間"],
  radius: ["Radius", "半径", "반지름", "半径", "半徑"],
  "surface-gravity": ["Surface gravity acceleration","表面の重力加速度","표면 중력 가속도","表面重力加速度","表面重力加速度"],
  "gas-constant": ["Specific gas constant", "比気体定数", "비기체상수", "比气体常数", "比氣體常數"],
  "row-height": ["Height", "高さ", "높이", "高度", "高度"],
  "row-temperature": ["Absolute temperature", "絶対温度", "절대온도", "绝对温度", "絕對溫度"],
  "row-pressure": ["Pressure", "気圧", "기압", "气压", "氣壓"],
  "row-density": ["Density", "密度", "밀도", "密度", "密度"],
};

function byField<T>(table: Readonly<Record<string, T>>, key: string) {
  const short = key.split(".").at(-1) ?? key;
  if (Object.hasOwn(table, key)) return table[key];
  return Object.hasOwn(table, short) ? table[short] : undefined;
}

export function inputText(locale: Locale) {
  const ui = uiText(locale);
  return {
    ui,
    word: (key: keyof typeof inputWords) => translate(locale, inputWords[key]),
    name: (key: string) => {
      const entry = byField(fieldNames, key);
      return entry ? translate(locale, entry) : ui("unknownInput");
    },
    profile: (key: keyof typeof experimentNames) => translate(locale, experimentNames[key]),
    scope: (key: keyof typeof modelScopes) => translate(locale, modelScopes[key]),
    definition: (key: string) => {
      const entry = byField(fieldDefinitions, key);
      return entry ? translate(locale, entry) : undefined;
    },
    issue: (key: string) => translate(locale, Object.hasOwn(inputIssues, key)
      ? inputIssues[key as keyof typeof inputIssues] : inputIssues.other),
  };
}
export type InputText = ReturnType<typeof inputText>;
