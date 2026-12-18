// Підключення до спільної бази Supabase (Project Settings → API).
// Порожньо — сайт і CRM працюють як раніше: дані лише в цьому браузері.
// anon-ключ публічний (його і так видно в браузері), захист даних — правила RLS із supabase.sql.
window.R2_SUPABASE = {
  url: "",   // напр. "https://abcdxyz.supabase.co"
  key: "",   // anon public key (або publishable key "sb_publishable_…")
};
