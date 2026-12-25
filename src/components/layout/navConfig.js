import {
  Activity,
  Bell,
  Gift,
  LayoutDashboard,
  LayoutList,
  LifeBuoy,
  Puzzle,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  Terminal,
  User,
  Wallet,
  Wand2,
} from "lucide-react";

export const NAV_SECTIONS = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
      { label: "Connect WhatsApp", to: "/connect", icon: QrCode },
      { label: "My Sessions", to: "/sessions", icon: Smartphone },
    ],
  },
  {
    label: "Automation",
    items: [
      { label: "Commands", to: "/commands", icon: Terminal },
      { label: "Command Builder", to: "/command-builder", icon: Wand2 },
      { label: "Plugins", to: "/plugins", icon: Puzzle },
      { label: "Menu Editor", to: "/menu-editor", icon: LayoutList },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Coin Wallet", to: "/wallet", icon: Wallet },
      { label: "Rewards", to: "/rewards", icon: Gift },
      { label: "Bot Settings", to: "/settings", icon: Settings },
    ],
  },
  {
    label: "Activity",
    items: [
      { label: "Notifications", to: "/notifications", icon: Bell },
      { label: "Activity Logs", to: "/activity", icon: Activity },
      { label: "Help Center", to: "/help", icon: LifeBuoy },
      { label: "My Profile", to: "/profile", icon: User },
    ],
  },
];

export const ADMIN_SECTION = {
  label: "Administration",
  items: [{ label: "Admin Console", to: "/admin", icon: ShieldCheck }],
};

export const MOBILE_TABS = [
  { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
  { label: "Connect", to: "/connect", icon: QrCode },
  { label: "Commands", to: "/commands", icon: Terminal },
  { label: "Wallet", to: "/wallet", icon: Wallet },
];

export function isActivePath(pathname, to) {
  if (to === "/dashboard") return pathname === "/dashboard";
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function navLabelFor(pathname) {
  const all = [...NAV_SECTIONS.flatMap((s) => s.items), ...ADMIN_SECTION.items];
  const match = all
    .filter((item) => isActivePath(pathname, item.to))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return match?.label ?? "Overview";
}