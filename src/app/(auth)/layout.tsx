import { BriefcaseBusiness, IdCard, MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";

import { LinkedInIcon } from "@/components/icons/linkedin-icon";

const SECTIONS = [
  { icon: Sparkles, title: "Content", text: "Posts in your voice, with images, from idea to publication." },
  { icon: BriefcaseBusiness, title: "Jobs", text: "Jobs that match your CV, tailored CVs, letters and interview prep." },
  { icon: MessagesSquare, title: "Engagement", text: "Comments, replies and notes drafted for you to send." },
  { icon: IdCard, title: "Profile", text: "An honest score and rewrites that get you found." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-[oklch(0.2_0.06_266)] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 -right-32 size-[520px] rounded-full bg-[radial-gradient(circle,oklch(0.6_0.2_262/0.55),transparent_65%)]" />
          <div className="absolute -bottom-48 -left-40 size-[560px] rounded-full bg-[radial-gradient(circle,oklch(0.65_0.16_220/0.35),transparent_65%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:28px_28px]" />
        </div>
        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0A66C2] to-[oklch(0.55_0.22_280)] shadow-lg shadow-black/30">
            <LinkedInIcon className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="font-semibold tracking-tight">LinkedIn AI Assistant</p>
            <p className="text-xs text-white/60">Your personal career assistant</p>
          </div>
        </div>
        <div className="relative max-w-lg space-y-8">
          <h2 className="text-4xl leading-[1.1] font-semibold tracking-tight xl:text-5xl">
            Show up on LinkedIn.
            <br />
            <span className="bg-gradient-to-r from-sky-300 to-indigo-300 bg-clip-text text-transparent">Land the right job.</span>
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {SECTIONS.map((s) => (
              <li key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm">
                <s.icon className="size-5 text-sky-300" />
                <p className="mt-3 text-sm font-semibold">{s.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/65">{s.text}</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-white/60">
          <ShieldCheck className="size-4 text-emerald-300" /> Nothing is published or sent without your approval.
        </p>
      </aside>
      <main className="flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-center gap-2.5 lg:hidden">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0A66C2] to-[oklch(0.55_0.22_280)] text-white shadow-md shadow-[#0A66C2]/30">
              <LinkedInIcon className="size-5" />
            </div>
            <div className="leading-tight">
              <p className="font-semibold tracking-tight">LinkedIn AI Assistant</p>
              <p className="text-xs text-muted-foreground">Your personal career assistant</p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
