import { FileText, MessageSquareText, Quote } from "lucide-react";
import { HomeActions } from "@/components/home-actions";
import { SiteHeader } from "@/components/site-header";

const points = [
  {
    title: "Private library",
    body: "Documents stay on your account. Other people cannot open them.",
    icon: FileText,
  },
  {
    title: "Ask in context",
    body: "Questions are sent with the document you select.",
    icon: MessageSquareText,
  },
  {
    title: "Citations",
    body: "When an answer includes citations, they open the PDF on that page.",
    icon: Quote,
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 py-12">
        <section className="flex max-w-2xl flex-col gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">Chat with your documents</h1>
          <p className="text-muted-foreground text-sm leading-6">
            ViralLens keeps a private PDF library for each account and a place to ask questions
            about those files.
          </p>
          <HomeActions />
        </section>
        <section className="grid gap-3 sm:grid-cols-3">
          {points.map((point) => {
            const Icon = point.icon;
            return (
              <article key={point.title} className="bg-card rounded-xl border px-4 py-4">
                <Icon className="text-muted-foreground size-4" aria-hidden />
                <h2 className="mt-3 text-sm font-medium">{point.title}</h2>
                <p className="text-muted-foreground mt-1 text-sm leading-6">{point.body}</p>
              </article>
            );
          })}
        </section>
      </main>
    </>
  );
}
