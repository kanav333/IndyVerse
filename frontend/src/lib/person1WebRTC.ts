import { Device } from "mediasoup-client";

function getPerson1Base(): string {
  const v = import.meta.env.VITE_PERSON1_URL;
  const s = (v ?? "").trim();
  if (s) return s.replace(/\/$/, "");
  return "http://localhost:3002";
}

export type LiveViewerHandle = {
  close: () => void;
};

export async function startPerson1LiveViewer(
  cameraId: string,
  videoEl: HTMLVideoElement
): Promise<LiveViewerHandle> {
  const base = getPerson1Base();
  const routerRtpCapabilities = await fetch(`${base}/api/webrtc/rtpCapabilities`).then((r) => {
    if (!r.ok) throw new Error(`rtpCapabilities ${r.status}`);
    return r.json();
  });

  const device = new Device();
  await device.load({ routerRtpCapabilities });

  const created = (await fetch(`${base}/api/webrtc/createTransport`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).then((r) => {
    if (!r.ok) throw new Error(`createTransport ${r.status}`);
    return r.json();
  })) as Parameters<Device["createRecvTransport"]>[0];

  const recvTransport = device.createRecvTransport(created);

  recvTransport.on("connect", ({ dtlsParameters }, callback, errback) => {
    void fetch(`${base}/api/webrtc/connectTransport`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transportId: recvTransport.id,
        dtlsParameters,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`connectTransport ${res.status}`);
        callback();
      })
      .catch(errback);
  });

  const waitProducer = async (): Promise<string> => {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      const j = (await fetch(
        `${base}/api/webrtc/producer?camera_id=${encodeURIComponent(cameraId)}`
      ).then((r) => r.json())) as { producerId: string | null };
      if (j.producerId) return j.producerId;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error("timeout waiting for iPhone publisher");
  };

  const producerId = await waitProducer();

  const cons = (await fetch(`${base}/api/webrtc/consume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transportId: recvTransport.id,
      producerId,
      rtpCapabilities: device.rtpCapabilities,
    }),
  }).then((r) => {
    if (!r.ok) throw new Error(`consume ${r.status}`);
    return r.json();
  })) as {
    id: string;
    producerId: string;
    kind: import("mediasoup-client").types.MediaKind;
    rtpParameters: import("mediasoup-client").types.RtpParameters;
  };

  const consumer = await recvTransport.consume({
    id: cons.id,
    producerId: cons.producerId,
    kind: cons.kind,
    rtpParameters: cons.rtpParameters,
  });

  const stream = new MediaStream([consumer.track]);
  videoEl.srcObject = stream;
  videoEl.muted = true;
  videoEl.playsInline = true;
  await videoEl.play().catch(() => {});

  let closed = false;
  return {
    close: () => {
      if (closed) return;
      closed = true;
      try {
        consumer.close();
      } catch {
        /* ignore */
      }
      try {
        recvTransport.close();
      } catch {
        /* ignore */
      }
      videoEl.srcObject = null;
    },
  };
}
