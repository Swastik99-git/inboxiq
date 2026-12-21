// One email as a dense, scannable row:
//   line 1  avatar · Company · Role ..................... time (hover: quick actions)
//   line 2  ● Subject (bold)
//   line 3  one-line summary, muted, cut with …
//   pills   category · Gmail · deadline · tone
// Click (or Enter / o) expands the details inline with a smooth height animation.

import { AlarmClock, Check, CheckCircle2, ChevronDown, Clock, MailOpen, RotateCcw } from "lucide-react";
import { CATEGORY, PRIORITY, SENTIMENT, avatarColour, senderName, timeAgo } from "../utils/labels.js";
import EmailDetails from "./EmailDetails.jsx";

function Pill({ children, className = "" }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted ${className}`}>{children}</span>;
}

function IconButton({ label, onClick, children }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      title={label}
      className="grid h-7 w-7 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
    >
      {children}
    </button>
  );
}

export default function EmailRow({ item, selected, expanded, leaving, snoozedUntil, onToggle, onSelect, onDone, onReopen, onSnooze, onUnsnooze, onDelete }) {
  const { result, email, status } = item;
  const p = PRIORITY[result.priority];
  const c = CATEGORY[result.category];
  const done = status === "done";
  const who = result.company || senderName(email.from);
  const CategoryIcon = c.icon;

  return (
    <li
      className={`transition-all duration-200 ease-out ${leaving ? "pointer-events-none translate-x-6 opacity-0" : ""}`}
      onMouseEnter={onSelect}
    >
      <div
        className={`group relative rounded-xl border border-l-[3px] border-line bg-surface shadow-soft transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-px hover:shadow-lift ${p.border} ${
          selected ? "ring-1 ring-accent/50" : ""
        }`}
      >
        <button
          id={`row-${item._id}`}
          onClick={onToggle}
          onFocus={onSelect}
          aria-expanded={expanded}
          aria-label={`${p.label} priority, ${c.label}: ${email.subject || "no subject"}`}
          className="block w-full rounded-xl px-4 py-3 text-left focus-visible:outline-offset-[-2px]"
        >
          {/* line 1 */}
          <div className="flex items-center gap-2 pr-24 text-[13px]">
            <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-[11px] font-semibold ${avatarColour(who)}`}>
              {who.charAt(0).toUpperCase()}
            </span>
            <span className="truncate text-muted">
              <span className="font-medium text-fg">{who}</span>
              {result.role && <span> · {result.role}</span>}
            </span>
          </div>
          <time
            dateTime={email.date ?? item.createdAt}
            className="absolute right-4 top-3 text-[13px] tabular-nums text-subtle max-md:hidden transition-opacity duration-150 group-focus-within:opacity-0 group-hover:opacity-0"
          >
            {timeAgo(email.date ?? item.createdAt)}
          </time>

          {/* line 2 */}
          <div className="mt-1 flex items-center gap-2">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${p.dot}`} />
            <span className={`truncate font-semibold tracking-tight ${done ? "text-subtle line-through" : "text-fg"}`}>{email.subject || "(no subject)"}</span>
          </div>

          {/* line 3 */}
          <p className="mt-0.5 truncate pl-4 text-[13px] text-muted">{result.summary}</p>

          {/* pills */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-4">
            <Pill>
              <CategoryIcon size={11} aria-hidden /> {c.label}
            </Pill>
            {item.source === "gmail" && <Pill>Gmail</Pill>}
            {item.source === "demo" && <Pill>Sample</Pill>}
            {result.deadline && (
              <Pill className="border-amber-300/60 text-amber-800 dark:border-amber-500/30 dark:text-amber-300">
                <Clock size={11} aria-hidden /> {result.deadline}
              </Pill>
            )}
            {snoozedUntil && (
              <Pill>
                <AlarmClock size={11} aria-hidden /> until {new Date(snoozedUntil).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
              </Pill>
            )}
            <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-subtle" title={SENTIMENT[result.sentiment].label}>
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${SENTIMENT[result.sentiment].dot}`} />
              <span className="sr-only">{SENTIMENT[result.sentiment].label}</span>
            </span>
            <ChevronDown
              size={14}
              aria-hidden
              className={`ml-auto text-subtle transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {/* quick actions: appear on hover / keyboard focus (always visible on touch screens) */}
        <div className="absolute right-2 top-2 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          {done ? (
            <IconButton label="Reopen" onClick={onReopen}>
              <RotateCcw size={15} aria-hidden />
            </IconButton>
          ) : (
            <IconButton label="Mark done (e)" onClick={onDone}>
              {leaving ? <CheckCircle2 size={16} aria-hidden className="animate-check-pop text-emerald-500" /> : <Check size={15} aria-hidden />}
            </IconButton>
          )}
          <IconButton label={expanded ? "Close" : "Open (o)"} onClick={onToggle}>
            <MailOpen size={15} aria-hidden />
          </IconButton>
          {!done &&
            (snoozedUntil ? (
              <IconButton label="Unsnooze" onClick={onUnsnooze}>
                <RotateCcw size={15} aria-hidden />
              </IconButton>
            ) : (
              <IconButton label="Snooze until tomorrow 9:00" onClick={onSnooze}>
                <AlarmClock size={15} aria-hidden />
              </IconButton>
            ))}
        </div>

        {/* inline details: grid-rows 0fr → 1fr animates the height smoothly */}
        <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="overflow-hidden">{expanded && <EmailDetails id={item._id} onDelete={onDelete} />}</div>
        </div>
      </div>
    </li>
  );
}
