import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createClient } from '@/utils/supabase/client';
import {
  getDashboardStats,
  getRecentResultsForChart,
  getStudentActivity,
  getLeaderboard,
  getAvailableExams,
  getUserRank,
  getSubjects,
  getShopItems,
  getStudentResults,
  type ShopItem,
  type ExamResult,
  type Subject,
} from '@/lib/supabase-queries';
import { getPublishedTests, type Test } from '@/lib/tests';
import { getActiveStudentAnnouncements } from '@/lib/announcements';
import { readLocalCache, writeLocalCache } from '@/lib/query-cache';

const CACHE_KEYS = {
  shopItems: 'promax_cache_shop_items_v1',
  publishedTests: 'promax_cache_published_tests_v1',
  subjects: 'promax_cache_student_subjects_v1',
  results: (userId: string) => `promax_cache_results_v1_${userId}`,
};

export async function fetchShopItemsCached(): Promise<ShopItem[]> {
  const data = await getShopItems();
  if (data.length > 0) writeLocalCache(CACHE_KEYS.shopItems, data);
  return data;
}

export async function fetchPublishedTestsCached(): Promise<Test[]> {
  const data = await getPublishedTests({});
  if (data.length > 0) writeLocalCache(CACHE_KEYS.publishedTests, data);
  return data;
}

export async function fetchSubjectsCached(): Promise<Subject[]> {
  const data = await getSubjects();
  writeLocalCache(CACHE_KEYS.subjects, data);
  return data;
}

export async function fetchStudentResultsCached(userId: string): Promise<ExamResult[]> {
  const data = await getStudentResults(userId);
  writeLocalCache(CACHE_KEYS.results(userId), data);
  return data;
}

// Hook to get current user ID
export const useCurrentUser = () => {
  return useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      return user;
    },
    staleTime: Infinity,
  });
};

// Hook to get user profile (event-driven invalidation instead of 30s polling)
export const useUserProfile = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['userProfile', userId],
    queryFn: async () => {
      if (!userId) return null;
      const supabase = createClient();
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, coins, role, avatar_url, phone')
        .eq('id', userId)
        .single();
      return profile;
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
};

// Hook to get FULL user profile (used on Profile and Settings pages)
export const useFullUserProfile = (userId: string | undefined) => {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ['fullUserProfile', userId],
    queryFn: async () => {
      if (!userId) return null;
      const supabase = createClient();

      let user = queryClient.getQueryData<any>(['currentUser']);
      if (!user) {
        const { data } = await supabase.auth.getUser();
        user = data.user;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
      }

      if (profile) {
        return {
          ...profile,
          email: user?.email || '',
        };
      }

      return {
        id: userId,
        email: user?.email || '',
        full_name: user?.user_metadata?.full_name || '',
        phone: user?.phone || '',
        avatar_url: user?.user_metadata?.avatar_url || '',
        bio: '',
        location: '',
        coins: 0,
        settings: {},
      };
    },
    enabled: !!userId,
    staleTime: 3 * 60 * 1000,
  });
};

export const useShopItems = () => {
  const cached = readLocalCache<ShopItem[]>(CACHE_KEYS.shopItems, 30 * 60 * 1000);
  return useQuery({
    queryKey: ['shopItems'],
    queryFn: fetchShopItemsCached,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.ts,
    staleTime: 3 * 60 * 1000,
  });
};

export const usePublishedTests = () => {
  const cached = readLocalCache<Test[]>(CACHE_KEYS.publishedTests, 30 * 60 * 1000);
  return useQuery({
    queryKey: ['publishedTestsAll'],
    queryFn: fetchPublishedTestsCached,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.ts,
    staleTime: 3 * 60 * 1000,
  });
};

export const useStudentResults = (userId: string | undefined) => {
  const cached = userId
    ? readLocalCache<ExamResult[]>(CACHE_KEYS.results(userId), 15 * 60 * 1000)
    : null;
  return useQuery({
    queryKey: ['studentResults', userId],
    queryFn: () => (userId ? fetchStudentResultsCached(userId) : Promise.resolve([])),
    enabled: !!userId,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.ts,
    staleTime: 2 * 60 * 1000,
  });
};

export const useDashboardStats = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['dashboardStats', userId],
    queryFn: () =>
      userId
        ? getDashboardStats(userId)
        : Promise.resolve({ totalTests: 0, averageScore: 0, bestScore: 0, totalCoins: 0 }),
    enabled: !!userId,
  });
};

export const useChartData = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['chartData', userId],
    queryFn: () => (userId ? getRecentResultsForChart(userId) : Promise.resolve([])),
    enabled: !!userId,
  });
};

export const useActivityFeed = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['activityFeed', userId],
    queryFn: () => (userId ? getStudentActivity(userId) : Promise.resolve([])),
    enabled: !!userId,
  });
};

export const useLeaderboard = () => {
  return useQuery({
    queryKey: ['leaderboard'],
    queryFn: () => getLeaderboard(),
    staleTime: 5 * 60 * 1000,
  });
};

export const useUserRank = (userId: string | undefined) => {
  return useQuery({
    queryKey: ['userRank', userId],
    queryFn: () => (userId ? getUserRank(userId) : Promise.resolve(null)),
    enabled: !!userId,
  });
};

export const useUpcomingTests = () => {
  return useQuery({
    queryKey: ['upcomingTests'],
    queryFn: async () => {
      const exams = await getAvailableExams();
      return exams.slice(0, 3);
    },
  });
};

export const useAnnouncements = () => {
  return useQuery({
    queryKey: ['announcements'],
    queryFn: async () => {
      return getActiveStudentAnnouncements();
    },
  });
};

export const useStudentSubjects = () => {
  const cached = readLocalCache<Subject[]>(CACHE_KEYS.subjects, 30 * 60 * 1000);
  return useQuery({
    queryKey: ['studentSubjects'],
    queryFn: fetchSubjectsCached,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.ts,
    staleTime: 5 * 60 * 1000,
  });
};
