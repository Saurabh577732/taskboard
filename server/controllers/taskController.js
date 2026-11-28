const mongoose = require("mongoose");
const Task = require("../models/Task");
const Project = require("../models/Project");
const { emitToProject } = require("../utils/realtime");

// Helper: find a user's role in a project
// Returns "admin", "member", "viewer", or null if not a member
const getProjectRole = async (projectId, userId) => {
  const project = await Project.findById(projectId);
  if (!project) return null;

  const member = project.members.find(
    (m) => m.user.toString() === userId.toString()
  );
  return member ? member.role : null;
};

// NEW: the next free position at the bottom of a column
const getNextOrder = async (projectId, status) => {
  const last = await Task.findOne({ project: projectId, status }).sort({
    order: -1,
  });
  return last ? (last.order ?? 0) + 1 : 0;
};

// Create a task inside a project
const createTask = async (req, res) => {
  try {
    const { projectId } = req.params;

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const role = await getProjectRole(projectId, req.user._id);

    if (!role) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }
    if (role === "viewer") {
      return res.status(403).json({ message: "Viewers cannot create tasks" });
    }

    const { title, description, status, priority, dueDate, assignee } = req.body;

    if (!title) {
      return res.status(400).json({ message: "Task title is required" });
    }

    // The assignee must belong to this project
    if (assignee) {
      const assigneeRole = await getProjectRole(projectId, assignee);
      if (!assigneeRole) {
        return res
          .status(400)
          .json({ message: "Assignee must be a member of this project" });
      }
    }

    // NEW: put the new task at the bottom of its column
    const order = await getNextOrder(projectId, status || "todo");

    const task = await Task.create({
      title,
      description,
      status,
      order,
      priority,
      dueDate,
      assignee: assignee || undefined,
      project: projectId,
      createdBy: req.user._id,
    });

    emitToProject(req, projectId, "tasks");
    res.status(201).json(task);
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get all tasks of a project (optional filter: ?status=todo)
const getTasks = async (req, res) => {
  try {
    const { projectId } = req.params;

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const role = await getProjectRole(projectId, req.user._id);

    if (!role) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }

    const filter = { project: projectId };
    if (req.query.status) {
      filter.status = req.query.status;
    }

    // NEW: sort by the saved position (older tasks without a position come first)
    const tasks = await Task.find(filter)
      .populate("assignee", "name email")
      .sort({ order: 1, createdAt: 1 });

    res.json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Update a task (edit details, move columns, or change the assignee)
const updateTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const role = await getProjectRole(task.project, req.user._id);

    if (!role) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }
    if (role === "viewer") {
      return res.status(403).json({ message: "Viewers cannot edit tasks" });
    }

    // NEW: a task moved to another column goes to the bottom of it
    if (req.body.status !== undefined && req.body.status !== task.status) {
      task.order = await getNextOrder(task.project, req.body.status);
    }

    // Simple fields: change only what was sent
    const fields = ["title", "description", "status", "priority", "dueDate"];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field];
      }
    });

    // The assignee needs its own check
    if (req.body.assignee !== undefined) {
      if (!req.body.assignee) {
        task.assignee = null; // an empty value means "unassign"
      } else {
        const assigneeRole = await getProjectRole(task.project, req.body.assignee);
        if (!assigneeRole) {
          return res
            .status(400)
            .json({ message: "Assignee must be a member of this project" });
        }
        task.assignee = req.body.assignee;
      }
    }

    await task.save();
    emitToProject(req, task.project, "tasks");
    res.json(task);
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// NEW: save the order of cards after a drag and drop
// Expects: { columns: { "todo": ["id1", "id2"], "done": ["id3"] } }
const reorderTasks = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { columns } = req.body;

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const role = await getProjectRole(projectId, req.user._id);

    if (!role) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }
    if (role === "viewer") {
      return res.status(403).json({ message: "Viewers cannot move tasks" });
    }

    if (!columns || typeof columns !== "object") {
      return res.status(400).json({ message: "Invalid columns data" });
    }

    const allowedStatuses = ["todo", "in-progress", "done"];
    const operations = [];
    const allIds = [];

    // Build one update for every card: its column and its position
    for (const [status, ids] of Object.entries(columns)) {
      if (!allowedStatuses.includes(status) || !Array.isArray(ids)) {
        return res.status(400).json({ message: "Invalid columns data" });
      }

      ids.forEach((taskId, index) => {
        allIds.push(taskId);
        operations.push({
          updateOne: {
            filter: { _id: taskId, project: projectId },
            update: { $set: { status, order: index } },
          },
        });
      });
    }

    // Every id must be a real id...
    if (!allIds.every((taskId) => mongoose.isValidObjectId(taskId))) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    // ...and every task must belong to this project
    const count = await Task.countDocuments({
      _id: { $in: allIds },
      project: projectId,
    });
    if (count !== allIds.length) {
      return res
        .status(400)
        .json({ message: "Some tasks do not belong to this project" });
    }

    if (operations.length > 0) {
      await Task.bulkWrite(operations);
    }
    emitToProject(req, projectId, "tasks");
    res.json({ message: "Order saved" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Delete a task
const deleteTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const role = await getProjectRole(task.project, req.user._id);

    if (!role) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }
    if (role === "viewer") {
      return res.status(403).json({ message: "Viewers cannot delete tasks" });
    }

    await task.deleteOne();
    emitToProject(req, task.project, "tasks");
    res.json({ message: "Task deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { createTask, getTasks, updateTask, reorderTasks, deleteTask };