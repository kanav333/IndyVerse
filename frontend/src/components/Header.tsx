import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  Bell,
  LayoutDashboard,
  List,
  Settings,
  Shield,
  Trash2,
  Video,
  Wifi,
} from "lucide-react";
import { useEffect, useState } from "react";
import { buttonVariants } from "./ui/button";
import { useIncidents } from "../context/IncidentContext";
import { cn } from "../lib/utils";

export function Header() {
  const loc = useLocation();
  const [now, setNow] = useState(() => new Date());
  const { socketConnected, clearSession } = useIncidents();
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const handleClearSession = async () => {
    if (!window.confirm("Clear all incidents and clips from this session? This cannot be undone.")) {
      return;
    }
    setIsClearing(true);
    try {
      await clearSession();
    } catch (e) {
      console.error("Failed to clear session:", e);
      alert("Failed to clear session. Please try again.");
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <header className="h-16 bg-card border-b border-border px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
        >
          <div className="relative p-2 bg-primary/10 rounded-lg">
            <Shield className="h-6 w-6 text-primary" />
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 bg-success rounded-full border-2 border-card" />
          </div>
          <div className="text-left">
            <h1 className="text-lg font-bold text-foreground tracking-tight">
              IndyVerse Response
            </h1>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
              AI Emergency Coordination
            </p>
          </div>
        </Link>
        <Link
          to="/activity"
          className={cn(
            buttonVariants({
              variant: loc.pathname === "/activity" ? "default" : "outline",
              size: "sm",
            }),
            "gap-2 shrink-0"
          )}
        >
          <List className="h-4 w-4" />
          All activity
        </Link>
      </div>

      <div className="flex items-center gap-6">
        <div
          className="flex items-center gap-2 px-3 py-1.5 bg-success/10 rounded-full"
          title={socketConnected ? "Socket connected — live incident updates" : "Socket offline — using HTTP refresh"}
        >
          <Wifi className="h-3.5 w-3.5 text-success" />
          <span className="text-xs font-medium text-success">System Online</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-full">
          <Video className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-medium text-foreground">47 Cameras Active</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-full">
          <Activity className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-mono text-foreground">
            {now.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="relative p-2 rounded-lg hover:bg-accent transition-colors"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5 text-muted-foreground" />
          <span className="absolute top-1 right-1 h-2 w-2 bg-severity-critical rounded-full" />
        </button>
        <button
          type="button"
          disabled={isClearing}
          onClick={handleClearSession}
          className="p-2 rounded-lg hover:bg-destructive/10 transition-colors disabled:opacity-50"
          aria-label="Clear session"
          title="Clear all incidents and clips from this session"
        >
          <Trash2 className="h-5 w-5 text-destructive" />
        </button>
        <button
          type="button"
          className="p-2 rounded-lg hover:bg-accent transition-colors"
          aria-label="Settings"
        >
          <Settings className="h-5 w-5 text-muted-foreground" />
        </button>
        <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center">
          <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="text-right hidden sm:block">
          <p className="text-xs font-medium text-foreground">Operator</p>
          <p className="text-[10px] text-muted-foreground">Shift A • Zone 1</p>
        </div>
      </div>
    </header>
  );
}
