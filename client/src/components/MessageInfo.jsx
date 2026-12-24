import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import { attLabel } from "./MessageBody";

const when = (d) => {
  if (!d) return "";
  const date = new Date(d);
  const now = new Date();
  const y = new Date();
  y.setDate(now.getDate() - 1);
  const t = date
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    .toLowerCase();
  if (date.toDateString() === now.toDateString()) return `Today at ${t}`;
  if (date.toDateString() === y.toDateString()) return `Yesterday at ${t}`;
  return `${date.toLocaleDateString([], { day: "2-digit", month: "short" })} at ${t}`;
};

function Section({ icon, title, count, children }) {
  return (
    <div className="border-t border-line">
      <div className="flex items-center gap-2 px-5 pt-4 pb-2 text-sm text-muted">
        {icon}
        <span>{title}</span>
        {count !== undefined && <span className="ml-auto">{count}</span>}
      </div>
      {children}
    </div>
  );
}

function PersonLine({ partner, time }) {
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <Avatar name={partner.username} src={partner.avatar} size="w-11 h-11" />
      <div className="min-w-0">
        <p className="font-medium text-main truncate">{partner.username}</p>
        {time !== null && (
          <p className="text-xs text-muted">{time || "Time not recorded"}</p>
        )}
      </div>
    </div>
  );
}

export default function MessageInfo({ message, partner, onClose }) {
  const [info, setInfo] = useState(null);
  const isGroup = !!message.group;

  useEffect(() => {
    setInfo(null);
    api
      .get(`/api/messages/${message._id}/info`)
      .then(({ data }) => setInfo(data))
      .catch(() => setInfo({}));
  }, [message._id]);

  const read = info?.read || [];
  const delivered = info?.delivered || [];
  const pending = info?.pending || [];

  const seen = isGroup
    ? !!info?.group && pending.length === 0 && delivered.length === 0 && read.length > 0
    : !!info?.seen;
  const gotIt = isGroup
    ? !!info?.group && pending.length === 0
    : !!info?.delivered || seen;

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full sm:w-96 flex flex-col bg-surface border-l border-line shadow-2xl">
      <div className="shrink-0 flex items-center gap-3 px-4 py-4 border-b border-line">
        <button
          onClick={onClose}
          className="rounded-full w-9 h-9 flex items-center justify-center text-main hover:bg-soft transition"
          title="Close"
        >
          ✕
        </button>
        <h3 className="text-lg font-bold text-main">Message info</h3>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* preview */}
        <div className="m-4 rounded-2xl bg-soft p-4 flex justify-end">
          <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary text-white px-4 py-2 shadow-sm">
            <p className="whitespace-pre-wrap break-words">
              {message.text || attLabel(message.attachment)}
            </p>
            <p className="text-[10px] mt-1 text-right text-white/70 flex items-center justify-end gap-1.5">
              <span>
                {new Date(message.createdAt)
                  .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  .toLowerCase()}
              </span>
              <span
                className={`font-bold tracking-tighter ${
                  seen ? "text-sky-300" : ""
                }`}
              >
                {gotIt || seen ? "✓✓" : "✓"}
              </span>
            </p>
          </div>
        </div>

        {info === null ? (
          <p className="text-center text-muted py-10">Loading...</p>
        ) : isGroup ? (
          <>
            <Section
              icon={<span className="font-bold text-sky-500">✓✓</span>}
              title="Read by"
              count={read.length}
            >
              {read.length ? (
                read.map((r) => (
                  <PersonLine key={r.user._id} partner={r.user} time={when(r.at)} />
                ))
              ) : (
                <p className="px-5 pb-4 text-sm text-muted">
                  No one has read this yet (or they turned off read receipts).
                </p>
              )}
            </Section>

            <Section
              icon={<span className="font-bold">✓✓</span>}
              title="Delivered to"
              count={delivered.length}
            >
              {delivered.length ? (
                delivered.map((r) => (
                  <PersonLine key={r.user._id} partner={r.user} time={when(r.at)} />
                ))
              ) : (
                <p className="px-5 pb-4 text-sm text-muted">Nobody here.</p>
              )}
            </Section>

            <Section
              icon={<span className="font-bold">✓</span>}
              title="Remaining (not delivered yet)"
              count={pending.length}
            >
              {pending.length ? (
                pending.map((r) => (
                  <PersonLine key={r.user._id} partner={r.user} time={null} />
                ))
              ) : (
                <p className="px-5 pb-4 text-sm text-muted">
                  Delivered to everyone.
                </p>
              )}
            </Section>

            <Section icon={<span className="font-bold">✓</span>} title="Sent">
              <p className="px-5 pb-4 text-sm text-main">
                {when(info.createdAt || message.createdAt)}
              </p>
            </Section>
          </>
        ) : (
          <>
            <Section
              icon={<span className="font-bold text-sky-500">✓✓</span>}
              title="Read by"
            >
              {seen ? (
                <PersonLine partner={partner} time={when(info.seenAt)} />
              ) : (
                <p className="px-5 pb-4 text-sm text-muted">
                  Not read yet (or read receipts are turned off).
                </p>
              )}
            </Section>

            <Section
              icon={<span className="font-bold">✓✓</span>}
              title="Delivered to"
            >
              {gotIt ? (
                <PersonLine partner={partner} time={when(info.deliveredAt)} />
              ) : (
                <p className="px-5 pb-4 text-sm text-muted">
                  Not delivered yet. {partner.username} is offline.
                </p>
              )}
            </Section>

            <Section icon={<span className="font-bold">✓</span>} title="Sent">
              <p className="px-5 pb-4 text-sm text-main">
                {when(info.createdAt || message.createdAt)}
              </p>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}