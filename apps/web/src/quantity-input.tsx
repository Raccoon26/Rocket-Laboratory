import { memo, useRef, useState } from "react";
import { defaultQuantity, displayQuantity, MAX_NUMBER_TEXT, normalizeQuantity } from "@rocket-laboratory/contracts/inputs";
import type { InputIssue, NumberFormat, QuantityDraft } from "@rocket-laboratory/contracts/inputs";
import type { InputField } from "@rocket-laboratory/contracts/science";
import type { InputText } from "@rocket-laboratory/i18n/inputs";
import "./quantity-input.css";

export function inputMessage(text: InputText, issue: InputIssue): string {
  return text.issue(issue.number ?? (issue.fault?.field?.endsWith(".idealGas") ? "idealGas" : issue.fault?.code ?? "other"));
}

export const fieldElementId = (key: string) => "value-" + key;

export const QuantityInput = memo(function QuantityInput({ field, fieldKey, draft, issue, text, decimal, onEdit, onIssue } : {
  field: InputField; fieldKey: string; draft: QuantityDraft; issue?: InputIssue; text: InputText; decimal: NumberFormat;
  onEdit: (key: string, value: QuantityDraft) => void; onIssue: (key: string, issue: InputIssue) => void;
}) {
  const [composition, setComposition] = useState<string | null>(null);
  const activeComposition = useRef(false);
  const name = text.name(field.fieldId);
  const id = fieldElementId(fieldKey);
  const units = [...new Set([...field.displayUnits, field.unit])];
  const range = field.range;
  const base = defaultQuantity(field, decimal);
  const accept = (raw: string) => onEdit(fieldKey, { text: raw.slice(0, MAX_NUMBER_TEXT + 1), unit: draft.unit });

  function changeUnit(unit: string) {
    const current = normalizeQuantity(field, draft, decimal);
    if (!current.ok) { onIssue(fieldKey, current.issue); return; }
    const next = displayQuantity(field, current.value.value, unit, decimal);
    if (next) onEdit(fieldKey, next);
    else onIssue(fieldKey, { fault: { code: "NUMERIC_ERROR", field: fieldKey } });
  }

  return <div className="quantity-field">
    <label htmlFor={id}>{name}</label>
    <div className="quantity-control">
      <input id={id} type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
        value={composition ?? draft.text} aria-required="true" aria-invalid={Boolean(issue)} data-composing={composition !== null || undefined}
        aria-describedby={id + "-help" + (issue ? " " + id + "-error" : "")}
        onCompositionStart={event => { activeComposition.current = true; setComposition(event.currentTarget.value); }}
        onCompositionEnd={event => { activeComposition.current = false; setComposition(null); accept(event.currentTarget.value); }}
        onChange={event => {
          const raw = event.currentTarget.value;
          if (activeComposition.current || (event.nativeEvent as InputEvent).isComposing) setComposition(raw);
          else accept(raw);
        }} />
      {units.length > 1 ? <select aria-label={name + " · " + text.word("unit")} value={draft.unit}
        disabled={composition !== null} onChange={event => changeUnit(event.currentTarget.value)}>
        {units.map(unit => <option key={unit}>{unit}</option>)}
      </select> : <span className="fixed-unit">{field.unit}</span>}
    </div>
    <div className="field-help" id={id + "-help"}>
      <div>{text.definition(field.fieldId)}</div>
      {text.word("default")} {base.text} {base.unit}
      <span> · {text.word("range")} {range.minInclusive ? "[" : "("}{range.min}, {range.max}{range.maxInclusive ? "]" : ")"} {field.unit}</span>
    </div>
    {issue && <p className="field-error" id={id + "-error"}>{inputMessage(text, issue)}</p>}
  </div>;
});
