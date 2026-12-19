import { readPublic } from "@/lib/public-content";
import { getNavbarNewsData } from "@/actions/news";
import { DesktopNavbar } from "./desktop-navbar";
import { MobileNavbar } from "./mobile-navbar";
import RouteNavbar from "./route-navbar";

export async function NavBar() {
  const { latestArticle, categories } = (await readPublic("navbar", getNavbarNewsData)) ?? {
    latestArticle: undefined, categories: [],
  };

  const navItems = [
    // { title: "Услуги", link: "/services" },
    { title: "Мероприятия", link: "/events" },
    {
      title: "Menorah Kids",
      link: "/kids",
      highlight: true, // Специальный флаг для подсветки
      icon: "baby",
    },
    {
      title: "Уроки",
      link: "/lessons",
      disclosure: true,
      children: [
        {
          title: "Все уроки",
          description: "Видеотека по темам и авторам",
          link: "/lessons",
          icon: "play",
        },
        {
          title: "Наши лекторы",
          description: "Профили и материалы преподавателей",
          link: "/authors",
          icon: "users",
        },
      ],
    },
    {
      title: "Новости",
      link: "/news",
      children: [
        {
          title: "Все новости",
          description: "Главные события нашей общины",
          link: "/news",
          icon: "newspaper", // Передаем строку!
        },
        ...categories.map((cat: any) => ({
          title: cat.name,
          description: cat.description || "Обновления",
          link: `/news?category=${cat.slug}`,
          icon: cat.icon?.toLowerCase() || "users", // Передаем строку!
        })),
      ],
      featured: latestArticle
        ? {
            tag: "АКТУАЛЬНО",
            title: latestArticle.title,
            image:
              latestArticle.imageUrl ||
              "https://images.unsplash.com/photo-1599939571322-792a326cbddc?w=400&q=80",
            link: `/news/${latestArticle.slug}`,
          }
        : null,
    },
    { title: "Зманим", link: "/zmanim" },
    { title: "О нас", link: "/about" },
  ];

  return (
    <RouteNavbar><nav className="max-w-7xl fixed top-4 mx-auto inset-x-0 z-50 w-[95%] lg:w-full">
      <div className="hidden lg:block w-full">
        <DesktopNavbar navItems={navItems} />
      </div>
      <div className="flex h-full w-full items-center lg:hidden">
        <MobileNavbar navItems={navItems} />
      </div>
    </nav></RouteNavbar>
  );
}
