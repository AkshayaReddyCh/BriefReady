"""Plain-language Play My Project workflow builder for non-technical users."""
from app.schemas.analysis import Finding, Question, WorkflowStep

STEP_TEMPLATES: dict[str, tuple[str, str, str]] = {
    "r_project": (
        "Customer / Visitor",
        "Open the product",
        "Users arrive at the product and see what it offers.",
    ),
    "r_purpose": (
        "Customer / Visitor",
        "Choose primary action",
        "Decide the main action visitors should take first.",
    ),
    "r_pages": (
        "Customer / Visitor",
        "Navigate key pages",
        "Explore the main sections and information pages.",
    ),
    "r_menu": (
        "Customer / Visitor",
        "Browse offerings & prices",
        "View products, services, menu items, or listings.",
    ),
    "r_custom_enquiries": (
        "Customer / Visitor",
        "Submit a custom enquiry",
        "Send bespoke requests or ask for a tailored quote.",
    ),
    "r_scheduling_rules": (
        "Customer / Visitor",
        "Pick a date & time slot",
        "Check availability and book an appointment or reservation.",
    ),
    "r_ordering": (
        "Customer / Visitor",
        "Place an order",
        "Select items and submit an order directly.",
    ),
    "r_payment": (
        "Customer / Visitor",
        "Complete payment",
        "Pay online, on delivery, or on collection.",
    ),
    "r_fulfilment": (
        "Staff / System",
        "Fulfil & deliver order",
        "Prepare and hand over or deliver the confirmed order.",
    ),
    "r_roles": (
        "Staff / Admin",
        "Sign in with role permissions",
        "Separate customer, staff, and admin access levels.",
    ),
    "r_features": (
        "Customer / Staff",
        "Run core workflow",
        "Complete the main end-to-end user task.",
    ),
    "r_notifications": (
        "System",
        "Send confirmations & reminders",
        "Notify users automatically via email, SMS, or WhatsApp.",
    ),
    "r_security": (
        "System",
        "Protect user data",
        "Enforce privacy, access control, and safe data storage.",
    ),
    "r_acceptance": (
        "Owner / Client",
        "Review & approve launch",
        "Verify all agreed outcomes before going live.",
    ),
}


def build_workflow_steps(
    findings: list[Finding],
    questions: list[Question],
) -> list[WorkflowStep]:
    """Build an ordered, plain-language product journey for Play My Project."""
    q_by_req: dict[str, Question] = {}
    for q in questions:
        q_by_req.setdefault(q.requirement, q)

    f_by_id = {f.id: f for f in findings}
    ordered_keys = [
        "r_project",
        "r_roles",
        "r_purpose",
        "r_pages",
        "r_menu",
        "r_features",
        "r_scheduling_rules",
        "r_custom_enquiries",
        "r_ordering",
        "r_payment_purpose",
        "r_payment",
        "r_fulfilment",
        "r_notifications",
        "r_security",
        "r_acceptance",
    ]

    steps: list[WorkflowStep] = []
    for req_id in ordered_keys:
        finding = f_by_id.get(req_id)
        q = q_by_req.get(req_id)
        if not finding and not (q and q.when):
            continue
        if finding and finding.status == "Excluded":
            continue

        actor, default_title, default_desc = STEP_TEMPLATES.get(
            req_id,
            ("User", finding.title if finding else req_id, finding.interpretation if finding else ""),
        )

        if q and q.when:
            status = "conditional"
            desc = f"Only if '{q.when.value}' is chosen: {default_desc}"
        elif finding and finding.status == "Confirmed":
            status = "confirmed"
            default_title = finding.title
            desc = finding.interpretation or default_desc
        elif finding and finding.status == "Optional":
            status = "optional"
            desc = default_desc
        else:
            status = "blocked"
            desc = f"Needs decision: {q.label if q else default_desc}"

        step_id = f"step_{len(steps) + 1}"
        steps.append(
            WorkflowStep(
                id=step_id,
                step_number=len(steps) + 1,
                title=default_title,
                description=desc,
                actor=actor,
                status=status,
                requirement_id=req_id,
                question_id=q.id if q else None,
                next_steps=[],
            )
        )

    for idx in range(len(steps) - 1):
        steps[idx].next_steps = [steps[idx + 1].id]

    return steps
