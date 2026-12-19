"use client";

import { useState, useEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
  useScroll,
  useMotionValueEvent,
} from "framer-motion";
import { Link } from "next-view-transitions";
import { cn } from "@/lib/utils";
import { Logo } from "../Logo";
import { ModeToggle } from "../mode-toggle";
import {
  Menu,
  CirclePlay,
  X,
  Newspaper,
  Users,
  CalendarDays,
  BookHeart,
  ScrollText,
  Baby, // 🔥 Импортируем иконку
} from "lucide-react";
import { UserButton, useAuth } from "@clerk/nextjs";

const IconMap: any = {
  play: CirclePlay,
  newspaper: Newspaper,
  users: Users,
  calendardays: CalendarDays,
  bookheart: BookHeart,
  scrolltext: ScrollText,
  baby: Baby,
};

export const MobileNavbar = ({ navItems }: { navItems: any[] }) => {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const { scrollY } = useScroll();
  const [showBackground, setShowBackground] = useState(false);
  const { isSignedIn } = useAuth();

  useMotionValueEvent(scrollY, "change", (v) => setShowBackground(v > 80));

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus({ preventScroll: true });
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", onResize);
    return () => {
      desktop.removeEventListener("change", onResize);
      document.body.style.overflow = previous;
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className={cn(
        "flex justify-between items-center w-full rounded-full px-4 py-2.5 transition-all bg-white dark:bg-neutral-900",
        showBackground && "shadow-md",
      )}
    >
      <Logo />
      <button
        type="button"
        ref={toggle}
        aria-label="Открыть меню"
        aria-expanded={open}
        aria-controls={open ? "mobile-navigation" : undefined}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="p-2 text-gray-900 dark:text-white transition-transform active:scale-95"
      >
        <Menu className="h-7 w-7" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Меню"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeMenu();
              if (event.key !== "Tab") return;
              const links = event.currentTarget.querySelectorAll<HTMLElement>(
                'a[href],button:not(:disabled)',
              );
              const first = links[0], last = links[links.length - 1];
              if (event.target === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first)?.focus();
              }
            }}
            initial={{ opacity: 0, y: -20, scale: 0.98 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
            }}
            exit={{
              opacity: 0,
              y: -20,
              scale: 0.98,
              transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
            }}
            className="fixed inset-0 bg-white dark:bg-neutral-950 z-[100] flex flex-col h-[100dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between px-6 py-5 shrink-0">
              <Logo />
              <div className="flex items-center gap-4">
                <ModeToggle />
                <button
                  type="button"
                  ref={close}
                  aria-label="Закрыть меню"
                  onClick={closeMenu}
                  className="p-2 bg-gray-100 dark:bg-neutral-800 rounded-full transition-transform active:scale-90"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-8 px-8 py-8 flex-1 text-left">
              {navItems.map((item: any, idx: number) => {
                // 🔥 ВЫВОД ВЫДЕЛЕННОГО ЭЛЕМЕНТА 🔥
                if (item.highlight) {
                  const Icon = IconMap[item.icon] || Baby;
                  return (
                    <div key={idx} className="w-full text-left">
                      <Link
                        href={item.link}
                        className="flex items-center gap-3 p-4 bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-2xl shadow-lg shadow-orange-500/20 active:scale-95 transition-transform"
                      >
                        <Icon size={24} />
                        <span className="text-xl font-bold">{item.title}</span>
                      </Link>
                    </div>
                  );
                }

                // ОБЫЧНЫЙ ВЫВОД
                return (
                  <div key={idx} className="w-full text-left">
                    {item.children ? (
                      <div className="flex flex-col space-y-4 text-left">
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-widest pl-2">
                          {item.title}
                        </span>
                        <div className="flex flex-col space-y-2">
                          {item.children.map((child: any, cIdx: number) => {
                            const Icon = IconMap[child.icon] || Newspaper;
                            return (
                              <Link
                                key={cIdx}
                                href={child.link}
                                className="flex items-center gap-4 p-3 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 hover:bg-gray-50 dark:hover:bg-neutral-900 transition-colors"
                              >
                                <div className="bg-[#FFB800]/10 p-2.5 shrink-0 rounded-xl text-[#FFB800]">
                                  <Icon size={24} />
                                </div>
                                <span className="text-xl font-bold text-gray-800 dark:text-gray-200">
                                  {child.title}
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <Link
                        href={item.link}
                        className="text-2xl font-bold text-gray-800 dark:text-gray-200 pl-2 block transition-colors hover:text-[#FFB800]"
                      >
                        {item.title}
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Кнопки входа внизу */}
            <div className="p-8 flex flex-col gap-4 mt-auto shrink-0 border-t border-gray-100 dark:border-neutral-800/50">
              {!isSignedIn ? (
                <>
                <Link href="/sign-in" className="w-full text-center font-bold text-lg py-2 text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white">
                  Войти
                </Link>
                <Link href="/register" style={{ textAlign: "center" }} className="w-full bg-[#FFB800] py-5 rounded-2xl font-bold text-lg text-black hover:bg-orange-500 transition-colors">
                  Регистрация
                </Link>
                </>
              ) : (
                <div className="flex justify-between items-center bg-gray-50 dark:bg-neutral-900 p-4 rounded-3xl border border-gray-100 dark:border-neutral-800">
                  <UserButton />
                  <Link
                    href="/dashboard"
                    className="bg-[#FFB800] px-6 py-2.5 rounded-xl font-bold text-sm text-black hover:bg-orange-500 transition-colors"
                  >
                    Кабинет
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
