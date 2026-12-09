import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CatCard } from "@/components/CatCard";
import { CatGlyph } from "@/components/CatGlyph";
import { NotificationsForm, ResendVerificationButton } from "@/components/account-forms";
import { EmptyState } from "@/components/EmptyState";
import { LocationForm, ProfileForm } from "@/components/forms";
import { MeetupCard } from "@/components/MeetupCard";
import { ActivityFeed, parseActivityTab } from "@/components/profile/ActivityFeed";
import { LostAlertList } from "@/components/profile/LostAlertList";
import { Tabs } from "@/components/profile/Tabs";
import { clearLocationAction } from "@/lib/actions";
import { getCatsForOwner, getCurrentOwner, getMeetupsForOwner, getOwner, getOwnerLocation, getOwnerLostCats } from "@/lib/data";
import type { ActivityTab, CurrentOwner } from "@/types";

export const metadata: Metadata = { title: "My cabin" };

type MeTab = "overview" | "activity" | "settings";
const TABS: { key: MeTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "activity", label: "Activity" },
  { key: "settings", label: "Settings" },
];

export default function MePage({ searchParams }: PageProps<"/me">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <Profile searchParams={searchParams} />
    </Suspense>
  );
}

async function Profile({ searchParams }: { searchParams: PageProps<"/me">["searchParams"] }) {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  const query = await searchParams;
  const tab: MeTab = query.tab === "activity" || query.tab === "settings" ? query.tab : "overview";
  const welcome = query.welcome === "1";
  const banner =
    query.verified === "1"
      ? { tone: "good", text: "Email confirmed. Pawsome! You can now host meetups and send friend requests." }
      : query.reset === "1"
        ? { tone: "good", text: "Password changed. You've been signed out everywhere else." }
        : query.verify === "1"
          ? { tone: "caution", text: "Please confirm your email first. It keeps Cabin free of throwaway accounts. Check your inbox, or send a new link below." }
          : query.verify === "expired"
            ? { tone: "caution", text: "That confirmation link has expired or was already used. Send a new one below." }
            : null;
  const [cats, publicProfile] = await Promise.all([getCatsForOwner(owner.id), getOwner(owner.id)]);
  const needsCity = !owner.city;
  const helped = publicProfile?.helped_count ?? 0;

  return (
    <div className="space-y-8">
      <header className="flex animate-fade-up flex-wrap items-center justify-between gap-6 rounded-[2rem] border border-primary/10 bg-linear-to-br from-primary-soft via-canvas to-canvas p-6 sm:p-8">
        <div className="flex items-center gap-4">
          {owner.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- small external avatar
            <img src={owner.avatar_url} alt="" className="h-16 w-16 rounded-full border-2 border-surface shadow-soft" referrerPolicy="no-referrer" />
          ) : (
            <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-lavender font-display text-2xl font-bold text-white shadow-soft">
              {owner.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <p className="eyebrow">Your cabin</p>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{welcome ? `Welcome, ${owner.name}! 👋` : `Hi, ${owner.name} 👋`}</h1>
            <p className="mt-1 text-sm text-muted">
              {[owner.city && `📍 ${owner.city}`, `${cats.length} ${cats.length === 1 ? "cat" : "cats"}`, helped > 0 && `💛 Helped bring ${helped} ${helped === 1 ? "cat" : "cats"} home`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <Link href={`/owners/${owner.id}`} className="btn-ghost">
          See my public profile
        </Link>
      </header>

      {banner && (
        <p
          role="status"
          className={`animate-pop rounded-2xl px-4 py-3 text-sm font-semibold ${banner.tone === "good" ? "bg-good-soft text-good" : "bg-caution-soft text-caution"}`}
        >
          {banner.text}
        </p>
      )}

      {!owner.email_verified_at && owner.email && <VerifyEmail email={owner.email} />}

      {needsCity && (
        <section className="card animate-pop space-y-3 border-caution/30 bg-caution-soft/50 p-6">
          <p className="eyebrow text-caution">One more step</p>
          <h2 className="section-title">Where are you based?</h2>
          <p className="text-sm text-muted">Your city helps you find meetups nearby. You can change it any time.</p>
          <ProfileForm name={owner.name} city={owner.city} bio={owner.bio} />
        </section>
      )}

      <Tabs label="Your cabin" current={tab} items={TABS.map((t) => ({ ...t, href: t.key === "overview" ? "/me" : `/me?tab=${t.key}` }))} />

      {tab === "overview" && <Overview owner={owner} cats={cats} />}
      {tab === "activity" && (
        <div className="max-w-2xl">
          <ActivityFeed
            ownerId={owner.id}
            viewerId={owner.id}
            tab={parseActivityTab(query.show, true)}
            before={typeof query.before === "string" ? query.before : undefined}
            href={(t: ActivityTab, before?: string) =>
              `/me?tab=activity${t === "posts" ? "" : `&show=${t}`}${before ? `&before=${encodeURIComponent(before)}` : ""}`
            }
          />
        </div>
      )}
      {tab === "settings" && <Settings owner={owner} needsCity={needsCity} />}
    </div>
  );
}

function VerifyEmail({ email }: { email: string }) {
  return (
    <section id="verify" className="card space-y-3 border-2 border-caution/30 p-6">
      <p className="eyebrow text-caution">Confirm your email</p>
      <h2 className="section-title">Check your inbox 📬</h2>
      <p className="text-sm text-muted">
        We sent a link to <strong>{email}</strong>. Confirming helps keep Cabin free of fake accounts. You need it to host meetups,
        send friend requests and post lost cat alerts.
      </p>
      {process.env.NODE_ENV !== "production" && !process.env.SMTP_URL && (
        <p className="rounded-2xl bg-canvas px-4 py-3 text-sm">
          Running locally without email set up, so nothing reaches a real inbox. Open the{" "}
          <Link href="/dev/mailbox" className="link">
            dev mailbox
          </Link>{" "}
          and click the confirmation link there.
        </p>
      )}
      <ResendVerificationButton />
    </section>
  );
}

async function Overview({ owner, cats }: { owner: CurrentOwner; cats: Awaited<ReturnType<typeof getCatsForOwner>> }) {
  const [meetups, alerts] = await Promise.all([getMeetupsForOwner(owner.id), getOwnerLostCats(owner.id)]);
  return (
    <div className="space-y-12">
      <section aria-labelledby="cats-heading">
        <div className="section-head">
          <h2 id="cats-heading" className="section-title">
            Your cats
          </h2>
          {cats.length > 0 && (
            <Link href="/cats/new" className="btn btn-sm">
              + Add a cat
            </Link>
          )}
        </div>
        {cats.length === 0 ? (
          <div className="card flex animate-pop flex-col items-center gap-3 border-2 border-dashed border-primary/30 p-10 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-primary">
              <CatGlyph className="h-12 w-12 animate-float" />
            </span>
            <h3 className="text-2xl font-bold">Add your first cat</h3>
            <p className="max-w-sm text-sm text-muted">Just a name is enough to start. Other owners see your cat&apos;s profile when you RSVP.</p>
            <Link href="/cats/new" className="btn">
              Add my cat
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((cat, i) => (
              <CatCard key={cat.id} cat={cat} index={i} editable />
            ))}
          </div>
        )}
      </section>

      {alerts.length > 0 && (
        <section aria-labelledby="alerts-heading">
          <div className="section-head">
            <h2 id="alerts-heading" className="section-title">
              Your lost cat alerts
            </h2>
          </div>
          <LostAlertList alerts={alerts} />
        </section>
      )}

      <section aria-labelledby="meetups-heading">
        <div className="section-head">
          <h2 id="meetups-heading" className="section-title">
            Your meetups
          </h2>
          <Link href="/meetups" className="btn-quiet">
            Browse meetups →
          </Link>
        </div>
        {meetups.length === 0 ? (
          <EmptyState
            icon="🐾"
            title="No meetups yet"
            heading="h3"
            compact
            action={{ href: "/meetups", label: "Browse meetups" }}
            secondary={{ href: "/meetups/new", label: "Host one" }}
          >
            Meetups you host or RSVP to will show up here.
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {meetups.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Settings, with a sticky list of sections beside them on wide screens. */
async function Settings({ owner, needsCity }: { owner: CurrentOwner; needsCity: boolean }) {
  const location = await getOwnerLocation(owner.id);
  const sections = [
    ...(needsCity ? [] : [{ id: "profile", label: "Profile" }]),
    { id: "location", label: "Neighbourhood" },
    { id: "notifications", label: "Emails" },
    { id: "safety", label: "Safety" },
  ];
  return (
    <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
      <nav aria-label="Settings sections" className="hidden lg:block">
        <ul className="sticky top-24 space-y-1 text-sm">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="block rounded-xl px-3 py-2 font-semibold text-muted transition-colors hover:bg-surface hover:text-ink">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-6">
        {!needsCity && (
          <section id="profile" className="card space-y-4 p-6">
            <div>
              <h2 className="section-title">Profile</h2>
              <p className="text-sm text-muted">Your name, city and a short bio. Everyone signed in can see these.</p>
            </div>
            <ProfileForm name={owner.name} city={owner.city} bio={owner.bio} />
          </section>
        )}

        <section id="location" className="card space-y-3 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="section-title">Your neighbourhood</h2>
            {location && (
              <form action={clearLocationAction}>
                <button className="btn-quiet text-xs">Forget my location</button>
              </form>
            )}
          </div>
          <p className="text-sm text-muted">
            Used to show how far meetups are and, if you like, to meet cat people nearby. We round it to about 1 km and store it
            encrypted. Nobody else ever sees it on a map.
          </p>
          <LocationForm initial={location} discoverable={!!owner.discoverable} lostAlerts={!!owner.lost_alerts} />
          {owner.discoverable ? (
            <p className="text-sm">
              <Link href="/nearby" className="link">
                See cat people nearby →
              </Link>
            </p>
          ) : null}
        </section>

        <section id="notifications" className="card space-y-3 p-6">
          <h2 className="section-title">Emails</h2>
          <NotificationsForm emailNotifications={!!owner.email_notifications} />
        </section>

        <section id="safety" className="card space-y-3 p-6">
          <h2 className="section-title">Safety</h2>
          <p className="text-sm text-muted">People you&apos;ve blocked can&apos;t see your profile, posts or meetups, and you won&apos;t see theirs.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/me/safety" className="btn-ghost btn-sm">
              🛡️ Blocked people
            </Link>
            {owner.is_admin && (
              <Link href="/admin" className="btn-ghost btn-sm">
                ⚖️ Moderation
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
