import { BriefcaseBusiness, IdCard, MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";

import { IconBadge, type Tone } from "@/components/app/kit";
import { LinkedInIcon } from "@/components/icons/linkedin-icon";

const SECTIONS: Array<{ icon: typeof Sparkles; tone: Tone; title: string; text: string }> = [
  { icon: Sparkles, tone: "blue", title: "Content", text: "Posts in your voice, with images, from idea to publication." },
  { icon: BriefcaseBusiness, tone: "green", title: "Jobs", text: "Jobs that match your CV, tailored CVs, letters and interview prep." },
  { icon: MessagesSquare, tone: "violet", title: "Engagement", text: "Comments, replies and notes drafted for you to send." },
  { icon: IdCard, tone: "orange", title: "Profile", text: "An honest score and rewrites that get you found." },
];

function Logo({ size = "lg" }: { size?: "md" | "lg" }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={
          size === "lg"
            ? "flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30"
            : "flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-md shadow-[#2F6BFF]/30"
        }
      >
        <LinkedInIcon className={size === "lg" ? "size-6" : "size-5"} />
      </div>
      <div className="leading-tight">
        <p className="font-heading text-base font-extrabold tracking-tight">LinkedIn AI Assistant</p>
        <p className="text-xs text-muted-foreground">Your personal career assistant</p>
      </div>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-[linear-gradient(140deg,oklch(0.93_0.05_255),oklch(0.94_0.045_295)_55%,oklch(0.95_0.04_175))] p-10 lg:flex lg:flex-col lg:justify-between xl:p-14 dark:bg-[linear-gradient(140deg,oklch(0.27_0.07_262),oklch(0.26_0.07_295)_55%,oklch(0.25_0.05_190))]">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 -end-24 size-[460px] rounded-full bg-white/50 blur-3xl dark:bg-white/5" />
          <div className="absolute -bottom-40 -start-32 size-[420px] rounded-full bg-[#7C5CFF]/15 blur-3xl dark:bg-[#7C5CFF]/10" />
        </div>
        <div className="relative">
          <Logo />
        </div>
        <div className="relative max-w-xl space-y-8">
          <h2 className="font-heading text-4xl leading-[1.1] font-extrabold tracking-tight xl:text-5xl">
            Show up on LinkedIn.
            <br />
            <span className="bg-gradient-to-r from-[#2F6BFF] to-[#7C5CFF] bg-clip-text text-transparent dark:from-[#7FA4FF] dark:to-[#B39DFF]">Land the right job.</span>
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SECTIONS.map((s) => (
              <li key={s.title} className="rounded-[1.375rem] bg-card/80 p-4 shadow-card ring-1 ring-white/70 backdrop-blur-sm dark:bg-white/[0.06] dark:ring-white/10">
                <IconBadge icon={s.icon} tone={s.tone} />
                <p className="mt-3 font-heading text-sm font-bold">{s.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative inline-flex w-fit items-center gap-2 rounded-full bg-card/70 px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-xs dark:bg-white/[0.06]">
          <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-300" aria-hidden /> Nothing is published or sent without your approval.
        </p>
      </aside>
      <main className="flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center lg:hidden">
            <Logo size="md" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
