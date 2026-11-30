declare namespace App {
  interface Locals {
    user: import("@supabase/supabase-js").User | null;
  }
}

/** Loaded with a dynamic import from the route picker after mount. */
declare module "leaflet/dist/leaflet.css";
