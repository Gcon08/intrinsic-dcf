"use client";

import { useEffect, useRef, useState } from "react";
import type { SearchHit } from "@/lib/types";

export default function SearchBar({
  onSubmit,
  initial,
  compact,
}: {
  onSubmit: (ticker: string) => void;
  initial: string;
  compact: boolean;
}) {
  const [value, setValue] = useState(initial === "sample" ? "" : initial);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [hitsFor, setHitsFor] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => setValue(initial === "sample" ? "" : initial), [initial]);

  useEffect(() => {
    clearTimeout(timer.current);
    const q = value.trim();
    if (!q) {
      setHits([]);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        setHits(res.ok ? await res.json() : []);
        setHitsFor(q.toUpperCase());
        setActive(-1);
      } catch {
        setHits([]);
      }
    }, 140);
    return () => clearTimeout(timer.current);
  }, [value]);

  const submit = (ticker: string) => {
    const t = ticker.trim();
    if (!t) return;
    setOpen(false);
    setValue(t.toUpperCase());
    onSubmit(t);
  };

  return (
    <form
      className={compact ? "search search-compact" : "search"}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (active >= 0 && hits[active]) return submit(hits[active].ticker);
        // Typed something that isn't a ticker ("apple", "brk")? Take the top suggestion.
        const typed = value.trim().toUpperCase();
        const symbol = typed.replace(/[./ ]/g, "-");
        const isExact = hits.some((h) => h.ticker === symbol);
        if (!isExact && typed !== "SAMPLE" && hitsFor === typed && hits[0]) return submit(hits[0].ticker);
        submit(value);
      }}
    >
      <label htmlFor="ticker" className="search-label">
        Ticker
      </label>
      <div className="search-field">
        <input
          id="ticker"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (!hits.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(hits.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(-1, i - 1));
            } else if (e.key === "Escape") setOpen(false);
          }}
          placeholder="AAPL"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-controls="ticker-suggestions"
          aria-expanded={open && hits.length > 0}
          aria-activedescendant={open && active >= 0 && hits[active] ? `sugg-${active}` : undefined}
          maxLength={60}
        />
        <button type="submit" className="search-go">
          Value it
        </button>
        {open && hits.length > 0 && (
          <ul id="ticker-suggestions" className="suggestions" role="listbox">
            {hits.map((h, i) => (
              <li
                key={h.ticker}
                id={`sugg-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "is-active" : undefined}
                onMouseDown={(e) => {
                  e.preventDefault();
                  submit(h.ticker);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="sugg-ticker">{h.ticker}</span>
                <span className="sugg-name">{h.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
