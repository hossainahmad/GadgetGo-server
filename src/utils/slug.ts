export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Collision-resistant suffix so two owners can list "Canon EOS R6". */
export function uniqueSlug(value: string): string {
  const base = slugify(value) || "equipment";
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}
