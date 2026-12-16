import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: `Privacy policy | ${SITE.name}` };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        {SITE.name} is run by {SITE.owner}, {SITE.ownerLocation} (&ldquo;we&rdquo;). This policy explains what happens
        to information when you use this website. The short version: there are no accounts, no cookies, no tracking and
        no ads, and we don&rsquo;t sell or share personal information.
      </p>

      <h2>What we collect</h2>
      <table>
        <thead>
          <tr>
            <th>Information</th>
            <th>Why</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>The ticker or company name you type into the search box</td>
            <td>To look up that company&rsquo;s data and show suggestions</td>
            <td>Not stored by us. It can appear in our hosting provider&rsquo;s request logs (below).</td>
          </tr>
          <tr>
            <td>Your IP address, browser type, the page you asked for and the time, which every web request carries</td>
            <td>To deliver the site, keep it secure, and limit how many lookups one visitor can make per minute</td>
            <td>
              Our rate limiter keeps your IP address in memory for about one minute. Our hosting provider keeps request
              logs for [FILL IN: log retention period for your Vercel plan].
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        We don&rsquo;t ask for your name, email address or any other details, and the site has no sign-up, payments,
        forms or newsletter.
      </p>

      <h2>Cookies and tracking</h2>
      <p>
        This site sets no cookies and uses no analytics, advertising or social-media scripts. Your browser only talks to
        this site. [FILL IN: if you turn on Vercel Analytics or any other analytics, describe it here and update this
        section.]
      </p>

      <h2>Who else receives information</h2>
      <ul>
        <li>
          <b>Vercel Inc.</b> hosts the site and processes the request data described above on our behalf, in the United
          States and other countries. See vercel.com/legal/privacy-policy.
        </li>
        <li>
          <b>U.S. Securities and Exchange Commission (EDGAR)</b> and <b>Finnhub</b> receive the ticker symbol you look
          up, sent from our server. They don&rsquo;t receive your IP address or anything else about you.
        </li>
      </ul>
      <p>We don&rsquo;t sell, rent or share personal information for advertising, and we never have.</p>

      <h2>Your rights</h2>
      <p>
        Depending on where you live, you may have the right to ask what personal information we hold about you, to have
        it corrected or deleted, or to object to how it is used. Because we don&rsquo;t keep accounts or profiles, the
        only information we could hold is in short-lived server logs. To make a request, email{" "}
        <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>. You can also complain to your local data
        protection authority.
      </p>
      <p>[FILL IN: if you serve visitors in the EU or UK, name the legal basis (legitimate interests in running and securing the site) and any representative your lawyer says you need.]</p>

      <h2>Children</h2>
      <p>
        This site is not directed at children under {SITE.minimumAge}, and we don&rsquo;t knowingly collect information
        from them.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy we will update the date at the top of this page. Significant changes will also be noted
        on the home page.
      </p>

      <h2>Contact</h2>
      <p>
        {SITE.owner}, {SITE.ownerLocation}. Email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </LegalPage>
  );
}
