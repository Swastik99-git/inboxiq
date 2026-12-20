// Below 768px: the sidebar becomes a top bar with view tabs and scrollable category chips.

import { Moon, Sparkles, Sun } from "lucide-react";
import { CATEGORY } from "../utils/labels.js";
import { VIEWS } from "./views.js";
import ClientIdSettings from "./ClientIdSettings.jsx";

export default function MobileNav({ view, onView, viewCounts, category, onCategory, theme, onToggleTheme, onClientIdChanged }) {
  return (
    <div className="border-b border-line bg-sidebar md:hidden">
      <div className="flex items-center gap-2 px-4 pt-3">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-accent text-accent-fg">
          <Sparkles size={13} aria-hidden />
        </span>
        <span className="font-semibold tracking-tight">InboxIQ</span>
        <div className="ml-auto flex items-center">
          <ClientIdSettings onChanged={onClientIdChanged} placement="down" compact />
          <button
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
          >
            {theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </button>
        </div>
      </div>

      <nav aria-label="Views" className="flex gap-1 px-3 pt-2">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => onView(v.id)}
            aria-current={view === v.id ? "page" : undefined}
            className={`-mb-px border-b-2 px-2.5 py-2 text-[13px] transition-colors duration-150 ${
              view === v.id ? "border-accent font-medium text-fg" : "border-transparent text-muted"
            }`}
          >
            {v.label}
            {viewCounts[v.id] > 0 && <span className="ml-1 text-subtle">{viewCounts[v.id]}</span>}
          </button>
        ))}
      </nav>

      <nav aria-label="Categories" className="flex gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none]">
        {Object.entries(CATEGORY).map(([id, c]) => (
          <button
            key={id}
            onClick={() => onCategory(category === id ? "" : id)}
            aria-pressed={category === id}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs transition-colors duration-150 ${
              category === id ? "border-accent bg-accent-soft text-fg" : "border-line text-muted"
            }`}
          >
            {c.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
