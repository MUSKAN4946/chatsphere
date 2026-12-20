// Offline mein likhe gaye messages yahan jama rehte hain, net aate hi bheje jaate hain.
const key = (me) => `outbox:${me}`;

const read = (me) => {
  try {
    return JSON.parse(localStorage.getItem(key(me))) || [];
  } catch {
    return [];
  }
};

const write = (me, list) => {
  try {
    localStorage.setItem(key(me), JSON.stringify(list));
  } catch {
    /* ignore */
  }
};

const toMessage = (item, me) => ({
  _id: item.clientId,
  clientId: item.clientId,
  sender: me,
  receiver: item.to,
  text: item.text,
  createdAt: item.createdAt,
  pending: true,
  queued: true,
  replyTo: null,
});

export const outbox = {
  add(payload, me) {
    const item = {
      clientId:
        payload.clientId ||
        `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      to: payload.to,
      text: String(payload.text || "").trim(),
      replyTo: payload.replyTo || null,
      createdAt: new Date().toISOString(),
    };
    // wahi message do baar queue mein na jaye
    const list = read(me).filter((i) => i.clientId !== item.clientId);
    write(me, [...list, item]);
    return toMessage(item, me);
  },

  list: (me) => read(me),

  remove(me, clientId) {
    write(
      me,
      read(me).filter((i) => i.clientId !== clientId)
    );
  },

  // kisi chat ke queued messages (chat kholne par dikhane ke liye)
  pendingFor(me, partnerId) {
    return read(me)
      .filter((i) => String(i.to) === String(partnerId))
      .map((i) => toMessage(i, me));
  },
};