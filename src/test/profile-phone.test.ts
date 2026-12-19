import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
vi.mock('@/lib/blacksms.functions', () => ({ getBlackSmsSettingsFn: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: 'profile-test', phone: '+919876543210' } } }) },
  from: (table: string) => {
    const result = { data: table === 'profiles' ? { display_name: 'Test player', games_played: 2, games_won: 1, is_blocked: false } : table === 'wallets' ? { coins: 100 } : [], error: null };
    return { select: () => ({ eq: () => ({ ...result, maybeSingle: async () => result }) }) };
  },
} }));
import { meQuery } from '@/lib/queries';
it('returns the signed-in account phone for the profile screen', async () => {
  const me = await new QueryClient().fetchQuery(meQuery);
  expect(me.phone).toBe('+919876543210');
});
