import { useAuth } from "../context/AuthContext";

export default function Chat() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-100">
      <h1 className="text-3xl font-bold text-slate-800">
        Welcome, {user?.username} 👋
      </h1>
      <p className="text-slate-500">Chat screen is coming on Day 6.</p>
      <button
        onClick={logout}
        className="rounded-xl bg-primary text-white font-semibold px-6 py-3 shadow hover:scale-105 transition"
      >
        Log out
      </button>
    </div>
  );
}