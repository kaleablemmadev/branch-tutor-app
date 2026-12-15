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
    applicationsTitle: 'My applications',
    applicationsSub: 'Status and notes from each business.',
    backToOffers: 'Back to offers',
    noApplications: 'You have not applied to any offers yet.',
    placementStart: 'I started this placement',
    settingsTitle: 'Alert settings',
    prefsGlance: 'Your preferences at a glance',
    alertsLabel: 'Offer alerts',
    quietLabel: 'Quiet hours',
    summaryLabel: 'Summary after quiet hours',
    earlyLabel: 'Early access',
    on: 'On',
    off: 'Off',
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
    applicationsTitle: 'የእኔ ማመልከቻዎች',
    applicationsSub: 'ከእያንዳንዱ ንግድ የሚመጣ ሁኔታና ማስታወሻ።',
    backToOffers: 'ወደ ስራዎች ተመለስ',
    noApplications: 'እስካሁን ለማንኛውም ስራ አላመለከቱም።',
    placementStart: 'ስራውን ጀምሬያለሁ',
    settingsTitle: 'የማሳወቂያ ቅንብሮች',
    prefsGlance: 'የእርስዎ ምርጫዎች በጨረፍታ',
    alertsLabel: 'የስራ ማሳወቂያዎች',
    quietLabel: 'ጸጥታ ሰዓት',
    summaryLabel: 'ከጸጥታ ሰዓት በኋላ ማጠቃለያ',
    earlyLabel: 'ቅድሚያ ተደራሽነት',
    on: 'በርቷል',
    off: 'ጠፍቷል',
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
