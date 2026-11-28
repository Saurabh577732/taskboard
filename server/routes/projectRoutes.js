const express = require("express");
const {
  createProject,
  getProjects,
  getProjectById,
  addMember,
} = require("../controllers/projectController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// protect runs first on every route in this file
router.use(protect);

router.post("/", createProject);
router.get("/", getProjects);
router.get("/:id", getProjectById);
router.post("/:id/members", addMember); // NEW

module.exports = router;