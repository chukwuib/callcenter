import { useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useScreenShareViewer } from "@/hooks/useScreenShareViewer";
import { Loader2, MonitorPlay, MonitorOff } from "lucide-react";

interface Props {
  agentEmail: string | null;
  agentName?: string | null;
  onClose: () => void;
}

export default function ScreenViewDialog({ agentEmail, agentName, onClose }: Props) {
  const { stream, status, error } = useScreenShareViewer(agentEmail);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <Dialog open={!!agentEmail} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MonitorPlay className="w-5 h-5 text-primary" />
            Live screen — {agentName || agentEmail}
          </DialogTitle>
          <DialogDescription>
            View-only supervision feed. The agent is notified that screen sharing is on.
          </DialogDescription>
        </DialogHeader>

        <div className="relative aspect-video w-full bg-black rounded-lg overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain"
          />

          {status !== "live" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 gap-3">
              {status === "connecting" && (
                <>
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <p className="text-sm">Connecting to agent…</p>
                </>
              )}
              {status === "error" && (
                <>
                  <MonitorOff className="w-8 h-8 text-destructive" />
                  <p className="text-sm">{error || "Unable to connect"}</p>
                  <p className="text-xs text-white/50">
                    The agent may not have approved the system prompt yet.
                  </p>
                </>
              )}
              {status === "ended" && (
                <>
                  <MonitorOff className="w-8 h-8" />
                  <p className="text-sm">Stream ended</p>
                </>
              )}
            </div>
          )}

          {status === "live" && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-success/90 text-white text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              LIVE
            </span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
