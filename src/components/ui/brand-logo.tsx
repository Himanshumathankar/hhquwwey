import React from "react";
import { Activity } from "lucide-react";

export function BrandLogo({ subtitle = "Support Centre" }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0f294a] to-[#0d9488] flex items-center justify-center text-white shadow-sm">
        <Activity className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <div className="font-bold text-sm sm:text-base tracking-tight text-[var(--text-primary)]">
          HealthHack <span className="text-teal-600 dark:text-teal-400">2027</span>
        </div>
        <div className="text-[11px] font-medium text-[var(--text-secondary)]">{subtitle}</div>
      </div>
    </div>
  );
}
