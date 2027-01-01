"""Playback is a projection. Exploring a choice cannot mutate scope."""

import re

from fastapi import HTTPException
from pydantic import BaseModel

from app.services.portal import structured


class Action(BaseModel):
    requirement: str
    actor: str
    action: str
    response: str


class Plan(BaseModel):
    steps: list[Action]


NON_PRODUCT = re.compile(
    r"budget|deadline|cost|timeline|hosting|domain_name|acceptance|^r_(roles|scale|purpose|security|maintenance|content|branding|resources)$"
)


def journey(a, settings=None, choose=None):
    facts = {f["id"]: f for f in a["requirements"]}
    usable = {k: f for k, f in facts.items() if f["status"] != "Excluded" and not NON_PRODUCT.search(k)}
    qs = {q["requirement"]: q for q in a["questions"]}
    source = a["source"].lower()
    if a.get("domain_profile") == "healthcare_booking" or re.search("appointment|hospital|clinic|doctor", source):
        role, entry = "Patient", "Open the appointment service"
    elif a.get("domain_profile") == "hr_enterprise" or re.search("attendance|clock.in|employee", source):
        role, entry = "Employee", "Open the attendance workspace"
    elif a.get("domain_profile") in {"bakery_website", "ecommerce_website"} or re.search("bakery|cake|shop|store|e-?commerce", source):
        role, entry = "Customer", "Visit the storefront"
    else:
        role, entry = "Visitor", "Open the " + a["domain"]
    actions = []

    def add(key, action, response, actor=role):
        if key in usable and key not in {x.requirement for x in actions}:
            actions.append(Action(requirement=key, actor=actor, action=action, response=response))

    if settings:
        plan = structured(
            settings,
            "Design an ordered product walkthrough containing one user action per relevant requirement. "
            "Use exact supplied requirement IDs. Include alternative and unresolved product actions. Omit commercial terms, "
            "quality metrics and project management tasks. Never invent a confirmed feature. Return distinct requirements.",
            [{"id": k, "meaning": f["interpretation"], "status": f["status"]} for k, f in usable.items()],
            Plan,
        )
        for step in plan.steps:
            if step.requirement not in usable or not all(
                s.strip() and len(s) <= 400 for s in (step.actor, step.action, step.response)
            ):
                raise HTTPException(502, "Invalid workflow reference.")
            add(step.requirement, step.action, step.response, step.actor)
        if not actions:
            raise HTTPException(502, "No grounded actions returned.")
    else:
        add("r_project", entry, a["interpretation"])
        add("r_menu", "Browse the catalogue", "Display product information")
        add("r_pages", "Browse sections", "Show the requested page")
        if role == "Patient":
            add("r_features", "Request an appointment", "Review which services can be booked")
            add(
                "r_scheduling_rules",
                "Choose an available time",
                "Check the requested date against availability",
            )
            add(
                "r_cancellation",
                "Change an appointment",
                "Check cancellation or rescheduling rules",
                "Receptionist",
            )
            add("r_notifications", "Review appointment confirmation", "Report the booking outcome")
        elif role == "Employee":
            add("r_features", "Record attendance", "Show whether the check-in was recorded")
            add(
                "r_operating_constraints",
                "Validate the time entry",
                "Check shift and location constraints",
                "Attendance manager",
            )
            add(
                "r_existing_process",
                "Reconcile an attendance exception",
                "Identify the correction process",
                "Attendance manager",
            )
            add(
                "r_notifications",
                "Review attendance alerts",
                "Display outstanding exceptions",
                "Attendance manager",
            )
        else:
            add("r_scheduling_rules", "Select a time", "Check scheduling rules")
        for k, f in usable.items():
            if k in {"r_features", "r_booking", "r_attendance", "r_appointments", "r_check_in"} or (
                f["evidence"]
                and re.search(
                    r"check.in|clock.in|attendance|appointment|schedule|catalog|browse",
                    f["interpretation"],
                    re.I,
                )
            ):
                add(k, f["title"], f["interpretation"])
        add("r_custom_enquiries", "Send an enquiry", "Route the enquiry to the business")
        add("r_ordering", "Place an order", "Record the order")
        add("r_payment_purpose", "Clarify what the payment covers", "Identify the transaction before choosing a method")
        add("r_payment", "Choose payment", "Report the payment result")
        add("r_fulfilment", "Arrange pickup or delivery", "Show fulfilment instructions")
        add("r_notifications", "Review the update", "Display the relevant notification")
        if not actions:
            for k, f in usable.items():
                if f["evidence"]:
                    add(k, f["title"], f["interpretation"])
    # A generated plan may omit the decision that blocks a product action.
    if "r_payment_purpose" in usable:
        add("r_payment_purpose", "Clarify payment purpose", "Identify the transaction")
        actions.sort(key=lambda s: s.requirement == "r_payment")
    nodes = []
    edges = []
    actors = {}
    ids = {x.requirement for x in actions}

    def edge(start, end, label, kind):
        edges.append(dict(id=start + ":" + end, source=start, target=end, label=label, kind=kind))

    for index, step in enumerate(actions):
        k = step.requirement
        f = usable[k]
        actor = step.actor.strip()
        q = qs.get(k)
        blocked = f["status"] not in ("Confirmed", "Optional")
        status = "decision" if blocked else ("hypothetical" if f["status"] == "Optional" else "confirmed")
        deps = [d for d in f["dependencies"] if d in facts]
        if k == "r_payment" and "r_payment_purpose" in usable and "r_payment_purpose" not in deps:
            deps.append("r_payment_purpose")
        blockers = [d for d in deps if facts[d]["status"] != "Confirmed"]
        if blockers and status == "confirmed":
            status = "decision"
            q = next((qs[d] for d in blockers if d in qs), q)
        evidence = [e for e in f["evidence"] if e.get("quote", "").strip()
                    and 0 <= e["start_offset"] < e["end_offset"] <= len(a["source"])
                    and a["source"][e["start_offset"]:e["end_offset"]] == e["quote"]]
        if status == "confirmed" and (not evidence or len(evidence) != len(f["evidence"])):
            status = "hypothetical"
        if status == "confirmed":
            # Neither a model's invented action nor a generic template is a fact.
            step.action = f["title"]
            step.response = f["interpretation"]
        elif status == "decision" and q:
            step.action = q["label"]
            step.response = facts[q["requirement"]]["consequences"]
        actors.setdefault(actor, []).append(step.action)
        nodes.append(
            dict(
                id=k,
                actor=actor,
                action=step.action,
                response=step.response,
                kind=status,
                pause=status == "decision" and not (blockers and q and q["requirement"] in blockers and q["requirement"] in ids),
                question=q["label"] if q else None,
                requirement=k,
                dependencies=deps,
                impact=f["consequences"],
                evidence=evidence,
                question_id=q["id"] if q else None,
                blocked_by=blockers,
                actor_is_suggested=True,
            )
        )
        nxt = actions[index + 1].requirement if index + 1 < len(actions) else "finish"
        if nodes[-1]["pause"] or status == "hypothetical":
            values = (q and q["options"]) or ["Explore", "Skip"]
            for j, value in enumerate(values):
                branch = k + ":choice:" + str(j)
                nodes.append(
                    dict(
                        id=branch,
                        kind="hypothetical",
                        requirement=k,
                        actor=actor,
                        action=value,
                        response=f["consequences"],
                        selected=bool(choose and choose.get(k) == value),
                    )
                )
                edge(k, branch, value, "what-if")
                target = nxt
                if value in ("No", "Skip"):
                    target = next(
                        (
                            s.requirement
                            for s in actions[index + 1 :]
                            if k not in usable[s.requirement]["dependencies"]
                            and not (k == "r_ordering" and s.requirement in ("r_payment", "r_fulfilment"))
                        ),
                        "finish",
                    )
                edge(branch, target, "Explore outcome", "hypothetical")
        else:
            edge(k, nxt, "Continue", "next")
    nodes.append(dict(id="finish", kind="outcome", action="End of the proposed journey"))
    node_ids = {n["id"] for n in nodes}
    if len(node_ids) != len(nodes) or any(
        e["source"] not in node_ids or e["target"] not in node_ids for e in edges
    ):
        raise HTTPException(502, "Invalid workflow structure.")
    reachable = {nodes[0]["id"]}
    for transition in edges:
        if transition["source"] in reachable:
            reachable.add(transition["target"])
    if reachable != node_ids:
        raise HTTPException(502, "Unreachable workflow state.")
    # A journey is relative to an actor. Checkpoints stop normal playback.
    journeys = []
    for actor in actors:
        sequence = [n["id"] for n in nodes if n.get("actor") == actor and ":choice:" not in n["id"]]
        journeys.append(
            dict(
                actor=actor,
                entry=sequence[0],
                actions=sequence,
                checkpoints=[n["id"] for n in nodes if n["id"] in sequence and n.get("pause")],
            )
        )
    return dict(
        journeys=journeys,
        actors=[dict(id=k, responsibilities=v) for k, v in actors.items()],
        entry=nodes[0]["id"],
        nodes=nodes,
        edges=edges,
        excluded=[k for k, f in facts.items() if f["status"] == "Excluded"],
        dependencies=[
            dict(source=d, target=k, impact=usable[k]["consequences"])
            for k in sorted(ids)
            for d in next(n["dependencies"] for n in nodes if n["id"] == k)
            if d in ids
        ],
        projection="gemini" if settings else "requirements",
    )


def changes(old, new):
    a = {x["id"]: x for x in old}
    b = {x["id"]: x for x in new}
    result = []
    for key in sorted(set(a) | set(b)):
        before, after = a.get(key), b.get(key)
        if before == after:
            continue
        kind = "removed" if not after else "added" if not before else "modified"
        was = before["status"] if before else "Absent"
        current = after["status"] if after else "Removed"
        result.append(
            dict(
                id=key,
                kind=kind,
                before=before,
                after=after,
                resolved=was not in ("Absent", "Confirmed", "Excluded")
                and current in ("Confirmed", "Excluded"),
                contradiction=current == "Contradictory" and current != was,
                impact=f"{was} → {current}. " + (after or before)["consequences"],
            )
        )
    return result


def comparison(a, b):
    delta = changes(a["requirements_snapshot"], b["requirements_snapshot"])
    affected = {d["id"] for d in delta}
    while True:
        impacted = {f["id"] for f in b["requirements_snapshot"] if affected.intersection(f["dependencies"])}
        if impacted <= affected:
            break
        affected.update(impacted)
    return dict(
        changes=delta,
        requires_review=sorted(affected),
        metrics={
            k: v - a["metrics_snapshot"][k]
            for k, v in b["metrics_snapshot"].items()
            if type(v) is int and type(a["metrics_snapshot"].get(k)) is int
        },
        deliverables={k: v["deliverables_snapshot"] for k, v in (("before", a), ("after", b))},
        responsibilities={k: v["context"] for k, v in (("before", a), ("after", b))},
    )
