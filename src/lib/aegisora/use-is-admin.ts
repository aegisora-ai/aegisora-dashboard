"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function useIsAdmin(): boolean {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let alive = true;
    createClient()
      .rpc("is_admin")
      .then(({ data, error }) => {
        if (!error && alive) setAdmin(data === true);
      });
    return () => { alive = false; };
  }, []);
  return admin;
}