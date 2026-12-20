// Sticky bar above the list: search (press /) and the "+ Triage" button (Ctrl/⌘ K).

import { forwardRef } from "react";
import { Plus, Search, X } from "lucide-react";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

const TopBar = forwardRef(function TopBar({ query, onQuery, onTriage, title, count }, searchRef) {
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[960px] items-center gap-3 px-4 sm:px-6">
        <h1 className="hidden text-[15px] font-semibold tracking-tight sm:block">
          {title}
          <span className="ml-2 text-[13px] font-normal text-subtle tabular-nums">{count}</span>
        </h1>

        <div className="relative ml-auto w-full max-w-xs">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search emails"
            aria-label="Search emails"
            className="h-8 w-full rounded-lg border border-line bg-surface pl-8 pr-8 text-[13px] text-fg placeholder:text-subtle transition-colors duration-150 focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button onClick={() => onQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle hover:text-fg">
              <X size={14} aria-hidden />
            </button>
          ) : (
            <kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</kbd>
          )}
        </div>

        <button
          onClick={onTriage}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg shadow-soft transition-colors duration-150 hover:bg-accent-hover"
        >
          <Plus size={15} aria-hidden />
          Triage
          <span className="ml-1 hidden text-[11px] opacity-70 lg:inline">{isMac ? "⌘K" : "Ctrl K"}</span>
        </button>
      </div>
    </div>
  );
});

export default TopBar;
