"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  motion,
  useAnimationControls,
  useReducedMotion,
  type Variants,
} from "framer-motion";

export const ease = [0.22, 1, 0.36, 1] as const;
export const rise: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease } },
};

// Render readable HTML first. Arm only content below the fold, once the observer is available.
export function Reveal({
  children,
  className,
  variants = rise,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  variants?: Variants;
  delay?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const controls = useAnimationControls();
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = el.current;
    if (
      !node ||
      reduce ||
      !("IntersectionObserver" in window) ||
      node.getBoundingClientRect().top < window.innerHeight
    ) {
      controls.set("visible");
      return;
    }
    const show = () => controls.set("visible");
    let fallback: number | undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      // A failed animation must never leave form controls invisible.
      fallback = window.setTimeout(show, 1800);
      void controls
        .start("visible")
        .then(() => window.clearTimeout(fallback), show);
    });
    observer.observe(node);
    controls.set("hidden");
    const focus = () => {
      observer.disconnect();
      show();
    };
    node.addEventListener("focusin", focus, { once: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
      node.removeEventListener("focusin", focus);
    };
  }, [controls, reduce]);
  return (
    <motion.div
      ref={el}
      initial={false}
      animate={controls}
      variants={
        delay
          ? {
              ...variants,
              visible: {
                ...rise.visible,
                transition: { duration: 0.48, ease, delay },
              },
            }
          : variants
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
