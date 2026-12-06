import Icon from "./Icon";

export default function CallsPanel({ onSoon }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-5 pt-5 pb-3">
        <h2 className="text-2xl font-bold text-main">Calls</h2>
      </div>

      <div className="flex-1 flex items-center justify-center px-8 text-center">
        <div>
          <div className="mx-auto w-20 h-20 rounded-full bg-soft flex items-center justify-center text-primary mb-4">
            <Icon name="phone" className="w-10 h-10" />
          </div>
          <p className="font-semibold text-main">Start a call</p>
          <p className="text-sm text-muted mt-1">
            Audio and video calls with screen share are on the way.
          </p>
          <button
            onClick={() => onSoon("Calling arrives soon 📞")}
            className="mt-5 rounded-full bg-primary text-white font-semibold px-6 py-2.5 text-sm hover:opacity-90 transition"
          >
            Start a new call
          </button>
        </div>
      </div>
    </div>
  );
}