import { getSupabaseClient } from '@/lib/supabase';
import { fail, ok, type ServiceResult } from './errors';

export type TutorialCategory =
  | 'getting_started'
  | 'posts_content'
  | 'solutions_community'
  | 'social'
  | 'safety_security'
  | 'additional';

export interface TutorialStep {
  title_en: string;
  title_hi: string;
  body_en: string;
  body_hi: string;
  highlight?: string;
}

export interface HelpTutorial {
  id: string;
  category: TutorialCategory;
  title_en: string;
  title_hi: string;
  summary_en: string;
  summary_hi: string;
  icon_name: string;
  try_route: string | null;
  try_label_en: string | null;
  try_label_hi: string | null;
  steps: TutorialStep[];
  sort_order: number;
  is_published: boolean;
  is_builtin?: boolean;
}

export const TUTORIAL_CATEGORIES: ReadonlyArray<{
  key: TutorialCategory;
  label_en: string;
  label_hi: string;
}> = [
  { key: 'getting_started', label_en: 'Getting Started', label_hi: 'शुरुआत करें' },
  { key: 'posts_content', label_en: 'Posts & Content', label_hi: 'पोस्ट और कंटेंट' },
  { key: 'solutions_community', label_en: 'Solutions & Community', label_hi: 'समाधान और कम्युनिटी' },
  { key: 'social', label_en: 'Social Features', label_hi: 'सोशल फीचर्स' },
  { key: 'safety_security', label_en: 'Safety & Security', label_hi: 'सुरक्षा और प्राइवेसी' },
  { key: 'additional', label_en: 'Additional Features', label_hi: 'अन्य फीचर्स' },
];

export const BUILTIN_TUTORIALS: HelpTutorial[] = [
  {
    id: 'builtin-getting-started-account',
    category: 'getting_started',
    title_en: 'Create Account & Complete Profile',
    title_hi: 'अकाउंट बनाएं और प्रोफाइल पूरी करें',
    summary_en: 'Set up your username, photo, bio, and privacy controls in minutes.',
    summary_hi: 'अपना यूजरनेम, फोटो, बायो और प्राइवेसी कुछ ही मिनटों में सेट करें।',
    icon_name: 'user',
    try_route: '/settings/profile',
    try_label_en: 'Edit Profile',
    try_label_hi: 'प्रोफाइल एडिट करें',
    sort_order: 1,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Sign up or log in',
        title_hi: 'साइन अप या लॉग इन करें',
        body_en: 'Open Register to create a free account with your email and password, or use Google Sign-In if enabled.',
        body_hi: 'Register पर जाकर ईमेल और पासवर्ड से अपना फ्री अकाउंट बनाएं, या उपलब्ध होने पर Google से लॉग इन करें।',
        highlight: 'Get Started / Register',
      },
      {
        title_en: 'Update username, photo & bio',
        title_hi: 'यूजरनेम, फोटो और बायो बदलें',
        body_en: 'Go to your Profile, tap "Edit Profile", upload a clear profile photo and cover image, choose your unique @username, and save.',
        body_hi: 'Profile में जाकर "Edit Profile" पर टैप करें, अपनी फोटो और कवर इमेज लगाएं, अपना @username चुनें और Save करें।',
        highlight: 'Edit Profile → Save',
      },
      {
        title_en: 'Manage privacy & settings',
        title_hi: 'प्राइवेसी और सेटिंग्स मैनेज करें',
        body_en: 'In Settings you can control profile visibility, notifications, Web Push alerts, blocked users, and download the app.',
        body_hi: 'Settings में आप प्रोफाइल प्राइवेसी, नोटिफिकेशन, Web Push अलर्ट, ब्लॉक किए गए यूजर और Download App मैनेज कर सकते हैं।',
        highlight: 'Settings',
      },
    ],
  },
  {
    id: 'builtin-posts-create',
    category: 'posts_content',
    title_en: 'Create Posts, Images, Questions & Polls',
    title_hi: 'पोस्ट, इमेज, सवाल और पोल कैसे बनाएं',
    summary_en: 'Use the central (+) button to publish problems, questions, image galleries, or polls.',
    summary_hi: 'बीच वाले (+) बटन से समस्या, सवाल, इमेज या पोल आसानी से पोस्ट करें।',
    icon_name: 'plus',
    try_route: '/problems/create',
    try_label_en: 'Create Post',
    try_label_hi: 'पोस्ट बनाएं',
    sort_order: 2,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Tap the central (+) Create button',
        title_hi: 'बीच वाला (+) बटन दबाएं',
        body_en: 'From anywhere in the app, tap the raised blue (+) button on the bottom bar to open the Create menu.',
        body_hi: 'ऐप में कहीं से भी नीचे दिए गए नीले (+) बटन पर टैप करके Create मेनू खोलें।',
        highlight: 'Central (+) Button',
      },
      {
        title_en: 'Add title, description, hashtags & images',
        title_hi: 'टाइटल, विवरण, हैशटैग और फोटो जोड़ें',
        body_en: 'Write a clear title and helpful description. Use #hashtags for discovery and upload JPEG, PNG, or WebP images directly.',
        body_hi: 'साफ टाइटल और पूरा विवरण लिखें। खोज में आने के लिए #hashtags जोड़ें और अपनी फोटो अपलोड करें।',
        highlight: 'Upload Images / #hashtags',
      },
      {
        title_en: 'Create a Question or Poll',
        title_hi: 'सवाल या पोल बनाएं',
        body_en: 'Choose Question when asking for answers, or toggle Poll to add voting options with live percentages.',
        body_hi: 'जवाब मांगने के लिए Question चुनें या वोटिंग के लिए Poll विकल्प जोड़ें।',
        highlight: 'Publish',
      },
      {
        title_en: 'Edit or delete your posts anytime',
        title_hi: 'अपनी पोस्ट कभी भी एडिट या डिलीट करें',
        body_en: 'Open your own post and use the three-dot menu to Edit or Delete it. Unfinished posts can be saved in Drafts.',
        body_hi: 'अपनी पोस्ट खोलें और तीन-डॉट मेनू से उसे Edit या Delete करें। अधूरी पोस्ट Drafts में सेव कर सकते हैं।',
        highlight: '⋮ Three-dot menu',
      },
    ],
  },
  {
    id: 'builtin-solutions-community',
    category: 'solutions_community',
    title_en: 'Submit Solutions, Comments & Earn Reputation',
    title_hi: 'समाधान दें, कमेंट करें और रेप्युटेशन कमाएं',
    summary_en: 'Help others solve real problems, reply in threads, repost useful ideas, and grow your score.',
    summary_hi: 'लोगों की समस्याएं सुलझाएं, कमेंट/रिप्लाई करें और रेप्युटेशन पॉइंट्स बढ़ाएं।',
    icon_name: 'lightbulb',
    try_route: '/explore',
    try_label_en: 'Explore Problems',
    try_label_hi: 'समस्याएं देखें',
    sort_order: 3,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Open a problem & submit a solution',
        title_hi: 'किसी समस्या को खोलें और समाधान लिखें',
        body_en: 'Tap any post title to open the full problem page. Scroll to Solutions and write your step-by-step answer.',
        body_hi: 'किसी भी पोस्ट टाइटल पर टैप करके पूरा पेज खोलें। नीचे जाकर अपना समाधान लिखें और Submit करें।',
        highlight: 'Submit Solution',
      },
      {
        title_en: 'Comment, reply, like & repost',
        title_hi: 'कमेंट, रिप्लाई, लाइक और रीपोस्ट करें',
        body_en: 'Use the Like, Comment, Repost, and Share buttons on any post or solution. You can reply directly to comments.',
        body_hi: 'किसी भी पोस्ट या समाधान पर Like, Comment, Repost और Share बटन का उपयोग करें। कमेंट पर सीधे Reply भी कर सकते हैं।',
        highlight: 'Like / Comment / Repost',
      },
      {
        title_en: 'How reputation points work',
        title_hi: 'रेप्युटेशन पॉइंट्स कैसे मिलते हैं',
        body_en: 'You earn reputation when other users like your solutions, mark your answer as Accepted, or when you contribute consistently.',
        body_hi: 'जब दूसरे यूजर आपके समाधान को पसंद करते हैं या उसे Accepted मार्क करते हैं, तो आपका रेप्युटेशन स्कोर बढ़ता है।',
        highlight: 'Leaderboard / Reputation',
      },
    ],
  },
  {
    id: 'builtin-social-features',
    category: 'social',
    title_en: 'Search, Follow, Messages & Notifications',
    title_hi: 'खोजें, फॉलो करें, मैसेज और नोटिफिकेशन',
    summary_en: 'Connect with people, send private encrypted messages, and stay updated in real time.',
    summary_hi: 'नए लोगों से जुड़ें, प्राइवेट मैसेज भेजें और रियल-टाइम अपडेट पाएं।',
    icon_name: 'message',
    try_route: '/messages',
    try_label_en: 'Open Messages',
    try_label_hi: 'मैसेज खोलें',
    sort_order: 4,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Search users, posts & topics',
        title_hi: 'यूजर, पोस्ट और टॉपिक खोजें',
        body_en: 'Tap the Search icon in the top header (or press Ctrl+K on desktop) to find users, @usernames, hashtags, and problems.',
        body_hi: 'ऊपर दिए गए Search आइकन पर टैप करें (या डेस्कटॉप पर Ctrl+K दबाएं) और यूजर, पोस्ट या हैशटैग खोजें।',
        highlight: 'Search Icon / Ctrl+K',
      },
      {
        title_en: 'Follow users & view profiles',
        title_hi: 'यूजर को फॉलो करें और प्रोफाइल देखें',
        body_en: 'Tap any username or avatar to visit their Profile, see their posts, solutions, badges, and click Follow/Following.',
        body_hi: 'किसी के नाम या फोटो पर टैप करके उनकी Profile देखें और Follow या Unfollow करें।',
        highlight: 'Follow',
      },
      {
        title_en: 'Direct Messages & Notifications',
        title_hi: 'डायरेक्ट मैसेज और नोटिफिकेशन',
        body_en: 'Open Messages from the bottom bar to chat privately. Check the bell icon for likes, comments, replies, and new followers.',
        body_hi: 'नीचे बार से Messages खोलकर प्राइवेट चैट करें। घंटी आइकन पर टैप करके सभी नए नोटिफिकेशन देखें।',
        highlight: 'Messages / Bell Icon',
      },
    ],
  },
  {
    id: 'builtin-safety-security',
    category: 'safety_security',
    title_en: 'Report, Block, Security & Encryption',
    title_hi: 'रिपोर्ट, ब्लॉक, सुरक्षा और एन्क्रिप्शन',
    summary_en: 'Keep your account and community safe with reporting, blocking, and privacy controls.',
    summary_hi: 'रिपोर्ट, ब्लॉक और प्राइवेसी सेटिंग्स से खुद को और कम्युनिटी को सुरक्षित रखें।',
    icon_name: 'shield',
    try_route: '/my-reports',
    try_label_en: 'My Reports',
    try_label_hi: 'मेरी रिपोर्ट्स',
    sort_order: 5,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Report a user, post, or comment',
        title_hi: 'यूजर, पोस्ट या कमेंट की रिपोर्ट करें',
        body_en: 'Open the three-dot menu on any profile, post, or comment and tap Report. Choose a reason to get a unique tracking Report ID.',
        body_hi: 'किसी भी प्रोफाइल, पोस्ट या कमेंट के तीन-डॉट मेनू से Report चुनें। कारण चुनने पर आपको एक यूनिक Report ID मिलेगी।',
        highlight: '⋮ → Report',
      },
      {
        title_en: 'Block users & manage security',
        title_hi: 'यूजर को ब्लॉक करें और सुरक्षा सेट करें',
        body_en: 'Visit any user profile menu to Block or Mute them. In Settings you can review active sessions, change your password, and enable 2FA.',
        body_hi: 'किसी भी प्रोफाइल मेनू से उसे Block या Mute करें। Settings में पासवर्ड, एक्टिव सेशन और 2FA मैनेज करें।',
        highlight: 'Block / Security Settings',
      },
      {
        title_en: 'Private messaging & guidelines',
        title_hi: 'प्राइवेट मैसेजिंग और कम्युनिटी नियम',
        body_en: 'Direct messages use client-side encryption keys where available so private conversations stay private. Follow Community Guidelines to keep Crowd Solve respectful.',
        body_hi: 'उपलब्ध होने पर डायरेक्ट मैसेज एन्क्रिप्टेड रहते हैं ताकि आपकी बातचीत सुरक्षित रहे। हमेशा Community Guidelines का पालन करें।',
        highlight: 'Guidelines',
      },
    ],
  },
  {
    id: 'builtin-additional-features',
    category: 'additional',
    title_en: 'Feed Modes, Stream, Verified Badge & Saved',
    title_hi: 'फीड मोड, स्ट्रीम, वेरिफाइड बैज और सेव्ड पोस्ट',
    summary_en: 'Get the most out of For You, Following, Stream, Verified Badges, and Bookmark Collections.',
    summary_hi: 'For You, Following, Stream, वेरिफाइड बैज और Bookmark Collections का सही इस्तेमाल सीखें।',
    icon_name: 'sparkles',
    try_route: '/saved',
    try_label_en: 'Open Saved',
    try_label_hi: 'सेव्ड पोस्ट देखें',
    sort_order: 6,
    is_published: true,
    is_builtin: true,
    steps: [
      {
        title_en: 'Home Feed vs Stream',
        title_hi: 'होम फीड बनाम स्ट्रीम',
        body_en: 'Home offers For You, Following, Trending, and Latest filters plus category pills. Stream shows all posts in a smooth vertical swipe view.',
        body_hi: 'Home पर For You, Following, Trending और Latest फिल्टर मिलते हैं। Stream पर सभी पोस्ट वर्टिकल स्वाइप में दिखती हैं।',
        highlight: 'Home / Stream',
      },
      {
        title_en: 'Verified Badge meaning',
        title_hi: 'वेरिफाइड बैज का मतलब',
        body_en: 'Official verified badges are manually granted by the Crowd Solve administrator to authentic, trusted accounts — never automatically.',
        body_hi: 'वेरिफाइड बैज केवल एडमिन द्वारा जांचे गए भरोसेमंद अकाउंट्स को मैन्युअली दिया जाता है।',
        highlight: 'Official Badge',
      },
      {
        title_en: 'Saved Posts, Drafts & Activity Calendar',
        title_hi: 'सेव्ड पोस्ट, ड्राफ्ट्स और एक्टिविटी कैलेंडर',
        body_en: 'Bookmark posts into custom Collections under Saved. Open your Profile to view your daily Activity Time Calendar in hours, minutes, and seconds.',
        body_hi: 'पोस्ट को Collections में सेव करें। अपनी Profile में Activity Time Calendar पर क्लिक करके जानें कि आप किस दिन कितनी देर ऐप पर रहे।',
        highlight: 'Saved / Activity Calendar',
      },
    ],
  },
];

export const HELP_FAQS: ReadonlyArray<{
  q_en: string;
  q_hi: string;
  a_en: string;
  a_hi: string;
}> = [
  {
    q_en: 'How do I install Crowd Solve on my phone?',
    q_hi: 'मैं अपने फोन में Crowd Solve ऐप कैसे डाउनलोड करूँ?',
    a_en: 'Tap the Download App button in your Profile or Settings (or the popup banner). On iPhone Safari, tap Share → "Add to Home Screen".',
    a_hi: 'अपनी Profile या Settings में Download App बटन दबाएं (या नीचे दिखने वाले पॉपअप पर)। iPhone Safari में Share → "Add to Home Screen" चुनें।',
  },
  {
    q_en: 'Why do I not see any stories on Home?',
    q_hi: 'मुझे Home पर कोई स्टोरी क्यों नहीं दिख रही है?',
    a_en: 'Stories only appear from people you follow who have posted a 24-hour image story. Tap Add Story to share your own!',
    a_hi: 'सिर्फ उन्हीं लोगों की स्टोरी दिखती है जिन्हें आप फॉलो करते हैं और जिन्होंने पिछले 24 घंटों में स्टोरी डाली हो। खुद की स्टोरी डालने के लिए Add Story दबाएं।',
  },
  {
    q_en: 'How do I get notified for likes and messages?',
    q_hi: 'मुझे लाइक और मैसेज के नोटिफिकेशन कैसे मिलेंगे?',
    a_en: 'Go to Settings → Web Push Notifications and tap "Enable Push" to allow instant browser alerts on mobile and desktop.',
    a_hi: 'Settings → Web Push Notifications में जाकर "Enable Push" दबाएं ताकि तुरंत ब्राउज़र अलर्ट मिल सकें।',
  },
  {
    q_en: 'How do I track a report I submitted?',
    q_hi: 'मैंने जो रिपोर्ट की है उसका स्टेटस कैसे देखूं?',
    a_en: 'Open Settings → Track My Reports (or visit /my-reports) and search using your unique Report ID.',
    a_hi: 'Settings → Track My Reports (या /my-reports) खोलें और अपनी Report ID से स्टेटस चेक करें।',
  },
];

export const helpGuideService = {
  async listTutorials(includeUnpublished = false): Promise<ServiceResult<HelpTutorial[]>> {
    const client = getSupabaseClient();
    if (!client) return ok(BUILTIN_TUTORIALS);
    try {
      const query = (
        client as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              order: (col: string, opts?: { ascending?: boolean }) => Promise<{
                data: HelpTutorial[] | null;
                error: { message: string } | null;
              }>;
              eq: (col: string, val: unknown) => {
                order: (col: string, opts?: { ascending?: boolean }) => Promise<{
                  data: HelpTutorial[] | null;
                  error: { message: string } | null;
                }>;
              };
            };
          };
        }
      )
        .from('help_tutorials')
        .select('*');

      const res = includeUnpublished
        ? await query.order('sort_order', { ascending: true })
        : await query.eq('is_published', true).order('sort_order', { ascending: true });

      if (res.error) return ok(BUILTIN_TUTORIALS);
      if (!res.data || res.data.length === 0) return ok(BUILTIN_TUTORIALS);
      return ok(res.data);
    } catch {
      return ok(BUILTIN_TUTORIALS);
    }
  },

  async listDbTutorialsForAdmin(): Promise<ServiceResult<HelpTutorial[]>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    try {
      const { data, error } = await (
        client as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              order: (col: string, opts?: { ascending?: boolean }) => Promise<{
                data: HelpTutorial[] | null;
                error: { message: string } | null;
              }>;
            };
          };
        }
      )
        .from('help_tutorials')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) return fail(error.message, 'DB_ERROR');
      return ok(data ?? []);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Failed to load tutorials.', 'NETWORK_ERROR');
    }
  },

  async upsertTutorial(
    payload: Omit<HelpTutorial, 'id' | 'is_builtin'> & { id?: string },
  ): Promise<ServiceResult<HelpTutorial>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    try {
      const table = (
        client as unknown as {
          from: (t: string) => {
            insert: (row: unknown) => {
              select: () => { single: () => Promise<{ data: HelpTutorial | null; error: { message: string } | null }> };
            };
            update: (row: unknown) => {
              eq: (col: string, val: string) => {
                select: () => { single: () => Promise<{ data: HelpTutorial | null; error: { message: string } | null }> };
              };
            };
          };
        }
      ).from('help_tutorials');

      const row = {
        category: payload.category,
        title_en: payload.title_en.trim(),
        title_hi: payload.title_hi.trim(),
        summary_en: payload.summary_en.trim(),
        summary_hi: payload.summary_hi.trim(),
        icon_name: payload.icon_name || 'book',
        try_route: payload.try_route?.trim() || null,
        try_label_en: payload.try_label_en?.trim() || null,
        try_label_hi: payload.try_label_hi?.trim() || null,
        steps: payload.steps,
        sort_order: Number(payload.sort_order) || 0,
        is_published: Boolean(payload.is_published),
        updated_at: new Date().toISOString(),
      };

      const { data, error } = payload.id
        ? await table.update(row).eq('id', payload.id).select().single()
        : await table.insert(row).select().single();

      if (error || !data) return fail(error?.message || 'Could not save tutorial.', 'DB_ERROR');
      return ok(data);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Save failed.', 'NETWORK_ERROR');
    }
  },

  async deleteTutorial(id: string): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    try {
      const { error } = await (
        client as unknown as {
          from: (t: string) => {
            delete: () => {
              eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
            };
          };
        }
      )
        .from('help_tutorials')
        .delete()
        .eq('id', id);
      if (error) return fail(error.message, 'DB_ERROR');
      return ok(true);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Delete failed.', 'NETWORK_ERROR');
    }
  },
};
