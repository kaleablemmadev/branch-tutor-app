'use client';

// Switches between English and Amharic by setting a cookie, then reloads the page.
export default function LanguageToggle({ label, next }: { label: string; next: 'en' | 'am' }) {
  return (
    <button
      type="button"
      onClick={() => {
        document.cookie = `bt_lang=${next}; path=/; max-age=31536000; samesite=lax`;
        window.location.reload();
      }}
      className="rounded-full border border-emerald-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50"
    >
      {label}
    </button>
  );
}
