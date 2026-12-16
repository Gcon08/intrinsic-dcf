import Link from "next/link";
import { SITE } from "@/lib/site";
import "@/app/legal.css";

export default function SiteFooter() {
  return (
    <footer className="colophon">
      <p>
        For education only, not investment advice. Every number on this page depends on assumptions you can change,
        and the filings it reads can be incomplete or out of date. Check the figures against the company&rsquo;s 10-K
        and talk to a licensed adviser before you make any investment decision.
      </p>
      <p className="colophon-links">
        Company filings: SEC EDGAR. Prices and beta:{" "}
        <a href="https://finnhub.io" rel="noopener noreferrer" target="_blank">
          Finnhub
        </a>
        . Treasury yields: U.S. Department of the Treasury.
      </p>
      <p className="colophon-links">
        <Link href="/terms">Terms of use</Link>
        <Link href="/privacy">Privacy</Link>
        <a href={`mailto:${SITE.contactEmail}`}>Contact</a>
        <span>&copy; {new Date().getFullYear()} {SITE.owner}</span>
      </p>
    </footer>
  );
}
