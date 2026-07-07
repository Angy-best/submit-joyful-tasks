import { useEffect } from "react";
import { useProfile } from "@/components/AppShell";
import { codeForLanguage } from "@/lib/translate-languages";

/**
 * Applies user's theme (light/dark) and language preferences globally.
 * Language uses the Google Website Translator widget (auto-translates every
 * word on the page). Mount once inside the authenticated shell.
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

  // Google Translate: inject widget script once
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (document.getElementById("google-translate-script")) return;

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

    // Hide the Google-injected banner and tooltip
    const css = document.createElement("style");
    css.textContent = `
      .goog-te-banner-frame, .skiptranslate { display:none !important; }
      body { top: 0 !important; }
      .goog-tooltip, .goog-tooltip:hover, .goog-text-highlight {
        background: transparent !important; box-shadow: none !important;
      }
    `;
    document.head.appendChild(css);
  }, []);

  // Apply language via googtrans cookie + widget combo
  useEffect(() => {
    if (typeof window === "undefined") return;
    const code = codeForLanguage(language);
    const target = code === "en" ? "/en/en" : `/en/${code}`;

    // Set cookie on both host and root-domain scopes so the widget picks it up
    const host = window.location.hostname;
    document.cookie = `googtrans=${target};path=/`;
    document.cookie = `googtrans=${target};path=/;domain=${host}`;
    const parts = host.split(".");
    if (parts.length > 1) {
      const parent = "." + parts.slice(-2).join(".");
      document.cookie = `googtrans=${target};path=/;domain=${parent}`;
    }

    // If widget already loaded, drive its <select> directly for instant swap
    const trySelect = () => {
      const sel = document.querySelector<HTMLSelectElement>(".goog-te-combo");
      if (!sel) return false;
      sel.value = code === "en" ? "" : code;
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
