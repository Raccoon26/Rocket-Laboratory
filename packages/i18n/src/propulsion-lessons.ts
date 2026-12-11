import { translate } from "./locale";
import type { Locale, Translation } from "./locale";

export const propulsionLessonMessages = {
  "summary.solid": ["Solid propulsion is named for the solid state of the propellant before use.","固体推進という名前は、使う前の推進剤が固体であることに由来します。","고체 추진은 사용하기 전 추진제가 고체라는 데서 붙은 이름입니다.","固体推进按使用前推进剂的固态特征命名。","固態推進是依使用前推進劑呈固態而命名。"],
  "summary.liquid": ["Liquid propulsion is named for the liquid state of the propellant before use.","液体推進という名前は、使う前の推進剤が液体であることに由来します。","액체 추진은 사용하기 전 추진제가 액체라는 데서 붙은 이름입니다.","液体推进按使用前推进剂的液态特征命名。","液態推進是依使用前推進劑呈液態而命名。"],
  "summary.hybrid": ["Hybrid propulsion uses propellants in different physical states within one system, such as a solid and a liquid.","ハイブリッド推進では、一つの方式で固体と液体など、異なる状態の推進剤を扱います。","하이브리드 추진은 한 추진 계통에서 고체와 액체처럼 서로 다른 상태의 추진제를 쓰는 방식입니다.","混合推进在同一系统中使用物理状态不同的推进剂，例如固态和液态。","混合式推進在同一系統中使用物態不同的推進劑，例如固態與液態。"],
  "summary.custom": ["Name a fictional category and describe what it represents in your model.","架空の方式に名前を付け、この模型で何を表すかをメモできます。","가상 방식에 이름을 붙이고 모형에서 무엇을 뜻하는지 적을 수 있습니다.","为虚构类别命名，并说明它在模型中代表什么。","為虛構類別命名，並記下它在模型中代表的意思。"],
  "detail.solid": ["A solid tends to retain its shape. The classification describes its starting state. To understand the resulting motion in general, consider how momentum passes between the object and material moving away from it.","固体は形を保ちやすい物質です。この分類は最初の状態に注目します。運動の基本を考えるときは、物体とそこから離れる物質の間で運動量がどう移るかに着目します。","고체는 모양을 유지하는 성질이 있습니다. 이 분류의 기준은 추진제의 처음 상태입니다. 운동의 원리를 이해하려면 물체와 그 물체에서 멀어지는 물질이 어떻게 운동량을 주고받는지 살펴보세요.","固体通常能保持自身形状。这个类别描述起始状态。理解一般运动原理时，可以观察物体与离开它的物质如何交换动量。","固體通常會維持本身形狀。這項分類描述起始物態。了解運動原理時，可以觀察物體和離開它的物質如何交換動量。"],
  "detail.liquid": ["A liquid can flow and take the shape of its container. That property identifies the category. The general explanation for motion is still an exchange of momentum between an object and material moving away from it.","液体は流れ、容器に沿って形を変えます。この性質が分類の手がかりです。物体とそこから離れる物質の運動は、固体の場合と同じく運動量のやり取りで考えられます。","액체는 흐를 수 있고 용기에 맞춰 모양이 바뀝니다. 이 성질로 물질의 상태를 구분합니다. 운동의 기본 원리는 고체의 경우와 마찬가지로 물체와 멀어지는 물질 사이의 운동량 교환입니다.","液体可以流动，并会随容器改变形状。这些性质用于辨别物态。运动的一般解释仍是物体与离开它的物质交换动量。","液體可以流動，也會依容器改變形狀。這些特性可用來辨別物態；運動的一般原理仍是物體與離開它的物質交換動量。"],
  "detail.hybrid": ["The category highlights a difference in states of matter. Energy can change form as a system moves, and momentum describes how motion is shared in a direction. A list of states alone gives no measure of either change.","この分類では物質の状態の違いに着目します。運動の過程でエネルギーは形を変え、運動量はどの向きに動きが伝わるかを考える手がかりになります。状態の名前だけでは、変化の大きさは分かりません。","이 분류는 물질의 상태가 서로 다르다는 점에 주목합니다. 운동 과정에서 에너지의 형태가 달라질 수 있고, 운동량에는 움직이는 방향이 포함됩니다. 물질의 상태만으로 두 양의 변화를 알 수는 없습니다.","这个类别突出物态的差异。物体运动时，能量可以改变形式，而动量含有方向信息。只知道物态，无法确定两者变化的大小。","這項分類著重物態的差別。物體運動時，能量可以轉換形式，而動量包含方向資訊。單靠物態無法知道兩者變化的大小。"],
  "detail.custom": ["A fictional name helps organize your notes. You can still discuss the same ideas about forces, motion and energy while treating your label as part of the story.","架空の名前は、模型のメモを整理するために使えます。物語の設定と分けて、力・運動・エネルギーの基本を考えましょう。","가상의 이름은 모형의 학습 메모를 정리하는 데 쓸 수 있습니다. 가상 설정을 이야기의 일부로 두고 힘·운동·에너지의 개념을 살펴보세요.","虚构名称可用来整理模型笔记。可以把名称保留为故事设定，同时讨论力、运动和能量的基本概念。","虛構名稱可以用來整理模型筆記。把名稱當成故事設定，再討論力、運動與能量的基本概念。"],
  "scope": ["Qualitative comparisons of propellant state, forces, motion and energy for a classroom model.","模型の学習を通して、推進剤の状態と力・運動・エネルギーの関係を定性的に考えます。","가상 모형에서 추진제의 상태와 힘·운동·에너지의 관계를 정성적으로 살펴봅니다.","通过课堂模型定性比较推进剂状态，并了解力、运动和能量的关系。","透過課堂模型定性比較推進劑的物態，並了解力、運動與能量的關係。"],
  "limits": ["The learning settings carry no mass, thrust, speed, acceleration or flight-time calculations.","学習用の設定には、質量・推力・速さ・加速度・飛行時間の計算は含まれません。","교육 설정에서는 질량, 추진력, 속력, 가속도, 비행 시간을 계산하지 않습니다.","教学设置不计算质量、推力、速率、加速度或飞行时间。","教學設定不會計算質量、推力、速率、加速度或飛行時間。"],
  "fuelAbout.solid": ["A label for a fictional example in the solid state.","固体の状態を示す架空の例です。","가상의 물질이 고체 상태임을 나타내는 예제입니다.","表示虚构物质处于固态的示例。","用於表示虛構物質處於固態的範例。"],
  "fuelAbout.liquid": ["A label for a fictional example in the liquid state.","液体の状態を示す架空の例です。","가상의 물질이 액체 상태임을 나타내는 예제입니다.","表示虚构物质处于液态的示例。","用於表示虛構物質處於液態的範例。"],
  "fuelAbout.mixed": ["A learning example for identifying more than one state of matter.","物質の状態が複数あることを学ぶための見本です。","서로 다른 물질 상태를 구분해 보는 학습 예제입니다.","用于认识多种物态的教学示例。","用來認識多種物態的教學範例。"],
  "fuelAbout.custom": ["A fictional label that you can name for your model.","模型に合わせて名前を付けられる架空の分類です。","가상 모형에 맞추어 이름을 붙일 수 있는 항목입니다.","可按模型需要命名的虚构类别。","可依模型需要命名的虛構類別。"],
  "term.propellant": ["Propellant","推進剤","추진제","推进剂","推進劑"],
  "term.state": ["State of matter","物質の状態","물질의 상태","物质状态","物質狀態"],
  "term.reaction": ["Action and reaction","作用と反作用","작용과 반작용","作用力与反作用力","作用力與反作用力"],
  "term.momentum": ["Momentum","運動量","운동량","动量","動量"],
  "term.energy": ["Energy","エネルギー","에너지","能量","能量"],
  "meaning.propellant": ["The material involved in producing motion by being expelled. Fuel is the part that supplies energy when a chemical reaction is involved.","放出することで運動を生む物質を推進剤と呼びます。化学反応を使う場合、燃料はエネルギーを供給する役割を持ちます。","밖으로 내보내면서 운동을 일으키는 데 쓰는 물질입니다. 화학 반응을 이용할 때 연료는 에너지를 공급하는 역할을 가리킵니다.","用于通过向外排出而产生运动的物质。在涉及化学反应时，燃料承担供能作用。","藉由排出來產生運動的物質。涉及化學反應時，燃料負責提供能量。"],
  "meaning.state": ["A form such as solid, liquid or gas. State describes how matter behaves, including how it holds its shape or flows.","固体・液体・気体などの区別です。形の保ち方や流れ方といった物質の性質を表します。","고체·액체·기체와 같이 물질을 구분하는 방식입니다. 물질이 모양을 유지하는지, 흐르는지 등을 설명합니다.","固态、液态、气态等形态，描述物质保持形状或流动的方式。","固態、液態和氣態等形態，可以描述物質如何保持形狀或流動。"],
  "meaning.reaction": ["Two interacting objects exert forces on each other of equal strength and opposite directions. Each force acts on a different object.","相互に作用する二つの物体には、大きさが同じで向きが逆の力が働きます。それぞれの力が作用する物体は異なります。","서로 상호작용하는 두 물체는 크기가 같고 방향이 반대인 힘을 서로에게 가합니다. 두 힘은 각각 다른 물체에 작용합니다.","两个相互作用的物体彼此施加大小相等、方向相反的力。这两个力分别作用在不同物体上。","兩個互相作用的物體施加大小相等、方向相反的力。這兩個力各自作用在不同物體上。"],
  "meaning.momentum": ["A measure of motion that depends on mass and velocity, including direction. When the total external force on a system is zero, its total momentum stays constant.","質量と向きを含む速度で決まる、運動を表す量です。系に働く外力の合計がゼロなら、系全体の運動量は一定です。","질량과 방향을 포함한 속도로 정해지는 운동의 양입니다. 계에 작용하는 외력의 합이 0이면 전체 운동량이 일정하게 유지됩니다.","由质量和速度决定、具有方向的运动量。系统受到的合外力为零时，总动量保持不变。","由質量與速度共同決定且具有方向的物理量。系統的合外力為零時，總動量維持不變。"],
  "meaning.energy": ["A quantity that can move between objects or change form. One form is the kinetic energy of a moving object.","物体の間を移ったり、形を変えたりする量です。運動する物体の運動エネルギーはその一つです。","물체 사이에서 전달되거나 형태가 바뀔 수 있는 양입니다. 움직이는 물체는 에너지의 한 형태인 운동 에너지를 가집니다.","可以在物体之间传递或改变形式的量。物体运动时具有动能，这是能量的一种形式。","可以在物體之間轉移或轉換形式的物理量。運動物體具有動能，這是能量的一種形式。"],
  "source.nasa-intro": ["NASA · What Is a Rocket?","NASA・ロケットとは","NASA · 로켓이란?","NASA · 什么是火箭？","NASA · 什麼是火箭？"],
  "source.nasa-classification": ["NASA Science · Propulsion categories from Basics of Space Flight","NASA Science・宇宙飛行の基礎にある推進方式の分類","NASA Science · 우주 비행 기초의 추진 방식 분류","NASA Science ·《航天基础》中的推进类别","NASA Science ·《太空飛行基礎》的推進分類"],
  "source.openstax-momentum": ["OpenStax · Conservation of linear momentum","OpenStax・直線運動の運動量保存","OpenStax · 선운동량 보존","OpenStax · 线动量守恒","OpenStax · 線動量守恆"],
} as const satisfies Record<string, Translation>;

export function propulsionLessonText(locale: Locale) {
  return (key: keyof typeof propulsionLessonMessages) => translate(locale, propulsionLessonMessages[key]);
}
