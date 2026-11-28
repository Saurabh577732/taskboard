import { io } from "socket.io-client";

// The socket server is the API address without the "/api" part
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SERVER_URL = API_URL.replace(/\/api\/?$/, "");

// Open a connection, sending the login token to prove who we are
export const createSocket = () =>
  io(SERVER_URL, {
    auth: { token: localStorage.getItem("token") },
  });