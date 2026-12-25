import {
  Activity,
  Bell,
  Bot,
  CircleDollarSign,
  Gift,
  GitBranch,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MessageSquareCode,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  User,
  Users,
  Zap,
} from "lucide-react";

export const USER_NAV = [
  { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
  { label: "Connect WhatsApp", to: "/connect", icon: QrCode },
  { label: "My Sessions", to: "/sessions", icon: Smartphone },
  { label: "Commands", to: "/commands", icon: MessageSquareCode },
  { label: "Menu Editor", to: "/menu", icon: ListChecks },
  { label: "Bot Settings", to: "/settings", icon: Settings },
  { label: "Automation", to: "/automation", icon: Zap },
  { label: "Coin Wallet", to: "/wallet", icon: CircleDollarSign },
  { label: "Rewards", to: "/rewards", icon: Gift },
  { label: "Referrals", to: "/referrals", icon: Users },
  { label: "Notifications", to: "/notifications", icon: Bell },
  { label: "Activity Logs", to: "/activity", icon: Activity },
  { label: "Profile", to: "/profile", icon: User },
  { label: "Help Center", to: "/help", icon: LifeBuoy },
];

export const ADMIN_NAV = [
  { label: "Admin Overview", to: "/admin", icon: LayoutDashboard },
  { label: "User Management", to: "/admin/users", icon: User },
  { label: "WhatsApp Sessions", to: "/admin/sessions", icon: Smartphone },
  { label: "Coin Management", to: "/admin/coins", icon: CircleDollarSign },
  { label: "Rewards", to: "/admin/rewards", icon: Gift },
  { label: "Referral Management", to: "/admin/referrals", icon: Users },
  { label: "Command Center", to: "/admin/commands", icon: MessageSquareCode },
  { label: "Menu Management", to: "/admin/menu", icon: ListChecks },
  { label: "Plugin Management", to: "/admin/plugins", icon: Bot },
  { label: "Activity Logs", to: "/admin/logs", icon: Activity },
  { label: "System Logs", to: "/admin/system", icon: ShieldCheck },
  { label: "API Health", to: "/admin/health", icon: Activity },
  { label: "Backend Monitoring", to: "/admin/monitoring", icon: Bot },
  { label: "Application Settings", to: "/admin/settings", icon: Settings },
  { label: "GitHub Integration", to: "/admin/github", icon: ShieldCheck },
  { label: "GitHub Updates", to: "/admin/updates", icon: GitBranch },
];

// Bottom tab bar shown on phones and small tablets.
export const MOBILE_TABS = [
  { label: "Home", to: "/dashboard", icon: LayoutDashboard },
  { label: "Connect", to: "/connect", icon: QrCode },
  { label: "Sessions", to: "/sessions", icon: Smartphone },
  { label: "Wallet", to: "/wallet", icon: CircleDollarSign },
  { label: "Invite", to: "/referrals", icon: Users },
];