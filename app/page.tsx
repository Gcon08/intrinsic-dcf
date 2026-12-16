"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SearchBar from "@/components/SearchBar";
import Worksheet from "@/components/Worksheet";
import type { Fundamentals } from "@/lib/types";

type State =
  | { kind: "idle" }
  | { kind: "loading"; ticker: string }
  | { kind: "error"; message: string; setup?: boolean }
  | { kind: "ready"; data: Fundamentals };

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("t");
  const [state, setState] = useState<State>({ kind: "idle" });

  const load = useCallback(async (ticker: string) => {
    setState({ kind: "loading", ticker });
    try {
      const res = await fetch(`/api/valuation?ticker=${encodeURIComponent(ticker)}`, {
        signal: AbortSignal.timeout(45_000),
      });
      const json = await res.json().catch(() => null);
      if (!json) {
        setState({
          kind: "error",
          message:
            res.status === 504
              ? "The data sources took too long to answer. Try again in a moment."
              : `The server returned an unexpected response (${res.status}). Try again in a moment.`,
        });
      } else if (!res.ok) setState({ kind: "error", message: json.error ?? "Something went wrong.", setup: json.setup });
      else setState({ kind: "ready", data: json });
    } catch (err) {
      setState({
        kind: "error",
        message:
          err instanceof DOMException && err.name === "TimeoutError"
            ? "That took too long. The SEC or Finnhub may be slow right now; try again."
            : "Couldn't reach the server. Check your connection and try again.",
      });
    }
  }, []);

  useEffect(() => {
    if (current) load(current);
    else setState({ kind: "idle" });
  }, [current, load]);

  const go = (ticker: string) => router.push(`/?t=${encodeURIComponent(ticker.toUpperCase())}`);
  const idle = state.kind === "idle";

  return (
    <div className="page">
      <header className="masthead">
        <a className="wordmark" href="/">
          Intrinsic
        </a>
        <dl className="pad-fields">
          <div>
            <dt>Figures from</dt>
            <dd>10-K filings on SEC EDGAR</dd>
          </div>
          <div>
            <dt>Prices from</dt>
            <dd>Finnhub</dd>
          </div>
        </dl>
      </header>

      <section className={idle ? "intro intro-full" : "intro intro-compact"}>
        {idle && (
          <p className="intro-lede">
            Value a public company from its own filings, one line at a time. Every assumption is written out, and you
            can change any of them.
          </p>
        )}
        <SearchBar onSubmit={go} initial={current ?? ""} compact={!idle} />
        {idle && (
          <p className="intro-hint">
            Try <button onClick={() => go("COST")}>COST</button>, <button onClick={() => go("KO")}>KO</button>,{" "}
            <button onClick={() => go("MSFT")}>MSFT</button>, or open{" "}
            <button onClick={() => go("sample")}>the worked example</button>, which runs without any API keys.
          </p>
        )}
      </section>

      {idle && (
        <section className="method">
          <h2 className="method-title">What the worksheet does, in order</h2>
          <ol className="method-list">
            <li><b>Cash produced.</b> Five years of free cash flow, read straight from the company&rsquo;s 10-K filings.</li>
            <li><b>Growth.</b> A rate for the next five years, easing down to a long-run rate by year ten.</li>
            <li><b>Required return.</b> The discount rate, built up from Treasury yields, the stock&rsquo;s risk and the cost of its debt.</li>
            <li><b>The long run.</b> One formula that values every year after the tenth.</li>
            <li><b>Discounting.</b> Each future dollar converted to what it&rsquo;s worth today.</li>
            <li><b>Per share.</b> Subtract debt, add cash, divide by shares outstanding.</li>
            <li><b>Sensitivity.</b> The same model run 25 times, to show how much the two biggest guesses matter.</li>
            <li><b>A reading.</b> What the result says, what today&rsquo;s price implies, and how far to trust it.</li>
          </ol>
        </section>
      )}

      {state.kind === "loading" && (
        <p className="status">
          Reading {state.ticker.toUpperCase()}&rsquo;s filings<span className="dots" />
        </p>
      )}

      {state.kind === "error" && (
        <div className="status status-error">
          <p>{state.message}</p>
          {state.setup ? (
            <p className="status-small">
              The live data sources aren&rsquo;t configured yet. Follow the setup steps in the README, or{" "}
              <button onClick={() => go("sample")}>open the worked example</button> in the meantime.
            </p>
          ) : (
            <p className="status-small">
              DCFs only work on companies that file with the SEC and produce cash. Banks, insurers, and recent IPOs
              often won&rsquo;t fit.
            </p>
          )}
        </div>
      )}

      {state.kind === "ready" && <Worksheet key={state.data.ticker + state.data.source} data={state.data} />}

      <footer className="colophon">
        <p>
          A model, not advice. Every number on this page depends on assumptions you can change, and the filings it
          reads can be incomplete. Check the figures against the company&rsquo;s 10-K before relying on them.
        </p>
      </footer>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
