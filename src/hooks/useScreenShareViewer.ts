import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

/**
 * Admin-side hook: subscribes to a specific agent's screen-share channel and
 * negotiates a single peer connection to receive their screen as a MediaStream.
 *
 * Pass agentEmail=null to disable. Returns a remote MediaStream ref and status.
 */
export function useScreenShareViewer(agentEmail: string | null) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<
    "idle" | "connecting" | "live" | "ended" | "error"
  >("idle");
  const [error, setError] = useState<string | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const viewerIdRef = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    if (!agentEmail) {
      setStream(null);
      setStatus("idle");
      return;
    }

    setStatus("connecting");
    setError(null);
    const viewerId = viewerIdRef.current;
    const channelName = `screen:agent:${agentEmail}`;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;
    const remoteStream = new MediaStream();
    setStream(remoteStream);

    pc.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
      setStatus("live");
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        channel.send({
          type: "broadcast",
          event: "signal",
          payload: {
            type: "ice",
            viewer: viewerId,
            candidate: e.candidate.toJSON(),
            from: "viewer",
          },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        setStatus("error");
        setError("Connection failed");
      } else if (["disconnected", "closed"].includes(pc.connectionState)) {
        setStatus("ended");
      }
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
        if (msg.viewer !== viewerId) return; // not addressed to us

        if (msg.type === "offer" && msg.sdp) {
          await pc.setRemoteDescription(msg.sdp);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          channel.send({
            type: "broadcast",
            event: "signal",
            payload: { type: "answer", viewer: viewerId, sdp: pc.localDescription },
          });
        } else if (msg.type === "ice" && msg.candidate && msg.from === "agent") {
          await pc.addIceCandidate(msg.candidate).catch(() => {});
        }
      })
      .subscribe(async (subStatus) => {
        if (subStatus === "SUBSCRIBED") {
          // Announce ourselves to the agent so they create an offer.
          channel.send({
            type: "broadcast",
            event: "signal",
            payload: { type: "join", viewer: viewerId },
          });

          // If no offer arrives within a few seconds, the agent isn't sharing.
          window.setTimeout(() => {
            if (pcRef.current && pc.connectionState === "new") {
              setStatus("error");
              setError("Agent is not sharing their screen.");
            }
          }, 4000);
        }
      });

    return () => {
      channel.send({
        type: "broadcast",
        event: "signal",
        payload: { type: "leave", viewer: viewerId },
      }).catch(() => {});
      pc.close();
      pcRef.current = null;
      supabase.removeChannel(channel);
      setStream(null);
    };
  }, [agentEmail]);

  return { stream, status, error };
}
