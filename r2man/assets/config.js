// Підключення до спільної бази Supabase (Project Settings → API).
// Порожньо — сайт і CRM працюють як раніше: дані лише в цьому браузері.
// anon-ключ публічний (його і так видно в браузері), захист даних — правила RLS із supabase.sql.
window.R2_SUPABASE = {
  url: "https://mkhuffncxnqvrytjapuv.supabase.co",   // напр. "https://abcdxyz.supabase.co"
  key: "sb_publishable_67-z5ln-zSpRz2EJBjf4pA_lemXhv3o",   // anon public key (або publishable key "sb_publishable_…")
};
