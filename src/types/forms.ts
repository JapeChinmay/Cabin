import type { TraitKey } from "./cat";

/** What a Server Action hands back to its form (via useActionState). */
export type FormState = { error?: string; saved?: boolean; message?: string; values?: Record<string, string> };

/** Form values as strings, keyed by input name. */
export type CatFormValues = Partial<Record<"name" | "breed" | "age_years" | "notes" | "vaccinated_on" | TraitKey, string>>;

export type MeetupFormValues = Partial<
  Record<"title" | "description" | "venue" | "city" | "starts_at" | "max_cats" | "lat" | "lng" | "location_private" | "requires_vaccination", string>
>;
