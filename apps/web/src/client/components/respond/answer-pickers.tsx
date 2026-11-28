import type { ReactNode } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { type ControlProps, labelOf } from "./answer-control";
import { OtherText } from "./answer-options";

interface Item {
  value: string;
  label: string;
  avatarUrl?: string | null | undefined;
}

function OptionSearch(props: ControlProps) {
  const { question, value, onValueChange, legendId } = props;
  const items: Item[] = question.options.map((o, index) => ({
    value: o.id,
    label: labelOf(question, index),
  }));
  const chosen = items.filter((item) => value.optionIds.includes(item.value));
  const trigger = (
    <ComboboxTrigger aria-labelledby={legendId}>
      <ComboboxValue>{() => namesOf(chosen, "Choose")}</ComboboxValue>
    </ComboboxTrigger>
  );
  const content = (
    <ComboboxContent aria-label={question.prompt}>
      <ComboboxInput aria-label="Search the options" placeholder="Search" />
      <ComboboxEmpty>No option matches that.</ComboboxEmpty>
      <ComboboxList>
        {(item: Item) => (
          <ComboboxItem key={item.value} value={item}>
            <span className="flex-1 truncate">{item.label}</span>
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  );
  return (
    <div className="flex flex-col gap-1">
      {question.type === "single" ? (
        <Combobox<Item>
          items={items}
          value={chosen[0] ?? null}
          isItemEqualToValue={(a, b) => a.value === b.value}
          onValueChange={(next) => onValueChange({ ...value, optionIds: next ? [next.value] : [] })}
        >
          {trigger}
          {content}
        </Combobox>
      ) : (
        <Combobox<Item, true>
          multiple
          items={items}
          value={chosen}
          isItemEqualToValue={(a, b) => a.value === b.value}
          onValueChange={(next) => {
            const ids = next.map((item) => item.value);
            if (question.maxChoices !== null && ids.length > question.maxChoices) return;
            onValueChange({ ...value, optionIds: ids });
          }}
        >
          {trigger}
          {content}
        </Combobox>
      )}
      <OtherText {...props} />
    </div>
  );
}

const namesOf = (items: readonly Item[], placeholder: string): ReactNode =>
  items.length === 0 ? (
    <span data-placeholder="" className="text-muted">
      {placeholder}
    </span>
  ) : (
    new Intl.ListFormat(undefined).format(items.map((i) => i.label))
  );

export { OptionSearch };
