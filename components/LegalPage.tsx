import Link from "next/link";
import SiteFooter from "./SiteFooter";
import { SITE } from "@/lib/site";

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="page">
      <header className="masthead">
        <Link className="wordmark" href="/">
          {SITE.name}
        </Link>
        <span className="masthead-sub">a discounted cash flow worksheet</span>
      </header>
      <main className="legal">
        <h1>{title}</h1>
        <p className="legal-date">Last updated: {SITE.legalUpdated}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
