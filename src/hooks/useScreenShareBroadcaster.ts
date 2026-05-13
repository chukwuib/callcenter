import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { RealtimeChannel } from "@supabase/supabase-js";

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

/**
 * Agent-side hook: captures the agent's screen with getDisplayMedia and
 * waits for admins to "join" via Supabase Realtime broadcast. For each
 * viewer that joins, we open a dedicated RTCPeerConnection and send our
 * tracks. Signaling messages are namespaced by viewer id so multiple
 * supervisors can watch the same agent.
 *
 * Channel name: `screen:agent:{agentEmail}`
 *  - viewer -> agent: { type: "join", viewer }
 *  - agent  -> viewer: { type: "offer", viewer, sdp }
 *  - viewer -> agent: { type: "answer", viewer, sdp }
 *  - both:           { type: "ice", viewer, candidate, from: "agent"|"viewer" }
 *  - viewer -> agent: { type: "leave", viewer }
 */
export function useScreenShareBroadcaster(enabled: boolean) {
  const { user } = useAuth();
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewerCount, setViewerCount] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const channelRef = useRef<RealtimeChannel | null>(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    peersRef.current.forEach((p) => p.close());
    peersRef.current.clear();
    setViewerCount(0);
    setSharing(false);
  };

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 12 },
        audio: false,
      });
      streamRef.current = stream;
      setSharing(true);

      // If the user clicks the browser's "Stop sharing" UI, end gracefully.
      stream.getVideoTracks()[0].addEventListener("ended", () => stop());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start screen share");
      throw e;
    }
  };

  // Set up the signaling channel whenever sharing is active.
  useEffect(() => {
    if (!enabled || !user?.email || !sharing) return;
    const channelName = `screen:agent:${user.email}`;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    const sendSignal = (payload: Record<string, unknown>) =>
      channel.send({ type: "broadcast", event: "signal", payload });

    const handleJoin = async (viewer: string) => {
      // Tear down any stale peer for this viewer
      peersRef.current.get(viewer)?.close();

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(viewer, pc);
      setViewerCount(peersRef.current.size);

      streamRef.current?.getTracks().forEach((track) => {
        pc.addTrack(track, streamRef.current!);
      });

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendSignal({ type: "ice", viewer, candidate: e.candidate.toJSON(), from: "agent" });
        }
      };

      pc.onconnectionstatechange = () => {
        if (["disconnected", "failed", "closed"].includes(pc.connectionState)) {
          peersRef.current.get(viewer)?.close();
          peersRef.current.delete(viewer);
          setViewerCount(peersRef.current.size);
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ type: "offer", viewer, sdp: pc.localDescription });
    };

    channel
      .on("broadcast", { event: "signal" }, async ({ payload }) => {
        const msg = payload as {
          type: string;
          viewer: string;
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
          from?: string;
        };

        if (msg.type === "join") {
          await handleJoin(msg.viewer);
        } else if (msg.type === "answer" && msg.sdp) {
          const pc = peersRef.current.get(msg.viewer);
          if (pc) await pc.setRemoteDescription(msg.sdp);
        } else if (msg.type === "ice" && msg.candidate && msg.from === "viewer") {
          const pc = peersRef.current.get(msg.viewer);
          if (pc) await pc.addIceCandidate(msg.candidate).catch(() => {});
        } else if (msg.type === "leave") {
          peersRef.current.get(msg.viewer)?.close();
          peersRef.current.delete(msg.viewer);
          setViewerCount(peersRef.current.size);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [enabled, user?.email, sharing]);

  // Cleanup on unmount.
  useEffect(() => () => stop(), []);

  return { sharing, error, viewerCount, start, stop };
}
