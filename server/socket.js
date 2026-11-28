const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("./models/User");
const Project = require("./models/Project");

const setupSocket = (httpServer, app) => {
  const io = new Server(httpServer, {
    cors: { origin: "*" }, // the app already uses token login, not cookies
  });

  // Let controllers reach the socket server through app.get("io")
  app.set("io", io);

  // Before connecting, check the login token
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("No token"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("_id");
      if (!user) return next(new Error("User not found"));

      socket.userId = user._id.toString();
      next();
    } catch (error) {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    // The browser asks to join a project's room
    socket.on("join-project", async (projectId) => {
      try {
        if (!mongoose.isValidObjectId(projectId)) return;

        const project = await Project.findById(projectId);
        if (!project) return;

        // Only members may listen to a project
        const isMember = project.members.some(
          (m) => m.user.toString() === socket.userId
        );
        if (isMember) {
          socket.join(`project:${projectId}`);
        }
      } catch (error) {
        console.error(error);
      }
    });

    socket.on("leave-project", (projectId) => {
      socket.leave(`project:${projectId}`);
    });
  });

  return io;
};

module.exports = setupSocket;