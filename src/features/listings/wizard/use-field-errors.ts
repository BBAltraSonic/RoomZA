"use client";

import { useCallback, useState } from "react";

import type { FieldErrors } from "./validation";

/** A form's field errors, cleared field by field as people correct them. */
export function useFieldErrors() {
  const [errors, setErrors] = useState<FieldErrors>({});

  const clearError = useCallback((name: string) => {
    setErrors((current) => {
      if (!current[name] && !current._form) return current;
      const next = { ...current };
      delete next[name];
      delete next._form;
      return next;
    });
  }, []);

  const errorFor = useCallback((name: string) => errors[name]?.[0] ?? null, [errors]);

  return { errors, setErrors, clearError, errorFor };
}
