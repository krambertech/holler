import { Combobox } from "@base-ui/react/combobox";
import type { BaseUIEvent } from "@base-ui/react/types";
import type { RespondPerson } from "@holler/core";
import { type KeyboardEvent, type PointerEvent, useMemo, useRef, useState } from "react";
import { chipKeyAction, fieldKeyAction } from "@/components/editor/send/audience-logic";
import { AudiencePickerChip, AudiencePickerResults } from "@/components/editor/send/audience-rows";
import {
  type AudienceEntry,
  type DirectorySearch,
  entryName,
  personEntry,
  useDirectory,
} from "@/components/editor/send/directory";
import { useCloseOnOutside } from "@/components/editor/send/use-audience-choice";
import { controlBase, controlText } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import type { ControlProps } from "./answer-control";

const entryOf = (person: RespondPerson): AudienceEntry =>
  personEntry({ ...person, displayName: null, timeZone: null });

const personOf = (entry: AudienceEntry): RespondPerson[] =>
  entry.kind === "person"
    ? [
        {
          slackUserId: entry.person.slackUserId,
          name: entry.person.name,
          avatarUrl: entry.person.avatarUrl,
        },
      ]
    : [];

function useStableSearch(searchPeople: ControlProps["searchPeople"]): DirectorySearch {
  const latest = useRef(searchPeople);
  latest.current = searchPeople;
  const [search] = useState<DirectorySearch>(
    () => (query: string) =>
      latest.current(query).then((people) => ({
        people: people.map((p) => ({ ...p, displayName: null, timeZone: null })),
        groups: [],
      })),
  );
  return search;
}

function PeoplePicker({ question, value, onValueChange, legendId, searchPeople }: ControlProps) {
  const frame = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chipButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const highlighted = useRef<AudienceEntry | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const search = useStableSearch(searchPeople);
  const directory = useDirectory(search, query, open);
  const chosen = useMemo(() => value.people.map(entryOf), [value.people]);
  const chosenIds = useMemo(() => new Set(chosen.map((e) => e.id)), [chosen]);
  const results = useMemo(() => (directory.data?.people ?? []).map(personEntry), [directory.data]);
  const one = question.maxChoices === 1;
  const full = !one && question.maxChoices !== null && chosen.length >= question.maxChoices;
  const typed = query.trim() !== "";

  useCloseOnOutside(open, frame, () => setOpen(false));

  const setPeople = (entries: readonly AudienceEntry[]) =>
    onValueChange({ ...value, people: entries.flatMap(personOf) });

  const pick = (entry: AudienceEntry) => {
    if (chosenIds.has(entry.id) || full) return;
    setPeople(one ? [entry] : [...chosen, entry]);
    setQuery("");
    if (one || typed) setOpen(false);
  };

  const remove = (entry: AudienceEntry) => setPeople(chosen.filter((e) => e.id !== entry.id));

  const onChipKey = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const action = chipKeyAction(event.key, index, chosen.length);
    if (!action) return;
    if (event.key.length !== 1) event.preventDefault();
    const entry = chosen[index];
    if (action.remove && entry) remove(entry);
    if (action.focus === "input") input.current?.focus();
    else chipButtons.current[action.focus]?.focus();
  };

  const onFieldKey = (event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
    const target = event.currentTarget;
    const action = fieldKeyAction({
      key: event.key,
      value: target.value,
      caret: target.selectionStart ?? 0,
      selection: target.selectionStart !== target.selectionEnd,
      chips: chosen.length,
      open,
      highlighted: highlighted.current !== undefined,
      shift: event.shiftKey,
      mod: event.metaKey || event.ctrlKey,
    });
    if (!action || action === "undo") return;
    event.preventBaseUIHandler();
    event.preventDefault();
    if (action === "select-last-chip") chipButtons.current[chosen.length - 1]?.focus();
    else if (action === "open") setOpen(true);
    else if (action === "close") setOpen(false);
    else if (action === "commit" && highlighted.current) pick(highlighted.current);
  };

  const onFieldPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    input.current?.focus();
    setOpen(true);
  };

  const placeholder = chosen.length > 0 ? undefined : "Type a name";

  return (
    <Combobox.Root<AudienceEntry, true>
      multiple
      items={results}
      filter={null}
      value={chosen}
      onValueChange={(next) => {
        const entry = next.find((e) => !chosenIds.has(e.id)) ?? highlighted.current;
        if (entry) pick(entry);
      }}
      inputValue={query}
      onInputValueChange={(next) => {
        setQuery(next);
        if (next.trim()) setOpen(true);
      }}
      open={open}
      onOpenChange={setOpen}
      onItemHighlighted={(entry) => {
        highlighted.current = entry;
      }}
      isItemEqualToValue={(a, b) => a.id === b.id}
      itemToStringLabel={entryName}
      autoHighlight
      inline
    >
      <div ref={frame} data-slot="people-picker" className="relative">
        <div
          data-slot="people-field"
          onPointerDown={onFieldPointerDown}
          className={cn(
            controlBase,
            "flex min-h-11 cursor-text flex-wrap items-center gap-1.5 px-1.5 py-1.5 focus-within:edge-2 md:min-h-10",
          )}
        >
          {chosen.length > 0 && (
            <ul aria-label="Chosen" className="contents">
              {chosen.map((entry, index) => (
                <AudiencePickerChip
                  key={entry.id}
                  entry={entry}
                  workspaceSize={null}
                  buttonRef={(button) => {
                    chipButtons.current[index] = button;
                  }}
                  onRemove={() => remove(entry)}
                  onKeyDown={onChipKey(index)}
                />
              ))}
            </ul>
          )}
          <Combobox.Input
            ref={input}
            aria-labelledby={legendId}
            aria-expanded={open}
            placeholder={placeholder}
            readOnly={full}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            onKeyDown={onFieldKey}
            onFocus={() => setOpen(!full)}
            className={cn(
              controlText,
              "h-8 min-w-[10ch] flex-1 bg-transparent px-2 text-ink outline-none placeholder:text-muted",
              full && "min-w-0 flex-none basis-0 px-0",
            )}
          />
        </div>
        <div
          data-slot="people-results"
          hidden={!open || full}
          className="absolute inset-x-0 top-full z-(--z-dropdown) mt-1.5 flex max-h-[min(20rem,50dvh)] origin-top flex-col overflow-hidden rounded-md floating text-ink transition-[opacity,translate,scale] duration-140 ease-(--ease-out) starting:-translate-y-1 starting:scale-98 starting:opacity-0 motion-reduce:starting:translate-y-0 motion-reduce:starting:scale-100"
        >
          <AudiencePickerResults
            loading={!directory.current && !directory.isError && results.length === 0}
            failed={directory.isError && !directory.current}
            noMatch={
              directory.current && typed && results.length === 0
                ? `No one in this workspace matches “${query.trim()}”. Try a first name.`
                : null
            }
            syncing={false}
            chosenIds={chosenIds}
            workspaceSize={null}
          />
        </div>
      </div>
    </Combobox.Root>
  );
}

export { PeoplePicker };
