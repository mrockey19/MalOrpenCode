import { useState } from 'react';
import type { Item } from '../conversation/items';
import { sendToEngine } from '../engine-link';
import app from './app.module.css';
import styles from './conversation.module.css';

type QuestionItem = Extract<Item, { type: 'question' }>;

/** Claude asking the user to choose. A sober zone: plain words, real buttons only. */
export function QuestionCard({ item, sessionId }: { item: QuestionItem; sessionId: string }) {
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const { request } = item;

  if (item.answered) {
    const answers = item.answers;
    return (
      <div className={styles.resolved} data-testid="question-resolved">
        {answers === null
          ? 'Question dismissed'
          : Object.entries(answers)
              .map(([q, a]) => `${q} → ${a}`)
              .join(' · ')}
      </div>
    );
  }

  const toggle = (question: string, label: string, multi: boolean) =>
    setChosen((current) => {
      const picked = current[question] ?? [];
      const next = multi
        ? picked.includes(label)
          ? picked.filter((l) => l !== label)
          : [...picked, label]
        : [label];
      return { ...current, [question]: next };
    });

  const complete = request.questions.every((q) => (chosen[q.question] ?? []).length > 0);
  const answer = (answers: Record<string, string> | null) =>
    sendToEngine({ type: 'answer-question', sessionId, requestId: request.requestId, answers });

  return (
    <section className={styles.card} data-testid="question-card" aria-label="Question">
      {request.questions.map((q) => (
        <div key={q.question}>
          {q.header !== undefined && <div className={styles.cardReason}>{q.header}</div>}
          <h2 className={styles.cardTitle}>{q.question}</h2>
          <div className={styles.options} role="group" aria-label={q.question}>
            {q.options.map((option) => {
              const on = (chosen[q.question] ?? []).includes(option.label);
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={on}
                  className={`${styles.option} ${on ? styles.optionChosen : ''}`}
                  onClick={() => toggle(q.question, option.label, q.multiSelect)}
                >
                  {option.label}
                  {option.description !== undefined && (
                    <span className={styles.optionHint}>{option.description}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className={styles.actions}>
        <button
          type="button"
          className={`${app.button} ${app.primary}`}
          disabled={!complete}
          onClick={() =>
            answer(
              Object.fromEntries(
                request.questions.map((q) => [q.question, (chosen[q.question] ?? []).join(', ')]),
              ),
            )
          }
        >
          Answer
        </button>
        <button type="button" className={app.button} onClick={() => answer(null)}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
