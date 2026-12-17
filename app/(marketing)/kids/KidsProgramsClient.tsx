"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import {
  motion,
  AnimatePresence,
  MotionConfig,
  useReducedMotion,
  useInView,
} from "framer-motion";
import {
  ArrowRight,
  Users,
  Sun,
  Baby,
  ChevronRight,
  ChevronLeft,
  Music,
  ShieldCheck,
  Heart,
  Smile,
  ChevronDown,
  MessageCircleQuestion,
  Gift,
  Pause,
  Play,
} from "lucide-react";
import { kidsProgramCards as programs } from "@/lib/kids/program-cards";
import { childhoodTitle } from "@/lib/kids/childhood";
import KidsWhatsApp from "./KidsWhatsApp";
import FeaturedProgram from "./FeaturedProgram";
import KidsProgramDialog, { type ProgramCard } from "./KidsProgramDialog";
import { Reveal, rise as fadeUpVariant } from "./KidsMotion";
import styles from "./kids.module.css";

const primary = programs.find((p) => p.title === childhoodTitle)!;
const others = programs.filter((p) => p.title !== childhoodTitle);

export default function KidsProgramsClient() {
  const reduce = useReducedMotion();
  const [selectedProgram, setSelectedProgram] = useState<ProgramCard | null>(
    null,
  );
  const [currentSlide, setCurrentSlide] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [paused, setPaused] = useState(false);
  const carousel = useRef<HTMLDivElement>(null);
  const inView = useInView(carousel);
  const heroSlides = [
    {
      title: "Счастливые дети",
      image: "/kids/kids1.webp",
      alt: "Счастливые дети на занятиях в Menorah Kids",
    },
    {
      title: "Творческие занятия",
      image: "/kids/kids2.webp",
      alt: "Творческие детские занятия и мастер-классы",
    },
    {
      title: "Комфортная среда",
      image: "/kids/kids3.webp",
      alt: "Комфортная и безопасная среда для развития детей",
    },
  ];
  useEffect(() => {
    if (reduce || paused || !inView || selectedProgram) return;
    const timer = setInterval(() => {
      if (!document.hidden) setCurrentSlide((i) => (i + 1) % heroSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [reduce, paused, inView, selectedProgram, heroSlides.length]);

  const faqs = [
    {
      q: "Как записаться на пробное занятие?",
      a: "Выберите «Записаться / оставить заявку» в карточке «Еврейское детство». Для других направлений пока доступна только предварительная заявка.",
    },
    {
      q: "Могу ли я присутствовать на занятиях вместе с ребенком?",
      a: "Да.",
    },
    {
      q: "Кто работает с нейроотличными детьми?",
      a: "С детьми с нейроотличиями занимается квалифицированная команда специалистов, которая имеет большой опыт работы с разными видами развития.",
    },
    {
      q: "Предоставляется ли питание?",
      a: "Детям предоставляется легкий перекус в течение пребывания в центре.",
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <main
        lang="ru"
        dir="ltr"
        className={
          styles.page +
          " min-h-screen bg-white dark:bg-neutral-950 pt-32 pb-24 relative overflow-hidden font-sans selection:bg-[#FFB800] selection:text-black"
        }
      >
        {/* Фоновые элементы */}
        <motion.div
          className="pointer-events-none opacity-50 absolute top-40 left-5 md:left-20 text-amber-300/30 dark:text-amber-500/10 -z-10 blur-[2px]"
          aria-hidden="true"
        >
          <Sun size={140} />
        </motion.div>
        <motion.div
          className="absolute top-[40%] right-5 md:right-20 text-blue-300/30 dark:text-blue-500/10 -z-10 blur-[2px]"
          aria-hidden="true"
        >
          <Music size={120} />
        </motion.div>

        {/* Фоновая сетка */}
        <div
          className="absolute opacity-50 inset-0 h-full w-full bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_50%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none -z-20"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 space-y-32">
          {/* 1. HERO СЕКЦИЯ */}
          <section className="flex flex-col lg:flex-row items-center gap-12 pt-10">
            <motion.div initial={false} className="flex-1 min-w-0 space-y-8">
              <motion.div
                variants={fadeUpVariant}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-100 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-black uppercase tracking-widest shadow-sm"
              >
                <Baby size={16} aria-hidden="true" />
                <span>Menorah Kids</span>
              </motion.div>

              <motion.h1
                variants={fadeUpVariant}
                className="text-[clamp(2.375rem,12.31vw,3rem)] md:text-6xl lg:text-7xl font-black text-neutral-900 dark:text-white tracking-tighter leading-[1.1]"
              >
                Детство, полное <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 animate-gradient-x">
                  радости и открытий
                </span>
              </motion.h1>

              <motion.p
                variants={fadeUpVariant}
                className="text-lg md:text-xl text-neutral-500 font-medium max-w-2xl leading-relaxed"
              >
                Наш центр открыт для всех детей общины. Здесь их ждет теплая,
                комфортная обстановка и созданное пространство, где дети играют,
                учатся и находят настоящих друзей.
              </motion.p>

              <motion.div
                variants={fadeUpVariant}
                className="flex flex-wrap items-center gap-4 pt-4"
              >
                <button
                  onClick={() =>
                    document.getElementById("programs")?.scrollIntoView({
                      behavior: reduce ? "instant" : "smooth",
                    })
                  }
                  className="px-8 py-4 bg-[#FFB800] text-black font-black uppercase tracking-widest text-xs rounded-2xl hover:bg-amber-400 hover:scale-105 active:scale-95 transition-all duration-300 shadow-xl shadow-[#FFB800]/20 flex items-center gap-2 group"
                >
                  Наши программы{" "}
                  <ArrowRight
                    size={16}
                    className="group-hover:translate-x-1 transition-transform"
                    aria-hidden="true"
                  />
                </button>
              </motion.div>
            </motion.div>

            {/* ИГРИВАЯ КАРУСЕЛЬ С ФОТОГРАФИЯМИ */}
            <motion.div
              ref={carousel}
              initial={false}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 0.8, type: "spring", bounce: 0.4 }}
              className="flex-1 w-full min-w-0 relative"
            >
              <div className="aspect-[4/3] rounded-[48px] overflow-hidden relative shadow-2xl border-4 border-white dark:border-neutral-800 group bg-neutral-100 dark:bg-neutral-900">
                <AnimatePresence initial={false}>
                  <motion.div
                    key={currentSlide}
                    initial={{ opacity: 0, scale: reduce ? 1 : 1.035 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: reduce ? 0 : 0.55,
                      ease: "easeOut",
                    }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <Image
                      src={heroSlides[currentSlide].image}
                      alt={heroSlides[currentSlide].alt}
                      fill
                      className="object-cover"
                      sizes="(min-width:1280px) 592px, (min-width:1024px) 48vw, 100vw"
                      priority={currentSlide === 0}
                      loading="eager"
                    />
                    <div className="absolute inset-0 bg-black/40" />

                    <motion.span
                      initial={false}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.2 }}
                      className="text-white font-black uppercase tracking-widest text-base sm:text-xl md:text-2xl text-center px-9 sm:px-16 relative z-10 drop-shadow-lg"
                    >
                      {heroSlides[currentSlide].title}
                    </motion.span>
                  </motion.div>
                </AnimatePresence>

                <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 flex justify-between opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
                  <button
                    aria-label="Предыдущий слайд"
                    onClick={() =>
                      setCurrentSlide((prev) =>
                        prev === 0 ? heroSlides.length - 1 : prev - 1,
                      )
                    }
                    className="w-12 h-12 bg-white/50 backdrop-blur-md rounded-full flex items-center justify-center text-black hover:bg-white hover:scale-110 active:scale-95 transition-all"
                  >
                    <ChevronLeft size={24} aria-hidden="true" />
                  </button>
                  <button
                    aria-label="Следующий слайд"
                    onClick={() =>
                      setCurrentSlide((prev) => (prev + 1) % heroSlides.length)
                    }
                    className="w-12 h-12 bg-white/50 backdrop-blur-md rounded-full flex items-center justify-center text-black hover:bg-white hover:scale-110 active:scale-95 transition-all"
                  >
                    <ChevronRight size={24} aria-hidden="true" />
                  </button>
                </div>

                <div className="absolute bottom-3 sm:bottom-6 start-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/20 backdrop-blur-md px-5 py-3 rounded-full">
                  {heroSlides.map((_, i) => (
                    <button
                      key={i}
                      aria-label={"Перейти к слайду " + (i + 1)}
                      aria-current={i === currentSlide ? "true" : undefined}
                      onClick={() => setCurrentSlide(i)}
                      className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${
                        i === currentSlide
                          ? "bg-[#FFB800] scale-150 w-8"
                          : "bg-white/70 hover:bg-white"
                      }`}
                    />
                  ))}
                </div>
                <button
                  aria-label={
                    paused ? "Продолжить показ" : "Приостановить показ"
                  }
                  onClick={() => setPaused(!paused)}
                  className="motion-reduce:hidden absolute bottom-3 end-3 sm:bottom-6 sm:end-6 bg-black/40 rounded-full w-9 h-9 flex items-center justify-center text-white"
                >
                  {paused ? <Play size={15} /> : <Pause size={15} />}
                </button>
              </div>
            </motion.div>
          </section>

          {/* 2. НАШИ ЦЕННОСТИ */}
          <section className="max-w-6xl mx-auto">
            <Reveal className="text-center mb-16">
              <h2 className="text-3xl md:text-5xl font-black tracking-tighter mb-4 text-neutral-900 dark:text-white">
                Больше, чем просто детский центр
              </h2>
              <p className="text-neutral-500 text-lg">
                Фундамент, на котором строятся все наши программы.
              </p>
            </Reveal>

            <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: ShieldCheck,
                  title: "Абсолютная безопасность",
                  desc: "Продуманные пространства без острых углов, закрытая территория и строгий контроль доступа.",
                  color: "blue",
                },
                {
                  icon: Heart,
                  title: "Принятие и любовь",
                  desc: "Мы не сравниваем детей друг с другом. Мы помогаем каждому раскрыть свой собственный потенциал.",
                  color: "pink",
                },
                {
                  icon: Smile,
                  title: "Еврейская теплота",
                  desc: "Воспитание на основе традиционных ценностей: уважения к старшим, взаимопомощи и доброты.",
                  color: "amber",
                },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  variants={fadeUpVariant}
                  whileHover={reduce ? undefined : { y: -10 }}
                  className={`bg-neutral-50 dark:bg-neutral-900 p-8 rounded-[32px] text-center border border-neutral-200 dark:border-neutral-800 hover:border-${item.color}-400 hover:shadow-2xl hover:shadow-${item.color}-500/10 transition-all duration-300 group`}
                >
                  <div
                    className={`w-16 h-16 bg-${item.color}-100 dark:bg-${item.color}-500/10 text-${item.color}-500 mx-auto rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300`}
                  >
                    <item.icon size={32} aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-bold mb-3">{item.title}</h3>
                  <p className="text-neutral-500 text-sm">{item.desc}</p>
                </motion.div>
              ))}
            </Reveal>
          </section>

          <section id="programs" className="scroll-mt-32">
            <Reveal className="text-center mb-12 md:mb-16 max-w-3xl mx-auto">
              <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-neutral-900 dark:text-white">
                Направления развития
              </h2>
            </Reveal>
            <FeaturedProgram
              program={primary}
              onApply={() => setSelectedProgram(primary)}
            />
            <div className="text-center max-w-2xl mx-auto mt-16 mb-10">
              <h3 className="text-3xl md:text-4xl font-black tracking-tighter mb-4 text-neutral-900 dark:text-white">
                Другие направления
              </h3>
              <p className="text-neutral-500 dark:text-neutral-400 text-lg">
                Пока занятия по этим направлениям не проводятся, вы можете
                оставить предварительную заявку.
              </p>
            </div>
            <div
              id="other-programs"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto pb-6"
            >
              {others.map((program, i) => {
                return (
                  <Reveal
                    key={program.title}
                    delay={(i % 3) * 0.065}
                    className={!isExpanded && i >= 3 ? "hidden md:block" : ""}
                  >
                    <article
                      className={`w-full text-start bg-white dark:bg-neutral-900 p-8 rounded-[40px] border-2 border-transparent ${program.border} shadow-md hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 ease-out group flex flex-col h-full cursor-pointer relative overflow-hidden`}
                    >
                      <span
                        aria-hidden
                        className={`absolute -top-10 -end-10 w-40 h-40 rounded-full blur-3xl opacity-0 group-hover:opacity-40 transition-opacity duration-500 ${program.glowBg}`}
                      />
                      <span className="flex w-full justify-between items-start mb-6 relative z-10">
                        <span
                          className={`w-16 h-16 rounded-[20px] flex items-center justify-center shadow-sm group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-300 ${program.bg} ${program.color}`}
                        >
                          <program.icon size={28} aria-hidden />
                        </span>
                        <span className="px-4 py-2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-[10px] font-black uppercase tracking-widest text-neutral-500 group-hover:bg-white group-hover:shadow-sm transition-colors duration-300">
                          {program.age}
                        </span>
                      </span>
                      <h4
                        id={"program-title-" + i}
                        className="text-xl font-bold mb-3 tracking-tight relative z-10"
                      >
                        {program.title}
                      </h4>
                      <span className="text-neutral-500 dark:text-neutral-400 text-sm leading-relaxed mb-8 flex-1 relative z-10">
                        {program.desc}
                      </span>
                      <span
                        className={`text-sm font-black uppercase tracking-widest flex items-center gap-2 transition-colors mt-auto relative z-10 ${program.color}`}
                      >
                        Узнать подробнее
                        <ArrowRight
                          size={16}
                          className="group-hover:translate-x-2 transition-transform duration-300"
                          aria-hidden
                        />
                      </span>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-labelledby={"program-title-" + i}
                        onClick={() => setSelectedProgram(program)}
                        className="absolute inset-0 w-full h-full z-20 rounded-[38px] focus-visible:!outline-offset-[-4px]"
                      />
                    </article>
                  </Reveal>
                );
              })}
            </div>
            {!isExpanded && (
              <button
                aria-controls="other-programs"
                aria-expanded={false}
                onClick={() => {
                  setIsExpanded(true);
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLButtonElement>(
                        "#other-programs > div:nth-child(4) button",
                      )
                      ?.focus({ preventScroll: true }),
                  );
                }}
                className="md:hidden mx-auto mt-3 px-6 py-4 bg-white/70 dark:bg-neutral-900/70 backdrop-blur-xl border border-neutral-200/50 dark:border-neutral-800/50 text-neutral-800 dark:text-neutral-200 font-black uppercase tracking-[0.15em] text-[11px] rounded-full shadow-[0_10px_40px_rgb(0,0,0,0.12)] hover:shadow-[0_10px_40px_rgb(0,0,0,0.2)] hover:-translate-y-1 active:scale-95 transition-all duration-300 flex items-center gap-3 group"
              >
                Все направления
                <span className="w-7 h-7 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center group-hover:bg-[#FFB800] group-hover:text-black transition-colors duration-300">
                  <ChevronDown size={14} aria-hidden />
                </span>
              </button>
            )}
          </section>
          <section>
            <Reveal className="bg-neutral-900 rounded-[48px] p-8 md:p-16 overflow-hidden relative border border-neutral-800 shadow-2xl">
              <motion.div
                className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-500/20 rounded-full blur-[120px] pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative z-10 flex flex-col lg:flex-row gap-12 items-center">
                <div className="flex-1 min-w-0 w-full text-white space-y-6">
                  <div className="w-14 h-14 bg-purple-500/20 text-purple-400 rounded-2xl flex items-center justify-center mb-4">
                    <Users size={28} aria-hidden="true" />
                  </div>
                  <h2 className="text-[clamp(1.625rem,8vw,2.25rem)] md:text-5xl font-black tracking-tighter">
                    С вашими детьми работают профессионалы
                  </h2>
                  <p className="text-neutral-400 text-lg leading-relaxed">
                    Команда нашего центра регулярно проходит супервизии и
                    обучение современным, экологичным методикам взаимодействия с
                    детьми.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
                    <motion.div
                      whileHover={reduce ? undefined : { scale: 1.05 }}
                      className="bg-white/5 border border-white/10 p-5 rounded-3xl transition-transform"
                    >
                      <div className="text-xl font-black text-[#FFB800] mb-2 leading-tight">
                        Большая база специалистов
                      </div>
                      <div className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                        которые работают с нашим центром
                      </div>
                    </motion.div>
                    <motion.div
                      whileHover={reduce ? undefined : { scale: 1.05 }}
                      className="bg-white/5 border border-white/10 p-5 rounded-3xl transition-transform"
                    >
                      <div className="text-3xl font-black text-blue-400 mb-2">
                        100%
                      </div>
                      <div className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                        Индивидуальный подход
                      </div>
                    </motion.div>
                  </div>
                </div>

                <div className="flex-1 min-w-0 w-full">
                  <motion.div
                    whileHover={reduce ? undefined : { scale: 1.02 }}
                    className="aspect-square bg-white/5 border border-white/10 rounded-[32px] flex items-center justify-center text-center relative overflow-hidden transition-transform duration-500 cursor-pointer group"
                  >
                    <Image
                      src="/kids/kids4.webp"
                      sizes="(min-width:1280px) 530px,(min-width:1024px) 45vw,100vw"
                      alt="Профессиональная команда Menorah Kids"
                      fill
                      className="object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
                    <span className="text-white/80 font-bold uppercase tracking-widest text-sm relative z-10 group-hover:text-white transition-colors duration-300 mt-auto mb-8">
                      Индивидуальный подход
                    </span>
                  </motion.div>
                </div>
              </div>
            </Reveal>
          </section>

          {/* 5. FAQ / ЧАСТЫЕ ВОПРОСЫ */}
          <section className="max-w-3xl mx-auto">
            <Reveal className="text-center mb-12">
              <div className="w-16 h-16 bg-neutral-100 dark:bg-neutral-900 text-neutral-500 mx-auto rounded-2xl flex items-center justify-center mb-6">
                <MessageCircleQuestion size={32} aria-hidden="true" />
              </div>
              <h2 className="text-3xl md:text-5xl font-black tracking-tighter mb-4 text-neutral-900 dark:text-white">
                Частые вопросы
              </h2>
            </Reveal>

            <div className="space-y-4">
              {faqs.map((faq, i) => (
                <Reveal
                  key={i}
                  delay={i * 0.06}
                  className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl overflow-hidden hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                >
                  <button
                    onClick={() => setOpenFaq(openFaq === i ? null : i)}
                    aria-expanded={openFaq === i}
                    aria-controls={`faq-answer-${i}`}
                    className="w-full px-6 py-6 flex items-center justify-between text-start"
                  >
                    <span className="font-bold text-lg pe-4">{faq.q}</span>
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                        openFaq === i
                          ? "bg-[#FFB800] text-black rotate-180 scale-110 shadow-lg shadow-[#FFB800]/20"
                          : "bg-white dark:bg-neutral-950 text-neutral-500"
                      }`}
                    >
                      <ChevronDown size={20} aria-hidden="true" />
                    </div>
                  </button>
                  <AnimatePresence>
                    {openFaq === i && (
                      <motion.div
                        id={`faq-answer-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{
                          duration: reduce ? 0 : 0.3,
                          ease: "easeInOut",
                        }}
                      >
                        <div className="px-6 pb-6 text-neutral-500 leading-relaxed">
                          {faq.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Reveal>
              ))}
            </div>
          </section>

          {/* 6. CTA БЛОК (Запись) */}
          <section>
            <Reveal className="bg-[#FFB800] rounded-[48px] p-8 md:p-16 text-center border border-amber-300 relative overflow-hidden shadow-2xl shadow-[#FFB800]/20">
              <motion.div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.8)_0,transparent_50%)] pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative z-10 max-w-2xl mx-auto">
                <h2 className="text-3xl md:text-5xl font-black text-black tracking-tighter mb-6">
                  Хотите видеть вашего ребёнка в совместном пути с нами?
                </h2>
                <p className="text-neutral-800 font-medium text-lg mb-10 leading-relaxed">
                  Оставляйте заявку, и мы свяжемся с вами, чтобы пригласить на
                  ознакомительную экскурсию по центру или консультацию со
                  специалистом.
                </p>

                <motion.button
                  tabIndex={0}
                  whileHover={reduce ? undefined : { scale: 1.05 }}
                  whileTap={reduce ? undefined : { scale: 0.95 }}
                  onClick={() => {
                    setSelectedProgram(primary);
                  }}
                  className="px-4 sm:px-10 py-5 bg-black text-white font-black uppercase tracking-widest text-sm rounded-2xl shadow-2xl"
                >
                  Записаться на встречу
                </motion.button>
                <p className="mt-5 text-black">
                  <KidsWhatsApp />
                </p>
              </div>
            </Reveal>
          </section>

          {/* 7. БЛОК ПОЖЕРТВОВАНИЙ (Donation) */}
          <section className="pb-12">
            <Reveal className="bg-gradient-to-r from-emerald-400 to-teal-500 rounded-[48px] p-8 md:p-12 text-center relative overflow-hidden shadow-2xl shadow-teal-500/20">
              <motion.div
                className="absolute -top-10 -left-10 text-white/20 blur-sm"
                aria-hidden="true"
              >
                <Gift size={250} />
              </motion.div>

              <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center">
                <motion.div
                  whileHover={reduce ? undefined : { rotate: 15, scale: 1.1 }}
                  className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-white mb-6 backdrop-blur-sm cursor-pointer transition-transform"
                  aria-hidden="true"
                >
                  <Heart size={32} fill="currentColor" />
                </motion.div>
                <h2 className="text-3xl md:text-4xl font-black text-white tracking-tighter mb-4">
                  Хотите поддержать наш детский центр?
                </h2>
                <p className="text-emerald-50 font-medium text-lg mb-8 leading-relaxed max-w-2xl">
                  У нас есть отдельная страница для партнеров и тех, кто уже
                  жертвует на развитие программ. Мы делаем всё максимально
                  прозрачно. Ваша поддержка помогает нам создавать лучшие
                  условия для каждого ребенка.
                </p>

                <motion.a
                  tabIndex={0}
                  whileHover={reduce ? undefined : { scale: 1.05 }}
                  whileTap={reduce ? undefined : { scale: 0.95 }}
                  href="https://shutaf.im/cba301"
                  className="px-4 sm:px-10 py-5 bg-white text-teal-600 font-black uppercase tracking-widest text-sm rounded-2xl shadow-xl flex items-center gap-2 group"
                >
                  Сделать пожертвование{" "}
                  <ArrowRight
                    size={16}
                    className="group-hover:translate-x-1 transition-transform"
                    aria-hidden="true"
                  />
                </motion.a>
              </div>
            </Reveal>
          </section>
        </div>

        <AnimatePresence>
          {selectedProgram && (
            <KidsProgramDialog
              program={selectedProgram}
              close={() => setSelectedProgram(null)}
            />
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
