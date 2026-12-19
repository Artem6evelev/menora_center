import { publicAuthors, publicVideos } from "@/lib/public-authors";
import { reportReadFailure } from "@/lib/public-content";
import { MetadataRoute } from "next";
import { getPublicNews } from "@/actions/news";
import { getPublicEventsPaginated } from "@/actions/event";
// Если у услуг есть отдельные страницы (например /services/[id]),
// можно импортировать и их экшен. Пока берем новости и события.

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Базовый URL берем из переменных окружения или ставим хардкод для продакшена
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://menorah-rishon.com";

  // 1. СТАТИЧЕСКИЕ СТРАНИЦЫ
  // Это основные разделы сайта, они имеют самый высокий приоритет
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/kids`, changeFrequency: "weekly", priority: 0.8 },
    ...["authors", "lessons"].map((path) => ({
      url: `${baseUrl}/${path}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      alternates: {
        languages: Object.fromEntries(
          ["ru", "en", "he"].map((lang) => [
            lang,
            `${baseUrl}/${path}?lang=${lang}`,
          ]),
        ),
      },
    })),
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/events`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/zmanim`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/services`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/news`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  try {
    // 2. ДИНАМИЧЕСКИЕ СТРАНИЦЫ ИЗ БАЗЫ ДАННЫХ (Параллельный запрос для скорости)
    const [authors, lessons, newsData, eventsData] = await Promise.all([
      publicAuthors(),
      publicVideos(),
      getPublicNews(),
      getPublicEventsPaginated(1, 50), // Explicit public projection and publication guards.
    ]);

    // Генерируем ссылки для каждой отдельной новости
    const dynamicNewsRoutes: MetadataRoute.Sitemap = newsData.map(
      (newsItem) => ({
        url: `${baseUrl}/news/${newsItem.slug}`,
        // Если есть дата обновления - берем её, если нет - дату создания
        lastModified: newsItem.updatedAt
          ? new Date(newsItem.updatedAt)
          : new Date(newsItem.createdAt),
        changeFrequency: "weekly",
        priority: 0.7, // Приоритет чуть ниже главных страниц, но высокий
      }),
    );

    // Объединяем статику и динамику в один массив
    const eventRoutes: MetadataRoute.Sitemap = eventsData.events.map(
      (item) => ({
        url: `${baseUrl}/events/${item.event.id}`,
        changeFrequency: "weekly",
        priority: 0.8,
      }),
    );
    return [
      ...staticRoutes,
      ...dynamicNewsRoutes,
      ...eventRoutes,
      ...authors.map((author) => ({
        url: `${baseUrl}/authors/${encodeURIComponent(author.slug)}`,
      })),
      ...lessons.map((lesson) => ({ url: `${baseUrl}/lessons/${lesson.id}` })),
    ];
  } catch (error) {
    reportReadFailure("sitemap", error);
    // Если база данных недоступна, возвращаем хотя бы статические страницы (чтобы SEO не упало)
    return staticRoutes;
  }
}
