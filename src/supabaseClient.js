import { createClient } from "@supabase/supabase-js";
import { crearSupabaseDemo } from "./demo/supabaseDemo";

/** Solo en desarrollo y con ?demo en la URL: backend simulado, sin login ni base real. */
export const MODO_DEMO =
  process.env.NODE_ENV === "development" &&
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).has("demo");

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

export const supabase = MODO_DEMO ? crearSupabaseDemo() : createClient(supabaseUrl, supabaseAnonKey);
