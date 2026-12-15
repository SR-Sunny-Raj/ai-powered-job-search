import 'server-only';

type AiInlineFile = {
  mimeType: string;
  base64Data: string;
};

type GenerateAiJsonInput = {
  systemPrompt: string;
  userPrompt: string;
  file?: AiInlineFile;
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
      signal: AbortSignal.timeout(45_000),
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

async function callOpenAiJson<T>({
  apiKey,
  systemPrompt,
  userPrompt,
}: GenerateAiJsonInput & { apiKey: string }): Promise<T | null> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API failed with status ${response.status}`);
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

export async function generateAiJson<T>(
  input: GenerateAiJsonInput,
): Promise<{ data: T; provider: 'gemini' | 'openai' } | null> {
  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  let lastError: string | null = null;
  if (geminiKey) {
    const triedModels = new Set<string>();
    const defaultModels = [
      ...(configuredModel ? [configuredModel] : []),
      'gemini-2.5-flash',
      'gemini-flash-latest',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-3.7-flash',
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
  } else {
    lastError = 'GEMINI_API_KEY is not set in environment.';
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      const data = await callOpenAiJson<T>({ ...input, apiKey: openAiKey });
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
