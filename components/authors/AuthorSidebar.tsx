import { Facebook, Globe, Heart, Instagram, Send, Youtube } from "lucide-react";
import type { publicAuthors } from "@/lib/public-authors";
import { type Locale, translate } from "@/lib/locale";
import { Artwork } from "@/components/lessons/artwork";
import { Description } from "@/components/lessons/player";
import s from "@/components/lessons/library.module.css";

type Profile = Omit<Awaited<ReturnType<typeof publicAuthors>>[number], "userId" | "id">;

export default function AuthorSidebar({ profile, lang }: { profile: Profile; lang: Locale }) {
  const t = translate(lang);
  const socials = [
    [profile.websiteUrl, t("Сайт", "Website", "אתר"), Globe],
    [profile.youtubeUrl, "YouTube", Youtube],
    [profile.telegramUrl, "Telegram", Send],
    [profile.instagramUrl, "Instagram", Instagram],
    [profile.facebookUrl, "Facebook", Facebook],
  ] as const;

  return (
    <header className={s.profile}>
      <div className={s.portrait}><Artwork portrait src={profile.photoUrl} priority /></div>
      <div>
        <h1><bdi>{profile.displayName}</bdi></h1>
        {profile.shortBio && <Description lang={lang} text={profile.shortBio} />}
        {(profile.donationLink || socials.some(([href]) => href)) && (
          <div className={s.socials}>
            {profile.donationLink && (
              <a href={profile.donationLink} className={s.primary} target="_blank" rel="noopener noreferrer">
                <Heart size={17} aria-hidden />{t("Поддержать", "Support", "תמיכה")}
              </a>
            )}
            {socials.map(([url, label, Icon]) => url && (
              <a key={label} href={url} className={s.button} target="_blank" rel="noopener noreferrer">
                <Icon aria-hidden size={17} />{label}
              </a>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
