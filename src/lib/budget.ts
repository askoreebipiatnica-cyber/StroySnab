import type { UserProfile } from '../hooks/useAuth';

export function canProfileViewBudget(profile: Partial<UserProfile> | null | undefined): boolean {
  if (!profile) return false;
  return profile.role === 'admin' || profile.role === 'super_admin' || profile.canViewBudget === true;
}

export function parseBudgetAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(String(value).replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function formatRub(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const hasKopecks = Math.abs(amount - Math.round(amount)) >= 0.005;
  return (
    new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: hasKopecks ? 2 : 0,
      maximumFractionDigits: hasKopecks ? 2 : 0,
    }).format(amount) + ' ₽'
  );
}

export type BudgetHealthStatus = 'none' | 'ok' | 'warning' | 'overrun';

export interface BudgetEvaluation {
  limit: number | null;
  spent: number;
  remaining: number | null;
  overrun: number;
  percent: number;
  status: BudgetHealthStatus;
}

export function evaluateBudget(spent: number, limit: number | null | undefined): BudgetEvaluation {
  const safeSpent = Number.isFinite(spent) && spent > 0 ? spent : 0;
  const safeLimit = typeof limit === 'number' && Number.isFinite(limit) && limit > 0 ? limit : null;

  if (safeLimit === null) {
    return {
      limit: null,
      spent: safeSpent,
      remaining: null,
      overrun: 0,
      percent: 0,
      status: 'none',
    };
  }

  const percent = (safeSpent / safeLimit) * 100;
  const remaining = safeLimit - safeSpent;

  if (safeSpent > safeLimit) {
    return {
      limit: safeLimit,
      spent: safeSpent,
      remaining,
      overrun: safeSpent - safeLimit,
      percent,
      status: 'overrun',
    };
  }

  if (percent >= 90) {
    return {
      limit: safeLimit,
      spent: safeSpent,
      remaining,
      overrun: 0,
      percent,
      status: 'warning',
    };
  }

  return {
    limit: safeLimit,
    spent: safeSpent,
    remaining,
    overrun: 0,
    percent,
    status: 'ok',
  };
}

export function normalizeBudgetCodeKey(rawCode: string | undefined | null, baseCode?: string | null): string {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return '';
  const prefix = String(baseCode || '').trim().toUpperCase();
  if (prefix && code.startsWith(`${prefix}-`)) {
    return code.slice(prefix.length + 1);
  }
  return code;
}

export interface ProjectSpendBreakdown {
  projectSpent: number;
  byCode: Record<string, number>;
}

export function calculateProjectSpend(
  requests: any[],
  projectId: string,
  baseCode?: string | null,
  excludeRequestId?: string
): ProjectSpendBreakdown {
  let projectSpent = 0;
  const byCode: Record<string, number> = {};

  for (const r of requests) {
    if (!r || r.projectId !== projectId) continue;
    if (excludeRequestId && r.id === excludeRequestId) continue;
    if (r.status === 'draft' || r.status === 'rejected') continue;

    const cost = parseBudgetAmount(r.totalCost) ?? 0;
    if (cost <= 0) continue;

    projectSpent += cost;
    const normalized = normalizeBudgetCodeKey(r.budgetCode, baseCode);
    if (normalized) {
      byCode[normalized] = (byCode[normalized] || 0) + cost;
    }
  }

  return { projectSpent, byCode };
}
