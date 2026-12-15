import { cookies } from 'next/headers';

// Amharic and English text for the main screens. Language is stored in a cookie the user chooses.
export type Lang = 'en' | 'am';

const DICT = {
  en: {
    tagline: 'Learning grows together',
    howUse: 'How will you use Branch Tutor?',
    openOffers: 'Open offers',
    openOffersHint: 'Newest first, matched to your profile.',
    search: 'Search subject, sub-city or agency',
    newSinceVisit: 'new since your last visit',
    language: 'አማርኛ',
    tutor: 'I am a tutor',
    parent: 'I am a parent',
    business: 'I run a business',
  },
  am: {
    tagline: 'ትምህርት በጋራ ያድጋል',
    howUse: 'Branch Tutorን እንዴት ልትጠቀም ነው?',
    openOffers: 'ክፍት ስራዎች',
    openOffersHint: 'አዲሶቹ መጀመሪያ፣ ከመገለጫዎ ጋር የሚስማሙ።',
    search: 'ትምህርት፣ ክፍለ ከተማ ወይም ኤጀንሲ ይፈልጉ',
    newSinceVisit: 'ከመጨረሻ ጉብኝትዎ ጀምሮ አዲስ',
    language: 'English',
    tutor: 'አስተማሪ ነኝ',
    parent: 'ወላጅ ነኝ',
    business: 'ንግድ አለኝ',
  },
} as const;

export type Strings = { [K in keyof (typeof DICT)["en"]]: string };

export async function getLang(): Promise<Lang> {
  const jar = await cookies();
  return jar.get('bt_lang')?.value === 'am' ? 'am' : 'en';
}

export async function getStrings(): Promise<{ lang: Lang; t: Strings }> {
  const lang = await getLang();
  return { lang, t: DICT[lang] };
}
