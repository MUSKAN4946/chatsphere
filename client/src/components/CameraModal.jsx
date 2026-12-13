import { useEffect, useRef, useState } from "react";

export default function CameraModal({ onCapture, onClose, onToast }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState("user");
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null); // { file, url }

  useEffect(() => {
    let cancelled = false;
    setReady(false);

    (async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setReady(true);
      } catch {
        onToast("Camera permission is needed");
        onClose();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [facing]);

  useEffect(
    () => () => streamRef.current?.getTracks().forEach((t) => t.stop()),
    []
  );

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d");
    if (facing === "user") {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setShot({ file, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.88
    );
  };

  return (
    <div className="fixed inset-0 z-[78] bg-black flex flex-col text-white">
      <div className="shrink-0 flex items-center justify-between px-4 py-4">
        <button
          onClick={onClose}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition"
          title="Close"
        >
          ✕
        </button>
        <p className="font-semibold">Camera</p>
        <button
          onClick={() => setFacing(facing === "user" ? "environment" : "user")}
          disabled={!!shot}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition disabled:opacity-40"
          title="Switch camera"
        >
          🔄
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-3">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`max-h-full max-w-full rounded-2xl ${
            shot ? "hidden" : ""
          } ${facing === "user" ? "-scale-x-100" : ""}`}
        />
        {shot && (
          <img
            src={shot.url}
            alt="Captured"
            className="max-h-full max-w-full rounded-2xl object-contain"
          />
        )}
        {!ready && !shot && (
          <p className="absolute text-sm text-white/70">Starting camera...</p>
        )}
      </div>

      <div className="shrink-0 flex items-center justify-center gap-6 py-6">
        {shot ? (
          <>
            <button
              onClick={() => setShot(null)}
              className="rounded-full bg-white/15 hover:bg-white/25 px-6 py-3 text-sm font-medium transition"
            >
              Retake
            </button>
            <button
              onClick={() => {
                onCapture(shot.file);
                onClose();
              }}
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold hover:opacity-90 transition"
            >
              Use photo
            </button>
          </>
        ) : (
          <button
            onClick={capture}
            disabled={!ready}
            className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 active:scale-95 transition disabled:opacity-40"
            title="Take photo"
          />
        )}
      </div>
    </div>
  );
}