const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    // The column the task sits in on the board
    status: {
      type: String,
      enum: ["todo", "in-progress", "done"],
      default: "todo",
    },
    // NEW: the position inside the column (smaller = higher up)
    order: {
      type: Number,
      default: 0,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    dueDate: {
      type: Date,
    },
    // Who the task is assigned to (optional)
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    // Which project the task belongs to
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    // Who created the task
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Task", taskSchema);