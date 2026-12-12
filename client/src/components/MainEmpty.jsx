import Icon from "./Icon";

export default function MainEmpty({ tab }) {
  if (tab === "status") {
    const open = (mode) =>
      window.dispatchEvent(new CustomEvent("status:create", { detail: { mode } }));

    return (
      <>
        <div className="mx-auto w-20 h-20 rounded-full bg-soft flex items-center justify-center text-primary mb-5">
          <Icon name="status" className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-main">Share statuses</h2>
        <p className="text-muted mt-1">
          Share photos, videos and text that disappear after 24 hours.
        </p>
        <div className="mt-6 flex justify-center gap-8">
          <button
            onClick={() => open("text")}
            className="flex flex-col items-center gap-2"
          >
            <span className="w-14 h-14 rounded-full bg-soft text-main flex items-center justify-center text-xl hover:bg-primary hover:text-white transition">
              ✏️
            </span>
            <span className="text-xs text-muted">Text status</span>
          </button>
          <button
            onClick={() => open("media")}
            className="flex flex-col items-center gap-2"
          >
            <span className="w-14 h-14 rounded-full bg-soft text-main flex items-center justify-center text-xl hover:bg-primary hover:text-white transition">
              📷
            </span>
            <span className="text-xs text-muted">Photo and video</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg mb-5 text-white">
        <Icon name="chat" className="w-10 h-10" />
      </div>
      <h2 className="text-2xl font-bold text-main">ChatSphere</h2>
      <p className="text-muted mt-1">Select a chat or start a new one</p>
    </>
  );
}