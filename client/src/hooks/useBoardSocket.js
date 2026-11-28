import { useEffect, useState } from "react";
import api from "../api/axios";
import { createSocket } from "../api/socket";

// Listens for live changes that other people make on the same project.
// Returns true while the live connection is working.
export default function useBoardSocket({
  projectId,
  userId,
  setTasks,
  setProject,
}) {
  const [live, setLive] = useState(false);

  useEffect(() => {
    const socket = createSocket();

    // Runs on the first connection and after every automatic reconnect
    const handleConnect = () => {
      setLive(true);
      socket.emit("join-project", projectId);
    };

    const handleDisconnect = () => setLive(false);

    // Runs when the server says something changed
    const handleUpdate = async ({ type, by }) => {
      if (by === userId) return; // ignore my own changes, I already see them

      try {
        if (type === "tasks") {
          const { data } = await api.get(`/projects/${projectId}/tasks`);
          setTasks(data);
        } else if (type === "members") {
          const { data } = await api.get(`/projects/${projectId}`);
          setProject(data);
        }
      } catch {
        // If refreshing fails, the next change or a page refresh fixes it
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("board:updated", handleUpdate);

    // Close the connection when leaving the page
    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("board:updated", handleUpdate);
      socket.disconnect();
    };
  }, [projectId, userId]);

  return live;
}