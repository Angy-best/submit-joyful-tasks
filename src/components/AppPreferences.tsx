import { useEffect } from "react";
import { useProfile } from "@/components/AppShell";
import { codeForLanguage } from "@/lib/translate-languages";

/**
 * Applies user's theme + language. English is the default and requires no
 * translation — the Google widget is only loaded when the user picks a
 * non-English language.
 */
export function AppPreferences() {
  const { data: profile } = useProfile();
  const theme = (profile as any)?.theme ?? "light";
  const language = (profile as any)?.language ?? "English";

  // Theme
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  // Language
  useEffect(() => {
    if (typeof window === "undefined") return;
    const code = codeForLanguage(language);
    const host = window.location.hostname;
    const parts = host.split(".");
    const parent = parts.length > 1 ? "." + parts.slice(-2).join(".") : null;

    // English = default. Clear any prior translation and skip loading the widget.
    if (code === "en") {
      const clear = "googtrans=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
      document.cookie = clear;
      document.cookie = `${clear};domain=${host}`;
      if (parent) document.cookie = `${clear};domain=${parent}`;
      const sel = document.querySelector<HTMLSelectElement>(".goog-te-combo");
      if (sel) { sel.value = ""; sel.dispatchEvent(new Event("change")); }
      return;
    }

    // Non-English: set cookie + inject widget on demand
    const target = `/en/${code}`;
    document.cookie = `googtrans=${target};path=/`;
    document.cookie = `googtrans=${target};path=/;domain=${host}`;
    if (parent) document.cookie = `googtrans=${target};path=/;domain=${parent}`;

    if (!document.getElementById("google-translate-script")) {
      const container = document.createElement("div");
      container.id = "google_translate_element";
      container.style.display = "none";
      document.body.appendChild(container);

      (window as any).googleTranslateElementInit = () => {
        const g = (window as any).google;
        if (!g?.translate) return;
        new g.translate.TranslateElement(
          { pageLanguage: "en", autoDisplay: false },
          "google_translate_element",
        );
      };

      const s = document.createElement("script");
      s.id = "google-translate-script";
      s.src = "//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      s.async = true;
      document.body.appendChild(s);

      const css = document.createElement("style");
      css.textContent = `
        .goog-te-banner-frame, .skiptranslate { display:none !important; }
        body { top: 0 !important; }
        .goog-tooltip, .goog-tooltip:hover, .goog-text-highlight {
          background: transparent !important; box-shadow: none !important;
        }
      `;
      document.head.appendChild(css);
    }

    const trySelect = () => {
      const sel = document.querySelector<HTMLSelectElement>(".goog-te-combo");
      if (!sel) return false;
      sel.value = code;
      sel.dispatchEvent(new Event("change"));
      return true;
    };
    if (!trySelect()) {
      const id = setInterval(() => { if (trySelect()) clearInterval(id); }, 400);
      setTimeout(() => clearInterval(id), 8000);
    }
  }, [language]);

  return null;
}
