import type { ReactNode } from "react";

interface Props {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}

/** Shared Bento tile shell for every Home Hub card. */
export function HubCard({
  icon,
  title,
  subtitle,
  action,
  className = "",
  onClick,
  children,
}: Props) {
  return (
    <section
      onClick={onClick}
      className={`flex min-w-0 flex-col rounded-3xl border border-border/70 bg-card/80 p-5 shadow-sm backdrop-blur-md ${onClick ? "cursor-pointer transition hover:border-primary/40 hover:shadow-md" : ""} ${className}`}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/12 text-xl">
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {action}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/** Small "Bản mô phỏng" pill shown while not running inside the desktop app. */
export function MockBadge() {
  return (
    <span
      className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
      title="Trên web chỉ là giao diện mẫu. Khi đóng gói thành app Desktop sẽ chạy lệnh thật."
    >
      Bản mô phỏng
    </span>
  );
}
