import type { Policy, PostureCheck } from '@/lib/types';

export type PostureCheckRow = PostureCheck & {
  policies: Policy[];
  active: boolean;
};

export function postureCheckRows(checks: PostureCheck[], policies: Policy[] | undefined): PostureCheckRow[] {
  return checks.map((check) => {
    const usage = (policies || []).filter((policy) => (policy.postureChecks || []).includes(check.id));
    return { ...check, policies: usage, active: usage.some((policy) => !!policy.enabled) };
  });
}
