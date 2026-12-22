import type { SessionView } from '../../../shared/ports/protocol';

/** Whether he is at it: in a turn, or going on by himself after one. Either can be stopped. */
export function isBusy(view: Pick<SessionView, 'working' | 'onHisOwn'> | undefined): boolean {
  return view !== undefined && (view.working || view.onHisOwn);
}
