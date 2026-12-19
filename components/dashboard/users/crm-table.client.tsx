"use client";
import NextImage from "next/image";
import CityPicker from "@/components/community/city-picker";

import { useState, useEffect } from "react";
import { useCrmStore } from "@/store/useCrmStore";
import {
  Search,
  Mail,
  MessageCircle,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Users,
  Filter,
  FilterX,
  ChevronDown,
} from "lucide-react";
import { getUsersPaginated } from "@/actions/user";
import { updateUserRole } from "@/actions/role";
import UserSlider from "./user-slider";
import BulkMessageModal from "./bulk-message-modal";
import { motion, AnimatePresence, easeInOut } from "framer-motion";
import { cn } from "@/lib/utils";
import dayjs from "dayjs";
import { Badge } from "@/components/badge";
import {questionnaireLabel, type Locale, translate} from "@/lib/locale";
import { AFFILIATIONS, AFFILIATION_LABELS } from "@/lib/community/policy";

export default function CrmTableClient({
  initialData,
  currentUserRole, lang = "ru",
}: {
  initialData: any;
  currentUserRole: string; lang?: Locale;
}) {
  const t = translate(lang);
  const detailed=currentUserRole==="superadmin";
  const [cityFilterText, setCityFilterText] = useState("");
  const [data, setData] = useState(initialData.users);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [totalUsers, setTotalUsers] = useState(initialData.totalUsers);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdatingRole, setIsUpdatingRole] = useState<string | null>(null);

  const {
    selectedUserIds,
    toggleUserSelection,
    selectAll,
    clearSelection,
    openSlider,
    openBulkModal,
    isFiltersOpen,
    toggleFilters,
    activeFilters,
    setFilter,
    clearFilters,
  } = useCrmStore();

  const springTransition = { duration: 0.5, ease: easeInOut };

  const calculateAge = (dob: string | null) => {
    if (!dob) return "—";
    const age = dayjs().diff(dayjs(dob), "year");
    return `${age} лет`;
  };

  const translateMarital = (status: string) => {
    const dict: Record<string, string> = {
      single: "Холост/Не замужем",
      married: "В браке",
      divorced: "В разводе",
      widowed: "Вдова/Вдовец",
    };
    return dict[status] || status || "—";
  };

  // Функция изменения роли с оптимистичным UI
  const handleRoleChange = async (userId: string, newRole: string) => {
    setIsUpdatingRole(userId);

    // Оптимистичное обновление UI
    const previousData = [...data];
    setData((prev: any) =>
      prev.map((u: any) => (u.id === userId ? { ...u, role: newRole } : u)),
    );

    const result = await updateUserRole(userId, newRole);

    if (result?.error) {
      // Откатываем назад если ошибка
      setData(previousData);
      alert(result.error);
    }

    setIsUpdatingRole(null);
  };

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setIsLoading(true);
      const res = await getUsersPaginated(page, 20, search, activeFilters);
      if (!active) return;
      setData(res.users);
      setTotalPages(res.totalPages);
      setTotalUsers(res.totalUsers);
      setIsLoading(false);
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [search, page, activeFilters, initialData]);

  return (
    <div className="max-w-[1400px] mx-auto w-full pb-32 relative min-h-[80vh]">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:flex-wrap justify-between items-start md:items-center gap-6 mb-8">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={springTransition}
        >
          <h1 className="text-4xl md:text-5xl font-black text-neutral-900 dark:text-white tracking-tighter">
            База{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFB800] to-orange-500">
              Резидентов
            </span>
          </h1>
          <div className="flex items-center gap-2 mt-3 text-neutral-500 font-medium text-lg">
            <Users size={18} className="text-[#FFB800]" />
            Всего:{" "}
            <span className="font-bold text-neutral-900 dark:text-white">
              {totalUsers}
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1, ...springTransition }}
          className="flex gap-3 w-full md:w-auto"
        >
          <div className="relative flex-1 md:w-80 shrink-0">
            <Search
              className="absolute left-5 top-1/2 -translate-y-1/2 text-neutral-400"
              size={18}
            />
            <input
              type="text"
              placeholder="Поиск (имя, тел, город)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-12 pr-12 py-3.5 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-xl border border-neutral-200/50 dark:border-neutral-800/50 rounded-2xl outline-none focus:ring-2 focus:ring-[#FFB800]/50 transition-all shadow-sm font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400"
            />
            {isLoading && (
              <Loader2
                className="absolute right-5 top-1/2 -translate-y-1/2 text-[#FFB800] animate-spin"
                size={18}
              />
            )}
          </div>

          <button
            onClick={toggleFilters}
            aria-label="Фильтры базы людей"
            className={cn(
              "p-3.5 rounded-2xl border transition-all active:scale-95 flex items-center gap-2 font-bold text-sm",
              isFiltersOpen ||
                Object.values(activeFilters).some((v) => v !== "")
                ? "bg-[#FFB800]/10 border-[#FFB800]/30 text-[#FFB800]"
                : "bg-white/80 dark:bg-neutral-900/80 border-neutral-200/50 dark:border-neutral-800/50 text-neutral-600 hover:bg-neutral-50",
            )}
          >
            <Filter size={18} strokeWidth={2.5} />
            <span className="hidden sm:inline">Фильтры</span>
          </button>
        </motion.div>
      </div>

      {/* ПАНЕЛЬ ФИЛЬТРОВ */}
      <AnimatePresence>
        {isFiltersOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, height: "auto", marginBottom: 24 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-white/80 dark:bg-neutral-900/80 backdrop-blur-2xl p-6 rounded-3xl border border-neutral-200/50 dark:border-neutral-800/50 shadow-sm flex flex-wrap gap-4 items-end">
              <div className="flex flex-col gap-1.5 min-w-[180px] flex-1"><label htmlFor="crm-city" className="text-xs font-bold">Город</label><CityPicker id="crm-city" required={false} value={cityFilterText} cityId={activeFilters.cityId} onChange={(name, id) => { setCityFilterText(name); setFilter('cityId', id || ''); setPage(1); }} /></div>
              {detailed&&<div className="flex flex-col gap-1.5 min-w-[200px] flex-1">
                <label htmlFor="crm-filter-affiliation" className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                  Связь с еврейством
                </label>
                <select
                  id="crm-filter-affiliation"
                  value={activeFilters.affiliation}
                  onChange={(e) => {
                    setFilter("affiliation", e.target.value);
                    setPage(1);
                  }}
                  className="w-full p-3 bg-neutral-100/50 dark:bg-neutral-950/50 border border-neutral-200 dark:border-neutral-800 rounded-xl outline-none font-medium text-sm"
                >
                  <option value="">Все категории</option>
                  {AFFILIATIONS.map(value => <option key={value} value={value}>{AFFILIATION_LABELS[value]}</option>)}
                </select>
              </div>}

              <div className="flex flex-col gap-1.5 min-w-[180px] flex-1">
                <label htmlFor="crm-filter-completion" className="text-xs font-bold">{t("Анкета", "Questionnaire", "שאלון")}</label>
                <select id="crm-filter-completion" value={activeFilters.filterCompletion} onChange={e => { setFilter("filterCompletion", e.target.value); setPage(1); }} className="w-full p-3 bg-neutral-100 dark:bg-neutral-950 border rounded-xl">
                  <option value="">{t("Все пользователи", "All users", "כל המשתמשים")}</option>{["passed","required","partial","outdated"].map(key=><option key={key} value={key}>{questionnaireLabel(key, lang)}</option>)}
                </select>
              </div>
              {detailed&&<><div className="flex flex-col gap-1.5 min-w-[150px] flex-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                  Семья
                </label>
                <select
                  value={activeFilters.maritalStatus}
                  onChange={(e) => {
                    setFilter("maritalStatus", e.target.value);
                    setPage(1);
                  }}
                  className="w-full p-3 bg-neutral-100/50 dark:bg-neutral-950/50 border border-neutral-200 dark:border-neutral-800 rounded-xl outline-none font-medium text-sm"
                >
                  <option value="">Любое</option>
                  <option value="single">Холост / Не замужем</option>
                  <option value="married">В браке</option>
                  <option value="divorced">В разводе</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5 min-w-[150px] flex-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                  Дети
                </label>
                <select
                  value={activeFilters.hasChildren}
                  onChange={(e) => {
                    setFilter("hasChildren", e.target.value);
                    setPage(1);
                  }}
                  className="w-full p-3 bg-neutral-100/50 dark:bg-neutral-950/50 border border-neutral-200 dark:border-neutral-800 rounded-xl outline-none font-medium text-sm"
                >
                  <option value="">Не важно</option>
                  <option value="yes">Есть дети</option>
                  <option value="no">Нет детей</option>
                </select>
              </div></>}

              <button
                onClick={() => { clearFilters(); setCityFilterText(""); }}
                className="p-3 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-xl font-bold text-sm transition-all flex items-center gap-2"
              >
                <FilterX size={18} /> Сбросить
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ТАБЛИЦА */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, ...springTransition }}
        className="bg-white/80 dark:bg-neutral-900/80 backdrop-blur-2xl rounded-[32px] shadow-sm border border-neutral-200/50 dark:border-neutral-800/50 overflow-hidden relative"
      >
        <div className="overflow-x-auto relative z-10">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-neutral-50/50 dark:bg-neutral-950/50 backdrop-blur-md border-b border-neutral-200/50 dark:border-neutral-800/50">
              <tr className="text-[10px] uppercase tracking-widest font-black text-neutral-400">
                <th className="p-6 w-16 text-center">
                  <input
                    type="checkbox"
                    checked={
                      data.length > 0 && selectedUserIds.length === data.length
                    }
                    onChange={(e) =>
                      e.target.checked
                        ? selectAll(data.map((u: any) => u.id))
                        : clearSelection()
                    }
                    className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 text-[#FFB800] focus:ring-[#FFB800] cursor-pointer bg-neutral-100 dark:bg-neutral-800 accent-[#FFB800]"
                  />
                </th>
                <th className="py-6 px-4">Резидент</th>
                <th className="py-6 px-4">Контакты & Город</th>
                <th className="py-6 px-4">Семья & Возраст</th>
                <th className="py-6 px-4">Статус</th>
                <th className="py-6 px-4">Роль</th>
                <th className="py-6 px-8 text-right">Карточка</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/50">
              {data.map((user: any) => {
                const userTags = JSON.parse(user.tags || "[]");
                const isSelected = selectedUserIds.includes(user.id);
                const role = user.role || "client";

                const isProtectedUser = user.role === "superadmin" && currentUserRole !== "superadmin";
                const canEditRole =
                  currentUserRole === "superadmin" && !isProtectedUser;

                return (
                  <tr
                    key={user.id}
                    className={cn(
                      "group transition-colors",
                      isSelected
                        ? "bg-[#FFB800]/5 hover:bg-[#FFB800]/10"
                        : "hover:bg-neutral-50 dark:hover:bg-neutral-800/30",
                    )}
                  >
                    <td className="p-6 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleUserSelection(user.id)}
                        className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 text-[#FFB800] focus:ring-[#FFB800] cursor-pointer accent-[#FFB800]"
                      />
                    </td>

                    <td className="py-4 px-4">
                      <div
                        className="flex items-center gap-4 cursor-pointer"
                        onClick={() => openSlider(user.id)}
                      >
                        <NextImage unoptimized width={64} height={64}
                          src={user.imageUrl || "/default-avatar.svg"}
                          alt=""
                          className="w-12 h-12 rounded-full object-cover bg-neutral-100 dark:border-neutral-700"
                        />
                        <div>
                          <div className="font-bold text-neutral-900 dark:text-white text-base leading-tight mb-1.5 group-hover:text-[#FFB800] transition-colors">
                            {user.firstName} {user.lastName}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {userTags.slice(0, 2).map((t: string) => (
                              <span
                                key={t}
                                className="text-[9px] px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 rounded-md font-bold uppercase tracking-widest"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                        {user.phone || "—"}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                        {user.city || "Город не указан"}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-1 flex items-center gap-2">
                        {translateMarital(user.maritalStatus)}
                        {user.hasChildren && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                            title="Есть дети"
                          ></span>
                        )}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                        {calculateAge(user.dateOfBirth)}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      {detailed&&<span
                        className={cn(
                          "text-[10px] px-3 py-1.5 rounded-lg font-black uppercase tracking-widest",
                          user.affiliation
                            ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                            : "bg-neutral-100 text-neutral-400",
                        )}
                      >
                        {AFFILIATION_LABELS[user.affiliation as keyof typeof AFFILIATION_LABELS] || "Не указан"}
                      </span>}
                      <div className="mt-2" lang={lang} dir={lang === "he" ? "rtl" : "ltr"}><Badge type="button" disabled>{questionnaireLabel(user.questionnaireStatus, lang)}</Badge></div>
                      {user.affiliation === "giyur" && <p className="text-xs mt-1">{user.giyurStage === "completed" ? "Гиюр завершён" : user.giyurStage === "advanced" ? "Продвинутый этап" : "Этап не уточнён"}</p>}
                    </td>

                    {/* 🔥 ИНТЕРФЕЙС РОЛЕЙ (ТЕПЕРЬ БЕЗ ДУБЛИРУЮЩЕЙ КНОПКИ) 🔥 */}
                    <td className="py-4 px-4">
                      <div className="relative inline-flex items-center">
                        {isUpdatingRole === user.id && (
                          <Loader2
                            size={12}
                            className="absolute -left-4 text-neutral-400 animate-spin"
                          />
                        )}
                        <select
                          value={role}
                          disabled={!canEditRole || isUpdatingRole === user.id}
                          onChange={(e) =>
                            handleRoleChange(user.id, e.target.value)
                          }
                          className={cn(
                            "appearance-none outline-none pl-2.5 pr-7 py-1 rounded-md text-[10px] font-black uppercase tracking-wider border transition-all duration-200",
                            role === "superadmin"
                              ? "bg-purple-50 text-purple-600 border-purple-200 dark:bg-purple-500/10 dark:border-purple-500/30"
                              : role === "admin"
                                ? "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/30"
                                : role === "author"
                                  ? "bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30"
                                  : "bg-neutral-100 text-neutral-500 border-neutral-200 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-400",
                            canEditRole
                              ? "cursor-pointer hover:shadow-sm"
                              : "cursor-not-allowed opacity-80",
                          )}
                        >
                          <option value="client">Client</option>
                          <option value="author">Author</option>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Superadmin</option>
                        </select>

                        {canEditRole && (
                          <ChevronDown
                            size={12}
                            className={cn(
                              "absolute right-2 pointer-events-none opacity-50",
                              role === "superadmin"
                                ? "text-purple-600"
                                : role === "admin"
                                  ? "text-blue-600"
                                  : role === "author"
                                    ? "text-amber-600"
                                    : "text-neutral-500",
                            )}
                          />
                        )}
                      </div>
                    </td>

                    <td className="py-4 px-8 text-right">
                      <button
                        onClick={() => openSlider(user.id)}
                        aria-label={`Открыть карточку ${user.firstName || ""} ${user.lastName || ""}`}
                        className="p-3 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 hover:text-[#FFB800] rounded-xl transition-all shadow-sm active:scale-95"
                      >
                        <MessageCircle size={18} strokeWidth={2.5} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ПАГИНАЦИЯ */}
        <div className="p-6 border-t border-neutral-200/50 flex justify-between">
          <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
            Страница <span className="text-neutral-900">{page}</span> из{" "}
            {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-2 bg-white border rounded-xl disabled:opacity-30"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              disabled={page === totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-2 bg-white border rounded-xl disabled:opacity-30"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {selectedUserIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9, x: "-50%" }}
            animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
            exit={{ opacity: 0, y: 50, scale: 0.9, x: "-50%" }}
            className="fixed bottom-10 left-1/2 bg-neutral-900/90 text-white px-6 py-4 rounded-3xl shadow-2xl flex items-center gap-6 z-[100]"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 bg-[#FFB800] rounded-full flex items-center justify-center text-xs font-black text-black">
                {selectedUserIds.length}
              </span>
              <span className="text-xs font-black uppercase tracking-widest opacity-80">
                выбрано
              </span>
            </div>
            <div className="h-8 w-px bg-white/20" />
            <button
              onClick={openBulkModal}
              className="flex items-center gap-2 text-xs font-black uppercase tracking-widest hover:text-[#FFB800] transition-colors"
            >
              <Mail size={16} strokeWidth={2.5} /> Написать всем
            </button>
            <button
              onClick={clearSelection}
              className="p-1.5 hover:bg-white/10 rounded-full text-white/50 hover:text-white transition-all"
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <UserSlider users={data} lang={lang} />
      <BulkMessageModal />
    </div>
  );
}
