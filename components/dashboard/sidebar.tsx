// Полный components/dashboard/sidebar.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ProgramSignOut from "@/components/community/program-sign-out";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  Trello,
  Calendar,
  LogOut,
  Baby,
  Ticket,
  ClipboardList,
  MessageSquare,
  UsersRound,
  UserRound,
  Menu,
  X,
  Smartphone,
  Newspaper,
  ShieldCheck,
  Youtube,
  PenTool,
  CheckSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getPendingCount } from "@/actions/moderation.actions";

export default function Sidebar({ userRole }: { userRole: string }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const isAdmin = userRole === "admin" || userRole === "superadmin";

  useEffect(() => setIsOpen(false), [pathname]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isAdmin) {
      setPendingCount(0);
      return;
    }
    let active = true;
    let busy = false;
    async function fetchCount() {
      if (!active || busy || document.hidden) return;
      busy = true;
      try {
        const count = await getPendingCount();
        if (active) setPendingCount(count);
      } catch {
        // An account switch can invalidate a request already in flight.
        if (active) setPendingCount(0);
      } finally {
        busy = false;
      }
    }
    void fetchCount();
    const interval = setInterval(fetchCount, 30000);
    document.addEventListener("visibilitychange", fetchCount);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", fetchCount);
    };
  }, [isAdmin]);

  // 🔥 МЕНЮ РЕЗИДЕНТА
  const clientRoutes = [
    { label: "Мой Профиль", icon: LayoutDashboard, href: "/dashboard" },
    { label: "События", icon: Calendar, href: "/dashboard/events" },
    { label: "Мои билеты", icon: Ticket, href: "/dashboard/my-events" },
    { label: "Menorah Kids", icon: Baby, href: "/dashboard/kids" }, // КЛИЕНТ
    { label: "Сообщения", icon: MessageSquare, href: "/dashboard/chat" },
  ];

  const authorRoutes = [
    {
      label: "Кабинет Спикера",
      icon: PenTool,
      href: "/dashboard/author-profile",
      roles: ["author", "superadmin"],
    },
  ].filter((route) => route.roles.includes(userRole));

  // 🔥 МЕНЮ АДМИНА
  const adminRoutes = [
    {
      label: "Telegram Бот",
      icon: Smartphone,
      href: "/dashboard/telegram",
      roles: ["superadmin", "admin"],
    },
    {
      label: "Видеоуроки",
      icon: Youtube,
      href: "/dashboard/videos",
      roles: ["superadmin"],
    },
    {
      label: "Модерация",
      icon: CheckSquare,
      href: "/dashboard/moderation",
      roles: ["superadmin", "admin"],
      badge: pendingCount > 0 ? pendingCount : null,
    },
    {
      label: "Все статьи",
      icon: Newspaper,
      href: "/dashboard/news",
      roles: ["superadmin", "admin"],
    },
    {
      label: "Все лекторы",
      icon: UserRound,
      href: "/dashboard/authors",
      roles: ["superadmin"],
    },
    {
      label: "База людей",
      icon: UsersRound,
      href: "/dashboard/users",
      roles: ["superadmin", "admin"],
    },
    {
      label: "Канбан-доска",
      icon: Trello,
      href: "/dashboard/kanban",
      roles: ["superadmin", "admin"],
    },
    {
      label: "Заявки",
      icon: ClipboardList,
      href: "/dashboard/applications",
      roles: ["superadmin", "admin"],
    },
    {
      label: "Kids (Заявки)",
      icon: Baby,
      href: "/dashboard/kids-applications",
      roles: ["superadmin", "admin"],
    }, // АДМИН
    {
      label: "Команда",
      icon: Users,
      href: "/dashboard/team",
      roles: ["superadmin"],
    },
  ].filter((route) => route.roles.includes(userRole));

  const NavLink = ({ route }: { route: any }) => {
    const isActive =
      pathname === route.href || (route.href !== "/dashboard" && pathname.startsWith(`${route.href}/`));
    const Icon = route.icon;
    return (
      <Link
        href={route.href}
          aria-current={isActive ? "page" : undefined}
        className={cn(
          "group flex items-center justify-between gap-x-3 text-sm font-bold px-4 py-3 rounded-2xl transition-all duration-300 relative",
          isActive
            ? "bg-[#FFB800]/10 text-neutral-900 dark:text-white"
            : "text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 hover:text-neutral-900 dark:hover:text-white",
        )}
      >
        <div className="flex items-center gap-x-3">
          {isActive && (
            <motion.div
              layoutId="sidebar-active"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-[#FFB800] rounded-r-full"
            />
          )}
          <div
            className={cn(
              "transition-colors",
              isActive
                ? "text-[#FFB800]"
                : "text-neutral-400 group-hover:text-[#FFB800]",
            )}
          >
            <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
          </div>
          <span>{route.label}</span>
        </div>
        {route.badge && (
          <span className="bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm animate-pulse">
            {route.badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <>
      <button
        aria-label="Открыть меню"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className="lg:hidden text-neutral-900 dark:text-neutral-100 fixed top-4 left-4 z-[60] p-2.5 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-xl border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-lg"
      >
        <Menu size={24} />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="lg:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-[65]"
          />
        )}
      </AnimatePresence>
      <div
        className={cn(
          "fixed lg:sticky lg:shrink-0 top-0 left-0 z-[70] h-[100dvh] w-[280px] bg-white dark:bg-neutral-950 border-r border-neutral-100 dark:border-neutral-800 flex flex-col transition-transform duration-500",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* ... (шапка сайдбара без изменений) ... */}
        <div className="p-6 pb-2 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 bg-[#FFB800] rounded-xl flex items-center justify-center text-black font-black text-xl shadow-lg shadow-[#FFB800]/20 group-hover:scale-105 transition-transform">
              M
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black text-neutral-900 dark:text-white tracking-tighter leading-none">
                Menorah
              </span>
              <span className="text-[9px] font-black text-[#FFB800] uppercase tracking-widest mt-1">
                Workspace
              </span>
            </div>
          </Link>
          <button
            aria-label="Закрыть меню"
            onClick={() => setIsOpen(false)}
            className="lg:hidden p-2 text-neutral-400 bg-neutral-100 dark:bg-neutral-900 rounded-full"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-6 pb-6 pt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800">
            <ShieldCheck
              size={14}
              className={
                userRole === "superadmin"
                  ? "text-purple-500"
                  : userRole === "admin"
                    ? "text-blue-500"
                    : userRole === "author"
                      ? "text-amber-500"
                      : "text-[#FFB800]"
              }
            />
            <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
              {userRole}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-3 space-y-6 pb-8">
          <div>
            <div className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-2 px-3">
              Меню резидента
            </div>
            <div className="flex flex-col gap-1">
              {clientRoutes.map((route) => (
                <NavLink key={route.href} route={route} />
              ))}
            </div>
          </div>
          {authorRoutes.length > 0 && (
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-500 dark:text-amber-400 mb-2 px-3 flex items-center gap-2">
                Контент-мейкер
              </div>
              <div className="flex flex-col gap-1">
                {authorRoutes.map((route) => (
                  <NavLink key={route.href} route={route} />
                ))}
              </div>
            </div>
          )}
          {isAdmin && adminRoutes.length > 0 && (
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-blue-500 dark:text-blue-400 mb-2 px-3 flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                Управление общиной
              </div>
              <div className="flex flex-col gap-1">
                {adminRoutes.map((route) => (
                  <NavLink key={route.href} route={route} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="p-4 mt-auto border-t border-neutral-100 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <ProgramSignOut redirectUrl="/sign-in">
            <button className="flex w-full items-center justify-center gap-3 px-4 py-3.5 rounded-2xl font-bold text-sm text-neutral-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-300">
              <LogOut size={18} />
              <span>Выйти из системы</span>
            </button>
          </ProgramSignOut>
        </div>
      </div>
    </>
  );
}
