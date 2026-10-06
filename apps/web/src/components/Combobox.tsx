"use client";

import { useEffect, useId, useState } from "react";

// Search-and-pick field (airports, cities): the value only changes when an option is chosen,
// so a half-typed or misspelled entry never reaches a search. Leaving the field keeps the previous pick.
// `idle` lists picks to offer before anything is typed (home, recent); `noMatch` replaces the "No match" row.
export default function Combobox<T>({ label, display, placeholder, search, optionKey, renderOption, onPick, className = "", idle = [], noMatch }: {
  label: string;
  display: string; // what the field shows when not typing: the current pick
  placeholder?: string;
  search: (q: string) => Promise<T[]>;
  optionKey: (o: T) => string;
  renderOption: (o: T) => React.ReactNode;
  onPick: (o: T) => void;
  className?: string;
  idle?: T[];
  noMatch?: (q: string) => React.ReactNode;
}) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null); // null = not typing
  const [found, setFound] = useState<{ q: string; list: T[] }>({ q: "", list: [] });
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);

  // Search as the user types, debounced.
  useEffect(() => {
    const q = query?.trim() ?? "";
    if (!q) return;
    let live = true;
    const t = setTimeout(() => {
      search(q).catch(() => [] as T[]).then((list) => {
        if (!live) return;
        setFound({ q, list });
        setActive(0);
      });
    }, 120);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const typing = query !== null && query.trim() !== "";
  const browsing = focused && !typing && idle.length > 0; // empty box: offer home and recent picks
  const options = typing && found.q === query?.trim() ? found.list : browsing ? idle : [];
  const choose = (o: T) => {
    onPick(o);
    setQuery(null);
  };

  return (
    <div className={`relative flex min-w-44 flex-1 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="hud-label text-label-3">{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={typing || browsing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={(typing || browsing) && options[active] ? `${id}-${optionKey(options[active])}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={query ?? display}
        onFocus={(e) => { e.target.select(); setFocused(true); setActive(0); }}
        onChange={(e) => setQuery(e.target.value)}
        onBlur={() => { setQuery(null); setFocused(false); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery(null);
          if (!options.length) {
            if (e.key === "Enter" && typing) e.preventDefault(); // no match yet: don't submit a half-typed entry
            return;
          }
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % options.length); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + options.length) % options.length); }
          if (e.key === "Enter" || e.key === "Tab") {
            if (e.key === "Enter") e.preventDefault();
            choose(options[active]);
          }
        }}
        className="num border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-live"
      />
      {(typing || browsing) && (
        <ul id={`${id}-list`} role="listbox" aria-label={label}
          className="absolute top-full right-0 left-0 z-30 mt-px max-h-72 min-w-72 overflow-y-auto border border-live/60 bg-black">
          {options.map((o, i) => (
            <li key={optionKey(o)} id={`${id}-${optionKey(o)}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }} // before blur resets the query
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline gap-2 px-2 py-1.5 text-sm ${i === active ? "bg-live/15" : ""}`}>
              {renderOption(o)}
            </li>
          ))}
          {!options.length && (
            <li className="hud-label px-2 py-2 text-label-3">
              {found.q !== query?.trim() ? "Searching…" : noMatch ? noMatch(query?.trim() ?? "") : "No match"}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
