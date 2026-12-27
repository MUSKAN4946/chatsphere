import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/* ---------- offline ke liye chhota cache ---------- */
const MAX_MSGS = 80;

const me = () => {
  try {
    return JSON.parse(localStorage.getItem("user"))?.id || "";
  } catch {
    return "";
  }
};

const cacheable = (c) => {
  const url = c?.url || "";
  if (c?.params?.search) return false;
  return (
    /^\/api\/users(\/blocked)?$/.test(url) ||
    url === "/api/messages/conversations" ||
    /^\/api\/messages\/[0-9a-f]{24}$/i.test(url) ||
    url === "/api/chats/settings" ||
    url === "/api/groups" ||
    url === "/api/calls" ||
    url === "/api/presence/lastseen" ||
    url === "/api/auth/me"
  );
};

const keyOf = (c) => `cache:${me()}:${c.url}`;

const save = (res) => {
  try {
    let data = res.data;
    if (Array.isArray(data) && /^\/api\/messages\/[0-9a-f]{24}$/i.test(res.config.url)) {
      data = data.slice(-MAX_MSGS);
    }
    localStorage.setItem(keyOf(res.config), JSON.stringify(data));
  } catch {
    /* jagah nahi toh chhod do */
  }
};

const load = (c) => {
  try {
    const raw = localStorage.getItem(keyOf(c));
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

api.interceptors.response.use(
  (res) => {
    if (res.config.method === "get" && cacheable(res.config)) save(res);
    return res;
  },
  (err) => {
    const c = err.config;
    // net nahi hai (server tak pahunche hi nahi) toh purana saved data do
    if (!err.response && c && c.method === "get" && cacheable(c)) {
      const hit = load(c);
      if (hit !== null) {
        return Promise.resolve({
          data: hit,
          status: 200,
          statusText: "OK (cached)",
          headers: {},
          config: c,
          cached: true,
        });
      }
    }
    return Promise.reject(err);
  }
);

export default api;