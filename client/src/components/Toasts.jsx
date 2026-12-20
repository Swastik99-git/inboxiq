// Bottom-right notifications. role="status" / "alert" so screen readers announce them.

import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";

const TONE = {
  info: { icon: Info, className: "text-accent" },
  success: { icon: CircleCheck, className: "text-emerald-500" },
  error: { icon: TriangleAlert, className: "text-red-500" },
};

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => {
        const { icon: Icon, className } = TONE[t.tone];
        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className="animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] text-fg shadow-lift"
          >
            <Icon size={16} aria-hidden className={`mt-px shrink-0 ${className}`} />
            <p className="flex-1">{t.message}</p>
            {t.action && (
              <button
                onClick={() => {
                  t.action.run();
                  onDismiss(t.id);
                }}
                className="font-medium text-accent hover:underline"
              >
                {t.action.label}
              </button>
            )}
            <button onClick={() => onDismiss(t.id)} aria-label="Dismiss" className="text-subtle hover:text-fg">
              <X size={14} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
