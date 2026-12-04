import { createContext, useContext, useEffect, useState } from "react";
import api from "../api";

const AuthContext = createContext();

const normalize = (d) => ({
  id: d._id || d.id,
  username: d.username,
  email: d.email,
  bio: d.bio || "",
  avatar: d.avatar || "",
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user"));
    } catch {
      return null;
    }
  });

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  const refresh = async () => {
    try {
      const { data } = await api.get("/api/auth/me");
      if (!data) return logout();
      const next = normalize(data);
      localStorage.setItem("user", JSON.stringify(next));
      setUser(next);
    } catch (err) {
      if (err.response?.status === 401) logout();
    }
  };

  useEffect(() => {
    if (localStorage.getItem("token")) refresh();
  }, []);

  const login = ({ token, user }) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    setUser(user);
    refresh();
  };

  const updateUser = (changes) => {
    setUser((prev) => {
      const next = { ...prev, ...changes };
      localStorage.setItem("user", JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);