import type { DisplayQuestion } from "@/services/workflow";
import type { Question } from "@/services/analysis";
export type LanguageCode = "en" | "te" | "hi" | "mr" | "kn";
export type Answers = Record<string, { values: string[]; other?: string }>;
export function activeQuestions(qs: Question[], a: Answers) {
  const visible = new Set<string>();
  return qs.filter((q) => {
    if (
      q.when &&
      (!visible.has(q.when.id) || !a[q.when.id]?.values.includes(q.when.value))
    )
      return false;
    visible.add(q.id);
    return true;
  });
}
export function responses(qs: Question[], a: Answers) {
  const result: Record<string, string> = {};
  for (const { id } of activeQuestions(qs, a)) {
    const x = a[id];
    if (!x || (x.values.includes("Other") && !x.other?.trim())) continue;
    const text = x.values
      .map((v) => (v === "Other" ? x.other?.trim() : v))
      .join(", ")
      .trim();
    if (text) result[id] = text;
  }
  return result;
}
export function Language({
  te,
  set,
  lang,
  setLang,
}: {
  te?: boolean;
  set?: (v: boolean) => void;
  lang?: LanguageCode;
  setLang?: (v: LanguageCode) => void;
}) {
  const current = lang ?? (te ? "te" : "en");
  return (
    <select
      aria-label="Language"
      value={current}
      onChange={(e) => {
        const next = e.target.value as LanguageCode;
        setLang?.(next);
        set?.(next === "te");
      }}
    >
      <option value="en">English</option>
      <option value="te">తెలుగు (Telugu)</option>
      <option value="hi">हिन्दी (Hindi)</option>
      <option value="mr">मराठी (Marathi)</option>
      <option value="kn">ಕನ್ನಡ (Kannada)</option>
    </select>
  );
}
export const UI_TEXT: Record<
  LanguageCode,
  {
    other: string;
    unsure: string;
    choose: string;
    specify: string;
    requiredAlert: string;
    ifLabel: string;
  }
> = {
  en: {
    other: "Other",
    unsure: "Not sure yet",
    choose: "Choose…",
    specify: "Tell us more",
    requiredAlert: "Please answer this question or choose Not sure yet.",
    ifLabel: "If",
  },
  te: {
    other: "ఇతరం",
    unsure: "ఇంకా నిర్ణయించలేదు",
    choose: "ఎంచుకోండి…",
    specify: "వివరించండి",
    requiredAlert: "దయచేసి ఈ ప్రశ్నకు సమాధానం ఇవ్వండి లేదా ‘ఇంకా నిర్ణయించలేదు’ ఎంచుకోండి.",
    ifLabel: "ఒకవేళ",
  },
  hi: {
    other: "अन्य",
    unsure: "अभी तय नहीं",
    choose: "चुनें…",
    specify: "अधिक बताएँ",
    requiredAlert: "कृपया इस प्रश्न का उत्तर दें या ‘अभी तय नहीं’ चुनें।",
    ifLabel: "यदि",
  },
  mr: {
    other: "इतर",
    unsure: "अद्याप ठरलेले नाही",
    choose: "निवडा…",
    specify: "अधिक सांगा",
    requiredAlert: "कृपया या प्रश्नाचे उत्तर द्या किंवा ‘अद्याप ठरलेले नाही’ निवडा.",
    ifLabel: "जर",
  },
  kn: {
    other: "ಇತರೆ",
    unsure: "ಇನ್ನೂ ನಿರ್ಧರಿಸಿಲ್ಲ",
    choose: "ಆಯ್ಕೆಮಾಡಿ…",
    specify: "ಇನ್ನಷ್ಟು ತಿಳಿಸಿ",
    requiredAlert: "ದಯವಿಟ್ಟು ಈ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ ಅಥವಾ ‘ಇನ್ನೂ ನಿರ್ಧರಿಸಿಲ್ಲ’ ಆಯ್ಕೆಮಾಡಿ.",
    ifLabel: "ಒಂದು ವೇಳೆ",
  },
};
export function Fields({
  display = [],
  qs,
  a,
  set,
  te,
  lang,
  errors = false,
}: {
  display?: DisplayQuestion[];
  qs: Question[];
  a: Answers;
  set: (a: Answers) => void;
  te?: boolean;
  lang?: LanguageCode;
  errors?: boolean;
}) {
  const activeLang = lang ?? (te ? "te" : "en");
  const ui = UI_TEXT[activeLang];
  const result = responses(qs, a);
  return (
    <>
      {activeQuestions(qs, a).map((q, i) => {
        const translation = display.find((t) => t.id === q.id);
        const { id, type } = q,
          values = a[id]?.values ?? [],
          options = [
            ...new Set([
              ...q.options,
              ...(q.allow_other === false ? [] : ["Other"]),
              ...(q.allow_unsure === false ? [] : ["Unsure"]),
            ]),
          ],
          label =
            translation?.label ??
            (activeLang === "te" && q.language_code !== "te" && q.te
              ? q.te
              : q.label);
        const displayOption = (v: string) =>
          v === "Other"
            ? ui.other
            : v === "Unsure"
              ? ui.unsure
              : (translation?.options.find((o) => o.value === v)?.label ?? v);
        function answer(v: string[], other = a[id]?.other) {
          const next = { ...a, [id]: { values: v, other } };
          set(
            Object.fromEntries(
              activeQuestions(qs, next)
                .filter((x) => next[x.id])
                .map((x) => [x.id, next[x.id]]),
            ),
          );
        }
        const value = ["Other", "Unsure"].includes(values[0])
          ? ""
          : (values[0] ?? "");
        return (
          <fieldset key={id} data-question={id} tabIndex={-1}>
            <legend>
              {q.group && (
                <small>
                  {translation?.group ?? q.group} ·{" "}
                  {uiLabel(activeLang, q.priority)} ·{" "}
                  {q.tier && q.tier !== "optional" && (
                    <>{uiLabel(activeLang, q.tier)} · </>
                  )}
                  {uiLabel(activeLang, q.required ? "required" : "optional")}
                </small>
              )}
              {q.when && (
                <small>
                  {" "}
                  ({ui.ifLabel}{" "}
                  {display.find((t) => t.id === q.when?.id)?.label ??
                    qs.find((p) => p.id === q.when?.id)?.label ??
                    q.when.id}{" "}
                  ={" "}
                  {display
                    .find((t) => t.id === q.when?.id)
                    ?.options.find((o) => o.value === q.when?.value)?.label ??
                    q.when.value}
                  )
                </small>
              )}
              {i + 1}. {label}
              {q.required ? " *" : ""}
            </legend>
            {q.why_it_matters && (
              <p>{translation?.why_it_matters ?? q.why_it_matters}</p>
            )}
            {type === "select" ? (
              <select
                aria-label={label}
                value={values[0] ?? ""}
                onChange={(e) => answer([e.target.value])}
              >
                <option value="">{ui.choose}</option>
                {options.map((v) => (
                  <option key={v} value={v}>
                    {displayOption(v)}
                  </option>
                ))}
              </select>
            ) : (
              <>
                {type === "long" ? (
                  <textarea
                    aria-label={label}
                    value={value}
                    onChange={(e) => answer([e.target.value])}
                  />
                ) : (
                  !["radio", "checkbox"].includes(type) && (
                    <input
                      type={type}
                      aria-label={label}
                      value={value}
                      onChange={(e) => answer([e.target.value])}
                    />
                  )
                )}
                {options.map((v) => (
                  <label key={v}>
                    <input
                      type={type === "radio" ? "radio" : "checkbox"}
                      name={id}
                      checked={values.includes(v)}
                      onChange={(e) =>
                        answer(
                          !e.target.checked
                            ? values.filter((s) => s !== v)
                            : type === "checkbox" && v !== "Unsure"
                              ? [...values.filter((s) => s !== "Unsure"), v]
                              : [v],
                        )
                      }
                    />
                    {displayOption(v)}
                  </label>
                ))}
              </>
            )}
            {values.includes("Other") && (
              <input
                aria-label={ui.other}
                placeholder={ui.specify}
                value={a[id].other ?? ""}
                onChange={(e) => answer(values, e.target.value)}
              />
            )}
            {errors &&
              !result[id] &&
              (q.required || values.includes("Other")) && (
                <p role="alert">{ui.requiredAlert}</p>
              )}
          </fieldset>
        );
      })}
    </>
  );
}

const words: Record<string, string[]> = {
  High: ["అధిక", "उच्च", "उच्च", "ಹೆಚ್ಚು"],
  Normal: ["సాధారణ", "सामान्य", "सामान्य", "ಸಾಮಾನ್ಯ"],
  Low: ["తక్కువ", "कम", "कमी", "ಕಡಿಮೆ"],
  essential: ["అత్యవసరం", "आवश्यक", "अत्यावश्यक", "ಅಗತ್ಯ"],
  recommended: ["సిఫార్సు", "सुझाया गया", "शिफारस", "ಶಿಫಾರಸು"],
  conditional: ["షరతుతో", "सशर्त", "सशर्त", "ಷರತ್ತುಬದ್ಧ"],
  optional: ["ఐచ్ఛికం", "वैकल्पिक", "ऐच्छिक", "ಐಚ್ಛಿಕ"],
  required: ["తప్పనిసరి", "अनिवार्य", "अनिवार्य", "ಕಡ್ಡಾಯ"],
  "Client questionnaire": [
    "క్లయింట్ ప్రశ్నావళి",
    "ग्राहक प्रश्नावली",
    "ग्राहक प्रश्नावली",
    "ಗ್ರಾಹಕರ ಪ್ರಶ್ನಾವಳಿ",
  ],
  "Submit Responses": [
    "సమాధానాలు పంపండి",
    "उत्तर भेजें",
    "उत्तरे पाठवा",
    "ಉತ್ತರಗಳನ್ನು ಸಲ್ಲಿಸಿ",
  ],
  "Responses submitted": [
    "సమాధానాలు పంపబడ్డాయి",
    "उत्तर भेज दिए गए",
    "उत्तरे पाठवली",
    "ಉತ್ತರಗಳನ್ನು ಸಲ್ಲಿಸಲಾಗಿದೆ",
  ],
  "Receipt ID": ["రసీదు సంఖ్య", "रसीद संख्या", "पावती क्रमांक", "ರಸೀದಿ ಸಂಖ್ಯೆ"],
  "Loading questionnaire…": [
    "ప్రశ్నావళి తెరుస్తున్నాం…",
    "प्रश्नावली खुल रही है…",
    "प्रश्नावली उघडत आहे…",
    "ಪ್ರಶ್ನಾವಳಿ ತೆರೆಯುತ್ತಿದೆ…",
  ],
  "Submitting…": ["పంపుతున్నాం…", "भेज रहे हैं…", "पाठवत आहोत…", "ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…"],
  "Answer this question.": [
    "ఈ ప్రశ్నకు సమాధానం ఇవ్వండి.",
    "इस प्रश्न का उत्तर दें।",
    "या प्रश्नाचे उत्तर द्या.",
    "ಈ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ.",
  ],
  "Check these questions": [
    "ఈ ప్రశ్నలు చూడండి",
    "इन प्रश्नों की जाँच करें",
    "हे प्रश्न तपासा",
    "ಈ ಪ್ರಶ್ನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
  ],
  "Thank you. Your answers are saved for review. The brief has not changed.": [
    "ధన్యవాదాలు. మీ సమాధానాలు సమీక్ష కోసం భద్రపరచాం. ప్రాజెక్ట్ వివరాలు మారలేదు.",
    "धन्यवाद। उत्तर समीक्षा के लिए सहेजे गए हैं। परियोजना विवरण नहीं बदला है।",
    "धन्यवाद. उत्तरे पुनरावलोकनासाठी जतन केली आहेत. प्रकल्पाचा तपशील बदललेला नाही.",
    "ಧನ್ಯವಾದಗಳು. ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲನೆಗಾಗಿ ಉಳಿಸಲಾಗಿದೆ. ಯೋಜನೆಯ ವಿವರ ಬದಲಾಗಿಲ್ಲ.",
  ],
  "Check your answers and try again.": [
    "సమాధానాలు తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
    "उत्तर जाँचें और फिर कोशिश करें।",
    "उत्तरे तपासून पुन्हा प्रयत्न करा.",
    "ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  ],
  "Link closed or expired.": [
    "లింక్ మూసివేశారు లేదా గడువు ముగిసింది.",
    "लिंक बंद हो गया है या इसकी अवधि समाप्त हो गई है।",
    "दुवा बंद झाला आहे किंवा त्याची मुदत संपली आहे.",
    "ಲಿಂಕ್ ಮುಚ್ಚಲಾಗಿದೆ ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ.",
  ],
  "Questionnaire unavailable. Try again.": [
    "ప్రశ్నావళి అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి.",
    "प्रश्नावली उपलब्ध नहीं है। फिर प्रयास करें।",
    "प्रश्नावली उपलब्ध नाही. पुन्हा प्रयत्न करा.",
    "ಪ್ರಶ್ನಾವಳಿ ಲಭ್ಯವಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  ],
  "Translation unavailable. Retry or choose another language.": [
    "అనువాదం అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి లేదా మరో భాష ఎంచుకోండి.",
    "अनुवाद उपलब्ध नहीं है। फिर प्रयास करें या दूसरी भाषा चुनें।",
    "भाषांतर उपलब्ध नाही. पुन्हा प्रयत्न करा किंवा दुसरी भाषा निवडा.",
    "ಅನುವಾದ ಲಭ್ಯವಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಇನ್ನೊಂದು ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ.",
  ],
  "Could not submit your answers.": [
    "సమాధానాలు పంపలేకపోయాం.",
    "उत्तर नहीं भेजे जा सके।",
    "उत्तरे पाठवता आली नाहीत.",
    "ಉತ್ತರಗಳನ್ನು ಸಲ್ಲಿಸಲಾಗಲಿಲ್ಲ.",
  ],
  Retry: ["మళ్లీ ప్రయత్నించండి", "पुनः प्रयास करें", "पुन्हा प्रयत्न करा", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"],
  Language: ["భాష", "भाषा", "भाषा", "ಭಾಷೆ"],
};
export function uiLabel(lang: LanguageCode, key = "") {
  return words[key]?.[["te", "hi", "mr", "kn"].indexOf(lang)] ?? key;
}
