import type {
  CanUseTool,
  PermissionResult,
  PermissionUpdate,
} from '@anthropic-ai/claude-agent-sdk';
import type { EngineHost } from './engine';
import type {
  AlwaysAllowOffer,
  PermissionRequest,
  Question,
  QuestionRequest,
  TranscriptEvent,
} from '../../shared/transcript';

/**
 * Turns Claude Code's permission prompts into MalÖrpenCode's approval and question cards.
 *
 * Always allow may only add rules for this session or, when Claude Code suggests it, to the
 * project's local settings. It never changes the permission mode and never writes the user's
 * own settings, so a session can't loosen how Claude Code behaves elsewhere.
 */
export function createCanUseTool(
  host: EngineHost,
  emit: (event: TranscriptEvent) => void,
): CanUseTool {
  return async (toolName, input, options) => {
    if (toolName === 'AskUserQuestion') {
      const request: QuestionRequest = {
        requestId: options.requestId,
        toolUseId: options.toolUseID,
        questions: readQuestions(input),
      };
      emit({ kind: 'question-request', request });
      const answers = await host.answerQuestion(request, options.signal);
      emit({ kind: 'question-resolved', requestId: request.requestId, answers });
      if (answers === null) {
        return { behavior: 'deny', message: 'The user dismissed the question without answering.' };
      }
      return { behavior: 'allow', updatedInput: { ...input, answers } };
    }

    const offered = options.suppressAlwaysAllowRule ? [] : usableUpdates(options.suggestions ?? []);
    const request: PermissionRequest = {
      requestId: options.requestId,
      toolUseId: options.toolUseID,
      toolName,
      input,
      ...(options.title !== undefined && { title: options.title }),
      ...(options.description !== undefined && { description: options.description }),
      ...(options.decisionReason !== undefined && { decisionReason: options.decisionReason }),
      ...(options.blockedPath !== undefined && { blockedPath: options.blockedPath }),
      alwaysAllow: describeOffer(offered),
      defaultToNo: options.defaultToNo === true,
    };
    emit({ kind: 'permission-request', request });
    const decision = await host.decidePermission(request, options.signal);
    emit({ kind: 'permission-resolved', requestId: request.requestId, decision });
    return toPermissionResult(decision, offered);
  };
}

function toPermissionResult(
  decision: Awaited<ReturnType<EngineHost['decidePermission']>>,
  offered: PermissionUpdate[],
): PermissionResult {
  switch (decision.behavior) {
    case 'allow-once':
      return { behavior: 'allow' };
    case 'always-allow':
      return offered.length > 0
        ? { behavior: 'allow', updatedPermissions: offered }
        : { behavior: 'allow' };
    case 'deny':
      return { behavior: 'deny', message: decision.note?.trim() || 'The user denied this.' };
  }
}

function usableUpdates(suggestions: PermissionUpdate[]): PermissionUpdate[] {
  return suggestions.filter(
    (update) =>
      (update.type === 'addRules' || update.type === 'addDirectories') &&
      (update.destination === 'session' || update.destination === 'localSettings'),
  );
}

type SavedTo = AlwaysAllowOffer['rules'][number]['savedTo'];

function describeOffer(updates: PermissionUpdate[]): AlwaysAllowOffer | null {
  const rules = updates.flatMap((update) => {
    const savedTo: SavedTo = update.destination === 'localSettings' ? 'project-local' : 'session';
    if (update.type === 'addRules') {
      return update.rules.map((r) => ({
        rule: r.ruleContent === undefined ? r.toolName : `${r.toolName}(${r.ruleContent})`,
        savedTo,
      }));
    }
    if (update.type === 'addDirectories') {
      return update.directories.map((d) => ({ rule: `folder ${d}`, savedTo }));
    }
    return [];
  });
  return rules.length === 0 ? null : { rules };
}

function readQuestions(input: Record<string, unknown>): Question[] {
  const raw = Array.isArray(input.questions) ? (input.questions as unknown[]) : [];
  return raw.flatMap((item): Question[] => {
    if (typeof item !== 'object' || item === null) return [];
    const q = item as Record<string, unknown>;
    if (typeof q.question !== 'string') return [];
    const options = Array.isArray(q.options) ? (q.options as unknown[]) : [];
    return [
      {
        question: q.question,
        ...(typeof q.header === 'string' && { header: q.header }),
        multiSelect: q.multiSelect === true,
        options: options.flatMap((o) => {
          if (typeof o !== 'object' || o === null) return [];
          const opt = o as Record<string, unknown>;
          if (typeof opt.label !== 'string') return [];
          return [
            {
              label: opt.label,
              ...(typeof opt.description === 'string' && { description: opt.description }),
            },
          ];
        }),
      },
    ];
  });
}
