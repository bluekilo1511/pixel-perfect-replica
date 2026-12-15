import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { getDesktop, isDesktop } from "@/lib/home-hub/desktopBridge";
import { VPN_REGIONS, type HubState } from "@/lib/home-hub/hubState";
import { HubCard, MockBadge } from "./HubCard";

interface Props {
  state: HubState;
  patch: (p: Partial<HubState>) => void;
}

/** Card 2: Cloudflare WARP (1.1.1.1) and region-switching VPN toggles. */
export function NetworkCard({ state, patch }: Props) {
  const regionLabel = VPN_REGIONS.find((r) => r.id === state.vpnRegion)?.label ?? state.vpnRegion;

  const setWarp = async (on: boolean) => {
    patch({ warpOn: on });
    try {
      await getDesktop()?.warp?.setConnected(on);
      toast.success(on ? "Đã bật Cloudflare 1.1.1.1" : "Đã tắt Cloudflare 1.1.1.1");
    } catch {
      patch({ warpOn: !on });
      toast.error("Không điều khiển được WARP");
    }
  };

  const setVpn = async (on: boolean) => {
    patch({ vpnOn: on });
    try {
      await getDesktop()?.vpn?.setConnected(on, state.vpnRegion);
      toast.success(on ? `VPN đã kết nối: ${regionLabel}` : "Đã ngắt VPN");
    } catch {
      patch({ vpnOn: !on });
      toast.error("Không điều khiển được VPN");
    }
  };

  return (
    <HubCard
      icon="🛡️"
      title="Điều khiển Mạng & VPN"
      subtitle={state.warpOn || state.vpnOn ? "Đang bảo vệ kết nối" : "Chưa bật kết nối nào"}
      action={!isDesktop() && <MockBadge />}
      className="lg:col-span-2"
    >
      <div className="space-y-3">
        <Row
          title="Cloudflare 1.1.1.1"
          desc={state.warpOn ? "WARP đang bật" : "WARP đang tắt"}
          on={state.warpOn}
          onChange={setWarp}
          dot="bg-orange-500"
        />
        <Row
          title="VPN đổi vùng"
          desc={state.vpnOn ? `Đã kết nối · ${regionLabel}` : "Chưa kết nối"}
          on={state.vpnOn}
          onChange={setVpn}
          dot="bg-sky-500"
        />
        <label className="flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
          Vùng VPN
          <select
            value={state.vpnRegion}
            disabled={state.vpnOn}
            onChange={(e) => patch({ vpnRegion: e.target.value })}
            className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground disabled:opacity-60"
            title={state.vpnOn ? "Ngắt VPN trước khi đổi vùng" : undefined}
          >
            {VPN_REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </HubCard>
  );
}

function Row({
  title,
  desc,
  on,
  onChange,
  dot,
}: {
  title: string;
  desc: string;
  on: boolean;
  onChange: (on: boolean) => void;
  dot: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/60 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`size-2.5 shrink-0 rounded-full ${on ? dot : "bg-muted-foreground/30"}`} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">{desc}</p>
        </div>
      </div>
      <Switch checked={on} onCheckedChange={onChange} aria-label={title} />
    </div>
  );
}
