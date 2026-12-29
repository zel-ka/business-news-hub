import { createFileRoute, Link } from "@tanstack/react-router";
export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Bizz" },
      {
        name: "description",
        content: "How Bizz handles business records, device permissions and visitor statistics.",
      },
      { property: "og:title", content: "Privacy Policy — Bizz" },
      {
        property: "og:description",
        content: "How Bizz handles business records, device permissions and visitor statistics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});
function Privacy() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-12">
      <h1 className="font-display text-3xl font-bold">Privacy Policy</h1>
      <p className="my-4 text-muted-foreground">Bizz · Last updated 29 December 2026</p>
      <div className="space-y-5 text-sm leading-7 text-muted-foreground">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Business and account information
          </h2>
          <p>
            Bizz stores account details, business profiles, customers, invoices, payments,
            inventory, uploaded product images and documents in Lovable Cloud to provide business
            management. Signed-in accounts can access records according to the app's access rules.
            Sign-in session information is saved in your browser to keep you signed in. The app also
            saves some business display and onboarding preferences in your browser.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Device permissions and reminders
          </h2>
          <p>
            Notification, camera and location access is requested only after you choose it. The
            Settings camera test stops the camera immediately. The location permission test does not
            save coordinates. The photo picker grants access only to the file you select; the
            Settings test does not upload it. Product and document upload features store files only
            when you use them. Payment reminders shown in the app are for the business owner;
            customers do not receive notifications through this feature. Background push is not
            enabled.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Visitor statistics</h2>
          <p>
            On the published site, Lovable collects the pages visited, where visitors came from,
            their country, browser, operating system and device type, how long they stay, how fast
            pages load, errors, and clicks on buttons and links. This analytics uses no cookies,
            stores nothing on your device, does not keep IP addresses and does not identify
            visitors. Detailed data is kept for 90 days and daily summaries for a year.
          </p>
          <p>
            We record clicks for every visitor, unless your browser sends a Global Privacy Control
            signal. We count basic visit statistics for every visitor: pages visited, time on page,
            page speed and errors. This uses no cookies and doesn't identify you.
          </p>
          <p>
            Lovable collects this data for us.{" "}
            <a className="underline" href="https://lovable.dev/privacy">
              Lovable's privacy policy
            </a>{" "}
            explains how it handles it.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Hosting</h2>
          <p>
            Our hosting provider sets one strictly necessary cookie. It makes sure every page you
            load comes from the same version of the site. It holds no information about you and
            expires within 7 days.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">External links and support</h2>
          <p>
            Opening a WhatsApp support link takes you to an external service. Information you choose
            to send is shared with the support recipient and WhatsApp. Do not include passwords or
            private business records in support messages. We have not independently verified the
            external service's data practices; consult its own privacy documentation before using
            it.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Your choices and retained records
          </h2>
          <p>
            You can edit your business records, change notification preferences and revoke device
            permissions. Account closure deactivates access rather than physically erasing records.
            No fixed deletion or retention period for business records has been configured. Contact
            support to ask about access, corrections and retention.
          </p>
        </section>
        <p>
          This operational policy needs the owner's legal identity and retention terms confirmed
          before publication.
        </p>
        <Link className="text-foreground underline" to="/help">
          Help & Support
        </Link>
      </div>
    </main>
  );
}
