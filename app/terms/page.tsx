import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: `Terms of use | ${SITE.name}` };

export default function Terms() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use {SITE.name}, a website run by {SITE.owner}, {SITE.ownerLocation} (&ldquo;we&rdquo;).
        By using the site you agree to them. If you don&rsquo;t agree, please don&rsquo;t use the site.
      </p>

      <h2>Education only, not investment advice</h2>
      <p>
        {SITE.name} is a calculator that shows how a discounted cash flow model works. It is for education and
        information only. Nothing on the site is investment, financial, tax, legal or accounting advice, or a
        recommendation or offer to buy, sell or hold any security. We are not a registered investment adviser or
        broker-dealer. The &ldquo;estimated value&rdquo; and every other figure are the output of a simple model built on
        assumptions that you and we chose; they are not a prediction of any price. Investing involves risk, including the
        loss of the money you invest. Make your own decisions and talk to a licensed professional before acting.
      </p>

      <h2>Data and accuracy</h2>
      <p>
        Company figures come from filings published by the U.S. Securities and Exchange Commission (EDGAR), prices and beta
        from Finnhub, and Treasury yields from the U.S. Department of the Treasury. The site reads them automatically, and
        they can be incomplete, out of date, delayed or wrong, or be read wrongly by our software. Some companies
        (for example banks, insurers and foreign filers) are not modeled correctly or at all. Always check figures against
        the company&rsquo;s own filings. Market data is provided by Finnhub and remains subject to its terms.
      </p>

      <h2>Use of the site</h2>
      <p>You may use the site for your own personal, non-commercial purposes. You agree not to:</p>
      <ul>
        <li>scrape, crawl or make automated requests to the site or its data endpoints, or try to get around its rate limits;</li>
        <li>resell or republish the market data shown on the site;</li>
        <li>try to break, overload, probe or gain unauthorized access to the site or the services behind it;</li>
        <li>use the site in breach of any law.</li>
      </ul>
      <p>We may block access that breaks these rules.</p>

      <h2>Age</h2>
      <p>You must be at least {SITE.minimumAge} years old to use the site.</p>

      <h2>Our content</h2>
      <p>
        The site&rsquo;s design, text and code belong to {SITE.owner}. Public-domain government data stays public
        domain. Fonts and open-source software used by the site are licensed by their authors under their own licenses.
      </p>

      <h2>No warranty</h2>
      <p>
        The site is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, free of charge, without warranties of any
        kind, express or implied, including accuracy, fitness for a particular purpose and non-infringement. We may change,
        suspend or stop the site at any time.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent the law allows, we are not liable for any loss or damage arising from your use of, or
        reliance on, the site or its figures, including investment losses and indirect or consequential losses. Nothing in
        these terms limits liability that cannot be limited by law. [FILL IN: have a lawyer confirm this wording, and any
        cap, for the places where you offer the site.]
      </p>

      <h2>Changes and law</h2>
      <p>
        We may update these terms; the date at the top shows the current version, and continued use means you accept it.
        These terms are governed by the laws of {SITE.governingLaw}. [FILL IN: courts or dispute process, confirmed by
        a lawyer.]
      </p>

      <h2>Contact</h2>
      <p>
        {SITE.owner}, {SITE.ownerLocation}. Email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </LegalPage>
  );
}
