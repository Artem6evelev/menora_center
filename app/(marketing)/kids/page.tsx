import type { Metadata } from "next";
import { childhood } from "@/lib/kids/childhood";
import KidsProgramsClient from "./KidsProgramsClient";

const c = childhood("ru");
const title = c.title + " | Menorah Kids";
const description = c.subtitle + " " + c.schedule + " " + c.price;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/kids" },
  openGraph: {
    title,
    description,
    siteName: "Menorah Center",
    type: "website",
    url: "/kids",
    locale: "ru_RU",
    images: [{ url: "/kids/kids1.webp", alt: c.title }],
  },
};

export default function KidsPage() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: "Menorah Kids",
    description: "Еврейский детский центр и программы развития",
    image: "/kids/kids1.webp",
    offers: [{ "@type": "Offer", name: c.title, description }],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <KidsProgramsClient />
    </>
  );
}
