import { useEffect, useState } from "react";
import { api, type FormSummary } from "./api";
import { FormAdmin } from "./pages/FormAdmin";
import { Preview } from "./pages/Preview";
import { Fill } from "./pages/Fill";

type View = { kind: "admin" | "preview" | "fill"; formId: number };

export function App() {
  const [forms, setForms] = useState<FormSummary[]>([]);
  const [view, setView] = useState<View>({ kind: "admin", formId: 1 });
  const [detail, setDetail] = useState<{ draft: any } | null>(null);

  useEffect(() => {
    api.listForms().then(setForms);
  }, []);

  useEffect(() => {
    api.getForm(view.formId).then((d) => setDetail({ draft: d.draft }));
  }, [view]);

  return (
    <div>
      <h1>formkit</h1>
      <nav>
        {forms.map((f) => (
          <button key={f.id} onClick={() => setView({ kind: "admin", formId: f.id })}>
            {f.title}
          </button>
        ))}
        <button onClick={() => setView((v) => ({ ...v, kind: "preview" }))}>预览</button>
        <button onClick={() => setView((v) => ({ ...v, kind: "fill" }))}>填写</button>
      </nav>
      {detail && view.kind === "admin" && <FormAdmin schema={detail.draft} />}
      {detail && view.kind === "preview" && <Preview schema={detail.draft} />}
      {detail && view.kind === "fill" && (
        <Fill schema={detail.draft} api={{ submit: (values) => api.submit(view.formId, values) }} />
      )}
    </div>
  );
}
