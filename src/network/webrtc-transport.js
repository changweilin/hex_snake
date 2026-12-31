export function isWebRtcSupported(peerConnectionCtor = globalThis.RTCPeerConnection) {
  return typeof peerConnectionCtor === "function";
}

export function createWebRtcTransport({
  role = "host",
  channelLabel = "hex-snake-game",
  channelOptions = { ordered: false, maxRetransmits: 0 },
  iceServers = [],
  sendSignal = () => {},
  onMessage = () => {},
  onStateChange = () => {},
  peerConnectionFactory = (config) => new globalThis.RTCPeerConnection(config),
} = {}) {
  let pc = null;
  let channel = null;
  let state = "idle";
  let closed = false;

  function setState(nextState) {
    if (state === nextState) return;
    state = nextState;
    onStateChange(state);
  }

  function bindChannel(nextChannel) {
    channel = nextChannel;
    channel.onopen = () => {
      if (!closed) setState("open");
    };
    channel.onclose = () => {
      if (!closed) setState("closed");
    };
    channel.onerror = () => {
      if (!closed) setState("error");
    };
    channel.onmessage = (event) => {
      if (closed) return;
      try {
        const parsed = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        onMessage(parsed);
      } catch {
        // Ignore malformed packets on unreliable datachannel
      }
    };
    if (channel.readyState === "open") {
      setState("open");
    }
  }

  function ensurePeerConnection() {
    if (pc) return pc;
    pc = peerConnectionFactory({ iceServers });
    pc.onicecandidate = (event) => {
      if (closed || !event?.candidate) return;
      sendSignal({ signalType: "ice", candidate: event.candidate });
    };
    pc.onconnectionstatechange = () => {
      if (closed) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        setState("disconnected");
      }
    };
    pc.ondatachannel = (event) => {
      if (closed || !event?.channel) return;
      bindChannel(event.channel);
    };
    return pc;
  }

  async function start() {
    if (closed) return false;
    setState("connecting");
    const conn = ensurePeerConnection();
    if (role === "host") {
      const dc = conn.createDataChannel(channelLabel, channelOptions);
      bindChannel(dc);
      const offer = await conn.createOffer();
      await conn.setLocalDescription(offer);
      sendSignal({ signalType: "offer", sdp: offer });
    }
    return true;
  }

  async function handleSignal(signal) {
    if (closed || !signal || typeof signal !== "object") return false;
    const conn = ensurePeerConnection();
    if (signal.signalType === "offer" && signal.sdp) {
      setState("connecting");
      await conn.setRemoteDescription(signal.sdp);
      const answer = await conn.createAnswer();
      await conn.setLocalDescription(answer);
      sendSignal({ signalType: "answer", sdp: answer });
      return true;
    }
    if (signal.signalType === "answer" && signal.sdp) {
      await conn.setRemoteDescription(signal.sdp);
      return true;
    }
    if (signal.signalType === "ice" && signal.candidate) {
      await conn.addIceCandidate(signal.candidate);
      return true;
    }
    return false;
  }

  function send(payload) {
    if (closed || !channel || channel.readyState !== "open") return false;
    channel.send(typeof payload === "string" ? payload : JSON.stringify(payload));
    return true;
  }

  function close() {
    if (closed) return;
    closed = true;
    try {
      channel?.close?.();
    } catch {}
    try {
      pc?.close?.();
    } catch {}
    channel = null;
    pc = null;
    setState("closed");
  }

  return Object.freeze({
    start,
    handleSignal,
    send,
    close,
    isOpen() {
      return !closed && channel?.readyState === "open";
    },
    state() {
      return state;
    },
  });
}
