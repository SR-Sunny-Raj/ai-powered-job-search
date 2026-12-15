'use client';

import { useState, useTransition } from 'react';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  analyzeJobFit,
  type JobFitAnalysisResult,
} from '@/features/job-search/server/ai-fit-action';

export function JobFitAnalysis({ jobId }: { jobId: string }) {
  const [analysis, setAnalysis] = useState<JobFitAnalysisResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAnalyze() {
    startTransition(async () => {
      try {
        const result = await analyzeJobFit(jobId);
        setAnalysis(result);
      } catch (error) {
        console.error('Job fit analysis failed:', error);
        setAnalysis({
          ok: false,
          message: 'Could not analyze job fit right now. Please try again.',
        });
      }
    });
  }

  return (
    <div className="mt-4">
      {!analysis && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={handleAnalyze}
        >
          {isPending ? (
            <>
              <LoaderCircle
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Analyzing fit…
            </>
          ) : (
            <>
              <Sparkles className="size-3.5 text-mustard" aria-hidden="true" />
              Analyze fit
            </>
          )}
        </Button>
      )}

      {analysis && !analysis.ok && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-destructive"
        >
          {analysis.message}
        </p>
      )}

      {analysis && analysis.ok && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 p-3.5 text-xs leading-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-mustard">
              <Sparkles className="size-3.5" aria-hidden="true" />
              AI Fit Summary
            </span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {analysis.source === 'ai' ? 'AI' : 'Smart match'}
            </span>
          </div>

          <p className="mt-2 text-foreground">{analysis.summary}</p>

          {analysis.strengths.length > 0 && (
            <ul className="mt-2 space-y-1 text-emerald-800">
              {analysis.strengths.map((item) => (
                <li key={item}>+ {item}</li>
              ))}
            </ul>
          )}

          {analysis.gaps.length > 0 && (
            <ul className="mt-1.5 space-y-1 text-muted-foreground">
              {analysis.gaps.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
