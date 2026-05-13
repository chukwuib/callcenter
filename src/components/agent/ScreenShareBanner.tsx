import { useScreenShareBroadcaster } from "@/hooks/useScreenShareBroadcaster";
import { Button } from "@/components/ui/button";
import { Monitor, MonitorOff, MonitorPlay, Eye } from "lucide-react";

/**
 * Agent-side banner. Screen sharing is OPT-IN — agents can choose to
 * enable supervisor monitoring on demand. We never auto-prompt or trap
 * clicks; the agent must click "Enable" themselves.
 *
 * Workaround for the previous "mandatory" flow: supervisors who need
 * visibility into a call can use the LiveCallsPanel + call recordings,
 * which work without requiring getDisplayMedia consent.
 */
export default function ScreenShareBanner() {
  const { sharing, error, viewerCount, start, stop } = useScreenShareBroadcaster(true);

  if (sharing) {
    return (
      <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-success/10 border border-success/30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-success/20 flex items-center justify-center flex-shrink-0">
            <MonitorPlay className="w-4 h-4 text-success" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium">Screen sharing is on</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Eye className="w-3 h-3" />
              {viewerCount === 0
                ? "Supervisors can view at any time"
                : `${viewerCount} supervisor${viewerCount === 1 ? "" : "s"} watching`}
            </p>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={stop} className="gap-1.5 text-muted-foreground">
          <MonitorOff className="w-3.5 h-3.5" /> Stop
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/40 border border-border">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
          <Monitor className="w-4 h-4 text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium">Screen sharing (optional)</p>
          <p className="text-xs text-muted-foreground">
            {error
              ? error
              : "Supervisors rely on call recordings & live audio. Share your screen only if asked."}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => start().catch(() => {})}
        className="gap-1.5"
      >
        <MonitorPlay className="w-3.5 h-3.5" /> Share screen
      </Button>
    </div>
  );
}
