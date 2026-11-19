import { LinkedInIcon } from "@/components/icons/linkedin-icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[#0A66C2] text-white">
            <LinkedInIcon className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="font-semibold">LinkedIn AI Automation Assistant</p>
            <p className="text-xs text-muted-foreground">Your personal LinkedIn operating system</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
