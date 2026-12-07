import { isVaccinationCurrent } from "@/lib/time";

/** Shows the owner-declared vaccination status. Says plainly that nobody checked it. */
export function VaccinationBadge({ vaccinatedOn, showMissing = false }: { vaccinatedOn: string | null; showMissing?: boolean }) {
  if (!vaccinatedOn) {
    return showMissing ? <span className="chip-lavender">💉 No vaccination date</span> : null;
  }
  const current = isVaccinationCurrent(vaccinatedOn);
  const label = new Date(`${vaccinatedOn}T12:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
  return (
    <span
      className={current ? "chip" : "chip-caution"}
      title="Added by the owner. Cabin doesn't check vet records."
    >
      💉 {current ? "Vaccinated" : "Vaccination due"} · {label}
    </span>
  );
}
