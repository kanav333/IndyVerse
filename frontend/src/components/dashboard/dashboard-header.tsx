"use client"

import {
  Shield,
  Bell,
  Settings,
  User,
  Radio,
  Wifi,
  Clock,
  LayoutList,
  Home,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { Button } from "@/components/ui/button"

export function DashboardHeader() {
  const location = useLocation()
  const [currentTime, setCurrentTime] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <header className="h-16 bg-card border-b border-border px-6 flex items-center justify-between gap-4">
      {/* Left: Logo & Title */}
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

        <Button
          variant={location.pathname === "/activity" ? "default" : "outline"}
          size="sm"
          className="gap-2 shrink-0"
          asChild
        >
          <Link to="/activity">
            <LayoutList className="h-4 w-4" />
            All activity
          </Link>
        </Button>

        {location.pathname === "/activity" && (
          <Button variant="outline" size="icon" className="shrink-0" asChild>
            <Link to="/" aria-label="Back to dashboard" title="Dashboard">
              <Home className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>

      {/* Center: Status Indicators */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-success/10 rounded-full">
          <Wifi className="h-3.5 w-3.5 text-success" />
          <span className="text-xs font-medium text-success">System Online</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-full">
          <Radio className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-medium text-foreground">47 Cameras Active</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-full">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-mono text-foreground">
            {currentTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-3">
        <button className="relative p-2 rounded-lg hover:bg-accent transition-colors">
          <Bell className="h-5 w-5 text-muted-foreground" />
          <span className="absolute top-1 right-1 h-2 w-2 bg-severity-critical rounded-full" />
        </button>
        <button className="p-2 rounded-lg hover:bg-accent transition-colors">
          <Settings className="h-5 w-5 text-muted-foreground" />
        </button>
        <div className="ml-2 pl-4 border-l border-border">
          <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-accent transition-colors">
            <div className="h-8 w-8 bg-primary/20 rounded-full flex items-center justify-center">
              <User className="h-4 w-4 text-primary" />
            </div>
            <div className="text-left">
              <p className="text-sm font-medium text-foreground">Operator</p>
              <p className="text-[10px] text-muted-foreground">Shift A • Zone 1</p>
            </div>
          </button>
        </div>
      </div>
    </header>
  )
}
