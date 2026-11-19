/**
 * Serializable view models passed from the engagement Server Components to client components
 * (Date → ISO string, JSON columns → typed fields). Types only.
 */

export interface DetectorView {
  humanScore: number;
  verdict: string;
  weakest: string | null;
  checks: Array<{ name: string; score: number; detail: string; applicable: boolean }>;
  disclaimer?: string;
}

export interface FlagView {
  name: string;
  fix: string;
}

export interface NeedsInputView {
  placeholder: string;
  question: string;
}

export interface CommentOptionView {
  type: string;
  text: string;
  reason: string;
  humanScore: number | null;
  detector: DetectorView | null;
  flags: FlagView[];
}

export interface CommentDraftView {
  id: string;
  status: string;
  createdAt: string;
  mode: "single" | "batch" | "follow_up";
  language: string;
  isFollowUp: boolean;
  depth: number;
  authorName: string | null;
  authorRole: string | null;
  postUrl: string | null;
  postUrn: string | null;
  postText: string;
  summary: string | null;
  closingQuestion: string | null;
  gap: string | null;
  skipSuggestion: string | null;
  recommendedIndex: number;
  recommendationReason: string | null;
  options: CommentOptionView[];
  selectedIndex: number | null;
  selectedText: string | null;
  commentType: string | null;
  humanScore: number | null;
  needsInput: NeedsInputView[];
  notes: string[];
  authorReply: string | null;
  replierName: string | null;
  shouldFollowUp: boolean | null;
  followUpSkipReason: string | null;
  batchId: string | null;
  postNumber: number | null;
  alreadyThisWeek: number;
  postedThisWeek: number;
  duplicateInBatch: boolean;
  approval: { id: string; status: string } | null;
  publishedCommentUrn: string | null;
  followUps: CommentDraftView[];
}

export interface CommentPublishingView {
  available: boolean;
  message: string | null;
}

export interface ReplySuggestionView {
  text: string;
  angle: string;
  humanScore: number | null;
  detector: DetectorView | null;
}

export interface ReplyDraftView {
  id: string;
  bucket: string;
  priority: number;
  status: string;
  commenterName: string;
  commenterRole: string | null;
  commentText: string;
  suggestions: ReplySuggestionView[];
  selectedText: string | null;
  followUpSuggestion: string | null;
  why: string | null;
  quote: string | null;
  skipReason: string | null;
  duplicateOf: number | null;
  injectionSuspected: boolean;
  returning: boolean;
  likeOnly: boolean;
  untriaged: boolean;
  language: string;
  lead: { id: string; fullName: string } | null;
}

export interface ConversationView {
  id: string;
  batchId: string;
  status: string;
  bucket: string | null;
  priority: number;
  participantName: string;
  participantRole: string | null;
  rawText: string;
  summary: string | null;
  suggestedReply: string | null;
  sequenceTells: string[];
  followUpAt: string | null;
  why: string | null;
  replyKind: string | null;
  leadSignal: string | null;
  injectionSuspected: boolean;
  replyDetector: DetectorView | null;
  language: string;
  lead: { id: string; fullName: string } | null;
}

export interface MessageDraftView {
  id: string;
  status: string;
  createdAt: string;
  recipientName: string;
  recipientRole: string | null;
  recipientCompany: string | null;
  reason: string;
  goal: string | null;
  purpose: string;
  inviteNote: string;
  firstMessage: string;
  followUp1: string;
  followUp2: string;
  language: string;
  reasonWarning: string | null;
  inviteMeta: { regenerated: boolean; trimmed: boolean } | null;
  detectors: Partial<Record<"inviteNote" | "firstMessage" | "followUp1" | "followUp2", DetectorView>>;
  needsInput: NeedsInputView[];
  notes: string[];
  lead: { id: string; fullName: string } | null;
}

export interface HookTemplateView {
  id: string;
  createdAt: string;
  sourceText: string;
  sourceUrl: string | null;
  formulaRef: string | null;
  formulaName: string;
  template: string;
  language: string;
  confidence: number | null;
  secondary: { ref: string; confidence: number } | null;
  hookLines: string | null;
  structure: Array<{ section: string; role: string }>;
  closePattern: string | null;
  devices: string[];
  whyItWorks: string | null;
  slots: Array<{ slot: string; fill: string }>;
  cautions: string[];
  notes: string[];
  sourceDetector: DetectorView | null;
  sourceFlags: FlagView[];
}
