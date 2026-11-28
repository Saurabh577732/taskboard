import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // The list of projects, and what's typed in the form
  const [projects, setProjects] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Runs once, when the page opens: load the projects
  useEffect(() => {
    const loadProjects = async () => {
      try {
        const { data } = await api.get("/projects");
        setProjects(data);
      } catch (err) {
        // If the token is old or invalid, send the user to log in again
        if (err.response?.status === 401) {
          logout();
          navigate("/login");
          return;
        }
        setError(err.response?.data?.message || "Could not load projects");
      } finally {
        setLoading(false);
      }
    };

    loadProjects();
  }, []);

  // Runs when the "Create project" form is submitted
  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const { data } = await api.post("/projects", { title, description });
      setProjects([data, ...projects]); // add the new project at the top
      setTitle("");
      setDescription("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not create project");
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="page">
      <div className="topbar">
        <h1>Welcome, {user.name}!</h1>
        <button onClick={handleLogout}>Logout</button>
      </div>

      <div className="card">
        <h2>Create a project</h2>
        {error && <p className="error">{error}</p>}
        <form className="create-form" onSubmit={handleCreate}>
          <input
            type="text"
            placeholder="Project title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button type="submit">Create</button>
        </form>
      </div>

      <h2>Your projects</h2>

      {loading && <p>Loading projects...</p>}

      {!loading && projects.length === 0 && (
        <p>No projects yet. Create your first one above.</p>
      )}

      <div className="project-grid">
        {projects.map((project) => (
          <div className="project-card" key={project._id}>
            <h3>
              <Link to={`/projects/${project._id}`}>{project.title}</Link>
            </h3>
            <p>{project.description || "No description"}</p>
            <small>
              Created {new Date(project.createdAt).toLocaleDateString()}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Dashboard;