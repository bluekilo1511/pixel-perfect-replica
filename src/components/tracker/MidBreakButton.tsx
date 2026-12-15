import { Coffee } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTracker } from "@/lib/tracker/store";
import type { Task } from "@/lib/tracker/model";
import { MID_BREAK_MINUTES, midBreakAllowance, midBreaksLeft } from "@/lib/tracker/studySessions";

/**
 * "Nghỉ giữa buổi": a planned short break that pauses the running study
 * timer without counting as an interruption. Sessions over 50 minutes get
 * 2 breaks, 25–50 minutes get 1, shorter ones none.
 */
export function MidBreakButton({
  task,
  className,
  variant = "outline",
  size = "sm",
  compact = false,
}: {
  task: Task;
  className?: string;
  variant?: "outline" | "secondary" | "ghost";
  size?: "sm" | "lg" | "default";
  compact?: boolean;
}) {
  const { takeMidBreak } = useTracker();
  const allowance = midBreakAllowance(task.plannedMinutes ?? task.minutes);
  if (allowance === 0) return null;
  const left = midBreaksLeft(task);
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={left <= 0}
      className={className}
      title={
        left > 0
          ? `Nghỉ ${MID_BREAK_MINUTES} phút, không tính là bị gián đoạn. Còn ${left}/${allowance} lượt.`
          : `Đã dùng hết ${allowance} lượt nghỉ của ca này`
      }
      onClick={() => {
        if (!takeMidBreak(task.id) && left > 0)
          toast("Bấm giờ ca này trước rồi mới nghỉ được nhé.");
      }}
    >
      <Coffee className="h-4 w-4" />
      {compact ? (
        <span className="tabular-nums">{left}</span>
      ) : (
        <span>
          Nghỉ giữa buổi{" "}
          <span className="tabular-nums opacity-70">
            ({left}/{allowance})
          </span>
        </span>
      )}
    </Button>
  );
}
