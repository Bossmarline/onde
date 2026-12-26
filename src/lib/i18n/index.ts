import { useCallback, useEffect, useState } from 'react';

export type Locale = 'en' | 'hi';
export type SupportedLanguage = Locale;

export const DEFAULT_LOCALE: Locale = 'en';

export const SUPPORTED_LOCALES: readonly {
  readonly code: Locale;
  readonly label: string;
  readonly nativeLabel: string;
}[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
] as const;

const en = {
  // Core actions
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.next': 'Next',
  'common.loading': 'Loading...',
  'common.retry': 'Retry',
  'common.refresh': 'Refresh',
  'common.search': 'Search',
  'common.share': 'Share',
  'common.report': 'Report',
  'common.block': 'Block',
  'common.mute': 'Mute',
  'common.unmute': 'Unmute',
  'common.unblock': 'Unblock',
  'common.follow': 'Follow',
  'common.following': 'Following',
  'common.unfollow': 'Unfollow',
  'common.verified': 'Verified',
  'common.anonymous': 'Anonymous',
  'common.online': 'Online',
  'common.offline': 'Offline',
  'common.viewAll': 'View all',
  'common.seeMore': 'See more',
  'common.submit': 'Submit',
  'common.send': 'Send',
  'common.confirm': 'Confirm',
  'common.clear': 'Clear',
  'common.reset': 'Reset',
  'common.apply': 'Apply',
  'common.done': 'Done',
  'common.copied': 'Link copied',
  'common.copyLink': 'Copy link',
  'common.new': 'New',
  'common.optional': 'Optional',

  // Navigation
  'nav.home': 'Home',
  'nav.explore': 'Explore',
  'nav.problems': 'Problems',
  'nav.solutions': 'Solutions',
  'nav.communities': 'Communities',
  'nav.challenges': 'Challenges',
  'nav.leaderboard': 'Leaderboard',
  'nav.messages': 'Messages',
  'nav.notifications': 'Notifications',
  'nav.saved': 'Saved',
  'nav.profile': 'Profile',
  'nav.settings': 'Settings',
  'nav.create': 'Post',
  'nav.dashboard': 'Dashboard',
  'nav.signIn': 'Sign in',
  'nav.signOut': 'Sign out',
  'nav.searchPlaceholder': 'Search problems, solutions, people...',
  'nav.more': 'More',

  // Tabs
  'tabs.forYou': 'For you',
  'tabs.following': 'Following',
  'tabs.trending': 'Trending',
  'tabs.latest': 'Latest',
  'tabs.open': 'Open',
  'tabs.solved': 'Solved',
  'tabs.popularSolutions': 'Popular solutions',
  'tabs.all': 'All',
  'tabs.unread': 'Unread',
  'tabs.posts': 'Posts',
  'tabs.replies': 'Replies',
  'tabs.media': 'Media',
  'tabs.collections': 'Collections',
  'tabs.requests': 'Requests',
  'tabs.archived': 'Archived',
  'tabs.weekly': 'Weekly',
  'tabs.monthly': 'Monthly',
  'tabs.allTime': 'All time',
  'tabs.members': 'Members',
  'tabs.about': 'About',
  'tabs.rules': 'Rules',
  'tabs.overview': 'Overview',

  // Feed & interactions
  'feed.like': 'Like',
  'feed.comment': 'Comment',
  'feed.repost': 'Repost',
  'feed.bookmark': 'Save',
  'feed.followProblem': 'Follow problem',
  'feed.followingProblem': 'Following problem',
  'feed.bounty': '{{points}} pts bounty',
  'feed.pullToRefresh': 'Pull down to refresh',
  'feed.releaseToRefresh': 'Release to refresh',
  'feed.refreshing': 'Refreshing...',
  'feed.endOfFeed': 'You are all caught up',

  // Messaging
  'messages.title': 'Messages',
  'messages.newMessage': 'New message',
  'messages.searchUsers': 'Search people to message...',
  'messages.typeMessage': 'Write a message...',
  'messages.requests': 'Message requests',
  'messages.accept': 'Accept',
  'messages.decline': 'Decline',
  'messages.typing': '{{name}} is typing...',
  'messages.attachMedia': 'Attach image or video',
  'messages.edited': 'Edited',
  'messages.deleted': 'Message deleted',
  'messages.unreadCount': '{{count}} unread messages',

  // Settings
  'settings.title': 'Settings',
  'settings.appearance': 'Appearance',
  'settings.theme': 'Theme',
  'settings.themeLight': 'Light',
  'settings.themeDark': 'Dark',
  'settings.themeSystem': 'System',
  'settings.language': 'Language',
  'settings.fontSize': 'Text size',
  'settings.fontSmall': 'Small',
  'settings.fontMedium': 'Default',
  'settings.fontLarge': 'Large',
  'settings.accessibility': 'Accessibility',
  'settings.reducedMotion': 'Reduce motion',
  'settings.highContrast': 'High contrast',
  'settings.privacy': 'Privacy & safety',
  'settings.privateAccount': 'Private account',
  'settings.onlineStatus': 'Show online status',
  'settings.readReceipts': 'Read receipts',
  'settings.messageRequests': 'Allow message requests',
  'settings.blockedUsers': 'Blocked accounts',
  'settings.mutedUsers': 'Muted accounts',
  'settings.notifications': 'Notifications',
  'settings.security': 'Security',
  'settings.changePassword': 'Change password',
  'settings.twoFactor': 'Two-factor authentication',
  'settings.sessions': 'Active sessions',
  'settings.exportData': 'Export my data',
  'settings.deactivateAccount': 'Deactivate account',
  'settings.saveChanges': 'Save changes',
  'settings.saved': 'Preferences saved',

  // Empty states
  'empty.problems': 'No problems posted yet.',
  'empty.solutions': 'No solutions submitted yet.',
  'empty.comments': 'No comments yet. Start the discussion.',
  'empty.notifications': 'No notifications right now.',
  'empty.messages': 'No conversations yet. Start a direct chat.',
  'empty.messageHistory': 'Say hello to start this conversation.',
  'empty.saved': 'Nothing saved yet.',
  'empty.collections': 'Create a collection to organize saved problems.',
  'empty.communities': 'No communities found.',
  'empty.search': 'No results match your search.',
  'empty.followers': 'No followers yet.',
  'empty.following': 'Not following anyone yet.',
  'empty.badges': 'No badges earned yet.',
  'empty.leaderboard': 'No rankings recorded for this period yet.',

  // Gamification
  'gamification.level': 'Level {{level}}',
  'gamification.points': '{{points}} pts',
  'gamification.streak': '{{days}}d streak',
  'gamification.longestStreak': 'Longest streak: {{days}} days',
  'gamification.badges': 'Badges',
  'gamification.reputation': 'Reputation',
} as const;

export type TranslationKey = keyof typeof en;

const hi: Record<TranslationKey, string> = {
  // Core actions
  'common.save': 'सहेजें',
  'common.cancel': 'रद्द करें',
  'common.delete': 'हटाएं',
  'common.edit': 'संपादित करें',
  'common.close': 'बंद करें',
  'common.back': 'पीछे',
  'common.next': 'आगे',
  'common.loading': 'लोड हो रहा है...',
  'common.retry': 'पुनः प्रयास करें',
  'common.refresh': 'रीफ़्रेश करें',
  'common.search': 'खोजें',
  'common.share': 'शेयर करें',
  'common.report': 'रिपोर्ट करें',
  'common.block': 'ब्लॉक करें',
  'common.mute': 'म्यूट करें',
  'common.unmute': 'अनम्यूट करें',
  'common.unblock': 'अनब्लॉक करें',
  'common.follow': 'फ़ॉलो करें',
  'common.following': 'फ़ॉलो कर रहे हैं',
  'common.unfollow': 'अनफ़ॉलो करें',
  'common.verified': 'सत्यापित',
  'common.anonymous': 'अनाम',
  'common.online': 'ऑनलाइन',
  'common.offline': 'ऑफ़लाइन',
  'common.viewAll': 'सभी देखें',
  'common.seeMore': 'और देखें',
  'common.submit': 'जमा करें',
  'common.send': 'भेजें',
  'common.confirm': 'पुष्टि करें',
  'common.clear': 'साफ़ करें',
  'common.reset': 'रीसेट करें',
  'common.apply': 'लागू करें',
  'common.done': 'पूर्ण',
  'common.copied': 'लिंक कॉपी हो गया',
  'common.copyLink': 'लिंक कॉपी करें',
  'common.new': 'नया',
  'common.optional': 'वैकल्पिक',

  // Navigation
  'nav.home': 'होम',
  'nav.explore': 'एक्सप्लोर',
  'nav.problems': 'समस्याएं',
  'nav.solutions': 'समाधान',
  'nav.communities': 'समुदाय',
  'nav.challenges': 'चुनौतियां',
  'nav.leaderboard': 'लीडरबोर्ड',
  'nav.messages': 'संदेश',
  'nav.notifications': 'सूचनाएं',
  'nav.saved': 'सहेजे गए',
  'nav.profile': 'प्रोफ़ाइल',
  'nav.settings': 'सेटिंग्स',
  'nav.create': 'पोस्ट करें',
  'nav.dashboard': 'डैशबोर्ड',
  'nav.signIn': 'साइन इन',
  'nav.signOut': 'साइन आउट',
  'nav.searchPlaceholder': 'समस्याएं, समाधान, लोग खोजें...',
  'nav.more': 'अधिक',

  // Tabs
  'tabs.forYou': 'आपके लिए',
  'tabs.following': 'फ़ॉलोइंग',
  'tabs.trending': 'ट्रेंडिंग',
  'tabs.latest': 'नवीनतम',
  'tabs.open': 'खुली',
  'tabs.solved': 'हल की गईं',
  'tabs.popularSolutions': 'लोकप्रिय समाधान',
  'tabs.all': 'सभी',
  'tabs.unread': 'अपठित',
  'tabs.posts': 'पोस्ट',
  'tabs.replies': 'जवाब',
  'tabs.media': 'मीडिया',
  'tabs.collections': 'संग्रह',
  'tabs.requests': 'अनुरोध',
  'tabs.archived': 'आर्काइव',
  'tabs.weekly': 'साप्ताहिक',
  'tabs.monthly': 'मासिक',
  'tabs.allTime': 'सर्वकालिक',
  'tabs.members': 'सदस्य',
  'tabs.about': 'परिचय',
  'tabs.rules': 'नियम',
  'tabs.overview': 'सारांश',

  // Feed & interactions
  'feed.like': 'पसंद',
  'feed.comment': 'टिप्पणी',
  'feed.repost': 'रीपोस्ट',
  'feed.bookmark': 'सहेजें',
  'feed.followProblem': 'समस्या फ़ॉलो करें',
  'feed.followingProblem': 'फ़ॉलो की गई समस्या',
  'feed.bounty': '{{points}} अंक इनाम',
  'feed.pullToRefresh': 'रीफ़्रेश करने के लिए नीचे खींचें',
  'feed.releaseToRefresh': 'रीफ़्रेश के लिए छोड़ें',
  'feed.refreshing': 'रीफ़्रेश हो रहा है...',
  'feed.endOfFeed': 'आपने सभी अपडेट देख लिए हैं',

  // Messaging
  'messages.title': 'संदेश',
  'messages.newMessage': 'नया संदेश',
  'messages.searchUsers': 'संदेश भेजने के लिए लोग खोजें...',
  'messages.typeMessage': 'संदेश लिखें...',
  'messages.requests': 'संदेश अनुरोध',
  'messages.accept': 'स्वीकार करें',
  'messages.decline': 'अस्वीकार करें',
  'messages.typing': '{{name}} टाइप कर रहे हैं...',
  'messages.attachMedia': 'छवि या वीडियो जोड़ें',
  'messages.edited': 'संपादित',
  'messages.deleted': 'संदेश हटाया गया',
  'messages.unreadCount': '{{count}} अपठित संदेश',

  // Settings
  'settings.title': 'सेटिंग्स',
  'settings.appearance': 'रूप-रंग',
  'settings.theme': 'थीम',
  'settings.themeLight': 'लाइट',
  'settings.themeDark': 'डार्क',
  'settings.themeSystem': 'सिस्टम',
  'settings.language': 'भाषा',
  'settings.fontSize': 'टेक्स्ट आकार',
  'settings.fontSmall': 'छोटा',
  'settings.fontMedium': 'सामान्य',
  'settings.fontLarge': 'बड़ा',
  'settings.accessibility': 'सुलभता',
  'settings.reducedMotion': 'एनीमेशन कम करें',
  'settings.highContrast': 'उच्च कंट्रास्ट',
  'settings.privacy': 'गोपनीयता और सुरक्षा',
  'settings.privateAccount': 'निजी खाता',
  'settings.onlineStatus': 'ऑनलाइन स्थिति दिखाएं',
  'settings.readReceipts': 'पठन रसीद',
  'settings.messageRequests': 'संदेश अनुरोध स्वीकार करें',
  'settings.blockedUsers': 'ब्लॉक किए गए खाते',
  'settings.mutedUsers': 'म्यूट किए गए खाते',
  'settings.notifications': 'सूचनाएं',
  'settings.security': 'सुरक्षा',
  'settings.changePassword': 'पासवर्ड बदलें',
  'settings.twoFactor': 'दो-स्तरीय प्रमाणीकरण',
  'settings.sessions': 'सक्रिय सत्र',
  'settings.exportData': 'मेरा डेटा निर्यात करें',
  'settings.deactivateAccount': 'खाता निष्क्रिय करें',
  'settings.saveChanges': 'बदलाव सहेजें',
  'settings.saved': 'प्राथमिकताएं सहेजी गईं',

  // Empty states
  'empty.problems': 'अभी कोई समस्या पोस्ट नहीं की गई है।',
  'empty.solutions': 'अभी कोई समाधान जमा नहीं किया गया है।',
  'empty.comments': 'अभी कोई टिप्पणी नहीं है। चर्चा शुरू करें।',
  'empty.notifications': 'अभी कोई सूचना नहीं है।',
  'empty.messages': 'अभी कोई बातचीत नहीं है। नया संदेश शुरू करें।',
  'empty.messageHistory': 'बातचीत शुरू करने के लिए नमस्ते कहें।',
  'empty.saved': 'अभी कुछ सहेजा नहीं गया है।',
  'empty.collections': 'सहेजी गई समस्याओं के लिए एक संग्रह बनाएं।',
  'empty.communities': 'कोई समुदाय नहीं मिला।',
  'empty.search': 'आपकी खोज से मेल खाने वाला कोई परिणाम नहीं मिला।',
  'empty.followers': 'अभी कोई फ़ॉलोअर नहीं है।',
  'empty.following': 'अभी किसी को फ़ॉलो नहीं कर रहे हैं।',
  'empty.badges': 'अभी कोई बैज नहीं मिला है।',
  'empty.leaderboard': 'इस अवधि के लिए अभी कोई रैंकिंग दर्ज नहीं है।',

  // Gamification
  'gamification.level': 'स्तर {{level}}',
  'gamification.points': '{{points}} अंक',
  'gamification.streak': '{{days}} दिन की स्ट्रीक',
  'gamification.longestStreak': 'सबसे लंबी स्ट्रीक: {{days}} दिन',
  'gamification.badges': 'बैज',
  'gamification.reputation': 'प्रतिष्ठा',
};

export const messages: Record<Locale, Record<TranslationKey, string>> = {
  en,
  hi,
};

/**
 * Normalizes a language tag (e.g. "hi-IN", "en-US") to a supported locale.
 */
export function normalizeLocale(input?: string | null): Locale {
  if (!input) return DEFAULT_LOCALE;
  const lower = input.trim().toLowerCase();
  return lower.startsWith('hi') ? 'hi' : 'en';
}

/**
 * Reads the active document locale from `<html data-lang>` or `<html lang>`.
 */
export function getDocumentLocale(): Locale {
  if (typeof document === 'undefined') return DEFAULT_LOCALE;
  const root = document.documentElement;
  return normalizeLocale(root.getAttribute('data-lang') ?? root.getAttribute('lang'));
}

/**
 * Sets the active document locale attributes cleanly for accessibility and reactive hooks.
 */
export function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeLocale(locale);
  document.documentElement.setAttribute('lang', normalized);
  document.documentElement.setAttribute('data-lang', normalized);
}

/**
 * Translates a dictionary key with English fallback and optional `{{param}}` interpolation.
 */
export function t(
  key: TranslationKey,
  locale?: Locale,
  params?: Record<string, string | number>,
): string {
  const activeLocale = locale ?? getDocumentLocale();
  const dict = messages[activeLocale] ?? messages.en;
  let template: string = dict[key] ?? messages.en[key] ?? key;

  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      template = template.replaceAll(`{{${paramKey}}}`, String(paramValue));
    }
  }
  return template;
}

/**
 * Lightweight hook returning the active locale and bound translator function.
 * Observes `<html lang>` / `<html data-lang>` automatically when no explicit locale is passed.
 */
export function useTranslation(explicitLocale?: Locale): {
  locale: Locale;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
} {
  const [docLocale, setDocLocale] = useState<Locale>(() => getDocumentLocale());

  useEffect(() => {
    if (explicitLocale || typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return;
    }
    const root = document.documentElement;
    const sync = () => setDocLocale(getDocumentLocale());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['lang', 'data-lang'] });
    return () => observer.disconnect();
  }, [explicitLocale]);

  const locale = explicitLocale ? normalizeLocale(explicitLocale) : docLocale;

  const translate = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => t(key, locale, params),
    [locale],
  );

  return { locale, t: translate };
}
