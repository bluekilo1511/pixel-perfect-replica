import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTracker } from "@/lib/tracker/store";
import { dateStr } from "@/lib/tracker/model";
import { formatDateVN } from "@/lib/tracker/exams";
import { useHubState } from "@/lib/home-hub/hubState";
import { WorkspaceCard } from "./WorkspaceCard";
import { NetworkCard } from "./NetworkCard";
import { AutoHotkeyCard } from "./AutoHotkeyCard";
import { UtilitiesCard } from "./UtilitiesCard";
import { SudokuGame } from "./SudokuGame";
import { sudokuStatusText } from "./useSudoku";

function greeting(h: number) {
  if (h < 5) return "Khuya rồi";
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

interface Props {
  onOpenWorkspace: () => void;
}

/** Home Hub: the launch screen with four Bento cards. */
export function HomeHub({ onOpenWorkspace }: Props) {
  const { data } = useTracker();
  const [hub, patch] = useHubState();
  const [sudokuOpen, setSudokuOpen] = useState(false);
  const [sudokuStatus, setSudokuStatus] = useState("Bắt đầu ván mới");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!sudokuOpen) setSudokuStatus(sudokuStatusText());
  }, [sudokuOpen]);

  const name = data.ownerName?.trim();

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-5 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Home Hub</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {greeting(now.getHours())}
              {name ? `, ${name}` : ""} 👋
            </h1>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold tabular-nums tracking-tight">
              {now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
            </p>
            <p className="text-xs text-muted-foreground">{formatDateVN(dateStr(now))}</p>
          </div>
        </header>

        <div className="grid flex-1 auto-rows-min gap-4 lg:grid-cols-6">
          <WorkspaceCard onOpen={onOpenWorkspace} />
          <NetworkCard state={hub} patch={patch} />
          <AutoHotkeyCard state={hub} patch={patch} />
          <UtilitiesCard
            state={hub}
            patch={patch}
            onOpenSudoku={() => setSudokuOpen(true)}
            sudokuStatus={sudokuStatus}
          />
        </div>
      </div>

      <Dialog open={sudokuOpen} onOpenChange={setSudokuOpen}>
        <DialogContent className="max-h-[95dvh] max-w-3xl overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>🧩 Sudoku</DialogTitle>
            <DialogDescription>
              Điền số 1–9 sao cho mỗi hàng, cột và ô 3×3 đều đủ 9 số khác nhau. Đóng lại vẫn lưu
              ván.
            </DialogDescription>
          </DialogHeader>
          <SudokuGame active={sudokuOpen} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
