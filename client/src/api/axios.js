import axios from "axios";

// One shared connection to your backend
const api = axios.create({
  baseURL: "http://localhost:5000/api",
});

// Before every request, attach the saved token (if there is one)
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;