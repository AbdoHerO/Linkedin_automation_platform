/**
 * The video guide (/guide): a 14-minute walkthrough of every page, French voice-over, Arabic subtitles
 * burned in. The MP4 is not in the repository (too large for git): it lives in the app's persistent storage
 * at storage/guide/tutorial.mp4 and is streamed by /api/guide/video. See docs/DEPLOYMENT.md § 6.
 */
export interface GuideChapter {
  /** Seconds from the start of the video. */
  start: number;
  title: string;
  titleAr: string;
  route: string | null;
}

export const GUIDE_VIDEO = {
  src: "/api/guide/video",
  poster: "/video-guide/poster.jpg",
  captionsFr: "/video-guide/captions-fr.vtt",
  durationSeconds: 863,
} as const;

export const GUIDE_CHAPTERS: GuideChapter[] = [
  { start: 0, title: "Introduction", titleAr: "مقدمة", route: null },
  { start: 39.1, title: "Première connexion", titleAr: "أول دخول", route: "/setup" },
  { start: 80.9, title: "L'interface", titleAr: "الواجهة", route: "/overview" },
  { start: 111.2, title: "Connecter LinkedIn", titleAr: "ربط LinkedIn", route: "/integrations" },
  { start: 163.3, title: "Votre profil de voix", titleAr: "ملف صوتك", route: "/profile/voice" },
  { start: 196.4, title: "La Story bank", titleAr: "بنك القصص", route: "/profile/facts" },
  { start: 221.0, title: "Le tableau de bord", titleAr: "لوحة القيادة", route: "/overview" },
  { start: 255.0, title: "AI Content Studio", titleAr: "استوديو المحتوى", route: "/studio" },
  { start: 293.6, title: "L'éditeur de post", titleAr: "محرّر المنشور", route: "/studio" },
  { start: 353.2, title: "Hook extractor", titleAr: "مُستخرج الافتتاحيات", route: "/studio/hooks" },
  { start: 374.4, title: "Approval Center", titleAr: "مركز الموافقات", route: "/approvals" },
  { start: 406.2, title: "La publication", titleAr: "النشر", route: "/publishing" },
  { start: 444.8, title: "Content Planner", titleAr: "مُخطِّط المحتوى", route: "/planner" },
  { start: 482.7, title: "Le calendrier", titleAr: "التقويم", route: "/calendar" },
  { start: 504.1, title: "Les automatisations", titleAr: "الأتمتة", route: "/automations" },
  { start: 557.4, title: "Carousel Studio", titleAr: "استوديو الكاروسيل", route: "/carousels" },
  { start: 588.0, title: "Repurposing", titleAr: "إعادة توظيف المحتوى", route: "/repurpose" },
  { start: 616.0, title: "Profile Optimizer", titleAr: "مُحسّن الملف الشخصي", route: "/profile" },
  { start: 640.5, title: "Comments & Replies", titleAr: "التعليقات والردود", route: "/engagement" },
  { start: 676.3, title: "Inbox Assistant", titleAr: "مساعد الرسائل", route: "/engagement/messages" },
  { start: 713.4, title: "Leads & CRM", titleAr: "العملاء المحتملون", route: "/engagement/people" },
  { start: 739.8, title: "Engagement Monitor", titleAr: "مراقب التفاعل", route: "/engagement/people" },
  { start: 763.4, title: "Analytics", titleAr: "التحليلات", route: "/analytics" },
  { start: 802.2, title: "Les paramètres", titleAr: "الإعدادات", route: "/settings" },
  { start: 843.1, title: "Votre routine", titleAr: "روتينك", route: null },
];

export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
