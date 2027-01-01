import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { workflowApi } from "@/services/workflow";
import { QuestionnairePortal } from "./PublicPortal";

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
});

it("validates only reachable branches and keeps canonical choices across languages", async () => {
  history.replaceState(null, "", "/questionnaire#token=test&lang=te");
  const parent = {
    id: "kind",
    type: "radio",
    label: "Kind",
    required: true,
    options: [
      { value: "yes", label: "Yes" },
      { value: "no", label: "No" },
    ],
  };
  const open = vi
    .spyOn(workflowApi, "openPortal")
    .mockImplementation(async (_, language = "en") => ({
      language,
      title: "Questionnaire",
      revision_id: "r1",
      questions: [
        parent,
        {
          ...parent,
          id: "child",
          label: "Details",
          when: { id: "kind", value: "yes" },
        },
        {
          id: "notes",
          label: "Notes",
          type: "text",
          options: [],
          required: true,
          when: { id: "child", value: "yes" },
        },
      ],
    }));
  const submit = vi
    .spyOn(workflowApi, "submitPortal")
    .mockResolvedValue({ receipt_id: "ok", status: "submitted" });
  const scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scroll,
  });
  try {
    render(<QuestionnairePortal />);
    fireEvent.click(await screen.findByLabelText("Yes"));
    expect(open).toHaveBeenCalledWith("test", "te");
    expect(location.hash).toBe("");
    fireEvent.click(screen.getAllByLabelText("Yes")[1]);
    fireEvent.click(screen.getByText("సమాధానాలు పంపండి"));
    await waitFor(() => expect(document.activeElement?.id).toBe("field-notes"));
    expect(scroll).toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "en" } });
    await screen.findByText("Submit Responses");
    expect(screen.getAllByLabelText("Yes")[0]).toBeChecked();
    fireEvent.click(screen.getAllByLabelText("No")[0]);
    expect(screen.queryByLabelText("Notes")).toBeNull();
    fireEvent.click(screen.getByText("Submit Responses"));
    await screen.findByText("Responses submitted");
    expect(submit).toHaveBeenCalledWith({
      token: "test",
      revision_id: "r1",
      language: "en",
      answers: [
        {
          question_canonical_id: "kind",
          selected_option_values: ["no"],
          custom_answer_text: "",
        },
      ],
    });
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  }
});
