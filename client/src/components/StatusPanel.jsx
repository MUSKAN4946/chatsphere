import Avatar from "./Avatar";
import Icon from "./Icon";

export default function StatusPanel({ user, onSoon }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-5 pt-5 pb-3">
        <h2 className="text-2xl font-bold text-main">Status</h2>
      </div>

      <button
        onClick={() => onSoon("Status updates arrive in the next step 🚀")}
        className="mx-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-soft transition"
      >
        <div className="relative">
          <Avatar name={user?.username} src={user?.avatar} />
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-primary text-white border-2 border-surface flex items-center justify-center">
            <Icon name="plus" className="w-3.5 h-3.5" />
          </span>
        </div>
        <div>
          <p className="font-medium text-main">My status</p>
          <p className="text-sm text-muted">Tap to add status update</p>
        </div>
      </button>

      <div className="flex-1 flex items-center justify-center px-8 text-center">
        <div>
          <div className="mx-auto w-20 h-20 rounded-full bg-soft flex items-center justify-center text-primary mb-4">
            <Icon name="status" className="w-10 h-10" />
          </div>
          <p className="font-semibold text-main">Share a status update</p>
          <p className="text-sm text-muted mt-1">
            Photo and text updates that disappear after 24 hours. Coming very
            soon.
          </p>
        </div>
      </div>
    </div>
  );
}