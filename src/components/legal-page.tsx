import { Container } from "@/components/ui";
import type { LegalDocument } from "@/lib/catalog";

export function LegalPage({ doc }: { doc: LegalDocument }) {
  return (
    <Container className="py-8 md:py-10">
      <h1 className="text-4xl font-semibold tracking-tight">{doc.title}</h1>
      <p className="mt-2 text-sm text-muted">{doc.updated}</p>
      <div className="mt-6 max-w-3xl space-y-4 text-sm leading-7">
        {doc.intro.map((paragraph, index) => (
          <p key={`intro-${index}`}>{paragraph}</p>
        ))}
      </div>
      <div className="mt-10 max-w-3xl space-y-10">
        {doc.sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-28">
            <h2 className="text-xl font-semibold tracking-tight">{section.heading}</h2>
            <div className="mt-3 space-y-3 text-sm leading-7">
              {section.paragraphs.map((paragraph, index) => (
                <p key={`${section.id}-${index}`}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Container>
  );
}
