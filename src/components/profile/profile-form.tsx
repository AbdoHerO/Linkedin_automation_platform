"use client";

import { CharCount } from "@/components/app/form-controls";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProfileField } from "@/services/profile";

/** Mirrors PROFILE_FIELD_LIMITS in services/profile.ts (server-only module, so not importable here). */
const INPUT_MAX: Record<ProfileField, number> = {
  linkedinProfileUrl: 300,
  headline: 400,
  about: 4000,
  currentRole: 5000,
  experience: 15000,
  featured: 4000,
  banner: 1000,
  photoNotes: 1000,
  skills: 4000,
  recommendations: 10000,
  activityNotes: 3000,
  contactInfo: 1000,
  positioning: 1000,
  targetAudience: 1000,
  brandGoals: 2000,
};

interface SectionDef {
  field: ProfileField;
  label: string;
  /** Shown inside the empty field: what to paste or describe. */
  placeholder: string;
  /** LinkedIn's own limit, shown as a counter. */
  limit?: number;
  rows?: number;
  input?: boolean;
  wide?: boolean;
}

const GROUPS: Array<{ title: string; sections: SectionDef[] }> = [
  {
    title: "Top card",
    sections: [
      { field: "headline", label: "Headline", placeholder: "Exactly as it appears under your name", limit: 220, rows: 2, wide: true },
      { field: "linkedinProfileUrl", label: "Profile URL", placeholder: "https://www.linkedin.com/in/yourname (optional, never fetched)", input: true, wide: true },
      { field: "banner", label: "Banner", placeholder: "Describe it: default blue gradient, a stock skyline, what it says…", rows: 2 },
      { field: "photoNotes", label: "Photo", placeholder: "How recent, how much of the frame your face fills, background…", rows: 2 },
    ],
  },
  {
    title: "About",
    sections: [{ field: "about", label: "About", placeholder: "Paste the whole section. The first two lines matter most.", limit: 2600, rows: 8, wide: true }],
  },
  {
    title: "Experience",
    sections: [
      { field: "currentRole", label: "Current role", placeholder: "Title, company, dates and the description as written", rows: 5, wide: true },
      { field: "experience", label: "Previous experience", placeholder: "The last two roles in full; older ones can be one line each", rows: 6, wide: true },
    ],
  },
  {
    title: "Featured, skills and proof",
    sections: [
      { field: "featured", label: "Featured", placeholder: "What is pinned now (or \"empty\")", rows: 3 },
      { field: "skills", label: "Skills", placeholder: "Your listed skills, top three first", rows: 3 },
      { field: "recommendations", label: "Recommendations", placeholder: "How many, how recent, what they say", rows: 3 },
      { field: "activityNotes", label: "Recent activity", placeholder: "When you last posted or commented, and how often", rows: 3 },
      { field: "contactInfo", label: "Contact info", placeholder: "Custom URL, email or booking link, other handles", rows: 2, wide: true },
    ],
  },
  {
    title: "Positioning and goals",
    sections: [
      { field: "positioning", label: "Positioning", placeholder: "What you want to be known for, in your words", rows: 2, wide: true },
      { field: "targetAudience", label: "Target audience", placeholder: "Who should message you after reading the profile", rows: 2 },
      { field: "brandGoals", label: "Goal", placeholder: "Clients, job seeking or authority, plus anything specific", rows: 2 },
    ],
  },
];

export function ProfileForm({
  values,
  onChange,
  dir,
}: {
  values: Record<ProfileField, string>;
  onChange: (field: ProfileField, value: string) => void;
  dir: "ltr" | "rtl" | "auto";
}) {
  return (
    <div className="space-y-6">
      {GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title} className="space-y-3">
          <h3 className="font-heading text-sm font-bold tracking-tight text-muted-foreground">{group.title}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {group.sections.map((section) => (
              <div key={section.field} className={section.wide ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`profile-${section.field}`}>{section.label}</Label>
                  {section.limit ? <CharCount value={values[section.field]} max={section.limit} /> : null}
                </div>
                {section.input ? (
                  <Input
                    id={`profile-${section.field}`}
                    value={values[section.field]}
                    placeholder={section.placeholder}
                    maxLength={INPUT_MAX[section.field]}
                    onChange={(e) => onChange(section.field, e.target.value)}
                  />
                ) : (
                  <Textarea
                    id={`profile-${section.field}`}
                    dir={dir}
                    className="content-text"
                    rows={section.rows ?? 3}
                    value={values[section.field]}
                    placeholder={section.placeholder}
                    maxLength={INPUT_MAX[section.field]}
                    onChange={(e) => onChange(section.field, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
