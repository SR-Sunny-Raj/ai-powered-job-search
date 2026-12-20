import 'server-only';

type AiInlineFile = {
  mimeType: string;
  base64Data: string;
};

type GenerateAiJsonInput = {
  systemPrompt: string;
  userPrompt: string;
  file?: AiInlineFile;
  models?: string[];
  timeoutMs?: number;
  skipModelDiscovery?: boolean;
  preferGroq?: boolean;
  onError?: (message: string) => void;
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

async function callGeminiJson<T>({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  file,
  timeoutMs = 45_000,
}: GenerateAiJsonInput & { apiKey: string; model: string }): Promise<T | null> {
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [{ text: `${systemPrompt}\n\n${userPrompt}` }];

  if (file) {
    parts.push({
      inlineData: {
        mimeType: file.mimeType,
        data: file.base64Data,
      },
    });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          ...(model.startsWith('gemini-2.5-flash')
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(
      `Gemini API failed with status ${response.status}: ${errorBody.slice(0, 300)}`,
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string; thought?: boolean }>;
      };
    }>;
  };

  const partsList = payload.candidates?.[0]?.content?.parts ?? [];
  const text =
    partsList.find((part) => typeof part.text === 'string' && !part.thought)
      ?.text ?? partsList.find((part) => typeof part.text === 'string')?.text;
  if (!text) {
    return null;
  }

  return JSON.parse(stripCodeFences(text)) as T;
}

async function callOpenAiCompatibleJson<T>({
  endpoint,
  model,
  providerLabel,
  apiKey,
  systemPrompt,
  userPrompt,
  timeoutMs = 25_000,
}: GenerateAiJsonInput & {
  endpoint: string;
  model: string;
  providerLabel: string;
  apiKey: string;
}): Promise<T | null> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`${providerLabel} API failed with status ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  const text = payload.choices?.[0]?.message?.content;
  if (!text) {
    return null;
  }

  return JSON.parse(stripCodeFences(text)) as T;
}

async function discoverGeminiModel(apiKey: string): Promise<string | null> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
    {
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const excludedTokens = [
    'tts',
    'robotics',
    'computer-use',
    'transcribe',
    'lyria',
    'image',
    'embedding',
    'aqa',
  ];

  const candidates = (payload.models ?? [])
    .filter(
      (entry) =>
        typeof entry.name === 'string' &&
        entry.name.includes('gemini') &&
        !excludedTokens.some((token) => entry.name!.includes(token)) &&
        Array.isArray(entry.supportedGenerationMethods) &&
        entry.supportedGenerationMethods.includes('generateContent'),
    )
    .map((entry) => entry.name!.replace(/^models\//, ''));

  return (
    candidates.find((name) => name.includes('flash')) ?? candidates[0] ?? null
  );
}

async function tryGroq<T>(
  input: GenerateAiJsonInput,
): Promise<{ data: T; provider: 'groq' } | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    return null;
  }

  const configuredGroqModel = process.env.GROQ_MODEL?.trim();
  const groqModels = Array.from(
    new Set([
      ...(configuredGroqModel ? [configuredGroqModel] : []),
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'openai/gpt-oss-20b',
    ]),
  );

  for (const model of groqModels) {
    try {
      const data = await callOpenAiCompatibleJson<T>({
        ...input,
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        model,
        providerLabel: 'Groq',
        apiKey: groqKey,
      });
      if (data) {
        return { data, provider: 'groq' };
      }
    } catch (error) {
      console.error(`Groq (${model}) structured generation failed:`, error);
    }
  }

  return null;
}

export async function generateAiJson<T>(
  input: GenerateAiJsonInput,
): Promise<{ data: T; provider: 'gemini' | 'groq' | 'openai' } | null> {
  if (input.preferGroq && !input.file) {
    const groqResult = await tryGroq<T>(input);
    if (groqResult) {
      return groqResult;
    }
  }

  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  let lastError: string | null = null;
  if (geminiKey) {
    const triedModels = new Set<string>();
    const defaultModels = [
      ...(configuredModel ? [configuredModel] : []),
      ...(input.models ?? [
        'gemini-2.5-flash',
        'gemini-flash-latest',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
        'gemini-3.7-flash',
      ]),
    ];

    for (const model of defaultModels) {
      if (triedModels.has(model)) {
        continue;
      }
      triedModels.add(model);
      try {
        const data = await callGeminiJson<T>({
          ...input,
          apiKey: geminiKey,
          model,
        });
        if (data) {
          return { data, provider: 'gemini' };
        }
        lastError = `Gemini (${model}) returned empty output.`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error(`Gemini (${model}) structured generation failed:`, error);
      }
    }

    if (!input.skipModelDiscovery) {
      try {
        const discoveredModel = await discoverGeminiModel(geminiKey);
        if (discoveredModel && !triedModels.has(discoveredModel)) {
          const data = await callGeminiJson<T>({
            ...input,
            apiKey: geminiKey,
            model: discoveredModel,
          });
          if (data) {
            return { data, provider: 'gemini' };
          }
          lastError = `Gemini (${discoveredModel}) returned empty output.`;
        }
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error('Gemini model discovery failed:', error);
      }
    }
  } else {
    lastError = 'GEMINI_API_KEY is not set in environment.';
  }

  if (!input.preferGroq || input.file) {
    const groqResult = await tryGroq<T>(input);
    if (groqResult) {
      return groqResult;
    }
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      const data = await callOpenAiCompatibleJson<T>({
        ...input,
        endpoint: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-4o-mini',
        providerLabel: 'OpenAI',
        apiKey: openAiKey,
      });
      if (data) {
        return { data, provider: 'openai' };
      }
    } catch (error) {
      console.error('OpenAI structured generation failed:', error);
    }
  }

  if (lastError) {
    input.onError?.(lastError);
  }

  return null;
}
