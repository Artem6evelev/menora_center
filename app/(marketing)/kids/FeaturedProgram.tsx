"use client";

import { motion, type Variants, useReducedMotion } from "framer-motion";
import { ArrowRight, Calendar, Sparkle } from "lucide-react";
import { childhood } from "@/lib/kids/childhood";
import KidsWhatsApp from "./KidsWhatsApp";
import type { kidsProgramCards } from "@/lib/kids/program-cards";
import { Reveal, ease } from "./KidsMotion";

const card: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.8, ease, staggerChildren: 0.07 },
  },
};
const item: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.42, ease } },
};
const star: Variants = {
  hidden: { opacity: 0, scale: 0.74, rotate: -18 },
  visible: {
    opacity: 1,
    scale: 1,
    rotate: 0,
    transition: { type: "spring", stiffness: 210, damping: 17 },
  },
};
const glint: Variants = {
  hidden: { scale: 0.5, opacity: 0, rotate: -25 },
  visible: {
    scale: [0.5, 1.18, 1],
    opacity: [0, 1, 0.8],
    rotate: 0,
    transition: { duration: 0.55, ease },
  },
};
const shine: Variants = {
  hidden: { x: "-110%", opacity: 0 },
  visible: {
    x: "110%",
    opacity: [0, 1, 0],
    transition: { duration: 0.72, ease: "easeInOut" },
  },
};

export default function FeaturedProgram({
  program,
  onApply,
}: {
  program: (typeof kidsProgramCards)[number];
  onApply: () => void;
}) {
  const c = childhood("ru"),
    reduce = useReducedMotion();
  return (
    <Reveal variants={card} className="max-w-6xl mx-auto">
      <article
        id="childhood"
        aria-labelledby="weekly-title"
        className="relative isolate overflow-hidden bg-white dark:bg-neutral-900 border border-amber-400/60 dark:border-amber-500/40 rounded-[40px] shadow-[0_12px_48px_-16px_rgba(255,184,0,.29)] hover:shadow-[0_14px_50px_-14px_rgba(255,184,0,.38)] transition-shadow duration-500 p-6 sm:p-8 lg:p-10"
      >
        <div
          aria-hidden
          className="absolute -z-10 -top-28 -end-24 rounded-full w-96 h-96 bg-[radial-gradient(closest-side,rgba(255,184,0,.10),transparent)]"
        />
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <motion.div
            variants={star}
            whileHover={reduce ? undefined : { scale: 1.06, rotate: 6 }}
            className={
              "relative w-16 h-16 rounded-[20px] flex items-center justify-center shadow-sm shrink-0 " +
              program.bg +
              " " +
              program.color
            }
          >
            <program.icon size={32} aria-hidden />
            <motion.span
              variants={glint}
              className="absolute -top-1 -end-1 text-amber-400"
            >
              <Sparkle size={16} fill="currentColor" aria-hidden />
            </motion.span>
            <motion.span
              variants={glint}
              className="absolute bottom-1 start-1 text-orange-400"
            >
              <Sparkle size={10} fill="currentColor" aria-hidden />
            </motion.span>
          </motion.div>
          <div className="flex-1">
            <motion.h3
              variants={item}
              id="weekly-title"
              className="text-3xl sm:text-4xl lg:text-[42px] tracking-tighter font-black text-neutral-900 dark:text-white leading-tight"
            >
              {c.title}
            </motion.h3>
            <motion.div
              variants={item}
              className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 font-medium text-sm sm:text-base text-neutral-600 dark:text-neutral-300"
            >
              <p>{c.subtitle}</p>
              <p className="inline-flex gap-2 items-center">
                <Calendar
                  size={18}
                  aria-hidden
                  className="shrink-0 text-amber-500"
                />
                {c.schedule}
              </p>
            </motion.div>
          </div>
        </div>
        <div className="my-7 grid md:grid-cols-2 gap-7 lg:gap-14 text-[15px] sm:text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
          <div>
            <motion.h4
              variants={item}
              className="font-bold text-neutral-900 dark:text-white mb-4"
            >
              {c.program}
            </motion.h4>
            <ul className="space-y-3">
              {c.cards.map((text, i) => (
                <motion.li
                  key={text}
                  variants={item}
                  className="flex gap-3 items-start"
                >
                  <motion.span
                    variants={i % 2 === 0 ? glint : undefined}
                    className="mt-1 text-amber-500"
                  >
                    <Sparkle
                      aria-hidden
                      size={16}
                      fill="currentColor"
                      strokeWidth={1.5}
                    />
                  </motion.span>
                  {text}
                </motion.li>
              ))}
            </ul>
          </div>
          <div className="space-y-5">
            <motion.div variants={item} className="space-y-3">
              <p>{c.inclusive}</p>
              <p>{c.about}</p>
            </motion.div>
            <motion.p
              variants={item}
              className="border-s-2 border-amber-400 ps-4 font-semibold text-neutral-800 dark:text-neutral-100"
            >
              {c.price}
            </motion.p>
          </div>
        </div>
        <motion.div
          variants={item}
          className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-4 sm:gap-6 pt-6 border-t border-neutral-100 dark:border-neutral-800"
        >
          <motion.button
            tabIndex={0}
            type="button"
            whileHover={reduce ? undefined : { scale: 1.03 }}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            onClick={onApply}
            aria-haspopup="dialog"
            className="relative group overflow-hidden w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFB800] px-4 sm:px-8 py-4 text-xs font-black uppercase tracking-widest text-black hover:bg-amber-400 shadow-xl shadow-[#FFB800]/20 hover:shadow-[#FFB800]/35 transition-[box-shadow,background-color] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
          >
            <motion.span
              variants={shine}
              aria-hidden
              className="motion-reduce:hidden opacity-0 absolute inset-0 pointer-events-none bg-[linear-gradient(110deg,transparent_35%,rgba(255,255,255,0.38)_50%,transparent_65%)]"
            />
            {c.cta}
            <ArrowRight
              aria-hidden
              size={17}
              className="shrink-0 motion-safe:group-hover:translate-x-1 transition-transform"
            />
          </motion.button>
          <span className="text-sm text-center font-medium text-neutral-500 dark:text-neutral-400">
            {c.limited}
          </span>
          <KidsWhatsApp className="sm:ms-auto font-semibold" />
        </motion.div>
      </article>
    </Reveal>
  );
}
