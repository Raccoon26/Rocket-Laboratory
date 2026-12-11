import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const vehicleMessages = {
  "intro": ["Choose a sample model and see how its parts fit together.","見本を選んで、部品がどのようにつながっているかを見てみましょう。","가상 로켓 예제를 골라 부품이 어디에 연결되는지 살펴보세요.","选择一个模型示例，看看各个部件如何连接。","選擇一個模型範例，看看各個零件如何連接。"],
  "example": ["Assembly example","組み立ての見本","조립 예제","组装示例","組裝範例"],
  "single": ["Basic model","基本の模型","기본 로켓","基础模型","基礎模型"],
  "stack": ["Stacked model","重ねた模型","층을 쌓은 로켓","多层模型","多層模型"],
  "partList": ["Parts list","部品一覧","부품 목록","部件列表","零件清單"],
  "selected": ["Selected part","選択中の部品","선택한 부품","选中的部件","選取的零件"],
  "parent": ["Attached to","つながっている部品","연결된 상위 부품","连接到","連接至"],
  "showPart": ["Show this part","この部品を表示","이 부품 표시","显示此部件","顯示此零件"],
  "shown": ["Shown","表示中","표시 중","已显示","已顯示"],
  "hidden": ["Hidden","非表示","숨겨짐","已隐藏","已隱藏"],
  "data": ["Assembly data","組み立てデータ","조립 데이터 확인","查看组装数据","查看組裝資料"],
  "scale": ["{value} relative units","{value}（相対単位）","상대 단위 {value}","{value} 相对单位","{value} 相對單位"],
  "verified": ["Assembly data checked.","組み立てデータを確認しました。","조립 데이터를 확인했습니다.","组装数据已检查。","組裝資料已檢查。"],
  "root": ["Whole model","模型全体","로켓 전체","整个模型","整個模型"],
  "body": ["Main body","機体の胴体","몸체","主体","主體"],
  "cap": ["Top cap","先端カバー","머리 덮개","顶部外罩","頂部外罩"],
  "fin-left": ["Left fin","左のフィン","왼쪽 날개","左侧尾翼","左側尾翼"],
  "fin-right": ["Right fin","右のフィン","오른쪽 날개","右侧尾翼","右側尾翼"],
  "lower-group": ["Lower group","下のまとまり","아래쪽 묶음","下部组件","下方組件"],
  "lower-body": ["Lower body","下の胴体","아래쪽 몸체","下部主体","下方主體"],
  "invalidJson": ["The assembly data could not be read. Select a sample model again.","組み立てデータを読み取れませんでした。見本を選び直してください。","조립 데이터를 읽을 수 없습니다. 예제를 다시 선택하세요.","无法读取组装数据，请重新选择示例。","無法讀取組裝資料，請重新選擇範例。"],
  "version": ["This version of the assembly data is unsupported. Select a sample model.","この版の組み立てデータは読めません。見本を選んでください。","지원하지 않는 조립 데이터 버전입니다. 예제를 선택하세요.","不支持此版本的组装数据，请选择一个示例。","不支援此版本的組裝資料，請選擇一個範例。"],
  "shape": ["Some assembly fields are invalid. Select a sample model again.","組み立てデータに無効な項目があります。見本を選び直してください。","조립 데이터에 잘못된 항목이 있습니다. 예제를 다시 선택하세요.","部分组装数据无效，请重新选择示例。","部分組裝資料無效，請重新選擇範例。"],
  "identifier": ["An assembly ID is invalid. Select a sample model again.","組み立てデータに無効なIDがあります。見本を選び直してください。","조립 데이터에 잘못된 ID가 있습니다. 예제를 다시 선택하세요.","组装数据中有无效的标识，请重新选择示例。","組裝資料中有無效的識別碼，請重新選擇範例。"],
  "numeric": ["A number is outside the allowed range. Select a sample model again.","範囲外の数値があります。見本を選び直してください。","범위를 벗어난 숫자가 있습니다. 예제를 다시 선택하세요.","有数值超出允许范围，请重新选择示例。","有數值超出允許範圍，請重新選擇範例。"],
  "limit": ["The assembly exceeds the data limit. Select a smaller sample.","組み立てデータが上限を超えています。小さい見本を選んでください。","조립 데이터가 허용 크기를 넘었습니다. 더 작은 예제를 선택하세요.","组装数据超出限制，请选择较小的示例。","組裝資料超過限制，請選擇較小的範例。"],
  "duplicate": ["Two entries use the same ID or slot. Select a sample model again.","同じIDや取り付け位置が使われています。見本を選び直してください。","같은 ID나 부착 위치를 여러 항목이 사용합니다. 예제를 다시 선택하세요.","有条目使用了相同的标识或连接位置，请重新选择示例。","有項目使用相同的識別碼或連接位置，請重新選擇範例。"],
  "rootError": ["The assembly must have one main group. Select another sample.","模型全体をまとめる項目が一つ必要です。別の見本を選んでください。","로켓 전체를 묶는 항목이 하나 필요합니다. 다른 예제를 선택하세요.","组装结构必须有一个主组件，请选择其他示例。","組裝結構必須有一個主組件，請選擇其他範例。"],
  "parentError": ["A part links to a missing parent. Select another sample.","つながる先の部品が見つかりません。別の見本を選んでください。","연결된 상위 부품을 찾을 수 없습니다. 다른 예제를 선택하세요.","有部件连接到了不存在的上级部件，请选择其他示例。","有零件連到不存在的上層零件，請選擇其他範例。"],
  "cycle": ["Part connections form a loop. Select another sample.","部品のつながりが輪になっています。別の見本を選んでください。","부품 연결이 서로를 가리키는 고리를 이룹니다. 다른 예제를 선택하세요.","部件连接形成了循环，请选择其他示例。","零件連接形成了循環，請選擇其他範例。"],
  "slot": ["A part does not fit its assigned slot. Select another sample.","取り付け位置と部品の組み合わせが不正です。別の見本を選んでください。","부품과 부착 위치가 맞지 않습니다. 다른 예제를 선택하세요.","部件与指定的连接位置不匹配，请选择其他示例。","零件與指定的連接位置不相符，請選擇其他範例。"],
  "asset": ["An appearance reference is invalid. Select another sample.","外観データの参照先が不正です。別の見本を選んでください。","외형 데이터 참조가 잘못됐습니다. 다른 예제를 선택하세요.","外观资源的引用无效，请选择其他示例。","外觀資源的參照無效，請選擇其他範例。"],
  "noCanvas": ["The 2D view is unavailable. You can still use the parts list.","2D画面を表示できません。部品一覧は引き続き使えます。","2D 화면을 볼 수 없습니다. 부품 목록은 계속 사용할 수 있습니다.","二维视图不可用，仍可使用部件列表。","無法顯示 2D 視圖，仍可使用零件清單。"],
} satisfies Record<string, Translation>;

export type VehicleKey = keyof typeof vehicleMessages;

export function vehicleText(locale: Locale) {
  return (key: VehicleKey) => translate(locale, vehicleMessages[key]);
}
