import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

// The three columns of the board
const COLUMNS = [
  { key: "todo", label: "To Do" },
  { key: "in-progress", label: "In Progress" },
  { key: "done", label: "Done" },
];

// A task's assignee can be an object (from the list) or just an id (after an update)
const getAssigneeId = (assignee) => assignee?._id || assignee || "";

function ProjectBoard() {
  const { id } = useParams(); // the project id taken from the web address
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState("member");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Runs when the page opens: load the project and its tasks together
  useEffect(() => {
    const loadBoard = async () => {
      try {
        const [projectRes, tasksRes] = await Promise.all([
          api.get(`/projects/${id}`),
          api.get(`/projects/${id}/tasks`),
        ]);
        setProject(projectRes.data);
        setTasks(tasksRes.data);
      } catch (err) {
        if (err.response?.status === 401) {
          logout();
          navigate("/login");
          return;
        }
        setError(err.response?.data?.message || "Could not load the board");
      } finally {
        setLoading(false);
      }
    };

    loadBoard();
  }, [id]);

  // Add a new task
  const handleAddTask = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const { data } = await api.post(`/projects/${id}/tasks`, {
        title,
        priority,
      });
      setTasks([data, ...tasks]);
      setTitle("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not add the task");
    }
  };

  // Add a member to the project (admins only)
  const handleAddMember = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const { data } = await api.post(`/projects/${id}/members`, {
        email: memberEmail,
        role: memberRole,
      });
      setProject(data); // the reply holds the updated member list
      setMemberEmail("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not add the member");
    }
  };

  // Move a task to another column (used by the arrow buttons)
  const moveTask = async (task, newStatus) => {
    setError("");

    try {
      const { data } = await api.patch(`/tasks/${task._id}`, {
        status: newStatus,
      });
      setTasks(
        tasks.map((t) =>
          t._id === task._id ? { ...t, status: data.status } : t
        )
      );
    } catch (err) {
      setError(err.response?.data?.message || "Could not move the task");
    }
  };

  // Assign a task to a member (or unassign with an empty value)
  const assignTask = async (task, userId) => {
    setError("");

    try {
      const { data } = await api.patch(`/tasks/${task._id}`, {
        assignee: userId,
      });
      setTasks(
        tasks.map((t) =>
          t._id === task._id ? { ...t, assignee: data.assignee } : t
        )
      );
    } catch (err) {
      setError(err.response?.data?.message || "Could not assign the task");
    }
  };

  // Runs when a dragged card is dropped
  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;

    const newStatus = destination.droppableId;
    const previousTasks = tasks;
    setError("");

    setTasks(
      tasks.map((t) =>
        t._id === draggableId ? { ...t, status: newStatus } : t
      )
    );

    try {
      await api.patch(`/tasks/${draggableId}`, { status: newStatus });
    } catch (err) {
      setTasks(previousTasks);
      setError(err.response?.data?.message || "Could not move the task");
    }
  };

  // Delete a task
  const deleteTask = async (taskId) => {
    if (!window.confirm("Delete this task?")) return;
    setError("");

    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks(tasks.filter((t) => t._id !== taskId));
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete the task");
    }
  };

  if (loading) {
    return <div className="page"><p>Loading board...</p></div>;
  }

  // The project couldn't be loaded (wrong id, or not a member)
  if (!project) {
    return (
      <div className="page">
        <Link className="back-link" to="/dashboard">← Back to projects</Link>
        <p className="error">{error || "Project not found"}</p>
      </div>
    );
  }

  // Members whose account still exists
  const members = project.members.filter((m) => m.user);

  // What is the logged-in user allowed to do?
  const myRole = members.find((m) => m.user._id === user._id)?.role;
  const isAdmin = myRole === "admin";
  const canEdit = myRole === "admin" || myRole === "member";

  return (
    <div className="page wide">
      <Link className="back-link" to="/dashboard">← Back to projects</Link>

      <h1>{project.title}</h1>
      {project.description && <p>{project.description}</p>}

      {error && <p className="error">{error}</p>}

      {/* Members panel */}
      <div className="card members">
        <h3>Members</h3>
        <ul className="member-list">
          {members.map((m) => (
            <li key={m.user._id}>
              {m.user.name} <small>({m.user.email})</small>
              <span className="role">{m.role}</span>
            </li>
          ))}
        </ul>

        {isAdmin && (
          <form className="create-form" onSubmit={handleAddMember}>
            <input
              type="email"
              placeholder="Member's email"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              required
            />
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
            >
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit">Add member</button>
          </form>
        )}
      </div>

      {/* Add task form: hidden for viewers */}
      {canEdit && (
        <form className="create-form add-task" onSubmit={handleAddTask}>
          <input
            type="text"
            placeholder="New task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <button type="submit">Add task</button>
        </form>
      )}

      {!canEdit && <p className="notice">You have view-only access to this project.</p>}

      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="board">
          {COLUMNS.map((column, index) => {
            const columnTasks = tasks.filter((t) => t.status === column.key);

            return (
              <div className="column" key={column.key}>
                <h3>
                  {column.label}{" "}
                  <span className="count">{columnTasks.length}</span>
                </h3>

                <Droppable droppableId={column.key}>
                  {(provided, snapshot) => (
                    <div
                      className={`task-list ${
                        snapshot.isDraggingOver ? "drag-over" : ""
                      }`}
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                    >
                      {columnTasks.length === 0 && !snapshot.isDraggingOver && (
                        <p className="empty">No tasks</p>
                      )}

                      {columnTasks.map((task, taskIndex) => (
                        <Draggable
                          key={task._id}
                          draggableId={task._id}
                          index={taskIndex}
                          isDragDisabled={!canEdit}
                        >
                          {(provided, snapshot) => (
                            <div
                              className={`task-card ${
                                snapshot.isDragging ? "dragging" : ""
                              }`}
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                            >
                              <strong>{task.title}</strong>
                              <span className={`badge ${task.priority}`}>
                                {task.priority}
                              </span>

                              {/* Who is this task assigned to? */}
                              <select
                                className="assignee-select"
                                value={getAssigneeId(task.assignee)}
                                disabled={!canEdit}
                                onChange={(e) => assignTask(task, e.target.value)}
                              >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.user._id} value={m.user._id}>
                                    {m.user.name}
                                  </option>
                                ))}
                              </select>

                              {canEdit && (
                                <div className="task-actions">
                                  {index > 0 && (
                                    <button
                                      className="small"
                                      onClick={() =>
                                        moveTask(task, COLUMNS[index - 1].key)
                                      }
                                    >
                                      ←
                                    </button>
                                  )}
                                  {index < COLUMNS.length - 1 && (
                                    <button
                                      className="small"
                                      onClick={() =>
                                        moveTask(task, COLUMNS[index + 1].key)
                                      }
                                    >
                                      →
                                    </button>
                                  )}
                                  <button
                                    className="small danger"
                                    onClick={() => deleteTask(task._id)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}

                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </div>
            );
          })}
        </div>
      </DragDropContext>
    </div>
  );
}

export default ProjectBoard;