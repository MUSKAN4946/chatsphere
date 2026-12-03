import { useEffect } from "react";

export default function App() {
  useEffect(() => {
    const saved = localStorage.getItem("theme") || "indigo";
    document.documentElement.setAttribute("data-theme", saved);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary to-accent p-4">
      <div className="w-full max-w-md bg-white/10 backdrop-blur-lg border border-white/20 rounded-3xl px-8 py-12 shadow-2xl flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center shadow-lg mb-5">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-8 h-8 text-primary"
          >
            <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.7-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z" />
          </svg>
        </div>

        <h1 className="text-4xl font-bold text-white leading-tight tracking-tight">
          ChatSphere
        </h1>
        <p className="mt-2 text-white/80 text-base leading-snug">
          Real-time chat, reimagined.
        </p>
      </div>
    </div>
  );
}