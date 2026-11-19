"use client";

import { CharCount } from "@/components/app/form-controls";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
  description: string;
  placeholder?: string;
  /** LinkedIn's own limit, shown as a counter. */
  limit?: number;
  rows?: number;
  input?: boolean;
}

const GROUPS: Array<{ title: string; description: string; sections: SectionDef[] }> = [
  {
    title: "Top card",
    description: "What people see in the first four seconds.",
    sections: [
      { field: "headline", label: "Headline", description: "Exactly as it appears under your name.", limit: 220, rows: 2 },
      { field: "linkedinProfileUrl", label: "Profile URL", description: "Optional. Used only to check for a custom URL; never fetched.", placeholder: "https://www.linkedin.com/in/yourname", input: true },
      { field: "banner", label: "Banner", description: "Describe it: default blue gradient, a stock skyline, or what it says.", rows: 2 },
      { field: "photoNotes", label: "Photo", description: "Describe it: how recent, how much of the frame your face fills, background.", rows: 2 },
    ],
  },
  {
    title: "About",
    description: "Paste the whole section; the first two lines matter most.",
    sections: [{ field: "about", label: "About", description: "Everything after line 2 hides behind \"see more\" on mobile.", limit: 2600, rows: 8 }],
  },
  {
    title: "Experience",
    description: "Your current role and the last two previous roles.",
    sections: [
      { field: "currentRole", label: "Current role", description: "Title, company, dates and the description as written.", rows: 5 },
      { field: "experience", label: "Previous experience", description: "The last two roles in full; older ones can be one line each.", rows: 6 },
    ],
  },
  {
    title: "Featured, skills and proof",
    description: "The parts a rewrite can plan but not create for you.",
    sections: [
      { field: "featured", label: "Featured", description: "What is pinned now (or \"empty\").", rows: 3 },
      { field: "skills", label: "Skills", description: "Your listed skills, top three first.", rows: 3 },
      { field: "recommendations", label: "Recommendations", description: "How many, how recent, and what they say.", rows: 3 },
      { field: "activityNotes", label: "Recent activity", description: "When you last posted or commented, and how often.", rows: 2 },
      { field: "contactInfo", label: "Contact info", description: "Custom URL, email or booking link, other handles.", rows: 2 },
    ],
  },
  {
    title: "Positioning and goals",
    description: "Guides the rewrites. Featured and the call to action change with the goal.",
    sections: [
      { field: "positioning", label: "Positioning", description: "What you want to be known for, in your words.", rows: 2 },
      { field: "targetAudience", label: "Target audience", description: "Who should message you after reading the profile.", rows: 2 },
      { field: "brandGoals", label: "Goal", description: "Clients, job seeking or authority, plus anything specific.", rows: 2 },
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
    <div className="space-y-4">
      {GROUPS.map((group) => (
        <Card key={group.title}>
          <CardHeader>
            <CardTitle>{group.title}</CardTitle>
            <CardDescription>{group.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              {group.sections.map((section) => (
                <Field key={section.field}>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor={`profile-${section.field}`}>{section.label}</FieldLabel>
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
                  <FieldDescription>{section.description}</FieldDescription>
                </Field>
              ))}
            </FieldGroup>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
