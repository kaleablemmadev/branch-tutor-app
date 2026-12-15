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
    parentTitle: 'Your requests',
    parentDeleteTitle: 'Delete my parent account',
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
    filters: 'Filters',
    grades: 'Grades',
    subCity: 'Sub-city',
    tutorGender: 'Tutor gender',
    clearAll: 'Clear all',
    nothingMatches: 'Nothing matches.',
    tryFewer: 'Try fewer filters or a different word.',
    offerCountNewest: 'newest first',
    offerPlural: 'offers',
    applied: 'Applied',
    applying: 'Applying…',
    apply: 'Apply',
    addPhoneToApply: 'Add your phone number to apply',
    offerSingular: 'offer',
    share: 'Share',
    linkCopied: 'Link copied',
    offerClosed: 'This offer is closed.',
    offlineNote: "You're offline. New offers will appear when you're back online.",
    tooFar: 'Too far',
    appliedNote: 'Applied. The agency will review your profile.',
    tooFarNote: 'Got it. We will stop showing offers from that sefer.',
    offerNoLongerOpen: 'This offer is no longer open to you.',
    applicationUnavailable: 'You could not apply to this offer. Check your profile and the offer status.',
    notificationRetry: 'We could not process your response. Please try again.'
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
    filters: 'ማጣሪያዎች',
    grades: 'ክፍሎች',
    subCity: 'ክፍለ ከተማ',
    tutorGender: 'የአስተማሪ ጾታ',
    clearAll: 'ሁሉንም አጥፋ',
    nothingMatches: 'ምንም የሚስማማ የለም።',
    tryFewer: 'ያነሱ ማጣሪያዎችን ወይም ሌላ ቃል ይሞክሩ።',
    offerCountNewest: 'አዲሶቹ መጀመሪያ',
    offerPlural: 'ስራዎች',
    applied: 'አመልክተዋል',
    applying: 'በማመልከት ላይ…',
    apply: 'አመልክት',
    addPhoneToApply: 'ለማመልከት ስልክ ቁጥርዎን ያስገቡ',
    offerSingular: 'ስራ',
    share: 'አጋራ',
    linkCopied: 'ሊንኩ ተቀድቷል',
    offerClosed: 'ይህ ስራ ተዘግቷል።',
    offlineNote: 'ከመስመር ውጪ ነዎት። አዲስ ስራዎች ሲመለሱ ይታያሉ።',
    tooFar: 'በጣም ርቀት',
    appliedNote: 'አመልክተዋል። ኤጀንሲው መገለጫዎን ይመረምራል።',
    tooFarNote: 'ተረድቻለሁ። ከዚያ ሴፈር የሚመጡ ስራዎችን ማሳየት እናቆማለን።',
    offerNoLongerOpen: 'ይህ ስራ ከአሁን በኋላ ክፍት አይደለም።',
    applicationUnavailable: 'ለዚህ ስራ ማመልከት አልተቻለም። መገለጫዎንና የስራውን ሁኔታ ያረጋግጡ።',
    notificationRetry: 'ምላሽዎን ማስኬድ አልተቻለም። እባክዎ እንደገና ይሞክሩ።'
    parentTitle: 'የእርስዎ ጥያቄዎች',
    parentDeleteTitle: 'የወላጅ መለያዬን ሰርዝ',
  },
} as const;

export type Strings = { [K in keyof (typeof DICT)["en"]]: string };
export type { Lang as LangCode };

export async function getLang(): Promise<Lang> {
  const jar = await cookies();
  return jar.get('bt_lang')?.value === 'am' ? 'am' : 'en';
}

export async function getStrings(): Promise<{ lang: Lang; t: Strings }> {
  const lang = await getLang();
  return { lang, t: DICT[lang] };
}
