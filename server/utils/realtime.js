// Tell everyone looking at a project that something changed
const emitToProject = (req, projectId, type) => {
  const io = req.app.get("io");

  // In automated tests there is no socket server, so do nothing
  if (!io) return;

  io.to(`project:${projectId}`).emit("board:updated", {
    type, // "tasks" or "members"
    by: req.user._id.toString(), // who made the change
  });
};

module.exports = { emitToProject };