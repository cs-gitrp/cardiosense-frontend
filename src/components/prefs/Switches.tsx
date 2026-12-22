"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { usePrefs } from "@/lib/prefs/PrefsProvider";
import type { Lens, Theme } from "@/lib/prefs/prefs";
import { useT } from "@/lib/i18n/useT";

export function LensSwitch({ size = "md" }: { size?: "sm" | "md" }) {
  const { lens, setLens } = usePrefs();
  const t = useT();
  return (
    <Segmented<Lens>
      label={t("lens.label")}
      value={lens}
      onChange={setLens}
      size={size}
      options={[
        { value: "me", label: t("lens.me"), hint: t("lens.meHint") },
        { value: "learner", label: t("lens.learner"), hint: t("lens.learnerHint") },
        { value: "clinician", label: t("lens.clinician"), hint: t("lens.clinicianHint") },
      ]}
    />
  );
}

export function ThemeSwitch({ size = "sm" }: { size?: "sm" | "md" }) {
  const { theme, setTheme } = usePrefs();
  const t = useT();
  return (
    <Segmented<Theme>
      label={t("theme.label")}
      value={theme}
      onChange={setTheme}
      size={size}
      iconOnly
      options={[
        { value: "light", label: t("theme.light"), srLabel: t("theme.light"), hint: t("theme.light"), icon: <Sun size={14} aria-hidden /> },
        { value: "system", label: t("theme.system"), srLabel: t("theme.system"), hint: t("theme.system"), icon: <Monitor size={14} aria-hidden /> },
        { value: "dark", label: t("theme.dark"), srLabel: t("theme.dark"), hint: t("theme.dark"), icon: <Moon size={14} aria-hidden /> },
      ]}
    />
  );
}
