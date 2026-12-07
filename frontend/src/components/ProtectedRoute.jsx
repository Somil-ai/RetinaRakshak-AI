import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center text-sm text-muted">
        Verifying session...
      </div>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />;
}