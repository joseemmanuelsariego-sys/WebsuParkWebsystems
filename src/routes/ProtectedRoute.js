import { Navigate, Outlet } from "react-router-dom";
import useAuth from "../hooks/useAuth";

export const ROLE_HOME = {
  driver: "/driver",
  security: "/security",
  admin: "/admin",
};

function SessionLoadingScreen() {
  return (
    <div
      role="status"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        fontFamily: "inherit",
      }}
    >
      Checking your session...
    </div>
  );
}

export function ProtectedRoute({ allowedRole }) {
  const { user, loading } = useAuth();

  if (loading) return <SessionLoadingScreen />;

  if (!user) return <Navigate to="/login" replace />;

  const roleHome = ROLE_HOME[user.role];

  if (!roleHome) return <Navigate to="/login" replace />;

  if (user.role !== allowedRole) {
    return <Navigate to={roleHome} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, loading } = useAuth();

  if (loading) return <SessionLoadingScreen />;

  const roleHome = user ? ROLE_HOME[user.role] : null;

  if (roleHome) return <Navigate to={roleHome} replace />;

  return <Outlet />;
}
