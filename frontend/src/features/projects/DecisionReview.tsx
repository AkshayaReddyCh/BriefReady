import { useEffect, useState } from "react";
import {
  workflowApi,
  type AlignmentAction,
  type AlignmentResult,
  type ProjectExport,
} from "@/services/workflow";
import "./walkthrough.css";

export function DecisionReview({
  version,
  decision,
  token,
  pid,
}: {
  version: string;
  decision: string;
  token?: string;
  pid?: string;
}) {
  const [result, set] = useState<AlignmentResult>();
  const [text, edit] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    void send("read");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, decision, token, pid]);
  async function send(action: AlignmentAction) {
    wait(true);
    fail("");
    const body = {
      version,
      decision,
      action,
      revision: result?.revision ?? 0,
      ...(action === "interpret" || action === "propose"
        ? { text: text.trim() }
        : {}),
    };
    try {
      const response = token
        ? await workflowApi.submitAlignmentPortal({ ...body, token })
        : await workflowApi.submitAlignment(pid!, body);
      set(response);
      if (action === "interpret" || action === "propose") edit("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not load this decision.");
    } finally {
      wait(false);
    }
  }
  const revealed = result && result.state !== "waiting";
  const review = revealed ? result.review : undefined;
  const voted = token ? result?.client_accepted : result?.freelancer_accepted;
  return (
    <section className="decisionReview" aria-busy={busy}>
      <div className="row">
        <button disabled={busy} onClick={() => void send("read")}>
          Refresh decision
        </button>
        <small role="status">
          {busy
            ? "Loading…"
            : revealed
              ? result.state
              : result?.submitted
                ? "Submitted · waiting for the other side"
                : "Independent interpretation"}
        </small>
      </div>
      {error && <p role="alert">{error} Refresh before trying again.</p>}
      {review && (
        <>
          <p>
            {review.wording_matches ? "Matching wording" : "Different wording"}{" "}
            ·{" "}
            {review.requires_consent ? "Agreement pending" : "Mutually agreed"}
          </p>
          <b>Freelancer</b>
          <blockquote dir="auto">{review.freelancer_evidence}</blockquote>
          <b>Client</b>
          <blockquote dir="auto">{review.client_evidence}</blockquote>
          <p>Suggested next step · {review.suggested_resolution}</p>
          <button disabled={busy} onClick={() => void send("explain")}>
            Explain differences
          </button>
          {result?.advisory && (
            <section>
              <b>AI assessment · {result.advisory.comparison}</b>
              <p>{result.advisory.consequences}</p>
              <p>{result.advisory.clarification}</p>
              <button onClick={() => edit(result.advisory!.clarification)}>
                Use as proposal draft
              </button>
            </section>
          )}
          {result?.proposal && (
            <>
              <b>Proposal · revision {result.revision}</b>
              <blockquote>{result.proposal}</blockquote>
              <p>
                Freelancer{" "}
                {result.freelancer_accepted ? "accepted" : "has not accepted"} ·
                Client{" "}
                {result.client_accepted ? "accepted" : "has not accepted"}
              </p>
              {result.state === "pending" && !voted && (
                <div className="row">
                  <button
                    disabled={busy || !!error}
                    onClick={() => void send("accept")}
                  >
                    Accept revision {result.revision}
                  </button>
                  <button
                    disabled={busy || !!error}
                    onClick={() => void send("reject")}
                  >
                    Reject revision {result.revision}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {(!result || (!revealed && !result.submitted) || review) && (
        <>
          <label>
            {review
              ? "New proposal · requires both approvals"
              : "Your independent interpretation"}
            <textarea
              disabled={busy}
              maxLength={2000}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={!text.trim() || busy || !!error}
            onClick={() => void send(review ? "propose" : "interpret")}
          >
            {review ? "Submit proposal" : "Submit interpretation"}
          </button>
        </>
      )}
    </section>
  );
}

export function TraceRows({ data }: { data: ProjectExport }) {
  return (
    <section className="traceRows">
      <h3>Requirement traceability · v{data.version}</h3>
      {!data.traceability && (
        <p>Traceability is unavailable for this server version.</p>
      )}
      {data.traceability?.map((row) => (
        <details key={row.requirement}>
          <summary>
            {row.requirement} · {row.status}
          </summary>
          {row.evidence.map((e) => (
            <blockquote key={e.start_offset} dir="auto">
              {e.quote}
            </blockquote>
          ))}
          {row.deliverable_title && (
            <p>Deliverable · {row.deliverable_title}</p>
          )}
          {Object.entries({
            Dependencies: row.dependencies,
            Questions: row.questions,
            Answers: row.answers,
            "Agreed revisions": row.agreed_revisions,
          }).map(([k, items]) =>
            items.length ? (
              <p key={k}>
                {k} · {items.join(", ")}
              </p>
            ) : null,
          )}
        </details>
      ))}
      <h4>Suggested acceptance criteria</h4>
      {data.suggested_acceptance?.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      <h4>Mutually approved scope</h4>
      {data.approved_scope?.length ? (
        data.approved_scope.map((g) => (
          <p key={g.decision}>
            {g.decision} · Revision {g.revision} · {g.text}
          </p>
        ))
      ) : (
        <p>No mutual agreements recorded.</p>
      )}
    </section>
  );
}
