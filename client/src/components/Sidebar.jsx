// Desktop sidebar: logo, views with counts, categories as nav items, theme toggle, client ID.
// Below 768px it is hidden and MobileNav takes over.

import { Moon, Sparkles, Sun } from "lucide-react";
import { CATEGORY } from "../utils/labels.js";
import { VIEWS } from "./views.js";
import ClientIdSettings from "./ClientIdSettings.jsx";

function NavItem({ active, icon: Icon, label, count, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors duration-150 ${
        active ? "bg-surface-2 font-medium text-fg shadow-soft" : "text-muted hover:bg-surface-2/70 hover:text-fg"
      }`}
    >
      <Icon size={16} aria-hidden className={active ? "text-accent" : "text-subtle"} />
      <span className="flex-1 truncate text-left">{label}</span>
      {count > 0 && <span className="text-xs tabular-nums text-subtle">{count}</span>}
    </button>
  );
}

export default function Sidebar({ view, onView, viewCounts, category, onCategory, categoryCounts, theme, onToggleTheme, onClientIdChanged }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
      <div className="flex items-center gap-2 px-4 pb-4 pt-5">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-accent-fg">
          <Sparkles size={15} aria-hidden />
        </span>
        <span className="text-[15px] font-semibold tracking-tight">InboxIQ</span>
      </div>

      <nav aria-label="Views" className="space-y-0.5 px-2">
        {VIEWS.map((v) => (
          <NavItem key={v.id} active={view === v.id} icon={v.icon} label={v.label} count={viewCounts[v.id]} onClick={() => onView(v.id)} />
        ))}
      </nav>

      <p className="px-4 pb-1 pt-6 text-[11px] font-semibold uppercase tracking-wider text-subtle">Categories</p>
      <nav aria-label="Categories" className="space-y-0.5 overflow-y-auto px-2">
        {Object.entries(CATEGORY).map(([id, c]) => (
          <NavItem
            key={id}
            active={category === id}
            icon={c.icon}
            label={c.label}
            count={categoryCounts[id] ?? 0}
            onClick={() => onCategory(category === id ? "" : id)} // click again to clear
          />
        ))}
      </nav>

      <div className="mt-auto space-y-1 border-t border-line p-2">
        <p className="px-2 py-1 text-[11px] leading-relaxed text-subtle">
          <kbd>j</kbd> <kbd>k</kbd> move · <kbd>e</kbd> done · <kbd>/</kbd> search · <kbd>Ctrl</kbd> <kbd>K</kbd> triage
        </p>
        <div className="flex items-center justify-between">
          <ClientIdSettings onChanged={onClientIdChanged} placement="up" />
          <button
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-lg p-2 text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            {theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </button>
        </div>
      </div>
    </aside>
  );
}
