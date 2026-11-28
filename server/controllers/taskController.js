const mongoose = require("mongoose");
const Task = require("../models/Task");
const Project = require("../models/Project");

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

    // NEW: the assignee must belong to this project
    if (assignee) {
      const assigneeRole = await getProjectRole(projectId, assignee);
      if (!assigneeRole) {
        return res
          .status(400)
          .json({ message: "Assignee must be a member of this project" });
      }
    }

    const task = await Task.create({
      title,
      description,
      status,
      priority,
      dueDate,
      assignee: assignee || undefined,
      project: projectId,
      createdBy: req.user._id,
    });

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

    const tasks = await Task.find(filter)
      .populate("assignee", "name email")
      .sort({ createdAt: -1 });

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

    // Simple fields: change only what was sent
    const fields = ["title", "description", "status", "priority", "dueDate"];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field];
      }
    });

    // NEW: assignee needs its own check
    if (req.body.assignee !== undefined) {
      if (!req.body.assignee) {
        task.assignee = null; // empty value means "unassign"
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
    res.json(task);
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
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
    res.json({ message: "Task deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { createTask, getTasks, updateTask, deleteTask };