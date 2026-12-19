"use client";

import NextImage from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  AnimatePresence,
  useScroll,
  useMotionValueEvent,
} from "framer-motion";
import { Link } from "next-view-transitions";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import { Logo } from "../Logo";
import { NavBarItem } from "./navbar-item";
import { ModeToggle } from "../mode-toggle";
import { UserButton, useAuth } from "@clerk/nextjs";
import {
  ChevronDown,
  CirclePlay,
  Newspaper,
  Users,
  CalendarDays,
  BookHeart,
  ScrollText,
  Baby,
  Star, // 🔥 Импортируем иконку для Kids
} from "lucide-react";

// Словарь иконок (Клиентская часть знает, как их рисовать)
const IconMap: Record<string, any> = {
  play: CirclePlay,
  newspaper: Newspaper,
  users: Users,
  calendardays: CalendarDays,
  bookheart: BookHeart,
  scrolltext: ScrollText,
  baby: Baby, // Добавили в маппинг
};

const NavItemWithDropdown = ({ item }: { item: any }) => {
  const [openedBy, setOpenedBy] = useState<"hover" | "toggle" | null>(null);
  const isOpen = openedBy !== null;
  const trigger = useRef<HTMLButtonElement>(null);

  // Hover does not transfer focus to the button. Escape must still dismiss it.
  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenedBy(null);
      if (trigger.current?.parentElement?.contains(document.activeElement)) {
        trigger.current.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [isOpen]);

  // 🔥 ЛОГИКА ДЛЯ ВЫДЕЛЕННОЙ КНОПКИ (Например, Menorah Kids) 🔥
  if (item.highlight) {
    const Icon = IconMap[item.icon] || Star;
    return (
      <Link href={item.link}>
        <motion.div
          tabIndex={-1}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-400 to-orange-500 text-white font-bold text-sm rounded-full shadow-md shadow-orange-500/20"
        >
          <Icon size={16} strokeWidth={2.5} />
          <span>{item.title}</span>
        </motion.div>
      </Link>
    );
  }

  if (!item.children)
    return <NavBarItem href={item.link}>{item.title}</NavBarItem>;

  const label = (
    <>
      {item.title}
      <ChevronDown
        aria-hidden="true"
        className={cn("w-4 h-4 transition-transform opacity-50", isOpen && "rotate-180")}
      />
    </>
  );

  return (
    <div
      className="relative"
      onPointerEnter={item.disclosure ? undefined : (event) => {
        if (event.pointerType === "mouse") setOpenedBy((value) => value ?? "hover");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setOpenedBy(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenedBy(null);
      }}
    >
      {item.disclosure ? (
        <button
          type="button"
          ref={trigger}
          onPointerEnter={(event) => {
            // A fading panel under the cursor must not reopen on navigation.
            if (event.pointerType === "mouse") setOpenedBy((value) => value ?? "hover");
          }}
          aria-expanded={isOpen}
          aria-controls={isOpen ? "lesson-navigation" : undefined}
          onClick={(event) => {
            event.currentTarget.focus();
            setOpenedBy((value) => value === "toggle" ? null : "toggle");
          }}
          className="flex items-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 text-[15px] font-semibold leading-none px-2 xl:px-5 py-2.5 rounded-full transition-all text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800"
        >
          {label}
        </button>
      ) : (
        <NavBarItem href={item.link} className="gap-1.5 px-2 xl:px-5">
          {label}
        </NavBarItem>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id={item.disclosure ? "lesson-navigation" : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ x: "-50%" }}
            className={cn(
              "absolute top-full left-1/2 pt-5 z-50 whitespace-normal",
              item.disclosure ? "w-[340px]" : "w-[700px]",
            )}
          >
            {/* Keep the hover bridge directly below the trigger while the panel moves. */}
            <motion.div
              initial={{ y: 15, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 10, scale: 0.98 }}
              className="bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-neutral-800 p-6 flex gap-6 text-left"
            >
              <div className="flex-1 flex flex-col gap-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-3 mb-2">
                  Навигация
                </span>
                {item.children.map((child: any, idx: number) => {
                  const Icon = IconMap[child.icon] || Newspaper;
                  return (
                    <Link
                      key={idx}
                      href={child.link}
                      aria-label={item.disclosure ? child.title : undefined}
                      onClick={() => setOpenedBy(null)}
                      className="flex items-center gap-4 p-3 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 hover:bg-gray-50 dark:hover:bg-neutral-800/50 transition-all group"
                    >
                      <div className="text-[#FFB800] bg-[#FFB800]/10 p-2 rounded-xl group-hover:scale-110 transition-transform">
                        <Icon size={20} strokeWidth={1.5} />
                      </div>
                      <div>
                        <div className="font-bold text-sm text-gray-900 dark:text-gray-100 group-hover:text-[#FFB800] transition-colors">
                          {child.title}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-0.5 leading-tight line-clamp-1">
                          {child.description}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {item.featured && (
                <Link
                  href={item.featured.link}
                  className="w-[260px] shrink-0 bg-gray-50 dark:bg-neutral-800/30 rounded-2xl overflow-hidden border border-gray-100/50 dark:border-neutral-700/30 flex flex-col group"
                >
                  <div className="h-36 overflow-hidden relative bg-neutral-200">
                    <NextImage sizes="320px" width={960} height={540}
                      src={item.featured.image}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-center bg-white dark:bg-neutral-800/50">
                    <div className="text-[10px] font-bold text-[#FFB800] uppercase mb-1">
                      {item.featured.tag}
                    </div>
                    <div className="font-bold text-sm leading-snug text-gray-900 dark:text-gray-100 line-clamp-2">
                      {item.featured.title}
                    </div>
                  </div>
                </Link>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const DesktopNavbar = ({ navItems }: { navItems: any[] }) => {
  const { scrollY } = useScroll();
  const pathname = usePathname();
  const [showBackground, setShowBackground] = useState(false);
  const { isSignedIn } = useAuth();

  useMotionValueEvent(scrollY, "change", (v) => setShowBackground(v > 80));

  return (
    <div
      className={cn(
        "w-full flex justify-between px-5 py-3 rounded-full transition-all duration-300",
        showBackground &&
          "bg-white/95 dark:bg-neutral-900/95 backdrop-blur-lg shadow-lg border border-neutral-200 dark:border-neutral-800",
      )}
    >
      <div className="flex gap-3 xl:gap-8 items-center z-10">
        <Logo />
        <div className="flex items-center whitespace-nowrap gap-0 xl:gap-1 [&>a]:px-2 xl:[&>a]:px-5">
          {navItems.map((item) => (
            <NavItemWithDropdown key={item.disclosure ? item.title + pathname : item.title} item={item} />
          ))}
        </div>
      </div>
      <div className="flex space-x-1 xl:space-x-3 items-center z-10">
        <ModeToggle />
        {!isSignedIn ? (
          <>
            <Link href="/sign-in" className="font-bold text-[15px] px-2 xl:px-4 py-2 text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors">
                Войти
              </Link>
            <Link href="/register" className="bg-[#FFB800] text-gray-900 font-bold rounded-full px-5 xl:px-7 py-2.5 text-[15px] hover:scale-105 active:scale-95 transition-all">
                Регистрация
              </Link>
          </>
        ) : (
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="font-bold text-[15px] px-5 py-2.5 bg-[#FFB800] text-gray-900 rounded-full hover:scale-105 active:scale-95 transition-all"
            >
              Кабинет
            </Link>
            <UserButton
              appearance={{ elements: { userButtonAvatarBox: "w-10 h-10" } }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
