const express = require("express");
const {
  createTask,
  getTasks,
  updateTask,
  reorderTasks,
  deleteTask,
} = require("../controllers/taskController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// Tasks belong to a project, so these URLs include the project id
router.post("/projects/:projectId/tasks", protect, createTask);
router.get("/projects/:projectId/tasks", protect, getTasks);
router.put("/projects/:projectId/tasks/reorder", protect, reorderTasks); // NEW

// Working with one task uses the task's own id
router.patch("/tasks/:id", protect, updateTask);
router.delete("/tasks/:id", protect, deleteTask);

module.exports = router;