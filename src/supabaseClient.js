import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

const isValidUrl =
  typeof supabaseUrl === 'string' &&
  (supabaseUrl.startsWith('https://') || supabaseUrl.startsWith('http://'));

export const supabase =
  isValidUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;