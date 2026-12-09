import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Eye,
  LayoutDashboard,
  Users,
  ScanEye,
  History,
  FileText,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/screening/new", label: "New Screening", icon: ScanEye },
  { to: "/patients", label: "Patients", icon: Users },
  { to: "/screening/history", label: "Screening History", icon: History },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/admin", label: "Admin Panel", icon: ShieldCheck },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const role = user?.role;
  const visibleNavItems = navItems.filter((item) => {
    if (item.to === "/admin") return role === "admin";
    if (item.to === "/screening/new") return role !== "researcher";
    return true;
  });
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-sand flex">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Cyprus Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-cyprus text-sand flex flex-col transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="p-2 bg-sand text-cyprus rounded-lg">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight block leading-none">
                RetinaRakshak AI
              </span>
              <span className="text-[10px] text-sand/70 uppercase tracking-widest">
                DR Screening
              </span>
            </div>
          </Link>
          <button
            className="lg:hidden text-sand/80 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {visibleNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? "bg-sand text-cyprus shadow-xs"
                    : "text-sand/80 hover:bg-cyprus-dark hover:text-white"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="px-3 py-2 mb-2 rounded-xl bg-cyprus-dark/80 text-xs">
            <p className="font-semibold text-white">
              {user?.full_name || "User"}
            </p>
            <p className="text-sand/70 capitalize">
              {user?.role || "clinician"}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm text-sand/80 hover:bg-cyprus-dark hover:text-white transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-sand-border px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg text-ink hover:bg-sand"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-muted">
              Clinical Screening Workspace
            </span>
          </div>

          {role !== "researcher" && (
            <Link
              to="/screening/new"
              className="inline-flex items-center gap-2 px-4 py-2 bg-cyprus hover:bg-cyprus-dark text-white text-sm font-medium rounded-xl transition"
            >
              <Plus className="w-4 h-4" />
              New Screening
            </Link>
          )}
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}