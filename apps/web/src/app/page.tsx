import { DocumentDashboard } from "@/components/document-dashboard";
import { SiteHeader } from "@/components/site-header";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
        <DocumentDashboard />
      </main>
    </>
  );
}
