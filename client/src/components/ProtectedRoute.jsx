import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Shows the page only if the user is logged in
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

export default ProtectedRoute;