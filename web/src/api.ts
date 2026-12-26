import type { FormSchema, Values } from "../../shared/validate";

const BASE = (window as any).__FK_API_BASE__ ?? "";

export interface FormSummary {
  id: number;
  title: string;
  status: string;
  field_count: number;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body } as unknown as T;
}

export const api = {
  async listForms(): Promise<FormSummary[]> {
    return (await req<FormSummary[]>("/api/forms")).body ?? [];
  },
  async getForm(id: number) {
    const r = await req<{ id: number; title: string; status: string; draft: FormSchema }>(`/api/forms/${id}`);
    return r.body ?? { id, title: "", status: "draft", draft: { fields: [] } };
  },
  async submit(formId: number, values: Values) {
    const r = await req<{ id?: number; errors?: Record<string, string> }>(`/api/forms/${formId}/submissions`, {
      method: "POST",
      body: JSON.stringify({ values }),
    });
    return r as unknown as { status: number; body: { id?: number; errors?: Record<string, string> } };
  },
};
