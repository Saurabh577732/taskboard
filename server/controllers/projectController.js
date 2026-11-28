const mongoose = require("mongoose");
const Project = require("../models/Project");
const User = require("../models/User");
const { emitToProject } = require("../utils/realtime");

// Create a new project
const createProject = async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!title) {
      return res.status(400).json({ message: "Project title is required" });
    }

    const project = await Project.create({
      title,
      description,
      owner: req.user._id,
      members: [{ user: req.user._id, role: "admin" }],
    });

    res.status(201).json(project);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get all projects that the logged-in user belongs to
const getProjects = async (req, res) => {
  try {
    const projects = await Project.find({ "members.user": req.user._id }).sort({
      createdAt: -1,
    });

    res.json(projects);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get one project by its id (members now include name and email)
const getProjectById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const isMember = project.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );

    if (!isMember) {
      return res.status(403).json({ message: "You are not a member of this project" });
    }

    // Replace each member's user id with their name and email
    await project.populate("members.user", "name email");

    res.json(project);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// NEW: add a member to a project (admins only)
const addMember = async (req, res) => {
  try {
    const { id } = req.params;
    const { email, role } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await Project.findById(id);

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    // Only an admin of this project may add people
    const me = project.members.find(
      (m) => m.user.toString() === req.user._id.toString()
    );

    if (!me || me.role !== "admin") {
      return res.status(403).json({ message: "Only project admins can add members" });
    }

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const roleToSet = role || "member";
    if (!["admin", "member", "viewer"].includes(roleToSet)) {
      return res.status(400).json({ message: "Role must be admin, member or viewer" });
    }

    // Find the person by email
    const newUser = await User.findOne({ email: email.toLowerCase().trim() });

    if (!newUser) {
      return res.status(404).json({ message: "No user found with that email" });
    }

    // Don't add the same person twice
    const alreadyMember = project.members.some(
      (m) => m.user.toString() === newUser._id.toString()
    );

    if (alreadyMember) {
      return res.status(400).json({ message: "User is already a member" });
    }

    project.members.push({ user: newUser._id, role: roleToSet });
    await project.save();
    emitToProject(req, id, "members");
    await project.populate("members.user", "name email");

    res.status(201).json(project);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { createProject, getProjects, getProjectById, addMember };