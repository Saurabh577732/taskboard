import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import EditTaskModal from "../components/EditTaskModal";
import useBoardSocket from "../hooks/useBoardSocket"; // NEW

// The three columns of the board
const COLUMNS = [
  { key: "todo", label: "To Do" },
  { key: "in-progress", label: "In Progress" },
  { key: "done", label: "Done" },
];

// A task's assignee can be an object (from the list) or just an id (after an update)
const getAssigneeId = (assignee) => assignee?._id || assignee || "";

// Show a due date like "5 Dec 2026"
const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

// Is a task late? (due date is before today and the task is not done)
const isOverdue = (task) => {
  if (!task.dueDate || task.status === "done") return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.dueDate.slice(0, 10) < today;
};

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
  const [editingTask, setEditingTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // NEW: listen for live changes made by other people
  const live = useBoardSocket({
    projectId: id,
    userId: user._id,
    setTasks,
    setProject,
  });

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
      setTasks([...tasks, data]); // new tasks go to the bottom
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
      setProject(data);
      setMemberEmail("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not add the member");
    }
  };

  // Save the changes made in the edit pop-up
  const saveTask = async (taskId, changes) => {
    const { data } = await api.patch(`/tasks/${taskId}`, changes);

    setTasks((current) =>
      current.map((t) =>
        t._id === taskId
          ? {
              ...t,
              title: data.title,
              description: data.description,
              priority: data.priority,
              dueDate: data.dueDate,
            }
          : t
      )
    );
  };

  // Move a task to another column (used by the arrow buttons)
  const moveTask = async (task, newStatus) => {
    setError("");

    try {
      const { data } = await api.patch(`/tasks/${task._id}`, {
        status: newStatus,
      });
      // The card goes to the bottom of its new column
      setTasks([
        ...tasks.filter((t) => t._id !== task._id),
        { ...task, status: data.status },
      ]);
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

  // Runs when a dragged card is dropped (saves the exact position)
  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    const previousTasks = tasks;
    setError("");

    // The list of task ids in each column, in their current order
    const columnIds = {};
    COLUMNS.forEach((column) => {
      columnIds[column.key] = tasks
        .filter((t) => t.status === column.key)
        .map((t) => t._id);
    });

    // Take the card out of its old place and put it in the new one
    columnIds[source.droppableId].splice(source.index, 1);
    columnIds[destination.droppableId].splice(destination.index, 0, draggableId);

    // Rebuild the task list in the new order and show it right away
    const newTasks = COLUMNS.flatMap((column) =>
      columnIds[column.key].map((taskId) => {
        const task = tasks.find((t) => t._id === taskId);
        return { ...task, status: column.key };
      })
    );
    setTasks(newTasks);

    // Tell the server the new order of the two affected columns
    const changedColumns = {
      [source.droppableId]: columnIds[source.droppableId],
      [destination.droppableId]: columnIds[destination.droppableId],
    };

    try {
      await api.put(`/projects/${id}/tasks/reorder`, { columns: changedColumns });
    } catch (err) {
      setTasks(previousTasks);
      setError(err.response?.data?.message || "Could not save the new order");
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

      <h1>
        {project.title}
        {/* NEW: shows whether the live connection is working */}
        <span className={`live-badge ${live ? "on" : "off"}`}>
          {live ? "● Live" : "○ Offline"}
        </span>
      </h1>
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

                              {task.description && (
                                <p className="task-desc">{task.description}</p>
                              )}

                              <div className="task-meta">
                                <span className={`badge ${task.priority}`}>
                                  {task.priority}
                                </span>

                                {task.dueDate && (
                                  <span
                                    className={`due ${
                                      isOverdue(task) ? "overdue" : ""
                                    }`}
                                  >
                                    {isOverdue(task) ? "Overdue: " : "Due: "}
                                    {formatDate(task.dueDate)}
                                  </span>
                                )}
                              </div>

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
                                    className="small"
                                    onClick={() => setEditingTask(task)}
                                  >
                                    Edit
                                  </button>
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

      {/* The edit pop-up, shown only while a task is being edited */}
      {editingTask && (
        <EditTaskModal
          task={editingTask}
          onSave={saveTask}
          onClose={() => setEditingTask(null)}
        />
      )}
    </div>
  );
}

export default ProjectBoard;