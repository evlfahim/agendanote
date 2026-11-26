// Local LLM client for meeting summaries.
// Supports Ollama (real local model) and a deterministic mock for tests.

export interface SummaryInput {
  title: string;
  transcript?: string;
  notes?: string;
}

export interface SummaryResult {
  summary_md: string;
  decisions: string[];
  action_items: string[];
  model: string;
}

export interface LLMClient {
  summarize(input: SummaryInput): Promise<SummaryResult>;
}

const PROMPT = (input: SummaryInput) => `You are a meeting summarizer. Given the meeting title, transcript and notes, produce a structured summary.
Respond with ONLY a JSON object of the form:
{"summary_md": "markdown summary (2-4 short paragraphs)", "decisions": ["..."], "action_items": ["..."]}

Meeting title: ${input.title}

Transcript:
${input.transcript || '(none)'}

Notes:
${input.notes || '(none)'}`;

function parseSummary(raw: string, model: string): SummaryResult {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) {
    return { summary_md: raw.trim(), decisions: [], action_items: [], model };
  }
  try {
    const obj = JSON.parse(match[0]);
    return {
      summary_md: String(obj.summary_md ?? ''),
      decisions: Array.isArray(obj.decisions) ? obj.decisions.map(String) : [],
      action_items: Array.isArray(obj.action_items) ? obj.action_items.map(String) : [],
      model,
    };
  } catch {
    return { summary_md: raw.trim(), decisions: [], action_items: [], model };
  }
}

export class OllamaClient implements LLMClient {
  constructor(
    private host = process.env.OLLAMA_HOST ?? 'http://localhost:11434',
    private model = process.env.OLLAMA_MODEL ?? 'llama3.2',
  ) {}

  async summarize(input: SummaryInput): Promise<SummaryResult> {
    const res = await fetch(`${this.host}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        prompt: PROMPT(input),
        stream: false,
        format: 'json',
        options: { temperature: 0.2 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama request failed: ${res.status} ${await res.text()}`);
    const data = await res.json() as { response?: string };
    return parseSummary(data.response ?? '', this.model);
  }
}

export class MockLLMClient implements LLMClient {
  constructor(private model = 'mock-llm') {}
  async summarize(input: SummaryInput): Promise<SummaryResult> {
    const text = [input.transcript, input.notes].filter(Boolean).join('\n');
    const sentences = text.split(/[.\n]+/).map(s => s.trim()).filter(s => s.length > 12);
    const decisions = sentences.filter(s => /\b(decided|decision|agreed|will|plan)\b/i.test(s)).slice(0, 5);
    const action_items = sentences.filter(s => /\b(todo|action|follow|need to|should|will do)\b/i.test(s)).slice(0, 5);
    return {
      summary_md: `## ${input.title}\n\n${sentences.slice(0, 3).join('. ') || 'No content provided.'}`,
      decisions,
      action_items,
      model: this.model,
    };
  }
}

export function defaultLLMClient(): LLMClient {
  return new OllamaClient();
}
